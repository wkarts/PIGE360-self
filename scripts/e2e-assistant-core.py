#!/usr/bin/env python3
"""Gestor real em Chromium + Core em loopback (fixture ou checkout real opcional)."""
import base64
import argparse
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time

import httpx
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(os.environ.get('PIGE_ASSISTANT_EVIDENCE', ROOT/'evidence/assistant-core'))
OUT.mkdir(parents=True, exist_ok=True)
PASSWORD = 'Assistant-Integration-Test-Only!'
SECRET = 'synthetic-assistant-contract-signing-key'
ADMIN = 'assistant@example.com'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--http-only', action='store_true', help='Valida APIs e efeitos; a CI executa também o navegador por padrão.')
options = parser.parse_args()


def listen_port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


def ready(client, url, process):
    for _ in range(80):
        if process.poll() is not None:
            raise AssertionError('Processo de teste finalizado prematuramente.')
        try:
            if client.get(url).status_code == 200:
                return
        except httpx.TransportError:
            pass
        time.sleep(.1)
    raise AssertionError(f'Serviço de teste não ficou pronto: {url}')


with tempfile.TemporaryDirectory(prefix='pige-assistant-e2e-') as temp:
    temporary = Path(temp)
    port, core_port = listen_port(), listen_port()
    url, core_url = f'http://127.0.0.1:{port}', f'http://127.0.0.1:{core_port}'
    env = {**os.environ,
           'PYTHONPATH': str(ROOT/'backend'), 'DATABASE_URL': 'sqlite:///'+str(temporary/'pige.db'),
           'ALLOW_SQLITE': 'true', 'APP_ENV': 'test', 'APP_URL': url, 'ALLOWED_HOSTS': '127.0.0.1,localhost',
           'APP_SECRET_KEY': 'assistant-only-local-test-key-0123456789', 'SETUP_TOKEN': 'assistant-only-local-setup-key-0123456789',
           'STORAGE_PATH': str(temporary/'files'), 'FRONTEND_PATH': str(ROOT/'frontend/dist'), 'COOKIE_SECURE': 'false',
           'INTEGRATION_ENCRYPTION_KEY': base64.urlsafe_b64encode(b'7'*32).decode()}
    subprocess.run([sys.executable, '-m', 'alembic', 'upgrade', 'head'], cwd=ROOT/'backend', env=env, check=True)
    adapter = ("from app import assistant_core as a\n"
               "from app.main import app\n"
               f"a.pinned_destination=lambda configured,mode:('{core_url}',{{}},{{}})\n")
    (temporary/'fixture_pige.py').write_text(adapter)
    (temporary/'fixture_core.py').write_text("""from fastapi import FastAPI, HTTPException, Request
import jwt, os
app=FastAPI()
seen=set()
@app.get('/health/live')
def alive(): return {'status':'ok'}
@app.get('/v1/contracts')
@app.post('/v1/authorizations/pige/{action}')
def catalogue(request:Request):
    try:
        assert not request.query_params and not request.headers.get('cookie')
        claims=jwt.decode(request.headers['authorization'].split()[1], os.environ['CORE_TEST_SECRET'],
            algorithms=['HS256'],issuer='pige',audience='assistant-core')
        assert claims['scope']==('action:'+request.path_params['action'] if 'action' in request.path_params else 'catalog') and claims['role']=='admin'
        assert len(claims['tenant'])==len(claims['sub'])==64
        assert claims['jti'] not in seen and claims['exp']-claims['iat'] <= 60
        seen.add(claims['jti'])
    except (AssertionError, KeyError, jwt.InvalidTokenError):
        raise HTTPException(401,'Token de teste inválido.')
    if 'action' in request.path_params:
        action=request.path_params['action']
        return {'contract_version':'1.0','app':'pige','action':action,'authorized':True,'execution':'host','mode':'write' if action=='create_charge' else 'read','confirmation':'required' if action=='create_charge' else 'none'}
    return {'contract_version':'1.0','apps':[{'app':'pige','contract_version':'1.0',
      'actions':[{'id':a,'mode':'write' if a=='create_charge' else 'read','execution':'host','confirmation':'required' if a=='create_charge' else 'none'} for a in ['summary','charge_preview','create_charge']]}]}
""")
    processes = []
    try:
        with (OUT/'pige-assistant-server.log').open('w') as logs, (OUT/'fixture-core.log').open('w') as core_logs:
            def serve(module, cwd, settings, portno, output, python=sys.executable):
                process = subprocess.Popen([python, '-m', 'uvicorn', module, '--host', '127.0.0.1', '--port', str(portno)],
                                           cwd=cwd, env=settings, stdout=output, stderr=output)
                processes.append(process)
                return process
            pige = serve('fixture_pige:app', temporary, env, port, logs)
            client = httpx.Client(base_url=url, trust_env=False)
            ready(client, '/health/ready', pige)
            setup = client.post('/api/v1/setup', headers={'X-Setup-Token': env['SETUP_TOKEN']}, json={
                'admin_name': 'Operador fictício', 'admin_email': ADMIN, 'admin_password': PASSWORD,
                'company_name': 'Mantenedora de laboratório', 'school_name': 'Instituição fictícia', 'academic_year': 2027})
            setup.raise_for_status()
            login = client.post('/api/v1/auth/login', json={'email': ADMIN, 'password': PASSWORD}).json()
            headers = {'Authorization': 'Bearer '+login['access_token']}
            school = client.get('/api/v1/schools', headers=headers).json()[0]
            company = school['company_id']
            other = client.post('/api/v1/schools', headers=headers, json={'company_id': company, 'name':'Outra instituição fictícia'})
            other.raise_for_status()
            scope = '/api/v1/schools/'+school['id']
            student = client.post(scope+'/students', headers=headers, json={'person':{'name':'Aluno fictício de laboratório', 'birth_date':'2018-02-15'}})
            student.raise_for_status()
            document = client.post(scope+'/document-types', headers=headers, json={'name':'Comprovante fictício', 'required':True})
            document.raise_for_status()
            def post(path, payload):
                response = client.post(scope+path, headers=headers, json=payload)
                response.raise_for_status()
                return response.json()
            guardian = post('/persons', {'name':'Responsável fictício', 'is_guardian':True})
            post('/students/'+student.json()['id']+'/guardians', {'person_id':guardian['id'],'legal':True,'financial':True})
            unit = post('/units', {'name':'Unidade fictícia'})
            years = client.get(scope+'/academic-years', headers=headers).json()
            year = next(row for row in years if row['name'] == '2027')
            grade = post('/grades', {'name':'Turma fictícia'})
            shift = post('/shifts', {'name':'Matutino'})
            group = post('/class-groups', {'name':'Turma 1','unit_id':unit['id'],'academic_year_id':year['id'],
                'grade_id':grade['id'],'shift_id':shift['id'],'capacity':10})
            enrollment = post('/enrollments', {'student_id':student.json()['id'],'class_group_id':group['id'],'enrolled_on':'2027-01-01'})
            helper = """
import json, os
from app.assistant_core import PRIVATE_ORIGIN, aliases, credentials
from app.assistant_core_admin import provision
from app.assistant_core_models import AssistantCoreInstallation
from app.db import SessionLocal
with SessionLocal.begin() as db:
    provision(db,'private',PRIVATE_ORIGIN,os.environ['CORE_TEST_SECRET'])
    db.flush()
    _,key=credentials(db.get(AssistantCoreInstallation,1))
    tenant,subject=aliases(key,os.environ['TEST_SCHOOL'],os.environ['TEST_USER'])
    print(tenant)
"""
            tenant = subprocess.check_output([sys.executable, '-c', helper],
                env={**env,'CORE_TEST_SECRET':SECRET,'TEST_SCHOOL':school['id'],'TEST_USER':login['user']['id']}, text=True).strip()
            if core_src := os.environ.get('PIGE_TEST_CORE_CHECKOUT'):
                core_config=json.dumps({'pige':{'secret_env':'CORE_HOST_PIGE_SECRET','tenants':{
                    tenant:{'admin':['catalog','action:summary','action:charge_preview','action:create_charge']},
                }}})
                second = serve('core.main:app', core_src, {**env, 'PYTHONPATH':core_src,'CORE_MODE':'locked','CORE_KNOWLEDGE_PROVIDER':'local','CORE_STATE_FILE':str(temporary/'core.sqlite'),
                    'CORE_HOST_PIGE_SECRET':SECRET,'CORE_HOSTS_JSON':core_config}, core_port, core_logs,
                    python=os.environ.get('ASSISTANT_TEST_CORE_PYTHON', sys.executable))
            else:
                second = serve('fixture_core:app', temporary, {**env,'CORE_TEST_SECRET':SECRET}, core_port, core_logs)
            ready(client, core_url+'/health/live', second)
            if options.http_only:
                h = {**headers, 'X-CSRF-Protection':'1', 'Origin':url}
                enabled = client.put(scope+'/assistant/settings', headers=h, json={'enabled':True, 'version':0})
                enabled.raise_for_status()
                def assistant(path, payload):
                    response = client.post(scope+'/assistant/'+path, headers=h, json=payload)
                    assert response.status_code == 200, response.text
                    return response.json()
                assert assistant('summary', {})['source'] == 'pige360'
                op = assistant('operations/create-charge/preview', {'enrollment_id':enrollment['id'],
                    'amount':'150.00','due_on':'2027-03-15','description':'Mensalidade de laboratório',
                    'collection_mode':'manual','client_key':'http-interop-charge'})
                assert op['status'] == 'pending'
                assert client.get(scope+'/bank-charges',headers=headers).json()['total'] == 0
                confirmation = {'preview_hash':op['preview_hash'], 'confirm':True}
                first = assistant('operations/'+op['id']+'/confirm', confirmation)
                second_result = assistant('operations/'+op['id']+'/confirm', confirmation)
                assert first['status'] == 'confirmed' and first['result'] == second_result['result']
                assert client.get(scope+'/bank-charges',headers=headers).json()['total'] == 1
                print('HTTP real Core/PIGE: resumo, prévia sem efeito, confirmação nativa e repetição sem duplicidade OK.')
                raise SystemExit(0)
            socket_failures = []
            browser_errors = []
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
                page = browser.new_page(viewport={'width':1366,'height':860}, locale='pt-BR')
                page.on('request', lambda req: socket_failures.append(req.url) if req.url.startswith(core_url) else None)
                page.on('pageerror', lambda error: browser_errors.append(str(error)))
                page.goto(url)
                page.get_by_label('E-mail',exact=True).fill(ADMIN)
                page.get_by_label('Senha',exact=True).fill(PASSWORD)
                page.get_by_role('button',name='Entrar na aplicação').click()
                expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
                expect(page.get_by_label('Selecionar escola')).to_have_value(school['id'])
                launcher = page.get_by_role('button',name='Abrir assistente',exact=True)
                expect(launcher).to_have_count(1)
                expect(launcher).to_be_visible()
                page.get_by_role('button',name='Administração do sistema',exact=True).click()
                page.get_by_role('link',name='Assistente · IA',exact=True).click()
                page.get_by_text('Compatibilidade da integração v1',exact=True).click()
                expect(page.get_by_role('heading',name='Assistente · IA',exact=True,level=1)).to_be_visible()
                expect(page.get_by_role('region',name='Configurações do assistente',exact=True)).to_be_visible()
                expect(page.get_by_role('button',name='Consultar ações liberadas')).to_have_count(0)
                page.get_by_role('button',name='Habilitar nesta escola').click()
                expect(launcher).to_have_count(1)
                expect(launcher).to_be_visible()
                page.get_by_role('button',name='Consultar ações liberadas').click()
                expect(page.get_by_role('heading',name='Matrículas e documentos')).to_be_visible()
                page.get_by_role('button',name='Consultar resumo',exact=True).click()
                expect(page.get_by_text('Alunos com pendências',exact=True)).to_be_visible()
                expect(page.get_by_text('Aluno fictício de laboratório',exact=True)).to_have_count(0)
                page.get_by_label('Valor fictício (R$)').fill('135,50')
                page.get_by_label('Vencimento',exact=True).fill('2027-02-15')
                page.get_by_role('button',name='Simular',exact=True).click()
                expect(page.get_by_text('Nada foi enviado ou emitido.',exact=False)).to_be_visible()
                page.get_by_label('Buscar matrícula', exact=True).fill('Aluno fictício')
                page.get_by_role('button',name='Buscar matrículas',exact=True).click()
                page.get_by_label('Matrícula',exact=True).select_option(enrollment['id'])
                page.get_by_label('Descrição',exact=True).fill('Mensalidade do laboratório')
                page.get_by_label('Valor por parcela (R$)',exact=True).fill('150,00')
                page.get_by_label('Primeiro vencimento',exact=True).fill('2027-03-15')
                page.get_by_role('button',name='Avançar para conferência',exact=True).click()
                expect(page.get_by_role('button',name='Confirmar cobrança',exact=True)).to_be_visible()
                page.get_by_role('button',name='Confirmar cobrança',exact=True).click()
                expect(page.get_by_text('Cobranças internas registradas.',exact=False)).to_be_visible()
                recorded=client.get(scope+'/bank-charges',headers=headers).json()
                assert recorded['total']==1,recorded
                page.screenshot(path=OUT/'assistant-core-desktop.png')
                page.set_viewport_size({'width':390,'height':844})
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
                page.get_by_text('Nada foi enviado ou emitido.',exact=False).scroll_into_view_if_needed()
                page.screenshot(path=OUT/'assistant-core-mobile.png')
                page.get_by_label('Selecionar escola').select_option(other.json()['id'])
                page.get_by_role('dialog',name='Trocar de escola?').get_by_role('button',name='Trocar de escola',exact=True).click()
                # A troca passa pela guia inicial antes de reabrir a guia do assistente.
                # O botão móvel pertence à barra da guia ativa.
                expect(page.get_by_role('heading',name='Assistente · IA',exact=True,level=1)).to_be_visible()
                expect(page.get_by_label('Selecionar escola')).to_have_value(other.json()['id'])
                expect(launcher).to_have_count(1)
                expect(launcher).to_be_visible()
                expect(launcher).to_be_enabled()
                expect(page.locator('.topbar .assistant-launch')).to_be_in_viewport()
                launcher.click()
                chat = page.get_by_role('region',name='Conversa com o assistente',exact=True)
                expect(chat).to_be_visible()
                expect(chat.get_by_label('Mensagem para o assistente')).to_be_visible()
                expect(page.get_by_text('Nada foi enviado ou emitido.',exact=False)).to_have_count(0)
                page.keyboard.press('Escape')
                expect(chat).not_to_be_visible()
                assert not socket_failures and not browser_errors,(socket_failures,browser_errors)
                browser.close()
                print('Gestor: opt-in, avatar, catálogo via servidor, resumo sem PII, cobrança interna confirmada, prévia local e troca de escola OK.')
    finally:
        for proc in reversed(processes):
            proc.terminate()
            proc.wait(timeout=15)
