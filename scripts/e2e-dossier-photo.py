#!/usr/bin/env python3
"""Foto no cadastro de Alunos e Pessoas: ações, diálogos, persistência e layout. Dados sintéticos; sem provedores externos."""
import base64, json, os, shutil, socket, subprocess, sys, tempfile, time
from pathlib import Path
from io import BytesIO
from PIL import Image, ImageDraw
import httpx
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
OUT=Path(os.environ.get('PIGE_PHOTO_EVIDENCE', ROOT/'evidence/student-photo'));OUT.mkdir(parents=True,exist_ok=True)
TEMP=Path(tempfile.mkdtemp(prefix='pige-cadastres-'))
with socket.socket() as sock:
    sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
URL=f'http://127.0.0.1:{port}'
PASSWORD='Synthetic-Cadastres-Password-2026!'
env={**os.environ,'PYTHONPATH':str(ROOT/'backend'),'DATABASE_URL':'sqlite:///'+str(TEMP/'e2e.db'),
     'ALLOW_SQLITE':'true','APP_ENV':'test','APP_URL':URL,'ALLOWED_HOSTS':'127.0.0.1,localhost',
     'APP_SECRET_KEY':'test-only-cadastres-secret-01234567890123456789','SETUP_TOKEN':'test-only-setup-01234567890123456789',
     'STORAGE_PATH':str(TEMP/'files'),'FRONTEND_PATH':str(ROOT/'frontend/dist'),'COOKIE_SECURE':'false',
     'INTEGRATION_ENCRYPTION_KEY':base64.urlsafe_b64encode(b'0'*32).decode()}
subprocess.run([sys.executable,'-m','alembic','upgrade','head'],cwd=ROOT/'backend',env=env,check=True)
log=(OUT/'server.log').open('w')
proc=subprocess.Popen([sys.executable,'-m','uvicorn','app.main:app','--host','127.0.0.1','--port',str(port)],cwd=ROOT/'backend',env=env,stdout=log,stderr=log)
errors=[]
def record(message):print('PASS:',message,flush=True)
try:
    client=httpx.Client(base_url=URL,timeout=30,trust_env=False)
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
    def portrait(background):
        image=Image.new('RGB',(160,200),background)
        draw=ImageDraw.Draw(image)
        draw.ellipse((52,26,108,88),fill='#f7ceaa')
        draw.rounded_rectangle((35,99,125,178),radius=30,fill='#3b5276')
        draw.text((41,184),'FOTO DE TESTE',fill='#1a2940')
        output=BytesIO()
        image.save(output,'PNG')
        return output.getvalue()
    def api(method, path, **kwargs):
        response=client.request(method,base+path,headers=headers,**kwargs)
        response.raise_for_status()
        return response.json()

    student=api('POST','/students',json={'person':{'name':'Alice Modelo (fictícia)','birth_date':'2015-04-12'}})
    pid=student['person']['id']
    image_file={'file':('retrato-original.png',portrait('#e5effc'),'image/png')}
    old=api('POST',f'/persons/{pid}/photo',files=image_file)['photo_file_id']
    examples={
        'Pais e responsáveis':api('POST','/persons',json={'name':'Responsável de teste','is_guardian':True})['id'],
        'Professores':api('POST','/teachers',json={'person':{'name':'Professor de teste'}})['person']['id'],
        'Funcionários':api('POST','/employees',json={'person':{'name':'Funcionário de teste'}})['person']['id'],
        **{label:api('POST','/business-persons/'+kind,json={'person':{'name':label+' de teste'}})['id']
           for label,kind in [('Fornecedores','supplier'),('Prestadores de serviços','service_provider'),('Clientes','customer'),('Sócios','partner')]},
    }
    for person_id in examples.values():
        api('POST',f'/persons/{person_id}/photo',files=image_file)

    def photo_id():
        return api('GET',f'/persons/{pid}/dossier')['person']['photo_file_id']

    with sync_playwright() as pw:
        binary=os.getenv('CHROMIUM_PATH') or (None if Path(pw.chromium.executable_path).exists() else shutil.which('chromium'))
        browser=pw.chromium.launch(headless=True,**({'executable_path':binary} if binary else {}),args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
        context=browser.new_context(viewport={'width':1440,'height':960},locale='pt-BR',permissions=['camera'])
        page=context.new_page()
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(URL)
        page.get_by_label('E-mail',exact=True).fill('cadastres@example.com')
        page.get_by_label('Senha',exact=True).fill(PASSWORD)
        page.get_by_role('button',name='Entrar na aplicação').click()
        expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
        menu=page.get_by_role('button',name='Cadastros',exact=True)
        if menu.get_attribute('aria-expanded')=='false':menu.click()

        def open_editor(area, person='Alice Modelo'):
            # Salvar fecha o diálogo antes de completar a atualização da guia.
            expect(page.locator('.app-root:visible')).to_have_attribute('aria-busy','false')
            page.locator('aside').get_by_role('link',name=area,exact=True).click()
            row=page.get_by_role('row',name=person,exact=False)
            row.get_by_role('button',name='Editar cadastro' if area=='Alunos' else 'Editar →',exact=True).click()
            editor=page.locator('#main-dialog:visible')
            expect(editor.locator('#modal-field-photo')).to_have_count(1)
            expect(editor.get_by_role('button',name='Tirar foto',exact=True)).to_be_enabled()
            expect(editor.get_by_role('button',name='Escolher arquivo',exact=True)).to_have_count(1)
            expect(editor.locator('.form-section-nav')).not_to_contain_text(person)
            return editor

        editor=open_editor('Alunos')
        thumb=editor.get_by_role('button',name='Ampliar foto do cadastro',exact=True)
        expect(thumb).to_be_visible()
        expect(editor.locator('img')).to_have_count(1)
        expect(thumb.locator('img')).to_have_css('object-fit','contain')
        page.screenshot(path=str(OUT/'alunos-desktop.png'))
        thumb.focus()
        page.keyboard.press('Enter')
        viewer=page.get_by_role('dialog',name='Foto do cadastro',exact=True)
        expect(viewer).to_be_visible()
        expect(viewer.get_by_role('img')).to_have_css('object-fit','contain')
        page.screenshot(path=str(OUT/'alunos-foto-ampliada.png'))
        page.keyboard.press('Escape')
        expect(viewer).to_have_count(0)
        expect(thumb).to_be_focused()
        record('Alunos: um retrato proporcional; ampliação por teclado e retorno do foco')

        editor.get_by_role('button',name='Tirar foto',exact=True).click()
        expect(page.locator('video')).to_be_visible()
        page.get_by_role('button',name='Fotografar',exact=True).click()
        page.get_by_role('button',name='Usar foto',exact=True).click()
        expect(page.locator('video')).to_have_count(0)
        expect(editor.get_by_role('status')).to_contain_text('Nova foto ao salvar')
        assert photo_id()==old
        with page.expect_file_chooser() as chooser:
            editor.get_by_role('button',name='Escolher arquivo',exact=True).click()
        chooser.value.set_files({'name':'retrato-substituto.png','mimeType':'image/png','buffer':portrait('#fce9dd')})
        expect(editor.get_by_role('status')).to_contain_text('Nova foto ao salvar')
        assert photo_id()==old
        editor.get_by_role('button',name='Minimizar',exact=True).click()
        expect(editor).not_to_be_visible()
        page.get_by_role('button',name='Retomar formulário',exact=False).click()
        expect(editor.get_by_role('status')).to_contain_text('Nova foto ao salvar')
        editor.get_by_role('button',name='Salvar',exact=True).click()
        expect(editor).to_have_count(0)
        replacement=photo_id()
        assert replacement and replacement!=old
        record('Câmera, seleção de arquivo, minimizar/retomar e persistência da substituição')

        editor=open_editor('Cadastro único')
        thumb=editor.get_by_role('button',name='Ampliar foto do cadastro',exact=True)
        expect(thumb).to_be_visible()
        page.screenshot(path=str(OUT/'pessoas-desktop.png'))
        page.set_viewport_size({'width':390,'height':844})
        expect(thumb).to_be_in_viewport()
        assert editor.evaluate('e => e.scrollWidth === e.clientWidth')
        expect(editor.get_by_role('button',name='Salvar',exact=True)).to_be_in_viewport()
        page.screenshot(path=str(OUT/'pessoas-mobile.png'))
        page.set_viewport_size({'width':390,'height':400})
        expect(editor.locator('..')).to_have_css('height','400px')
        expect(editor.get_by_role('button',name='Salvar',exact=True)).to_be_in_viewport()
        expect(editor.locator('.form-section-nav')).to_have_css('overflow-y','auto')
        assert editor.locator('.modal-body').bounding_box()['height']>60
        expect(thumb).to_be_in_viewport()
        page.set_viewport_size({'width':390,'height':844})
        thumb.click()
        expect(viewer).to_be_visible()
        viewer.get_by_role('button',name='Fechar foto').click()
        expect(thumb).to_be_focused()
        remove=editor.get_by_role('button',name='Excluir foto',exact=True)
        expect(remove).to_have_count(1)
        remove.click()
        confirmation=page.get_by_role('dialog',name='Excluir foto?',exact=True)
        confirmation.get_by_role('button',name='Voltar',exact=True).click()
        expect(thumb).to_be_visible()
        remove.click()
        confirmation.get_by_role('button',name='Marcar para excluir').click()
        expect(editor.get_by_role('status')).to_have_text('A foto será removida ao salvar.')
        assert photo_id()==replacement
        editor.get_by_role('button',name='Cancelar',exact=True).click()
        page.get_by_role('dialog',name='Descartar alterações?',exact=True).get_by_role('button',name='Descartar alterações',exact=True).click()
        expect(editor).to_have_count(0)
        assert photo_id()==replacement
        record('Pessoas: sem sobreposição no celular; cancelar preserva a foto salva')

        page.set_viewport_size({'width':1440,'height':960})
        editor=open_editor('Cadastro único')
        editor.get_by_role('button',name='Excluir foto',exact=True).click()
        confirmation.get_by_role('button',name='Marcar para excluir').click()
        editor.get_by_role('button',name='Salvar',exact=True).click()
        expect(editor).to_have_count(0)
        assert photo_id() is None
        editor=open_editor('Alunos')
        page.set_viewport_size({'width':390,'height':844})
        expect(editor.get_by_text('Sem foto',exact=True)).to_be_in_viewport()
        expect(editor.get_by_role('button',name='Excluir foto',exact=True)).to_have_count(0)
        page.screenshot(path=str(OUT/'alunos-sem-foto-mobile.png'))
        record('Exclusão efetivada só ao salvar e refletida nos dois cadastros')
        editor.get_by_role('button',name='Cancelar',exact=True).click()
        page.set_viewport_size({'width':1440,'height':960})
        for area,person_name in [('Pais e responsáveis','Responsável de teste'),('Professores','Professor de teste'),
                                ('Funcionários','Funcionário de teste'),
                                *((area,area+' de teste') for area in ('Fornecedores','Prestadores de serviços','Clientes','Sócios'))]:
            editor=open_editor(area,person_name)
            expect(editor.get_by_role('button',name='Ampliar foto do cadastro')).to_be_visible()
            expect(editor.locator('img')).to_have_count(1)
            expect(editor.get_by_role('button',name='Excluir foto')).to_have_count(1)
            if area=='Fornecedores':
                page.screenshot(path=str(OUT/'fornecedor-desktop.png'))
                editor.get_by_role('button',name='Excluir foto').click()
                confirmation.get_by_role('button',name='Marcar para excluir').click()
                editor.get_by_role('button',name='Salvar',exact=True).click()
                expect(editor).to_have_count(0)
                assert api('GET','/persons/'+examples[area]+'/dossier')['person']['photo_file_id'] is None
            else:
                editor.get_by_role('button',name='Cancelar',exact=True).click()
        record('Mesmo componente nas entradas de responsáveis, professores, funcionários e quatro vínculos comerciais')
        assert not errors,errors
finally:
    proc.terminate()
    proc.wait(timeout=15)
    log.close()
    shutil.rmtree(TEMP,ignore_errors=True)
