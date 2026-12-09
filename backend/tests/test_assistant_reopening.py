"""Reabertura pela IA usa os serviços nativos e mantém as vias anteriores."""
from uuid import uuid4

import pytest

from test_assistant_operator import call, execute, headers
from test_online import online, draft, submit, approve, pc
from test_admission_contract_choice import model, change


def propose(api, operation, arguments, custom_headers=None):
    payload = {'operation': operation, 'arguments': arguments, 'client_key': uuid4().hex}
    if custom_headers is None:
        return call(api, 'POST', '/operations', payload)
    return api.client.post(api.base+'/assistant/v2/operations', headers=custom_headers, json=payload)


def approve_operation(api, row, expected=200):
    return call(api, 'POST', '/operations/'+row['id']+'/approve', {
        'revision': row['revision'], 'preview_hash': row['preview_hash'],
        'confirmed': True, 'reason': 'Correção conferida pela administração.'}, expected=expected)


def finish(api, row):
    from app.main import app
    from app._assistant_vendor.argws_assistant.engine import Engine
    for _ in range(20):
        Engine.run_one(*app.state.assistant_operator.worker_state())
        result = call(api, 'GET', '/operations/'+row['id'])
        if result['status'] not in {'queued', 'executing'}:
            assert result['status'] == 'completed', result
            return result['result']
    pytest.fail('A operação não concluiu pela fila nativa do assistente.')


def issued_contract(o):
    api = o['api']
    admission = approve(o, submit(o, draft(o)))
    template = model(o, body='Contrato de {{aluno.nome}} em {{financeiro.parcelas}} parcelas.')
    admission = change(o, admission, template)
    document = api.post('/document-templates/'+template['id']+'/issue', {
        'enrollment_id': admission['enrollment_id'], 'template_version': template['version'],
        'values': {'financeiro.parcelas': '10'}, 'confirm_without_values': True})
    return admission, template, document


def test_reopening_catalog_requires_native_permissions_and_explicit_approval(online):
    from conftest import API
    from test_assistant_core import member
    api = online['api']
    catalog = {item['id']: item for item in call(api, 'GET', '/catalog')['operations']}
    for operation in ('admissions.reopen', 'admissions.contract.reopen', 'contracts.reopen',
                      'contracts.preparation.save', 'contracts.issue'):
        assert catalog[operation]['mode'] == 'write'
        assert catalog[operation]['approval'] == 'explicit'
    assert catalog['contracts.preview']['mode'] == 'read'
    assert catalog['contracts.preview']['approval'] == 'none'
    finance = API(api.client, member(api, 'finance'), api.school)
    finance_catalog = {item['id'] for item in call(finance, 'GET', '/catalog')['operations']}
    assert not {'admissions.reopen', 'admissions.contract.reopen', 'contracts.reopen'} & finance_catalog
    secretary = API(api.client, member(api, 'secretary'), api.school)
    secretary_catalog = {item['id'] for item in call(secretary, 'GET', '/catalog')['operations']}
    assert 'admissions.contract.reopen' not in secretary_catalog


def test_reopen_rejected_admission_only_after_approval_and_replay_is_read_only(online):
    o = online
    api = o['api']
    admission = submit(o, draft(o))
    rejected = api.post('/admissions/'+admission['id']+'/actions', {
        'version': admission['version'], 'action': 'reject', 'reason': 'Documentos incompletos.'}, 200)
    row = propose(api, 'admissions.reopen', {'id': rejected['id'], 'data': {
        'version': rejected['version'], 'reason': 'Reabrir para correção dos documentos.'}})
    assert api.get('/admissions/'+admission['id'])['status'] == 'rejected'
    approve_operation(api, row)
    reopened = finish(api, row)
    assert reopened['id'] == admission['id'] and reopened['status'] == 'changes_requested'
    assert pc(o, 'GET', '/admissions/'+admission['id'])['status'] == 'changes_requested'
    current = api.get('/admissions/'+admission['id'])
    assert call(api, 'GET', '/operations/'+row['id'])['result']['id'] == admission['id']
    assert api.get('/admissions/'+admission['id'])['version'] == current['version']
    assert api.get('/admissions')['total'] == 1


def test_admission_lookup_respects_unit_and_year_before_pagination(online):
    o = online
    api = o['api']
    own = submit(o, draft(o))
    unit = api.post('/units', {'name': 'Outra unidade para inscrições'})
    group = api.post('/class-groups', {'name': 'Outra turma', 'unit_id': unit['id'],
        'academic_year_id': o['cat']['year']['id'], 'grade_id': o['cat']['grade']['id'],
        'shift_id': o['cat']['shift']['id'], 'capacity': 3})
    from app import models as m
    from app.db import SessionLocal
    with SessionLocal.begin() as db:
        campaign = db.get(m.AdmissionCampaign, o['campaign']['id'])
        campaign.class_group_ids = [o['cat']['group']['id'], group['id']]
    other = pc(o, 'POST', '/admissions', {'campaign_id': o['campaign']['id'],
        'class_group_id': group['id'], 'client_key': uuid4().hex,
        'student': {'name': 'Aluno de outra unidade', 'birth_date': '2017-03-10'}, 'relationship': 'Mãe'}, 201)
    scoped_headers = {**headers(api), 'X-Assistant-Unit': o['cat']['unit']['id'],
                      'X-Assistant-Period': o['cat']['year']['id']}
    response = propose(api, 'admissions.list', {'page_size': 1}, scoped_headers)
    assert response.status_code == 200, response.text
    from app.main import app
    from app._assistant_vendor.argws_assistant.engine import Engine
    row = response.json()
    Engine.run_one(*app.state.assistant_operator.worker_state())
    response = api.client.get(api.base+'/assistant/v2/operations/'+row['id'], headers=scoped_headers)
    assert response.status_code == 200, response.text
    result = response.json()['result']
    assert result['total'] == 1 and [item['id'] for item in result['items']] == [own['id']]
    denied = propose(api, 'admissions.detail', {'id': other['id']}, scoped_headers)
    assert denied.status_code == 403, denied.text


def test_contract_reopening_preparation_preview_and_new_issue_use_native_services(online):
    o = online
    api = o['api']
    admission, template, document = issued_contract(o)
    original = pc(o, 'GET', f"/admissions/{admission['id']}/issued/{document['id']}").content
    templates = execute(api, 'contracts.templates.list', {'enrollment_id': admission['enrollment_id']}, confirm=False)
    assert template['id'] in [item['id'] for item in templates['items']]
    listed = execute(api, 'contracts.list', {'enrollment_id': admission['enrollment_id']}, confirm=False)
    assert any(item['id'] == document['id'] for item in listed['items'])
    row = propose(api, 'contracts.reopen', {'document_id': document['id'], 'data': {
        'version': document['version'], 'reason': 'Corrigir quantidade de parcelas.'}})
    assert api.get('/admissions/'+admission['id'])['contract']['issued_document_id'] == document['id']
    approve_operation(api, row)
    reopened = finish(api, row)
    assert reopened['issue_revision'] == 2
    preparation = execute(api, 'contracts.preparation.detail', {'template_id': template['id'],
        'enrollment_id': admission['enrollment_id'], 'template_version': template['version']}, confirm=False)
    saved = execute(api, 'contracts.preparation.save', {'template_id': template['id'], 'data': {
        'enrollment_id': admission['enrollment_id'], 'template_version': template['version'],
        'issue_revision': reopened['issue_revision'], 'version': preparation['version'],
        'values': {'financeiro.parcelas': '12'}}})
    payload = {'enrollment_id': admission['enrollment_id'], 'template_version': template['version'],
               'issue_revision': saved['issue_revision'], 'values': saved['values']}
    preview = execute(api, 'contracts.preview', {'template_id': template['id'], 'data': payload}, confirm=False)
    assert preview['variables']['financeiro.parcelas'] == '12' and not preview['missing_fields']
    emitted = execute(api, 'contracts.issue', {'template_id': template['id'], 'data': {**payload, 'confirm_without_values': True}})
    assert emitted['id'] != document['id'] and emitted['issue_revision'] == 2
    current = api.get('/admissions/'+admission['id'])
    assert current['enrollment_id'] == admission['enrollment_id']
    assert current['contract']['issued_document_id'] == emitted['id']
    assert api.get('/document-templates/'+template['id'])['version'] == template['version']
    from app import models as m
    from app.db import SessionLocal
    from app.storage import read_bytes
    with SessionLocal() as db:
        previous = db.get(m.IssuedDocument, document['id'])
        assert previous.superseded_at is not None
        assert read_bytes(db.get(m.FileRecord, previous.file_id)) == original


def test_online_contract_reopening_binding_preserves_admission_and_enrollment(online):
    o = online
    api = o['api']
    admission, _, document = issued_contract(o)
    current = execute(api, 'admissions.detail', {'id': admission['id']}, confirm=False)
    result = execute(api, 'admissions.contract.reopen', {'id': current['id'], 'data': {
        'version': current['version'], 'reason': 'Corrigir os campos da via do contrato.'}})
    assert result['id'] == admission['id'] and result['enrollment_id'] == admission['enrollment_id']
    assert result['contract']['issued_document_id'] is None
    from app import models as m
    from app.db import SessionLocal
    with SessionLocal() as db:
        assert db.get(m.IssuedDocument, document['id']).superseded_at is not None


@pytest.mark.parametrize('changed', ['admission', 'preparation', 'signature'])
def test_new_contract_dependencies_invalidate_assistant_approval(online, changed):
    o = online
    api = o['api']
    admission, template, document = issued_contract(o)
    row = propose(api, 'contracts.reopen', {'document_id': document['id'], 'data': {
        'version': document['version'], 'reason': 'Reabrir depois de conferir o histórico.'}})
    from app import models as m
    from app.contract_signatures import IssuedDocumentSignature
    from app.db import SessionLocal
    with SessionLocal.begin() as db:
        issued = db.get(m.IssuedDocument, document['id'])
        if changed == 'admission':
            record = db.get(m.Admission, admission['id'])
            record.notes = 'Informação atualizada depois da prévia'
            record.version += 1
        elif changed == 'preparation':
            record = m.ContractPreparationDraft(school_id=api.school['id'], enrollment_id=admission['enrollment_id'],
                template_id=template['id'], template_version=template['version'],
                values={'financeiro.parcelas': '11'}, updated_by=issued.created_by)
            db.add(record)
        else:
            db.add(IssuedDocumentSignature(school_id=api.school['id'], issued_document_id=issued.id,
                file_id=issued.file_id, previous_sha256='0'*64, sha256='1'*64, source='external_portal',
                signature_count=1, trust_status='pending_validation', signer='Assinatura fictícia',
                certificate_sha256='2'*64, idempotency_key=uuid4().hex, created_by=issued.created_by))
    denied = approve_operation(api, row, 409)
    assert denied['code'] == 'native_conflict'
    assert api.get('/admissions/'+admission['id'])['contract']['issued_document_id'] == document['id']


def test_global_template_cannot_bypass_selected_enrollment_scope(online):
    o = online
    api = o['api']
    admission, template, document = issued_contract(o)
    other_unit = api.post('/units', {'name': 'Unidade fora do contrato'})
    scoped_headers = {**headers(api), 'X-Assistant-Unit': other_unit['id'],
                      'X-Assistant-Period': o['cat']['year']['id']}
    attempts = [
        ('contracts.reopen', {'document_id': document['id'], 'data': {
            'version': document['version'], 'reason': 'Tentativa fora do contexto selecionado.'}}),
        ('contracts.preview', {'template_id': template['id'], 'data': {'enrollment_id': admission['enrollment_id']}}),
        ('contracts.preparation.detail', {'template_id': template['id'], 'enrollment_id': admission['enrollment_id']}),
        ('contracts.templates.list', {'enrollment_id': admission['enrollment_id']}),
    ]
    for operation, arguments in attempts:
        denied = propose(api, operation, arguments, scoped_headers)
        assert denied.status_code == 403, (operation, denied.text)
