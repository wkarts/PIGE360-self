"""Correção auditada de erros humanos sem duplicar vínculos acadêmicos."""
from datetime import timedelta
from uuid import uuid4

import pytest
from sqlalchemy import func, select

from app import models as m
from app.db import SessionLocal
from app.portal_access import today
from conftest import PASSWORD
from test_online import CSRF, approve, charge, draft, online, pc, submit


@pytest.mark.parametrize('action,status', [('reject', 'rejected'), ('withdraw', 'withdrawn')])
def test_reopen_closed_admission_allows_portal_resubmission_after_deadline(online, action, status):
    o = online
    a = submit(o, draft(o))
    path = '/admissions/' + a['id']
    closed = o['api'].post(path + '/actions', {'version': a['version'], 'action': action,
        'reason': 'Encerramento acidental durante a conferência.'}, 200)
    assert closed['status'] == status
    with SessionLocal.begin() as db:
        db.get(m.AdmissionCampaign, o['campaign']['id']).closes_on = today() - timedelta(days=1)
    payload = {'version': closed['version'], 'reason': 'Reabertura para corrigir o encerramento acidental.'}
    opened = o['api'].post(path + '/reopen', payload, 200)
    assert opened['status'] == 'changes_requested'
    assert opened['id'] == closed['id'] and opened['number'] == closed['number']
    assert opened['student_data'] == closed['student_data']
    assert opened['guardian_snapshot'] == closed['guardian_snapshot']
    assert opened['attachments'] == closed['attachments']
    assert opened['messages'][:-1] == closed['messages']
    assert opened['enrollment_id'] is None and not opened['contract_correction_open']
    o['api'].post(path + '/reopen', payload, 409)
    corrected = pc(o, 'PATCH', path, {'version': opened['version'], 'class_group_id': opened['class_group_id'],
        'student': {'name': 'Aluno com nome corrigido', 'birth_date': '2017-03-10'}})
    resent = submit(o, corrected)
    assert resent['status'] == 'submitted' and resent['id'] == a['id']
    assert resent['student_data']['name'] == 'Aluno com nome corrigido'
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(m.AuditEvent).where(
            m.AuditEvent.school_id == o['api'].school['id'], m.AuditEvent.action == 'admission.reopened')) == 1
        assert db.scalar(select(func.count()).select_from(m.Enrollment).where(
            m.Enrollment.school_id == o['api'].school['id'])) == 0


@pytest.mark.parametrize('academic_status', ['active', 'suspended', 'completed'])
def test_reopen_completed_admission_preserves_enrollment_charge_and_receipt(online, academic_status):
    o = online
    api = o['api']
    a = approve(o, submit(o, draft(o)))
    path = '/admissions/' + a['id']
    a = api.post(path + '/finalize', {'version': a['version'], 'reason': 'Conferência inicial concluída.'}, 200)
    receipt = next(row for row in a['issued_documents'] if row['kind'] == 'enrollment_receipt')
    original_pdf = pc(o, 'GET', path + '/issued/' + receipt['id']).content
    # Uma obrigação posterior não deve bloquear a correção de um processo já efetivado.
    fee = charge(o, a, collection_mode='manual', required_for_enrollment=True)
    with SessionLocal.begin() as db:
        db.get(m.Enrollment, a['enrollment_id']).status = academic_status
    before_enrollment = api.get('/enrollments/' + a['enrollment_id'])
    before_charge = api.get('/bank-charges/' + fee['id'])
    opened = api.post(path + '/reopen', {'version': a['version'], 'reason': 'Correção solicitada após efetivação.'}, 200)
    assert opened['status'] == 'approved' and opened['contract_correction_open'] is True
    assert opened['student_id'] == a['student_id'] and opened['enrollment_id'] == a['enrollment_id']
    readiness = api.get(path + '/readiness')
    assert readiness['ready'] is True and readiness['correction_pending'] is True
    assert readiness['enrollment_status'] == academic_status
    completed = api.post(path + '/finalize', {'version': opened['version'], 'reason': 'Correção conferida e concluída.'}, 200)
    assert completed['status'] == 'enrolled' and completed['contract_correction_open'] is False
    assert api.get('/enrollments/' + a['enrollment_id']) == before_enrollment
    assert api.get('/bank-charges/' + fee['id']) == before_charge
    assert [row['id'] for row in completed['issued_documents'] if row['kind'] == 'enrollment_receipt'] == [receipt['id']]
    assert pc(o, 'GET', path + '/issued/' + receipt['id']).content == original_pdf
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(m.Enrollment).where(
            m.Enrollment.school_id == api.school['id'])) == 1
        assert db.scalar(select(func.count()).select_from(m.AuditEvent).where(
            m.AuditEvent.school_id == api.school['id'], m.AuditEvent.action == 'admission.correction_completed')) == 1


def test_reopening_requires_reason_scope_authority_and_closed_state(online):
    o = online
    api = o['api']
    a = approve(o, submit(o, draft(o)))
    path = '/admissions/' + a['id']
    api.post(path + '/reopen', {'version': a['version'], 'reason': 'A inscrição ainda está aberta.'}, 409)
    a = api.post(path + '/finalize', {'version': a['version'], 'reason': 'Conferência inicial concluída.'}, 200)
    payload = {'version': a['version'], 'reason': 'Reabertura para corrigir erro humano.'}
    api.post(path + '/reopen', {**payload, 'reason': '   '}, 422)
    email = uuid4().hex + '@example.com'
    api.post('/users', {'name': 'Secretaria de teste', 'email': email, 'password': PASSWORD,
        'role': 'secretary', 'school_ids': [api.school['id']]})
    token = api.client.post('/api/v1/auth/login', json={'email': email, 'password': PASSWORD}).json()['access_token']
    response = api.client.post(api.base + path + '/reopen', headers={'Authorization': 'Bearer ' + token}, json=payload)
    assert response.status_code == 403, response.text
    another = api.client.post('/api/v1/schools', headers=api.headers,
        json={'company_id': api.school['company_id'], 'name': 'Escola isolada para reabertura'})
    assert another.status_code == 201, another.text
    response = api.client.post('/api/v1/schools/' + another.json()['id'] + path + '/reopen', headers=api.headers, json=payload)
    assert response.status_code == 404, response.text
    response = o['parent'].post(api.base + path + '/reopen', headers=CSRF, json=payload)
    assert response.status_code == 401, response.text
    assert api.get(path)['version'] == a['version']


def test_admission_scope_filters_apply_before_count_and_pagination(online):
    o = online
    api = o['api']
    first = draft(o)
    unit = api.post('/units', {'name': 'Unidade segunda'})
    year = api.post('/academic-years', {'name': '2028', 'starts_on': '2028-01-01', 'ends_on': '2028-12-31'})
    group = api.post('/class-groups', {'name': 'Turma de outro escopo', 'unit_id': unit['id'],
        'academic_year_id': year['id'], 'grade_id': o['cat']['grade']['id'], 'shift_id': o['cat']['shift']['id'], 'capacity': 3})
    campaign = api.post('/admission-campaigns', {'slug': 'scope-' + uuid4().hex[:10], 'title': 'Outro processo',
        'class_group_ids': [group['id']], 'opens_on': str(today() - timedelta(days=1)), 'closes_on': str(today() + timedelta(days=30)),
        'active': True, 'require_verified_contact': False})
    second = pc(o, 'POST', '/admissions', {'campaign_id': campaign['id'], 'class_group_id': group['id'],
        'client_key': str(uuid4()), 'student': {'name': 'Outro aluno', 'birth_date': '2017-03-10'}}, 201)
    selected = api.get('/admissions?academic_year_id=' + year['id'] + '&unit_id=' + unit['id'] + '&page_size=1')
    assert selected['total'] == 1 and [row['id'] for row in selected['items']] == [second['id']]
    original = api.get('/admissions?unit_id=' + o['cat']['unit']['id'] + '&page_size=1')
    assert original['total'] == 1 and [row['id'] for row in original['items']] == [first['id']]
    mismatch = api.get('/admissions?academic_year_id=' + year['id'] + '&unit_id=' + o['cat']['unit']['id'])
    assert mismatch['total'] == 0 and mismatch['items'] == []


def test_online_contract_reopening_selects_new_issue_and_rejects_old_signature_gate(online):
    o = online
    api = o['api']
    template = api.post('/document-templates', {'name': 'Contrato a corrigir', 'kind': 'educational_contract',
        'body': 'Contrato escolar de {{aluno.nome}}.', 'require_signature': True})
    campaign = o['campaign']
    keys = ('slug', 'title', 'instructions', 'privacy_notice', 'terms_version', 'class_group_ids',
        'opens_on', 'closes_on', 'active', 'require_verified_contact', 'require_documents', 'require_payment_before_enrollment')
    api.patch('/admission-campaigns/' + campaign['id'], {**{key: campaign[key] for key in keys},
        'version': campaign['version'], 'contract_template_id': template['id']})
    a = approve(o, submit(o, draft(o)))
    issue_path = '/document-templates/' + template['id'] + '/issue'
    body = {'enrollment_id': a['enrollment_id'], 'template_version': a['contract_template_version'], 'confirm_without_values': True}
    original = api.post(issue_path, body)
    path = '/admissions/' + a['id']
    opened = api.post(path + '/contract-reopen', {'version': a['version'], 'reason': 'Correção de dados preenchidos equivocadamente.'}, 200)
    assert opened['contract']['issued_document_id'] is None
    assert opened['contract']['issue_revision'] == 2 and opened['contract']['correction_pending'] is True
    assert opened['version'] > a['version']
    with SessionLocal() as db:
        old = db.get(m.IssuedDocument, original['id'])
        assert old.superseded_at is not None and old.issue_revision == 1
    api.post(path + '/finalize', {'version': opened['version'], 'reason': 'Via substituída não pode autorizar a conclusão.'}, 409)
    issued = api.post(issue_path, {**body, 'issue_revision': 2})
    assert issued['id'] != original['id'] and issued['issue_revision'] == 2
    current = api.get(path)
    assert current['contract']['issued_document_id'] == issued['id']
    assert current['contract']['issued_document_version'] == issued['version']
    assert current['contract']['issue_revision'] == 2
    api.post(path + '/finalize', {'version': current['version'], 'reason': 'A nova via ainda precisa de assinatura.'}, 409)
