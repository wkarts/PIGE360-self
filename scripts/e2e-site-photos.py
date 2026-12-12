#!/usr/bin/env python3
"""Fotografias do site no Gestor, com Ganhar Asas e uma publicação local descartável."""
from pathlib import Path
import re
import runpy

from playwright.sync_api import expect

ui = runpy.run_path(str(Path(__file__).with_name('e2e-usability.py')))
ROOT = Path(__file__).resolve().parents[1]
# Arquivo ilustrativo do próprio catálogo. O envio exercita o fluxo privado do Gestor.
PHOTO = ROOT / 'backend/app/site_model_assets/farol.jpg'
COVER = 'Estudantes montando um robô na oficina de tecnologia'
GALLERY = 'Equipe reunida para a oficina de tecnologia'


def seed(api):
    chosen = next(item for item in api.get('/website/models')['items'] if item['id'] == 'asas')
    api.call('PUT', '/website', {
        **chosen['website'], 'enabled': True, 'public_url': 'https://escola.example.test',
        'portal_url': 'https://portal.example.test',
    })


def check(page, width, output):
    button = ui['button']
    main = page.get_by_role('main')
    panel = main.locator('.community-site-panel')
    cards = panel.locator('.site-photo-card')
    editor = panel.locator('.site-photo-editor')
    full = page.get_by_role('dialog', name='Foto completa')
    preview = panel.locator('.website-preview')
    frame = page.frame_locator('iframe[title="Prévia privada do site"]')
    description = editor.get_by_label('Descrição da imagem')
    focus_x = editor.get_by_label('Foco horizontal')
    focus_y = editor.get_by_label('Foco vertical')
    original_size = page.viewport_size

    def published():
        response = page.request.get('/api/v1/public/website')
        assert response.ok, response.status
        return response.json()['website']['design']

    def capture(name, target):
        target.evaluate("el => el.scrollIntoView({block:'start'})")
        issues = main.evaluate("""el => [...el.querySelectorAll(
                '.site-photo-card,.site-photo-editor,.site-photo-crop,.website-preview,.website-editor'
            )].filter(item => item.clientWidth && item.scrollWidth > item.clientWidth + 1)
              .map(item => [item.className, item.scrollWidth, item.clientWidth])""")
        assert not issues, (name, page.viewport_size, issues)
        ui['layout'](page, name, output)

    def layouts(name, target):
        capture(name, target)
        for mobile in (390, 320):
            page.set_viewport_size({'width': mobile, 'height': 844})
            capture(name, target)
        page.set_viewport_size(original_size)

    def verify_crop(alt, x, y):
        image = frame.get_by_alt_text(alt, exact=True)
        expect(image).to_be_visible()
        expect(image).to_have_css('object-position', f'{x}% {y}%')
        expect(image).to_have_attribute('src', re.compile('^data:image/png;base64,'))
        image.evaluate('el => el.decode()')

    def cancel():
        button(editor, 'Cancelar').click()
        expect(editor).to_be_hidden()

    def enlarge(control, alt, source, escape=False, screenshot=None):
        control.click()
        expect(full).to_be_visible()
        image = full.get_by_alt_text(alt, exact=True)
        expect(image).to_have_attribute('src', source)
        image.evaluate('img => img.decode()')
        expect(image).to_be_in_viewport(ratio=0.99)
        if screenshot:
            ui['layout'](page, screenshot, output)
        if escape:
            page.keyboard.press('Escape')
        else:
            button(full, 'Fechar').click()
        expect(full).to_be_hidden()

    def published_gallery(cover):
        button(panel, 'Publicada').click()
        expect(button(panel, 'Publicada')).to_have_attribute('aria-pressed', 'true')
        for label in ('Editar imagem', 'Salvar rascunho', 'Publicar site'):
            expect(button(panel, label)).to_have_count(0)
        enlarge(cards.first.locator('.site-photo-thumb'), cover['alt'], cover['url'])
        expect(editor).to_be_hidden()
        button(panel, 'Em edição').click()
        expect(cards.first.locator('img')).to_have_attribute('alt', COVER)

    page.evaluate("location.hash='#/community/site'")
    before = published()
    assert before['direction'] == 'asas'
    button(panel, 'Editar imagens').click()
    expect(cards.first).to_be_visible()
    expect(cards.filter(has_text='Quando brincar é descobrir')).to_have_count(1)
    expect(cards.filter(has_text='Um livro, muitos finais')).to_have_count(1)
    expect(cards.filter(has_text='Biblioteca')).to_have_count(1)
    for item in cards.all():
        expect(button(item, 'Editar imagem')).to_be_visible()
    cards.first.locator('img').evaluate('img => img.decode()')
    layouts('fotos-por-posicao', panel.locator('.site-editor-guides'))
    selection = panel.locator('.site-photo-gallery select').first
    selection.select_option('escola')
    expect(cards.filter(has_text='Biblioteca')).to_have_count(1)
    expect(cards.filter(has_text='Quando brincar é descobrir')).to_have_count(0)
    selection.select_option('*')

    # O atalho da identidade deve abrir a mesma capa. Cancelar preserva o modelo.
    button(panel, 'Identidade e textos').click()
    button(panel, 'Editar imagem da capa').click()
    expect(description).to_have_value(before['hero_image']['alt'])
    description.fill('Alteração descartada')
    cancel()
    button(panel, 'Fotografias').click()
    cards.first.locator('.site-photo-thumb').click()
    expect(description).to_have_value(before['hero_image']['alt'])
    with page.expect_response(lambda resp: resp.url.endswith('/website/assets') and
                              resp.request.method == 'POST') as upload:
        editor.locator('input[type=file]').set_input_files(PHOTO)
    assert upload.value.status == 201
    asset = upload.value.json()['url']
    assert page.request.get(asset).status == 404
    crops = editor.locator('.site-photo-crop')
    expect(crops).to_have_count(2)
    expect(crops.first).to_have_attribute('src', re.compile('^data:image/jpeg;base64,'))
    assert crops.first.evaluate('async image => { await image.decode(); return image.naturalWidth; }') > 120
    expect(description).to_be_enabled()
    description.fill(COVER)
    focus_x.fill('72')
    focus_y.fill('32')
    for crop in crops.all():
        expect(crop).to_have_css('object-position', '72% 32%')
    layouts('enquadramento', editor)
    enlarge(button(editor, 'Ampliar foto'), COVER, crops.first.get_attribute('src'),
            escape=True, screenshot='foto-ampliada')
    expect(description).to_have_value(COVER)

    # A revisão usa o HTML do próprio site, sem divulgar o arquivo antes da publicação.
    button(editor, 'Ver prévia da página').click()
    expect(preview).to_be_visible()
    screen = preview.get_by_label('Largura da prévia')
    screen.select_option('100%')
    verify_crop(COVER, 72, 32)
    assert preview.locator('iframe').bounding_box()['width'] > 800
    capture('previa-computador', preview)
    screen.select_option('390px')
    verify_crop(COVER, 72, 32)
    assert abs(preview.locator('iframe').bounding_box()['width'] - 390) <= 1
    capture('previa-celular', preview)
    button(preview, 'Voltar à imagem').click()
    expect(description).to_have_value(COVER)
    button(editor, 'Aplicar imagem').click()
    expect(editor).to_be_hidden()
    assert published() == before

    # A mesma imagem pode ser reutilizada em outra posição sem alterar o texto da capa.
    button(cards.filter(has_text='Um livro, muitos finais'), 'Editar imagem').click()
    editor.get_by_text('Escolher da biblioteca', exact=True).click()
    button(editor, 'Usar esta imagem').first.click()
    description.fill(GALLERY)
    focus_x.fill('40')
    focus_y.fill('64')
    button(editor, 'Aplicar imagem').click()
    expect(editor).to_be_hidden()
    button(panel, 'Salvar rascunho').click()
    expect(page.get_by_text('Rascunho salvo.', exact=False)).to_be_visible()
    assert published() == before
    assert page.request.get(asset).status == 404

    page.reload()
    button(panel, 'Fotografias').click()
    published_gallery(before['hero_image'])
    button(cards.first, 'Editar imagem').click()
    expect(description).to_have_value(COVER)
    expect(focus_x).to_have_value('72')
    expect(focus_y).to_have_value('32')
    cancel()
    button(cards.filter(has_text='Ideias que ganham movimento'), 'Editar imagem').click()
    button(editor, 'Ver prévia da página').click()
    expect(frame.locator('.asas-panel').filter(has_text='Ideias que ganham movimento')).to_be_visible()
    button(preview, 'Voltar à imagem').click()
    cancel()
    button(cards.filter(has_text='Biblioteca'), 'Editar imagem').click()
    button(editor, 'Ver prévia da página').click()
    expect(frame.locator('h1')).to_have_text('A escola')
    button(preview, 'Voltar à imagem').click()
    cancel()
    button(panel, 'Páginas e seções').click()
    panel.locator('summary').filter(has_text='Por dentro da escola').click()
    panel.locator('summary').filter(has_text='Um livro, muitos finais').click()
    panel.locator('.site-photo-inline').get_by_alt_text(GALLERY, exact=True).click()
    expect(description).to_have_value(GALLERY)
    expect(focus_x).to_have_value('40')
    expect(focus_y).to_have_value('64')
    cancel()
    expect(button(panel, 'Páginas e seções')).to_have_attribute('aria-pressed', 'true')
    button(panel, 'Fotografias').click()
    button(panel, 'Publicar site').click()
    button(page.get_by_role('dialog', name='Site institucional'), 'Publicar site').click()
    expect(page.get_by_text('Site publicado com sucesso.', exact=True)).to_be_visible()
    live = published()
    assert live['pages'] == before['pages']
    assert live['sections'][0] == before['sections'][0]
    cover = live['hero_image']
    gallery = next(section for section in live['sections'] if section['kind'] == 'gallery')['items'][0]['image']
    for row, alt, x, y in [(cover, COVER, 72, 32), (gallery, GALLERY, 40, 64)]:
        assert (row['url'], row['alt'], row['focal_x'], row['focal_y']) == (asset, alt, x, y)
    published_gallery(cover)
    assert page.request.get(asset).status == 200

    button(panel, 'Menu e capa').click()
    nav = panel.locator('[data-site-guide=navigation]')
    cover_image = nav.locator('.site-photo-inline img').first
    expect(cover_image).to_have_attribute('alt', COVER)
    expect(nav.locator('.site-menu-photos img').first).to_be_visible()
    layouts('menu-e-capa', nav.locator('.site-photo-inline').first)
    layouts('imagens-do-menu', nav.locator('.site-menu-photos').first)
    button(panel, 'Identidade e textos').click()
    sample = panel.locator('.site-cover-sample')
    expect(sample.locator('img')).to_have_attribute('alt', COVER)
    panel.locator('[data-cover-title]').fill('Educar é\nabrir caminhos.')
    expect(sample.locator('em')).to_have_text('abrir caminhos.')
    expect(sample.locator('img')).to_have_attribute('src', re.compile('^data:image/jpeg;base64,'))
    sample.evaluate('el => el.ownerDocument.fonts.ready.then(() => true)')
    layouts('capa-com-slogan', panel.locator('.site-cover-editor'))
    button(panel, 'Ver prévia da capa').click()
    highlight = frame.locator('.asas-highlight')
    expect(highlight).to_have_text('abrir caminhos.')
    assert highlight.evaluate('''async el => {
        const fonts = await el.ownerDocument.fonts.load('700 30px "Caveat Asas"');
        return fonts.length > 0 && fonts.every(font => font.status === 'loaded');
    }''')
    screen.select_option('100%')
    capture('slogan-manuscrito', preview)
    button(preview, 'Editar imagens na prévia').click()
    hero = frame.locator('button[data-edit-photo=hero_image]')
    expect(hero).to_be_visible()
    hero.click()
    expect(description).to_have_value(COVER)
    expect(focus_x).to_have_value('72')
    cancel()
    assert published() == live


if __name__ == '__main__':
    ui['run_scenarios'](check, 'Fotografias, recorte e publicação do site', [(1440, 1000)], prepare=seed)
