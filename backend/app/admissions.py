"""Operação interna das inscrições: análise, conciliação cadastral e efetivação auditada."""
from datetime import date
from fastapi import APIRouter, Query, Request, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from .db import now
from sqlalchemy import func, select, update
from . import models as m, schemas, online_schemas as s
from .common import audit, output, number
from .access_security import permissions_for
from .security import DB, Actor, Scope, scoped, require, fail, check_version, lock_school
from .portal import (campaign_output, admission_output, valid_group, add_message, attachment_response,
                     STATUS_LABELS)
from .integration_core import admission_notification

router=APIRouter(prefix='/api/v1/schools/{school_id}',tags=['Secretaria — inscrições online'])

@router.get('/admission-readiness')
def admission_readiness(db:DB,user:Actor,school:Scope):
    require(user,'admissions.read')
    from .portal_access import readiness
    return readiness(db,school)


def check_conclusion_access(user, admission):
    """Na correção o comprovante original é preservado, sem nova emissão."""
    permissions = permissions_for(user)
    if not {'admissions.write', 'enrollments.write'} <= permissions:
        fail(403, 'A conclusão exige permissão para alterar inscrições e matrículas.')
    if admission.contract_correction_open and user.role not in {'admin', 'direction'}:
        fail(403, 'A conclusão da correção exige Direção ou Administração.')
    if admission.contract_template_id and admission.contract_signing_order == 'applicant_first':
        if user.role not in {'admin', 'direction'} or 'documents.generate' not in permissions:
            fail(403, 'A assinatura A1 exige Direção ou Administração com permissão para gerar documentos.')
    if not admission.contract_correction_open and 'documents.write' not in permissions:
        fail(403, 'A efetivação exige permissão para emitir o comprovante de matrícula.')


@router.get('/admissions/{id}/readiness')
def enrollment_readiness(id: str, db: DB, user: Actor, school: Scope):
    require(user, 'admissions.read')
    admission = scoped(db, m.Admission, id, school.id)
    checks = []

    def add(code, label, ready, message, stage, owner='Secretaria'):
        checks.append({'code': code, 'label': label, 'ready': ready, 'message': message,
                       'stage': stage, 'owner': owner})

    def check(code, label, operation, stage, owner='Secretaria', success='Conferido'):
        try:
            operation()
        except HTTPException as exc:
            add(code, label, False, str(exc.detail), stage, owner)
        else:
            add(code, label, True, success, stage, owner)

    if admission.status == 'enrolled':
        enrollment = scoped(db, m.Enrollment, admission.enrollment_id, school.id)
        return {'ready': enrollment.status == 'active', 'checks': [], 'enrolled': True,
                'enrollment_status': enrollment.status}
    if admission.status != 'approved' or not admission.enrollment_id:
        if admission.status in {'draft', 'changes_requested'}:
            message = ('A inscrição está em rascunho. Aguarde o envio pelo portal.' if admission.status == 'draft'
                       else 'Aguarde o reenvio pelo portal após as correções solicitadas.')
            add('approval', 'Envio da inscrição', False, message, 'registry', 'Responsável')
        elif admission.status in {'withdrawn', 'rejected'}:
            add('approval', 'Inscrição encerrada', False,
                'Para retomar a análise, use a opção de reabrir a inscrição e registre o motivo.', 'registry')
        else:
            add('approval', 'Aprovação', False, 'Confira os dados e aprove a inscrição para preparar a matrícula.', 'documents')
        return {'ready': False, 'checks': checks, 'enrolled': False}
    enrollment = scoped(db, m.Enrollment, admission.enrollment_id, school.id)
    correction = admission.contract_correction_open
    if not correction:
        from .admission_reservations import gate
        check('reservation', 'Reserva de vaga', lambda: gate(db, enrollment.id), 'finalize',
              success='Sem reserva de pagamento.' if admission.reservation_status == 'none' else 'Reserva válida.')
        check('payment', 'Pagamento', lambda: payment_gate(db, school.id, enrollment.id), 'charges', 'Financeiro',
              'Sem cobrança obrigatória pendente.')
    if admission.contract_template_id:
        check('contract', 'Contrato e assinatura do responsável', lambda: contract_gate(db, school.id, enrollment.id),
              'contract', 'Secretaria, responsável e Direção')
    else:
        add('contract', 'Contrato', True, 'Não exigido nesta inscrição.', 'contract')
    if not correction and enrollment.status != 'active':
        from .documents import checklist
        from .enrollments import check_activation_student, check_annual_enrollment, check_group
        from .registry import occupancy
        group = scoped(db, m.ClassGroup, enrollment.class_group_id, school.id)
        check('structure', 'Estrutura acadêmica', lambda: check_group(db, group, school.id), 'finalize')
        check('student', 'Aluno e responsável legal',
              lambda: check_activation_student(db, school.id, enrollment.student_id), 'registry')
        if enrollment.status in {'draft', 'cancelled'}:
            check('enrollment', 'Matrícula no ano letivo', lambda: check_annual_enrollment(
                db, school.id, enrollment.student_id, enrollment.academic_year_id, enrollment, user=user), 'finalize')
        else:
            add('enrollment', 'Situação da matrícula', False,
                'Confira a situação atual em Matrículas antes de concluir a inscrição.', 'finalize')
        pending = [x['name'] for x in checklist(db, school.id, enrollment.student_id, group.grade_id) if x['required'] and not x['complete']]
        add('documents', 'Documentação', not (pending and school.document_policy == 'block'),
            'Documentação pendente: ' + ', '.join(pending) if pending else 'Conferida', 'documents', 'Secretaria e responsável')
        has_capacity = occupancy(db, group.id, enrollment.id) < group.capacity or enrollment.status == 'suspended'
        add('capacity', 'Vaga na turma', has_capacity,
            'Disponibilidade conferida na turma' if has_capacity else 'Turma sem vagas disponíveis.', 'finalize')
    needs_a1 = admission.contract_template_id and admission.contract_signing_order == 'applicant_first'
    if needs_a1:
        from .contract_signatures import _certificate, _company_revision
        contract = current_contract(db, admission)
        if not (contract and _company_revision(db, contract)):
            from .security import utc
            certificate = _certificate(db, school.id)
            valid = bool(certificate and utc(certificate.expires_at) > now())
            add('certificate', 'Certificado A1 da escola', valid,
                'Configurado e dentro da validade' if valid else 'A Direção deve configurar um certificado A1 válido.',
                'finalize', 'Direção')
    check('authority', 'Permissão para concluir', lambda: check_conclusion_access(user, admission),
          'finalize', 'Direção' if correction or needs_a1 else 'Secretaria')
    return {'ready': all(item['ready'] for item in checks), 'checks': checks, 'enrolled': False,
            'correction_pending': correction, 'enrollment_status': enrollment.status}


@router.get('/admission-fee-accounts')
def admission_fee_accounts(db: DB, user: Actor, school: Scope):
    require(user, 'admissions.manage')
    rows = db.execute(select(m.IntegrationConnection.id, m.IntegrationConnection.environment).where(
        m.IntegrationConnection.school_id == school.id, m.IntegrationConnection.provider == 'asaas',
        m.IntegrationConnection.enabled.is_(True)).order_by(m.IntegrationConnection.id))
    return {'items': [{'id': row.id, 'environment': row.environment} for row in rows]}


@router.get('/admission-campaigns')
def campaigns(db:DB,user:Actor,school:Scope):
    require(user,'admissions.read')
    return [campaign_output(db,x,private=True) for x in db.scalars(select(m.AdmissionCampaign).where(m.AdmissionCampaign.school_id==school.id).order_by(m.AdmissionCampaign.created_at.desc()))]

def validate_campaign_contract(template, year_id, starts_on, ends_on, status_code):
    from .contract_templates import _is_contract_kind
    if not template.active or not template.require_signature or not _is_contract_kind(template.kind):
        fail(status_code, 'Selecione um modelo de contrato ativo que exija assinatura.')
    if template.academic_year_id and template.academic_year_id != year_id:
        fail(status_code, 'O contrato deve pertencer ao mesmo ano letivo da turma.')
    if (template.valid_from and template.valid_from > ends_on) or (template.valid_until and template.valid_until < starts_on):
        fail(status_code, 'A vigência do contrato não abrange a data ou o período selecionado.')


def validate_campaign(db,school,data):
    from .enrollments import check_group
    years=set()
    for id in data.class_group_ids:
        group=scoped(db,m.ClassGroup,id,school.id);check_group(db,group,school.id);years.add(group.academic_year_id)
    if len(years)>1:fail(422,'Crie um processo separado para cada ano letivo.')
    if data.academic_year_id and data.academic_year_id not in years:
        fail(422,'As turmas devem pertencer ao período letivo selecionado.')
    # Compatibilidade com clientes antigos: a oferta ainda deve definir um único período.
    data.academic_year_id=next(iter(years))
    if data.contract_template_id:
        template=scoped(db,m.DocumentTemplate,data.contract_template_id,school.id)
        validate_campaign_contract(template, data.academic_year_id, data.opens_on, data.closes_on, 422)

@router.post('/admission-campaigns',status_code=201)
def create_campaign(data:s.CampaignInput,db:DB,user:Actor,school:Scope,request:Request):
    require(user,'admissions.manage');validate_campaign(db,school,data)
    from .admission_fees import configure
    obj=m.AdmissionCampaign(school_id=school.id,**data.model_dump())
    configure(db,school,obj,user)
    db.add(obj);db.flush()
    audit(db,request,user,'admission_campaign.created',obj,school.id)
    return campaign_output(db,obj,private=True)

@router.patch('/admission-campaigns/{id}')
def edit_campaign(id:str,data:s.CampaignEdit,db:DB,user:Actor,school:Scope,request:Request):
    require(user,'admissions.manage');lock_school(db,school.id);obj=scoped(db,m.AdmissionCampaign,id,school.id);check_version(obj,data.version);validate_campaign(db,school,data)
    if obj.academic_year_id and obj.academic_year_id!=data.academic_year_id and db.scalar(select(m.Admission.id).where(m.Admission.campaign_id==obj.id).limit(1)):
        fail(409,'Este processo já possui inscrições. Crie outro processo para mudar o período letivo.')
    if obj.slug!=data.slug:fail(409,'O endereço público é estável; crie outro processo para trocar o endereço.')
    if obj.privacy_notice!=data.privacy_notice and obj.terms_version==data.terms_version:fail(422,'Incremente a versão dos termos ao alterar o aviso de privacidade.')
    # Older clients must not reset a publication's explicit visibility choice.
    excluded={'version'}
    fee_fields={'fee_enabled','fee_amount','fee_billing_type','fee_due_days','fee_connection_id'}
    excluded.update(fee_fields - data.model_fields_set)
    if 'show_student_portal_button' not in data.model_fields_set:excluded.add('show_student_portal_button')
    for key,value in data.model_dump(exclude=excluded).items():setattr(obj,key,value)
    if fee_fields & data.model_fields_set:
        from .admission_fees import configure
        configure(db,school,obj,user)
    obj.version+=1;audit(db,request,user,'admission_campaign.updated',obj,school.id)
    return campaign_output(db,obj,private=True)

@router.get('/admissions-summary')
def summary(db:DB,user:Actor,school:Scope,academic_year_id:str=''):
    require(user,'admissions.read')
    query = select(m.Admission.status, func.count()).where(m.Admission.school_id == school.id)
    if academic_year_id:
        from .dashboard import admissions_in_year
        scoped(db, m.AcademicYear, academic_year_id, school.id)
        query = query.where(admissions_in_year(school.id, academic_year_id))
    counts = dict(db.execute(query.group_by(m.Admission.status)).all())
    return {'counts':counts,'total':sum(counts.values()),'awaiting_review':sum(counts.get(x,0) for x in ('submitted','under_review','changes_requested')),'waitlisted':counts.get('waitlisted',0),'enrolled':counts.get('enrolled',0)}

@router.get('/admissions')
def list_admissions(db:DB,user:Actor,school:Scope,q:str=Query('',max_length=160),status:str='',campaign_id:str='',academic_year_id:str='',unit_id:str='',page:int=Query(1,ge=1),page_size:int=Query(30,ge=1,le=100)):
    require(user,'admissions.read')
    stmt=select(m.Admission).where(m.Admission.school_id==school.id)
    if academic_year_id or unit_id:
        stmt=stmt.join(m.ClassGroup,m.ClassGroup.id==m.Admission.class_group_id).where(m.ClassGroup.school_id==school.id)
        if academic_year_id:stmt=stmt.where(m.ClassGroup.academic_year_id==academic_year_id)
        if unit_id:stmt=stmt.where(m.ClassGroup.unit_id==unit_id)
    if status:
        if status not in STATUS_LABELS:fail(422,'Situação inválida.')
        stmt=stmt.where(m.Admission.status==status)
    if campaign_id:stmt=stmt.where(m.Admission.campaign_id==campaign_id)
    if q.strip():stmt=stmt.where(m.Admission.student_data['name'].as_string().icontains(q.strip(),autoescape=True)|m.Admission.number.icontains(q.strip(),autoescape=True))
    total=db.scalar(select(func.count()).select_from(stmt.subquery()))
    return {'items':[admission_output(db,x,False) for x in db.scalars(stmt.order_by(m.Admission.submitted_at.asc(),m.Admission.created_at.asc()).offset((page-1)*page_size).limit(page_size))],'total':total,'page':page,'page_size':page_size}

@router.get('/admissions/{id}')
def detail(id:str,db:DB,user:Actor,school:Scope,request:Request):
    require(user,'admissions.read');obj=scoped(db,m.Admission,id,school.id)
    audit(db,request,user,'admission.viewed',obj,school.id)
    return admission_output(db,obj,False)

@router.post('/admissions/{id}/actions')
def action(id:str,data:s.AdmissionAction,db:DB,user:Actor,school:Scope,request:Request):
    require(user,'admissions.write');lock_school(db,school.id);obj=scoped(db,m.Admission,id,school.id);check_version(obj,data.version)
    transitions={'review':({'submitted','waitlisted'},'under_review'),'request_changes':({'submitted','under_review','waitlisted'},'changes_requested'),'waitlist':({'submitted','under_review'},'waitlisted'),'reject':({'submitted','under_review','waitlisted','changes_requested'},'rejected'),'withdraw':({'draft','submitted','under_review','waitlisted','changes_requested'},'withdrawn')}
    sources,target=transitions[data.action]
    if obj.status not in sources:fail(409,'Ação não permitida para a situação atual.')
    before=obj.status;obj.status=target;obj.reviewed_by=user.id;obj.version+=1
    add_message(db,obj,data.reason,target,user=user)
    audit(db,request,user,'admission.'+data.action,obj,school.id,{'before':before,'after':target,'reason':data.reason})
    admission_notification(db,obj,f'Inscrição {obj.number}: {STATUS_LABELS[target]}.',target)
    db.flush();return admission_output(db,obj,False)

@router.post('/admissions/{id}/reopen')
def reopen_admission(id: str, data: s.FinalizeAdmission, db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'admissions.write'); lock_school(db, school.id)
    obj = scoped(db, m.Admission, id, school.id); check_version(obj, data.version)
    before = obj.status
    correction = before == 'enrolled'
    if correction:
        require(user, 'enrollments.write')
        if user.role not in {'admin', 'direction'}:
            fail(403, 'A correção de inscrição efetivada exige Direção ou Administração.')
        if not obj.enrollment_id:
            fail(409, 'A inscrição efetivada não possui vínculo acadêmico para correção.')
        scoped(db, m.Enrollment, obj.enrollment_id, school.id)
        target = 'approved'
        text = 'A inscrição foi reaberta para correção pela escola. A matrícula e o histórico acadêmico foram preservados. '
    elif before in {'rejected', 'withdrawn'}:
        if obj.enrollment_id or obj.student_id:
            fail(409, 'Esta inscrição já possui vínculo acadêmico. Confira o cadastro antes de reabrir.')
        target = 'changes_requested'
        text = 'A inscrição foi reaberta. Confira os dados no portal e envie novamente para análise. '
    else:
        fail(409, 'A inscrição já está aberta. Continue a etapa atual ou use Reabrir contrato para corrigir a via emitida.')
    changed = db.execute(update(m.Admission).where(m.Admission.id == obj.id,
        m.Admission.school_id == school.id, m.Admission.version == data.version,
        m.Admission.status == before).values(status=target, contract_correction_open=correction,
            reviewed_by=user.id, version=data.version + 1))
    if changed.rowcount != 1:
        fail(409, 'O registro foi alterado por outro usuário. Recarregue antes de salvar.')
    db.refresh(obj)
    add_message(db, obj, text + data.reason, 'reopened', user=user)
    audit(db, request, user, 'admission.reopened', obj, school.id,
        {'before': before, 'after': target, 'reason': data.reason, 'enrollment_id': obj.enrollment_id})
    admission_notification(db, obj, f'Inscrição {obj.number} reaberta para correção.', 'reopened-' + str(obj.version))
    db.flush(); return admission_output(db, obj, False)


@router.post('/admissions/{id}/contract-reopen')
def reopen_admission_contract(id: str, data: s.FinalizeAdmission, db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'admissions.write'); lock_school(db, school.id)
    obj = scoped(db, m.Admission, id, school.id); check_version(obj, data.version)
    if obj.status not in {'approved', 'enrolled'} or not obj.enrollment_id or not obj.contract_template_id:
        fail(409, 'A inscrição não possui contrato aprovado para reabrir.')
    document = current_contract(db, obj)
    if not document:
        fail(409, 'Não há via vigente para reabrir. Continue o preenchimento e a emissão do contrato.')
    from .contract_reopening import ContractReopenInput, reopen_contract
    reopen_contract(document.id, ContractReopenInput(version=document.version, reason=data.reason), db, user, school, request)
    db.refresh(obj)
    return admission_output(db, obj, False)


@router.post('/admissions/{id}/messages',status_code=201)
def message(id:str,data:s.MessageInput,db:DB,user:Actor,school:Scope,request:Request):
    require(user,'admissions.write');obj=scoped(db,m.Admission,id,school.id)
    add_message(db,obj,data.text,user=user,internal=data.internal)
    audit(db,request,user,'admission.message',obj,school.id,{'internal':data.internal})
    if not data.internal:
        # Cada mensagem recebe identificador próprio para deduplicação de notificação.
        from .db import uid
        admission_notification(db,obj,f'Uma mensagem da Secretaria está disponível na inscrição {obj.number}.','message-'+uid())
    db.flush();return admission_output(db,obj,False)

@router.get('/admissions/{id}/attachments/{attachment_id}')
def attachment(id:str,attachment_id:str,db:DB,user:Actor,school:Scope,request:Request):
    require(user,'admissions.read');obj=scoped(db,m.Admission,id,school.id)
    item=scoped(db,m.AdmissionAttachment,attachment_id,school.id)
    if item.admission_id!=obj.id:fail(404,'Anexo não encontrado.')
    audit(db,request,user,'admission.attachment.downloaded',item,school.id)
    return attachment_response(item)

@router.post('/admissions/{id}/attachments/{attachment_id}/review')
def attachment_review(id:str,attachment_id:str,data:s.AttachmentReview,db:DB,user:Actor,school:Scope,request:Request):
    require(user,'documents.validate');lock_school(db,school.id);obj=scoped(db,m.Admission,id,school.id)
    if obj.status not in ('submitted','under_review','waitlisted','changes_requested'):fail(409,'Revise antes da aprovação; depois, use Documentação do aluno.')
    item=scoped(db,m.AdmissionAttachment,attachment_id,school.id);check_version(item,data.version)
    if item.admission_id!=obj.id or not item.active:fail(404,'Anexo não encontrado.')
    item.review_status=data.status;item.review_note=data.note;item.version+=1
    audit(db,request,user,'admission.attachment.reviewed',item,school.id,{'status':data.status,'note':data.note})
    return output(item,('storage_key',))

@router.post('/admissions/{id}/approve')
def approve(id:str,data:s.Approval,db:DB,user:Actor,school:Scope,request:Request):
    require(user,'admissions.write');require(user,'enrollments.write');lock_school(db,school.id)
    obj=scoped(db,m.Admission,id,school.id)
    if obj.status in ('approved','enrolled') and obj.enrollment_id:
        if data.financial_person_id and db.get(m.Enrollment, obj.enrollment_id).financial_person_id != data.financial_person_id:
            fail(409, 'A inscrição já foi aprovada com outro pagador.')
        return admission_output(db,obj,False)
    check_version(obj,data.version)
    if obj.status not in ('submitted','under_review','waitlisted'):fail(409,'Inscrição não está pronta para aprovação.')
    campaign=db.get(m.AdmissionCampaign,obj.campaign_id)
    group=valid_group(db,campaign,data.class_group_id or obj.class_group_id)
    if campaign.contract_template_id:
        template=scoped(db,m.DocumentTemplate,campaign.contract_template_id,school.id)
        approval_day = date.today()
        validate_campaign_contract(template, group.academic_year_id, approval_day, approval_day, 409)
        revision=db.scalar(select(m.DocumentTemplateRevision).where(
            m.DocumentTemplateRevision.school_id==school.id,
            m.DocumentTemplateRevision.template_id==template.id,
            m.DocumentTemplateRevision.version_number==template.version))
        if not revision:fail(409,'A revisão do modelo de contrato está indisponível.')
    from .registry import occupancy
    if occupancy(db,group.id)>=group.capacity:fail(409,'Turma sem vagas. Utilize a lista de espera ou escolha outra turma oferecida.')
    parent=db.get(m.PortalAccount,obj.account_id)
    guardian_data=obj.guardian_snapshot
    if not guardian_data or not obj.consent.get('legal_responsibility'):fail(409,'Inscrição ainda não possui declarações de responsabilidade.')
    # Uma coincidência de CPF exige conciliação explícita pela Secretaria.
    if data.existing_guardian_id:
        guardian=scoped(db,m.Person,data.existing_guardian_id,school.id)
        if guardian_data.get('cpf') and guardian.cpf!=guardian_data['cpf']:fail(422,'CPF do responsável selecionado diverge da inscrição.')
        guardian.is_guardian=True
    else:
        if guardian_data.get('cpf') and db.scalar(select(m.Person.id).where(m.Person.school_id==school.id,m.Person.cpf==guardian_data['cpf'])):
            fail(409,'CPF de responsável já cadastrado. Confira a identidade e selecione o responsável em Conciliar com cadastro já existente.')
        validated_guardian=schemas.PersonInput.model_validate({**{k:guardian_data[k] for k in s.GuardianDetails.model_fields if k in guardian_data},**{k:guardian_data.get(k) or (None if k=='cpf' else '') for k in ('name','cpf','email','phone','address')},'is_guardian':True})
        guardian=m.Person(school_id=school.id,**validated_guardian.model_dump(exclude={'person_types'}))
        db.add(guardian);db.flush()
    from .people import ensure_person_type
    ensure_person_type(db, guardian, 'guardian')
    child=dict(obj.student_data);previous_school=child.pop('previous_school','')
    student_profile=s.StudentProfile.model_validate(child.pop('student_profile',None) or {})
    validated=schemas.PersonInput.model_validate(child)
    if data.existing_student_id:
        student=scoped(db,m.Student,data.existing_student_id,school.id)
        person=db.get(m.Person,student.person_id)
        if validated.cpf and person.cpf!=validated.cpf:fail(422,'CPF do aluno selecionado diverge da inscrição.')
        if person.birth_date!=validated.birth_date:fail(422,'Nascimento do aluno selecionado diverge da inscrição.')
        if student.status!='active':fail(409,'Cadastro do aluno está arquivado.')
    else:
        if validated.cpf and db.scalar(select(m.Person.id).where(m.Person.school_id==school.id,m.Person.cpf==validated.cpf)):
            fail(409,'CPF de aluno já cadastrado. Confira a identidade e selecione o aluno em Conciliar com cadastro já existente.')
        person_values=validated.model_dump(exclude={'person_types'})
        person_values['is_guardian']=False
        person=m.Person(school_id=school.id,**person_values);db.add(person);db.flush()
        student=m.Student(school_id=school.id,person_id=person.id,number=number(db,school.id,'student','ALU-'),previous_school=previous_school,
            **student_profile.model_dump(mode='json'))
        db.add(student);db.flush()
    ensure_person_type(db, person, 'student')
    if guardian.id==student.person_id:fail(422,'Responsável e aluno devem ser pessoas distintas neste fluxo.')
    link=db.scalar(select(m.GuardianLink).where(m.GuardianLink.student_id==student.id,m.GuardianLink.person_id==guardian.id))
    payer_id = data.financial_person_id or guardian.id
    separate = payer_id != guardian.id
    if separate:
        if not guardian.active or not guardian.cpf or guardian.cpf != guardian_data.get('cpf') or guardian.cpf != parent.cpf:
            fail(409, 'Confirme o CPF do titular da inscrição antes de selecionar outro pagador.')
        payer = db.scalar(select(m.Person).join(m.GuardianLink, m.GuardianLink.person_id == m.Person.id).where(
            m.Person.id == payer_id, m.Person.school_id == school.id, m.Person.active.is_(True),
            m.GuardianLink.student_id == student.id, m.GuardianLink.school_id == school.id,
            m.GuardianLink.active.is_(True), m.GuardianLink.financial.is_(True)))
        if not payer:
            fail(422, 'Selecione um responsável financeiro ativo já vinculado a este aluno.')
        obj.guardian_snapshot = {**guardian_data, 'signer_person_id': guardian.id}
    if link:
        if not (link.active and link.legal and (separate or link.financial)):
            fail(409, 'O vínculo cadastrado do titular não reúne responsabilidade legal e financeira ativa. '
                      'Confira os papéis na ficha do aluno antes de aprovar a inscrição.')
    else:
        active_links = select(m.GuardianLink).where(m.GuardianLink.school_id == school.id,
                         m.GuardianLink.student_id == student.id, m.GuardianLink.active.is_(True))
        current_links = db.scalars(active_links).all() if data.existing_student_id else []
        if not separate and any(current.financial for current in current_links):
            fail(409, 'O aluno já tem outro responsável financeiro. Confira os vínculos na ficha do aluno '
                      'antes de atribuir ao titular a responsabilidade por esta matrícula.')
        link = m.GuardianLink(school_id=school.id, student_id=student.id, person_id=guardian.id,
                              relationship=obj.relationship, legal=True, financial=not separate,
                              primary_contact=not any(current.primary_contact for current in current_links))
        db.add(link)
    db.flush()
    from .enrollments import create_record
    enrollment=create_record(schemas.EnrollmentInput(student_id=student.id,class_group_id=group.id,enrolled_on=date.today(),financial_person_id=payer_id,notes='Origem online: '+obj.number),school,db,user,request)
    from .documents import write_file
    from .config import settings
    import hashlib
    for item in db.scalars(select(m.AdmissionAttachment).where(m.AdmissionAttachment.admission_id==obj.id,m.AdmissionAttachment.active.is_(True),m.AdmissionAttachment.review_status!='rejected')):
        from .storage import read_bytes
        try:raw=read_bytes(item)
        except (FileNotFoundError,KeyError):fail(409,'Anexo indisponível: '+item.original_name)
        if hashlib.sha256(raw).hexdigest()!=item.sha256:fail(409,'Anexo com integridade inválida.')
        stored=write_file(db,school.id,user.id,item.original_name,item.mime_type,raw)
        doc=m.StudentDocument(school_id=school.id,student_id=student.id,document_type_id=item.document_type_id,file_id=stored.id,status=item.review_status,validated_by=user.id if item.review_status=='validated' else None,notes='Importado da inscrição '+obj.number+'; '+item.review_note)
        db.add(doc);db.flush();item.student_document_id=doc.id
    obj.status='approved';obj.student_id=student.id;obj.enrollment_id=enrollment.id;obj.class_group_id=group.id;obj.reviewed_by=user.id;obj.version+=1
    obj.contract_signing_order='applicant_first'
    from .admission_reservations import start
    start(db,obj,campaign)
    if campaign.contract_template_id:
        obj.contract_template_id=template.id
        obj.contract_template_version=revision.version_number
        obj.contract_template_revision_sha256=revision.sha256
    # Vincula apenas cobranças deste processo, nunca as de outros alunos da família.
    for charge in db.scalars(select(m.BankCharge).where(m.BankCharge.admission_id==obj.id,m.BankCharge.school_id==school.id)):charge.enrollment_id=enrollment.id
    add_message(db,obj,'Inscrição aprovada. A Secretaria está concluindo a matrícula.','approved',user=user)
    if data.existing_student_id and obj.student_data.get('student_profile'):
        add_message(db,obj,'Os dados complementares declarados nesta inscrição foram preservados para conferência. O cadastro existente do aluno não foi sobrescrito. Confira eventuais diferenças na ficha do aluno.', 'profile_review', user=user, internal=True)
    audit(db,request,user,'admission.approved',obj,school.id,{'reason':data.reason,'identity_confirmed':True,'student_profile_imported':not bool(data.existing_student_id),'student_id':student.id,'guardian_id':guardian.id,'financial_person_id':payer_id,'enrollment_id':enrollment.id})
    admission_notification(db,obj,f'Inscrição {obj.number} aprovada. A matrícula está em preparação.','approved')
    db.flush();return admission_output(db,obj,False)

@router.post('/admissions/{id}/finalize')
def finalize(id:str,data:s.FinalizeAdmission,db:DB,user:Actor,school:Scope,request:Request):
    require(user,'admissions.write');require(user,'enrollments.write');lock_school(db,school.id)
    obj=scoped(db,m.Admission,id,school.id)
    if obj.status=='enrolled':return admission_output(db,obj,False)
    check_version(obj,data.version)
    if obj.status!='approved' or not obj.enrollment_id:fail(409,'Aprove a inscrição antes da efetivação.')
    correction = obj.contract_correction_open
    check_conclusion_access(user, obj)
    from .enrollments import activation_validation, apply_movement, check_group
    enrollment=scoped(db,m.Enrollment,obj.enrollment_id,school.id)
    if not correction and enrollment.status!='active':
        if enrollment.status not in {'draft', 'cancelled'}:
            fail(409, 'Confira a situação atual em Matrículas antes de concluir a inscrição.')
        group = scoped(db, m.ClassGroup, enrollment.class_group_id, school.id)
        check_group(db, group, school.id)
        # Inclui reserva, pagamento e assinatura do responsável antes de aplicar o A1.
        activation_validation(db,school,enrollment,group,institution_required=False,user=user)
    else:
        if not correction:
            from .admission_reservations import gate
            gate(db, obj.enrollment_id)
            payment_gate(db, school.id, obj.enrollment_id)
        contract_gate(db, school.id, obj.enrollment_id)
    if obj.contract_signing_order=='applicant_first' and obj.contract_template_id:
        from .contract_signatures import auto_sign_issued_document
        contract=current_contract(db,obj)
        auto_sign_issued_document(db,contract,user.id,request)
    if not correction:
        if enrollment.status!='active':
            apply_movement(enrollment,schemas.MovementInput(version=enrollment.version,action='reactivate' if enrollment.status=='cancelled' else 'activate',reason=data.reason),db,user,school,request)
        # A correção preserva o comprovante emitido na efetivação original.
        from .documents import issue
        issue(obj.student_id,schemas.IssueInput(kind='enrollment_receipt',enrollment_id=enrollment.id),db,user,school,request)
    obj.status='enrolled';obj.contract_correction_open=False;obj.version+=1;obj.reviewed_by=user.id
    message = ('Correção concluída. A matrícula e seu histórico foram preservados.' if correction
               else 'Matrícula efetivada. O comprovante está disponível no portal.')
    add_message(db,obj,message,'correction_completed' if correction else 'enrolled',user=user)
    audit(db,request,user,'admission.correction_completed' if correction else 'admission.enrolled',obj,school.id,
          {'reason':data.reason,'enrollment_id':enrollment.id})
    admission_notification(db,obj,message,'correction-completed-'+str(obj.version) if correction else 'enrolled')
    db.flush();return admission_output(db,obj,False)


def current_contract(db, admission):
    return db.scalar(select(m.IssuedDocument).where(
        m.IssuedDocument.school_id == admission.school_id,
        m.IssuedDocument.enrollment_id == admission.enrollment_id,
        m.IssuedDocument.template_id == admission.contract_template_id,
        m.IssuedDocument.template_version == str(admission.contract_template_version),
        m.IssuedDocument.superseded_at.is_(None), m.IssuedDocument.history_removed_at.is_(None),
    ).order_by(m.IssuedDocument.created_at.desc(), m.IssuedDocument.id.desc()))


def payment_gate(db,school_id,enrollment_id):
    obj=db.scalar(select(m.Admission).where(m.Admission.school_id==school_id,m.Admission.enrollment_id==enrollment_id))
    query=select(m.BankCharge).where(m.BankCharge.school_id==school_id,m.BankCharge.required_for_enrollment.is_(True),m.BankCharge.status!='cancelled')
    query=query.where((m.BankCharge.enrollment_id==enrollment_id)|(m.BankCharge.admission_id==obj.id)) if obj else query.where(m.BankCharge.enrollment_id==enrollment_id)
    charges=list(db.scalars(query))
    campaign=db.get(m.AdmissionCampaign,obj.campaign_id) if obj else None
    if campaign and campaign.require_payment_before_enrollment and not charges:
        fail(409,'Cadastre a cobrança obrigatória antes de efetivar a matrícula.')
    from .admission_reservations import received
    if any(not received(charge) for charge in charges):
        fail(409,'Pagamento obrigatório ainda não recebido/conciliado. Confirmado não equivale a recebido.')


def contract_gate(db, school_id, enrollment_id, institution_required=False):
    """O contrato vinculante é a revisão imutável fixada ao aprovar a inscrição."""
    admission=db.scalar(select(m.Admission).where(
        m.Admission.school_id==school_id,m.Admission.enrollment_id==enrollment_id))
    if not admission or not admission.contract_template_id:
        return
    issued=current_contract(db,admission)
    if not issued:
        fail(409,'Emita o contrato da revisão vinculada à inscrição antes de efetivar a matrícula.')
    if (issued.snapshot or {}).get('template_revision_sha256') != admission.contract_template_revision_sha256:
        fail(409,'A revisão do contrato emitido difere daquela aprovada para a inscrição.')
    from .contract_signatures import contract_signature_ready
    enrollment=db.get(m.Enrollment,enrollment_id)
    from .admission_parties import signer
    guardian = signer(db, admission, enrollment)
    if not guardian or not guardian.cpf:
        fail(409,'Confirme o CPF do titular signatário antes da assinatura do contrato.')
    if institution_required and admission.contract_signing_order=='applicant_first':
        from .contract_signatures import _company_revision
        if not _company_revision(db,issued):fail(409,'Conclua a inscrição online para aplicar a assinatura A1 institucional final.')
    if not contract_signature_ready(db,issued,guardian.cpf):
        messages = {
            'unsigned': ('Aguarde a assinatura do responsável na via emitida.' if admission.contract_signing_order == 'applicant_first'
                         else 'Aplique a assinatura da escola antes de enviar o contrato ao responsável.'),
            'company_signed': 'Aguarde a assinatura do responsável na via assinada pela escola.',
            'pending_validation': 'Confira a assinatura recebida em Conferência de assinaturas.',
            'rejected': 'A assinatura foi devolvida para correção. Aguarde o reenvio pelo responsável.',
        }
        fail(409, messages.get(issued.signature_status,
            'Não foi possível confirmar as assinaturas da via vigente. Confira o arquivo e os dados do signatário.'))


@router.post('/admissions/{id}/reservation')
def renew_reservation(id:str,data:s.FinalizeAdmission,db:DB,user:Actor,school:Scope,request:Request):
    require(user,'admissions.write');require(user,'enrollments.write');lock_school(db,school.id)
    obj=scoped(db,m.Admission,id,school.id);check_version(obj,data.version)
    if obj.status!='approved' or not obj.enrollment_id:fail(409,'Somente inscrições aprovadas podem reservar vagas.')
    from .admission_reservations import start, state
    from .registry import occupancy
    enrollment=scoped(db,m.Enrollment,obj.enrollment_id,school.id)
    campaign = db.get(m.AdmissionCampaign, obj.campaign_id)
    group=valid_group(db,campaign,obj.class_group_id)
    if enrollment.status not in ('draft','cancelled'):fail(409,'A matrícula não está em preparação ou cancelada para revisão.')
    previous_state = state(obj)
    if previous_state in ('held','paid'):fail(409,'A reserva ainda está válida.')
    if previous_state == 'none' and not campaign.require_payment_before_enrollment:
        fail(409, 'Esta inscrição não possui reserva de pagamento para revisar.')
    if occupancy(db,group.id,enrollment.id)>=group.capacity:fail(409,'Turma sem vagas. Não foi possível renovar a reserva.')
    start(db, obj, campaign, reviewed=True)
    obj.version+=1
    message = ('A Secretaria conferiu a disponibilidade de vaga. O processo não exige mais reserva para pagamento.'
               if obj.reservation_status == 'none' else 'Reserva de vaga revista pela Secretaria. Confira o prazo para pagamento.')
    add_message(db, obj, message, 'reservation', user=user)
    audit(db, request, user, 'admission.reservation_renewed', obj, school.id,
          {'reason': data.reason, 'before': previous_state, 'after': obj.reservation_status})
    db.flush();return admission_output(db,obj,False)


@router.post('/admissions/{id}/contract-revision')
def revise_contract(id:str,data:s.ContractRevisionInput,db:DB,user:Actor,school:Scope,request:Request):
    require(user,'admissions.write');require(user,'documents.generate')
    if user.role not in {'admin','direction'}:fail(403,'A revisão do contrato vinculado exige direção ou administração.')
    lock_school(db,school.id);obj=scoped(db,m.Admission,id,school.id)
    if obj.status!='approved' or not obj.enrollment_id:
        fail(409,'Reabra a inscrição para corrigir o contrato após a efetivação.')
    enrollment=scoped(db,m.Enrollment,obj.enrollment_id,school.id)
    if not obj.contract_correction_open and enrollment.status not in ('draft','cancelled'):fail(409,'Reabra a inscrição para corrigir o contrato após a efetivação.')
    target_id=data.template_id or obj.contract_template_id
    if not target_id:fail(422,'Selecione o modelo de contrato para esta matrícula.')
    if target_id==obj.contract_template_id and obj.contract_template_version==data.template_version:
        return admission_output(db,obj,False)
    check_version(obj,data.version)
    template=scoped(db,m.DocumentTemplate,target_id,school.id)
    if not template.active or not template.require_signature or template.version!=data.template_version:
        fail(409,'Selecione a revisão atual de um modelo ativo que exija assinatura.')
    if template.academic_year_id and template.academic_year_id!=enrollment.academic_year_id:
        fail(409,'A nova revisão não corresponde ao ano letivo da matrícula.')
    from .contract_templates import _applicable, _is_contract_kind
    if not _is_contract_kind(template.kind) or not _applicable(template,enrollment):
        fail(409,'Selecione um contrato vigente e compatível com esta matrícula.')
    if target_id==obj.contract_template_id and obj.contract_template_version and data.template_version<obj.contract_template_version:
        fail(409,'A revisão contratual não pode retroceder.')
    revision=db.scalar(select(m.DocumentTemplateRevision).where(
        m.DocumentTemplateRevision.template_id==template.id,m.DocumentTemplateRevision.school_id==school.id,
        m.DocumentTemplateRevision.version_number==data.template_version))
    if not revision:fail(409,'A revisão imutável do modelo está indisponível.')
    issued=db.scalar(select(m.IssuedDocument).where(m.IssuedDocument.school_id==school.id,
        m.IssuedDocument.enrollment_id==enrollment.id,m.IssuedDocument.template_id==template.id,
        m.IssuedDocument.template_version==str(data.template_version)).limit(1))
    if issued:
        fail(409,'Esta revisão já possui via emitida. Crie outra revisão para iniciar um reenvio inequívoco.')
    previous = db.scalar(select(m.IssuedDocument).where(
        m.IssuedDocument.school_id == school.id,
        m.IssuedDocument.enrollment_id == enrollment.id,
        m.IssuedDocument.template_id == obj.contract_template_id,
        m.IssuedDocument.template_version == str(obj.contract_template_version),
        m.IssuedDocument.superseded_at.is_(None), m.IssuedDocument.history_removed_at.is_(None)).limit(1))
    before={'template_id':obj.contract_template_id,'version':obj.contract_template_version,'sha256':obj.contract_template_revision_sha256}
    # CAS complementa o lock da escola e não permite gravar uma revisão baseada
    # em uma versão que outra requisição já substituiu.
    result = db.execute(update(m.Admission).where(
        m.Admission.id == obj.id, m.Admission.school_id == school.id,
        m.Admission.version == data.version, m.Admission.status == 'approved').values(
            contract_template_id=template.id, contract_template_version=revision.version_number,
            contract_template_revision_sha256=revision.sha256, contract_signing_order='applicant_first',
            reviewed_by=user.id, version=data.version + 1))
    if result.rowcount != 1:
        fail(409, 'O registro foi alterado por outro usuário. Recarregue antes de salvar.')
    db.refresh(obj)
    if previous and previous.superseded_at is None:
        previous.superseded_at = now()
    add_message(db,obj,'Revisão do contrato selecionada pela Secretaria. '+data.reason,
        'contract_revision',user=user,internal=True)
    audit(db,request,user,'admission.contract_revision_changed',obj,school.id,
        {'before':before,'superseded_document_id':previous.id if previous else None,'after':{'template_id':template.id,'version':revision.version_number,'sha256':revision.sha256},'reason':data.reason})
    db.flush();return admission_output(db,obj,False)

class ContractHistoryPolicyInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    allow_removal: bool = Field(strict=True)


class ContractHistoryRemovalInput(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    reason: str = Field(min_length=10, max_length=1000)


@router.get('/contract-history/policy')
def contract_history_policy(db: DB, user: Actor, school: Scope):
    require(user, 'admissions.read')
    from .contract_history import is_installation_owner
    company = db.get(m.Company, school.company_id)
    return {'allow_removal': company.allow_contract_history_removal,
            'can_manage': is_installation_owner(db, user)}


@router.put('/contract-history/policy')
def set_contract_history_policy(data: ContractHistoryPolicyInput, db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'schools.manage')
    from .contract_history import is_installation_owner
    if not is_installation_owner(db, user):
        fail(403, 'Somente o administrador original comprovado da instalação pode alterar esta política.')
    lock_school(db, school.id)
    company = db.scalar(select(m.Company).where(m.Company.id == school.company_id)
                        .with_for_update().execution_options(populate_existing=True))
    if company.allow_contract_history_removal != data.allow_removal:
        before = company.allow_contract_history_removal
        company.allow_contract_history_removal = data.allow_removal
        audit(db, request, user, 'contract_history.policy_changed', company, school.id,
              {'before': before, 'after': data.allow_removal})
    return {'allow_removal': company.allow_contract_history_removal, 'can_manage': True}


@router.post('/admissions/{id}/issued/{document_id}/remove-history')
def remove_contract_history(id: str, document_id: str, data: ContractHistoryRemovalInput,
                            db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'schools.manage')
    from .contract_history import ensure_removable, is_installation_owner
    if not is_installation_owner(db, user):
        fail(403, 'Somente o administrador original comprovado da instalação pode remover esta via.')
    lock_school(db, school.id)
    company = db.scalar(select(m.Company).where(m.Company.id == school.company_id)
                        .with_for_update().execution_options(populate_existing=True))
    if not company.allow_contract_history_removal:
        fail(409, 'A política da empresa preserva todas as vias substituídas.')
    admission = scoped(db, m.Admission, id, school.id)
    document = scoped(db, m.IssuedDocument, document_id, school.id)
    if not admission.enrollment_id or document.enrollment_id != admission.enrollment_id:
        fail(404, 'Documento não encontrado nesta inscrição.')
    if document.history_removed_at is None:
        ensure_removable(db, document)
        document.history_removed_at = now()
        stored = scoped(db, m.FileRecord, document.file_id, school.id)
        audit(db, request, user, 'contract_history.removed', document, school.id, {
            'admission_id': admission.id, 'template_id': document.template_id,
            'version': document.template_version, 'sha256': stored.sha256, 'reason': data.reason})
    return {'removed': True}
