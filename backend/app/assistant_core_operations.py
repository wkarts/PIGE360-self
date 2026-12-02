"""Confirmed host operations. Native banking rules and its transactional outbox own the effects."""
import hashlib
import json
from time import time
from uuid import UUID, uuid4

from fastapi import Request
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlalchemy import select, update

from .assistant_core_models import AssistantCoreOperation as Operation, AssistantCoreInstallation
from .common import audit
from .online_schemas import ChargeInput
from .security import Actor, DB, Scope, fail, lock_school, request_csrf


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':'), default=str).encode()).hexdigest()


def snapshot(db, school, data):
    from .banking import payer_for, connection
    payer, admission, enrollment, account = payer_for(db, school, data)
    bank = connection(db, school.id, 'asaas') if data.collection_mode == 'provider' else None
    if bank:
        from .asaas_policy import policy_for, enabled_for, check_single_charge
        policy = policy_for(bank)
        if not enabled_for(policy, data.billing_type):
            fail(409, 'O meio de cobrança está desabilitado para esta escola.')
        check_single_charge(policy, data.amount)
    fingerprint = digest({'payload':data.model_dump(mode='json'), 'payer':payer, 'admission':admission,
                          'enrollment':enrollment, 'account':account,
                          'bank': [bank.id, bank.version] if bank else None})
    preview = {'payer':payer.get('name', ''), 'description':data.description, 'amount':str(data.amount),
               'total_amount':str(data.amount * data.installment_count), 'due_on':str(data.due_on),
               'installment_count':data.installment_count, 'collection_mode':data.collection_mode,
               'billing_type':data.billing_type, 'use_recurring_card':data.use_recurring_card,
               'required_for_enrollment':data.required_for_enrollment,
               'effect':'queue_bank_charge' if bank else 'create_internal_charge'}
    return fingerprint, preview


def output(row):
    status = 'expired' if row.status == 'pending' and row.expires_at <= time() else row.status
    return {'id':row.id, 'action':row.action, 'status':status, 'preview_hash':row.preview_hash,
            'expires_at':row.expires_at, 'preview':row.preview, 'result':row.result}


class ConfirmInput(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
    preview_hash: str = Field(pattern=r'^[a-f0-9]{64}$')
    confirm: StrictBool


def register(router):
    from .assistant_core import authorize_action, revalidate, status_of

    def local(db, user, school, request):
        permissions = revalidate(db, user, school, request)
        if not permissions['create_charge'] or not status_of(db, school, permissions)['enabled']:
            fail(403, 'Operação não permitida para este perfil e escola.')

    def authorized_lock(db, user, school, request):
        authorize_action(db, user, school, 'create_charge', request)
        identity = (user.id, user.role, db.get(AssistantCoreInstallation, 1).version)
        if db.bind.dialect.name == 'sqlite':
            from .models import School
            # SQLite ignores SELECT FOR UPDATE. Acquire its write lock before checking the key.
            db.execute(update(School).where(School.id == school.id)
                       .values(version=School.version, updated_at=School.updated_at))
        else:
            lock_school(db, school.id)
        local(db, user, school, request)
        installation = db.get(AssistantCoreInstallation, 1)
        if not installation or (user.id, user.role, installation.version) != identity:
            fail(409, 'Perfil ou instalação alterados. Atualize o assistente.')

    def owned(db, user, school, request, ident, lock=False):
        stmt = select(Operation).where(Operation.id == str(ident), Operation.school_id == school.id,
                                       Operation.user_id == user.id, Operation.session_id == request.state.auth_session_id)
        if lock:
            # UPDATE also serializes confirmations under SQLite; SELECT FOR UPDATE is a no-op there.
            db.execute(update(Operation).where(Operation.id == str(ident), Operation.school_id == school.id,
                                               Operation.user_id == user.id).values(version=Operation.version))
        row = db.scalar(stmt.execution_options(populate_existing=True))
        if not row or row.action != 'create_charge':
            fail(404, 'Operação não encontrada nesta sessão e escola.')
        return row

    @router.post('/operations/create-charge/preview')
    def prepare(data: ChargeInput, db: DB, user: Actor, school: Scope, request: Request):
        request_csrf(request)
        authorized_lock(db, user, school, request)
        requested = digest(data.model_dump(mode='json'))
        prior = db.scalar(select(Operation).where(Operation.school_id == school.id,
            Operation.user_id == user.id, Operation.client_key == data.client_key))
        if prior:
            if prior.request_hash != requested or prior.session_id != request.state.auth_session_id:
                fail(409, 'Chave já utilizada. Atualize a prévia antes de continuar.')
            return output(prior)
        ident = str(uuid4())
        native = data.model_copy(update={'client_key':'assistant:' + ident})
        fingerprint, preview = snapshot(db, school, native)
        row = Operation(id=ident, school_id=school.id, user_id=user.id, session_id=request.state.auth_session_id,
                        action='create_charge', client_key=data.client_key, request_hash=requested,
                        preview_hash=fingerprint, payload=native.model_dump(mode='json'), preview=preview,
                        status='pending', expires_at=time()+900)
        db.add(row)
        db.flush()
        audit(db, request, user, 'assistant_core.operation_prepared', row, school.id, {'action':row.action})
        return output(row)

    @router.get('/operations/{ident}')
    def get_operation(ident: UUID, db: DB, user: Actor, school: Scope, request: Request):
        local(db, user, school, request)
        return output(owned(db, user, school, request, ident))

    @router.post('/operations/{ident}/confirm')
    def confirm(ident: UUID, data: ConfirmInput, db: DB, user: Actor, school: Scope, request: Request):
        request_csrf(request)
        if data.confirm is not True:
            fail(422, 'Confirme explicitamente a cobrança apresentada.')
        authorized_lock(db, user, school, request)
        row = owned(db, user, school, request, ident, lock=True)
        if row.preview_hash != data.preview_hash:
            fail(409, 'Confira a prévia atual antes de confirmar.')
        if row.status == 'confirmed':
            return output(row)
        if row.status != 'pending' or row.expires_at <= time():
            fail(409, 'Prévia expirada ou cancelada. Prepare uma nova operação.')
        native = ChargeInput.model_validate(row.payload)
        fingerprint, _ = snapshot(db, school, native)
        if fingerprint != row.preview_hash:
            fail(409, 'Cadastro ou configuração alterados. Gere e confira outra prévia.')
        from .banking import create_charges
        row.result = create_charges(native, db, user, school, request)
        row.status = 'confirmed'
        row.version += 1
        audit(db, request, user, 'assistant_core.operation_confirmed', row, school.id,
              {'action':row.action, 'count':row.result['count']})
        db.flush()
        return output(row)

    @router.post('/operations/{ident}/cancel')
    def cancel(ident: UUID, db: DB, user: Actor, school: Scope, request: Request):
        request_csrf(request)
        local(db, user, school, request)
        row = owned(db, user, school, request, ident, lock=True)
        if row.status == 'confirmed':
            fail(409, 'Operação já confirmada. Consulte a cobrança no módulo financeiro.')
        if row.status == 'pending':
            row.status = 'cancelled'
            row.version += 1
            audit(db, request, user, 'assistant_core.operation_cancelled', row, school.id, {'action':row.action})
        return output(row)
