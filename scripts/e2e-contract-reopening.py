#!/usr/bin/env python3
"""Reabertura real por tela/HTTP com banco temporário e dados exclusivamente sintéticos."""
import base64
import io
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timedelta
from pathlib import Path
from uuid import uuid4
from zoneinfo import ZoneInfo

import httpx
from playwright.sync_api import expect, sync_playwright
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
TEMP = Path(tempfile.mkdtemp(prefix='pige-contract-reopening-'))
OUT = Path(os.getenv('PIGE_EVIDENCE_DIR', str(TEMP / 'evidence')))
OUT.mkdir(parents=True, exist_ok=True)
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
URL = f'http://127.0.0.1:{port}'
PASSWORD = 'Synthetic-Reopening-Password-2026!'
TODAY = datetime.now(ZoneInfo('America/Bahia')).date()
env = {**os.environ, 'PYTHONPATH': str(ROOT / 'backend'), 'ALLOW_SQLITE': 'true',
    'DATABASE_URL': 'sqlite:///' + str(TEMP / 'app.db'), 'APP_ENV': 'test', 'APP_URL': URL,
    'ALLOWED_HOSTS': '127.0.0.1,localhost', 'APP_SECRET_KEY': 'test-only-reopening-secret-0123456789012345',
    'INTEGRATION_ENCRYPTION_KEY': base64.urlsafe_b64encode(os.urandom(32)).decode(),
    'SETUP_TOKEN': 'test-only-reopening-setup-0123456789012345', 'COOKIE_SECURE': 'false',
    'STORAGE_PATH': str(TEMP / 'files'), 'FRONTEND_PATH': str(TEMP / 'frontend')}
shutil.copytree(ROOT / 'frontend/dist', TEMP / 'frontend')
build_info = json.loads((TEMP / 'frontend/build-info.json').read_text())
subprocess.run([sys.executable, '-m', 'alembic', 'upgrade', 'head'], cwd=ROOT / 'backend', env=env, check=True)
log = (OUT / 'server.log').open('w')
proc = subprocess.Popen([sys.executable, '-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', str(port)],
    cwd=ROOT / 'backend', env=env, stdout=log, stderr=log)
checks, errors, failures = [], [], []
try:
    with httpx.Client(base_url=URL, timeout=30, trust_env=False) as client, httpx.Client(base_url=URL, timeout=30, trust_env=False) as parent:
        for _ in range(100):
            try:
                if client.get('/health/ready').status_code == 200:
                    break
            except httpx.HTTPError:
                pass
            time.sleep(.1)
        response = client.post('/api/v1/setup', headers={'X-Setup-Token': env['SETUP_TOKEN']}, json={
            'admin_name': 'Administração Sintética', 'admin_email': 'reopening@example.com', 'admin_password': PASSWORD,
            'company_name': 'Mantenedora Sintética', 'school_name': 'Escola de Reabertura', 'academic_year': TODAY.year})
        assert response.status_code == 201, response.text
        token = client.post('/api/v1/auth/login', json={'email': 'reopening@example.com', 'password': PASSWORD}).json()['access_token']
        headers = {'Authorization': 'Bearer ' + token}
        school = client.get('/api/v1/schools', headers=headers).json()[0]
        base = '/api/v1/schools/' + school['id']

        def api(method, path, body=None, status=200):
            result = client.request(method, base + path, headers=headers, json=body)
            assert result.status_code == status, (method, path, result.status_code, result.text)
            return result.json()

        def portal(method, path, body=None, status=200):
            result = parent.request(method, '/api/v1/portal' + path, headers={'X-CSRF-Protection': '1'}, json=body)
            assert result.status_code == status, (method, path, result.status_code, result.text)
            return result.json()

        unit = api('POST', '/units', {'name': 'Unidade Centro'}, 201)
        year = api('GET', '/academic-years')[0]
        grade = api('POST', '/grades', {'name': '3º Ano'}, 201)
        shift = api('POST', '/shifts', {'name': 'Matutino'}, 201)
        group = api('POST', '/class-groups', {'name': 'Turma Sintética', 'unit_id': unit['id'],
            'academic_year_id': year['id'], 'grade_id': grade['id'], 'shift_id': shift['id'], 'capacity': 20}, 201)
        template = api('POST', '/document-templates', {'name': 'Contrato para correção humana',
            'kind': 'educational_contract', 'body': 'Contrato escolar de {{aluno.nome}}. Valor da parcela: {{financeiro.valor_parcela}}.',
            'require_signature': True, 'field_options': {'financeiro.valor_parcela': {'required': True}}}, 201)
        campaign = api('POST', '/admission-campaigns', {'slug': 'reabertura-sintetica', 'title': 'Processo de Reabertura',
            'class_group_ids': [group['id']], 'opens_on': str(TODAY - timedelta(days=1)),
            'closes_on': str(TODAY + timedelta(days=30)), 'active': True, 'require_verified_contact': False,
            'contract_template_id': template['id']}, 201)
        portal('POST', '/register', {'campaign_slug': campaign['slug'], 'name': 'Responsável Sintético',
            'email': 'responsavel@example.com', 'password': PASSWORD, 'cpf': '52998224725',
            'accept_privacy': True, 'terms_version': '1'}, 201)

        def admission(name, action):
            record = portal('POST', '/admissions', {'campaign_id': campaign['id'], 'class_group_id': group['id'],
                'client_key': str(uuid4()), 'student': {'name': name, 'birth_date': '2017-03-10'}, 'relationship': 'Mãe'}, 201)
            record = portal('POST', '/admissions/' + record['id'] + '/submit', {'version': record['version'],
                'accept_terms': True, 'legal_responsibility': True, 'terms_version': '1'})
            if action == 'approve':
                return api('POST', '/admissions/' + record['id'] + '/approve', {'version': record['version'],
                    'identity_confirmed': True, 'reason': 'Identidade sintética conferida para teste do fluxo.'})
            return api('POST', '/admissions/' + record['id'] + '/actions', {'version': record['version'],
                'action': action, 'reason': 'Encerramento acidental para conferir a reabertura.'})

        closed = [admission('Aluna Reabertura Indeferida', 'reject'), admission('Aluno Reabertura Desistência', 'withdraw')]
        approved = admission('Aluna Contrato Corrigido', 'approve')
        enrollment_before = api('GET', '/enrollments/' + approved['enrollment_id'])
        first = api('POST', '/document-templates/' + template['id'] + '/issue', {
            'enrollment_id': approved['enrollment_id'], 'template_version': template['version'],
            'values': {'financeiro.valor_parcela': '125,50'}}, 201)
        checks.append('Seed por HTTP: duas inscrições encerradas e uma aprovada com contrato emitido.')

        with sync_playwright() as pw:
            binary = os.getenv('CHROMIUM_PATH') or shutil.which('chromium')
            browser = pw.chromium.launch(headless=True, **({'executable_path': binary} if binary else {}), args=['--no-sandbox', '--disable-dev-shm-usage'])
            context = browser.new_context(viewport={'width': 1440, 'height': 1000}, locale='pt-BR', accept_downloads=True)
            page = context.new_page()
            page.set_default_timeout(15000)
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('response', lambda result: failures.append({'url': result.url, 'status': result.status})
                if '/api/v1/' in result.url and result.status >= 500 else None)

            def mutation(path, click, status=200):
                with page.expect_response(lambda result: path in result.url and result.request.method in ('POST', 'PUT')) as pending:
                    click()
                result = pending.value
                assert result.status == status, (path, result.status, result.text())
                return result.json()

            def screenshot(name, width=1440, focus=None):
                page.set_viewport_size({'width': width, 'height': 1000 if width > 500 else 844})
                if focus is not None:
                    focus.scroll_into_view_if_needed()
                page.wait_for_function('document.documentElement.scrollWidth <= innerWidth + 1')
                page.screenshot(path=str(OUT / f'{name}-{width}.png'), full_page=True)

            def open_admission(record):
                page.goto(URL + '/#/online')
                expect(page.locator('h1')).to_have_text('Inscrições online')
                back = page.get_by_role('button', name='← Voltar à fila', exact=True)
                if back.is_visible():
                    back.click()
                page.locator('.x-record').filter(has_text=record['student_data']['name']).click()
                expect(page.get_by_role('heading', name=record['student_data']['name'], exact=True)).to_be_visible()

            try:
                page.goto(URL)
                page.get_by_label('E-mail', exact=True).fill('reopening@example.com')
                page.get_by_label('Senha', exact=True).fill(PASSWORD)
                page.get_by_role('button', name='Entrar na aplicação').click()
                expect(page.locator('h1')).to_have_text('Visão geral')
                for index, record in enumerate(closed):
                    open_admission(record)
                    section = page.get_by_role('region', name='Reabertura da inscrição', exact=True)
                    section.locator('summary').click()
                    reason = section.get_by_label('Motivo da reabertura', exact=True)
                    reason.fill('Encerrei por engano e preciso corrigir os dados da inscrição.')
                    section.get_by_role('button', name='Reabrir inscrição', exact=True).click()
                    confirm = page.get_by_role('dialog', name='Reabrir inscrição?', exact=True)
                    if index == 0:
                        confirm.get_by_role('button', name='Voltar', exact=True).click()
                        assert api('GET', '/admissions/' + record['id'])['status'] == record['status']
                        expect(reason).to_have_value('Encerrei por engano e preciso corrigir os dados da inscrição.')
                        section.get_by_role('button', name='Reabrir inscrição', exact=True).click()
                    reopened = mutation('/admissions/' + record['id'] + '/reopen',
                        lambda: confirm.get_by_role('button', name='Reabrir inscrição', exact=True).click())
                    assert reopened['status'] == 'changes_requested' and reopened['number'] == record['number']
                    assert reopened['student_data'] == record['student_data']
                    expect(section).to_have_count(0)
                    screenshot('inscricao-reaberta-' + str(index), 390 if index else 1440)
                checks.append('Indeferimento e desistência reabertos pela tela; cancelar preserva estado e justificativa.')

                page.set_viewport_size({'width': 1440, 'height': 1000})
                open_admission(approved)
                page.get_by_role('button', name='3 · Contrato', exact=True).click()
                contract = page.locator('.admission-contract')
                contract.locator('summary').filter(has_text='Reabrir contrato para corrigir os dados').click()
                contract.get_by_label('Motivo da reabertura do contrato', exact=True).fill('O valor foi preenchido incorretamente e precisa ser corrigido.')
                contract.get_by_role('button', name='Reabrir contrato', exact=True).click()
                confirm = page.get_by_role('dialog', name='Reabrir contrato?', exact=True)
                reopened = mutation('/admissions/' + approved['id'] + '/contract-reopen',
                    lambda: confirm.get_by_role('button', name='Reabrir contrato', exact=True).click())
                assert reopened['contract']['issue_revision'] == 2
                contract.get_by_role('button', name='Preparar contrato', exact=True).click()
                value = contract.get_by_label('Valor da parcela', exact=True)
                expect(value).to_have_value('125,50')
                for width in (1440, 390, 320):
                    screenshot('contrato-reaberto-online', width, value)
                page.set_viewport_size({'width': 1440, 'height': 1000})
                value.fill('150,75')
                mutation('/preparation', lambda: contract.get_by_role('button', name='Salvar rascunho', exact=True).click())
                mutation('/preview', lambda: contract.get_by_role('button', name='Atualizar prévia', exact=True).click())
                second = mutation('/issue', lambda: contract.get_by_role('button', name='Emitir via corrigida', exact=True).click(), 201)
                assert second['issue_revision'] == 2 and second['id'] != first['id']
                assert api('GET', '/enrollments/' + approved['enrollment_id']) == enrollment_before
                checks.append('Contrato online recuperou preenchimento; edição, rascunho, prévia e segunda via preservaram matrícula.')

                page.goto(URL + '/#/contracts')
                expect(page.locator('h1')).to_have_text('Modelos e contratos')
                page.get_by_role('tab', name='Preencher e emitir', exact=True).click()
                page.get_by_label('Aluno ou matrícula', exact=True).fill(approved['student_data']['name'])
                page.get_by_role('button', name='Pesquisar', exact=True).click()
                page.locator('.contract-results').get_by_role('button').filter(has_text=approved['student_data']['name']).click()
                listing = page.get_by_role('region', name='Contratos da matrícula', exact=True)
                expect(listing.get_by_text('Vias emitidas · 2', exact=True)).to_be_visible()
                listing.get_by_role('button', name='Reabrir contrato', exact=True).click()
                form = page.get_by_role('form', name='Reabrir contrato para correção', exact=True)
                form.get_by_label('Motivo da reabertura', exact=True).fill('Conferência final identificou outra correção no valor da parcela.')
                form.get_by_role('button', name='Reabrir para corrigir', exact=True).click()
                confirm = page.get_by_role('dialog', name='Reabrir contrato?', exact=True)
                mutation('/issued-documents/' + second['id'] + '/reopen',
                    lambda: confirm.get_by_role('button', name='Reabrir contrato', exact=True).click())
                expect(page.get_by_role('heading', name='2 · Contrato reaberto', exact=True)).to_be_visible()
                value = page.get_by_label('Valor da parcela', exact=True)
                expect(value).to_have_value('150,75')
                screenshot('contrato-reaberto-geral', 1440, value)
                screenshot('contrato-reaberto-geral', 390, value)
                value.fill('175,25')
                mutation('/preparation', lambda: page.get_by_role('button', name='Salvar rascunho', exact=True).click())
                mutation('/preview', lambda: page.get_by_role('button', name='Atualizar prévia', exact=True).click())
                with page.expect_download() as download:
                    third = mutation('/issue', lambda: page.get_by_role('button', name='Emitir e baixar via corrigida', exact=True).click(), 201)
                pdf = Path(download.value.path()).read_bytes()
                content = '\n'.join(item.extract_text() for item in PdfReader(io.BytesIO(pdf)).pages)
                assert '175,25' in content and approved['student_data']['name'] in content
                assert third['issue_revision'] == 3 and len({first['id'], second['id'], third['id']}) == 3
                assert api('GET', '/enrollments/' + approved['enrollment_id']) == enrollment_before
                assert len(api('GET', '/enrollments/' + approved['enrollment_id'] + '/contracts')['items']) == 3
                checks.append('Módulo geral reabriu a segunda via e emitiu terceira via com valor corrigido no PDF, sem duplicar matrícula.')
                assert not errors, errors
                assert not failures, failures
                result = {'ok': True, 'checks': checks, 'build': build_info, 'page_errors': errors, 'http_failures': failures}
                (OUT / 'result.json').write_text(json.dumps(result, ensure_ascii=False, indent=2))
                print(json.dumps(result, ensure_ascii=False))
            except Exception:
                page.screenshot(path=str(OUT / 'failure.png'), full_page=True)
                (OUT / 'failure.html').write_text(page.content())
                raise
            finally:
                browser.close()
finally:
    proc.terminate()
    try:
        proc.wait(timeout=10)
    except subprocess.TimeoutExpired:
        proc.kill(); proc.wait(timeout=10)
    log.close()
    # Preserve default evidence while deleting the disposable application database and files.
    if OUT.is_relative_to(TEMP):
        for item in TEMP.iterdir():
            if item != OUT:
                shutil.rmtree(item) if item.is_dir() else item.unlink()
    else:
        shutil.rmtree(TEMP, ignore_errors=True)
