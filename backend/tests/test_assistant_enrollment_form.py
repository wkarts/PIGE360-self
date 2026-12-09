"""Ficha completa pela IA integrada, com cadastros e arquivos fictícios."""
from datetime import date, datetime, timezone
from hashlib import sha256
from io import BytesIO
from uuid import uuid4

import pytest
from pypdf import PdfReader
from sqlalchemy import select

from app import models as m
from app.db import SessionLocal
from test_assistant_operator import call, execute, headers
from test_assistant_reopening import propose, approve_operation, finish


OPERATION = 'reports.enrollment-form.issue'
DETAILS = {
    'religion': 'Religião fictícia informada', 'resides_with': 'other',
    'resides_with_other': 'Avó de ensaio', 'has_health_plan': True,
    'preferred_hospital': 'Hospital Fictício do Assistente', 'continuous_medication': False,
    'has_allergies': True, 'has_disability': True, 'disabilities': ['low_vision'],
    'has_learning_disorder': True, 'learning_disorders': ['dyslexia'], 'image_authorization': False,
}


def fixture_form(api):
    catalogs = api.catalogs(capacity=3)
    student = api.post('/students', {'person': {
        'name': 'Aluno Fictício da Ficha Assistente', 'birth_date': '2018-05-15'},
        'enrollment_details': DETAILS})
    guardian = api.guardian(student, 'Responsável Fictício da Ficha Assistente')
    enrollment = api.enroll(student, catalogs['group'])
    args = {'student_id': student['id'], 'data': {'enrollment_id': enrollment['id'], 'orientation': 'landscape'}}
    return student, enrollment, guardian, catalogs, args


def issued_forms(api):
    with SessionLocal() as db:
        return db.scalars(select(m.IssuedDocument.id).where(m.IssuedDocument.school_id == api.school['id'],
            m.IssuedDocument.kind == 'enrollment_form')).all()


def test_typed_catalog_create_correct_and_read_preserve_nested_form_answers(api):
    catalog = {op['id']: op for op in call(api, 'GET', '/catalog')['operations']}
    for action in ('students.create', 'students.correct'):
        model = catalog[action]['input_schema']['$defs']['EnrollmentDetails']['properties']
        assert model['resides_with']['enum'] == ['', 'parents', 'mother', 'father', 'other']
        assert 'low_vision' in model['disabilities']['items']['enum']
        assert 'dyslexia' in model['learning_disorders']['items']['enum']
    operation = catalog[OPERATION]
    assert operation['mode'] == 'write' and operation['approval'] == 'explicit'
    assert set(operation['permissions']) == {'students.read', 'documents.write', 'documents.read'}
    form = operation['input_schema']['properties']['data']
    assert form['properties']['kind']['const'] == 'enrollment_form'
    assert 'enrollment_id' in form['required']
    student = execute(api, 'students.create', {'data': {
        'person': {'name': 'Aluno Fictício com Complementos', 'birth_date': '2018-05-15'},
        'enrollment_details': DETAILS}})
    assert student['enrollment_details'] == DETAILS
    # A correção de um campo preserva as respostas internas não mencionadas.
    args = {'student_id': student['id'], 'data': {'version': student['version'],
        'data': {'enrollment_details': {'image_authorization': True}}}}
    row = propose(api, 'students.correct', args)
    expected = {**DETAILS, 'image_authorization': True}
    assert row['preview']['summary']['after']['data']['enrollment_details'] == expected
    approve_operation(api, row)
    changed = finish(api, row)
    assert changed['enrollment_details'] == expected
    unrelated = propose(api, 'students.correct', {'student_id': student['id'], 'data': {
        'version': changed['version'], 'data': {'previous_school': 'Escola anterior fictícia'}}})
    assert unrelated['preview']['summary']['after']['data']['enrollment_details'] == expected
    approve_operation(api, unrelated)
    assert finish(api, unrelated)['enrollment_details'] == expected
    detail = execute(api, 'students.detail', {'student_id': student['id']}, confirm=False)
    assert detail['enrollment_details'] == api.get('/students/'+student['id'])['enrollment_details'] == expected


@pytest.mark.parametrize('details', [
    {'disabilities': ['invalid_option']},
    {'has_disability': False, 'disabilities': ['low_vision']},
    {'has_learning_disorder': True, 'learning_disorders': ['dyslexia', 'dyslexia']},
])
def test_invalid_form_answers_are_rejected_before_preview_or_write(api, details):
    call(api, 'POST', '/operations', {'operation': 'students.create', 'client_key': uuid4().hex,
        'arguments': {'data': {'person': {'name': 'Aluno Inválido de Ensaio', 'birth_date': '2018-05-15'},
                              'enrollment_details': details}}}, expected=422)
    assert api.get('/students')['total'] == 0


def test_assistant_creates_shift_hours_and_preserves_them_during_partial_correction(api):
    shift = execute(api, 'shifts.create', {'data': {
        'name': 'Turno Fictício Integral', 'entry_time': '08:15', 'exit_time': '16:35'}})
    assert shift['entry_time'] == '08:15' and shift['exit_time'] == '16:35'
    row = propose(api, 'shifts.correct', {'record_id': shift['id'], 'data': {
        'version': shift['version'], 'data': {'name': 'Turno Integral de Ensaio'}}})
    assert row['preview']['summary']['after']['data']['entry_time'] == '08:15'
    assert row['preview']['summary']['after']['data']['exit_time'] == '16:35'
    approve_operation(api, row)
    corrected = finish(api, row)
    assert corrected['entry_time'] == '08:15' and corrected['exit_time'] == '16:35'


def test_form_is_issued_once_after_approval_and_download_matches_native_pdf(api):
    student, enrollment, _, _, args = fixture_form(api)
    key = uuid4().hex
    payload = {'operation': OPERATION, 'arguments': args, 'client_key': key}
    row = call(api, 'POST', '/operations', payload)
    assert row['status'] == 'pending' and issued_forms(api) == []
    assert row['preview']['summary']['before']['enrollment_details'] == DETAILS
    report = row['preview']['summary']['report']
    assert report['person']['name'] == student['person']['name']
    assert report['enrollment_details'] == DETAILS and report['orientation'] == 'landscape'
    assert report['guardians'] and report['report_sections']
    approve_operation(api, row)
    result = finish(api, row)
    artifact = result['artifact']
    assert artifact['status'] == 'ready' and artifact['name'] == 'ficha-de-matricula.pdf'
    assert result['document']['student_id'] == student['id']
    assert result['document']['enrollment_id'] == enrollment['id']
    assert result['document']['kind'] == 'enrollment_form'
    response = api.client.get(result['download'], headers=headers(api))
    assert response.status_code == 200 and response.content.startswith(b'%PDF-')
    assert response.headers['cache-control'] == 'no-store'
    assert 'ficha-de-matricula.pdf' in response.headers['content-disposition']
    native = api.get('/files/'+result['document']['file_id']+'/download')
    assert response.content == native.content
    pages = PdfReader(BytesIO(response.content)).pages
    assert all(page.mediabox.width > page.mediabox.height for page in pages)
    text = ' '.join(' '.join(page.extract_text().split()) for page in pages)
    for expected in ('Aluno Fictício da Ficha Assistente', 'Responsável Fictício da Ficha Assistente',
                     DETAILS['religion'], DETAILS['preferred_hospital'], 'Baixa visão', 'Dislexia',
                     'Autoriza o uso da imagem do aluno? Não'):
        assert expected in text
    with SessionLocal() as db:
        document = db.get(m.IssuedDocument, result['document']['id'])
        assert document.snapshot['enrollment_details'] == DETAILS
        stored = db.get(m.FileRecord, document.file_id)
        assert sha256(response.content).hexdigest() == stored.sha256
    # Reenvio da mesma solicitação e leitura do resultado usam o recibo existente.
    replay = call(api, 'POST', '/operations', payload)
    assert replay['id'] == row['id'] and replay['result'] == result
    assert call(api, 'GET', '/operations/'+row['id'])['result'] == result
    assert issued_forms(api) == [result['document']['id']]


def test_form_rejects_wrong_enrollment_scope_permissions_and_private_download(api, monkeypatch):
    from conftest import API
    from test_assistant_core import member
    from app import assistant_operator
    from fastapi import HTTPException

    student, enrollment, _, catalogs, args = fixture_form(api)
    other = api.student('Outro Aluno Fictício')
    denied = propose(api, OPERATION, {**args, 'student_id': other['id']}, headers(api))
    assert denied.status_code == 422
    other_unit = api.post('/units', {'name': 'Unidade fora da ficha'})
    scoped_headers = headers(api) | {'X-Assistant-Unit': other_unit['id'],
                                     'X-Assistant-Period': catalogs['year']['id']}
    assert propose(api, OPERATION, args, scoped_headers).status_code == 403
    other_year = api.post('/academic-years', {'name': '2027', 'starts_on': '2027-01-01', 'ends_on': '2027-12-31'})
    other_group = api.post('/class-groups', {'name': 'Turma da outra ficha', 'unit_id': other_unit['id'],
        'academic_year_id': other_year['id'], 'grade_id': catalogs['grade']['id'],
        'shift_id': catalogs['shift']['id'], 'capacity': 3})
    other_enrollment = api.post('/enrollments', {'student_id': student['id'],
        'class_group_id': other_group['id'], 'enrolled_on': '2027-02-01'})
    selected_headers = headers(api) | {'X-Assistant-Unit': catalogs['unit']['id'],
                                       'X-Assistant-Period': catalogs['year']['id']}
    # Ter o mesmo aluno no recorte não permite emitir sua matrícula de outro ano/unidade.
    wrong_enrollment = {**args, 'data': {**args['data'], 'enrollment_id': other_enrollment['id']}}
    assert propose(api, OPERATION, wrong_enrollment, selected_headers).status_code == 403
    # O destino explícito pode usar a matrícula selecionada sem mudar o dono do arquivo.
    result = execute(api, OPERATION, {**args, 'scope': {
        'unit': catalogs['unit']['id'], 'period': catalogs['year']['id']}})
    peer = API(api.client, member(api, 'secretary'), api.school)
    assert api.client.get(result['download'], headers=headers(peer)).status_code == 404
    assert api.client.get(result['download'], headers=scoped_headers).status_code == 404
    original = assistant_operator.require
    def revoked(user, permission):
        if permission == 'documents.write':
            raise HTTPException(status_code=403, detail='Emissão revogada no teste')
        return original(user, permission)
    monkeypatch.setattr(assistant_operator, 'require', revoked)
    assert propose(api, OPERATION, args, headers(api)).status_code == 403
    assert api.client.get(result['download'], headers=headers(api)).status_code in {403, 404}
    assert len(issued_forms(api)) == 1


@pytest.mark.parametrize('changed', ['details', 'person', 'guardian', 'shift', 'enrollment', 'preferences'])
def test_changed_form_content_requires_new_assistant_approval(api, changed):
    student, enrollment, guardian, catalogs, args = fixture_form(api)
    row = propose(api, OPERATION, args)
    with SessionLocal.begin() as db:
        if changed == 'details':
            record = db.get(m.Student, student['id'])
            record.enrollment_details = {**DETAILS, 'image_authorization': True}
        elif changed == 'person':
            record = db.get(m.Person, student['person']['id'])
            record.name = 'Nome fictício corrigido após a prévia'
        elif changed == 'guardian':
            record = db.scalar(select(m.GuardianLink).where(m.GuardianLink.student_id == student['id'],
                m.GuardianLink.person_id == guardian['id']))
            record.pickup = not record.pickup
        elif changed == 'shift':
            record = db.get(m.Shift, catalogs['shift']['id'])
            record.entry_time = '08:20'
        elif changed == 'enrollment':
            record = db.get(m.Enrollment, enrollment['id'])
            record.notes = 'Observação de matrícula alterada'
        else:
            record = db.get(m.School, api.school['id'])
            record.report_preferences = {'enrollment_declarations': 'Nova declaração fictícia'}
        record.version += 1
    denied = approve_operation(api, row, expected=409)
    assert denied['code'] == 'native_conflict' and issued_forms(api) == []


def test_bahia_midnight_refreshes_form_snapshot_age_and_approval(api, monkeypatch):
    from app import portal_access

    clock = [datetime(2026, 12, 9, 2, 59, tzinfo=timezone.utc)]
    class Clock:
        @classmethod
        def now(cls, tz):
            return clock[0].astimezone(tz)
    monkeypatch.setattr(portal_access, 'datetime', Clock)
    student, *_, args = fixture_form(api)
    with SessionLocal.begin() as db:
        db.get(m.Person, student['person']['id']).birth_date = date(2018, 12, 9)
    previous = propose(api, OPERATION, args)
    clock[0] = datetime(2026, 12, 9, 3, 0, tzinfo=timezone.utc)
    current = propose(api, OPERATION, args)
    assert previous['preview']['state'] != current['preview']['state']
    for row, day, age in ((previous, '2026-12-08', '7 anos'), (current, '2026-12-09', '8 anos')):
        report = row['preview']['summary']['report']
        assert report['issued_on'] == day
        identification = next(section for section in report['report_sections']
            if section['title'] == 'Identificação do aluno')
        assert dict(identification['fields'])['Idade na emissão'] == age
    assert approve_operation(api, previous, expected=409)['code'] == 'native_conflict'
    assert issued_forms(api) == []
    approve_operation(api, current)
    result = finish(api, current)
    with SessionLocal() as db:
        assert db.get(m.IssuedDocument, result['document']['id']).snapshot['issued_on'] == '2026-12-09'


def test_corrupt_native_file_never_becomes_downloadable_assistant_result(api, monkeypatch):
    from app.main import app
    from app._assistant_vendor.argws_assistant.engine import Engine

    *_, args = fixture_form(api)
    row = propose(api, OPERATION, args)
    approve_operation(api, row)
    monkeypatch.setattr('app.documents.read_bytes', lambda file: b'conteudo-corrompido-no-teste')
    for _ in range(20):
        Engine.run_one(*app.state.assistant_operator.worker_state())
        finished = call(api, 'GET', '/operations/'+row['id'])
        if finished['status'] not in {'queued', 'executing'}:
            break
    assert finished['status'] == 'blocked' and finished['result'] is None
    assert finished['error']['code'] == 'native_validation'
    assert issued_forms(api) == []
