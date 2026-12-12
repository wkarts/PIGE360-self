"""Fichas escolares em seções, com dados efetivamente cadastrados e vínculo seguro."""
import hashlib
from sqlalchemy import and_, select
from . import models as m
from .common import output
from .portal_access import today
from .institution import public_identity
from .school_reports import render_table
from .security import fail, scoped
from .storage import read_bytes

ENROLLMENT_LABELS = {'draft': 'Pré-matrícula / rascunho', 'active': 'Ativa', 'suspended': 'Suspensa',
                     'transferred': 'Transferida', 'cancelled': 'Cancelada', 'completed': 'Concluída'}
DOCUMENT_LABELS = {'pending': 'Pendente', 'received': 'Aguardando análise', 'validated': 'Validado',
                   'waived': 'Dispensado', 'rejected': 'Rejeitado', 'expired': 'Vencido'}
SEX_LABELS = {'female': 'Feminino', 'male': 'Masculino', 'intersex': 'Intersexo', 'not_informed': 'Não informado'}
RACE_LABELS = {'branca': 'Branca', 'preta': 'Preta', 'parda': 'Parda', 'amarela': 'Amarela',
               'indigena': 'Indígena', 'not_informed': 'Não informado', 'not_declared': 'Não declarada'}
MARITAL_LABELS = {'single': 'Solteiro(a)', 'married': 'Casado(a)', 'divorced': 'Divorciado(a)',
                  'widowed': 'Viúvo(a)', 'not_informed': 'Não informado'}


def answer(value):
    return 'Sim' if value is True else 'Não' if value is False else 'Não informado'


def age_text(birth_date, reference):
    if not birth_date or birth_date > reference:
        return 'Não informado'
    years = reference.year - birth_date.year - ((reference.month, reference.day) < (birth_date.month, birth_date.day))
    return f'{years} ' + ('ano' if years == 1 else 'anos')


def full_cpf(value):
    return f'{value[:3]}.{value[3:6]}.{value[6:9]}-{value[9:]}' if value else 'Não informado'


def enrollment_health_sections(student, details):
    from .enrollment_details import DISABILITY_LABELS, LEARNING_DISORDER_LABELS
    return [
        {'title': 'Informações médicas e de saúde', 'fields': [
            ('Possui plano de saúde?', answer(details.has_health_plan)), ('Plano de saúde', student.health_plan),
            ('Hospital de preferência', details.preferred_hospital), ('Condições médicas especiais', student.health_notes),
            ('Uso contínuo de medicamentos?', answer(details.continuous_medication)), ('Medicamentos', student.medications),
            ('Possui alergias?', answer(details.has_allergies)), ('Alergias medicamentosas / alimentares', student.allergies),
            ('Cartão SUS', student.sus_card)]},
        {'title': 'Deficiências, autismo e altas habilidades', 'fields': [
            ('Possui deficiência, TEA ou altas habilidades / superdotação?', answer(details.has_disability)),
            ('Tipos informados', '\n'.join(DISABILITY_LABELS.get(item, item) for item in details.disabilities)),
            ('Necessidades específicas e apoios', student.special_needs)]},
        {'title': 'Transtornos que impactam a aprendizagem', 'fields': [
            ('Possui transtorno de aprendizagem?', answer(details.has_learning_disorder)),
            ('Transtornos informados', '\n'.join(LEARNING_DISORDER_LABELS.get(item, item) for item in details.learning_disorders))]},
    ]


def date_text(value):
    return value.strftime('%d/%m/%Y') if value else 'Não informado'


def masked_cpf(value):
    return '***.' + value[3:6] + '.' + value[6:9] + '-**' if value else 'Não informado'


def address(person):
    if person.address:
        return person.address
    return ', '.join(str(value) for value in [person.street, person.address_number, person.address_complement,
        person.district, '/'.join(v for v in [person.city, person.state] if v), person.postal_code] if value)


def student_photo(db, school_id, person):
    if not person.photo_file_id:
        return None
    file = scoped(db, m.FileRecord, person.photo_file_id, school_id)
    if file.mime_type not in {'image/png', 'image/jpeg'}:
        return None
    try:
        content = read_bytes(file)
    except (FileNotFoundError, KeyError):
        return None
    if hashlib.sha256(content).hexdigest() != file.sha256:
        fail(409, 'A foto cadastrada não passou na verificação de integridade. Atualize a foto antes de emitir a ficha.')
    return content


def compose_student_document(db, school, student, person, enrollment_id, kind, issuer, title, orientation=None):
    from .report_preferences import preferences
    report_preferences = preferences(school)
    orientation = orientation or report_preferences['student']
    full_form = kind == 'enrollment_form'
    issued_on = today()
    if full_form:
        from .enrollment_details import EnrollmentDetails, RESIDENCE_LABELS
        details = EnrollmentDetails.model_validate(student.enrollment_details or {})
    enrollment = None
    if enrollment_id:
        enrollment = scoped(db, m.Enrollment, enrollment_id, school.id)
        if enrollment.student_id != student.id:
            fail(422, 'A matrícula pertence a outro aluno.')
    if kind != 'student_record':
        if not enrollment:
            fail(422, 'Selecione a matrícula para emitir este documento.')
        if kind != 'enrollment_form' and enrollment.status != 'active':
            fail(409, 'Comprovantes e declarações exigem matrícula ativa.')
    identity = public_identity(db)
    detailed = kind in {'student_record', 'enrollment_form'}
    snapshot = {'school': output(school), 'person': output(person), 'student': output(student), 'issuer': issuer,
                'template_version': '4' if full_form else '3', 'orientation': orientation,
                'layout_version': '11' if full_form else '10' if detailed else '8',
                'institution_identity': identity, 'brand': identity['display_name']}
    if full_form:
        snapshot.update({'issued_on': issued_on.isoformat(), 'enrollment_details': details.model_dump(),
                         'enrollment_declarations': report_preferences['enrollment_declarations']})
    sections = []
    basic = [('Nome completo', person.name), ('Data de nascimento', date_text(person.birth_date))]
    if detailed:
        basic += [('Nome social', person.social_name), ('CPF', full_cpf(person.cpf) if full_form else masked_cpf(person.cpf)),
                  ('Naturalidade', '/'.join(value for value in [person.birth_city, person.birth_state] if value)),
                  ('Nacionalidade', person.nationality)]
        if full_form:
            basic += [('Idade na emissão', age_text(person.birth_date, issued_on)),
                      ('Sexo', SEX_LABELS.get(person.sex, person.sex)),
                      ('Cor / raça', RACE_LABELS.get(person.race_color, person.race_color)),
                      ('RG / órgão expedidor', ' / '.join(value for value in [person.rg, person.rg_issuer, person.rg_state] if value)),
                      ('Data de expedição do RG', date_text(person.rg_issued_on)),
                      ('Certidão de nascimento', person.birth_certificate)]
        else:
            if person.rg:
                basic += [('RG / órgão expedidor', ' / '.join(value for value in ['***' + person.rg[-2:], person.rg_issuer, person.rg_state] if value))]
            if person.birth_certificate:
                basic += [('Certidão de nascimento', 'Cadastrada')]
    sections.append({'title': 'Identificação do aluno', 'fields': basic})
    if detailed:
        sections.extend([
            {'title': 'Filiação', 'fields': [('Mãe', person.mother_name), ('Pai', person.father_name)]},
            {'title': 'Contatos e endereço', 'fields': [('Telefone principal', person.phone), ('Telefone adicional', person.phone_secondary),
                ('E-mail', person.email), ('Endereço residencial', address(person))]},
        ])
        if full_form:
            sections.append({'title': 'Informações familiares', 'fields': [
                ('Religião', details.religion), ('Reside com', RESIDENCE_LABELS.get(details.resides_with, details.resides_with)),
                ('Outras pessoas com quem reside', details.resides_with_other)]})
            sections.extend(enrollment_health_sections(student, details))
        if full_form or person.emergency_contact_name or person.emergency_contact_phone:
            sections.append({'title': 'Contato de emergência', 'fields': [('Nome', person.emergency_contact_name), ('Telefone', person.emergency_contact_phone)]})
        guardian_data = db.execute(select(m.GuardianLink, m.Person).join(m.Person, and_(m.Person.id == m.GuardianLink.person_id, m.Person.school_id == school.id)).where(
            m.GuardianLink.school_id == school.id, m.GuardianLink.student_id == student.id, m.GuardianLink.active.is_(True)).order_by(m.GuardianLink.primary_contact.desc(), m.Person.name)).all()
        snapshot['guardians'] = []
        if not guardian_data:
            sections.append({'title': 'Pais e responsáveis', 'text': 'Nenhum responsável vinculado ao cadastro.'})
        for index, (link, guardian) in enumerate(guardian_data, 1):
            roles = [caption for attribute, caption in [('legal', 'Legal'), ('financial', 'Financeiro'), ('pickup', 'Autorizado a retirar'), ('primary_contact', 'Contato principal')] if getattr(link, attribute)]
            guardian_fields = [
                ('Vínculo', link.relationship), ('Atribuições', ', '.join(roles) or 'Não definidas'),
                ('Telefone', guardian.phone), ('E-mail', guardian.email),
                ('CPF', full_cpf(guardian.cpf) if full_form else masked_cpf(guardian.cpf)), ('Endereço', address(guardian))]
            if full_form:
                guardian_fields += [('Estado civil', MARITAL_LABELS.get(guardian.marital_status, guardian.marital_status)),
                                    ('Ocupação', guardian.occupation), ('Telefone adicional', guardian.phone_secondary),
                                    ('RG / órgão expedidor', ' / '.join(value for value in [guardian.rg, guardian.rg_issuer, guardian.rg_state] if value))]
            sections.append({'title': f'Responsável {index} - {guardian.name}', 'fields': guardian_fields,
                             'keep_together': full_form})
            snapshot['guardians'].append({'link': output(link), 'person': output(guardian) if full_form else
                {key: getattr(guardian, key) for key in ('name', 'phone', 'email', 'address', 'cpf')}})
        if full_form:
            pickup = [{'name': guardian.name, 'relationship': link.relationship,
                       'phone': ' / '.join(value for value in (guardian.phone, guardian.phone_secondary) if value)}
                      for link, guardian in guardian_data if link.pickup]
            if pickup:
                sections.append({'title': 'Pessoas autorizadas a buscar o aluno', 'columns': [
                    {'key': 'name', 'label': 'Nome', 'width': 2}, {'key': 'relationship', 'label': 'Vínculo'},
                    {'key': 'phone', 'label': 'Contato', 'width': 1.4}], 'rows': pickup})
            else:
                sections.append({'title': 'Pessoas autorizadas a buscar o aluno', 'text': 'Não informado: nenhum vínculo ativo com autorização de retirada cadastrado.'})
            sections.append({'title': 'Autorização de uso de imagem', 'fields': [
                ('Autoriza o uso da imagem do aluno?', answer(details.image_authorization))]})
    if enrollment:
        group = scoped(db, m.ClassGroup, enrollment.class_group_id, school.id)
        year = scoped(db, m.AcademicYear, enrollment.academic_year_id, school.id)
        if full_form:
            title = f'{title} · {year.name}'
        grade = scoped(db, m.Grade, group.grade_id, school.id)
        shift = scoped(db, m.Shift, group.shift_id, school.id)
        unit = scoped(db, m.Unit, group.unit_id, school.id)
        sections.append({'title': 'Dados da matrícula', 'fields': [
            ('Número da matrícula', enrollment.number), ('Situação', ENROLLMENT_LABELS[enrollment.status]),
            ('Ano letivo', year.name), ('Data da matrícula', date_text(enrollment.enrolled_on)),
            ('Série / etapa', grade.name), ('Turma', group.name), ('Turno', shift.name), ('Unidade', unit.name)]})
        if full_form:
            sections[-1]['fields'] += [('Nível de ensino', grade.level), ('Horário de entrada', shift.entry_time),
                                       ('Horário de saída', shift.exit_time)]
        snapshot.update({'enrollment': output(enrollment), 'class_group': output(group), 'year': output(year), 'grade': output(grade), 'shift': output(shift), 'unit': output(unit)})
        if detailed and (enrollment.notes or full_form):
            sections.append({'title': 'Observações da matrícula', 'text': enrollment.notes or 'Não informado'})
    elif detailed:
        history = db.execute(select(m.Enrollment, m.ClassGroup.name, m.AcademicYear.name).join(m.ClassGroup, and_(m.ClassGroup.id == m.Enrollment.class_group_id, m.ClassGroup.school_id == school.id)).join(
            m.AcademicYear, and_(m.AcademicYear.id == m.Enrollment.academic_year_id, m.AcademicYear.school_id == school.id)).where(
            m.Enrollment.school_id == school.id, m.Enrollment.student_id == student.id).order_by(m.Enrollment.enrolled_on.desc(), m.Enrollment.id.desc())).all()
        if history:
            sections.append({'title': 'Vínculos acadêmicos registrados', 'columns': [
                {'key': 'number', 'label': 'Matrícula'}, {'key': 'year', 'label': 'Ano letivo', 'width': .8},
                {'key': 'class_name', 'label': 'Turma', 'width': 1.4}, {'key': 'date', 'label': 'Data'}, {'key': 'status', 'label': 'Situação', 'width': 1.4}],
                'rows': [{'number': e.number, 'year': year_name, 'class_name': group_name, 'date': date_text(e.enrolled_on), 'status': ENROLLMENT_LABELS[e.status]} for e, group_name, year_name in history]})
            latest_group = scoped(db, m.ClassGroup, history[0][0].class_group_id, school.id)
        else:
            sections.append({'title': 'Vínculos acadêmicos', 'text': 'Não há matrícula registrada para este aluno.'})
            latest_group = None
    if kind == 'student_record':
        query = (select(m.EnrollmentEvent, m.Enrollment.number)
                 .join(m.Enrollment, and_(m.Enrollment.id == m.EnrollmentEvent.enrollment_id,
                                          m.Enrollment.school_id == school.id))
                 .where(m.EnrollmentEvent.school_id == school.id, m.Enrollment.student_id == student.id)
                 .order_by(m.EnrollmentEvent.created_at, m.EnrollmentEvent.id))
        actions = {'create':'Cadastro', 'created':'Cadastro', 'activate':'Efetivação', 'reactivate':'Reativação',
                   'change_class':'Mudança de turma', 'suspend':'Suspensão', 'cancel':'Cancelamento',
                   'transfer':'Transferência', 'complete':'Conclusão', 'reenrolled':'Rematrícula',
                   'draft_updated':'Atualização da pré-matrícula', 'legacy_import':'Importação do histórico'}
        events = db.execute(query).all()
        class_ids = {state['class_group_id'] for event, _ in events for state in (event.before, event.after)
                     if isinstance(state, dict) and state.get('class_group_id')}
        group_names = dict(db.execute(select(m.ClassGroup.id, m.ClassGroup.name).where(
            m.ClassGroup.school_id == school.id, m.ClassGroup.id.in_(class_ids))).all())
        timeline = []
        for event, number in events:
            before, after = event.before or {}, event.after or {}
            origin = group_names.get(before.get('class_group_id'))
            target = group_names.get(after.get('class_group_id'))
            classroom = ' → '.join([origin, target]) if origin and target and origin != target else target or origin
            timeline.append({'date': date_text(event.created_at), 'number': number,
                             'action': actions.get(event.action, event.action), 'classroom': classroom,
                             'status': ENROLLMENT_LABELS.get(after.get('status'), '—')})
        if timeline:
            sections.append({'title':'Movimentação escolar', 'columns':[
                {'key':'date','label':'Data'}, {'key':'number','label':'Matrícula'},
                {'key':'action','label':'Movimento','width':1.4}, {'key':'classroom','label':'Turma de origem / destino','width':1.5}, {'key':'status','label':'Situação após registro'}],
                'rows':timeline})
    if detailed:
        from .documents import checklist
        grade_id = group.grade_id if enrollment else (latest_group.grade_id if latest_group else None)
        checks = checklist(db, school.id, student.id, grade_id)
        if checks:
            sections.append({'title': 'Conferência documental', 'columns': [
                {'key': 'document', 'label': 'Documento', 'width': 2.2}, {'key': 'required', 'label': 'Obrigatório'}, {'key': 'status', 'label': 'Situação', 'width': 1.5}],
                'rows': [{'document': check['name'], 'required': 'Sim' if check['required'] else 'Não', 'status': DOCUMENT_LABELS.get(check['status'], 'A conferir')} for check in checks]})
            snapshot['document_checklist'] = checks
        additional = [('Escola anterior', (enrollment.origin_school or student.previous_school)
                       if full_form else student.previous_school)]
        if student.inep_code: additional.append(('Código INEP', student.inep_code))
        if student.authorized_transport: additional.append(('Transporte autorizado', student.authorized_transport))
        if full_form:
            additional += [('NIS', student.nis), ('Observações do aluno', student.student_notes),
                           ('Observações cadastrais', person.notes)]
        sections.append({'title': 'Informações escolares complementares', 'fields': additional})
    if full_form:
        sections.append({'title': 'Declarações do responsável', 'declarations': True,
                         'text': report_preferences['enrollment_declarations'] or 'Não informado.'})
        sections.append({'title': 'Conferência e assinatura', 'fields': [
            ('Local e data', '________________________________, _____/_____/________')]})
    if kind == 'enrollment_declaration':
        sections.append({'title': 'Declaração', 'text': f'Declaramos que {person.name} possui matrícula ativa nesta instituição no período letivo {year.name}, na turma {group.name}, turno {shift.name}, conforme os registros da Secretaria.'})
    elif kind == 'enrollment_receipt':
        sections.append({'title': 'Comprovação do vínculo', 'text': 'Este documento comprova o registro de matrícula ativa na instituição, conforme os dados acadêmicos apresentados.'})
    notes = ['Documento gerado eletronicamente a partir dos dados cadastrados. Não contém assinatura digital.']
    if kind == 'enrollment_form':
        notes.insert(0, 'Ficha administrativa. A situação acima deve ser observada; este documento não substitui a declaração de matrícula ativa.')
    visible_sections = [section for section in sections
                        if section['title'] != 'Informações escolares complementares']
    extras = next((section for section in sections
                   if section['title'] == 'Informações escolares complementares'), None)
    if extras and (full_form or any(value for _, value in extras['fields'])):
        # O pequeno quadro complementar acompanha os demais dados; não deve
        # ocupar uma última página isolada após as tabelas de histórico.
        first_table = next((i for i, section in enumerate(visible_sections) if section.get('columns')),
                           len(visible_sections))
        visible_sections.insert(first_table, extras)
    if kind == 'enrollment_form':
        linked = next(section for section in visible_sections if section['title'] == 'Dados da matrícula')
        visible_sections.remove(linked)
        visible_sections.insert(1, linked)
    content = render_table(school, title, [], [], sections=visible_sections, module='Cadastro e matrícula',
        profile={'name': person.name, 'detail': f'Aluno {student.number} | Situação cadastral: ' + ('Ativo' if student.status == 'active' else 'Inativo')},
        photo=student_photo(db, school.id, person) if detailed else None,
        signatures=['Responsável / aluno maior de idade', 'Secretaria / instituição'] if detailed else ['Secretaria / representante da instituição'],
        notes=notes, notes_title='', issuer=issuer, db=db, kit=detailed, report_family='records' if detailed else '',
        layout='compact_record' if detailed else '',
        orientation=orientation if detailed else 'portrait', reserve_photo=detailed)
    snapshot['report_sections'] = sections
    return content, snapshot
