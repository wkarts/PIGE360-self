"""Portal Web/PWA dos responsáveis. A sessão pública nunca é uma sessão administrativa."""
import hashlib
import hmac
import os
import secrets
from datetime import date, timedelta
from pathlib import Path
from typing import Annotated
from fastapi import APIRouter, Depends, File, Form, Query, Request, Response, UploadFile, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import select, func, update, text
from . import models as m, online_schemas as s
from .config import settings
from .db import now, uid
from .security import DB, digest, fail, hash_password, verify, utc, request_csrf, lock_school, check_version
from .common import output, number, audit
from .auth import DUMMY_PASSWORD_HASH
from .documents import validate_upload, render_pdf
from .integration_core import connection, enqueue, admission_notification, IntegrationFailure
from .portal_access import (
    PORTAL_DIARY_ACCESS_CONSENT_TEXT,
    PORTAL_DIARY_ACCESS_CONSENT_VERSION,
    active_portal_student_access,
    login_school,
    offered_groups,
    portal_diary_access_summary,
    public_context,
    today,
    verified_guardian_links,
)

router=APIRouter(prefix='/api/v1/portal',tags=['Portal dos responsáveis'])
EDITABLE={'draft','changes_requested'}
COMPLEMENTARY_DOCUMENT = 'Anexo complementar da inscrição'
STATUS_LABELS={'draft':'Rascunho','submitted':'Enviada','under_review':'Em análise','changes_requested':'Correção solicitada','waitlisted':'Lista de espera','approved':'Aprovada / matrícula em preparação','enrolled':'Inscrição efetivada','rejected':'Indeferida','withdrawn':'Desistência'}

def rate_limit(db,request,namespace,key,limit=12,seconds=900):
    """Persiste a tentativa mesmo quando o restante da requisição for recusado."""
    peer=request.client.host if request.client else 'unknown'
    for suffix,ceiling in [(key,limit),('ip:'+peer,120)]:
        ident=digest('portal:'+namespace+':'+suffix)
        if db.bind.dialect.name=='postgresql':
            key=int.from_bytes(hashlib.sha256(ident.encode()).digest()[:8],'big',signed=True)
            db.execute(text('SELECT pg_advisory_xact_lock(:key)'),{'key':key})
        row=db.scalar(select(m.LoginAttempt).where(m.LoginAttempt.key==ident).with_for_update())
        if not row:
            row=m.LoginAttempt(key=ident,count=0,window_started=now());db.add(row);db.flush()
        if utc(row.window_started)+timedelta(seconds=seconds)<now():row.count=0;row.window_started=now()
        if row.count>=ceiling:fail(429,'Limite de tentativas atingido. Tente novamente mais tarde.')
        row.count+=1
    db.commit()

def get_campaign(db,slug=None,id=None,open_required=False):
    row=db.scalar(select(m.AdmissionCampaign).where(m.AdmissionCampaign.slug==slug)) if slug else db.get(m.AdmissionCampaign,id)
    school=db.get(m.School,row.school_id) if row else None
    if not row or not school or not school.active:fail(404,'Processo de matrícula não encontrado.')
    if open_required and (not row.active or not row.opens_on<=today()<=row.closes_on or not offered_groups(db,row)):fail(409,'Inscrições encerradas ou ainda não abertas.')
    return row

def editable_campaign(db, admission):
    """Correções solicitadas pela escola continuam disponíveis após o prazo."""
    campaign = get_campaign(db, id=admission.campaign_id,
                            open_required=admission.status != 'changes_requested')
    if not campaign.active:
        fail(409, 'Este processo está indisponível. Procure a Secretaria para continuar.')
    return campaign


def account_output(account):
    result=output(account,('password_hash','registration_consent','personal_details'))
    result.update({k:v for k,v in (account.personal_details or {}).items() if k in s.GuardianDetails.model_fields})
    return result

def new_session(db,account,response,mfa_verified=False):
    secret=secrets.token_urlsafe(48)
    session=m.PortalSession(mfa_verified=mfa_verified,account_id=account.id,token_hash=digest(secret),expires_at=now()+timedelta(hours=settings().portal_session_hours))
    db.add(session);db.flush()
    from .embedding import cookie
    cookie(response,'pige_portal',session.id+'.'+secret,path='/api/v1/portal',max_age=settings().portal_session_hours*3600,db=db)
    return account_output(account)

def portal_account(request:Request,db:DB):
    if request.method not in ('GET','HEAD','OPTIONS'):request_csrf(request)
    raw=request.cookies.get('pige_portal','').split('.',1)
    if len(raw)!=2:fail(401,'Entre no portal de responsáveis.')
    session=db.get(m.PortalSession,raw[0])
    if not session or session.revoked or utc(session.expires_at)<=now() or not secrets.compare_digest(session.token_hash,digest(raw[1])):fail(401,'Sessão do portal expirada.')
    account=db.get(m.PortalAccount,session.account_id)
    school=db.get(m.School,account.school_id) if account else None
    if not account or not account.active or not school or not school.active:fail(401,'Acesso ao portal indisponível.')
    from .mfa import enforce_session
    enforce_session(db,'portal',account,session)
    request.state.portal_account_id=account.id
    request.state.portal_session_id=session.id
    return account

Parent=Annotated[m.PortalAccount,Depends(portal_account)]

def own_admission(db,account,id):
    row=db.scalar(select(m.Admission).where(m.Admission.id==id,m.Admission.school_id==account.school_id,m.Admission.account_id==account.id))
    if not row:fail(404,'Inscrição não encontrada.')
    return row

def campaign_output(db,obj,*,private=False):
    from .registry import occupancy
    school=db.get(m.School,obj.school_id)
    groups=[]
    for g in offered_groups(db, obj):
        y=db.get(m.AcademicYear,g.academic_year_id)
        groups.append({'id':g.id,'name':g.name,'grade':db.get(m.Grade,g.grade_id).name,'shift':db.get(m.Shift,g.shift_id).name,'year':y.name,'unit':db.get(m.Unit,g.unit_id).name,'vacancies':max(0,g.capacity-occupancy(db,g.id))})
    return {**output(obj,('fee_authorized_by',) if private else ('fee_authorized_by','fee_connection_id')),'fee_amount':format(obj.fee_amount,'.2f') if obj.fee_amount is not None else None,'student_portal_url':settings().portal_public_url.rstrip('/')+'/family' if settings().portal_public_url else '/family','school_name':school.name,'school_phone':school.phone,'school_email':school.email,'groups':groups,'accepting':obj.active and obj.opens_on<=today()<=obj.closes_on and bool(groups)}

def document_types(db,admission):
    group=db.get(m.ClassGroup,admission.class_group_id)
    return list(db.scalars(select(m.DocumentType).where(m.DocumentType.school_id==admission.school_id,m.DocumentType.active.is_(True), (m.DocumentType.grade_id.is_(None)) | (m.DocumentType.grade_id==group.grade_id)).order_by(m.DocumentType.name)))

def admission_output(db,obj,public=True):
    campaign=db.get(m.AdmissionCampaign,obj.campaign_id)
    data=output(obj)
    if public:
        data.pop('reviewed_by',None)
        data['guardian_snapshot'] = {key: value for key, value in (obj.guardian_snapshot or {}).items() if key != 'signer_person_id'}
    data.update({'status_label':STATUS_LABELS[obj.status],'campaign_title':campaign.title,'class_name':db.get(m.ClassGroup,obj.class_group_id).name})
    data['attachments']=[output(x,('storage_key',)) for x in db.scalars(select(m.AdmissionAttachment).where(m.AdmissionAttachment.admission_id==obj.id,m.AdmissionAttachment.active.is_(True)).order_by(m.AdmissionAttachment.created_at))]
    criteria=[m.AdmissionMessage.admission_id==obj.id]
    if public:criteria.append(m.AdmissionMessage.internal.is_(False))
    data['messages']=[output(x) for x in db.scalars(select(m.AdmissionMessage).where(*criteria).order_by(m.AdmissionMessage.created_at,m.AdmissionMessage.id))]
    data['document_types']=[{'id':x.id,'name':x.name,'required':x.required} for x in document_types(db,obj) if x.name != COMPLEMENTARY_DOCUMENT or x.required]
    account=db.get(m.PortalAccount,obj.account_id)
    if not public:data['account']=account_output(account)
    if public:
        data['preserved_contracts'] = []
    if obj.enrollment_id:
        enrollment=db.get(m.Enrollment,obj.enrollment_id)
        from .student_reports import ENROLLMENT_LABELS
        data['enrollment'] = {'id': enrollment.id, 'number': enrollment.number, 'status': enrollment.status,
                              'status_label': ENROLLMENT_LABELS.get(enrollment.status, enrollment.status),
                              'class_group_id': enrollment.class_group_id}
        issued=list(db.scalars(select(m.IssuedDocument).where(m.IssuedDocument.enrollment_id==enrollment.id,m.IssuedDocument.school_id==obj.school_id).order_by(m.IssuedDocument.created_at.desc(),m.IssuedDocument.id.desc())))
        from .contract_history import access_state
        data['issued_documents']=[]
        for item in issued:
            if item.kind == 'official_bulletin':
                continue  # Boletins exigem vínculo pedagógico, consentimento e publicação vigente.
            if item.history_removed_at is not None:
                continue
            access = access_state(db, item)
            if public and access['superseded']:
                if access['downloadable']:
                    data['preserved_contracts'].append(output(item, ('snapshot', 'file_id')))
                continue
            data['issued_documents'].append({
                **output(item, ('snapshot',) if access['downloadable'] else ('snapshot', 'file_id')), **access})

    else:data['issued_documents']=[]
    selected_template=obj.contract_template_id if obj.status in ('approved','enrolled') else campaign.contract_template_id
    contract=next((item for item in issued if item.superseded_at is None and item.history_removed_at is None and obj.contract_template_id and item.template_id==obj.contract_template_id
                   and item.template_version==str(obj.contract_template_version)
                   and (item.snapshot or {}).get('template_revision_sha256')==obj.contract_template_revision_sha256),None) if obj.enrollment_id else None
    preparation = db.scalar(select(m.ContractPreparationDraft).where(
        m.ContractPreparationDraft.school_id == obj.school_id,
        m.ContractPreparationDraft.enrollment_id == obj.enrollment_id,
        m.ContractPreparationDraft.template_id == obj.contract_template_id,
        m.ContractPreparationDraft.template_version == obj.contract_template_version)) if obj.enrollment_id and obj.contract_template_id else None
    from .admission_reservations import state as reservation_state
    data['reservation']={'status':reservation_state(obj),'payment_deadline':obj.reserved_until.isoformat() if obj.reserved_until else None,
        'paid_at':obj.reservation_paid_at.isoformat() if obj.reservation_paid_at else None}
    data['contract']={'academic_year_id':db.get(m.ClassGroup,obj.class_group_id).academic_year_id,'signing_order':obj.contract_signing_order,'required':bool(selected_template),'template_id':selected_template,
                      'template_version':obj.contract_template_version,
                      'issue_revision':contract.issue_revision if contract else preparation.issue_revision if preparation else 1,
                      'issued_document_version':contract.version if contract else None,
                      'correction_pending':bool(obj.contract_correction_open or (preparation and preparation.issue_revision > 1 and not contract)),
                      'issued_document_id':contract.id if contract and (obj.contract_signing_order=='applicant_first' or contract.signature_status in ('company_signed','pending_validation','verified','rejected')) else None,
                      'signature_status':contract.signature_status if contract else 'awaiting_school'}
    if not public and obj.contract_template_id:
        current=db.get(m.DocumentTemplate,obj.contract_template_id)
        data['contract']['available_template_version']=current.version if current and current.active else None
    return data

def add_message(db,obj,text,kind='message',user=None,account=None,internal=False):
    db.add(m.AdmissionMessage(school_id=obj.school_id,admission_id=obj.id,text=text,kind=kind,actor_id=user.id if user else None,account_id=account.id if account else None,internal=internal))

def parent_audit(db,request,account,action,obj,details=None):
    audit(db,request,None,'portal.'+action,obj,account.school_id,{'portal_account_id':account.id,**(details or {})})


def current_registration_terms(db,school_id):
    campaign=db.scalar(select(m.AdmissionCampaign).where(
        m.AdmissionCampaign.school_id==school_id,
    ).order_by(m.AdmissionCampaign.updated_at.desc(),m.AdmissionCampaign.id.desc()).limit(1))
    if campaign:
        source_version=campaign.terms_version
        text=campaign.privacy_notice
    else:
        source_version='1'
        text=s.DEFAULT_INSTITUTION_PRIVACY_NOTICE
    version=hashlib.sha256((source_version+'\0'+text).encode('utf-8')).hexdigest()[:40]
    return {'version':version,'source_version':source_version,'text':text}


@router.get('/context')
def context(db:DB):
    return public_context(db)


@router.get('/registration-terms')
def registration_terms(db:DB,school_id:str=Query(default='',max_length=36)):
    school=login_school(db,school_id)
    return current_registration_terms(db,school.id)


@router.post('/account/register')
def register_portal_account(data:s.PortalAccountRegistration,request:Request,response:Response,db:DB):
    request_csrf(request)
    email=str(data.email).lower()
    rate_limit(db,request,'account-register',email,5)
    school=login_school(db,data.school_id)
    lock_school(db,school.id)
    terms=current_registration_terms(db,school.id)
    if data.terms_version!=terms['version']:
        fail(409,'O aviso de privacidade foi atualizado. Leia e aceite a versão atual.')
    if db.scalar(select(m.PortalAccount.id).where(
        m.PortalAccount.school_id==school.id,m.PortalAccount.email==email,
    )):
        fail(409,'Não foi possível criar a conta. Use Entrar ou Recuperar acesso caso já tenha cadastro.')
    account=m.PortalAccount(
        school_id=school.id,email=email,password_hash=hash_password(data.password),
        registration_consent={
            'terms_version':terms['version'],'privacy_notice':terms['text'],
            'source_terms_version':terms['source_version'],
            'accepted_at':now().isoformat(),'source':'standalone_portal',
        },
        **data.model_dump(exclude={'school_id','email','password','accept_privacy','terms_version'}),
    )
    db.add(account);db.flush();parent_audit(db,request,account,'account.created',account,{'source':'standalone_portal'})
    from .mfa import before_login
    challenge=before_login(db,request,'portal',account)
    return challenge or new_session(db,account,response)

@router.get('/campaigns')
def campaigns(db:DB):
    rows=db.scalars(select(m.AdmissionCampaign).join(m.School).where(m.School.active.is_(True),m.AdmissionCampaign.active.is_(True),m.AdmissionCampaign.opens_on<=today(),m.AdmissionCampaign.closes_on>=today()).order_by(m.AdmissionCampaign.title).limit(100))
    return [{'id':x.id,'slug':x.slug,'title':x.title,'school_id':x.school_id,'school_name':db.get(m.School,x.school_id).name,'closes_on':x.closes_on.isoformat()} for x in rows if offered_groups(db,x)]

@router.get('/campaigns/{slug}')
def campaign_detail(slug:str,db:DB):
    obj=get_campaign(db,slug=slug)
    if not obj.active:fail(404,'Processo não publicado.')
    return campaign_output(db,obj)

@router.post('/register',status_code=201)
def register(data:s.Registration,request:Request,response:Response,db:DB):
    request_csrf(request)
    email=str(data.email).lower()
    rate_limit(db,request,'register',email,5)
    campaign=get_campaign(db,slug=data.campaign_slug,open_required=True)
    if db.scalar(select(m.PortalAccount.id).where(m.PortalAccount.school_id==campaign.school_id,m.PortalAccount.email==email)):
        fail(409,'Não foi possível criar a conta. Use Entrar ou Recuperar acesso caso já tenha cadastro.')
    if data.terms_version!=campaign.terms_version:fail(409,'Leia e aceite a versão atual do aviso de privacidade.')
    account=m.PortalAccount(registration_consent={'terms_version':campaign.terms_version,'privacy_notice':campaign.privacy_notice,'accepted_at':now().isoformat()},school_id=campaign.school_id,email=email,password_hash=hash_password(data.password),**data.model_dump(exclude={'campaign_slug','email','password','accept_privacy','terms_version'}))
    db.add(account);db.flush();parent_audit(db,request,account,'account.created',account)
    from .mfa import before_login
    challenge=before_login(db,request,'portal',account)
    return challenge or new_session(db,account,response)

@router.post('/login')
def login(data:s.PortalLogin,request:Request,response:Response,db:DB):
    request_csrf(request)
    email=str(data.email).lower();rate_limit(db,request,'login',email,10)
    school=login_school(db,data.school_id,data.campaign_slug)
    account=db.scalar(select(m.PortalAccount).where(m.PortalAccount.school_id==school.id,m.PortalAccount.email==email))
    valid=verify(data.password,account.password_hash if account else DUMMY_PASSWORD_HASH)
    if not account or not account.active or not valid:fail(401,'E-mail ou senha inválidos.')
    parent_audit(db,request,account,'login',account)
    from .mfa import before_login
    challenge=before_login(db,request,'portal',account)
    return challenge or new_session(db,account,response)

@router.get('/me')
def me(account:Parent):return account_output(account)


@router.get('/diary/access-consent')
def diary_access_consent(account:Parent):
    return {'version':PORTAL_DIARY_ACCESS_CONSENT_VERSION,'text':PORTAL_DIARY_ACCESS_CONSENT_TEXT}


@router.get('/diary/access')
def diary_access(db:DB,account:Parent):
    return portal_diary_access_summary(db,account)


@router.post('/diary/access')
def grant_diary_access(data:s.PortalDiaryAccessInput,request:Request,db:DB,account:Parent):
    if not data.accepted:
        fail(422,'Confirme a autorização antes de ativar o acesso ao Diário.')
    if data.consent_version != PORTAL_DIARY_ACCESS_CONSENT_VERSION:
        fail(409,'O texto de autorização foi atualizado. Releia-o antes de continuar.')
    lock_school(db,account.school_id)
    eligible = verified_guardian_links(db,account)
    if not eligible:
        fail(409,'Não foi possível confirmar um vínculo legal com os dados já verificados. Atualize seus contatos e procure a Secretaria.')
    current_student_ids=sorted({student.id for _link,student,_person in eligible})
    if len(set(data.student_ids))!=len(data.student_ids):
        fail(422,'A lista de estudantes contém duplicidades. Atualize a página e tente novamente.')
    if sorted(data.student_ids)!=current_student_ids:
        fail(409,'Os vínculos elegíveis mudaram. Atualize a lista de estudantes e confirme novamente a autorização.')
    stamp = now()
    created = 0
    for link,student,_person in eligible:
        access = db.scalar(select(m.PortalStudentAccess).where(
            m.PortalStudentAccess.school_id==account.school_id,
            m.PortalStudentAccess.account_id==account.id,
            m.PortalStudentAccess.guardian_link_id==link.id,
        ).with_for_update())
        if access:
            if access.active and access.consent_version == data.consent_version:
                continue
            access.active=True
            access.revoked_at=None
            access.consent_version=data.consent_version
            access.consent_text=PORTAL_DIARY_ACCESS_CONSENT_TEXT
            access.consented_at=stamp
            access.version+=1
        else:
            access=m.PortalStudentAccess(
                school_id=account.school_id,account_id=account.id,guardian_link_id=link.id,
                student_id=student.id,consent_version=data.consent_version,
                consent_text=PORTAL_DIARY_ACCESS_CONSENT_TEXT,consented_at=stamp,
                active=True,
            )
            db.add(access)
        created += 1
    parent_audit(db,request,account,'diary_access.granted',account,{
        'consent_version':data.consent_version,'student_links_activated':created,
    })
    return portal_diary_access_summary(db,account)


@router.post('/diary/access/{student_id}/revoke')
def revoke_diary_access(student_id:str,request:Request,db:DB,account:Parent):
    lock_school(db,account.school_id)
    matching=list(db.scalars(select(m.PortalStudentAccess).where(
        m.PortalStudentAccess.school_id==account.school_id,
        m.PortalStudentAccess.account_id==account.id,
        m.PortalStudentAccess.student_id==student_id,
        m.PortalStudentAccess.active.is_(True),
    ).with_for_update()))
    if not matching:
        fail(404,'Acesso ao Diário não encontrado.')
    stamp=now()
    for access in matching:
        access.active=False
        access.revoked_at=stamp
        access.version+=1
    parent_audit(db,request,account,'diary_access.revoked',account,{'student_links_revoked':len(matching)})
    return {'ok':True,'student_id':student_id}


@router.get('/diary/communications')
def diary_communications(db:DB,account:Parent):
    access_rows=active_portal_student_access(db,account)
    allowed={access.guardian_link_id:student for access,student,_person in access_rows}
    if not allowed:
        return []
    rows=db.scalars(select(m.DiaryFamilyCommunication).where(
        m.DiaryFamilyCommunication.school_id==account.school_id,
        m.DiaryFamilyCommunication.account_id==account.id,
        m.DiaryFamilyCommunication.guardian_link_id.in_(list(allowed)),
    ).order_by(m.DiaryFamilyCommunication.sent_at.desc(),m.DiaryFamilyCommunication.id.desc()).limit(100)).all()
    result=[]
    for item in rows:
        student=allowed.get(item.guardian_link_id)
        if not student or student.id!=item.student_id:
            continue
        person=db.get(m.Person,student.person_id)
        occurrence=db.get(m.DiaryOccurrence,item.occurrence_id) if item.occurrence_id else None
        result.append({
            'id':item.id,'student_id':student.id,'student_name':person.name if person else '',
            'title':item.title,'message':item.message,'sent_at':item.sent_at.isoformat(),
            'read_at':item.read_at.isoformat() if item.read_at else None,
            'occurrence_title':occurrence.title if occurrence else None,
        })
    return result


@router.post('/diary/communications/{communication_id}/read')
def mark_diary_communication_read(communication_id:str,request:Request,db:DB,account:Parent):
    item=db.scalar(select(m.DiaryFamilyCommunication).where(
        m.DiaryFamilyCommunication.id==communication_id,
        m.DiaryFamilyCommunication.school_id==account.school_id,
        m.DiaryFamilyCommunication.account_id==account.id,
    ))
    if not item:
        fail(404,'Comunicado não encontrado.')
    access=next((row for row,student,_person in active_portal_student_access(db,account)
                 if row.guardian_link_id==item.guardian_link_id and student.id==item.student_id),None)
    if not access:
        fail(404,'Comunicado não encontrado.')
    if item.read_at is None:
        item.read_at=now()
        parent_audit(db,request,account,'diary_communication.read',item,{
            'diary_id':item.diary_id,'occurrence_id':item.occurrence_id,
        })
    return {'ok':True,'id':item.id,'read_at':item.read_at.isoformat()}

@router.get('/learning')
def learning(db:DB,account:Parent):
    from .learning_portal import learning_data, own_portal_students
    return learning_data(db,own_portal_students(db,account))


@router.get('/learning/{student_id}/report.pdf')
def learning_report(student_id:str,request:Request,db:DB,account:Parent,enrollment_id:str=Query(default='',max_length=36),document_id:str=Query(default='',max_length=36)):
    from .learning_portal import own_portal_students, report_response
    students=own_portal_students(db,account)
    response=report_response(db,students,student_id,enrollment_id,account.name,document_id)
    parent_audit(db,request,account,'learning.report.downloaded',next(item for item in students if item.id==student_id))
    return response


@router.post('/logout')
def logout(account:Parent,request:Request,response:Response,db:DB):
    db.get(m.PortalSession,request.state.portal_session_id).revoked=True
    from .embedding import cookie
    cookie(response,'pige_portal',path='/api/v1/portal',delete=True,db=db)
    return {'ok':True}

def code_hash(account_id,purpose,code):
    return hmac.new(settings().app_secret_key.encode(),f'{account_id}:{purpose}:{code}'.encode(),hashlib.sha256).hexdigest()

def whatsapp_transport(db, school_id):
    """Use the instance selected in WhatsApp settings; preserve legacy-only installs."""
    from .connect_core import connect_instance_for_school
    instance = connect_instance_for_school(db, school_id, required=False)
    if instance:
        configured = bool(settings().connect_api_base_url and settings().connect_api_key)
        return ('instance', instance) if configured and instance.status == 'open' else (None, None)
    legacy = connection(db, school_id, 'connect_api', required=False)
    return ('legacy', legacy) if legacy and legacy.enabled else (None, None)


@router.get('/verification/channels')
def verification_channels(db:DB, account:Parent):
    from .notification_email import available
    transport, _ = whatsapp_transport(db, account.school_id)
    encrypted = bool(settings().integration_encryption_key)
    return {'email': encrypted and available(db, account.school_id),
            'whatsapp': encrypted and bool(account.phone) and bool(transport),
            'whatsapp_message': 'Informe e salve seu telefone com DDD em Minha conta.' if not account.phone
                else 'Se o WhatsApp estiver indisponível, confirme por e-mail ou procure a Secretaria.'}


def challenge(db,account,purpose,channel):
    config=settings()
    if not config.integration_encryption_key:
        fail(409,'Não foi possível solicitar o código agora. Tente novamente ou procure a Secretaria.')
    transport=None;instance=None
    if channel=='email':
        from .notification_email import available
        if not available(db, account.school_id):fail(409,'Não foi possível solicitar o código por e-mail agora. Tente novamente ou procure a Secretaria.')
        conn=None;kind='smtp_email';target=account.email
    else:
        if not account.phone:fail(422,'Informe e salve seu telefone com DDD em Minha conta ou confirme por e-mail.')
        transport, instance = whatsapp_transport(db, account.school_id)
        if not transport:fail(409,'Não foi possível solicitar o código por WhatsApp agora. Utilize o e-mail ou procure a Secretaria.')
        conn=instance if transport=='legacy' else None
        kind='connect_text';target=account.phone
    db.execute(update(m.PortalChallenge).where(m.PortalChallenge.account_id==account.id,m.PortalChallenge.purpose==purpose,m.PortalChallenge.used.is_(False)).values(used=True))
    code=f'{secrets.randbelow(1_000_000):06d}'
    item=m.PortalChallenge(account_id=account.id,purpose=purpose,channel=channel,code_hash=code_hash(account.id,purpose,code),expires_at=now()+timedelta(minutes=10))
    db.add(item);db.flush()
    from .institution import identity_data
    school_name=identity_data(db)['display_name']
    text=f'Seu código de acesso — {school_name} — é {code}. Válido por 10 minutos. Não compartilhe este código. Ignore esta mensagem se não solicitou.'
    payload={'number':target,'text':text} if kind=='connect_text' else {'to':target,'subject':'Código de acesso — '+school_name,'text':text}
    payload['expires_at']=item.expires_at.isoformat()
    try:
        if transport=='instance':
            from .connect_core import enqueue_connect_message
            enqueue_connect_message(db,account.school_id,instance.id,payload,'otp:'+item.id)
        else:
            enqueue(db,account.school_id,kind,payload,'otp:'+item.id,conn.id if conn else None)
    except (IntegrationFailure, HTTPException):
        fail(409,'Não foi possível solicitar o código agora. Tente novamente ou procure a Secretaria.')
    return {'ok':True,'message':'Código solicitado. Consulte o canal escolhido.','expires_in_seconds':600}

def consume_code(db,account,purpose,code):
    item=db.scalar(select(m.PortalChallenge).where(m.PortalChallenge.account_id==account.id,m.PortalChallenge.purpose==purpose,m.PortalChallenge.used.is_(False)).order_by(m.PortalChallenge.created_at.desc()).with_for_update())
    if not item or utc(item.expires_at)<now() or item.attempts>=5:fail(400,'Código inválido ou expirado. Solicite um novo código.')
    item.attempts+=1
    if not secrets.compare_digest(item.code_hash,code_hash(account.id,purpose,code)):
        db.commit();fail(400,'Código inválido ou expirado.')
    item.used=True
    return item

@router.post('/verification/request')
def request_verification(data:s.VerifyRequest,request:Request,db:DB,account:Parent):
    rate_limit(db,request,'verify-send',account.id,4,600)
    return challenge(db,account,'verify',data.channel)

@router.post('/verification/confirm')
def confirm_verification(data:s.VerifyCode,request:Request,db:DB,account:Parent):
    item=consume_code(db,account,'verify',data.code)
    if item.channel=='email':account.email_verified=True
    else:account.phone_verified=True
    parent_audit(db,request,account,'contact.verified',account,{'channel':item.channel})
    return account_output(account)

@router.post('/password/request')
def reset_request(data:s.ResetRequest,request:Request,db:DB):
    request_csrf(request)
    email=str(data.email).lower();rate_limit(db,request,'reset',email,4,600)
    school=login_school(db,data.school_id,data.campaign_slug)
    account=db.scalar(select(m.PortalAccount).where(m.PortalAccount.school_id==school.id,m.PortalAccount.email==email,m.PortalAccount.active.is_(True)))
    from .notification_email import available
    if account and settings().integration_encryption_key and available(db, school.id):
        challenge(db,account,'reset','email')
    return {'ok':True,'message':'Caso haja uma conta e envio de e-mail configurado, um código será enviado. Caso contrário, procure a Secretaria.'}

@router.post('/password/confirm')
def reset_confirm(data:s.ResetConfirm,request:Request,db:DB,response:Response):
    request_csrf(request)
    email=str(data.email).lower();rate_limit(db,request,'reset-confirm',email,10)
    school=login_school(db,data.school_id,data.campaign_slug)
    account=db.scalar(select(m.PortalAccount).where(m.PortalAccount.school_id==school.id,m.PortalAccount.email==email,m.PortalAccount.active.is_(True)))
    if not account:fail(400,'Código inválido ou expirado.')
    consume_code(db,account,'reset',data.code)
    account.password_hash=hash_password(data.password)
    db.execute(update(m.PortalSession).where(m.PortalSession.account_id==account.id).values(revoked=True))
    parent_audit(db,request,account,'password.reset',account)
    from .embedding import cookie
    cookie(response,'pige_portal',path='/api/v1/portal',delete=True,db=db)
    return {'ok':True}

@router.get('/admissions')
def list_admissions(db:DB,account:Parent,page:int=Query(1,ge=1),page_size:int=Query(20,ge=1,le=50)):
    stmt=select(m.Admission).where(m.Admission.account_id==account.id,m.Admission.school_id==account.school_id)
    total=db.scalar(select(func.count()).select_from(stmt.subquery()))
    return {'items':[admission_output(db,x) for x in db.scalars(stmt.order_by(m.Admission.created_at.desc()).offset((page-1)*page_size).limit(page_size))],'total':total,'page':page,'page_size':page_size}

def valid_group(db,campaign,id):
    from .enrollments import check_group
    if id not in campaign.class_group_ids:fail(422,'Turma não oferecida neste processo.')
    group=db.get(m.ClassGroup,id)
    if not group or group.school_id!=campaign.school_id:fail(422,'Turma não encontrada.')
    if campaign.academic_year_id and group.academic_year_id!=campaign.academic_year_id:
        fail(422,'Esta oferta não pertence ao período letivo do processo.')
    check_group(db,group,campaign.school_id)
    return group

@router.get('/admissions/{id}/campaign')
def own_campaign(id:str, db:DB, account:Parent):
    row=own_admission(db,account,id)
    return campaign_output(db,db.get(m.AdmissionCampaign,row.campaign_id))

def student_snapshot(data, previous=None):
    snapshot = {**data.student.model_dump(mode='json'), 'previous_school': data.previous_school}
    if data.student_profile is not None:
        snapshot['student_profile'] = data.student_profile.model_dump(mode='json')
    elif previous and 'student_profile' in previous:
        # Clientes anteriores não apagam informações complementares que desconhecem.
        snapshot['student_profile'] = previous['student_profile']
    return snapshot


@router.post('/admissions',status_code=201)
def create_admission(data:s.AdmissionInput,request:Request,db:DB,account:Parent):
    rate_limit(db,request,'admission-create',account.id,20)
    campaign=get_campaign(db,id=data.campaign_id,open_required=True)
    if campaign.school_id!=account.school_id:fail(404,'Processo não encontrado nesta escola.')
    lock_school(db,account.school_id)
    previous=db.scalar(select(m.Admission).where(m.Admission.account_id==account.id,m.Admission.client_key==data.client_key))
    if previous:
        expected=student_snapshot(data, previous.student_data)
        if (previous.campaign_id!=campaign.id or previous.class_group_id!=data.class_group_id
                or previous.student_data!=expected or previous.relationship!=data.relationship or previous.notes!=data.notes):
            fail(409,'Chave de operação já usada com outros dados. Reabra a inscrição existente.')
        return admission_output(db,previous)
    valid_group(db,campaign,data.class_group_id)
    if db.scalar(select(func.count()).select_from(m.Admission).where(m.Admission.account_id==account.id,m.Admission.status.not_in(['rejected','withdrawn','enrolled'])))>=20:
        fail(409,'Limite de inscrições abertas atingido. Procure a Secretaria.')
    child=student_snapshot(data)
    obj=m.Admission(school_id=account.school_id,campaign_id=campaign.id,account_id=account.id,number=number(db,account.school_id,'admission','PRE-'),client_key=data.client_key,class_group_id=data.class_group_id,student_data=child,relationship=data.relationship,notes=data.notes)
    db.add(obj);db.flush();parent_audit(db,request,account,'admission.created',obj)
    return admission_output(db,obj)

@router.get('/admissions/{id}')
def detail(id:str,db:DB,account:Parent):return admission_output(db,own_admission(db,account,id))

@router.patch('/admissions/{id}')
def edit_admission(id:str,data:s.AdmissionEdit,request:Request,db:DB,account:Parent):
    lock_school(db,account.school_id)
    obj=own_admission(db,account,id);check_version(obj,data.version)
    if obj.status not in EDITABLE:fail(409,'Inscrição não está aberta para edição. Solicite correção à Secretaria.')
    campaign=editable_campaign(db,obj);valid_group(db,campaign,data.class_group_id)
    obj.class_group_id=data.class_group_id;obj.student_data=student_snapshot(data,obj.student_data);obj.relationship=data.relationship;obj.notes=data.notes;obj.version+=1
    parent_audit(db,request,account,'admission.updated',obj)
    return admission_output(db,obj)

@router.post('/admissions/{id}/submit')
def submit(id:str,data:s.SubmitAdmission,request:Request,db:DB,account:Parent):
    lock_school(db,account.school_id);obj=own_admission(db,account,id);check_version(obj,data.version)
    if obj.status not in EDITABLE:fail(409,'Inscrição já enviada ou encerrada.')
    campaign=editable_campaign(db,obj);valid_group(db,campaign,obj.class_group_id)
    if data.terms_version!=campaign.terms_version:fail(409,'O aviso de privacidade foi atualizado. Leia e aceite a versão atual.')
    if campaign.require_verified_contact and not(account.email_verified or account.phone_verified):fail(409,'Valide um contato antes de enviar a inscrição.')
    if campaign.require_documents:
        delivered=set(db.scalars(select(m.AdmissionAttachment.document_type_id).where(m.AdmissionAttachment.admission_id==obj.id,m.AdmissionAttachment.active.is_(True),m.AdmissionAttachment.review_status!='rejected')))
        if any(d.required and d.id not in delivered for d in document_types(db,obj)):fail(409,'Envie os documentos obrigatórios antes de concluir.')
    # Não captura o hash de senha nem atribui vínculo com alunos existentes.
    obj.guardian_snapshot={**(account.personal_details or {}),**{k:getattr(account,k) for k in ('name','email','cpf','phone','address','email_verified','phone_verified')}}
    obj.consent={'terms_version':campaign.terms_version,'privacy_notice':campaign.privacy_notice,'accepted_at':now().isoformat(),'account_id':account.id,'legal_responsibility':True,'ip':request.client.host if request.client else '', 'user_agent':request.headers.get('user-agent','')[:400]}
    obj.status='submitted';obj.submitted_at=now();obj.version+=1
    add_message(db,obj,'Inscrição enviada para análise da Secretaria. O envio não garante vaga.','submitted',account=account)
    parent_audit(db,request,account,'admission.submitted',obj,{'terms_version':campaign.terms_version})
    admission_notification(db,obj,f'Inscrição {obj.number} recebida pela Secretaria.','submitted')
    db.flush();return admission_output(db,obj)

@router.post('/admissions/{id}/withdraw')
def withdraw(id:str,data:s.FinalizeAdmission,request:Request,db:DB,account:Parent):
    lock_school(db,account.school_id);obj=own_admission(db,account,id);check_version(obj,data.version)
    if obj.status in ('approved','enrolled','rejected','withdrawn'):fail(409,'Para esta situação, solicite atendimento à Secretaria.')
    obj.status='withdrawn';obj.version+=1;add_message(db,obj,data.reason,'withdrawn',account=account)
    parent_audit(db,request,account,'admission.withdrawn',obj)
    return admission_output(db,obj)

@router.post('/admissions/{id}/messages',status_code=201)
def message(id:str,data:s.MessageInput,request:Request,db:DB,account:Parent):
    rate_limit(db,request,'messages',account.id,30)
    obj=own_admission(db,account,id)
    if data.internal:fail(403,'Responsáveis não podem criar notas internas.')
    if obj.status in ('rejected','withdrawn'):fail(409,'Inscrição encerrada.')
    add_message(db,obj,data.text,account=account);parent_audit(db,request,account,'message.created',obj)
    db.flush();return admission_output(db,obj)

@router.post('/admissions/{id}/attachments',status_code=201)
def upload(id:str,request:Request,db:DB,account:Parent,document_type_id:str=Form(''),version:int=Form(...),file:UploadFile=File(...)):
    rate_limit(db,request,'uploads',account.id,30)
    lock_school(db,account.school_id);obj=own_admission(db,account,id);check_version(obj,version)
    if obj.status not in EDITABLE:fail(409,'Envio documental permitido em rascunho ou correção solicitada.')
    complementary = not document_type_id
    if not complementary and document_type_id not in {d.id for d in document_types(db,obj)}:fail(422,'Tipo documental não aplicável a esta inscrição.')
    maximum=settings().max_upload_mb*1024*1024;content=file.file.read(maximum+1)
    if len(content)>maximum:fail(413,'Arquivo maior que o limite configurado.')
    name=Path((file.filename or 'arquivo').replace('\\','/')).name[:240]
    mime=validate_upload(content,name)
    count_query=select(func.count()).select_from(m.AdmissionAttachment).where(m.AdmissionAttachment.admission_id==obj.id,m.AdmissionAttachment.active.is_(True))
    if not complementary:count_query=count_query.where(m.AdmissionAttachment.document_type_id!=document_type_id)
    count=db.scalar(count_query)
    used=db.scalar(select(func.coalesce(func.sum(m.AdmissionAttachment.size),0)).join(m.Admission,m.Admission.id==m.AdmissionAttachment.admission_id).where(m.Admission.account_id==account.id))
    if count>=settings().portal_max_files or used+len(content)>settings().portal_max_storage_mb*1024*1024:fail(413,'Limite de armazenamento do portal atingido. Procure a Secretaria.')
    if complementary:
        dtype=db.scalar(select(m.DocumentType).where(m.DocumentType.school_id==account.school_id,m.DocumentType.name==COMPLEMENTARY_DOCUMENT))
        if not dtype:
            dtype=m.DocumentType(school_id=account.school_id,name=COMPLEMENTARY_DOCUMENT,required=False)
            db.add(dtype);db.flush()
        document_type_id=dtype.id
    else:
        # Required types retain one current version; complementary uploads accumulate.
        db.execute(update(m.AdmissionAttachment).where(m.AdmissionAttachment.admission_id==obj.id,m.AdmissionAttachment.document_type_id==document_type_id,m.AdmissionAttachment.active.is_(True)).values(active=False))
    from .storage import put_bytes, backend_name
    key=f'{account.school_id}/portal/{uid()}'
    put_bytes(key,content,mime)
    backend=backend_name();bucket=settings().storage_bucket if backend=='s3' else ''
    db.info.setdefault('new_storage_objects',[]).append((backend,bucket,key))
    attachment=m.AdmissionAttachment(school_id=account.school_id,admission_id=obj.id,document_type_id=document_type_id,original_name=name,storage_key=key,mime_type=mime,size=len(content),sha256=hashlib.sha256(content).hexdigest(),storage_backend=backend,bucket_name=bucket)
    db.add(attachment);obj.version+=1;db.flush();parent_audit(db,request,account,'attachment.uploaded',attachment,{'sha256':attachment.sha256})
    return admission_output(db,obj)

def attachment_response(obj):
    from .storage import read_bytes
    try:raw=read_bytes(obj)
    except (FileNotFoundError,KeyError):fail(404,'Arquivo indisponível.')
    if not secrets.compare_digest(hashlib.sha256(raw).hexdigest(),obj.sha256):fail(409,'Integridade do arquivo inválida.')
    name=Path(obj.original_name.replace('\\','/')).name.replace('"','')
    return Response(raw,media_type=obj.mime_type,headers={'Content-Disposition':f'attachment; filename="{name}"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})

@router.get('/admissions/{id}/attachments/{attachment_id}')
def download(id:str,attachment_id:str,request:Request,db:DB,account:Parent):
    obj=own_admission(db,account,id)
    attachment=db.scalar(select(m.AdmissionAttachment).where(m.AdmissionAttachment.id==attachment_id,m.AdmissionAttachment.admission_id==obj.id,m.AdmissionAttachment.active.is_(True)))
    if not attachment:fail(404,'Arquivo não encontrado.')
    parent_audit(db,request,account,'attachment.downloaded',attachment)
    return attachment_response(attachment)

@router.get('/admissions/{id}/receipt.pdf')
def receipt(id:str,request:Request,db:DB,account:Parent):
    obj=own_admission(db,account,id)
    if obj.status=='draft':fail(409,'Envie a inscrição antes de obter o protocolo.')
    school=db.get(m.School,obj.school_id)
    data=render_pdf(school,'Protocolo de inscrição online',[
        ('Protocolo',obj.number),('Aluno',obj.student_data['name']),('Responsável',obj.guardian_snapshot.get('name',account.name)),
        ('Processo',db.get(m.AdmissionCampaign,obj.campaign_id).title),('Turma pretendida',db.get(m.ClassGroup,obj.class_group_id).name),
        ('Situação',STATUS_LABELS[obj.status]),('Enviada em',str(obj.submitted_at)),
    ],'Protocolo de recebimento. Não constitui garantia de vaga, comprovação de pagamento ou declaração de matrícula ativa.', db=db, module='Inscrições online')
    parent_audit(db,request,account,'receipt.generated',obj)
    return Response(data,media_type='application/pdf',headers={'Content-Disposition':f'attachment; filename="inscricao-{obj.number}.pdf"','Cache-Control':'no-store'})

@router.get('/admissions/{id}/issued/{issued_id}')
def issued(id:str,issued_id:str,request:Request,db:DB,account:Parent):
    obj=own_admission(db,account,id)
    record=db.get(m.IssuedDocument,issued_id)
    if not obj.enrollment_id or not record or record.school_id!=obj.school_id or record.enrollment_id!=obj.enrollment_id:fail(404,'Documento não encontrado.')
    from .contract_history import access_state
    if record.kind == 'official_bulletin' or record.history_removed_at is not None:
        fail(404, 'Documento não encontrado.')
    access = access_state(db, record)
    if not access['downloadable']:
        fail(409, 'Esta via substituída não está disponível para download.')
    if obj.contract_signing_order!='applicant_first' and record.template_id and record.template_id==obj.contract_template_id and record.signature_status not in ('company_signed','pending_validation','verified','rejected'):
        fail(409,'A escola ainda está preparando a assinatura do contrato.')
    if record.template_id:
        from .contract_signatures import _latest, latest_signed_file
        historical = _latest(db, record) if access['superseded'] else None
        stored = db.get(m.FileRecord, historical.file_id) if historical else latest_signed_file(db, record)
        if not stored:fail(409,'A versão assinada pela escola está indisponível.')
    else:
        stored=db.get(m.FileRecord,record.file_id)
    if not stored or stored.school_id!=obj.school_id:fail(404,'Arquivo não encontrado.')
    from .storage import read_bytes
    try:raw=read_bytes(stored)
    except (FileNotFoundError,KeyError):fail(404,'Arquivo indisponível.')
    if not secrets.compare_digest(hashlib.sha256(raw).hexdigest(),stored.sha256):
        fail(409,'Integridade do arquivo inválida.')
    parent_audit(db,request,account,'issued.downloaded',record)
    filename=Path(stored.original_name.replace('\\','/')).name.replace('"','')
    return Response(raw,media_type=stored.mime_type,headers={
        'Content-Disposition':f'attachment; filename="{filename}"',
        'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})


@router.post('/admissions/{id}/issued/{issued_id}/external-signature')
def submit_signed_contract(id:str,issued_id:str,request:Request,db:DB,account:Parent,file:UploadFile=File(...)):
    """Recebe o mesmo PDF após assinatura externa no Gov.br; não confirma a matrícula por si só."""
    obj=own_admission(db,account,id)
    if obj.status!='approved' or not obj.enrollment_id or not obj.contract_template_id:
        fail(409,'A inscrição precisa estar aprovada e possuir contrato para assinatura.')
    rate_limit(db,request,'contract-upload',account.id+':'+id,6,900)
    lock_school(db,account.school_id)
    # Recarrega após a gravação do limite e obtém bloqueio antes de modificar revisões.
    obj=own_admission(db,account,id)
    record=db.scalar(select(m.IssuedDocument).where(
        m.IssuedDocument.id==issued_id,m.IssuedDocument.school_id==account.school_id,
        m.IssuedDocument.enrollment_id==obj.enrollment_id,
        m.IssuedDocument.template_id==obj.contract_template_id,
        m.IssuedDocument.template_version==str(obj.contract_template_version)).with_for_update())
    if not record or (record.snapshot or {}).get('template_revision_sha256')!=obj.contract_template_revision_sha256:
        fail(404,'Contrato da revisão aprovada não encontrado.')
    if obj.contract_signing_order!='applicant_first' and record.signature_status not in ('company_signed','pending_validation','verified','rejected'):
        fail(409,'A escola deve assinar o contrato com o certificado A1 antes do envio pelo responsável.')
    enrollment=db.get(m.Enrollment,obj.enrollment_id)
    from .admission_parties import signer
    guardian = signer(db, obj, enrollment)
    if not guardian or not guardian.cpf or account.cpf!=guardian.cpf:
        fail(409,'O CPF do titular da conta deve coincidir com o responsável da matrícula. Procure a Secretaria.')
    maximum=settings().max_upload_mb*1024*1024
    raw=file.file.read(maximum+1)
    if len(raw)>maximum:fail(413,'Arquivo acima do limite configurado.')
    if not file.filename or Path(file.filename).suffix.lower()!='.pdf':
        fail(422,'Envie o PDF assinado no portal Gov.br, sem conversão de formato.')
    validate_upload(raw,file.filename)
    from .contract_signatures import submit_external_signature
    submit_external_signature(db,record,raw,actor_id=account.id,request=request,expected_signer_cpf=guardian.cpf)
    parent_audit(db,request,account,'contract.submitted',record,{'sha256':hashlib.sha256(raw).hexdigest()})
    db.flush()
    return {'id':record.id,'signature_status':record.signature_status,'message':'Arquivo recebido. A matrícula aguarda a validação da assinatura pela Secretaria.'}

@router.get('/admissions/{id}/fee')
def admission_fee(id:str,db:DB,account:Parent,response:Response):
    from .admission_fees import fee_view
    response.headers['Cache-Control']='no-store'
    return fee_view(db,own_admission(db,account,id),account)


@router.post('/admissions/{id}/fee')
def request_admission_fee(id:str,data:s.AdmissionFeeIssue,db:DB,account:Parent,request:Request,response:Response):
    from .admission_fees import request_fee
    response.headers['Cache-Control']='no-store'
    lock_school(db,account.school_id)
    obj=own_admission(db,account,id)
    result,charge,created=request_fee(db,obj,account,data.quote)
    if created:
        parent_audit(db,request,account,'admission.fee_requested',charge,{'admission_id':obj.id,'protocol':obj.number})
    return result


@router.get('/admissions/{id}/charges')
def charges(id:str,db:DB,account:Parent):
    from .banking import charge_output
    obj=own_admission(db,account,id)
    return [charge_output(x,public=True) for x in db.scalars(select(m.BankCharge).where(m.BankCharge.school_id==obj.school_id,m.BankCharge.admission_id==obj.id,m.BankCharge.account_id==account.id).order_by(m.BankCharge.due_on))]

@router.patch('/me')
def update_profile(data:s.PortalProfile,account:Parent,db:DB,request:Request):
    lock_school(db,account.school_id);check_version(account,data.version)
    if data.phone!=account.phone:
        account.phone_verified=False
        db.execute(update(m.PortalChallenge).where(m.PortalChallenge.account_id==account.id,m.PortalChallenge.channel=='whatsapp',m.PortalChallenge.used.is_(False)).values(used=True))
    details=set(s.GuardianDetails.model_fields)
    for key,value in data.model_dump(exclude={'version',*details}).items():setattr(account,key,value)
    changed=data.model_dump(mode='json',include=details,exclude_unset=True)
    account.personal_details={**(account.personal_details or {}),**changed}
    account.version+=1
    parent_audit(db,request,account,'profile.updated',account,{'official_records_unchanged':True})
    return account_output(account)
