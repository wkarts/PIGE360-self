#!/usr/bin/env python3
"""Configuração de métricas do Gestor com API real, site sintético e SQLite isolado."""
from pathlib import Path
import runpy

from playwright.sync_api import expect

ui = runpy.run_path(str(Path(__file__).with_name('e2e-usability.py')))
values = {
    'google_analytics_id': 'G-TESTE23456',
    'google_ads_id': 'AW-123456789',
    'google_ads_conversion_label': 'Visita_Exemplo1',
    'google_tag_manager_id': 'GTM-TESTE123',
    'meta_pixel_id': '123456789012345',
    'privacy_url': 'https://escola.example.test/privacidade',
    'google_site_verification': 'VerificacaoGoogleExemplo',
    'meta_domain_verification': 'VerificacaoMetaExemplo',
}


def seed(api):
    api.call('PUT', '/website', {
        'enabled': True, 'theme': 'horizon', 'headline': 'Uma escola para todos',
        'public_url': 'https://escola.example.test', 'portal_url': 'https://portal.example.test',
        'design': {'direction': 'asas'},
    })


def check(page, width, output):
    page.evaluate("location.hash='#/community/site'")
    panel = page.locator('.community-site-panel')
    editor = panel.locator('.site-marketing')
    dialog = page.get_by_role('dialog', name='Site institucional')
    button = ui['button']

    def field(key):
        return editor.locator(f'input[name="{key}"]')

    def public_config():
        response = page.request.get('/api/v1/public/website')
        assert response.ok, response.status
        return response.json()['website']['design'].get('marketing', {})

    def open_marketing():
        tab = button(panel, 'Marketing e métricas')
        expect(tab).to_be_enabled()
        tab.click()
        expect(editor).to_be_visible()

    def publish():
        button(panel, 'Publicar site').click()
        button(dialog, 'Publicar site').click()
        expect(page.get_by_text('Site publicado com sucesso.', exact=True)).to_be_visible()

    def save():
        button(panel, 'Salvar rascunho').click()
        expect(page.get_by_text('Rascunho salvo.', exact=False)).to_be_visible()

    open_marketing()
    expect(editor.locator('input')).to_have_count(len(values))
    expect(button(editor, 'Limpar configuração')).to_be_disabled()
    assert not public_config()
    for key, invalid in [('google_analytics_id', '<script>'), ('google_ads_conversion_label', 'SemAds'),
                         ('privacy_url', 'https://nome:senha@example.test'), ('meta_pixel_id', 'ABCD'),
                         ('privacy_url', 'https://escola.example.test/%253Cscript%253E')]:
        field(key).fill(invalid)
        expect(field(key)).to_have_attribute('aria-invalid', 'true')
        button(panel, 'Publicar site').click()
        expect(field(key)).to_be_focused()
        expect(dialog).to_have_count(0)
        field(key).fill('')
    for key, value in values.items():
        field(key).fill(value)
    expect(editor.locator('[aria-invalid=true]')).to_have_count(0)
    expect(editor.get_by_text('Confira as tags do contêiner.', exact=False)).to_be_visible()
    save()
    assert not public_config(), 'Salvar não pode alterar o site no ar'
    page.reload()
    open_marketing()
    for key, value in values.items():
        expect(field(key)).to_have_value(value)
    page.locator('main').evaluate('main => main.scrollTop = 0')
    assert editor.evaluate('el => el.scrollWidth <= el.clientWidth + 1')
    ui['layout'](page, 'marketing', output)
    if output and width < 500:
        for label, target in [('campos', editor.locator('.site-marketing-group').first),
                              ('dominio', editor.locator('.site-marketing-group').last)]:
            target.evaluate("el => el.scrollIntoView({block:'start'})")
            ui['layout'](page, 'marketing-' + label, output)
    button(panel, 'Ver prévia do rascunho').click()
    frame = page.locator('.website-preview iframe')
    expect(frame).to_be_visible()
    html = frame.get_attribute('srcdoc')
    assert html and all(value not in html for value in values.values())
    assert 'googletagmanager.com' not in html and 'connect.facebook.net' not in html
    button(page, 'Fechar prévia').click()
    publish()
    assert public_config() == values
    button(editor, 'Limpar configuração').click()
    button(dialog, 'Voltar').click()
    expect(field('meta_pixel_id')).to_have_value(values['meta_pixel_id'])
    button(editor, 'Limpar configuração').click()
    button(dialog, 'Limpar configuração').click()
    for key in values:
        expect(field(key)).to_have_value('')
    save()
    assert public_config() == values
    publish()
    assert not public_config()
    page.reload()
    open_marketing()
    expect(button(editor, 'Limpar configuração')).to_be_disabled()


if __name__ == '__main__':
    ui['run_scenarios'](check, 'Marketing e métricas', [(1440, 1152), (390, 844), (320, 740)], prepare=seed)
