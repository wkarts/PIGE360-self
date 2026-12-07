"""Native embedded acceptance using a synthetic document and the real OCR worker."""
from io import BytesIO
from uuid import uuid4
import time

from reportlab.pdfgen import canvas


def headers(api):
    return {**api.headers, 'X-School-Id': api.school['id'], 'X-Assistant-Period': 'all',
            'X-Assistant-Unit': 'all', 'X-CSRF-Protection': '1'}


def call(api, method, path, payload=None, expected=200, **options):
    response = api.client.request(method, api.base+'/assistant/v2'+path, headers=headers(api), json=payload, **options)
    assert response.status_code == expected, response.text
    return response.json()


def execute(api, operation, arguments, confirm=True):
    row = call(api, 'POST', '/operations', {'operation': operation, 'arguments': arguments, 'client_key': uuid4().hex})
    if confirm:
        row = call(api, 'POST', '/operations/'+row['id']+'/approve', {'revision': row['revision'], 'preview_hash': row['preview_hash'],
            'confirmed': True, 'reason': 'Conferência de dados fictícios em homologação'})
    from app.main import app
    from app._assistant_vendor.argws_assistant.engine import Engine
    # Explicitly drive the same durable queue; the installed runtime also consumes it.
    for _ in range(20):
        Engine.run_one(*app.state.assistant_operator.worker_state())
        finished = call(api, 'GET', '/operations/'+row['id'])
        if finished['status'] not in {'queued', 'executing'}: break
        time.sleep(.05)
    assert finished['status'] == 'completed', finished
    return finished['result']


def test_chat_document_review_create_correct_and_native_manager(api):
    catalog = call(api, 'GET', '/catalog')
    from app._assistant_vendor.argws_assistant import __version__
    assert catalog['core_version'] == __version__
    assert catalog['remote_provider_enabled'] is False
    target = BytesIO()
    pdf = canvas.Canvas(target)
    for i, text in enumerate(('DOCUMENTO FICTICIO PARA HOMOLOGACAO', 'Nome: Aluno Ficticio Assistente',
                              'Data de nascimento: 15/05/2018', 'Este documento nao representa pessoa real.')):
        pdf.drawString(50, 780-i*28, text)
    pdf.save()
    uploaded = call(api, 'POST', '/attachments', files=[('files', ('aluno-ficticio.pdf', target.getvalue(), 'application/pdf'))])
    ident = uploaded['items'][0]['id']
    first = call(api, 'POST', '/attachments/analyze', {'ids': [ident]})
    assert first['items'][0]['ocr']['status'] == 'queued'
    from app.ocr_worker import process_one
    assert process_one()
    analysis = call(api, 'POST', '/attachments/analyze', {'ids': [ident]})
    ocr = analysis['items'][0]['ocr']
    assert ocr['status'] == 'succeeded', ocr
    suggestions = {row['field']: row['value'] for row in ocr['result']['suggestions']}
    assert suggestions['name'] == 'Aluno Ficticio Assistente'
    assert suggestions['birth_date'] == '2018-05-15'
    assert api.get('/students')['total'] == 0
    student = execute(api, 'students.create', {'source_attachment': ident, 'data': {'person': {
        'name': suggestions['name'], 'birth_date': suggestions['birth_date']}}})
    native = api.get('/students/'+student['id'])
    assert native['person']['name'] == 'Aluno Ficticio Assistente'
    corrected = execute(api, 'students.correct', {'student_id': student['id'],
        'data': {'version': student['version'], 'data': {'previous_school': 'Escola anterior fictícia'}}})
    assert corrected['previous_school'] == 'Escola anterior fictícia'
    assert api.get('/students/'+student['id'])['previous_school'] == corrected['previous_school']
    # A new command from the same reviewed source returns the native receipt.
    repeated = execute(api, 'students.create', {'source_attachment': ident, 'data': {'person': {
        'name': suggestions['name'], 'birth_date': suggestions['birth_date']}}})
    assert repeated['id'] == student['id']
    assert api.get('/students')['total'] == 1
    # The created native record is visible through its explicit guardian link,
    # while the originating private conversation remains with the operator.
    from test_family_access_profiles import PASSWORD
    from conftest import API
    guardian = api.guardian(student, 'Responsavel Ficticio Assistente')
    email = uuid4().hex+'@example.com'
    api.post('/users', {'name': 'Responsavel Ficticio', 'email': email, 'password': PASSWORD,
        'role': 'guardian', 'school_ids': [api.school['id']], 'person_id': guardian['id']})
    login = api.client.post('/api/v1/auth/login', json={'email': email, 'password': PASSWORD}).json()
    family = API(api.client, {'Authorization': 'Bearer '+login['access_token']}, api.school)
    portal = execute(family, 'family.context', {}, confirm=False)
    assert [item['id'] for item in portal['students']] == [student['id']]
    assert call(family, 'GET', '/conversation')['messages'] == []
    # Native operations remain usable with the embedded engine disabled/unavailable.
    direct = api.student('Aluno manual independente')
    assert api.get('/students/'+direct['id'])['id'] == direct['id']


def test_people_and_draft_enrollment_use_native_services(api):
    for resource, field, change in [('persons', 'person_id', {'name': 'Pessoa corrigida ficticia'}),
                                    ('teachers', 'teacher_id', {'specialization': 'Ciencias ficticias'}),
                                    ('employees', 'employee_id', {'department': 'Secretaria ficticia'})]:
        data = {'name': 'Pessoa ficticia'} if resource == 'persons' else {'person': {'name': 'Profissional ficticio'}}
        original = execute(api, resource+'.create', {'data': data})
        changed = execute(api, resource+'.correct', {field: original['id'], 'data': {'version': original['version'], 'data': change}})
        assert all(changed[key] == value for key, value in change.items())
    catalog = api.catalogs(capacity=3)
    student = execute(api, 'students.create', {'data': {'person': {'name': 'Aluno para rascunho', 'birth_date': '2018-01-01'}}})
    assert execute(api, 'students.detail', {'student_id': student['id']}, confirm=False)['id'] == student['id']
    enrollment = execute(api, 'enrollments.draft', {'data': {'student_id': student['id'],
        'class_group_id': catalog['group']['id'], 'enrolled_on': '2026-09-21'}})
    assert enrollment['status'] == 'draft'
    assert execute(api, 'enrollments.detail', {'enrollment_id': enrollment['id']}, confirm=False)['id'] == enrollment['id']


def test_unit_year_filter_and_teacher_assignment_are_native(api):
    from test_profiles import create_user, login
    from conftest import API
    catalog = api.catalogs(capacity=3)
    own = api.student('Aluno do ano e unidade')
    outside = api.student('Aluno fora da selecao')
    api.enroll(own, catalog['group'])
    scoped_headers = {**headers(api), 'X-Assistant-Period': catalog['year']['id'], 'X-Assistant-Unit': catalog['unit']['id']}
    response = api.client.post(api.base+'/assistant/v2/operations', headers=scoped_headers,
        json={'operation': 'students.list', 'arguments': {}, 'client_key': uuid4().hex})
    assert response.status_code == 200, response.text
    row = response.json()
    from app.main import app
    from app._assistant_vendor.argws_assistant.engine import Engine
    Engine.run_one(*app.state.assistant_operator.worker_state())
    result = api.client.get(api.base+'/assistant/v2/operations/'+row['id'], headers=scoped_headers).json()
    assert result['status'] == 'completed', result
    assert [item['id'] for item in result['result']['items']] == [own['id']]
    assert outside['id'] not in str(result['result'])
    teacher = create_user(api.client, api.headers, name='Docente ficticio', email=uuid4().hex+'@example.com',
        role='teacher', school_id=api.school['id'], person_id=api.post('/persons', {'name': 'Docente ficticio'})['id'])
    auth = login(api.client, teacher['email'], 'Profile-Test-Password-2026!')
    assignment = api.post('/teacher-assignments', {'teacher_user_id': teacher['id'],
        'class_group_id': catalog['group']['id'], 'subject_name': 'Historia'})
    teacher_api = API(api.client, auth, api.school)
    result = execute(teacher_api, 'teacher.schedule', {'week': '2026-09-21'}, confirm=False)
    assert [item['id'] for item in result['assignments']] == [assignment['id']]


def test_student_detail_rechecks_unit_year_and_filters_native_enrollments(api):
    from app.main import app
    from app._assistant_vendor.argws_assistant.engine import Engine
    catalog = api.catalogs(capacity=3)
    student = api.student('Aluno em dois anos ficticios')
    outside = api.student('Aluno fora do recorte ficticio')
    selected = api.enroll(student, catalog['group'])
    unit = api.post('/units', {'name': 'Unidade B ficticia'})
    year = api.post('/academic-years', {'name': '2027', 'starts_on': '2027-01-01', 'ends_on': '2027-12-31'})
    group = api.post('/class-groups', {'name': 'Turma B ficticia', 'unit_id': unit['id'],
        'academic_year_id': year['id'], 'grade_id': catalog['grade']['id'],
        'shift_id': catalog['shift']['id'], 'capacity': 3})
    for item in (student, outside):
        api.post('/enrollments', {'student_id': item['id'], 'class_group_id': group['id'], 'enrolled_on': '2027-02-01'})
    scoped_headers = {**headers(api), 'X-Assistant-Period': catalog['year']['id'], 'X-Assistant-Unit': catalog['unit']['id']}
    for operation, arguments in (
        ('students.detail', {'student_id': outside['id']}),
        ('students.correct', {'student_id': outside['id'], 'data': {'version': outside['version'], 'data': {'previous_school': 'Indevido'}}}),
    ):
        response = api.client.post(api.base+'/assistant/v2/operations', headers=scoped_headers,
            json={'operation': operation, 'arguments': arguments, 'client_key': uuid4().hex})
        assert response.status_code == 403, response.text
    response = api.client.post(api.base+'/assistant/v2/operations', headers=scoped_headers,
        json={'operation': 'students.detail', 'arguments': {'student_id': student['id']}, 'client_key': uuid4().hex})
    assert response.status_code == 200, response.text
    row = response.json()
    Engine.run_one(*app.state.assistant_operator.worker_state())
    response = api.client.get(api.base+'/assistant/v2/operations/'+row['id'], headers=scoped_headers)
    assert response.status_code == 200, response.text
    result = response.json()
    assert result['status'] == 'completed', result
    assert [item['id'] for item in result['result']['enrollments']] == [selected['id']]
    assert len(api.get('/students/'+student['id'])['enrollments']) == 2


def test_native_concurrency_blocks_overwrite(api):
    student = api.student()
    row = call(api, 'POST', '/operations', {'operation': 'students.correct', 'arguments': {
        'student_id': student['id'], 'data': {'version': student['version'], 'data': {'previous_school': 'Prévia'}}}, 'client_key': uuid4().hex})
    api.patch('/students/'+student['id'], {'version': student['version'], 'data': {'previous_school': 'Alteração manual'}})
    denied = call(api, 'POST', '/operations/'+row['id']+'/approve', {'revision': row['revision'], 'preview_hash': row['preview_hash'],
        'confirmed': True, 'reason': 'Revisado no teste'}, expected=409)
    assert denied['code'] == 'native_conflict'
    assert api.get('/students/'+student['id'])['previous_school'] == 'Alteração manual'


def test_same_school_users_do_not_share_history_results_attachments_or_alerts(api, monkeypatch, tmp_path):
    from test_assistant_core import member
    from conftest import API
    from app.main import app
    from app._assistant_vendor.argws_assistant.monitoring import Monitors
    from app._assistant_vendor.argws_assistant.ai import AI
    from app._assistant_vendor.argws_assistant.store import Store
    import httpx
    app.state.assistant_operator.state()
    provider = AI(Store(tmp_path/'ai', 'pige'), httpx.MockTransport(lambda request: httpx.Response(200, json={
        'status': 'completed', 'output': [{'type': 'message', 'role': 'assistant', 'content': [
            {'type': 'output_text', 'text': 'Resposta fictícia de homologação do protocolo.'}]}]})))
    provider.configure({'revision': 0, 'model': 'gpt-protocol-fixture', 'api_key': 'test-not-real-key', 'enabled': True})
    monkeypatch.setattr(app.state.assistant_operator, 'ai', provider)
    second = API(api.client, member(api, 'secretary'), api.school)
    denied = API(api.client, member(api, 'finance'), api.school)
    call(api, 'POST', '/messages', {'text': 'Consulta privada do operador A'})
    row = call(api, 'POST', '/operations', {'operation': 'students.create',
        'arguments': {'data': {'person': {'name': 'Aluno Privado Ficticio', 'birth_date': '2018-05-15'}}}, 'client_key': uuid4().hex})
    assert call(second, 'GET', '/conversation')['messages'] == []
    call(second, 'GET', '/operations/'+row['id'], expected=404)
    call(denied, 'POST', '/operations', {'operation': 'students.create',
        'arguments': row['arguments'], 'client_key': uuid4().hex}, expected=403)
    student = execute(api, 'students.create', row['arguments'])
    assert second.get('/students/'+student['id'])['id'] == student['id']
    monitor = call(api, 'POST', '/monitors', {'operation': 'students.list', 'arguments': {}, 'interval_seconds': 60,
        'timezone': 'America/Bahia', 'condition': {'path': ['items'], 'operator': 'gt', 'value': 0}, 'title': 'Alunos fictícios acompanhados'})
    Monitors.run_one(*app.state.assistant_operator.worker_state())
    messages = call(api, 'GET', '/conversation')
    assert len(messages['notifications']) == 1
    assert messages['notifications'][0]['monitor'] == monitor['id']
    assert call(second, 'GET', '/conversation')['notifications'] == []


def test_private_attachment_direct_link_is_denied_after_user_or_context_switch(api):
    from test_assistant_core import member
    from conftest import API
    from PIL import Image
    buffer = BytesIO(); Image.new('RGB', (100, 100), 'white').save(buffer, format='PNG')
    uploaded = call(api, 'POST', '/attachments', files=[('files', ('imagem-ficticia.png', buffer.getvalue(), 'image/png'))])
    ident = uploaded['items'][0]['id']
    peer = API(api.client, member(api, 'secretary'), api.school)
    call(peer, 'GET', '/attachments/'+ident+'/download', expected=404)
    year = api.post('/academic-years', {'name': '2027', 'starts_on': '2027-01-01', 'ends_on': '2027-12-31'})
    response = api.client.get(api.base+'/assistant/v2/attachments/'+ident+'/download',
        headers={**headers(api), 'X-Assistant-Period': year['id']})
    assert response.status_code == 404


def test_family_agent_uses_native_links_and_denies_manager_operation(api):
    from test_family_access_profiles import account
    from conftest import API
    _, auth, own, _ = account(api, 'guardian')
    unrelated = api.student('Aluno de outra família fictícia')
    family = API(api.client, auth, api.school)
    catalog = call(family, 'GET', '/catalog')
    assert [item['id'] for item in catalog['operations']] == ['family.context']
    result = execute(family, 'family.context', {}, confirm=False)
    assert [item['id'] for item in result['students']] == [own['id']]
    assert unrelated['id'] not in str(result)
    call(family, 'POST', '/operations', {'operation': 'students.create', 'arguments': {
        'data': {'person': {'name': 'Operação indevida', 'birth_date': '2018-05-15'}}}, 'client_key': uuid4().hex}, expected=403)


def test_typed_catalogs_use_native_create_correct_and_list(api):
    configs = (
        ('units', {'name': 'Unidade via agente'}),
        ('academic-years', {'name': '2027', 'starts_on': '2027-01-01', 'ends_on': '2027-12-31'}),
        ('grades', {'name': 'Terceiro ano'}), ('shifts', {'name': 'Manhã'}),
        ('document-types', {'name': 'Documento fictício obrigatório'}),
    )
    made = {}
    for resource, values in configs:
        row = execute(api, resource+'.create', {'data': values})
        corrected = execute(api, resource+'.correct', {'record_id': row['id'], 'data': {
            'version': row['version'], 'data': values | {'name': values['name']+' revisado'}}})
        listed = execute(api, resource+'.list', {}, confirm=False)['items']
        assert any(item['id'] == row['id'] and item['name'] == corrected['name'] for item in listed)
        assert any(item['id'] == row['id'] for item in api.get('/'+resource))
        made[resource] = corrected
    values = {'name': 'Turma nativa do agente', 'unit_id': made['units']['id'], 'academic_year_id': made['academic-years']['id'],
        'grade_id': made['grades']['id'], 'shift_id': made['shifts']['id'], 'capacity': 10}
    row = execute(api, 'class-groups.create', {'data': values})
    changed = execute(api, 'class-groups.correct', {'record_id': row['id'], 'data': {'version': row['version'], 'data': values | {'capacity': 12}}})
    listed = execute(api, 'class-groups.list', {}, confirm=False)['items']
    assert any(item['id'] == row['id'] and item['capacity'] == 12 for item in listed)


def test_ai_configuration_requires_native_admin_and_never_returns_api_key(api, monkeypatch, tmp_path):
    from app.main import app
    from app._assistant_vendor.argws_assistant.ai import AI
    from app._assistant_vendor.argws_assistant.store import Store
    from test_profiles import create_user, login
    from conftest import API
    import httpx
    app.state.assistant_operator.state()
    ai = AI(Store(tmp_path/'ai-configuration', 'pige360'), httpx.MockTransport(lambda _: (_ for _ in ()).throw(AssertionError('Unexpected paid request'))))
    monkeypatch.setattr(app.state.assistant_operator, 'ai', ai)
    path = api.base+'/assistant/v2/settings'
    saved = api.client.put(path, headers=headers(api), json={'revision': 0, 'api_key': 'test-not-real-key',
        'model': 'gpt-protocol-fixture', 'enabled': True})
    assert saved.status_code == 200, saved.text
    assert saved.json()['configured'] and 'test-not-real-key' not in saved.text
    requests = []
    def models(request):
        requests.append(request)
        assert request.method == 'GET' and request.url.path == '/v1/models'
        return httpx.Response(200, json={'data': [{'id': 'selected-agent-model'}]})
    ai.transport = httpx.MockTransport(models)
    models_path = api.base+'/assistant/v2/models'
    listed = api.client.post(models_path, headers=headers(api), json={'revision': 1})
    assert listed.status_code == 200, listed.text
    assert listed.json()['items'] == [{'id': 'selected-agent-model'}]
    assert listed.headers['cache-control'] == 'no-store' and ai.settings()['revision'] == 1
    teacher = create_user(api.client, api.headers, name='Docente de ensaio', email=uuid4().hex+'@example.com',
        role='teacher', school_id=api.school['id'], person_id=api.post('/persons', {'name': 'Docente de ensaio'})['id'])
    other = API(api.client, login(api.client, teacher['email'], 'Profile-Test-Password-2026!'), api.school)
    assert api.client.get(path, headers=headers(other)).status_code == 403
    assert api.client.post(models_path, headers=headers(other), json={'revision': 1}).status_code == 403
    assert len(requests) == 1
    assert api.client.put(path, headers=headers(other), json={'revision': 1, 'enabled': False}).status_code == 403
    assert ai.settings()['enabled']


def test_explicit_destination_uses_other_native_year_without_moving_private_context(api):
    from app.main import app
    from app._assistant_vendor.argws_assistant.engine import Engine
    catalog = api.catalogs(capacity=3)
    second_year = api.post('/academic-years', {'name': '2027', 'starts_on': '2027-01-01', 'ends_on': '2027-12-31'})
    second_unit = api.post('/units', {'name': 'Unidade Futura'})
    second_group = api.post('/class-groups', {'name': 'Turma futura', 'unit_id': second_unit['id'],
        'academic_year_id': second_year['id'], 'grade_id': catalog['grade']['id'], 'shift_id': catalog['shift']['id'], 'capacity': 3})
    current, future = api.student('Aluno atual'), api.student('Aluno futuro')
    api.enroll(current, catalog['group'])
    api.post('/enrollments', {'student_id': future['id'], 'class_group_id': second_group['id'], 'enrolled_on': '2027-02-01'})
    active = headers(api) | {'X-Assistant-Period': catalog['year']['id'], 'X-Assistant-Unit': catalog['unit']['id']}
    def prepare(operation, arguments):
        response = api.client.post(api.base+'/assistant/v2/operations', headers=active,
            json={'operation': operation, 'arguments': arguments, 'client_key': uuid4().hex})
        assert response.status_code == 200, response.text
        return response.json()
    def finish(row):
        for _ in range(20):
            Engine.run_one(*app.state.assistant_operator.worker_state())
            value = api.client.get(api.base+'/assistant/v2/operations/'+row['id'], headers=active).json()
            if value['status'] == 'completed': return value
            time.sleep(.05)
        raise AssertionError(value)
    default = finish(prepare('students.list', {}))
    assert [r['id'] for r in default['result']['items']] == [current['id']]
    requested = {'period': '2027', 'unit': 'Unidade Futura'}
    selected = finish(prepare('students.list', {'scope': requested}))
    assert [r['id'] for r in selected['result']['items']] == [future['id']]
    free = finish(prepare('students.list', {'scope': {'period': 'all', 'unit': 'all'}}))
    assert {r['id'] for r in free['result']['items']} == {current['id'], future['id']}
    row = prepare('students.correct', {'scope': requested, 'student_id': future['id'],
        'data': {'version': future['version'], 'data': {'previous_school': 'Correção autorizada em outro ano'}}})
    assert row['preview']['summary']['context']['period'] == second_year['id']
    assert row['preview']['summary']['conversation_context']['period'] == catalog['year']['id']
    assert api.get('/students/'+future['id'])['previous_school'] != 'Correção autorizada em outro ano'
    approved = api.client.post(api.base+'/assistant/v2/operations/'+row['id']+'/approve', headers=active,
        json={'revision': row['revision'], 'preview_hash': row['preview_hash'], 'confirmed': True, 'reason': 'Conferido o destino futuro'})
    assert approved.status_code == 200, approved.text
    finish(row)
    assert api.get('/students/'+future['id'])['previous_school'] == 'Correção autorizada em outro ano'
    # Destination does not move the private conversation or grant access by ID.
    switched = active | {'X-Assistant-Period': second_year['id'], 'X-Assistant-Unit': second_unit['id']}
    assert api.client.get(api.base+'/assistant/v2/operations/'+row['id'], headers=switched).status_code == 404
    foreign = api.client.post(api.base+'/assistant/v2/operations', headers=active,
        json={'operation': 'students.list', 'arguments': {'scope': {'unit': str(uuid4())}}, 'client_key': uuid4().hex})
    assert foreign.status_code == 422
    catalog_response = api.client.get(api.base+'/assistant/v2/catalog', headers=active).json()
    assert catalog_response['context']['period'] == catalog['year']['id']


def test_native_report_files_are_downloadable_and_keep_scope_and_permissions(api, monkeypatch):
    from conftest import API
    from test_assistant_core import member
    from test_profiles import create_user, login
    from app import assistant_operator, models as m
    from app.db import SessionLocal
    from fastapi import HTTPException

    catalog = api.catalogs(capacity=3)
    student = api.student('Aluno Ficticio Relatorio Assistente')
    api.enroll(student, catalog['group'])
    protocol = api.post('/protocols', {'kind': 'Declaracao ficticia',
        'description': 'Pedido sintetico de homologacao', 'student_id': student['id']})
    cases = [
        ('reports.students.export', {}, 'alunos.csv', 'text/csv'),
        ('reports.class.export', {'class_id': catalog['group']['id']}, 'alunos-da-turma.pdf', 'application/pdf'),
        ('reports.protocol.export', {'protocol_id': protocol['id']}, 'protocolo.pdf', 'application/pdf'),
    ]
    artifacts = []
    for operation, arguments, name, mime in cases:
        result = execute(api, operation, arguments, confirm=False)
        artifact = result['artifact']
        assert artifact['name'] in result['message']
        assert artifact['status'] == 'ready' and artifact['name'] == name
        assert artifact['title'] and artifact['size'] > 0
        assert artifact['operation'] == operation and artifact['arguments'] == arguments
        assert result['download'] == api.base+'/assistant/v2/artifacts/'+artifact['id']+'/download'
        response = api.client.get(result['download'], headers=headers(api))
        assert response.status_code == 200, response.text
        assert response.headers['content-type'].startswith(mime)
        assert response.headers['cache-control'] == 'no-store'
        assert name in response.headers['content-disposition']
        if mime == 'application/pdf':
            assert response.content.startswith(b'%PDF-')
        else:
            assert 'Aluno Ficticio Relatorio Assistente' in response.content.decode('utf-8-sig')
        artifacts.append(result)

    peer = API(api.client, member(api, 'secretary'), api.school)
    for result in artifacts:
        assert api.client.get(result['download'], headers=headers(peer)).status_code == 404
        switched = headers(api) | {'X-Assistant-Period': catalog['year']['id']}
        assert api.client.get(result['download'], headers=switched).status_code == 404

    scoped_headers = headers(api) | {'X-Assistant-Period': catalog['year']['id']}
    for operation, arguments in [('reports.students.export', {}), ('reports.protocol.export', {'protocol_id': protocol['id']})]:
        response = api.client.post(api.base+'/assistant/v2/operations', headers=scoped_headers,
            json={'operation': operation, 'arguments': arguments, 'client_key': uuid4().hex})
        assert response.status_code == 422, response.text

    teacher = create_user(api.client, api.headers, name='Docente de relatorios ficticio', email=uuid4().hex+'@example.com',
        role='teacher', school_id=api.school['id'], person_id=api.post('/persons', {'name': 'Docente ficticio'})['id'])
    other = API(api.client, login(api.client, teacher['email'], 'Profile-Test-Password-2026!'), api.school)
    call(other, 'POST', '/operations', {'operation': 'reports.students.export', 'arguments': {},
        'client_key': uuid4().hex}, expected=403)

    # A linked protocol requires the native extra permission again on every download.
    with SessionLocal() as db:
        obj = db.get(m.Protocol, protocol['id'])
        obj.requester_user_id = teacher['id']
        db.commit()
    original_require = assistant_operator.require
    def require_protocol_permission(user, permission):
        if permission == 'protocols.read':
            raise HTTPException(status_code=403, detail='Permissao revogada no teste')
        return original_require(user, permission)
    monkeypatch.setattr(assistant_operator, 'require', require_protocol_permission)
    assert api.client.get(artifacts[2]['download'], headers=headers(api)).status_code == 403

    # File ownership alone cannot retain access after the native report permission is removed.
    def require_report_permission(user, permission):
        if permission == 'reports.read':
            raise HTTPException(status_code=403, detail='Permissao revogada no teste')
        return original_require(user, permission)
    monkeypatch.setattr(assistant_operator, 'require', require_report_permission)
    assert api.client.get(artifacts[0]['download'], headers=headers(api)).status_code in {403, 404}
