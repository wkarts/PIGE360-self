"""A orientação da Secretaria deve acompanhar as regras reais de efetivação."""
import pytest
from sqlalchemy import select

from app import models as m
from app.db import SessionLocal
from conftest import API
from test_contract_reopening import prepared_contract
from test_online import approve, draft, online, submit
from test_user_access_profiles import create, login


def check(api, path, code):
    result = api.get(path + '/readiness')
    assert not result['ready']
    item = next(row for row in result['checks'] if row['code'] == code)
    assert not item['ready']
    return item


def conclude(admission):
    return {'version': admission['version'], 'reason': 'Conferência da Secretaria.'}


def test_pending_step_follows_the_person_who_can_act(online):
    api = online['api']
    admission = draft(online)
    path = '/admissions/' + admission['id']
    item = check(api, path, 'approval')
    assert item['owner'] == 'Responsável' and 'rascunho' in item['message']
    admission = submit(online, admission)
    assert check(api, path, 'approval')['owner'] == 'Secretaria'
    returned = api.post(path + '/actions', {**conclude(admission), 'action': 'request_changes'}, 200)
    item = check(api, path, 'approval')
    assert item['owner'] == 'Responsável' and 'reenvio' in item['message']
    api.post(path + '/actions', {**conclude(returned), 'action': 'reject'}, 200)
    assert 'reabrir' in check(api, path, 'approval')['message']


@pytest.mark.parametrize('change,code,expected_status', [
    ('year', 'structure', 409), ('unit', 'structure', 409),
    ('guardian', 'student', 422), ('birth', 'student', 422),
])
def test_readiness_rechecks_academic_requirements_and_recovers(online, change, code, expected_status):
    api = online['api']
    admission = approve(online, submit(online, draft(online)))
    path = '/admissions/' + admission['id']
    assert api.get(path + '/readiness')['ready']
    with SessionLocal.begin() as db:
        if change == 'year':
            row, field, value = db.get(m.AcademicYear, online['cat']['year']['id']), 'status', 'closed'
        elif change == 'unit':
            row, field, value = db.get(m.Unit, online['cat']['unit']['id']), 'active', False
        elif change == 'guardian':
            row = db.scalar(select(m.GuardianLink).where(m.GuardianLink.student_id == admission['student_id']))
            field, value = 'legal', False
        else:
            student = db.get(m.Student, admission['student_id'])
            row, field, value = db.get(m.Person, student.person_id), 'birth_date', None
        original = getattr(row, field)
        setattr(row, field, value)
    item = check(api, path, code)
    if change == 'unit':
        assert 'unidade' in item['message']
    failure = api.post(path + '/finalize', conclude(admission), expected_status)
    assert item['message'] == failure['detail']
    assert api.get(path)['enrollment']['status'] == 'draft'
    with SessionLocal.begin() as db:
        setattr(db.get(type(row), row.id), field, original)
    assert api.get(path + '/readiness')['ready']
    assert api.post(path + '/finalize', conclude(admission), 200)['status'] == 'enrolled'


def test_duplicate_after_cancellation_identifies_the_existing_record(online):
    api = online['api']
    admission = approve(online, submit(online, draft(online)))
    path = '/admissions/' + admission['id']
    api.move(api.get('/enrollments/' + admission['enrollment_id']), 'cancel')
    assert api.get(path + '/readiness')['ready']
    replacement = api.enroll({'id': admission['student_id']}, online['cat']['group'])
    item = check(api, path, 'enrollment')
    assert replacement['number'] in item['message']
    assert api.post(path + '/finalize', conclude(admission), 409)['detail'] == item['message']
    duplicate = api.post('/enrollments', {'student_id': admission['student_id'],
        'class_group_id': replacement['class_group_id'], 'enrolled_on': replacement['enrolled_on']}, 409)
    assert duplicate['detail'] == item['message']
    profile = api.post('/access-profiles', {'name': 'Somente inscrições', 'base_role': 'secretary',
        'permissions': ['read', 'admissions.read']})
    limited = API(api.client, login(api, create(api, access_profile_id=profile['id'])), api.school)
    assert replacement['number'] not in check(limited, path, 'enrollment')['message']
    api.move(replacement, 'cancel')
    assert api.get(path + '/readiness')['ready']
    assert api.post(path + '/finalize', conclude(admission), 200)['enrollment_id'] == admission['enrollment_id']


def test_readiness_checks_receipt_permission_only_when_a_receipt_will_be_issued(online):
    api = online['api']
    admission = approve(online, submit(online, draft(online)))
    path = '/admissions/' + admission['id']
    profile = api.post('/access-profiles', {'name': 'Direção sem comprovante', 'base_role': 'direction',
        'permissions': ['read', 'admissions.read', 'admissions.write', 'enrollments.write']})
    restricted = API(api.client, login(api, create(api, 'direction', access_profile_id=profile['id'])), api.school)
    assert 'comprovante' in check(restricted, path, 'authority')['message']
    restricted.post(path + '/finalize', conclude(admission), 403)
    assert api.get(path)['enrollment']['status'] == 'draft'
    finished = api.post(path + '/finalize', conclude(admission), 200)
    reopened = api.post(path + '/reopen', conclude(finished), 200)
    assert restricted.get(path + '/readiness')['ready']
    assert restricted.post(path + '/finalize', conclude(reopened), 200)['status'] == 'enrolled'


def test_unsigned_contract_indicates_the_actual_next_signer(online):
    api = online['api']
    _, admission, _, _ = prepared_contract(online)
    path = '/admissions/' + admission['id']
    item = check(api, path, 'contract')
    assert item['stage'] == 'contract' and 'responsável' in item['message']
    assert 'escola' not in item['message']
    secretary = API(api.client, login(api, create(api)), api.school)
    assert 'A1' in check(secretary, path, 'authority')['message']
    secretary.post(path + '/finalize', conclude(admission), 403)


def test_active_enrollment_already_occupies_its_seat(online):
    api = online['api']
    admission = approve(online, submit(online, draft(online)))
    path = '/admissions/' + admission['id']
    # Uma matrícula legada já ativa ainda pode aguardar a emissão do comprovante.
    with SessionLocal.begin() as db:
        db.get(m.ClassGroup, admission['class_group_id']).capacity = 1
        db.get(m.Enrollment, admission['enrollment_id']).status = 'active'
    assert api.get('/class-groups')[0]['available'] == 0
    assert api.get(path + '/readiness')['ready']
    assert api.post(path + '/finalize', conclude(admission), 200)['status'] == 'enrolled'
    assert api.get('/class-groups')[0]['occupied'] == 1
