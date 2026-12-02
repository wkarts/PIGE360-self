#!/usr/bin/env python3
"""Layout fixo, scroll independente e navegação. Somente dados sintéticos locais."""
import io, json, os, shutil, socket, subprocess, sys, tempfile, time
from pathlib import Path
from collections.abc import Callable
import httpx
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'evidence/0.3.0/workspace';OUT.mkdir(parents=True,exist_ok=True)
TEMP=Path(tempfile.mkdtemp(prefix='pige-workspace-'))
shutil.copytree(ROOT/'frontend/dist', TEMP/'frontend')
with socket.socket() as sock:
    sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
URL=f'http://127.0.0.1:{port}'
PASSWORD='Synthetic-Workspace-Password-2026!'
BRIDGE=os.getenv('PIGE_UI_BRIDGE')=='1'
env={**os.environ,'PYTHONPATH':str(ROOT/'backend'),'DATABASE_URL':'sqlite:///'+str(TEMP/'e2e.db'),
     'ALLOW_SQLITE':'true','APP_ENV':'test','APP_URL':URL,'ALLOWED_HOSTS':'127.0.0.1,localhost',
     'APP_SECRET_KEY':'test-only-workspace-secret-01234567890123456789','SETUP_TOKEN':'test-only-setup-01234567890123456789',
     'STORAGE_PATH':str(TEMP/'files'),'FRONTEND_PATH':str(TEMP/'frontend'),'COOKIE_SECURE':'false'}
subprocess.run([sys.executable,'-m','alembic','upgrade','head'],cwd=ROOT/'backend',env=env,check=True)
log=(OUT/'server.log').open('w')
proc=subprocess.Popen([sys.executable,'-m','uvicorn','app.main:app','--host','127.0.0.1','--port',str(port)],cwd=ROOT/'backend',env=env,stdout=log,stderr=log)
checks=[];errors=[]
def record(message):checks.append(message);print('PASS:',message,flush=True)
def wait_until(predicate: Callable[[], bool], message: str, timeout: float = 10) -> None:
    # Polling pelo cliente: não utiliza o eval do wait_for_function na página.
    # A CSP da aplicação permanece ativa, sem unsafe-eval ou bypass_csp.
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return
        page.wait_for_timeout(50)
    raise AssertionError(message)
try:
    client=httpx.Client(base_url=URL,timeout=30)
    for _ in range(70):
        try:
            if client.get('/health/ready').status_code==200:break
        except httpx.HTTPError:pass
        time.sleep(.1)
    response=client.post('/api/v1/setup',headers={'X-Setup-Token':env['SETUP_TOKEN']},json={
        'admin_name':'Secretaria de Teste','admin_email':'workspace@example.com','admin_password':PASSWORD,
        'company_name':'Mantenedora Exemplo','school_name':'Colégio Exemplo','academic_year':2026})
    assert response.status_code==201,response.text
    login=client.post('/api/v1/auth/login',json={'email':'workspace@example.com','password':PASSWORD}).json()
    headers={'Authorization':'Bearer '+login['access_token']}
    school=client.get('/api/v1/schools',headers=headers).json()[0]
    other=client.post('/api/v1/schools',headers=headers,json={'name':'Unidade Beta de Teste','company_id':school['company_id']})
    assert other.status_code==201,other.text
    other_school=other.json()['id']
    # Ativo sintético para verificar contenção de uma marca vertical, sem logo real.
    logo=Image.new('RGBA',(220,260),'white');draw=ImageDraw.Draw(logo)
    draw.rounded_rectangle((35,15,185,200),radius=16,outline='#84754f',width=6)
    draw.line([(55,110),(110,55),(165,110),(165,180),(55,180),(55,110)],fill='#182a45',width=6)
    draw.rectangle((95,125,125,180),outline='#182a45',width=5)
    draw.text((63,218),'ESCOLA EXEMPLO',fill='#182a45')
    stream=io.BytesIO();logo.save(stream,format='PNG');logo_bytes=stream.getvalue()
    identity=client.get('/api/v1/institution/identity').json()
    data={key:identity[key] for key in ['version','display_name','short_name','primary_color','secondary_color','font_family']}
    data.update(primary_color='#84754f',secondary_color='#182a45',font_family='system')
    response=client.put('/api/v1/institution/identity',headers=headers,data={'payload':json.dumps(data)},files={'logo':('example.png',logo_bytes,'image/png')})
    assert response.status_code==200,response.text
    with sync_playwright() as pw:
        binary=os.getenv('CHROMIUM_PATH') or (None if Path(pw.chromium.executable_path).exists() else shutil.which('chromium'))
        browser=pw.chromium.launch(headless=True,**({'executable_path':binary} if binary else {}),args=['--no-sandbox'])
        context=browser.new_context(viewport={'width':1666,'height':896},locale='pt-BR')
        page=context.new_page();page.set_default_timeout(10000)
        page.on('pageerror',lambda error:errors.append(str(error)))
        if BRIDGE:
            from ui_bridge import install
            install(page,ROOT,URL,OUT)
            page.add_style_tag(content=client.get('/api/v1/institution/theme.css').text)
            # Somente no harness sem HTTP: raster da fixture local, sem redes externas.
            import base64
            data_uri='data:image/png;base64,'+base64.b64encode(logo_bytes).decode()
            page.evaluate("src=>new MutationObserver(()=>{for(const img of document.querySelectorAll('.sidebar-logo')){if(img.src!==src)img.src=src;}}).observe(document.body,{childList:true,subtree:true})",data_uri)
        else:page.goto(URL)
        page.get_by_label('E-mail',exact=True).fill('workspace@example.com')
        page.get_by_label('Senha',exact=True).fill(PASSWORD)
        page.get_by_role('button',name='Entrar na aplicação').click()
        expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
        expect(page.locator('.app-root')).to_have_attribute('aria-busy','false')
        from qa.app_dialogs import verify_dialogs
        verify_dialogs(page, URL, first_access=not BRIDGE, output=OUT)
        record('Confirmação, aviso e justificativa próprios, foco sobre formulário e validação dos campos conferidos')
        wait_until(lambda: page.locator('.sidebar-logo').evaluate('el=>el.complete && el.naturalWidth>0'), 'Logotipo institucional não carregou')
        crest=page.locator('.sidebar-logo').bounding_box();brand=page.locator('.sidebar-brand').bounding_box()
        assert crest and brand and 150 <= crest['height'] <= 164 and brand['height'] >= crest['height'] + 40, (crest, brand)
        assert abs(crest['x'] + crest['width']/2 - brand['x'] - brand['width']/2) <= 1, (crest, brand)
        expect(page.locator('.sidebar-brand .institution-name')).to_have_count(0)
        for selector, edge in [('.sidebar', 'borderRightWidth'),
                               ('.topbar', 'borderBottomWidth'), ('.work-tabs', 'borderBottomWidth')]:
            assert page.locator(selector).evaluate('(el, edge) => getComputedStyle(el)[edge]', edge) == '1px', selector
        assert page.locator('.sidebar-brand').evaluate("el => getComputedStyle(el).borderBottomWidth") == '0px'
        selected_tab = page.get_by_role('tab', name='Visão geral', exact=True)
        expect(selected_tab.locator('svg use')).to_have_attribute('href', '/ui-icons.svg#dashboard')
        assert selected_tab.locator('..').evaluate("el => getComputedStyle(el).boxShadow.includes('inset')")
        assert abs(page.locator('.work-tabs').bounding_box()['height'] - 43) <= 1
        assert crest['x'] >= brand['x'] and crest['y'] >= brand['y']
        assert crest['x'] + crest['width'] <= brand['x'] + brand['width']
        assert crest['y'] + crest['height'] <= brand['y'] + brand['height']
        assert page.locator('.sidebar-logo').evaluate("el => getComputedStyle(el).objectFit === 'contain'")
        guide=page.get_by_role('button',name='Guia de uso',exact=True)
        guide_box=guide.bounding_box();heading=page.get_by_role('heading',name='Visão geral',exact=True).bounding_box()
        assert guide_box and heading and guide_box['x']>=1666*.7 and guide_box['y']<=heading['y']+heading['height'],{'guide':guide_box,'heading':heading}
        assert guide_box['height']>=43.5,guide_box
        assert guide.evaluate("el=>parseFloat(getComputedStyle(el).borderTopWidth)>=1 && parseFloat(getComputedStyle(el).paddingLeft)>=10 && getComputedStyle(el).textDecorationLine==='none'"),'Guia precisa preservar o botão com borda, espaçamento e texto sem sublinhado'
        record('Brasão institucional ampliado e centralizado no menu aberto, sem linha sob a marca nem nome duplicado; Guia de uso à direita do título')
        nav=page.locator('.sidebar-scroll');main=page.locator('#main-content')
        def top(el):return el.evaluate('el=>el.scrollTop')
        def fixed():return page.evaluate("JSON.stringify(['.sidebar-brand','.topbar'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.x,r.y,r.width,r.height]}))")
        def width_ok():assert page.evaluate('document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight+1')
        button=page.get_by_role('button',name='Cadastros',exact=True)
        if button.get_attribute('aria-expanded')=='true':button.click()
        page.screenshot(path=str(OUT/'01-desktop.png'),full_page=True)
        # Com banco vazio, a Visão geral pode caber inteira na área de trabalho.
        # Exercite a rolagem real em uma página de conteúdo, com altura de notebook.
        guide.click()
        expect(page.get_by_role('heading',name='Guia de uso',exact=True)).to_be_visible()
        page.set_viewport_size({'width':1280,'height':640})
        assert main.evaluate('el=>el.scrollHeight > el.clientHeight'), 'O cenário requer conteúdo rolável'
        button.click();expect(page.locator('#cadastres-menu a')).to_have_count(10)
        expect(page.locator('#cadastres-menu').get_by_role('link',name='Produtos e materiais',exact=True)).to_have_attribute('href','#/products')
        before=fixed();main_before=top(main)
        nav.hover();page.mouse.wheel(0,900)
        wait_until(lambda: top(nav)>0, 'O menu deve rolar independentemente')
        assert fixed()==before and top(main)==main_before
        record('Logo fixa: rolar menu não desloca marca, cabeçalho ou conteúdo')
        nav_before=top(nav)
        main.hover();page.mouse.wheel(0,1200)
        wait_until(lambda: top(main)>0, 'O conteúdo principal deve rolar independentemente')
        assert fixed()==before and top(nav)==nav_before
        width_ok();page.screenshot(path=str(OUT/'02-rolagem-independente.png'),full_page=True)
        record('Cabeçalho fixo: conteúdo tem scroll próprio sem rolagem global ou dupla')
        nav.focus();page.keyboard.press('Home')
        wait_until(lambda: top(nav)==0, 'Home deve levar o menu ao início')
        page.keyboard.press('End')
        wait_until(lambda: top(nav)>0, 'O menu deve rolar independentemente')
        record('Menu pode ser percorrido e rolado pelo teclado até o último item')
        page.get_by_role('button',name='Fechar guia Guia de uso',exact=True).click()
        expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
        page.set_viewport_size({'width':1666,'height':896})
        page.locator('aside').get_by_role('link',name='Cadastro único',exact=True).click()
        expect(page.get_by_role('heading',name='Cadastro único',exact=True)).to_be_visible()
        expect(page.locator('aside a[aria-current=page]')).to_have_count(1)
        assert top(main)==0
        hrefs=page.locator('aside use').evaluate_all("els=>els.map(el=>el.getAttribute('href').split('#')[1])")
        import xml.etree.ElementTree as ET
        symbols={el.attrib['id'] for el in ET.parse(ROOT/'frontend/public/ui-icons.svg').getroot() if 'id' in el.attrib}
        assert set(hrefs)<=symbols, set(hrefs)-symbols
        record('Página ativa identificada; rotas preservadas e ícones vetoriais locais resolvidos')
        page.get_by_role('button',name='+ Nova pessoa',exact=True).click()
        expect(page.get_by_role('dialog')).to_be_visible()
        assert page.locator('.workspace').evaluate('el=>el.inert')
        page.keyboard.press('Escape');expect(page.get_by_role('dialog')).to_have_count(0)
        record('Modais de cadastro preservados: fundo inerte e fechamento continuam funcionando')
        page.locator('aside').get_by_role('link',name='Visão geral',exact=True).click()
        # O trilho compartilha a preferência entre as diferentes árvores Vue das guias.
        collapse=page.get_by_role('button',name='Recolher menu lateral',exact=True)
        expand=page.get_by_role('button',name='Expandir menu lateral',exact=True)
        sidebar=page.get_by_role('complementary',name='Navegação da escola')
        def check_sidebar_edge(control, expected_width):
            wait_until(lambda: abs(sidebar.bounding_box()['width'] - expected_width) <= 2,
                       f'O menu deve alcançar {expected_width} pixels')
            side = sidebar.bounding_box()
            toggle = control.bounding_box()
            header = page.locator('.topbar').bounding_box()
            edge = side['x'] + side['width']
            assert abs(toggle['x'] + toggle['width'] / 2 - edge) <= 2, (side, toggle)
            assert abs(header['x'] - edge) <= 2, (side, header)
            assert toggle['width'] == toggle['height'] == 44, toggle
            circle = control.evaluate("el => parseFloat(getComputedStyle(el, '::before').width)")
            assert circle == 26, circle
            center_y = toggle['y'] + toggle['height'] / 2
            expected_y = header['y'] + (header['height'] - 27 if control == collapse else header['height'] / 2)
            assert abs(center_y - expected_y) <= 2, (center_y, expected_y)
        check_sidebar_edge(collapse, 260)
        collapse.click()
        expect(expand).to_have_attribute('aria-expanded','false')
        check_sidebar_edge(expand, 64)
        compact_crest = page.locator('.sidebar-logo').bounding_box()
        assert compact_crest and compact_crest['width'] == compact_crest['height'] == 42, compact_crest
        assert abs(compact_crest['x'] + compact_crest['width']/2 - sidebar.bounding_box()['width']/2) <= 1
        page.screenshot(path=str(OUT/'05-menu-recolhido.png'),full_page=True)
        expect(button).to_have_attribute('aria-expanded','false')
        sidebar.get_by_role('link',name='Matrículas',exact=True).click()
        expect(expand).to_be_visible()
        before_flyout = page.locator('#main-content').bounding_box()
        button.hover()
        expect(button).to_have_attribute('aria-expanded','true')
        cadastro = page.get_by_role('link',name='Cadastro único',exact=True)
        expect(cadastro).to_be_visible()
        assert cadastro.bounding_box()['x'] >= sidebar.bounding_box()['width'] - 1
        assert page.locator('#main-content').bounding_box() == before_flyout
        page.screenshot(path=str(OUT/'06-cadastros-no-trilho.png'),full_page=True)
        page.keyboard.press('Escape')
        expect(cadastro).not_to_be_visible()
        button.focus()
        page.keyboard.press('ArrowRight')
        expect(cadastro).to_be_visible()
        cadastro.click()
        expect(page.get_by_role('heading',name='Cadastro único',exact=True)).to_be_visible()
        check_sidebar_edge(expand, 64)
        expect(cadastro).not_to_be_visible()
        expand.click()
        check_sidebar_edge(collapse, 260)
        assert page.locator('.sidebar-logo').bounding_box() == crest
        record('Trilho mantém a tela no lugar, abre os cadastros por mouse ou teclado e navega sem expandir')
        page.get_by_role('button',name='+ Nova pessoa',exact=True).click()
        page.get_by_role('dialog').get_by_role('textbox').first.fill('Cadastro em edição')
        dialog = page.get_by_role('dialog')
        original = page.viewport_size
        for viewport in ({'width': 1280, 'height': 800}, {'width': 390, 'height': 844}):
            page.set_viewport_size(viewport)
            controls = dialog.locator('.modal-header').evaluate("""header => {
                const minimize = header.querySelector('[data-task-minimize]');
                const close = header.querySelector('[data-dialog-close]');
                const a = minimize.getBoundingClientRect(), b = close.getBoundingClientRect();
                return {ordered: minimize.nextElementSibling === close,
                        separated: a.right <= b.left, sameRow: Math.abs(a.top + a.height / 2 - b.top - b.height / 2) < 3};
            }""")
            assert all(controls.values()), (viewport, controls)
        page.set_viewport_size(original)
        page.get_by_role('button',name='Minimizar',exact=True).click()
        home=page.get_by_role('tab',name='Visão geral',exact=True)
        close_one=page.get_by_role('button',name='Fechar guia Cadastro único',exact=True)
        close_one.click()
        single=page.get_by_role('dialog',name='Fechar esta guia?')
        expect(single).to_contain_text('Cadastro único')
        expect(single.get_by_role('button',name='Voltar')).to_be_focused()
        page.keyboard.press('Escape')
        expect(close_one).to_be_focused()
        close_one.click()
        page.evaluate("location.hash='#/reports'")
        expect(single).not_to_be_visible()
        wait_until(lambda: page.url.endswith('#/people'), 'A navegação com aviso aberto deve preservar o endereço da guia')
        expect(close_one).to_be_focused()
        home.click()
        school_picker=page.get_by_label('Selecionar escola',exact=True)
        school_picker.select_option(other_school)
        change_school=page.get_by_role('dialog',name='Trocar de escola?')
        expect(change_school).to_contain_text('Cadastro único')
        expect(school_picker).to_have_value(school['id'])
        change_school.get_by_role('button',name='Voltar').click()
        expect(school_picker).to_be_focused()
        page.get_by_role('button',name='Sair',exact=True).click()
        quit_dialog=page.get_by_role('dialog',name='Sair da aplicação?')
        expect(quit_dialog).to_contain_text('Cadastro único')
        quit_dialog.get_by_role('button',name='Voltar').click()
        page.get_by_role('tab',name='Cadastro único',exact=True).click()
        expect(page.get_by_role('dialog').get_by_role('textbox').first).to_have_value('Cadastro em edição')
        page.get_by_role('button',name='Minimizar',exact=True).click()
        record('Cancelar fechamento individual, troca de escola e saída preserva rascunho, foco e rota')
        confirmation=page.get_by_role('dialog',name='Fechar as outras guias?')
        home.dblclick()
        expect(confirmation).to_be_visible()
        expect(confirmation).to_contain_text('Cadastro único')
        expect(confirmation).to_contain_text('ainda não salvos')
        expect(confirmation.get_by_role('button',name='Voltar')).to_be_focused()
        page.screenshot(path=str(OUT/'confirmar-fechar-guias.png'))
        page.keyboard.press('Escape')
        expect(confirmation).not_to_be_visible()
        expect(home).to_be_focused()
        expect(page.get_by_role('tablist',name='Tarefas abertas').get_by_role('tab')).to_have_count(3)
        page.get_by_role('tab',name='Cadastro único',exact=True).click()
        expect(page.get_by_role('dialog').get_by_role('textbox').first).to_have_value('Cadastro em edição')
        page.get_by_role('button',name='Minimizar',exact=True).click()
        page.get_by_role('tab',name='Visão geral',exact=True).click()
        page.get_by_role('button',name='Fechar outras guias',exact=True).focus()
        page.keyboard.press('Enter')
        expect(confirmation.get_by_role('button',name='Voltar')).to_be_focused()
        page.keyboard.press('Tab')
        expect(confirmation.get_by_role('button',name='Fechar outras guias')).to_be_focused()
        page.keyboard.press('Enter')
        expect(page.get_by_role('tablist',name='Tarefas abertas').get_by_role('tab')).to_have_count(1)
        expect(home).to_be_focused()
        expect(page.get_by_role('button',name='Fechar outras guias',exact=True)).to_have_count(0)
        sidebar.get_by_role('link',name='Matrículas',exact=True).click()
        home.click()
        home.dblclick()
        confirmation.get_by_role('button',name='Fechar aviso').click()
        expect(home).to_be_focused()
        home.dblclick()
        confirmation.get_by_role('button',name='Fechar outras guias').click()
        expect(page.get_by_role('tablist',name='Tarefas abertas').get_by_role('tab')).to_have_count(1)
        record('Trilho compacto navega e expande grupos; fechar guias protege o rascunho e preserva a inicial')
        collapse.click()
        page.reload()
        expect(expand).to_be_visible()
        page.set_viewport_size({'width':390,'height':844})
        page.get_by_role('button',name='Abrir menu',exact=True).click()
        expect(sidebar).to_be_visible()
        assert sidebar.bounding_box()['width']>200
        page.get_by_role('button',name='Fechar menu',exact=True).click()
        page.set_viewport_size({'width':1280,'height':720})
        expect(expand).to_be_visible()
        expand.click()
        record('Preferência persistente no desktop mantém o drawer completo no celular')
        for width,height in [(1024,768),(768,600),(390,844),(320,640),(640,360)]:
            page.set_viewport_size({'width':width,'height':height})
            width_ok()
            assert page.locator('.topbar').bounding_box()['y']==0
            if width<=800:expect(page.locator('#school-navigation')).not_to_be_visible()
        record('Reflow em 1024, 768, 390 e 320px; janela baixa sem cortar áreas de navegação')
        page.set_viewport_size({'width':390,'height':844})
        main.evaluate('el=>el.scrollTop=0')
        page.screenshot(path=str(OUT/'03-mobile.png'),full_page=True)
        opener=page.get_by_role('button',name='Abrir menu',exact=True);opener.click()
        expect(opener).to_have_attribute('aria-expanded','true')
        expect(page.get_by_role('button',name='Fechar menu',exact=True)).to_be_focused()
        assert page.locator('.main-column').evaluate('el=>el.inert')
        admin_menu=page.get_by_role('button',name='Administração do sistema',exact=True)
        admin_menu.click();expect(admin_menu).to_have_attribute('aria-expanded','true')
        page.locator('aside a:visible').last.focus()
        page.keyboard.press('Tab');expect(page.get_by_role('button',name='Fechar menu',exact=True)).to_be_focused()
        nav.evaluate('el=>el.scrollTop=0')
        wait_until(lambda: page.locator('#school-navigation').evaluate('el=>Math.abs(el.getBoundingClientRect().x)<.5'), 'O menu móvel deve concluir sua abertura')
        page.screenshot(path=str(OUT/'04-menu-mobile.png'),full_page=True)
        page.keyboard.press('Escape')
        expect(opener).to_have_attribute('aria-expanded','false');expect(opener).to_be_focused()
        assert not page.locator('.main-column').evaluate('el=>el.inert')
        record('Drawer mobile contém foco, protege fundo e fecha com Escape devolvendo o foco')
        opener.click();page.locator('aside').get_by_role('link',name='Cadastro único',exact=True).click()
        expect(page.get_by_role('heading',name='Cadastro único',exact=True)).to_be_visible()
        expect(opener).to_have_attribute('aria-expanded','false')
        assert not page.locator('.main-column').evaluate('el=>el.inert')
        opener.click();page.set_viewport_size({'width':1280,'height':720})
        expect(page.locator('.menu-button')).to_have_attribute('aria-expanded','false')
        assert not page.locator('.main-column').evaluate('el=>el.inert')
        record('Navegação mobile e redimensionamento não deixam overlay ou bloqueio residual')
        page.locator('.skip-content').focus();page.keyboard.press('Enter')
        assert page.locator('main').evaluate('el=>el.contains(document.activeElement)')
        page.emulate_media(forced_colors='active',reduced_motion='reduce')
        assert nav.evaluate("el=>getComputedStyle(el).scrollbarWidth")=='auto'
        record('Atalho de conteúdo, alto contraste e movimento reduzido respeitados')
        assert not errors,errors
        (OUT/'results.json').write_text(json.dumps({'status':'passed','checks':checks,'errors':errors,'mode':'ui_api_bridge' if BRIDGE else 'http_e2e','database':'SQLite descartável','not_validated':['HTTP/cookies/CSP/PWA nativos'] if BRIDGE else [],'remote_providers':False},ensure_ascii=False,indent=2))
        browser.close()
except Exception:
    (OUT/'results.json').write_text(json.dumps({'status':'failed','checks':checks,'errors':errors},ensure_ascii=False,indent=2))
    try:page.screenshot(path=str(OUT/'failure.png'),full_page=True)
    except Exception:pass
    raise
finally:
    proc.terminate();proc.wait(timeout=10);log.close();shutil.rmtree(TEMP,ignore_errors=True)
