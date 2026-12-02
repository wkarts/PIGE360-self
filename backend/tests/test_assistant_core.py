from uuid import uuid4

import httpx
import jwt
import pytest
from sqlalchemy import func, select

from app import assistant_core as core, models as m
from app.assistant_core_admin import provision
from app.assistant_core_models import AssistantCoreInstallation
from app.db import SessionLocal
from app.security import hash_password

TEST_SECRET = 'unit-test-only-ephemeral-assistant-secret'
CSRF = {'X-CSRF-Protection': '1'}


class CoreFixture:
    def __init__(self, monkeypatch):
        self.actions = ['summary', 'charge_preview']
        self.calls = []
        self.fail = False
        self.redirect = False
        self.version = '1.0'
        self.jtis = set()
        self.max_payload = False
        real_client = httpx.Client

        def handle(req):
            is_action = req.url.path.startswith('/v1/authorizations/pige/')
            if not is_action:
                assert (req.method, str(req.url), req.content) == ('GET', core.PRIVATE_ORIGIN + '/v1/contracts', b'')
            else:
                assert req.method == 'POST' and req.content == b'{}'
            assert not req.headers.get('cookie')
            claims = jwt.decode(req.headers['authorization'].split()[1], TEST_SECRET, algorithms=['HS256'],
                                issuer='pige', audience='assistant-core')
            assert set(claims) == {'iss', 'aud', 'sub', 'tenant', 'role', 'scope', 'iat', 'exp', 'jti'}
            assert claims['scope'] == ('action:' + req.url.path.rsplit('/', 1)[1] if is_action else 'catalog')
            assert claims['exp'] - claims['iat'] <= 60
            assert claims['jti'] not in self.jtis
            self.jtis.add(claims['jti'])
            self.calls.append(claims)
            if self.redirect:
                return httpx.Response(302, headers={'location': 'https://example.org/blocked'})
            if self.fail:
                return httpx.Response(502, json={'detail': 'segredo não deve vazar'})
            if self.max_payload:
                return httpx.Response(200, content=b'x' * (core.MAX_RESPONSE + 1), headers={'content-type':'application/json'})
            if is_action:
                action = req.url.path.rsplit('/', 1)[1]
                return httpx.Response(200 if action in self.actions else 403, json={
                    'contract_version':'1.0','app':'pige','action':action,'authorized':True,'execution':'host',
                    'mode':'write' if action == 'create_charge' else 'read',
                    'confirmation':'required' if action == 'create_charge' else 'none'})
            actions = [dict(id=action, execution='host', mode='write' if action == 'create_charge' else 'read',
                            confirmation='required' if action == 'create_charge' else 'none', label='<fora do contrato>') for action in self.actions]
            actions += [dict(id='payment_issue', execution='host', mode='write'), dict(id='not_allowed', execution='core', mode='read')]
            return httpx.Response(200, json=dict(contract_version=self.version, apps=[
                dict(app='pige', contract_version='1.0', actions=actions),
                dict(app='another_app', contract_version='1.0', actions=[dict(id='payment_issue', mode='write')]),
            ]))

        def client(*args, **kwargs):
            assert kwargs['follow_redirects'] is False and kwargs['trust_env'] is False
            return real_client(*args, transport=httpx.MockTransport(handle), **kwargs)

        monkeypatch.setattr(core.httpx, 'Client', client)


@pytest.fixture
def fake_core(monkeypatch):
    return CoreFixture(monkeypatch)


@pytest.fixture
def install(api):
    # Cada escola de teste nasce opt-out. O endpoint público nunca recebe URL ou segredo.
    with SessionLocal.begin() as db:
        provision(db, 'private', core.PRIVATE_ORIGIN, TEST_SECRET)
        assert TEST_SECRET not in db.get(AssistantCoreInstallation, 1).encrypted_credentials


def configure(api):
    r = api.client.put(api.base + '/assistant/settings', headers={**api.headers, **CSRF}, json={'enabled': True, 'version': 0})
    assert r.status_code == 200, r.text
    return r.json()


def post(api, name, data, status=200, auth=None, csrf=True):
    headers = (auth or api.headers) | (CSRF if csrf else {})
    response = api.client.post(api.base + '/assistant/' + name, json=data, headers=headers)
    assert response.status_code == status, response.text
    return response.json()


def member(api, role):
    password = 'Test-Only-Passphrase-2027!'
    email = str(uuid4()) + '@example.com'
    with SessionLocal.begin() as db:
        u = m.User(name='Operador fictício', email=email, password_hash=hash_password(password), role=role)
        db.add(u)
        db.flush()
        db.add(m.SchoolAccess(user_id=u.id, school_id=api.school['id']))
    session = api.client.post('/api/v1/auth/login', json={'email': email, 'password': password})
    assert session.status_code == 200, session.text
    return {'Authorization': 'Bearer ' + session.json()['access_token']}


def test_online_catalog_does_not_execute_while_disabled_and_never_exposes_credentials(api, install, fake_core):
    assert api.get('/assistant/status') == {'configured': True, 'enabled': False, 'can_configure': True, 'version': 0}
    api.call('GET', '/assistant/catalog', expect=409)
    assert fake_core.calls == []
    settings = configure(api)
    assert settings['enabled'] and settings['version'] == 1
    assert api.get('/assistant/catalog') == {'contract_version': '1.0', 'actions': ['summary', 'charge_preview']}
    assert len(fake_core.calls) == 1
    claim = fake_core.calls[0]
    assert claim['tenant'] != api.school['id'] and len(claim['tenant']) == len(claim['sub']) == 64 and claim['role'] == 'admin'
    r = api.client.put(api.base + '/assistant/settings', headers={**api.headers, **CSRF},
                       json={'enabled': False, 'version': 1, 'origin': 'https://wrong.example.net'})
    assert r.status_code == 422
    r = api.client.put(api.base + '/assistant/settings', headers={**api.headers, **CSRF}, json={'enabled': False, 'version': 0})
    assert r.status_code == 409
    r = api.client.put(api.base + '/assistant/settings', headers={**api.headers, **CSRF}, json={'enabled': False, 'version': 1})
    assert r.status_code == 200 and not r.json()['enabled']
    post(api, 'summary', {}, 409)
    assert len(fake_core.calls) == 1


def test_summary_and_charge_preview_are_local_typed_and_scope_bound(api, install, fake_core):
    configure(api)
    student = api.student('Estudante Sintética')
    g = api.catalogs(capacity=3)['group']
    api.enroll(student, g)
    api.post('/document-types', {'name': 'Identificação fictícia', 'required': True})
    result = post(api, 'summary', {})
    assert result['source'] == 'pige360' and result['enrollments']['draft'] == 1
    assert result['documents']['students_pending'] == 1
    assert 'Estudante Sintética' not in str(result) and student['id'] not in str(result)
    with SessionLocal() as db:
        tables = (m.BankCharge, m.IntegrationJob)
        before = [db.scalar(select(func.count()).select_from(table)) for table in tables]
    sample = {'amount_cents': 12345, 'due_on': '2027-02-15'}
    assert post(api, 'charge-preview', sample) == {**sample, 'simulated': True, 'external_write': False, 'currency': 'BRL'}
    with SessionLocal() as db:
        assert [db.scalar(select(func.count()).select_from(table)) for table in tables] == before
    assert len(fake_core.calls) == 4
    for extra in ({'tenant': str(uuid4())}, {'role': 'admin'}, {'action': 'charge_preview'}):
        post(api, 'summary', extra, 422)
    for extra in ({'amount_cents': '123'}, {'amount_cents': 10000001}, {'due_on': '2027-02-30'}, {'bank': 'asaas'}):
        post(api, 'charge-preview', {**sample, **extra}, 422)
    post(api, 'summary', {}, 403, csrf=False)
    fake_core.actions = []
    post(api, 'summary', {}, 403)


def test_local_acl_and_header_do_not_allow_switching_school_or_role(api, install, fake_core):
    configure(api)
    auth = member(api, 'secretary')
    assert 'enrollments' in post(api, 'summary', {}, auth=auth)
    assert fake_core.calls[0]['role'] == 'secretary'
    post(api, 'charge-preview', {'amount_cents': 100, 'due_on': '2027-02-15'}, 403, auth=auth)
    assert len(fake_core.calls) == 2
    auth = member(api, 'finance')
    finance = post(api, 'summary', {}, auth=auth)
    assert 'enrollments' in finance and 'documents' not in finance
    r = api.client.get(api.base + '/assistant/catalog', headers={**auth, 'X-School-Id': str(uuid4())})
    assert r.status_code == 409
    second = api.client.post('/api/v1/schools', headers=api.headers, json={
        'company_id':api.school['company_id'], 'name':'Segunda Escola de Teste'})
    assert second.status_code == 201
    r = api.client.get('/api/v1/schools/' + second.json()['id'] + '/assistant/catalog', headers=auth)
    assert r.status_code == 403
    teacher = member(api, 'teacher')
    r = api.client.get(api.base + '/assistant/status', headers=teacher)
    assert r.status_code == 403
    r = api.client.put(api.base + '/assistant/settings', headers={**auth, **CSRF}, json={'enabled': False, 'version': 1})
    assert r.status_code == 403


def test_core_errors_redirects_size_and_bad_version_fail_closed(api, install, fake_core):
    configure(api)
    for check in ('fail', 'redirect', 'max_payload'):
        setattr(fake_core, check, True)
        r = post(api, 'summary', {}, 503)
        assert 'segredo' not in str(r) and 'http:' not in str(r)
        setattr(fake_core, check, False)
    fake_core.version = '2.0'
    post(api, 'summary', {}, 503)


@pytest.mark.parametrize('origin, mode', [
    ('http://example.org', 'remote'), ('https://127.0.0.1', 'remote'),
    ('https://example.org@evil.example.org', 'remote'), ('https://metadata.internal', 'remote'),
    ('https://example.org/path', 'remote'), ('http://assistant-core:80', 'private'),
])
def test_external_destinations_are_not_user_supplied(origin, mode):
    with pytest.raises(ValueError):
        core.installation_origin(origin, mode)


def test_https_transport_keeps_host_and_sni_and_rejects_dns_to_internal_addresses(monkeypatch):
    monkeypatch.setattr(core.socket, 'getaddrinfo', lambda *_args, **_kw: [(2, 1, 6, '', ('93.184.216.34', 443))])
    assert core.pinned_destination('https://example.org', 'remote') == (
        'https://93.184.216.34', {'Host': 'example.org'}, {'sni_hostname': 'example.org'})
    monkeypatch.setattr(core.socket, 'getaddrinfo', lambda *_args, **_kw: [(2, 1, 6, '', ('127.0.0.1', 443))])
    with pytest.raises(ValueError):
        core.pinned_destination('https://example.org', 'remote')
