"""Reabertura auditada de contratos, conservando as vias e assinaturas anteriores."""
from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, update

from . import models as m
from .common import audit
from .contract_history import access_state
from .contract_signatures import ensure_current_contract
from .contract_templates import AUTOMATIC_FIELDS, _available_fields, _context, _is_contract_kind, _versioned_template
from .db import now
from .security import Actor, DB, Scope, check_version, fail, lock_school, require, scoped

router = APIRouter(prefix='/api/v1/schools/{school_id}', tags=['Reabertura de contratos'])


class ContractReopenInput(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    version: int = Field(ge=1)
    reason: str = Field(min_length=3, max_length=1000)


def _admission(db, school_id, enrollment_id):
    return db.scalar(select(m.Admission).where(m.Admission.school_id == school_id,
                                             m.Admission.enrollment_id == enrollment_id))


def _is_contract(db, document):
    kind = (document.snapshot or {}).get('template_kind')
    if not kind and document.template_id:
        template = db.get(m.DocumentTemplate, document.template_id)
        kind = template.kind if template and template.school_id == document.school_id else ''
    return bool(document.template_id and document.enrollment_id and _is_contract_kind(kind or ''))


@router.get('/enrollments/{enrollment_id}/contracts')
def enrollment_contracts(enrollment_id: str, db: DB, user: Actor, school: Scope):
    require(user, 'documents.read')
    scoped(db, m.Enrollment, enrollment_id, school.id)
    admission = _admission(db, school.id, enrollment_id)
    from .access_security import permissions_for
    permissions = permissions_for(user)
    allowed = 'documents.generate' in permissions and (not admission or (
        'admissions.write' in permissions and user.role in {'admin', 'direction'}
        and admission.status in {'approved', 'enrolled'}))
    documents = db.scalars(select(m.IssuedDocument).where(m.IssuedDocument.school_id == school.id,
        m.IssuedDocument.enrollment_id == enrollment_id, m.IssuedDocument.history_removed_at.is_(None))
        .order_by(m.IssuedDocument.created_at.desc(), m.IssuedDocument.id)).all()
    drafts = db.scalars(select(m.ContractPreparationDraft).where(m.ContractPreparationDraft.school_id == school.id,
        m.ContractPreparationDraft.enrollment_id == enrollment_id, m.ContractPreparationDraft.issue_revision > 1)).all()
    preparations = []
    for draft in drafts:
        if admission and admission.contract_template_id and (draft.template_id, draft.template_version) != (
                admission.contract_template_id, admission.contract_template_version):
            continue
        if any(doc.template_id == draft.template_id and doc.template_version == str(draft.template_version)
               and doc.issue_revision == draft.issue_revision for doc in documents):
            continue
        template = scoped(db, m.DocumentTemplate, draft.template_id, school.id)
        frozen = _versioned_template(db, template, draft.template_version)
        preparations.append({'template_id': draft.template_id, 'template_version': draft.template_version,
            'template_name': frozen.name, 'issue_revision': draft.issue_revision,
            'version': draft.version, 'values': draft.values})
    notified_ids = set(db.scalars(select(m.AuditEvent.entity_id).where(m.AuditEvent.school_id==school.id,
        m.AuditEvent.action=='contract.family_notice_requested',
        m.AuditEvent.entity_id.in_([doc.id for doc in documents])))) if documents else set()
    items = []
    for document in documents:
        if not _is_contract(db, document):
            continue
        access = access_state(db, document)
        pending = any(row['template_id'] == document.template_id
            and str(row['template_version']) == document.template_version for row in preparations)
        items.append({'id': document.id, 'version': document.version, 'template_id': document.template_id,
            'template_version': document.template_version, 'issue_revision': document.issue_revision,
            'can_notify_family': bool(admission and 'admissions.write' in permissions and 'documents.generate' in permissions
                and not access['superseded'] and document.id not in notified_ids
                and (admission.contract_signing_order=='applicant_first' or document.signature_status!='unsigned')
                and (admission.contract_template_id, str(admission.contract_template_version)) ==
                    (document.template_id, document.template_version)),
            'template_name': (document.snapshot or {}).get('template_name', ''),
            'contract_number': (document.snapshot or {}).get('contract_number', ''),
            'signature_status': document.signature_status, 'created_at': document.created_at,
            **access, 'file_id': document.file_id if access['downloadable'] else None,
            'can_reopen': allowed and not access['superseded'] and document.history_removed_at is None,
            'correction_pending': pending})
    return {'items': items, 'preparations': preparations}


@router.post('/issued-documents/{document_id}/reopen')
def reopen_contract(document_id: str, data: ContractReopenInput, db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'documents.read'); require(user, 'documents.generate')
    lock_school(db, school.id)
    document = scoped(db, m.IssuedDocument, document_id, school.id)
    check_version(document, data.version)
    if not _is_contract(db, document):
        fail(409, 'Selecione um contrato emitido com modelo e matrícula vinculados.')
    ensure_current_contract(db, document)
    enrollment = scoped(db, m.Enrollment, document.enrollment_id, school.id)
    admission = _admission(db, school.id, enrollment.id)
    if admission:
        require(user, 'admissions.write')
        if user.role not in {'admin', 'direction'}:
            fail(403, 'A reabertura do contrato da inscrição exige Direção ou Administração.')
        if admission.status not in {'approved', 'enrolled'}:
            fail(409, 'Reabra e confira a inscrição antes de corrigir seu contrato.')
    template = _versioned_template(db, scoped(db, m.DocumentTemplate, document.template_id, school.id), int(document.template_version))
    available = _available_fields(db, school, template) | {'financeiro.valor_matricula', 'financeiro.valor_contraturno'}
    signer_id = (admission.guardian_snapshot or {}).get('signer_person_id') if admission else None
    official = _context(db, school, enrollment, signer_id)
    # Valores manuais são recuperados; campos cadastrais serão lidos novamente na prévia.
    values = {key: value for key, value in (document.snapshot or {}).get('variables', {}).items()
        if key in available and (key not in AUTOMATIC_FIELDS or not official.get(key))}
    draft = db.scalar(select(m.ContractPreparationDraft).where(m.ContractPreparationDraft.school_id == school.id,
        m.ContractPreparationDraft.enrollment_id == enrollment.id, m.ContractPreparationDraft.template_id == document.template_id,
        m.ContractPreparationDraft.template_version == template.version))
    revision = document.issue_revision + 1
    if draft:
        draft.values = values; draft.issue_revision = revision; draft.updated_by = user.id; draft.version += 1
    else:
        draft = m.ContractPreparationDraft(school_id=school.id, enrollment_id=enrollment.id,
            template_id=document.template_id, template_version=template.version,
            issue_revision=revision, values=values, updated_by=user.id)
        db.add(draft)
    changed = db.execute(update(m.IssuedDocument).where(m.IssuedDocument.id == document.id,
        m.IssuedDocument.school_id == school.id, m.IssuedDocument.version == data.version,
        m.IssuedDocument.superseded_at.is_(None), m.IssuedDocument.history_removed_at.is_(None))
        .values(superseded_at=now(), version=m.IssuedDocument.version + 1))
    if changed.rowcount != 1:
        fail(409, 'O contrato mudou. Atualize antes de reabrir.')
    if admission:
        before = admission.status
        if admission.status == 'enrolled':
            admission.status = 'approved'
            admission.contract_correction_open = True
        admission.reviewed_by = user.id; admission.version += 1
        from .portal import add_message
        add_message(db, admission, 'Contrato reaberto para correção: ' + data.reason, kind='reopened', user=user, internal=True)
        audit(db, request, user, 'admission.contract_reopened', admission, school.id,
            {'reason': data.reason, 'previous_status': before, 'issued_document_id': document.id,
             'issue_revision': revision, 'enrollment_id': enrollment.id})
    db.flush()
    audit(db, request, user, 'contract.reopened', document, school.id,
        {'reason': data.reason, 'enrollment_id': enrollment.id, 'template_id': template.id,
         'template_version': template.version, 'issue_revision': revision, 'preparation_id': draft.id})
    return {'document_id': document.id, 'enrollment_id': enrollment.id, 'template_id': template.id,
        'template_version': template.version, 'issue_revision': revision,
        'version': draft.version, 'values': draft.values, 'admission_id': admission.id if admission else None}
