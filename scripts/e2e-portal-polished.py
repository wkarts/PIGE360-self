#!/usr/bin/env python3
"""Portal/Secretaria reais em Chromium; PIGE_UI_BRIDGE=1 registra limitação HTTP explicitamente."""
import base64, json, os, re, shutil, socket, sqlite3, subprocess, sys, tempfile, time
from pathlib import Path
from contextlib import contextmanager
import httpx
import reportlab
from pypdf import PdfReader
from playwright.sync_api import sync_playwright, expect
from datetime import date, timedelta
from qa.about_system import check_about_system, check_login_without_credits
from qa.portal_access import accept_local_access_link, check_sogo_frame, check_teacher_layout, link_test_mailbox, start_sogo_fixture
from qa.portal_protocols import check_portal_protocols
ROOT=Path(__file__).resolve().parents[1]
OUT=Path(os.getenv('PIGE_E2E_EVIDENCE_DIR',str(ROOT/'evidence/qa/online')));OUT.mkdir(parents=True,exist_ok=True)
TEMP=Path(tempfile.mkdtemp(prefix='pige-online-e2e-'))
shutil.copytree(ROOT/'frontend/dist',TEMP/'frontend')
def free_port():
    with socket.socket() as sock:sock.bind(('127.0.0.1',0));return sock.getsockname()[1]
port,website_port,portal_port=(free_port() for _ in range(3))
URL=f'http://127.0.0.1:{port}';WEBSITE_URL=f'http://127.0.0.1:{website_port}';PORTAL_URL=f'http://127.0.0.1:{portal_port}'
password='Synthetic-Only-Password-2026!';website_token='synthetic-website-service-token-0123456789';portal_token='synthetic-portal-service-token-0123456789'
teacher_port=free_port()
TEACHER_URL=f'http://localhost:{teacher_port}'
env={**os.environ,'TEACHER_PORTAL_PUBLIC_URL':TEACHER_URL,'PYTHONPATH':str(ROOT/'backend'),'DATABASE_URL':'sqlite:///'+str(TEMP/'e2e.db'),'ALLOW_SQLITE':'true','APP_ENV':'test','APP_URL':URL,'PORTAL_PUBLIC_URL':PORTAL_URL,'PORTAL_INTERNAL_TOKEN':portal_token,'WEBSITE_INTERNAL_TOKEN':website_token,'ALLOWED_HOSTS':'127.0.0.1,localhost','APP_SECRET_KEY':'test-only-online-secret-key-01234567890123456789','SETUP_TOKEN':'test-only-online-setup-token-0123456789','STORAGE_PATH':str(TEMP/'files'),'FRONTEND_PATH':str(TEMP/'frontend'),'COOKIE_SECURE':'false','INTEGRATION_ENCRYPTION_KEY':base64.urlsafe_b64encode(b'0'*32).decode(),'CONNECT_ALLOWED_HOSTS':'connect.example.test'}
sogo_fixture=start_sogo_fixture()
env['SOGO_UPSTREAM_URL']=f'http://127.0.0.1:{sogo_fixture.server_port}'
subprocess.run([sys.executable,'-m','alembic','upgrade','head'],cwd=ROOT/'backend',env=env,check=True)
log=(OUT/'server.log').open('w');proc=subprocess.Popen([sys.executable,'-m','uvicorn','app.main:app','--host','127.0.0.1','--port',str(port)],cwd=ROOT/'backend',env=env,stdout=log,stderr=log)
checks=[];errors=[];responsive={};bridge=os.getenv('PIGE_UI_BRIDGE')=='1';page=None;website_proc=None;portal_proc=None;teacher_proc=None;website_log=None;portal_log=None

def record(msg):checks.append(msg);print('PASS:',msg,flush=True)
@contextmanager
def capture_browser_failure():
    # Runs before sync_playwright exits: the active page is still available.
    try:
        yield
    except Exception:
        if page:
            try:
                print('Estado de foco/menu:',page.evaluate('''() => {
                  const active=document.activeElement,nav=document.getElementById('family-navigation');
                  const style=nav&&getComputedStyle(nav);
                  return {active:active&&{tag:active.tagName,id:active.id,role:active.getAttribute('role'),label:active.getAttribute('aria-label')},
                    navigation:nav&&{className:nav.className,visibility:style.visibility,transform:style.transform,transition:style.transition},
                    mainInert:document.querySelector('.family-main')?.inert,viewport:innerWidth};
                }'''),flush=True)
            except Exception as diagnostic: print('Não foi possível ler o foco:',diagnostic,flush=True)
            try: print('Página ativa:',page.url,'\n',page.locator('body').inner_text()[-8000:],flush=True)
            except Exception as diagnostic: print('Não foi possível ler a página:',diagnostic,flush=True)
            try: page.screenshot(path=str(OUT/'failure.png'),full_page=True)
            except Exception as diagnostic: print('Não foi possível capturar a página:',diagnostic,flush=True)
        raise

try:
    client=httpx.Client(base_url=URL,timeout=30)
    for _ in range(60):
        try:
            if client.get('/health/ready').status_code==200:break
        except httpx.HTTPError:pass
        time.sleep(.1)
    website_env={**env,'PORT':str(website_port),'PIGE_INTERNAL_URL':URL,'WEBSITE_SCHOOL_ID':'','WEBSITE_INTERNAL_TOKEN':website_token}
    portal_env={**env,'PORT':str(portal_port),'PIGE_INTERNAL_URL':URL,'PORTAL_PUBLIC_URL':PORTAL_URL,'PORTAL_INTERNAL_TOKEN':portal_token}
    website_log=(OUT/'website.log').open('w');portal_log=(OUT/'portal.log').open('w')
    website_proc=subprocess.Popen([sys.executable,'server.py'],cwd=ROOT/'services/website',env=website_env,stdout=website_log,stderr=website_log)
    portal_proc=subprocess.Popen([sys.executable,'server.py'],cwd=ROOT/'services/portal',env=portal_env,stdout=portal_log,stderr=portal_log)
    teacher_env={**portal_env,'PORT':str(teacher_port),'PORTAL_SURFACE':'teacher','PORTAL_PUBLIC_URL':TEACHER_URL,'FAMILY_PORTAL_PUBLIC_URL':PORTAL_URL}
    teacher_proc=subprocess.Popen([sys.executable,'server.py'],cwd=ROOT/'services/portal',env=teacher_env,stdout=portal_log,stderr=portal_log)
    for _ in range(80):
        try:
            if httpx.get(WEBSITE_URL+'/health/ready',timeout=1).status_code==200 and httpx.get(PORTAL_URL+'/health/ready',timeout=1).status_code==200:break
        except httpx.HTTPError:pass
        time.sleep(.1)
    else:raise AssertionError('Serviços separados de website/portal não ficaram prontos')
    assert httpx.get(TEACHER_URL+'/api/v1/family/context').status_code==404
    assert httpx.get(TEACHER_URL+'/family.html').status_code==404
    teacher_guide = httpx.get(TEACHER_URL + '/guia/professor.webp')
    assert teacher_guide.status_code == 200 and teacher_guide.headers['content-type'].startswith('image/webp')
    assert teacher_guide.content[8:12] == b'WEBP'
    assert httpx.get(PORTAL_URL+'/professor').status_code==404
    for origin, old, clean in [(PORTAL_URL, '/online.html', '/online'),(PORTAL_URL, '/family.html', '/family'),
                               (PORTAL_URL, '/first-access.html', '/first-access'),(TEACHER_URL, '/professor.html', '/')]:
        redirect = httpx.get(origin + old + '?x=1')
        assert redirect.status_code == 302 and redirect.headers['location'] == clean + '?x=1'
    record('Website e portal separados prontos contra a API interna de teste')
    r=client.post('/api/v1/setup',headers={'X-Setup-Token':env['SETUP_TOKEN']},json={'admin_name':'Secretaria — Teste','admin_email':'secretaria@example.com','admin_password':password,'company_name':'Mantenedora Exemplo — Teste','school_name':'Escola Exemplo — Dados de Teste','academic_year':2027});assert r.status_code==201,r.text
    r=client.post('/api/v1/auth/login',json={'email':'secretaria@example.com','password':password});headers={'Authorization':'Bearer '+r.json()['access_token']}
    school=client.get('/api/v1/schools',headers=headers).json()[0];base='/api/v1/schools/'+school['id']
    identity=client.get('/api/v1/institution/identity').json()
    branding={key:identity[key] for key in ('version','display_name','short_name','primary_color','secondary_color')}
    branding.update(font_family='custom',font_license_confirmed=True)
    font=(Path(reportlab.__file__).parent/'fonts/Vera.ttf').read_bytes()
    client.put('/api/v1/institution/identity',headers=headers,data={'payload':json.dumps(branding)},
               files={'font':('teste.ttf',font,'font/ttf')}).raise_for_status()

    def verify_dashboard(page, surface):
        page.locator('.welcome-card').wait_for()
        for selector in ['h1','aside :is(nav button,nav a)','.work-tab [role=tab]','.stat-card','.welcome-card h2']:
            assert page.locator(selector).first.evaluate("""async el=>{
                await document.fonts.ready;
                return getComputedStyle(el).fontFamily.includes('InstitutionFont')
                    && [...document.fonts].some(face=>face.family==='InstitutionFont' && face.status==='loaded');
            }"""), (surface,selector)
        overview = page.get_by_role('tab', name='Visão geral', exact=True)
        expect(overview.locator('svg use')).to_have_attribute('href', '/ui-icons.svg#dashboard')
        assert page.locator('aside :is(.sidebar-brand, .family-sidebar-brand)').evaluate("el => getComputedStyle(el).borderBottomWidth") == '0px'
        page.screenshot(path=str(OUT/f'painel-{surface}.png'))
        check_about_system(page, surface, OUT)
        record(f'Sobre o sistema em {surface} com contatos, teclado e logo local a 1440, 390 e 320 px.')

    site_config={'enabled':True,'theme':'campus','headline':'Site da Escola Exemplo','introduction':'Conteúdo de teste por domínio.',
        'about':'A publicação usa somente dados fictícios.','public_url':'https://site.example.test','portal_url':'https://portal.example.test/online.html'}
    response=client.put(base+'/website',headers=headers,json=site_config);assert response.status_code==200,response.text
    site=httpx.get(WEBSITE_URL,headers={'Host':'site.example.test'},timeout=15)
    assert site.status_code==200,site.text
    assert 'Site da Escola Exemplo' in site.text
    record('Site separado resolve a escola pelo domínio e renderiza a publicação configurada')
    # A prévia do Gestor serve as imagens diretamente. O site independente usa o proxy.
    with httpx.Client(base_url=WEBSITE_URL,headers={'Host':'site.example.test'},timeout=15) as public:
        for photo in (ROOT/'backend/app/site_model_assets').glob('*.jpg'):
            image=public.get('/api/v1/public/website-model-assets/'+photo.name)
            assert image.status_code==200 and image.content==photo.read_bytes(),photo.name
        logo=public.get('/api/v1/public/website/credits/wwsoftwares.webp')
        assert logo.status_code==200 and logo.content==(ROOT/'backend/app/credits/wwsoftwares.webp').read_bytes()
        assert public.get('/api/v1/public/website/credits/contact.json').status_code==404
    record('Publicador entrega todas as fotos do catálogo e a marca dos créditos sem expor o arquivo de configuração')
    unknown_site=httpx.get(WEBSITE_URL,headers={'Host':'nao-configurado.example.test'},timeout=15)
    assert unknown_site.status_code==404,unknown_site.text
    assert 'high load' not in unknown_site.text.lower()
    record('Domínio sem publicação retorna diagnóstico 404, sem mascarar como sobrecarga')
    def post(path,data):
        r=client.post(base+path,headers=headers,json=data);assert r.is_success,r.text;return r.json()
    unit=post('/units',{'name':'Unidade Centro — Teste'});year=client.get(base+'/academic-years',headers=headers).json()[0]
    grade=post('/grades',{'name':'3º Ano'});shift=post('/shifts',{'name':'Matutino'});group=post('/class-groups',{'name':'3º Ano A','unit_id':unit['id'],'academic_year_id':year['id'],'grade_id':grade['id'],'shift_id':shift['id'],'capacity':30})
    doc=post('/document-types',{'name':'Certidão de nascimento','required':True})
    campaign=post('/admission-campaigns',{'slug':'matriculas-2027-teste','title':'Matrículas 2027 — Dados de Teste','class_group_ids':[group['id']],'opens_on':str(date.today()-timedelta(days=1)),'closes_on':str(date.today()+timedelta(days=120)),'active':True,'require_verified_contact':False,'require_documents':True,'instructions':'Preencha os dados e envie os documentos. A Secretaria acompanhará cada etapa. Este processo utiliza exclusivamente dados fictícios para teste.','privacy_notice':'AMBIENTE DE TESTE. Dados fictícios utilizados para verificar cadastro, documentos e matrícula. Não inserir dados reais. A instituição responsável deve publicar seu aviso de privacidade antes do uso em produção.'})
    def operator(role, person_id=None):
        data = {'name': 'Operador ' + role, 'email': role+'@example.com', 'role': role,
                'school_ids': [school['id']], 'password': password, 'person_id': person_id}
        response = client.post('/api/v1/users', headers=headers, json=data)
        assert response.status_code == 201, response.text
        return response.json()

    def login_page(page, email):
        page.goto(URL)
        page.get_by_label('E-mail', exact=True).fill(email)
        page.get_by_label('Senha', exact=True).fill(password)
        page.get_by_role('button', name='Entrar na aplicação').click()

    operator('secretary')
    operator('finance')
    operator('direction')
    operator('coordination')
    teacher_profile = post('/teachers', {'person': {'name': 'Docente de Matemática'}})
    teacher = operator('teacher', teacher_profile['person']['id'])
    response = client.put(base + '/mailcow/config', headers=headers, json={
        'enabled':True, 'base_url':'https://mail.example.test', 'domain':'example.com',
        'api_key':'synthetic-mailcow-key-for-local-portals'
    })
    assert response.status_code == 200, response.text
    link_test_mailbox(client, base, headers, teacher['id'], 'professor-teste', TEMP/'e2e.db')
    for origin, email in [(PORTAL_URL, teacher['email']), (PORTAL_URL, 'secretaria@example.com'), (TEACHER_URL, 'secretaria@example.com')]:
        denied = httpx.post(origin+'/api/v1/auth/login', json={'email':email,'password':password},
                            headers={'Origin':origin,'X-CSRF-Protection':'1'})
        assert denied.status_code == 403 and 'access_token' not in denied.json() and not denied.cookies
    for origin, paths in [(PORTAL_URL, ['/professor.html','/teacher.js','/api/v1/teacher/schools','/index.html']),
                          (TEACHER_URL, ['/family.html','/online.html','/family.js','/api/v1/family/context','/index.html'])]:
        for path in paths:
            assert httpx.get(origin+path).status_code == 404, path
    record('Perfis e superfícies isolados: páginas, APIs e emissão de sessão conferidas em origens distintas.')
    with sync_playwright() as pw, capture_browser_failure():
        binary=os.getenv('CHROMIUM_PATH') or (None if Path(pw.chromium.executable_path).exists() else shutil.which('chromium'))
        browser=pw.chromium.launch(headless=True,**({'executable_path':binary} if binary else {}),args=['--no-sandbox'])
        hub='https://atendimento.example.test'
        config={'enabled':True,'base_url':hub,'token':'canal-ficticio-portal','position':'right',
                'widget_type':'standard','launcher_title':'Secretaria','enabled_areas':['login','teacher_portal']}
        enabled=client.put(base+'/support-hub',headers=headers,json=config)
        assert enabled.status_code==200, enabled.text
        sdk="""window.hubSDK={run(options){
            if(options.websiteToken!=='canal-ficticio-portal'||options.baseUrl!=='https://atendimento.example.test')return;
            const button=document.createElement('button');button.textContent=window.hubSettings.launcherTitle;
            button.id='hub-bubble-holder';window.$hub={hasLoaded:true};
            document.body.append(button);
            window.dispatchEvent(new CustomEvent('hub:ready'));
        },destroy(){
            document.getElementById('hub-bubble-holder')?.remove();delete window.$hub;
        }};"""
        for origin in (PORTAL_URL,TEACHER_URL):
            probe=browser.new_page()
            probe.route(hub+'/packs/js/sdk.js?*',lambda route:route.fulfill(content_type='application/javascript',body=sdk))
            probe.goto(origin)
            widget=probe.get_by_role('button',name='Secretaria',exact=True)
            expect(widget).to_be_visible()
            expect(probe.locator('[data-pige-support-frame]')).to_have_count(0)
            assert widget.evaluate('element=>element.parentElement===document.body')
            if origin==TEACHER_URL:
                probe.get_by_label('E-mail',exact=True).fill(teacher['email'])
                probe.get_by_label('Senha',exact=True).fill(password)
                with probe.expect_response(lambda r:'/support-widget?area=teacher_portal' in r.url and r.ok):
                    probe.get_by_role('button',name='Entrar como professor').click()
                expect(widget).to_be_visible()
            probe.close()
        assert httpx.get(PORTAL_URL+base+'/support-widget?area=teacher_portal').status_code==404
        assert httpx.get(TEACHER_URL+base+'/support-widget?area=guardian_portal').status_code==404
        config.update(enabled=False,version=enabled.json()['version'],token='')
        assert client.put(base+'/support-hub',headers=headers,json=config).status_code==200
        record('Hub parametrizado nos dois serviços de portal, com CSP real e permissões de área')
        parentContext=browser.new_context(viewport={'width':1366,'height':950},locale='pt-BR',accept_downloads=True)
        parent=parentContext.new_page();parent.set_default_timeout(8000);parent.on('pageerror',lambda e:errors.append('portal: '+str(e)));page=parent
        if bridge:
            from ui_bridge import install
            parent_http=install(parent,ROOT,URL,OUT,entry='portal')
        else:parent.goto(URL+'/online.html?campaign='+campaign['slug'])
        expect(parent.get_by_role('heading',name=re.compile('O próximo passo'))).to_be_visible()
        parent.get_by_role('button',name='Criar minha conta',exact=True).click()
        for label,value in [('Seu nome completo','Mariana Almeida — Teste'),('Seu e-mail','familia@example.com'),('Crie uma senha (12 caracteres ou mais)',password),('Seu CPF (opcional neste momento)','52998224725'),('WhatsApp / telefone com DDD','75999990000'),('Endereço completo','Endereço fictício para teste')]:parent.get_by_label(label,exact=True).fill(value)
        parent.get_by_label('Li o aviso de privacidade deste processo',exact=False).check();parent.get_by_label('Desejo receber avisos deste processo',exact=False).check();parent.get_by_role('button',name='Criar conta e continuar').click()
        expect(parent.get_by_role('heading',name='Minhas inscrições')).to_be_visible();record('Responsável cria conta no portal, sem usuário administrativo')
        parent.get_by_role('button',name='Nova pré-matrícula',exact=True).click()
        parent.get_by_label('Nome completo do aluno *',exact=True).fill('Lucas Almeida — Teste')
        parent.get_by_label('Data de nascimento *',exact=True).fill('2018-05-15')
        parent.screenshot(path=str(OUT/'00-cadastro-aluno.png'),full_page=True)
        parent.get_by_role('button',name='Continuar',exact=True).click()
        parent.get_by_label('Turma pretendida *').select_option(group['id'])
        parent.get_by_label('Seu vínculo com o aluno *',exact=True).fill('Mãe')
        parent.get_by_label('Endereço do aluno',exact=True).fill('Endereço fictício')
        parent.get_by_role('button',name='Continuar',exact=True).click()
        # A ficha complementar possui sua própria revisão dentro de <details>.
        expect(parent.locator('form.x-form > dl.portal-review')).to_contain_text('Lucas Almeida — Teste')
        parent.screenshot(path=str(OUT/'00-revisao-cadastro.png'),full_page=True)
        parent.get_by_role('button',name='Salvar e enviar documentos',exact=True).click()
        expect(parent.get_by_role('heading',name='Lucas Almeida — Teste')).to_be_visible();record('Autocadastro do aluno e escolha da oferta persistidos')
        parent.locator('input[type=file]').set_input_files(str(ROOT/'frontend/public/icons/icon-192.png'));parent.get_by_role('button',name='Enviar documento manualmente',exact=True).click()
        expect(parent.get_by_text('icon-192.png',exact=True)).to_be_visible();record('Upload documental privado pelo responsável')
        parent.get_by_label('Li o aviso de privacidade e confirmo',exact=False).check();parent.get_by_label('Declaro ser responsável legal',exact=False).check();parent.get_by_role('button',name='Enviar pré-matrícula',exact=True).click()
        expect(parent.get_by_text('Inscrição enviada. Acompanhe a análise nesta página.',exact=True)).to_be_visible();record('Aceites explícitos e envio de pré-matrícula pela interface')
        parent.evaluate('window.scrollTo(0,0)');parent.wait_for_timeout(120);parent.screenshot(path=str(OUT/'01-portal-inscricao-desktop.png'),full_page=True)
        parent.set_viewport_size({'width':390,'height':844});parent.wait_for_timeout(120)
        assert parent.evaluate('document.documentElement.scrollWidth<=innerWidth');parent.evaluate('window.scrollTo(0,0)');parent.wait_for_timeout(120);parent.screenshot(path=str(OUT/'02-portal-inscricao-mobile.png'),full_page=True);record('Portal responsivo a 390px, sem rolagem horizontal')
        parent.set_viewport_size({'width':1366,'height':950})
        adminContext=browser.new_context(viewport={'width':1440,'height':1000},locale='pt-BR',accept_downloads=True)
        admin=adminContext.new_page();admin.set_default_timeout(8000);admin.on('pageerror',lambda e:errors.append('admin: '+str(e)));page=admin
        if bridge:admin_http=install(admin,ROOT,URL,OUT)
        else:admin.goto(URL)
        expect(admin.get_by_role('button', name='Entrar na aplicação')).to_be_visible()
        check_login_without_credits(admin)
        admin.get_by_label('E-mail',exact=True).fill('secretary@example.com');admin.get_by_label('Senha',exact=True).fill(password);admin.get_by_role('button',name='Entrar na aplicação').click()
        expect(admin.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
        admin.locator('aside').get_by_role('link',name='Inscrições online',exact=False).click()
        expect(admin.get_by_role('button',name='Processos e link público')).to_be_visible();expect(admin.locator('.x-record',has_text='Lucas Almeida — Teste')).to_be_visible();record('Fila administrativa exibe a inscrição enviada no portal')
        admin.locator('.x-record',has_text='Lucas Almeida — Teste').click()
        expect(admin.get_by_role('heading',name='Lucas Almeida — Teste')).to_be_visible()
        admin.get_by_label('Justificativa / parecer para a próxima ação').fill('Envie uma imagem legível da certidão.')
        with admin.expect_response(lambda r: r.url.endswith('/review') and r.ok):
            admin.get_by_role('button',name='Rejeitar',exact=True).click()
        admin.get_by_label('Movimentar análise').select_option('request_changes')
        with admin.expect_response(lambda r: r.url.endswith('/actions') and r.status == 200):
            admin.get_by_role('button', name='Aplicar com justificativa').click()
        parent.reload()
        parent.locator('.x-record',has_text='Lucas Almeida — Teste').click()
        parent.locator('input[type=file]').set_input_files(str(ROOT/'frontend/public/icons/icon-192.png'))
        parent.get_by_role('button',name='Enviar documento manualmente',exact=True).click()
        parent.get_by_label('Li o aviso de privacidade e confirmo',exact=False).check()
        parent.get_by_label('Declaro ser responsável legal',exact=False).check()
        parent.get_by_role('button',name='Enviar pré-matrícula',exact=True).click()
        expect(parent.get_by_text('Inscrição enviada. Acompanhe a análise nesta página.',exact=True)).to_be_visible()
        admin.get_by_role('button',name='Atualizar verificações').click()
        record('Secretaria solicita correção e família reenvia o anexo na mesma inscrição.')
        admin.get_by_label('Justificativa / parecer para a próxima ação').fill('Documento sintético conferido no teste de integração.')
        admin.get_by_role('button',name='Validar',exact=True).click();expect(admin.get_by_text('Validado',exact=False).first).to_be_visible();record('Documento do portal validado pela Secretaria')
        admin.get_by_label('Justificativa / parecer para a próxima ação').fill('Identidade, documentação e vínculo conferidos para teste.')
        admin.get_by_label('Conferi a identidade, os documentos',exact=False).check();admin.get_by_role('button',name='Aprovar e criar matrícula em preparação').click()
        expect(admin.get_by_text('Inscrição aprovada; matrícula criada como rascunho.',exact=False)).to_be_visible();record('Aprovação cria aluno, responsável e matrícula sem duplicação')
        admin.evaluate('window.scrollTo(0,0)');admin.wait_for_timeout(120);admin.screenshot(path=str(OUT/'03-secretaria-analise.png'),full_page=True)
        expect(admin.get_by_role('heading',name='Efetivação da matrícula',exact=True)).to_be_visible()
        admin.get_by_role('button',name='2 · Documentos',exact=True).click()
        admin.get_by_role('button',name='Continuar para efetivação',exact=True).click()
        admin.get_by_role('button',name='Usar parecer de conferência').click()
        expect(admin.get_by_label('Parecer para a efetivação',exact=True)).to_have_value('Conferi os requisitos da inscrição e autorizo a efetivação na turma selecionada.')
        admin.get_by_role('button',name='Efetivar matrícula e emitir comprovante').click()
        expect(admin.get_by_text('Matrícula efetivada. Comprovante disponível no portal do responsável.',exact=True)).to_be_visible();record('Efetivação da matrícula e emissão persistida do comprovante')
        parent.reload()
        parent.locator('.x-record', has_text='Lucas Almeida — Teste').click()
        expect(parent.get_by_text('Inscrição efetivada', exact=True)).to_be_visible()
        expect(parent.get_by_text('Situação acadêmica atual: Ativa', exact=False)).to_be_visible()
        if bridge:
            parent.get_by_role('button',name='Baixar documento escolar').click();parent.wait_for_function("window.__downloads.includes('comprovante-matricula.pdf')")
        else:
            with parent.expect_download() as down:parent.get_by_role('button',name='Baixar documento escolar').click()
            down.value.save_as(str(OUT/'comprovante-matricula.pdf'))
        record('Responsável consulta a matrícula efetivada e baixa o documento autorizado')
        parent.evaluate('window.scrollTo(0,0)');parent.wait_for_timeout(120);parent.screenshot(path=str(OUT/'04-portal-matricula-concluida.png'),full_page=True)
        # Dados pedagógicos sintéticos são publicados pelo mesmo fluxo HTTP da escola.
        admission=client.get(base+'/admissions',headers=headers).json()['items'][0]
        enrollment_id=admission['enrollment_id'];student_id=admission['student_id']
        enrollment_response=client.get(base+'/enrollments',headers=headers,params={'student_id':student_id}).json()
        assert enrollment_response['total']==1
        active=enrollment_response['items'][0]
        assert (active['id'], active['status'], active['class_group_id'])==(enrollment_id,'active',group['id'])
        admin.locator('aside a[href="#/enrollments"]').click()
        row=admin.get_by_role('row').filter(has_text=active['number'])
        expect(row).to_contain_text(group['name'])
        expect(row.get_by_text('Ativa',exact=True)).to_be_visible()
        record('Secretaria e família conferem a situação acadêmica ativa após a efetivação da inscrição.')
        period=post('/academic-periods',{'academic_year_id':year['id'],'name':'1º Bimestre','starts_on':'2027-01-01','ends_on':'2027-04-30','order_index':1})
        component=post('/curriculum-components',{'name':'Matemática'})
        coordinator = browser.new_page(viewport={'width':1440,'height':1000}, locale='pt-BR')
        coordinator.set_default_timeout(8000)
        coordinator.on('pageerror', lambda error: errors.append('coordenação: '+str(error)))
        page = coordinator
        login_page(coordinator, 'coordination@example.com')
        coordinator.locator('aside a[href="#/diary"]').click()
        workspace = coordinator.locator('.diary-workspace')
        workspace.get_by_role('button', name='Configuração', exact=True).click()
        opening = workspace.locator('section.x-card').filter(has=coordinator.get_by_role('heading', name='Abrir diário ou vincular professor'))
        opening.get_by_role('combobox', name=re.compile('^Turma')).select_option(group['id'])
        opening.get_by_role('combobox', name=re.compile('^Componente')).select_option(component['id'])
        opening.get_by_label('Buscar professor por nome ou registro').fill('Docente de Matemática')
        opening.get_by_role('button', name='Pesquisar professores').click()
        opening.get_by_role('combobox', name=re.compile('^Professor cadastrado')).select_option(teacher_profile['person']['id'])
        with coordinator.expect_response(lambda r: r.url.endswith('/teacher-assignments') and r.request.method=='POST') as assigned, \
             coordinator.expect_response(lambda r: r.url.endswith('/diaries') and r.request.method=='POST') as created:
            opening.get_by_role('button', name='Abrir diário', exact=True).click()
        assert assigned.value.status == created.value.status == 201
        diary = created.value.json()
        assert diary['teacher_assignment_id'] == assigned.value.json()['id']
        expect(workspace.get_by_text('Diário aberto.', exact=True)).to_be_visible()
        record('Gestor localiza o docente cadastrado, vincula a turma e o componente e abre o diário pela interface.')
        coordinator.screenshot(path=str(OUT/'diario-vinculado-pela-coordenacao.png'))
        coordinator.close()
        diary_path='/diaries/'+diary['id']
        def put(path,data):
            response=client.put(base+path,headers=headers,json=data);assert response.is_success,response.text;return response.json()
        put(diary_path+'/assessment-rules/'+period['id'],{'method':'arithmetic','scale_max':'10','decimal_places':2,'minimum_score':'6','minimum_attendance_percent':'75','justified_absence_counts_as_present':False,'recovery_mode':'none','concept_scale':[],'required_opinion':False})
        teacher_page = browser.new_page(viewport={'width':1440,'height':1000}, locale='pt-BR')
        teacher_page.on('pageerror',lambda e:errors.append('professor: '+str(e)))
        page = teacher_page
        teacher_page.goto(PORTAL_URL)
        expect(teacher_page.get_by_role('link',name='Portal do Professor')).to_have_count(0)
        teacher_page.goto(TEACHER_URL)
        login_page(teacher_page, teacher['email'])
        teacher_page.wait_for_url(TEACHER_URL+'/**')
        expect(teacher_page.get_by_role('heading',name='Acesso do professor')).to_be_visible()
        check_login_without_credits(teacher_page)
        teacher_page.wait_for_url(TEACHER_URL+'/')
        expect(teacher_page.get_by_role('link',name='Portal do aluno e responsável')).to_have_count(0)
        teacher_page.get_by_label('E-mail',exact=True).fill(teacher['email'])
        teacher_page.get_by_label('Senha',exact=True).fill(password)
        teacher_page.get_by_role('button',name='Entrar como professor').click()
        expect(teacher_page.get_by_role('heading',name='Minhas turmas')).to_be_visible()
        expect(teacher_page.locator('.teacher-overview')).to_contain_text(group['name'])
        # A rota docente passa pelo proxy dedicado e continua restrita à conta e aos locais autorizados.
        supply_path='/api/v1/teacher/schools/'+school['id']+'/supply-requests'
        assert client.get(TEACHER_URL+supply_path).status_code==401
        assert client.get(PORTAL_URL+supply_path).status_code==404
        group_button=teacher_page.get_by_role('button',name='Ensino e aprendizagem',exact=True)
        group_button.click()
        expect(teacher_page.get_by_role('button',name='Lançamento de notas',exact=True)).to_have_count(0)
        group_button.click()
        expect(teacher_page.get_by_role('button',name='Lançamento de notas',exact=True)).to_be_visible()
        verify_dashboard(teacher_page,'professor')
        check_teacher_layout(teacher_page, OUT, responsive)
        record('Portal docente com cabeçalho no topo e conteúdo alinhado a 320, 390 e 1440 px, menu acessível e fechamento confirmado das guias.')
        teacher_nav = teacher_page.locator('#teacher-navigation')
        check_sogo_frame(teacher_page, teacher_nav, TEACHER_URL, school['id'], teacher['id'], sogo_fixture)
        teacher_nav.get_by_role('button', name='Visão geral', exact=True).click()
        record('O professor encaminhado pelo gestor abre seu portal e sua própria caixa pelo proxy SOGo do docente.')
        expect(teacher_page.locator('#teacher-navigation').get_by_role('button',name='Diário de classe',exact=True)).to_be_enabled()
        expect(teacher_page.get_by_role('button',name='Fazer chamada · Matemática')).to_be_visible()
        expect(teacher_page.get_by_role('button',name='Planejar aula · Matemática')).to_be_visible()
        with teacher_page.expect_response(lambda r: r.url.endswith('/diary-entry-fields') and r.request.method=='GET') as composition_request:
            teacher_page.get_by_role('button',name='Abrir diário · Matemática').click()
        composition = composition_request.value
        assert composition.ok, (composition.status, composition.url)
        default_fields = composition.json()['fields']
        assert any(field['id']=='standard-plan-objectives' and field['label']=='Objetivos' for field in default_fields)
        workspace = teacher_page.locator('.diary-workspace')
        workspace.get_by_role('button',name='Planejamento',exact=True).click()
        expect(workspace.get_by_role('heading',name=re.compile('Planejamento curricular ·'))).to_be_visible()
        workspace.get_by_role('textbox',name='Objetivos',exact=True).fill('Comparar operações e justificar resultados.')
        workspace.get_by_role('button',name='Salvar planejamento').click()
        plan_card = workspace.get_by_role('article').filter(has_text='Comparar operações e justificar resultados.')
        expect(plan_card).to_be_visible()
        plan_card.get_by_role('button',name='Editar planejamento').click()
        workspace.get_by_role('combobox',name='Situação do planejamento',exact=True).select_option('published')
        with teacher_page.expect_response(lambda r: '/curriculum-plans/' in r.url and r.request.method=='PATCH') as edited:
            workspace.get_by_role('button',name='Salvar planejamento').click()
        assert edited.value.ok and edited.value.json()['status']=='published'
        workspace.get_by_role('button',name='Diários',exact=True).click()
        lesson = workspace.locator('form').filter(has=teacher_page.get_by_label('Conteúdo ministrado'))
        lesson.get_by_label('Data',exact=True).fill('2027-02-02')
        lesson.get_by_label('Período').select_option(period['id'])
        lesson.get_by_label('Conteúdo ministrado').fill('Registro provisório para revisão docente')
        lesson.get_by_role('button',name='Registrar aula').click()
        workspace.get_by_role('button',name='Editar aula de 02/02/2027',exact=True).click()
        lesson.get_by_label('Conteúdo ministrado').fill('Revisão do registro provisório')
        with teacher_page.expect_response(lambda r: '/lessons/' in r.url and r.request.method=='PATCH') as lesson_change:
            lesson.get_by_role('button',name='Salvar alterações da aula').click()
        assert lesson_change.value.ok and lesson_change.value.json()['content']=='Revisão do registro provisório'
        workspace.get_by_role('button',name='Editar aula de 02/02/2027',exact=True).click()
        lesson.get_by_role('button',name='Remover aula',exact=True).click()
        removal = teacher_page.get_by_role('dialog',name='Remover aula de 02/02/2027?',exact=True)
        removal.get_by_label('Justificativa').fill('Data lançada por engano antes de iniciar a chamada.')
        with teacher_page.expect_response(lambda r: r.url.endswith('/remove') and r.request.method=='POST') as lesson_removed:
            removal.get_by_role('button',name='Confirmar remoção da aula').click()
        assert lesson_removed.value.ok and lesson_removed.value.json()['removed']
        expect(workspace.get_by_role('button',name='Abrir chamada de 02/02/2027',exact=True)).to_have_count(0)
        lesson.get_by_label('Data', exact=True).fill('2027-02-01')
        lesson.get_by_label('Quantidade de aulas').fill('2')
        lesson.get_by_label('Período').select_option(period['id'])
        lesson.get_by_label('Conteúdo ministrado').fill('Operações fundamentais')
        lesson.get_by_role('button', name='Registrar aula').click()
        attendance_button = workspace.get_by_role('button',name='Abrir chamada de 01/02/2027',exact=True)
        attendance_button.click()
        attendance = workspace.get_by_role('combobox',name=re.compile('^Frequência de Lucas'))
        save_marks = workspace.get_by_role('button',name=re.compile(r'^Salvar chamada'))
        notice = workspace.get_by_role('status').filter(has_text='registro(s) de frequência salvo(s).')
        expect(attendance).to_have_value('')
        expect(save_marks).to_be_disabled()
        attendance.select_option('present')
        with teacher_page.expect_response(lambda r: r.url.endswith('/attendance') and r.request.method=='PUT') as marked:
            save_marks.click()
        assert marked.value.ok and marked.value.json()['saved']==1
        expect(notice).to_have_text('1 registro(s) de frequência salvo(s).')
        expect(save_marks).to_be_disabled()
        # Piloto no mesmo serviço do professor, com os cookies e a matrícula sintética já criados.
        legacy_url=teacher_page.url
        pilot_url=f"{TEACHER_URL}/?diarioPiloto={school['id']}&guia=attendance&diario={diary['id']}#diario"
        teacher_page.goto(f"{TEACHER_URL}/?diarioPiloto={school['id']}")
        teacher_page.get_by_role('button',name='Fazer chamada · Matemática').click()
        expect(workspace.get_by_role('link',name='Frequência')).to_have_attribute('aria-current','page')
        expect(attendance_button).to_be_visible()
        record('Minhas turmas abre a frequência do diário atribuído pelo atalho do piloto')
        teacher_page.goto(pilot_url)
        for width in (1440,390):
            teacher_page.set_viewport_size({'width':width,'height':900})
            expect(workspace.get_by_role('link',name='Frequência')).to_have_attribute('aria-current','page')
            expect(workspace.get_by_role('link',name='Configuração')).to_have_count(0)
            attendance_button.click()
            expect(attendance).to_have_value('present')
            expect(save_marks).to_be_disabled()
            note = workspace.get_by_role('textbox',name=re.compile('^Observação de Lucas'))
            if width==390:
                expect(note).to_have_value('Chamada conferida em 1440 px.')
            note.fill(f'Chamada conferida em {width} px.')
            with teacher_page.expect_response(lambda r: r.url.endswith('/attendance') and r.request.method=='PUT') as updated:
                save_marks.click()
            assert updated.value.ok and updated.value.json()['saved']==1
            expect(notice).to_have_text('1 registro(s) de frequência salvo(s).')
            expect(save_marks).to_be_disabled()
            teacher_page.reload()
        workspace.get_by_role('link',name='Fechamento').click()
        expect(workspace.get_by_role('button',name='Enviar para revisão')).to_be_visible()
        expect(workspace.get_by_role('button',name='Registrar aula')).to_have_count(0)
        teacher_page.goto(legacy_url)
        teacher_page.set_viewport_size({'width':1440,'height':1000})
        teacher_page.get_by_role('button',name='Abrir diário · Matemática').click()
        record('Subguias com chamada salva em desktop e celular, recarga e permissões do professor')
        teacher_nav.get_by_role('button',name='Boletins da turma',exact=True).click()
        workspace.get_by_label('Aluno do diário').select_option(enrollment_id)
        expect(workspace.get_by_text('O componente ainda não tem resultados publicados para este aluno.')).to_be_visible()
        expect(workspace.get_by_role('button',name='Baixar boletim do componente em PDF')).to_have_count(0)
        teacher_nav.get_by_role('button',name='Avaliações e recuperação',exact=True).click()
        form=workspace.locator('form').filter(has=teacher_page.get_by_label('Título',exact=True))
        form.get_by_label('Título').fill('Avaliação de Matemática')
        form.get_by_label('Data',exact=True).fill('2027-02-01')
        form.get_by_label('Período').select_option(period['id'])
        form.get_by_label('Situação').select_option('published')
        form.get_by_role('button',name='Criar avaliação').click()
        teacher_nav.get_by_role('button',name='Lançamento de notas',exact=True).click()
        for score in ['8', '8.5']:
            workspace.get_by_role('button',name='Lançar notas').click()
            workspace.get_by_label('Nota de Lucas',exact=False).fill(score)
            with teacher_page.expect_response(lambda r: r.url.endswith('/results') and r.request.method=='PUT' and r.ok):
                workspace.get_by_role('button',name='Salvar resultados').click()
        workspace.get_by_role('button',name='Pareceres').click()
        form=workspace.locator('form').filter(has=teacher_page.get_by_label('Texto',exact=True))
        form.get_by_label('Aluno').select_option(enrollment_id)
        form.get_by_label('Período').select_option(period['id'])
        form.get_by_label('Texto').fill('Resolveu as operações propostas.')
        form.get_by_role('button',name='Salvar parecer').click()
        expect(workspace.get_by_text('Parecer salvo.')).to_be_visible()
        workspace.get_by_role('button',name='Diários',exact=True).click()
        workspace.get_by_role('button',name='Materiais da turma').click()
        for title,target in [('Exercícios da turma',''),('Orientação individual',enrollment_id)]:
            workspace.get_by_label('Título do material').fill(title)
            workspace.get_by_label('Conteúdo para a família').fill('Resolva os exercícios e leve sua resposta à aula.')
            workspace.get_by_label('Destinatário').select_option(target)
            workspace.get_by_role('button',name='Publicar material').click()
            expect(workspace.get_by_text(title,exact=True)).to_be_visible()
        teacher_page.screenshot(path=str(OUT/'professor-materiais.png'))
        workspace.get_by_role('button',name='Diários',exact=True).click()
        workspace.get_by_role('button',name='Enviar para revisão').click()
        expect(workspace.get_by_text('Diário enviado e aguardando revisão da coordenação.')).to_be_visible()
        teacher_page.screenshot(path=str(OUT/'professor-diario.png'))
        teacher_page.get_by_role('button',name='Minha programação').click()
        teacher_page.get_by_label('Semana de').fill('2027-02-01')
        expect(teacher_page.locator('.teacher-overview')).to_contain_text('Operações fundamentais')
        expect(teacher_page.locator('.teacher-overview .teacher-list').last.locator('li')).to_have_count(2)
        teacher_page.goto(TEACHER_URL)
        teacher_page.wait_for_url(TEACHER_URL+'/')
        expect(teacher_page.get_by_role('heading',name='Minhas turmas')).to_be_visible()
        teacher_page.set_viewport_size({'width':390,'height':844})
        teacher_page.get_by_label('Semana de').fill('2027-02-01')
        expect(teacher_page.locator('.teacher-overview')).to_contain_text('Operações fundamentais')
        assert teacher_page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        teacher_page.screenshot(path=str(OUT/'professor-programacao-mobile.png'))
        manager = browser.new_page(viewport={'width': 1440, 'height': 950}, locale='pt-BR')
        login_page(manager, 'secretaria@example.com')
        expect(manager.get_by_role('heading', name='Visão geral', exact=True)).to_be_visible()
        verify_dashboard(manager,'gestor')
        manager.goto(URL+'/#/users')
        teacher_card = manager.get_by_role('article').filter(has_text=teacher['email'])
        teacher_card.get_by_role('button', name='Editar', exact=True).click()
        routines = manager.get_by_role('group', name='Rotinas do Portal do Professor')
        for label in ['Minha programação', 'Avisos e publicações', 'E-mail institucional']:
            routines.get_by_role('checkbox', name=label, exact=True).uncheck()
        manager.get_by_label('Motivo da alteração', exact=True).fill('Conferência de rotinas com dados fictícios')
        with manager.expect_response(lambda res: res.url.endswith('/users/'+teacher['id']) and res.request.method=='PATCH') as saved:
            manager.get_by_role('button', name='Salvar acesso').click()
        assert saved.value.ok, saved.value.text()
        manager.close()
        teacher_page.reload()
        expect(teacher_page.get_by_role('heading',name='Minhas turmas')).to_be_visible()
        teacher_page.get_by_role('button', name='Abrir menu', exact=True).click()
        teacher_nav = teacher_page.locator('#teacher-navigation')
        for label in ['Minha programação', 'Avisos e publicações', 'E-mail']:
            expect(teacher_nav.get_by_role('button', name=label, exact=True)).to_have_count(0)
        expect(teacher_nav.get_by_role('button', name='Diário de classe', exact=True)).to_be_enabled()
        assert teacher_page.request.get(TEACHER_URL + '/webmail/' + school['id'] + '/SOGo/').status in (401,403)
        teacher_page.keyboard.press('Escape')
        record('Gestor restringe três rotinas do docente; o menu atualizado preserva o diário e o servidor bloqueia a caixa já aberta.')

        teacher_page.get_by_role('button',name='Sair',exact=True).click()
        expect(teacher_page.get_by_role('heading',name='Acesso do professor')).to_be_visible()
        # Conta docente válida antes da atribuição. A Secretaria usa seu próprio acesso.
        spare_person=post('/persons', {'name':'Docente aguardando atribuição'})
        spare=client.post(base+'/users',headers=headers,json={'name':'Docente sem turma','role':'teacher',
            'email':'sem-turma@example.com','person_id':spare_person['id']})
        assert spare.status_code==201,spare.text
        first_access={'root':ROOT,'env':env,'user_id':spare.json()['id'],'origin':TEACHER_URL}
        accept_local_access_link(teacher_page, **first_access, purpose='first_access', password='Primeira-Senha-Sintetica!')
        teacher_page.get_by_role('link', name='Esqueci minha senha').click()
        expect(teacher_page.get_by_role('heading', name='Recuperar senha')).to_be_visible()
        teacher_page.get_by_label('E-mail de acesso').fill('sem-turma@example.com')
        teacher_page.get_by_role('button', name='Enviar link de recuperação').click()
        expect(teacher_page.get_by_role('status')).to_contain_text('Se houver uma conta habilitada')
        accept_local_access_link(teacher_page, **first_access, purpose='password_reset', password=password)
        record('Convite e recuperação abrem a definição de senha no domínio docente e voltam ao login do professor.')
        teacher_page.get_by_label('E-mail',exact=True).fill('sem-turma@example.com')
        teacher_page.get_by_label('Senha',exact=True).fill(password)
        teacher_page.get_by_role('button',name='Entrar como professor').click()
        expect(teacher_page.get_by_text('A Coordenação precisa associar',exact=False)).to_be_visible()
        teacher_page.get_by_role('button',name='Abrir menu').click()
        expect(teacher_page.locator('#teacher-navigation').get_by_role('button',name='Diário de classe',exact=True)).to_be_disabled()
        teacher_page.keyboard.press('Escape')
        expect(teacher_page.locator('.teacher-overview')).not_to_contain_text(group['name'])
        teacher_page.screenshot(path=str(OUT/'professor-sem-atribuicao.png'))
        teacher_page.get_by_role('button',name='Sair',exact=True).click()
        teacher_page.get_by_label('E-mail',exact=True).fill('secretary@example.com')
        teacher_page.get_by_label('Senha',exact=True).fill(password)
        teacher_page.get_by_role('button',name='Entrar como professor').click()
        expect(teacher_page.get_by_role('alert')).to_contain_text('requer uma conta de Professor')
        expect(teacher_page.get_by_role('heading',name='Minhas turmas')).to_have_count(0)
        record('Portal orientou o professor sem atribuição e recusou o perfil Secretaria na área docente.')
        record('Portal do Professor separado do gestor: planejamento e programação semanal, sessão restaurada e saída no celular.')
        page = admin
        teacher_page.close()
        record('Professor registra duas aulas, chamada, nota 8 corrigida para 8,5 e parecer antes da revisão.')

        direction_token=client.post('/api/v1/auth/login',json={'email':'direction@example.com','password':password}).json()['access_token']
        direction_headers={'Authorization':'Bearer '+direction_token}
        def direction_post(path, data):
            response=client.post(base+diary_path+path, headers=direction_headers,json=data)
            assert response.is_success,response.text
            return response.json()
        current=client.get(base+diary_path, headers=direction_headers).json()
        reviewed=direction_post('/review', {'version':current['version']})
        direction_post('/periods/'+period['id']+'/consolidate',{'version':reviewed['version']})
        closed=direction_post('/close',{'academic_period_id':period['id'],'version':reviewed['version'],
                              'reason':'Fechamento conferido pela Direção.'})
        reader=browser.new_page(viewport={'width':1440,'height':950},locale='pt-BR',accept_downloads=True)
        reader.goto(TEACHER_URL)
        reader.get_by_label('E-mail',exact=True).fill(teacher['email'])
        reader.get_by_label('Senha',exact=True).fill(password)
        reader.get_by_role('button',name='Entrar como professor').click()
        reader.locator('#teacher-navigation').get_by_role('button',name='Boletins da turma',exact=True).click()
        reader.get_by_label('Aluno do diário').select_option(enrollment_id)
        published=reader.get_by_role('table',name='Matemática · resultados publicados')
        expect(published.get_by_role('cell',name='8,5',exact=True)).to_be_visible()
        expect(published.get_by_role('cell',name='100%',exact=True)).to_be_visible()
        with reader.expect_download() as downloaded:
            reader.get_by_role('button',name='Baixar boletim do componente em PDF').click()
        pdf_text=' '.join(sheet.extract_text() for sheet in PdfReader(downloaded.value.path()).pages)
        assert all(value in pdf_text for value in ('Matemática','8,5','Consulta docente')), pdf_text
        reader.screenshot(path=str(OUT/'boletim-componente-docente.png'))
        reader.close()
        record('Docente consulta o boletim de seu componente após fechamento e baixa o PDF com a mesma nota e frequência da família.')
        # A entrega do código por provedor externo não integra este teste local.
        with sqlite3.connect(TEMP/'e2e.db') as db:db.execute("UPDATE portal_accounts SET email_verified=1 WHERE email='familia@example.com'")
        parent.reload();parent.get_by_role('button',name=re.compile('^Diário Escolar')).click()
        parent.get_by_label('Li e autorizo o acesso da minha conta',exact=False).check()
        parent.get_by_role('button',name='Ativar acesso',exact=True).click()
        expect(parent.get_by_role('button',name='Revogar acesso',exact=True)).to_be_visible()
        parent.get_by_role('button',name=re.compile('^Boletim')).click()
        report = parent.get_by_role('table', name=re.compile('^Rendimento e frequência'))
        expect(report).to_contain_text('Matemática')
        expect(report.locator('[data-metric="grade"]').first).to_contain_text('8,5')
        expect(report.locator('[data-metric="frequency"]').first).to_contain_text(re.compile(r'100(?:[,.]0+)?%'))
        with parent.expect_download() as down:parent.get_by_role('button',name='Baixar boletim PDF',exact=True).click()
        down.value.save_as(str(OUT/'boletim-escolar.pdf'))
        parent.screenshot(path=str(OUT/'05-portal-boletim.png'),full_page=True)
        record('Responsável autoriza acesso e consulta nota, frequência e PDF do período fechado')
        kit_context=browser.new_context(accept_downloads=True)
        kit_page=kit_context.new_page()
        kit_page.set_default_timeout(10000)
        kit_page.goto(URL)
        kit_page.get_by_label('E-mail',exact=True).fill('secretaria@example.com')
        kit_page.get_by_label('Senha',exact=True).fill(password)
        kit_page.get_by_role('button',name='Entrar na aplicação').click()
        expect(kit_page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
        page=kit_page
        kit_page.goto(URL+'/#/reports')
        kit_page.get_by_text('Boletins e fichas escolares',exact=True).click()
        kit=kit_page.get_by_role('region',name='Boletins e fichas escolares',exact=True)
        kit.get_by_label('Modelo de boletim da escola').select_option('panel')
        kit.get_by_role('combobox',name=re.compile('^Ano letivo')).select_option(year['id'])
        kit.get_by_role('button',name='Listar matrículas').click()
        expect(kit.get_by_text('Lucas Almeida — Teste',exact=False)).to_be_visible()
        with kit_page.expect_download() as down:
            kit.get_by_role('button',name='Visualizar prévia em PDF').first.click()
        down.value.save_as(str(OUT/'previa-painel.pdf'))
        assert client.get(base+'/report-preferences',headers=headers).json()['bulletin']=='integrated'
        kit.get_by_role('button',name='Salvar padrões da escola').click()
        expect(kit.get_by_text('Preferências salvas para as próximas emissões.')).to_be_visible()
        kit.locator('article input[type=checkbox]').first.check()
        kit.get_by_role('button',name='Emitir e assinar selecionados com A1').click()
        expect(kit.get_by_role('alert')).to_contain_text('certificado A1')
        kit.get_by_label('Modelo de boletim da escola').select_option('integrated')
        with kit_page.expect_response(lambda r: '/report-preferences' in r.url and r.request.method=='PUT' and r.ok):
            kit.get_by_role('button',name='Salvar padrões da escola').click()
        record('Secretaria seleciona matrícula, baixa prévia em outro modelo antes de salvar e vê a pendência A1 na emissão.')
        kit_context.close()
        page=admin
        post('/community-posts',{'title':'Reunião de famílias — Teste','content':'Encontro sintético para acompanhamento escolar dos estudantes.','kind':'event','audience':'guardians','status':'published','event_start':'2027-02-10T14:00:00-03:00','location':'Auditório da escola'})
        parent.get_by_role('button',name=re.compile('^Notícias')).click()
        expect(parent.get_by_text('Reunião de famílias — Teste',exact=True)).to_be_visible()
        parent.screenshot(path=str(OUT/'06-portal-noticias-eventos.png'),full_page=True)
        record('Notícia/evento dirigido a responsáveis aparece no portal da escola')
        # Conexão fictícia é configurada pelo administrador; a cobrança usa conta financeira própria.
        admin = browser.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
        login_page(admin, 'secretaria@example.com')
        expect(admin.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
        admin.locator('#integrations-menu').get_by_role('link',name='Bancária',exact=True).click()
        expect(admin.get_by_role('heading',name='Conta bancária da instituição',exact=True)).to_be_visible()
        admin.get_by_role('button',name='Conectar conta',exact=True).click()
        admin.get_by_label('Chave da API',exact=True).fill('synthetic-test-key')
        admin.get_by_label('Habilitar emissão e atualização de cobranças',exact=True).check()
        admin.get_by_role('button',name='Salvar conta',exact=True).click()
        expect(admin.get_by_text('Configuração salva.',exact=False)).to_be_visible()
        record('Conta bancária de homologação configurada pela interface com credencial protegida')
        finance_page=browser.new_page(viewport={'width':1440,'height':1000})
        login_page(finance_page, 'finance@example.com')
        finance_page.get_by_role('button',name='+ Nova cobrança',exact=True).click()
        finance_page.get_by_label('Tipo de cobrança').select_option('provider')
        finance_page.get_by_label('Pesquisar aluno / matrícula',exact=True).fill('Lucas')
        finance_page.get_by_role('button',name='Buscar matrícula',exact=True).click()
        finance_page.get_by_label('Matrícula / responsável financeiro').select_option(index=1)
        finance_page.get_by_label('Valor de cada parcela (R$)',exact=True).fill('450.00')
        finance_page.get_by_role('button',name='Confirmar criação da(s) cobrança(s)',exact=True).click()
        charge = finance_page.get_by_role('row').filter(has_text='Mensalidade')
        expect(charge.get_by_role('button', name='Ver cobrança', exact=True)).to_be_visible()
        expect(charge.get_by_text('Na fila', exact=True)).to_be_visible()
        finance_page.screenshot(path=str(OUT/'08-cobranca-homologacao.png'),full_page=True)
        record('Cobrança de mensalidade criada e enfileirada pela interface, sem simular pagamento')
        finance_page.close()
        student_record=client.get(base+'/students/'+student_id,headers=headers).json()
        response=client.post('/api/v1/users',headers=headers,json={'name':'Lucas Almeida — Teste','email':'aluno@example.com','password':password,'role':'student','school_ids':[school['id']],'person_id':student_record['person']['id']})
        assert response.status_code==201,response.text
        student_user = response.json()
        link_test_mailbox(client, base, headers, student_user['id'], 'aluno-teste', TEMP/'e2e.db')
        guardian=post('/persons',{'name':'Mariana Almeida — Teste','email':'responsavel-escolar@example.com','phone':'75999990000','is_guardian':True})
        post('/students/'+student_id+'/guardians',{'person_id':guardian['id'],'relationship':'Mãe','legal':True,'financial':True})
        response=client.post('/api/v1/users',headers=headers,json={'name':'Mariana Almeida — Teste','email':'responsavel-escolar@example.com','password':password,'role':'guardian','school_ids':[school['id']],'person_id':guardian['id']})
        assert response.status_code==201,response.text
        student_login=client.post('/api/v1/auth/login',json={'email':'aluno@example.com','password':password});assert student_login.status_code==200,student_login.text
        student_headers={'Authorization':'Bearer '+student_login.json()['access_token']}
        student_context=client.get('/api/v1/family/context',headers=student_headers)
        assert student_context.status_code==200 and student_context.json()['students'][0]['financial_authorized'] is False,student_context.text
        student_charges=client.get('/api/v1/family/students/'+student_id+'/charges',headers=student_headers)
        assert student_charges.status_code==403,student_charges.text
        guardian_login=client.post('/api/v1/auth/login',json={'email':'responsavel-escolar@example.com','password':password});assert guardian_login.status_code==200,guardian_login.text
        guardian_headers={'Authorization':'Bearer '+guardian_login.json()['access_token']}
        guardian_context=client.get('/api/v1/family/context',headers=guardian_headers)
        assert guardian_context.status_code==200 and guardian_context.json()['students'][0]['financial_authorized'] is True,guardian_context.text
        guardian_charges=client.get('/api/v1/family/students/'+student_id+'/charges',headers=guardian_headers)
        assert guardian_charges.status_code==200,guardian_charges.text
        record('API bloqueia financeiro para aluno e permite apenas ao responsável com vínculo financeiro ativo')
        studentContext=browser.new_context(viewport={'width':1366,'height':950},locale='pt-BR',accept_downloads=True)
        studentPage=studentContext.new_page();studentPage.on('pageerror',lambda e:errors.append('aluno: '+str(e)));page=studentPage
        login_page(studentPage, 'aluno@example.com')
        studentPage.wait_for_url(PORTAL_URL+'/**')
        expect(studentPage.get_by_role('heading', name='Acesse seu portal')).to_be_visible()
        studentPage.get_by_label('E-mail', exact=True).fill('aluno@example.com')
        studentPage.get_by_label('Senha', exact=True).fill(password)
        studentPage.get_by_role('button', name='Entrar no portal', exact=True).click()
        student_nav = studentPage.locator('#family-navigation')
        check_sogo_frame(studentPage, student_nav, PORTAL_URL, school['id'], student_user['id'], sogo_fixture)
        student_nav.get_by_role('button', name='Minha vida escolar', exact=True).click()
        bulletin = studentPage.get_by_role('table', name=re.compile('^Rendimento e frequência'))
        expect(bulletin).to_contain_text('Matemática')
        expect(bulletin).to_contain_text('8,5')
        expect(bulletin).to_contain_text(re.compile(r'100(?:[,.]0+)?%'))
        record('O aluno encaminhado pelo gestor acessa seu próprio webmail SOGo e o boletim no domínio da família.')
        studentPage.screenshot(path=str(OUT/'07-portal-aluno-boletim.png'),full_page=True)
        record('Aluno autenticado consulta apenas seu boletim no espaço pessoal')
        familyContext=browser.new_context(viewport={'width':320,'height':740},locale='pt-BR')
        familyPage=familyContext.new_page();familyPage.set_default_timeout(8000);familyPage.on('pageerror',lambda e:errors.append('portal-familia: '+str(e)));page=familyPage
        failed_requests=[];bad_responses=[]
        familyPage.on('requestfailed',lambda req:failed_requests.append({'url':req.url,'failure':req.failure,'method':req.method}))
        familyPage.on('response',lambda response:bad_responses.append((response.status,response.url)) if response.status>=400 and not (response.status==401 and response.url.endswith('/api/v1/auth/refresh')) else None)
        familyPage.goto(PORTAL_URL)
        expect(familyPage.get_by_role('heading',name='Acesse seu portal',exact=True)).to_be_visible()
        check_login_without_credits(familyPage)
        def check_family_viewport(width,height,label):
            familyPage.set_viewport_size({'width':width,'height':height})
            # Wait for the responsive drawer transition rather than measuring mid-animation.
            familyPage.wait_for_timeout(250)
            measurement=familyPage.evaluate("""() => {
              const root=document.documentElement;
              const tabstrip=document.querySelector('.family-main [role="tablist"]');
              const visibleTab=tabstrip?.querySelector('[role="tab"][aria-selected="true"]');
              const tabBounds=tabstrip?.getBoundingClientRect(), activeBounds=visibleTab?.getBoundingClientRect();
              const activeTabVisible=!activeBounds || (activeBounds.left>=tabBounds.left-1 && activeBounds.right<=tabBounds.right+1);
              const stripFits=!tabBounds || (tabBounds.left>=-1 && tabBounds.right<=root.clientWidth+1);
              const outside=[...document.querySelectorAll('.family-root input,.family-root select,.family-root textarea,.family-root button,.family-root a')]
                .filter(el=>!el.closest('.work-tabs-list')&&!el.classList.contains('skip')&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden')
                .map(el=>({tag:el.tagName,text:(el.innerText||el.getAttribute('aria-label')||'').slice(0,50),left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right}))
                .filter(el=>el.left < -1 || el.right > root.clientWidth + 1);
              return {clientWidth:root.clientWidth,scrollWidth:root.scrollWidth,outside,activeTabVisible,stripFits};
            }""")
            assert measurement['scrollWidth']<=measurement['clientWidth']+1,(label,measurement)
            assert not measurement['outside'],(label,measurement['outside'])
            assert measurement['stripFits'] and measurement['activeTabVisible'],(label,measurement)
            responsive[label]={'viewport':f'{width}x{height}','document_width':measurement['scrollWidth'],'horizontal_overflow':False}
            if label in {'login-320','login-1440','family-390','family-1440','family-landscape-844','zoom-200-equivalent-720','family-dashboard-390','family-dashboard-1440','family-menu-390'}:
                familyPage.screenshot(path=str(OUT/f'{label}.png'),full_page=True)
        def family_nav(name):
            target=familyPage.locator('#family-navigation').get_by_role('button',name=name,exact=True)
            if not target.is_visible():
                familyPage.get_by_role('button',name='Abrir menu',exact=True).click()
                # The trigger is intentionally outside the accessibility tree while main is inert.
                expect(familyPage.locator('#family-menu-toggle')).to_have_attribute('aria-expanded','true')
                expect(familyPage.locator('.family-main')).to_have_attribute('inert','')
                expect(familyPage.get_by_role('button',name='Fechar menu',exact=True)).to_be_focused()
            target.click()
            expect(familyPage.locator('#family-title')).to_have_text(name)
            expect(familyPage.locator('.family-main')).not_to_have_attribute('inert','')
        check_family_viewport(1440,950,'login-1440')
        check_family_viewport(320,740,'login-320')
        familyPage.get_by_label('E-mail',exact=True).focus();familyPage.keyboard.press('Tab')
        assert familyPage.evaluate("""() => {
          const active=document.activeElement;
          return getComputedStyle(active).outlineStyle==='solid'||
            (active.closest('.password-control')&&getComputedStyle(active.closest('.password-control')).outlineStyle==='solid');
        }"""),'Foco do teclado sem indicação visível no formulário de acesso'
        familyPage.get_by_label('E-mail',exact=True).fill('aluno@example.com')
        familyPage.get_by_label('Senha',exact=True).fill(password)
        familyPage.get_by_role('button',name='Mostrar senha',exact=True).click()
        expect(familyPage.get_by_label('Senha',exact=True)).to_have_attribute('type','text')
        familyPage.get_by_role('button',name='Ocultar senha',exact=True).click()
        familyPage.get_by_role('button',name='Entrar no portal',exact=True).click()
        expect(familyPage.locator('#family-title')).to_have_text('Visão geral')
        expect(familyPage.get_by_role('heading',name='Olá, Lucas.',exact=True)).to_be_visible()
        expect(familyPage.get_by_role('combobox',name='Aluno',exact=True)).to_have_count(0)
        expect(familyPage.locator('.family-root')).to_have_attribute('aria-busy','false')
        expect(familyPage.get_by_role('button', name='Consultar boletim', exact=True)).to_be_visible()
        expect(familyPage.get_by_role('button', name='Ver atividades', exact=True)).to_be_visible()
        expect(familyPage.get_by_role('button', name='Consultar financeiro', exact=False)).to_have_count(0)
        familyPage.set_viewport_size({'width':1440,'height':950})
        verify_dashboard(familyPage,'aluno')
        family_sidebar = familyPage.locator('#family-navigation')
        expect(family_sidebar.get_by_role('button', name='Meu cadastro', exact=True)).to_be_visible()
        expect(family_sidebar.get_by_role('button', name='Meus alunos', exact=True)).to_have_count(0)
        expect(family_sidebar.get_by_role('button', name='Financeiro', exact=True)).to_have_count(0)
        sidebar_width = family_sidebar.bounding_box()['width']
        familyPage.get_by_role('button', name='Recolher menu lateral', exact=True).click()
        expect(familyPage.get_by_role('button', name='Expandir menu lateral', exact=True)).to_be_visible()
        familyPage.wait_for_function('limit => document.getElementById("family-navigation").getBoundingClientRect().width < limit', arg=sidebar_width*.75)
        # Verifique os ícones do trilho antes de forçar uma recarga da página.
        # Recarregar durante a leitura do SVG cancela a requisição no Chromium.
        rail_icons = family_sidebar.locator('[data-rail-trigger]:visible svg:first-of-type use')
        assert rail_icons.count() > 0
        familyPage.wait_for_load_state('networkidle')
        assert rail_icons.evaluate_all('icons => icons.every(icon => icon.getBBox().width > 0)')
        familyPage.reload()
        familyPage.get_by_role('button', name='Expandir menu lateral', exact=True).click()
        record('Aluno vê seu cadastro e atalhos de boletim e atividades; navegação financeira segue seu vínculo e a barra lateral conserva a preferência.')
        familyPage.wait_for_load_state('networkidle')
        familyPage.reload();expect(familyPage.locator('#family-title')).to_have_text('Visão geral')
        expect(familyPage.get_by_role('heading',name='Olá, Lucas.',exact=True)).to_be_visible()
        family_nav('Atividades')
        expect(familyPage.get_by_text('Exercícios da turma',exact=True)).to_be_visible()
        expect(familyPage.get_by_text('Orientação individual',exact=True)).to_be_visible()
        with familyPage.expect_download() as material:
            familyPage.get_by_role('button',name='Baixar para imprimir').first.click()
        assert Path(material.value.path()).read_bytes().startswith(b'%PDF')
        family_nav('Visão geral')
        recent = familyPage.get_by_role('region', name='Atividades recentes', exact=True)
        expect(recent.get_by_role('button', name='Exercícios da turma', exact=True)).to_be_visible()
        expect(recent.get_by_role('button', name='Orientação individual', exact=True)).to_be_visible()
        recent.get_by_role('button', name='Orientação individual', exact=True).click()
        expect(familyPage.get_by_role('heading', name='Orientação individual', exact=True)).to_be_focused()
        family_nav('Visão geral')
        expect(recent.get_by_role('button', name='Exercícios da turma', exact=True)).to_be_visible()
        record('Painel do aluno resume as atividades da turma e individuais; abrir um item posiciona o foco no material correto.')
        check_family_viewport(1440,950,'family-dashboard-1440')
        check_family_viewport(390,844,'family-dashboard-390')
        familyPage.get_by_role('button',name='Abrir menu',exact=True).click()
        expect(familyPage.get_by_role('button',name='Fechar menu',exact=True)).to_be_focused()
        expect(familyPage.locator('#family-menu-toggle')).to_have_attribute('aria-expanded','true')
        expect(familyPage.locator('.family-main')).to_have_attribute('inert','')
        check_family_viewport(390,844,'family-menu-390')
        familyPage.keyboard.press('Shift+Tab')
        expect(family_sidebar.locator('a[href*="/online"]')).to_have_count(0)
        expect(family_sidebar.locator('button:enabled:visible, a[href]:visible').last).to_be_focused()
        familyPage.keyboard.press('Tab')
        expect(familyPage.get_by_role('button',name='Fechar menu',exact=True)).to_be_focused()
        familyPage.keyboard.press('Escape')
        expect(familyPage.get_by_role('button',name='Abrir menu',exact=True)).to_be_focused()
        expect(familyPage.get_by_role('button',name='Abrir menu',exact=True)).to_have_attribute('aria-expanded','false')
        family_nav('Minha vida escolar');expect(familyPage.get_by_role('table', name=re.compile('^Rendimento e frequência'))).to_contain_text('Matemática')
        family_nav('Documentos');expect(familyPage.get_by_role('heading',name='Documentos de Lucas Almeida — Teste')).to_be_visible()
        def wait_for_tab_assets():
            # Trocar o documento antes de concluir o SVG cancela a requisição do navegador.
            # Confere a guia renderizada e mantém a verificação de todas as falhas de rede.
            familyPage.wait_for_load_state('networkidle')
            active_icon = familyPage.get_by_role('tab', selected=True).locator('svg use')
            assert active_icon.evaluate('icon => icon.getBBox().width > 0')

        wait_for_tab_assets()
        familyPage.goto(PORTAL_URL+'/family?view=finance&student='+student_id)
        expect(familyPage.get_by_role('heading',name='Financeiro de Lucas Almeida — Teste')).to_be_visible()
        expect(familyPage.get_by_text('Seu vínculo não autoriza a consulta financeira.',exact=False)).to_be_visible()
        wait_for_tab_assets()
        familyPage.go_back();expect(familyPage.locator('#family-title')).to_have_text('Documentos')
        wait_for_tab_assets()
        familyPage.go_forward();expect(familyPage.locator('#family-title')).to_have_text('Financeiro')
        family_nav('Comunicados');expect(familyPage.get_by_text('Nenhuma publicação disponível.',exact=True)).to_be_visible()
        family_nav('Agenda escolar');expect(familyPage.get_by_text('Nenhuma publicação disponível.',exact=True)).to_be_visible()
        family_nav('Minha vida escolar');expect(familyPage.get_by_role('table', name=re.compile('^Rendimento e frequência'))).to_contain_text('Matemática')
        record('Portal independente autentica aluno, renova sessão, usa menu mobile/teclado e navega pelas views reais e histórico')
        for width in (320,360,390,768,1024,1440):
            check_family_viewport(width,844 if width<650 else 950,f'family-{width}')
        check_family_viewport(844,390,'family-landscape-844')
        check_family_viewport(720,900,'zoom-200-equivalent-720')
        record('Portal familiar sem rolagem horizontal nas seis larguras, paisagem e espaço CSS equivalente a zoom 200%')
        familyPage.get_by_role('button',name='Sair do portal',exact=True).click()
        expect(familyPage.get_by_role('heading',name='Acesse seu portal',exact=True)).to_be_visible()
        familyPage.get_by_label('E-mail',exact=True).fill('responsavel-escolar@example.com')
        familyPage.get_by_label('Senha',exact=True).fill(password)
        familyPage.get_by_role('button',name='Entrar no portal',exact=True).click()
        # A nova identidade recebe seu próprio painel e não herda as abas do aluno.
        expect(familyPage.locator('#family-title')).to_have_text('Visão geral')
        expect(familyPage.get_by_role('tablist',name='Tarefas abertas').get_by_role('tab')).to_have_count(1)
        expect(familyPage.get_by_label('Você está acompanhando',exact=True)).to_have_value(student_id)
        expect(familyPage.get_by_role('combobox',name='Você está acompanhando',exact=True)).to_have_value(student_id)
        expect(familyPage.locator('.family-root')).to_have_attribute('aria-busy','false')
        expect(familyPage.locator('#family-navigation button').filter(has_text=re.compile('^E-mail$'))).to_have_count(0)
        record('Responsável sem caixa vinculada acompanha o aluno sem herdar o e-mail institucional dele.')
        family_nav('Atividades')
        expect(familyPage.get_by_text('Orientação individual',exact=True)).to_be_visible()
        family_nav('Justificativas de ausência')
        familyPage.get_by_label('Data da ausência').fill('2027-02-01')
        familyPage.get_by_label('Motivo',exact=True).fill('Justificativa fictícia de teste')
        # Um único fechamento com rascunho também usa o diálogo da escola.
        single_tab = familyPage.get_by_role('button', name='Fechar guia Justificativas de ausência', exact=True)
        single_tab.click()
        leave = familyPage.get_by_role('dialog', name='Fechar a guia Justificativas de ausência?')
        expect(leave.get_by_role('button',name='Voltar')).to_be_focused()
        leave.get_by_role('button',name='Voltar').click()
        expect(familyPage.get_by_label('Motivo',exact=True)).to_have_value('Justificativa fictícia de teste')
        expect(single_tab).to_be_focused()
        # Alternar mantém o formulário. O único descarte ocorre após confirmação.
        tabs = familyPage.get_by_role('tablist', name='Tarefas abertas')
        absence_tab = tabs.get_by_role('tab', name='Justificativas de ausência', exact=True)
        overview_tab = tabs.get_by_role('tab', name='Visão geral', exact=True)
        overview_tab.click()
        confirmation = familyPage.get_by_role('dialog', name='Fechar as outras guias?')
        overview_tab.dblclick()
        expect(confirmation).to_contain_text('justificativa de ausência')
        expect(confirmation.get_by_role('button', name='Voltar')).to_be_focused()
        confirmation.get_by_role('button', name='Voltar').click()
        expect(absence_tab).to_be_visible()
        expect(overview_tab).to_be_focused()
        absence_tab.click()
        expect(familyPage.get_by_label('Motivo',exact=True)).to_have_value('Justificativa fictícia de teste')
        overview_tab.click()
        familyPage.get_by_role('button',name='Fechar outras guias',exact=True).click()
        confirmation.get_by_role('button',name='Fechar outras guias',exact=True).click()
        expect(tabs.get_by_role('tab')).to_have_count(1)
        family_nav('Justificativas de ausência')
        expect(familyPage.get_by_label('Motivo',exact=True)).to_have_value('')
        familyPage.get_by_label('Data da ausência').fill('2027-02-01')
        familyPage.get_by_label('Motivo',exact=True).fill('Justificativa fictícia de teste')
        record('Abas da família preservam o rascunho ao alternar e cancelar; fechar as outras guias com confirmação limpa a justificativa e mantém Visão geral.')

        sample=ROOT/'frontend/public/icons/icon-192.png'
        familyPage.get_by_label('Atestado ou comprovante').set_input_files(str(sample))
        familyPage.get_by_role('button',name='Enviar à Secretaria').click()
        receipt=familyPage.get_by_role('status').filter(has_text='Recebido pela Secretaria')
        expect(receipt).to_be_visible()
        number=re.search(r'PRO-[A-Za-z0-9-]+',receipt.inner_text())[0]
        familyPage.screenshot(path=str(OUT/'familia-justificativa.png'))
        clerk=adminContext.pages[0]
        clerk.bring_to_front()
        page=clerk
        clerk.locator('aside a[href="#/diary"]').click()
        desk_diary=clerk.locator('.diary-workspace')
        desk_diary.locator('.x-record').filter(has_text='Matemática').first.click()
        desk_diary.get_by_role('button',name='Materiais da turma').click()
        with clerk.expect_download() as desk_pdf:
            desk_diary.get_by_role('button',name='Baixar para imprimir').first.click()
        assert Path(desk_pdf.value.path()).read_bytes().startswith(b'%PDF')
        clerk.goto(f"{URL}/?diarioPiloto={school['id']}&guia=components#/diary")
        expect(desk_diary.get_by_role('heading',name='Pendências do Diário')).to_be_visible()
        expect(desk_diary.get_by_role('link',name='Configuração')).to_have_count(0)
        manager=browser.new_page()
        manager.goto(f"{URL}/?diarioPiloto={school['id']}&guia=components#/diary")
        manager.get_by_label('E-mail',exact=True).fill('direction@example.com')
        manager.get_by_label('Senha',exact=True).fill(password)
        manager.get_by_role('button',name='Entrar na aplicação').click()
        expect(manager.get_by_role('heading',name='Componentes curriculares')).to_be_visible()
        manager_diary = manager.locator('.diary-workspace')
        manager_diary.get_by_role('button', name=re.compile(r'^Mover .+ para baixo')).first.click()
        expect(manager_diary).to_have_attribute('data-workspace-dirty', 'true')
        manager.get_by_role('button', name='Fechar outras guias', exact=True).click()
        manager_confirmation = manager.get_by_role('dialog', name='Fechar as outras guias?')
        expect(manager_confirmation).to_contain_text('Diário Escolar')
        expect(manager_confirmation).to_contain_text('ainda não salvos')
        manager_confirmation.get_by_role('button', name='Voltar').click()
        expect(manager_diary).to_be_visible()
        manager_diary.get_by_role('button', name='Descartar alterações na composição').click()
        expect(manager_diary).to_have_attribute('data-workspace-dirty', 'false')
        manager.close()
        expect(desk_diary.get_by_role('heading',name='Períodos letivos')).to_have_count(0)
        desk_diary.get_by_role('link',name='Aulas e chamada').click()
        desk_diary.get_by_role('searchbox').fill('inexistente')
        expect(desk_diary.get_by_text('Nenhum diário corresponde ao filtro.')).to_be_visible()
        desk_diary.get_by_role('searchbox').fill('Matemática')
        desk_diary.locator('.x-record').filter(has_text='Matemática').first.click()
        desk_diary.get_by_role('link',name='Frequência').click()
        desk_diary.get_by_label('Filtrar aulas por período').select_option(period['id'])
        clerk.reload()
        expect(desk_diary.get_by_label('Filtrar aulas por período')).to_have_value(period['id'])
        record('Gestor abre subguia por link, filtra turma/componente e restaura o período após recarga')
        clerk.locator('aside a[href="#/protocols"]').click()
        clerk.get_by_role('row').filter(has_text=number).get_by_role('button',name='Ver atendimento').click()
        with clerk.expect_download() as proof:
            clerk.get_by_role('button',name='Baixar comprovante da ausência').click()
        assert Path(proof.value.path()).read_bytes()==sample.read_bytes()
        clerk.screenshot(path=str(OUT/'secretaria-justificativa.png'))
        clerk.get_by_role('button',name='Atualizar protocolo').click()
        clerk.locator('.modal-form').get_by_label('Situação',exact=False).select_option('completed')
        with clerk.expect_response(lambda r: '/protocols/' in r.url and r.request.method=='PATCH') as completion:
            clerk.locator('.modal-form').get_by_role('button',name='Salvar',exact=True).click()
        assert completion.value.ok and completion.value.json()['status']=='completed'
        expect(clerk.get_by_role('row').filter(has_text=number)).to_contain_text('Concluído')
        page=familyPage
        familyPage.bring_to_front()
        familyPage.reload()
        expect(familyPage.get_by_text('Concluída',exact=False).first).to_be_visible()
        record('Secretaria imprime o material do Diário, conclui o protocolo e a família confere a situação.')
        record('Docente publica para a turma e para um aluno. Aluno imprime PDF, responsável acompanha o protocolo e Secretaria recupera o comprovante íntegro.')
        family_nav('Visão geral');expect(familyPage.get_by_role('heading',name='Olá, Mariana.',exact=True)).to_be_visible()
        family_nav('Financeiro')
        expect(familyPage.get_by_role('heading',name='Financeiro de Lucas Almeida — Teste')).to_be_visible()
        expect(familyPage.get_by_text('Seu vínculo não autoriza a consulta financeira.',exact=False)).to_have_count(0)
        family_nav('Agenda escolar')
        familyPage.get_by_role('button',name='Reunião de famílias — Teste',exact=True).click()
        expect(familyPage.locator('#family-post-detail')).to_be_visible()
        expect(familyPage.locator('#family-post-detail')).to_contain_text('Encontro sintético para acompanhamento escolar')
        familyPage.get_by_role('button',name='Fechar leitura',exact=True).click()
        expect(familyPage.locator('#family-post-detail')).to_have_count(0)
        family_nav('Documentos')
        expect(familyPage.get_by_role('heading',name='Documentos de Lucas Almeida — Teste')).to_be_visible()
        check_family_viewport(320,740,'guardian-320')
        check_family_viewport(390,844,'guardian-390')
        record('Responsável autenticado consulta somente o aluno vinculado e a permissão financeira correspondente')
        sibling = post('/students',{'person':{'name':'Clara Almeida — Teste', 'birth_date':'2016-05-15'}})
        post('/students/'+sibling['id']+'/guardians',{'person_id':guardian['id'],'legal':True,'financial':False})
        familyPage.reload()
        family_nav('Atividades')
        expect(familyPage.get_by_role('heading',name='Orientação individual',exact=True)).to_be_visible()
        selector = familyPage.get_by_label('Você está acompanhando',exact=True)
        selector.select_option(sibling['id'])
        expect(familyPage.locator('.family-root')).to_have_attribute('aria-busy','false')
        expect(familyPage.get_by_role('heading',name='Orientação individual',exact=True)).to_have_count(0)
        family_nav('Documentos')
        expect(familyPage.get_by_role('heading',name='Documentos de Clara Almeida — Teste')).to_be_visible()
        record('Troca de dependente atualiza as abas: o segundo aluno abre seus documentos e nenhum material individual do primeiro.')

        import importlib.util
        spec=importlib.util.spec_from_file_location('school_workflows',ROOT/'scripts/e2e-school-workflows.py');extra=importlib.util.module_from_spec(spec);spec.loader.exec_module(extra)
        extra.verify_workflows(admin,browser,client,headers,base,URL,OUT,record,expect,post,year,group,WEBSITE_URL)
        reopening={'version':closed['diary']['version'],'reason':'Revisão pedagógica autorizada após publicação.'}
        teacher_token=client.post('/api/v1/auth/login',json={'email':teacher['email'],'password':password}).json()['access_token']
        denied=client.post(base+diary_path+'/reopen',headers={'Authorization':'Bearer '+teacher_token},json=reopening)
        assert denied.status_code == 403,denied.text
        reopened=direction_post('/reopen',reopening)
        assert reopened['diary']['status']=='open' and reopened['revision']['reason']==reopening['reason']
        published_url='/api/v1/teacher/schools/'+school['id']+diary_path+'/bulletin/'+enrollment_id
        teacher_headers={'Authorization':'Bearer '+teacher_token}
        assert client.get(published_url,headers=teacher_headers).json()['subjects'] == []
        assert client.get(published_url+'?pdf=true',headers=teacher_headers).status_code == 409
        record('API: Professor impedido de reabrir; Direção reabre com justificativa registrada.')
        check_portal_protocols(browser=browser,clerk=clerk,student_page=studentPage,guardian_page=familyPage,
            manager_url=URL,family_url=PORTAL_URL,teacher_url=TEACHER_URL,school=school,student_id=student_id,
            sibling_id=sibling['id'],teacher=teacher,password=password,client=client,admin=headers,base=base,
            root=ROOT,env=env,database=TEMP/'e2e.db',sample=sample,output=OUT,record=record)
        assert not failed_requests,failed_requests
        assert not bad_responses,bad_responses
        assert not errors,errors
        record('Portal independente carrega sem falhas HTTP ou erros de JavaScript')
        assert not errors,errors;record('Nenhum erro de JavaScript nas novas telas exercitadas')
        result={'status':'passed','mode':'ui_api_bridge' if bridge else 'http_e2e','checks':checks,'responsive':responsive,'errors':errors,'failed_requests':failed_requests,'bad_responses':bad_responses,'database':'SQLite descartável','remote_requests_executed':False,'not_validated':['Navegação HTTP nativa','Cookies do navegador','CSP em navegação','Instalação PWA','Provedores reais','PostgreSQL'] if bridge else ['Provedores reais','PostgreSQL','Certificados e assinatura real','Entrega de código de verificação (contato sintético verificado no banco de teste)'],'browser':browser.version}
        (OUT/'results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2));print(json.dumps(result,ensure_ascii=False));browser.close()
except Exception:
    (OUT/'results.json').write_text(json.dumps({'status':'failed','checks':checks,'errors':errors},ensure_ascii=False,indent=2))
    raise
finally:
    sogo_fixture.shutdown()
    sogo_fixture.server_close()
    for child in (website_proc,portal_proc,teacher_proc,proc):
        if child and child.poll() is None:child.terminate()
        if child:
            try:child.wait(timeout=10)
            except subprocess.TimeoutExpired:child.kill();child.wait(timeout=5)
    for stream in (website_log,portal_log,log):
        if stream:stream.close()
    shutil.rmtree(TEMP,ignore_errors=True)
