import time
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from sqlalchemy import func, select

from app import models as m
from app.assistant_core_models import AssistantCoreOperation
from app.db import SessionLocal
from test_assistant_core import fake_core, install, configure, post, member, CSRF


@pytest.fixture
def ready(api, install, fake_core):
    fake_core.actions.append('create_charge')
    configure(api)
    student = api.student('Aluno da operação assistida')
    guardian = api.guardian(student)
    enrollment = api.enroll(student, api.catalogs()['group'])
    return {'enrollment_id':enrollment['id'],'amount':'123.45','due_on':'2027-02-15',
            'description':'Mensalidade confirmada','collection_mode':'manual','client_key':str(uuid4())}


def confirm(api, op, expected=200, **overrides):
    return post(api, 'operations/'+op['id']+'/confirm', {'confirm':True,'preview_hash':op['preview_hash'], **overrides}, expected)


def charges(api):
    with SessionLocal() as db:
        return db.scalar(select(func.count()).select_from(m.BankCharge).where(m.BankCharge.school_id == api.school['id']))


def test_preview_confirm_replay_and_cancel_use_native_banking(api, ready, fake_core):
    op = post(api, 'operations/create-charge/preview', ready)
    assert op['status'] == 'pending' and charges(api) == 0
    assert post(api, 'operations/create-charge/preview', ready)['id'] == op['id']
    confirm(api, op, 422, confirm=False)
    result = confirm(api, op)
    assert result['status'] == 'confirmed' and result['result']['count'] == 1
    assert result['result']['items'][0]['collection_mode'] == 'manual'
    assert confirm(api, op)['result'] == result['result'] and charges(api) == 1
    assert api.get('/assistant/operations/'+op['id'])['status'] == 'confirmed'
    post(api, 'operations/'+op['id']+'/cancel', {}, 409)
    assert all('Aluno da operação' not in str(call) and ready['enrollment_id'] not in str(call) for call in fake_core.calls)


@pytest.mark.parametrize('change', ['cancel', 'expire', 'payer', 'grant'])
def test_changed_or_revoked_preview_cannot_execute(api, ready, fake_core, change):
    op = post(api, 'operations/create-charge/preview', ready)
    if change == 'cancel':
        post(api, 'operations/'+op['id']+'/cancel', {})
    elif change == 'expire':
        with SessionLocal.begin() as db:
            db.get(AssistantCoreOperation, op['id']).expires_at = time.time()-1
    elif change == 'payer':
        with SessionLocal.begin() as db:
            link = db.scalar(select(m.GuardianLink).where(m.GuardianLink.school_id == api.school['id']))
            db.get(m.Person, link.person_id).name = 'Nome alterado depois da prévia'
    else:
        fake_core.actions.remove('create_charge')
    confirm(api, op, 403 if change == 'grant' else 409)
    assert charges(api) == 0


def test_confirmation_cannot_change_payload_or_use_another_session(api, ready):
    op = post(api, 'operations/create-charge/preview', ready)
    confirm(api, op, 422, amount='0.01')
    confirm(api, op, 409, preview_hash='0'*64)
    other = member(api, 'finance')
    post(api, 'operations/'+op['id']+'/confirm', {'confirm':True,'preview_hash':op['preview_hash']}, 404, auth=other)
    assert charges(api) == 0


def test_failed_native_execution_rolls_back_operation_and_charge(api, ready, monkeypatch):
    from app import banking
    from app.security import fail
    op = post(api, 'operations/create-charge/preview', ready)
    native = banking.create_charges
    def interrupted(*args, **kwargs):
        native(*args, **kwargs)
        fail(409, 'Falha sintética após gravar antes do commit')
    monkeypatch.setattr(banking, 'create_charges', interrupted)
    confirm(api, op, 409)
    assert charges(api) == 0
    assert api.get('/assistant/operations/'+op['id'])['status'] == 'pending'
    monkeypatch.setattr(banking, 'create_charges', native)
    assert confirm(api, op)['status'] == 'confirmed'


def test_concurrent_previews_and_confirmations_are_idempotent(api, ready):
    with ThreadPoolExecutor(max_workers=2) as pool:
        previews = list(pool.map(lambda _: post(api, 'operations/create-charge/preview', ready), range(2)))
        assert previews[0]['id'] == previews[1]['id']
        results = list(pool.map(lambda _: confirm(api, previews[0]), range(2)))
    assert results[0]['result'] == results[1]['result']
    assert charges(api) == 1
