"""Extensão do E2E HTTP: editor, catálogo de sites, matrícula manual e em lote.
Executada no mesmo contexto sintético de e2e-portal-polished.py.
"""
def verify_workflows(admin,browser,client,headers,base,URL,OUT,record,expect,post,year,group,WEBSITE_URL):
    # Renderer público e prévia devem coincidir; nenhuma imagem ou marca de cliente.
    for title in ('Ciência feita em comunidade','Histórias que atravessam a sala','Aprender com novas perguntas'):
        post('/community-posts',{'title':title,'summary':'Projetos e experiências compartilhados pela comunidade escolar.','content':'Uma publicação sintética para validar o conteúdo público, sua leitura e a organização dos modelos.','status':'published','audience':'public'})
    website=client.get(base+'/website',headers=headers).json()['configuration']
    # Synthetic uploaded asset exercises private preview and public image lifecycle.
    import io
    from PIL import Image
    photo=io.BytesIO();Image.new('RGB',(900,600),'#527a82').save(photo,format='PNG')
    uploaded=client.post(base+'/website/assets',headers=headers,files={'image':('synthetic.png',photo.getvalue(),'image/png')})
    assert uploaded.status_code==201,uploaded.text
    image={k:uploaded.json()[k] for k in ('url','alt','focal_x','focal_y')};image['alt']='Fotografia sintética de teste'
    assert client.get(image['url']).status_code==404
    post('/community-posts',{'title':'Aprender também é compartilhar','summary':'Uma história ilustrada para validar o modelo Comunidade.','content':'Fotografia sintética sem pessoas ou dados reais.','status':'published','audience':'public','image':image})
    assert client.get(image['url']).status_code==200
    design={'configured':True,'header_sticky':True,'mobile_actions':True,'hero_image':image,'hero_gallery':[image,image,image],
        'menu':[{'label':'Educação','url':'#educacao'},{'label':'Contato','url':'#contato'}],
        'sections':[{'id':'educacao','kind':'cards','title':'Etapas de ensino','items':[{'title':'Primeiras descobertas','text':'Conteúdo sintético para validação.','image':image}]},
        {'id':'escola','kind':'split','title':'Nossa escola','text':'Uma apresentação editorial para validar o layout.','image':image},
        {'id':'noticias','kind':'news','title':'Histórias da escola'}, {'id':'agenda','kind':'agenda','title':'Na agenda'}]}
    page=browser.new_page()
    for theme in ('horizon','editorial','culture','campus'):
        payload={k:website[k] for k in ('version','headline','introduction','about','public_url','portal_url','notice')}
        payload.update(design=design,theme=theme,enabled=True,headline='Aprender com curiosidade, crescer em comunidade.',admission_url='https://school.example.test/online.html')
        response=client.post(base+'/website/preview',headers=headers,json=payload);assert response.status_code==200,response.text
        page.set_content(response.json()['html'])
        for width in (320,390,768,1440):
            page.set_viewport_size({'width':width,'height':900})
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(theme,width)
            assert page.locator('.site-header').evaluate("node=>getComputedStyle(node).position")=='sticky'
            if width<=768:
                menu=page.get_by_label('Abrir ou fechar menu',exact=True)
                if menu.is_visible():
                    menu.click();expect(page.get_by_role('navigation',name='Navegação móvel')).to_be_visible();menu.click()
            assert page.locator('footer').evaluate("node=>!['fixed','sticky'].includes(getComputedStyle(node).position)")
            page.screenshot(path=str(OUT/f'website-{theme}-{width}.png'),full_page=True)
    page.close();record('Quatro composições de site renderizadas em 320, 390, 768 e 1440 px sem overflow')
    admin.goto(URL+'/#/community')
    expect(admin.get_by_role('heading',name='Site institucional',exact=True)).to_be_visible()
    sidebar = admin.locator('aside')
    publicity = sidebar.get_by_role('button', name='Publicidade', exact=True)
    if publicity.get_attribute('aria-expanded') == 'false':
        publicity.click()
    sidebar.get_by_role('link', name='Site da escola', exact=True).click()
    catalog_cards = admin.locator('.site-model-cards button')
    expect(catalog_cards).to_have_count(6)
    current=admin.locator('.site-model-current-cards button:visible')
    expect(current).to_have_count(6)
    expect(admin.get_by_text('Versões anteriores',exact=False)).to_have_count(0)
    expect(admin.locator('.site-model-current')).to_have_text('Publicado · Comunidade')
    assert [item.get_attribute('aria-label') for item in current.all()]==['Ganhar Asas','Pátio','Farol','Travessia','Almanaque','Mosaico']
    # A aparência já publicada pode ser editada, sem voltar ao catálogo de novas escolhas.
    admin.get_by_role('button',name='Identidade e textos',exact=True).click()
    expect(admin.get_by_label('Estilo do conteúdo existente',exact=False)).to_have_count(0)
    expect(admin.get_by_label('Exibir CNPJ da mantenedora no rodapé',exact=True)).to_be_disabled()
    expect(admin.locator('.site-footer-editor')).to_contain_text('CNPJ indisponível')
    expect(admin.get_by_role('group',name='Prévia do rodapé')).to_contain_text('Cadastre o endereço da escola')
    admin.get_by_label('Slogan da capa',exact=True).fill('Comunidade em revisão')
    admin.get_by_role('button',name='Salvar rascunho',exact=True).click()
    expect(admin.get_by_text('Rascunho salvo.',exact=False)).to_be_visible()
    previous=client.get(base+'/website',headers=headers).json()['configuration']
    assert previous['draft']['theme']==previous['theme']=='campus'
    assert previous['draft']['headline']=='Comunidade em revisão' and previous['headline']==website['headline']
    admin.get_by_role('button',name='Modelos',exact=True).click()
    expect(admin.locator('.site-model-current')).to_contain_text('Rascunho · Comunidade')
    size=admin.viewport_size
    for width,columns in ((390,1),(768,2),(1440,3)):
        admin.set_viewport_size({'width':width,'height':1100})
        grid=admin.locator('.site-model-cards')
        assert grid.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        assert grid.evaluate('el=>getComputedStyle(el).gridTemplateColumns.split(" ").length')==columns,width
        admin.locator('.site-model-panel').screenshot(path=str(OUT/f'website-catalog-{width}.png'))
    admin.set_viewport_size(size)
    admin.locator('.site-model-panel').screenshot(path=str(OUT/'website-new-models.png'))
    for index, direction in enumerate(('asas','patio','farol','travessia','almanaque','mosaico')):
        with admin.expect_response(lambda response:response.url.endswith('/website/preview-model') and response.request.method=='POST') as response:
            current.nth(index).click()
        assert response.value.status == 200
        assert response.value.json()['website']['design']['direction'] == direction
        expect(admin.frame_locator('.website-preview iframe').locator('h1').first).to_be_visible()
        admin.get_by_role('button',name='Fechar prévia',exact=True).click()
    thumbnails = catalog_cards.locator('img').evaluate_all("""async images => {
        await Promise.all(images.map(image => { image.loading='eager'; return image.decode(); }));
        return images.map(image => [image.currentSrc, image.naturalWidth, image.naturalHeight]);
    }""")
    assert len({url for url, _, _ in thumbnails}) == catalog_cards.count()
    assert all((width, height) == (512, 320) for _, width, height in thumbnails)
    admin.get_by_role('button',name='Pátio',exact=True).click()
    patio = admin.frame_locator('.website-preview iframe')
    expect(patio.locator('h1')).to_have_text('Onde a curiosidade vira brincadeira')
    # Check all three persistent entry points plus the preview toolbar.
    for selector in ['.desktop-nav a[href="/"]', 'a.wordmark', '.site-footer a.footer-link[href="/"]', None]:
        patio.locator('.desktop-nav a[href="/escola"]').click()
        expect(patio.locator('h1')).to_have_text('A escola')
        if selector:
            patio.locator(selector).click()
        else:
            admin.get_by_role('button', name='Voltar ao início', exact=True).click()
        expect(patio.locator('h1')).to_have_text('Onde a curiosidade vira brincadeira')
    admin.get_by_label('Largura da prévia').select_option('390px')
    patio.locator('.mobile-menu summary').click()
    patio.locator('.mobile-menu a[href="/agenda"]').click()
    expect(patio.locator('h1')).to_have_text('Agenda')
    patio.locator('.mobile-menu summary').click()
    patio.locator('.mobile-menu a[href="/"]').click()
    expect(patio.locator('h1')).to_have_text('Onde a curiosidade vira brincadeira')
    admin.get_by_label('Largura da prévia').select_option('100%')
    admin.get_by_role('button', name='Fechar prévia', exact=True).click()
    farol = admin.get_by_role('button',name='Farol',exact=True)
    farol.click()
    expect(farol).to_have_attribute('aria-pressed','true')
    expect(admin.locator('.website-preview iframe')).to_be_visible()
    original_viewport=admin.viewport_size
    admin.set_viewport_size({'width':390,'height':844})
    expect(admin.get_by_role('button',name='Ganhar Asas',exact=True)).to_be_visible()
    assert admin.locator('.website-editor').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    admin.locator('.website-editor').scroll_into_view_if_needed()
    admin.screenshot(path=str(OUT/'configuracao-site-mobile.png'))
    admin.set_viewport_size(original_viewport)
    admin.get_by_role('button',name='Ganhar Asas',exact=True).click()
    admin.get_by_role('button',name='Ver modelo completo sem alterar',exact=True).click()
    expect(admin.frame_locator('iframe[title]').locator('h1')).to_have_text('Aprender é ganhar asas.')
    admin.screenshot(path=str(OUT/'editor-ganhar-asas.png'))
    admin.get_by_role('button',name='Fechar prévia',exact=True).click()
    public_path='/api/v1/public/schools/'+base.split('/')[-1]+'/website'
    original_public=client.get(public_path).json()
    admin.get_by_role('button',name='Farol',exact=True).click()
    before_model_preview=client.get(base+'/website',headers=headers).json()['configuration']
    with admin.expect_response(lambda response:response.url.endswith('/website/preview-model') and response.request.method=='POST') as model_response:
        admin.get_by_role('button',name='Ver modelo completo sem alterar',exact=True).click()
    assert model_response.value.status==200
    resolved_model=model_response.value.json()['website']
    model_pages=[item for item in resolved_model['design']['pages'] if item.get('model_origin','').startswith('farol:')]
    assert len(model_pages)==5 and len(resolved_model['design']['sections'])==4
    preview=admin.frame_locator('iframe[title="Prévia privada do site"]')
    expect(preview.locator('.demonstration-banner')).to_have_count(0)
    expect(preview.locator('h1')).to_have_text(resolved_model['headline'])
    model_map=admin.locator('section[aria-labelledby="model-map-title"]')
    expect(model_map).to_be_visible()
    model_map.locator('summary').click()
    assert len(resolved_model['design']['menu'])==4
    for link in resolved_model['design']['menu']:
        expect(model_map.get_by_text(link['label']+' → '+link['url'],exact=True)).to_be_visible()
        assert link['url'] in {'/'+item['slug'] for item in model_pages}
    # Clicking a local menu link inside srcdoc must remain in private preview,
    # rather than navigate the application domain to a nonexistent public route.
    first_page=model_pages[0]
    with admin.expect_response(lambda response:response.url.endswith('/website/preview?page='+first_page['slug']) and response.request.method=='POST') as menu_response:
        preview.locator('nav a[href="/'+first_page['slug']+'"]:visible').first.click()
    assert menu_response.value.status==200
    expect(preview.locator('h1')).to_have_text(first_page['title'])
    assert client.get(base+'/website',headers=headers).json()['configuration']==before_model_preview
    assert client.get(public_path).json()==original_public
    # Return home so the subsequent selector loop changes each option, including
    # the first internal page, and therefore triggers its change handler.
    with admin.expect_response(lambda response:response.url.endswith('/website/preview') and response.request.method=='POST') as menu_home_response:
        preview.locator('a[href="/"]:visible').first.click()
    assert menu_home_response.value.status==200
    expect(preview.locator('h1')).to_have_text(resolved_model['headline'])
    # The model selector renders every real internal page without applying or saving.
    preview_selector=admin.get_by_label('Página da prévia do modelo',exact=True)
    for item in model_pages:
        with admin.expect_response(lambda response,slug=item['slug']:response.url.endswith('/website/preview?page='+slug) and response.request.method=='POST') as page_response:
            preview_selector.select_option(item['slug'])
        assert page_response.value.status==200
        expect(preview.locator('h1')).to_have_text(item['title'])
        assert client.get(base+'/website',headers=headers).json()['configuration']==before_model_preview
        assert client.get(public_path).json()==original_public
    with admin.expect_response(lambda response:response.url.endswith('/website/preview') and response.request.method=='POST') as home_response:
        preview_selector.select_option('')
    assert home_response.value.status==200
    expect(preview.locator('h1')).to_have_text(resolved_model['headline'])
    assert client.get(base+'/website',headers=headers).json()['configuration']==before_model_preview
    assert client.get(public_path).json()==original_public
    admin.get_by_role('button',name='Aplicar páginas e menu ao rascunho',exact=True).click()
    admin.get_by_role('dialog',name='Site institucional').get_by_role('button',name='Aplicar modelo',exact=True).click()
    expect(admin.get_by_text('Página inicial, novas páginas e menu salvos somente em rascunho.',exact=False)).to_be_visible()
    stored=client.get(base+'/website',headers=headers).json()['configuration']
    assert stored['has_checkpoint'] is True and stored['draft']['design']['composition_version']==2
    assert 'model_checkpoint' not in stored
    assert client.get(public_path).json()==original_public
    admin.screenshot(path=str(OUT/'website-model-editor-applied.png'),full_page=True)
    admin.reload()
    expect(admin).to_have_url(URL+'/#/community/site')
    expect(admin.locator('.website-editor')).to_be_visible()
    expect(admin.get_by_role('button',name='Restaurar cópia original',exact=True)).to_be_visible()
    admin.get_by_role('button',name='Restaurar cópia original',exact=True).click()
    admin.get_by_role('dialog',name='Site institucional').get_by_role('button',name='Restaurar rascunho',exact=True).click()
    expect(admin.get_by_text('Cópia original restaurada e salva no rascunho.',exact=True)).to_be_visible()
    restored=client.get(base+'/website',headers=headers).json()['configuration']
    assert restored['has_checkpoint'] is False and restored['draft']==previous['draft']
    expect(admin.locator('.site-model-current')).to_contain_text('Rascunho · Comunidade')
    expect(catalog_cards).to_have_count(6)
    assert client.get(public_path).json()==original_public
    record('Seis modelos disponíveis, prévia de todas as páginas de Farol, aplicação e restauração do site anterior após recarregar')
    admin.get_by_role('button',name='Menu e capa',exact=True).click()
    admin.get_by_label('Manter cabeçalho no topo durante a rolagem',exact=True).check()
    admin.get_by_label('Exibir barra de ações no celular',exact=True).uncheck()
    admin.get_by_role('button',name='Identidade e textos',exact=True).click()
    admin.get_by_label('Slogan da capa',exact=True).fill('Rascunho privado em revisão')
    admin.get_by_role('button',name='Páginas e seções',exact=True).click()
    admin.get_by_role('button',name='Adicionar página',exact=True).click()
    admin.get_by_label('Título da página',exact=True).fill('Nossa história em comunidade')
    admin.get_by_label('Endereço da página (slug)',exact=True).fill('sobre')
    admin.get_by_label('Apresentação da página',exact=True).fill('Uma página institucional sintética com endereço próprio.')
    admin.get_by_role('button',name='Adicionar seção',exact=True).click()
    admin.locator('details').filter(has=admin.get_by_label('Identificador do link',exact=True)).locator('summary').first.click()
    admin.get_by_label('Título',exact=True).fill('Nossa trajetória')
    admin.get_by_role('button',name='Adicionar página ao menu',exact=True).click()
    admin.get_by_role('button',name='Salvar rascunho',exact=True).click()
    expect(admin.get_by_text('Rascunho salvo.',exact=False)).to_be_visible()
    assert client.get('/api/v1/public/schools/'+base.split('/')[-1]+'/website').json()['website']['headline']!= 'Rascunho privado em revisão'
    assert client.get('/api/v1/public/schools/'+base.split('/')[-1]+'/website?page=sobre').status_code==404
    admin.get_by_role('button',name='Ver prévia do rascunho',exact=True).click()
    expect(admin.locator('iframe[title="Prévia privada do site"]')).to_be_visible()
    draft_frame=admin.frame_locator('iframe[title="Prévia privada do site"]')
    draft_pages=admin.get_by_label('Página da prévia do rascunho',exact=True)
    internal_page_title=draft_pages.locator('option[value="sobre"]').inner_text()
    internal_page_title=internal_page_title.split(' · /',1)[0]
    draft_pages.select_option('sobre')
    expect(draft_frame.locator('h1')).to_have_text(internal_page_title)
    draft_frame.locator('a[href="/"]:visible').first.click()
    expect(draft_frame.locator('h1')).to_have_text('Rascunho privado em revisão')

    admin.get_by_role('button',name='Publicar site',exact=True).click()
    admin.get_by_role('dialog',name='Site institucional').get_by_role('button',name='Publicar site',exact=True).click()
    expect(admin.get_by_text('Site publicado com sucesso.',exact=True)).to_be_visible()
    updated=client.get(public_path).json()['website']
    assert updated['headline']=='Rascunho privado em revisão' and updated['theme']=='campus'
    assert client.get('/api/v1/public/schools/'+base.split('/')[-1]+'/website?page=sobre').status_code==200
    import httpx
    published_page=httpx.get(WEBSITE_URL+'/sobre',headers={'Host':'site.example.test'},timeout=20)
    assert published_page.status_code==200,published_page.text
    assert 'Nossa história em comunidade' in published_page.text and 'Nossa trajetória' in published_page.text
    assert httpx.get(WEBSITE_URL+'/pagina-inexistente',headers={'Host':'site.example.test'},timeout=20).status_code==404
    page=browser.new_page();page.set_content(published_page.text)
    for width in (390,1440):
        page.set_viewport_size({'width':width,'height':900})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.screenshot(path=str(OUT/f'website-internal-page-{width}.png'),full_page=True)
    page.close()
    record('Editor salva página com rota própria, mantém rascunho privado e publica por confirmação; proxy serve /sobre e rejeita página inexistente')
    verify_visits(admin,client,headers,base,OUT,record,expect,WEBSITE_URL)
    verify_enrollment_wizard(admin,URL,OUT,record,expect,post,year,group)
    # Documento sintético criado durante o teste; nenhum anexo real entra no repositório.
    import zipfile,tempfile
    from pathlib import Path
    from pypdf import PdfReader
    with tempfile.TemporaryDirectory() as folder:
        source=Path(folder)/'ficha-sintetica.docx'
        with zipfile.ZipFile(source,'w') as z:
            z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
            z.writestr('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
            z.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>DADOS DO ALUNO — Nome: XXXXXX</w:t></w:r></w:p></w:body></w:document>')
        admin.goto(URL+'/#/contracts')
        admin.get_by_role('button',name='+ Novo modelo',exact=True).click()
        admin.get_by_label('Nome do modelo',exact=True).fill('Ficha sintética com layout')
        admin.get_by_role('tab',name='Opções',exact=True).click()
        admin.get_by_label('Categoria (código)',exact=True).fill('declaration')
        admin.get_by_label('Exigir assinatura A1 automática da escola no PDF',exact=True).uncheck()
        admin.get_by_label('Selecionar DOCX de até 8 MB',exact=True).set_input_files(
            files={'name':'contrato-antigo.doc','mimeType':'application/msword','buffer':b'arquivo de teste'})
        expect(admin.get_by_role('alert')).to_contain_text('Salvar como')
        admin.get_by_label('Selecionar DOCX de até 8 MB',exact=True).set_input_files(source)
        preview=admin.get_by_role('tab',name='Prévia',exact=True)
        expect(preview).to_have_attribute('aria-selected','true',timeout=60000)
        pages=admin.locator('.contract-proof-pages img')
        expect(pages.first).to_be_visible(timeout=60000)
        original=pages.first.get_attribute('src')
        assert original
        admin.get_by_role('tab',name='Vínculos',exact=True).click()
        review=admin.get_by_role('region',name='Revisão do original DOCX')
        expect(review.get_by_label('Campo para esta região',exact=True)).to_have_value('aluno.nome')
        review.get_by_label('Aprovar substituição desta região',exact=True).check()
        preview.click()
        expect(pages.first).to_be_visible(timeout=60000)
        pages.first.evaluate('async image => image.decode()')
        with admin.expect_download() as pending:
            admin.get_by_role('button',name='Baixar PDF',exact=True).click()
        download=pending.value
        assert Path(download.path()).read_bytes().startswith(b'%PDF')
        pdf=PdfReader(download.path())
        expect(pages).to_have_count(len(pdf.pages))
        mapped_text=' '.join(page.extract_text() or '' for page in pdf.pages)
        assert 'DADOS DO ALUNO' in mapped_text and 'XXXXXX' not in mapped_text
        assert pages.first.get_attribute('src')!=original, 'A prévia não refletiu o novo vínculo do DOCX'
        confirmation=admin.get_by_label('Conferi todas as páginas',exact=False)
        confirmation.check()
        admin.get_by_role('tab',name='Opções',exact=True).click()
        admin.get_by_label('Modelo ativo para novas emissões',exact=True).check()
        admin.get_by_role('button',name='Salvar modelo',exact=True).click()
        expect(admin.get_by_text('Modelo salvo. A versão anterior',exact=False)).to_be_visible()
        preview.click()
        expect(pages.first).to_be_visible(timeout=60000)
        expect(confirmation).to_be_checked()
        admin.get_by_role('region',name='Editor do modelo').screenshot(path=str(OUT/'docx-mapping-review.png'))
    record('DOCX importado pela interface, campo revisado, PDF real baixado e modelo ativado após conferência')


def verify_enrollment_wizard(admin,URL,OUT,record,expect,post,year,group):
    for name in ('Pessoa Sintética Lote A','Pessoa Sintética Lote B','Pessoa Sintética Manual'):
        post('/students',{'person':{'name':name,'birth_date':'2000-01-15'}})
    admin.goto(URL+'/#/enrollments')
    title='Assistente de matrícula'
    opener=admin.get_by_role('button',name=title,exact=True)
    workflow=admin.get_by_role('dialog',name=title,exact=True)
    period=workflow.get_by_label('Período destino',exact=True)
    destination=workflow.get_by_label('Turma para a seleção',exact=True)
    date=workflow.get_by_label('Data da matrícula',exact=True)
    enrollment_date='2027-02-02'
    search=workflow.get_by_label('Buscar aluno existente',exact=True)

    def button(name):
        return workflow.get_by_role('button',name=name,exact=True)

    def step(label):
        expect(workflow.locator('[aria-current="step"]')).to_contain_text(label)

    def capture(screen, modal=True):
        original=admin.viewport_size
        for width,height in ((1440,900),(390,844),(320,670)):
            admin.set_viewport_size({'width':width,'height':height})
            admin.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
            assert admin.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(screen,width)
            if modal:
                assert workflow.evaluate("""dialog => {
                    const parts = [dialog, ...dialog.querySelectorAll('.modal-body, .modal-footer')];
                    return parts.every(node => {
                        const box = node.getBoundingClientRect();
                        return box.left >= -1 && box.right <= innerWidth+1 && box.top >= -1 &&
                            box.bottom <= innerHeight+1 && node.scrollWidth <= node.clientWidth+1;
                    });
                }"""),(screen,width)
            if width!=320:
                admin.screenshot(path=str(OUT/f'enrollment-{screen}-{width}.png'),animations='disabled')
        admin.set_viewport_size(original)

    def start():
        opener.click()
        expect(workflow).to_have_attribute('aria-modal','true')
        step('Alunos')
        expect(search).to_be_enabled()
        expect(workflow.get_by_role('radio',name='Individual',exact=True)).to_be_checked()
        expect(button('Avançar')).to_be_disabled()
        assert admin.get_by_role('button',name=title,exact=True,include_hidden=True).evaluate('el=>!!el.closest("[inert]")')
        expect(period).not_to_be_visible()

    def choose(query,names):
        search.fill(query)
        button('Pesquisar').click()
        results=workflow.get_by_role('row').filter(has_text=query)
        expect(results).to_have_count(len(names))
        for name in names:
            results.filter(has_text=name).get_by_role('button',name='Selecionar',exact=True).click()
        expect(button('Avançar')).to_be_enabled()

    def assign():
        button('Avançar').click()
        step('Turma e data')
        expect(search).not_to_be_visible()
        period.select_option(year['id'])
        destination.select_option(group['id'])
        date.fill(enrollment_date)

    def confirm():
        button('Confirmar matrículas').click()
        admin.get_by_role('dialog',name='Criar matrículas em preparação?').get_by_role('button',name='Criar matrículas',exact=True).click()
        step('Resultado')
        expect(button('Concluir')).to_be_enabled()

    # A lista permanece montada e inacessível enquanto o assistente está aberto.
    expect(workflow).to_have_count(0)
    query=admin.get_by_label('Pesquisar na lista',exact=True)
    query.fill('Pessoa Sintética')
    admin.get_by_role('button',name='Aplicar filtros',exact=True).click()
    start()
    admin.keyboard.press('Escape')
    expect(workflow).to_have_count(0)
    expect(opener).to_be_focused()
    expect(query).to_have_value('Pessoa Sintética')
    start()
    workflow.get_by_role('radio',name='Em lote',exact=True).check()
    choose('Pessoa Sintética Lote',('Pessoa Sintética Lote A','Pessoa Sintética Lote B'))
    assign()
    button('Minimizar').click()
    expect(workflow).not_to_be_visible()
    admin.get_by_role('button',name='Retomar formulário',exact=True).click()
    step('Turma e data')
    expect(destination).to_have_value(group['id'])
    capture('batch-destination')
    original=admin.viewport_size
    admin.set_viewport_size({'width':390,'height':844})
    button('Voltar').click()
    step('Alunos')
    expect(search).to_have_value('Pessoa Sintética Lote')
    expect(workflow.get_by_role('radio',name='Em lote',exact=True)).to_be_checked()
    button('Avançar').click()
    expect(period).to_have_value(year['id'])
    expect(destination).to_have_value(group['id'])
    expect(date).to_have_value(enrollment_date)
    button('Simular matrículas').click()
    step('Simulação')
    expect(workflow.get_by_text('2 elegíveis · 0 bloqueados',exact=True)).to_be_visible()
    button('Voltar').click()
    step('Turma e data')
    expect(destination).to_have_value(group['id'])
    expect(date).to_have_value(enrollment_date)
    button('Simular matrículas').click()
    step('Simulação')
    confirm()
    admin.set_viewport_size(original)
    expect(workflow.get_by_text('Matrícula criada em preparação',exact=False)).to_have_count(2)
    workflow.screenshot(path=str(OUT/'enrollment-batch-result.png'))
    button('Concluir').click()
    expect(workflow).to_have_count(0)
    expect(query).to_have_value('Pessoa Sintética')
    expect(admin.get_by_text('Pessoa Sintética Lote B',exact=True)).to_be_visible()
    capture('list',modal=False)
    record('Assistente em lote preserva a seleção e as turmas ao voltar, cria duas matrículas e devolve a lista filtrada')
    start()
    button('Histórico').click()
    expect(button('Retomar')).to_be_visible()
    capture('history')
    button('Retomar').click()
    step('Resultado')
    expect(workflow.get_by_text('Matrícula criada em preparação',exact=False)).to_have_count(2)
    button('Fechar janela').click()
    expect(workflow).to_have_count(0)
    expect(opener).to_be_focused()
    start()
    choose('Pessoa Sintética Manual',('Pessoa Sintética Manual',))
    admin.keyboard.press('Escape')
    button('Continuar editando').click()
    expect(button('Avançar')).to_be_enabled()
    button('Cadastrar aluno').click()
    student_dialog=admin.get_by_role('dialog',name='Cadastrar aluno',exact=True)
    student_dialog.get_by_role('button',name='Fechar janela',exact=True).click()
    expect(student_dialog).to_have_count(0)
    expect(search).to_have_value('Pessoa Sintética Manual')
    expect(button('Avançar')).to_be_enabled()
    capture('students')
    assign()
    workflow.get_by_role('combobox',name='Responsável financeiro',exact=True).select_option(label='O próprio aluno')
    capture('destination')
    button('Simular matrículas').click()
    step('Simulação')
    capture('preview')
    button('Voltar').click()
    expect(workflow.get_by_role('combobox',name='Responsável financeiro',exact=True).locator('option:checked')).to_have_text('O próprio aluno')
    button('Simular matrículas').click()
    step('Simulação')
    confirm()
    expect(button('Financeiro')).to_be_enabled()
    capture('result')
    button('Financeiro').click()
    workflow.get_by_label('Valor por parcela',exact=True).fill('123.45')
    workflow.get_by_label('Quantidade de parcelas',exact=True).fill('1.5')
    expect(workflow.get_by_text('Total: —',exact=False)).to_be_visible()
    workflow.get_by_label('Quantidade de parcelas',exact=True).fill('2')
    workflow.get_by_label('Primeiro vencimento',exact=True).fill('2027-02-10')
    workflow.get_by_label('Descrição',exact=True).fill('Mensalidade sintética')
    collection_mode=workflow.get_by_label('Forma de cobrança',exact=False)
    collection_mode.select_option('provider')
    payment_method=workflow.get_by_label('Meio bancário',exact=False)
    expect(payment_method.locator('option')).to_have_text(['Pix','Boleto'])
    payment_method.select_option('BOLETO')
    workflow.get_by_role('button',name='Solicitar cobranças ao provedor',exact=True).click()
    admin.get_by_role('dialog',name='Solicitar cobranças ao provedor').get_by_role('button',name='Voltar',exact=True).click()
    collection_mode.select_option('manual')
    workflow.get_by_role('button',name='Registrar parcelas pendentes',exact=True).click()
    expect(workflow.get_by_text('Obrigações internas registradas como pendentes.',exact=False)).to_be_visible()
    expect(workflow.get_by_text('Financeiro: 2 obrigações, 2 pendentes',exact=True)).to_be_visible()
    record('Financeiro manual registra duas parcelas reais pendentes sem baixa automática')
    button('Contratos e fichas').click()
    documents=workflow.get_by_role('region',name='Contratos e fichas',exact=True)
    expect(documents.get_by_role('tab',name='Preencher e emitir',exact=True)).to_have_attribute('aria-selected','true')
    expect(documents.get_by_text('Pessoa Sintética Manual',exact=True)).to_be_visible()
    expect(documents.get_by_role('region',name='Modelos e documentos escolares')).to_have_attribute('aria-busy','false')
    record('Assistente manual cria matrícula retomável e abre contratos no contexto da matrícula')
    button('Concluir').click()
    expect(workflow).to_have_count(0)
    expect(query).to_have_value('Pessoa Sintética')


def verify_visits(admin, client, headers, base, out, record, expect, website_url):
    """Agenda de ponta a ponta, em escola sintética sem credenciais de envio."""
    from datetime import datetime, timedelta, timezone
    import httpx
    before = client.get(base + '/website', headers=headers).json()['configuration']
    admin.get_by_role('button', name='Visitas', exact=True).click()
    desk = admin.locator('.visit-desk')
    form_path = '/site/agendar-visita'
    expect(desk.get_by_role('link', name='Ver formulário público')).to_have_attribute(
        'href', 'https://site.example.test' + form_path
    )
    desk.get_by_role('button', name='+ Novo horário', exact=True).click()
    day = (datetime.now(timezone.utc) + timedelta(days=20)).date().isoformat()
    desk.get_by_label('Data da visita', exact=True).fill(day)
    desk.get_by_label('Horário de início', exact=True).fill('09:15')
    with admin.expect_response(lambda r: r.url.endswith('/website/visits') and r.request.method == 'POST') as response:
        desk.get_by_role('button', name='Disponibilizar horário').click()
    slot = response.value.json()
    expect(desk.get_by_text('Disponível', exact=True)).to_be_visible()
    host = {'Host': 'site.example.test'}
    form = httpx.get(website_url + form_path, headers=host, timeout=15)
    assert form.status_code == 200 and slot['id'] in form.text
    visit = httpx.post(
        website_url + form_path, headers={**host, 'Origin': 'https://site.example.test'}, timeout=15,
        data={'slot_id': slot['id'], 'stage': 'Fundamental I', 'name': 'Visitante de Teste',
              'phone': '(71) 99999-2027', 'email': 'visita@example.com', 'consent': 'yes'},
    )
    assert visit.status_code == 201 and 'Solicitação recebida' in visit.text, visit.text
    assert slot['id'] not in httpx.get(website_url + form_path, headers=host, timeout=15).text
    desk.get_by_role('button', name='Atualizar agenda').click()
    expect(desk.get_by_text('Visitante de Teste', exact=True)).to_be_visible()
    expect(desk.get_by_role('link', name='visita@example.com')).to_have_attribute('href', 'mailto:visita@example.com')
    expect(desk.get_by_role('link', name='+55 (71) 99999-2027')).to_have_attribute('href', 'tel:+5571999992027')
    original = admin.viewport_size
    for width in (390, 1440):
        admin.set_viewport_size({'width': width, 'height': 1200})
        assert desk.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        assert desk.locator('.visit-list').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        desk.screenshot(path=str(out / f'website-visits-{width}.png'))
    admin.set_viewport_size(original)
    for action, status in (('Confirmar visita', 'Visita confirmada.'), ('Cancelar visita', 'Visita cancelada.')):
        desk.get_by_role('button', name=action, exact=True).click()
        dialog = admin.get_by_role('dialog', name=action, exact=True)
        dialog.get_by_role('button', name=action, exact=True).click()
        expect(desk.get_by_text(status, exact=True)).to_be_visible()
        if status == 'Visita cancelada.':
            desk.get_by_role('combobox', name='Situação da visita', exact=True).select_option('cancelled')
        expect(desk.get_by_text('WhatsApp · ')).to_be_visible()
    expect(desk.get_by_text('Cancelado', exact=True)).to_be_visible()
    assert client.get(base + '/website/visits', headers=headers).json()['slots'][0]['status'] == 'cancelled'
    assert client.get(base + '/website', headers=headers).json()['configuration'] == before
    record('Agenda recebe solicitação do site, confirma e cancela sem alterar o rascunho ou a publicação')
