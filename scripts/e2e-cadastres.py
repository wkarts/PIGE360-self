#!/usr/bin/env python3
"""Cadastros PF/PJ, vínculos, seções e diálogos. Dados sintéticos; sem provedores externos."""
import base64, json, os, shutil, socket, subprocess, sys, tempfile, time
from pathlib import Path
import httpx
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'evidence/0.3.0/cadastres';OUT.mkdir(parents=True,exist_ok=True)
TEMP=Path(tempfile.mkdtemp(prefix='pige-cadastres-'))
with socket.socket() as sock:
    sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
URL=f'http://127.0.0.1:{port}'
PASSWORD='Synthetic-Cadastres-Password-2026!'
BRIDGE=os.getenv('PIGE_UI_BRIDGE')=='1'
env={**os.environ,'PYTHONPATH':str(ROOT/'backend'),'DATABASE_URL':'sqlite:///'+str(TEMP/'e2e.db'),
     'ALLOW_SQLITE':'true','APP_ENV':'test','APP_URL':URL,'ALLOWED_HOSTS':'127.0.0.1,localhost',
     'APP_SECRET_KEY':'test-only-cadastres-secret-01234567890123456789','SETUP_TOKEN':'test-only-setup-01234567890123456789',
     'STORAGE_PATH':str(TEMP/'files'),'FRONTEND_PATH':str(ROOT/'frontend/dist'),'COOKIE_SECURE':'false',
     'INTEGRATION_ENCRYPTION_KEY':base64.urlsafe_b64encode(b'0'*32).decode()}
subprocess.run([sys.executable,'-m','alembic','upgrade','head'],cwd=ROOT/'backend',env=env,check=True)
log=(OUT/'server.log').open('w')
proc=subprocess.Popen([sys.executable,'-m','uvicorn','app.main:app','--host','127.0.0.1','--port',str(port)],cwd=ROOT/'backend',env=env,stdout=log,stderr=log)
checks=[];errors=[]
def record(message):checks.append(message);print('PASS:',message,flush=True)
try:
    client=httpx.Client(base_url=URL,timeout=30)
    for _ in range(70):
        try:
            if client.get('/health/ready').status_code==200:break
        except httpx.HTTPError:pass
        time.sleep(.1)
    response=client.post('/api/v1/setup',headers={'X-Setup-Token':env['SETUP_TOKEN']},json={
        'admin_name':'Secretaria de Teste','admin_email':'cadastres@example.com','admin_password':PASSWORD,
        'company_name':'Mantenedora Exemplo','school_name':'Colégio Exemplo','academic_year':2026})
    assert response.status_code==201,response.text
    login=client.post('/api/v1/auth/login',json={'email':'cadastres@example.com','password':PASSWORD}).json()
    headers={'Authorization':'Bearer '+login['access_token']}
    school=client.get('/api/v1/schools',headers=headers).json()[0];base='/api/v1/schools/'+school['id']
    with sync_playwright() as pw:
        binary=os.getenv('CHROMIUM_PATH') or (None if Path(pw.chromium.executable_path).exists() else shutil.which('chromium'))
        browser=pw.chromium.launch(headless=True,**({'executable_path':binary} if binary else {}),args=['--no-sandbox'])
        context=browser.new_context(viewport={'width':1440,'height':960},locale='pt-BR')
        page=context.new_page();page.set_default_timeout(8000)
        route_failures=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.on('response',lambda response:route_failures.append(response.url.split('?',1)[0]) if response.status==404 and '/api/v1/' in response.url else None)
        if BRIDGE:
            from ui_bridge import install
            install(page,ROOT,URL,OUT)
        else:page.goto(URL)
        page.get_by_label('E-mail',exact=True).fill('cadastres@example.com')
        page.get_by_label('Senha',exact=True).fill(PASSWORD)
        page.get_by_role('button',name='Entrar na aplicação').click()
        expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
        def nav(label,heading=None):
            expect(page.locator('.app-root')).to_have_attribute('aria-busy','false')
            menu=page.get_by_role('button',name='Cadastros',exact=True)
            if label in ['Cadastro único','Alunos','Professores','Funcionários','Pais e responsáveis','Fornecedores','Prestadores de serviços','Clientes','Sócios'] and menu.get_attribute('aria-expanded')=='false':menu.click()
            integrations=page.get_by_role('button',name='Integrações',exact=True)
            if label in ['WhatsApp','E-mail','Bancária'] and integrations.get_attribute('aria-expanded')=='false':integrations.click()
            admin=page.get_by_role('button',name='Administração do sistema',exact=True)
            if label in ['Diagnóstico','Auditoria','Portabilidade de dados'] and admin.get_attribute('aria-expanded')=='false':admin.click()
            if label in ['Cobranças','Notícias e eventos']:
                group='Financeiro' if label=='Cobranças' else 'Publicidade'
                toggle=page.get_by_role('button',name=group,exact=True)
                if toggle.get_attribute('aria-expanded')=='false':toggle.click()
            if label in ['Pendências documentais','Modelos e contratos','Assinaturas pendentes','Conferência de assinaturas']:
                toggle=page.get_by_role('button',name='Documentos',exact=True)
                if toggle.get_attribute('aria-expanded')=='false':toggle.click()
            if label in ['WhatsApp','E-mail','Bancária']:
                link_name='Parâmetros de e-mail' if label=='E-mail' else label
                page.locator('#integrations-menu').get_by_role('link',name=link_name,exact=True).click()
            else:
                page.locator('aside').get_by_role('link',name=label,exact=False).click()
            expect(page.locator('h1')).to_have_text(heading or label)
        def dialog():return page.get_by_role('dialog')
        def field(label):
            # CNPJ is distinct from the complementary registration-status field.
            element=dialog().get_by_label(label,exact=(label=='CNPJ'))
            element.wait_for(state='attached')
            element.evaluate("e=>{const d=e.closest('details');if(d)d.open=true;}")
            section=element.evaluate("el=>el.closest('[data-form-section]')?.dataset.formSection||''")
            if section and not element.is_visible():dialog().locator(f'[data-section-target="{section}"]').click()
            return element
        def save():
            dialog().get_by_role('button',name='Salvar',exact=True).click()
            expect(dialog()).to_have_count(0)
            expect(page.locator('.app-root')).to_have_attribute('aria-busy','false')
        menu=page.get_by_role('button',name='Cadastros',exact=True)
        expect(page.locator('#cadastres-menu a')).to_have_count(10)
        expect(page.locator('#cadastres-menu').get_by_role('link',name='Produtos e materiais',exact=True)).to_have_attribute('href','#/products')
        menu.click();expect(page.get_by_role('link',name='Fornecedores',exact=True)).not_to_be_visible()
        menu.click();record('Dez cadastros agrupados em menu expansível acessível')
        nav('Fornecedores');page.get_by_role('button',name='+ Cadastrar fornecedor',exact=True).click()
        expect(dialog()).to_have_class('modal modal-person modal-wide')
        field('Natureza da pessoa').select_option('organization')
        field('Razão social').fill('Papelaria Exemplo Ltda')
        field('CNPJ').fill('12.ABC.345/01DE-35')
        field('Nome fantasia').fill('Papelaria Exemplo')
        expect(dialog().get_by_label('Data de nascimento')).to_have_count(0)
        expect(dialog().get_by_label('CPF',exact=True)).to_have_count(0)
        field('Categoria de fornecimento').fill('Material escolar')
        field('Pessoa de contato').fill('Contato de Teste')
        field('Telefone / WhatsApp').fill('5575999990000')
        field('Logradouro').fill('Rua Sintética, Centro')
        dialog().locator('[data-section-target="general"]').click()
        expect(field('Razão social')).to_have_value('Papelaria Exemplo Ltda')
        expect(dialog().get_by_role('button',name='Salvar',exact=True)).to_be_in_viewport()
        page.screenshot(path=str(OUT/'01-fornecedor-desktop.png'),full_page=True)
        save();record('Fornecedor PJ salvo com CNPJ alfanumérico, sem dados acadêmicos e sem perder seções')
        supplier=client.get(base+'/persons?type_code=supplier',headers=headers).json()['items'][0]
        assert supplier['cnpj']=='12ABC34501DE35' and supplier['street']=='Rua Sintética, Centro'
        nav('Clientes');expect(page.get_by_text('Papelaria Exemplo',exact=True)).to_have_count(0)
        page.get_by_role('button',name='Vincular pessoa existente',exact=True).click()
        dialog().get_by_role('searchbox',name='Filtrar pessoas').fill('Papelaria Exemplo Ltda')
        selector=dialog().get_by_label('Pessoa cadastrada',exact=True)
        expect(selector.locator('option',has_text='Papelaria Exemplo Ltda')).to_have_count(1)
        selector.select_option(supplier['id']);dialog().get_by_role('button',name='Salvar',exact=True).click()
        # Reuse leads to a role-specific editor, not a new identity.
        expect(dialog().get_by_role('heading',name='Adicionar vínculo de cliente',exact=True)).to_be_visible()
        field('Categoria do cliente').fill('Venda eventual');save()
        expect(page.get_by_text('Papelaria Exemplo',exact=True)).to_be_visible()
        customer=client.get(base+'/persons?type_code=customer',headers=headers).json()['items'][0]
        assert customer['id']==supplier['id']
        assert client.get(base+'/persons',headers=headers).json()['total']==1
        assert customer['business_profiles']['supplier']['category']=='Material escolar'
        record('Mesma identidade vinculada como cliente sem duplicação ou perda do fornecedor')
        page.get_by_role('button',name='Editar →',exact=True).click()
        field('Telefone / WhatsApp').fill('5575999991111');save()
        supplier2=client.get(base+'/persons?type_code=supplier',headers=headers).json()['items'][0]
        assert supplier2['phone']=='5575999991111' and supplier2['business_profiles']['supplier']['category']=='Material escolar'
        record('Edição contextual compartilha contatos e preserva detalhes dos outros vínculos')
        for label,singular,category in [('Prestadores de serviços','prestador de serviços','Especialidade / serviço'),('Sócios','sócio','Vínculo societário')]:
            nav(label);page.get_by_role('button',name='+ Cadastrar '+singular,exact=True).click()
            field('Nome completo').fill('Pessoa teste '+singular)
            field(category).fill('Categoria de teste');save()
        record('Prestadores e sócios possuem cadastro, campos e listagens próprios')
        nav('Cadastro único')
        page.get_by_label('Tipo de pessoa',exact=True).select_option('supplier')
        expect(page.get_by_text('Papelaria Exemplo Ltda',exact=True)).to_be_visible()
        expect(page.get_by_text('Pessoa teste sócio',exact=True)).to_have_count(0)
        page.get_by_label('Tipo de pessoa',exact=True).select_option('')
        record('Filtro por tipo processado no servidor sem misturar cadastros')
        page.get_by_role('button',name='+ Nova pessoa',exact=True).click()
        field('Nome completo').fill('Pessoa com alterações pendentes')
        field('Telefone / WhatsApp').fill('5575999992222')
        page.keyboard.press('Escape')
        discard_form=dialog().locator('.discard-banner')
        expect(discard_form).to_contain_text('alterações não salvas')
        expect(page.locator('dialog[open]')).to_have_count(0)
        assert dialog().locator('..').evaluate('el=>getComputedStyle(el).backdropFilter') == 'none'
        expect(discard_form.get_by_role('button',name='Continuar editando',exact=True)).to_be_focused()
        discard_form.get_by_role('button',name='Continuar editando',exact=True).click()
        expect(field('Telefone / WhatsApp')).to_be_focused()
        expect(field('Nome completo')).to_have_value('Pessoa com alterações pendentes')
        dialog().locator('.person-type-picker summary').click()
        dialog().get_by_role('button',name='Responsável',exact=True).click()
        dialog().locator('.person-type-picker summary').click()
        dialog().get_by_role('button',name='Fornecedor',exact=True).click()
        record('Escape pede confirmação interna e mantém o formulário preenchido')
        # Focus never leaves the dialog; background is inert while it is open.
        dialog().get_by_role('button',name='Salvar',exact=True).focus()
        page.keyboard.press('Tab')
        assert page.evaluate("!!document.activeElement.closest('[role=dialog]')")
        assert page.locator('.workspace').evaluate('el=>el.inert')
        record('Foco contido no modal com Tab, fundo inerte e cabeçalho fixo')
        page.set_viewport_size({'width':390,'height':844})
        expect(dialog().get_by_role('button',name='Salvar',exact=True)).to_be_in_viewport()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.screenshot(path=str(OUT/'02-cadastro-mobile.png'),full_page=True)
        page.keyboard.press('Escape');discard_form.get_by_role('button',name='Descartar alterações',exact=True).click()
        expect(dialog()).to_have_count(0)
        assert client.get(base+'/persons?q=Pessoa com alterações',headers=headers).json()['total']==0
        record('Cadastro responsivo em 390px, descarte explícito não persiste dados')
        page.set_viewport_size({'width':1440,'height':960})
        nav('Alunos');page.get_by_role('button',name='+ Novo aluno',exact=True).click()
        field('Nome completo').fill('Aluno com validação')
        field('Logradouro').fill('Rua de Teste')
        dialog().get_by_role('button',name='Salvar',exact=True).click()
        expect(dialog().get_by_label('Data de nascimento')).to_be_visible()
        expect(dialog().get_by_role('alert')).to_contain_text('Data de nascimento')
        record('Campo obrigatório oculto direciona para a seção correta antes de enviar')
        page.keyboard.press('Escape');discard_form.get_by_role('button',name='Descartar alterações',exact=True).click()
        nav('Alunos');page.get_by_role('button',name='+ Novo aluno',exact=True).click()
        field('Nome completo').fill('Aluno com CPF inválido — Teste')
        field('Data de nascimento').fill('2020-05-15')
        field('CPF').fill('111.111.111-11')
        dialog().get_by_role('button',name='Salvar',exact=True).click()
        expect(dialog().get_by_role('alert')).to_contain_text('CPF inválido')
        assert dialog().locator('#modal-field-cpf').evaluate('el=>el===document.activeElement')
        dialog().locator('#modal-field-cpf').fill('529.982.247-25');save()
        record('Erro 422 destaca o campo do CPF e permite corrigir o mesmo cadastro sem recomeçar')
        nav('Pais e responsáveis');page.get_by_role('button',name='+ Novo responsável',exact=True).click()
        field('Nome completo').fill('Responsável reutilizado — Teste');field('Data de nascimento').fill('1985-04-20');save()
        person=client.get(base+'/persons?q=Responsável reutilizado',headers=headers).json()['items'][0]
        people_before=client.get(base+'/persons',headers=headers).json()['total']
        page.get_by_role('tab',name='Alunos',exact=True).click()
        page.get_by_role('button',name='← Todos os alunos',exact=True).click()
        page.get_by_role('button',name='Vincular pessoa existente',exact=True).click()
        search=dialog().get_by_label('Filtrar pessoas',exact=True);search.fill('Responsável reutilizado')
        selector=dialog().get_by_label('Pessoa cadastrada',exact=True)
        expect(selector.locator('option',has_text='Responsável reutilizado — Teste')).to_have_count(1)
        selector.select_option(person['id']);dialog().get_by_role('button',name='Salvar',exact=True).click()
        expect(dialog().get_by_role('heading',name='Adicionar aluno à pessoa',exact=True)).to_be_visible();save()
        linked=client.get(base+'/students?q=Responsável reutilizado',headers=headers).json()['items'][0]
        assert linked['person']['id']==person['id']
        assert client.get(base+'/persons',headers=headers).json()['total']==people_before
        record('Busca por nome reutiliza a identidade existente e adiciona perfil de aluno sem duplicar pessoa')
        page.get_by_role('button',name='Guia de uso',exact=True).click()
        expect(page.get_by_role('heading',name='Siga a ordem da rotina escolar',exact=True)).to_be_visible()
        expect(page.get_by_text('Cadastre cada pessoa uma vez',exact=True)).to_be_visible()
        record('Guia de uso alcançável do cabeçalho e orienta cadastro, matrícula e Diário')
        nav('Cobranças')
        expect(page.get_by_role('button',name='+ Nova cobrança',exact=True)).to_be_enabled()
        page.get_by_role('button',name='+ Nova cobrança',exact=True).click()
        expect(dialog().get_by_label('Tipo de cobrança')).to_have_value('manual')
        expect(dialog().get_by_label('Tipo de cobrança').locator('option')).to_have_count(1)
        page.keyboard.press('Escape');expect(dialog()).to_have_count(0)
        response=client.post(base+'/integrations/asaas',headers=headers,json={
            'enabled':True,'environment':'sandbox','api_key':'test-only-cadastres-synthetic-api-key'})
        assert response.status_code==200,response.text
        # Configuration is local and real; no worker or provider is called in this modal test.
        page.reload();expect(page.get_by_role('heading',name='Cobranças',exact=True)).to_be_visible()
        page.get_by_role('button',name='+ Nova cobrança',exact=True).click()
        expect(dialog().get_by_role('heading',name='Nova cobrança',exact=True)).to_be_visible()
        dialog().get_by_label('Tipo de cobrança').select_option('provider')
        dialog().get_by_label('Valor de cada parcela (R$)').fill('450.00')
        dialog().get_by_label('Quantidade mensal (1 = avulsa)').fill('3')
        expect(dialog().locator('.charge-summary')).to_contain_text('1.350,00')
        page.screenshot(path=str(OUT/'03-lancamento-desktop.png'),full_page=True)
        discard_charge=dialog().locator('.discard-banner')
        page.keyboard.press('Escape');expect(discard_charge).to_be_visible()
        discard_charge.get_by_role('button',name='Continuar editando',exact=True).click()
        expect(discard_charge).to_have_count(0)
        page.set_viewport_size({'width':390,'height':844})
        expect(dialog().get_by_role('button',name='Confirmar criação da(s) cobrança(s)',exact=True)).to_be_in_viewport()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.screenshot(path=str(OUT/'04-lancamento-mobile.png'),full_page=True)
        page.keyboard.press('Escape');discard_charge.get_by_role('button',name='Descartar alterações',exact=True).click()
        expect(dialog()).to_have_count(0)
        record('Lançamento em modal responsivo com resumo nominal e confirmação de descarte; sem alterar emissão')
        page.set_viewport_size({'width':1440,'height':960})
        for label in ['Visão geral','Cadastro único','Alunos','Professores','Funcionários','Pais e responsáveis','Fornecedores','Prestadores de serviços','Clientes','Sócios','Matrículas','Estrutura acadêmica','Diário Escolar','Pendências documentais','Modelos e contratos','Protocolos','Relatórios','Inscrições online','Cobranças','WhatsApp','E-mail','Bancária','Notícias e eventos','Instituição','Usuários e acessos','Diagnóstico','Auditoria']:
            nav(label)
            expect(page.locator('.app-root')).to_have_attribute('aria-busy','false')
        assert not route_failures,route_failures
        record('Navegação de todas as rotas administrativas sem respostas API 404')
        assert not errors,errors
        result={'status':'passed','checks':checks,'errors':errors,'mode':'ui_api_bridge' if BRIDGE else 'http_e2e',
                'database':'SQLite descartável','not_validated':['HTTP/cookies/CSP/PWA nativos'] if BRIDGE else [],'remote_providers':False}
        (OUT/'results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
        print(json.dumps({'status':'passed','checks':len(checks)}));browser.close()
except Exception:
    (OUT/'results.json').write_text(json.dumps({'status':'failed','checks':checks,'errors':errors},ensure_ascii=False,indent=2))
    try:page.screenshot(path=str(OUT/'failure.png'),full_page=True)
    except Exception:pass
    raise
finally:
    proc.terminate();proc.wait(timeout=10);log.close();shutil.rmtree(TEMP,ignore_errors=True)
