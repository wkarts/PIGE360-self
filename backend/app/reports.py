import csv
import io
from datetime import date
from typing import Annotated
from fastapi import Depends
from fastapi import APIRouter, Query, Request
from fastapi.responses import Response
from sqlalchemy import func, select, or_
from . import models as m, schemas as s
from .common import audit, number, output
from .access_security import permissions_for
from .db import now
from .dashboard import OPEN_PROTOCOLS, SCHOOL_ZONE, capacity_summary, school_operations, students_in_year
from .documents import checklist, render_pdf
from .registry import validate
from .security import Actor, DB, Scope, check_version, fail, lock_school, require, scoped

router = APIRouter(prefix='/api/v1/schools/{school_id}', tags=['Secretaria, protocolos e relatórios'])

DOCUMENT_STATES = {'pending', 'received', 'rejected', 'expired'}
PROTOCOL_STATES = {'open', 'in_progress', 'waiting', 'completed', 'cancelled'}
STATE_LABELS = {'pending':'Pendente', 'received':'Aguardando análise', 'rejected':'Rejeitado', 'expired':'Vencido',
                'open':'Aberto', 'in_progress':'Em atendimento', 'waiting':'Aguardando', 'completed':'Concluído', 'cancelled':'Cancelado'}


def pendency_filters(q: str = Query('', max_length=160), academic_year_id: str = '', class_group_id: str = '',
                     document_type_id: str = '', document_status: str = ''):
    if document_status and document_status not in DOCUMENT_STATES:
        fail(422, 'Situação documental inválida para o relatório de pendências.')
    return dict(q=q.strip(), academic_year_id=academic_year_id, class_group_id=class_group_id,
                document_type_id=document_type_id, document_status=document_status)


PendencyFilters = Annotated[dict, Depends(pendency_filters)]


def collect_pendencies(db, school_id, filters=None, student_limit=5000):
    """Leitura em lote; nunca oculta o limite de varredura ao operador."""
    filters = filters or {}
    for key, model in [('academic_year_id', m.AcademicYear), ('class_group_id', m.ClassGroup), ('document_type_id', m.DocumentType)]:
        if filters.get(key): scoped(db, model, filters[key], school_id)
    enrollment_conditions = [m.Enrollment.school_id == school_id, m.Enrollment.status.in_(['draft','active','suspended'])]
    for key in ('academic_year_id', 'class_group_id'):
        if filters.get(key): enrollment_conditions.append(getattr(m.Enrollment, key) == filters[key])
    stmt = select(m.Student, m.Person).join(m.Person, m.Person.id == m.Student.person_id).where(
        m.Student.school_id == school_id, m.Person.school_id == school_id, m.Student.status == 'active')
    if filters.get('_enrolled_from'):
        enrollment_conditions.append(m.Enrollment.enrolled_on >= filters['_enrolled_from'])
    if filters.get('_enrolled_to'):
        enrollment_conditions.append(m.Enrollment.enrolled_on <= filters['_enrolled_to'])
    if filters.get('_group_ids') is not None:
        enrollment_conditions.append(m.Enrollment.class_group_id.in_(filters['_group_ids']))
    if filters.get('_student_ids') is not None:
        stmt = stmt.where(m.Student.id.in_(filters['_student_ids']))
    if filters.get('academic_year_id') or filters.get('class_group_id'):
        stmt = stmt.where(m.Student.id.in_(select(m.Enrollment.student_id).where(*enrollment_conditions)))
    if filters.get('q'):
        q = filters['q']
        stmt = stmt.where(or_(m.Person.name.icontains(q, autoescape=True), m.Student.number.icontains(q, autoescape=True)))
    total_students = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    candidates = db.execute(stmt.order_by(m.Person.name, m.Student.id).limit(student_limit)).all()
    ids = [student.id for student, _ in candidates]
    types = db.scalars(select(m.DocumentType).where(m.DocumentType.school_id == school_id, m.DocumentType.active.is_(True), m.DocumentType.required.is_(True)).order_by(m.DocumentType.name)).all()
    if filters.get('document_type_id'):
        types = [t for t in types if t.id == filters['document_type_id']]
    latest_enrollments, latest_docs = {}, {}
    if ids:
        for enrollment in db.scalars(select(m.Enrollment).where(*enrollment_conditions, m.Enrollment.student_id.in_(ids)).order_by(m.Enrollment.created_at.desc(), m.Enrollment.id.desc())):
            latest_enrollments.setdefault(enrollment.student_id, enrollment)
        for document in db.scalars(select(m.StudentDocument).where(m.StudentDocument.school_id == school_id, m.StudentDocument.student_id.in_(ids), m.StudentDocument.status != 'archived').order_by(m.StudentDocument.created_at.desc(), m.StudentDocument.id.desc())):
            latest_docs.setdefault((document.student_id, document.document_type_id), document)
    group_ids = {enrollment.class_group_id for enrollment in latest_enrollments.values()}
    year_ids = {enrollment.academic_year_id for enrollment in latest_enrollments.values()}
    groups = {g.id: g for g in db.scalars(select(m.ClassGroup).where(
        m.ClassGroup.school_id == school_id, m.ClassGroup.id.in_(group_ids)))} if group_ids else {}
    years = dict(db.execute(select(m.AcademicYear.id, m.AcademicYear.name).where(
        m.AcademicYear.school_id == school_id, m.AcademicYear.id.in_(year_ids))).all()) if year_ids else {}
    results = []
    for student, person in candidates:
        enrollment = latest_enrollments.get(student.id)
        group = groups.get(enrollment.class_group_id) if enrollment else None
        missing = []
        for kind in types:
            if kind.grade_id and (not group or kind.grade_id != group.grade_id): continue
            document = latest_docs.get((student.id, kind.id))
            state = document.status if document else 'pending'
            if document and document.expires_on and document.expires_on < date.today(): state = 'expired'
            if state in ('validated','waived'): continue
            if filters.get('document_status') and state != filters['document_status']: continue
            missing.append({'document_type_id':kind.id, 'name':kind.name, 'required':True, 'status':state,
                            'complete':False, 'document_id':document.id if document else None})
        if missing:
            results.append({'student_id':student.id, 'student_number':student.number, 'student_name':person.name,
                            'class_name':group.name if group else 'Sem turma',
                            'year_name':years.get(enrollment.academic_year_id, '') if enrollment else '',
                            'count':len(missing), 'documents':missing})
    return {'items':results, 'total':len(results), 'total_documents':sum(r['count'] for r in results),
            'scanned_students':len(candidates), 'total_students':total_students,
            'student_limit':student_limit, 'truncated':total_students > len(candidates)}


def pendencies(db, school_id, student_limit=5000):
    return collect_pendencies(db, school_id, student_limit=student_limit)['items']


@router.get('/dashboard')
def dashboard(db: DB, user: Actor, school: Scope, days: int = 7, academic_year_id: str = ''):
    require(user, 'dashboard.read')
    if days not in (7, 30, 90):
        fail(422, 'Selecione um período de 7, 30 ou 90 dias.')
    enrollment_scope = student_scope = document_scope = True
    if academic_year_id:
        scoped(db, m.AcademicYear, academic_year_id, school.id)
        enrollment_scope = m.Enrollment.academic_year_id == academic_year_id
        students = students_in_year(school.id, academic_year_id)
        student_scope = m.Student.id.in_(students)
        document_scope = m.StudentDocument.student_id.in_(students)

    def count(model, *filters):
        return db.scalar(select(func.count()).select_from(model).where(model.school_id == school.id, *filters)) or 0
    from .enrollments import enrollment_output
    recent = []
    permissions = permissions_for(user, db, school.id)
    instant = now()
    if 'enrollments.read' in permissions:
        recent = db.scalars(select(m.Enrollment).where(m.Enrollment.school_id == school.id, enrollment_scope)
                            .order_by(m.Enrollment.created_at.desc()).limit(6)).all()
    return {'students': count(m.Student, m.Student.status == 'active', student_scope),
            'enrollments': count(m.Enrollment, m.Enrollment.status == 'active', enrollment_scope),
            'drafts': count(m.Enrollment, m.Enrollment.status == 'draft', enrollment_scope),
            **capacity_summary(db, school.id, academic_year_id),
            'open_protocols':count(m.Protocol, m.Protocol.status.in_(OPEN_PROTOCOLS)),
            'overdue_protocols':count(m.Protocol, m.Protocol.status.in_(OPEN_PROTOCOLS), m.Protocol.due_on < instant.astimezone(SCHOOL_ZONE).date()),
            'received_documents':count(m.StudentDocument, m.StudentDocument.status == 'received', document_scope),
            'operations':school_operations(db, school.id, user, permissions, instant, days, academic_year_id),
            'recent_enrollments':[enrollment_output(db,e) for e in recent]}

@router.get('/document-pendencies')
def document_pendencies(db: DB, user: Actor, school: Scope, filters: PendencyFilters,
                       page: int = Query(1, ge=1), page_size: int = Query(30, ge=1, le=100)):
    require(user, 'documents.read')
    data = collect_pendencies(db, school.id, filters)
    return {**data, 'items':data['items'][(page-1)*page_size:page*page_size], 'page':page, 'page_size':page_size}


def protocol_output(db, obj):
    student = db.get(m.Student, obj.student_id) if obj.student_id else None
    person = db.get(m.Person, student.person_id) if student else None
    requester = db.get(m.User, obj.requester_user_id) if obj.requester_user_id else None
    return _protocol_fields(obj, person.name if person else '', requester.name if requester else '',
                            now().astimezone(SCHOOL_ZONE).date())


def _protocol_fields(obj, student_name, requester_name, school_day: date):
    return {**output(obj), 'student_name':student_name or '', 'subject':obj.kind, 'requester_name':requester_name or '',
            'overdue':bool(obj.due_on and obj.due_on < school_day and obj.status in OPEN_PROTOCOLS)}


def protocol_event(db, obj, user, action, message, before=None):
    db.add(m.ProtocolEvent(school_id=obj.school_id, protocol_id=obj.id, actor_id=user.id, action=action,
                           message=message, before=before or {}, after=output(obj)))


@router.get('/protocols')
def protocols(db: DB, user: Actor, school: Scope, q: str = Query('', max_length=160), status: str = '',
              student_id: str = '', overdue: bool = False, source: str = Query('', max_length=16), category: str = Query('', max_length=24),
              page: int = Query(1, ge=1), page_size: int = Query(30, ge=1, le=100)):
    require(user, 'protocols.read')
    stmt = (select(m.Protocol, m.Person.name.label('student_name'), m.User.name.label('requester_name'))
            .outerjoin(m.Student, (m.Student.id == m.Protocol.student_id) & (m.Student.school_id == school.id))
            .outerjoin(m.Person, (m.Person.id == m.Student.person_id) & (m.Person.school_id == school.id))
            .outerjoin(m.User, m.User.id == m.Protocol.requester_user_id).where(m.Protocol.school_id == school.id))
    if source:
        stmt=stmt.where(m.Protocol.source==source)
    if category:
        stmt=stmt.where(m.Protocol.category==category)
    if status:
        if status not in PROTOCOL_STATES: fail(422, 'Situação de protocolo inválida.')
        stmt = stmt.where(m.Protocol.status == status)
    if student_id:
        scoped(db, m.Student, student_id, school.id)
        stmt = stmt.where(m.Protocol.student_id == student_id)
    school_day = now().astimezone(SCHOOL_ZONE).date()
    if overdue:
        stmt = stmt.where(m.Protocol.due_on < school_day, m.Protocol.status.in_(OPEN_PROTOCOLS))
    if q.strip():
        term=q.strip()
        stmt = stmt.where(or_(*(column.icontains(term, autoescape=True) for column in
                                (m.Protocol.number,m.Protocol.kind,m.Protocol.description,m.User.name,m.Person.name))))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.execute(stmt.order_by(m.Protocol.updated_at.desc(), m.Protocol.id.desc()).offset((page-1)*page_size).limit(page_size))
    return {'items':[_protocol_fields(obj, student, requester, school_day) for obj,student,requester in rows],
            'total':total, 'page':page, 'page_size':page_size}


@router.post('/protocols', status_code=201)
def create_protocol(data: s.ProtocolCreateInput, db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'protocols.write'); lock_school(db, school.id)
    if data.requester_user_id:
        from .protocol_portal import open_ticket, find_requester
        target=find_requester(db,school.id,data.requester_user_id)
        obj=open_ticket(db,school,user,target,data.student_id,data.category or 'secretaria',data.kind,
                        data.description,'manager',None,data.client_key,None,request,status=data.status,due_on=data.due_on)
        return protocol_output(db,obj)
    if data.student_id: scoped(db, m.Student, data.student_id, school.id)
    obj = m.Protocol(school_id=school.id, number=number(db, school.id, 'protocol', 'PRO-'),
                     **data.model_dump(exclude={'requester_user_id','client_key','category'}))
    if data.status == 'completed': obj.completed_at = now()
    db.add(obj); db.flush()
    protocol_event(db, obj, user, 'created', 'Protocolo aberto.')
    audit(db, request, user, 'protocol.created', obj, school.id)
    return protocol_output(db, obj)


@router.get('/protocols/{protocol_id}')
def protocol_detail(protocol_id: str, db: DB, user: Actor, school: Scope):
    require(user, 'protocols.read')
    obj = scoped(db, m.Protocol, protocol_id, school.id)
    return protocol_details(db, obj)


def protocol_details(db, obj):
    from .protocol_portal import attachment_info
    from .protocol_notifications import delivery_by_event
    history = db.execute(select(m.ProtocolEvent, m.User.name, m.FileRecord).join(m.User, m.User.id == m.ProtocolEvent.actor_id)
        .outerjoin(m.FileRecord, (m.FileRecord.id == m.ProtocolEvent.file_id) & (m.FileRecord.school_id == obj.school_id))
        .where(m.ProtocolEvent.school_id == obj.school_id, m.ProtocolEvent.protocol_id == obj.id)
        .order_by(m.ProtocolEvent.created_at, m.ProtocolEvent.id)).all()
    notices = delivery_by_event(db, obj.school_id, [event for event, _, _ in history if event.visibility == 'public'])
    submission = db.get(m.AbsenceSubmission, obj.id)
    file = db.get(m.FileRecord, submission.file_id) if submission and submission.file_id else None
    return {**protocol_output(db, obj), 'evidence_file_id': file.id if file else None,
            'evidence_filename': file.original_name if file else None,
            'history':[{**output(event, ('client_key','client_fingerprint')), 'actor_name':name,
                        'attachment':attachment_info(attachment), 'notification':notices.get(event.id)}
                       for event,name,attachment in history]}


@router.patch('/protocols/{protocol_id}')
def edit_protocol(protocol_id: str, data: s.Edit, db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'protocols.write'); lock_school(db, school.id)
    obj = scoped(db, m.Protocol, protocol_id, school.id); check_version(obj, data.version)
    values = validate(s.ProtocolInput, data.data).model_dump()
    if values['student_id']: scoped(db, m.Student, values['student_id'], school.id)
    if values['student_id'] != obj.student_id and db.get(m.AbsenceSubmission, obj.id):
        fail(409, 'O aluno de uma justificativa enviada pela família deve ser preservado.')
    if obj.requester_user_id and values['student_id']!=obj.student_id:
        fail(409,'O aluno de uma conversa vinculada ao solicitante deve ser preservado.')
    before = output(obj)
    for key, value in values.items(): setattr(obj, key, value)
    obj.completed_at = (obj.completed_at or now()) if obj.status == 'completed' else None
    obj.version += 1
    db.flush()
    changed = [key for key in values if str(before.get(key) or '') != str(values[key] or '')]
    message = 'Situação: ' + STATE_LABELS.get(before['status'], before['status']) + ' → ' + STATE_LABELS[obj.status] if before['status'] != obj.status else 'Dados do protocolo atualizados.'
    if obj.requester_user_id and before['status']!=obj.status:
        from .protocol_portal import public_event
        public_event(db,obj,user,'public_status',message)
    else:
        protocol_event(db, obj, user, 'updated', message, before)
    audit(db, request, user, 'protocol.updated', obj, school.id, {'before':before, 'after':output(obj), 'fields':changed})
    return protocol_output(db, obj)


@router.post('/protocols/{protocol_id}/notes', status_code=201)
def add_protocol_note(protocol_id: str, data: s.ProtocolNote, db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'protocols.write'); lock_school(db, school.id)
    obj = scoped(db, m.Protocol, protocol_id, school.id); check_version(obj, data.version)
    if obj.status in ('completed','cancelled'):
        fail(409, 'Reabra o protocolo antes de registrar novo atendimento.')
    before = output(obj)
    obj.version += 1
    db.flush()
    protocol_event(db, obj, user, 'note', data.message, before)
    audit(db, request, user, 'protocol.note_added', obj, school.id)
    return protocol_output(db, obj)


@router.get('/protocols/{protocol_id}/pdf')
def protocol_pdf(protocol_id: str, db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'reports.read')
    obj = scoped(db, m.Protocol, protocol_id, school.id)
    if obj.requester_user_id:
        require(user, 'protocols.read')
    data = protocol_output(db, obj)
    content = render_pdf(school, 'Comprovante de protocolo', [
        ('Protocolo', obj.number), ('Solicitação', obj.kind), ('Aluno', data['student_name'] or 'Não vinculado'),
        ('Situação', STATE_LABELS[obj.status]), ('Prazo', obj.due_on.strftime('%d/%m/%Y') if obj.due_on else 'Não definido'),
        ('Descrição', obj.description)], note='Comprovante de registro de solicitação. Não comprova conclusão ou deferimento.', issuer=user.name, db=db)
    audit(db, request, user, 'protocol.receipt_exported', obj, school.id)
    return Response(content, media_type='application/pdf', headers={'Content-Disposition':'attachment; filename="protocolo.pdf"', 'Cache-Control':'no-store'})


from .audit_console import router as audit_router
router.include_router(audit_router)

@router.get('/reports/class/{class_id}')
def class_report(class_id: str, db: DB, user: Actor, school: Scope):
    require(user, 'reports.read'); group = scoped(db, m.ClassGroup, class_id, school.id)
    rows = db.execute(select(m.Enrollment, m.Student, m.Person).join(m.Student, m.Student.id == m.Enrollment.student_id).join(m.Person, m.Person.id == m.Student.person_id).where(m.Enrollment.class_group_id == group.id, m.Enrollment.school_id == school.id, m.Enrollment.status.in_(['active','suspended'])).order_by(m.Person.name)).all()
    return {'class_group':output(group), 'items':[{'number':e.number, 'student_number':s.number, 'name':p.name, 'birth_date':p.birth_date.isoformat() if p.birth_date else '', 'status':e.status} for e,s,p in rows]}

def csv_safe(value):
    text = str(value if value is not None else '')
    return "'" + text if text.lstrip().startswith(('=', '+', '-', '@', '\t', '\r')) else text

@router.get('/reports/students.csv')
def export_students(db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'reports.read')
    stream = io.StringIO(); writer = csv.writer(stream, delimiter=';', quoting=csv.QUOTE_ALL)
    writer.writerow(['Código','Nome','Nascimento','Contato','Situação'])
    for student, person in db.execute(select(m.Student,m.Person).join(m.Person,m.Person.id == m.Student.person_id).where(m.Student.school_id == school.id).order_by(m.Person.name)):
        writer.writerow([csv_safe(x) for x in [student.number,person.name,person.birth_date.isoformat() if person.birth_date else '',person.phone,{'active':'Ativo','archived':'Arquivado'}.get(student.status,student.status)]])
    audit(db, request, user, 'report.students_exported', school, school.id)
    return Response('\ufeff' + stream.getvalue(), media_type='text/csv; charset=utf-8', headers={'Content-Disposition':'attachment; filename="alunos.csv"', 'Cache-Control':'no-store'})

@router.get('/reports/class/{class_id}/pdf')
def class_pdf(class_id: str, db: DB, user: Actor, school: Scope, request: Request):
    data = class_report(class_id, db, user, school)
    from .school_reports import render_table
    from .management_reports import col, metric, label
    group = data['class_group']
    year = scoped(db, m.AcademicYear, group['academic_year_id'], school.id)
    rows = [{**row, 'status':label(row['status'])} for row in data['items']]
    payload = render_table(school, 'Relação de alunos por turma',
        [col('student_number','Código'), col('name','Aluno',width=2.5), col('birth_date','Nascimento','date'), col('number','Matrícula'), col('status','Situação')],
        rows, report_family='management', summary=[metric('total','Alunos na turma',len(rows))],
        filters=[{'label':'Turma','value':group['name']},{'label':'Ano letivo','value':year.name}],
        notes=['Matrículas ativas e suspensas na data da emissão.'], issuer=user.name, db=db)
    audit(db, request, user, 'report.class_exported', school, school.id, {'class_group_id':class_id})
    return Response(payload, media_type='application/pdf', headers={'Content-Disposition':'attachment; filename="alunos-da-turma.pdf"', 'Cache-Control':'no-store'})


def exportable_pendencies(db, school_id, filters):
    data = collect_pendencies(db, school_id, filters)
    if data['truncated']:
        fail(422, 'O filtro excede 5.000 alunos. Restrinja por ano, turma ou nome antes de exportar; nenhum relatório parcial foi gerado.')
    return data


@router.get('/reports/document-pendencies.csv')
def pending_csv(db: DB, user: Actor, school: Scope, request: Request, filters: PendencyFilters):
    require(user, 'reports.read')
    data = exportable_pendencies(db, school.id, filters)
    stream = io.StringIO(); writer = csv.writer(stream, delimiter=';', quoting=csv.QUOTE_ALL)
    writer.writerow(['Código', 'Aluno', 'Ano letivo', 'Turma', 'Documento obrigatório', 'Situação'])
    for row in data['items']:
        for document in row['documents']:
            writer.writerow([csv_safe(v) for v in [row['student_number'], row['student_name'], row['year_name'], row['class_name'], document['name'], STATE_LABELS[document['status']]]])
    audit(db, request, user, 'report.document_pendencies_exported', school, school.id, {'format':'csv','count':data['total_documents']})
    return Response('\ufeff'+stream.getvalue(), media_type='text/csv; charset=utf-8', headers={'Content-Disposition':'attachment; filename="pendencias-documentais.csv"', 'Cache-Control':'no-store'})


@router.get('/reports/document-pendencies.pdf')
def pending_pdf(db: DB, user: Actor, school: Scope, request: Request, filters: PendencyFilters):
    require(user, 'reports.read')
    data = exportable_pendencies(db, school.id, filters)
    if data['total_documents'] > 1000:
        fail(422, 'Este relatório contém mais de 1.000 pendências. Refine o filtro ou exporte em CSV.')
    from .school_reports import render_table
    from .management_reports import col, metric
    rows = [{'number':row['student_number'], 'name':row['student_name'], 'class_name':row['class_name'],
             'year':row['year_name'], 'document':document['name'], 'status':STATE_LABELS[document['status']]}
            for row in data['items'] for document in row['documents']]
    selected_filters = []
    for key, model, caption in [('academic_year_id', m.AcademicYear, 'Ano letivo'), ('class_group_id', m.ClassGroup, 'Turma'), ('document_type_id', m.DocumentType, 'Documento')]:
        if filters.get(key): selected_filters.append({'label':caption, 'value':scoped(db, model, filters[key], school.id).name})
    if filters.get('q'): selected_filters.append({'label':'Busca', 'value':filters['q']})
    if filters.get('document_status'): selected_filters.append({'label':'Situação', 'value':STATE_LABELS[filters['document_status']]})
    content = render_table(school, 'Pendências documentais',
        [col('number','Código'), col('name','Aluno',width=2), col('class_name','Turma',width=1.2), col('year','Ano letivo'), col('document','Documento',width=1.5), col('status','Situação',width=1.3)],
        rows, report_family='management', summary=[metric('students','Alunos com pendências',data['total']), metric('documents','Documentos pendentes',data['total_documents']), metric('scanned','Alunos verificados',data['scanned_students'])],
        filters=selected_filters, notes=['Conferência dos documentos obrigatórios na data de emissão. Documentos recebidos ainda aguardam análise da Secretaria.'], issuer=user.name, db=db)
    audit(db, request, user, 'report.document_pendencies_exported', school, school.id, {'format':'pdf','count':data['total_documents']})
    return Response(content, media_type='application/pdf', headers={'Content-Disposition':'attachment; filename="pendencias-documentais.pdf"', 'Cache-Control':'no-store'})


# Rotas aditivas: preserva todos os relatórios e links emitidos anteriormente.
from .management_reports import router as management_router
router.include_router(management_router)
