"""Privacidade da mantenedora e localização da unidade nos sites institucionais."""
from html import escape
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import pytest

from app import developer_credits as credits
from app.school_website import WebsiteInput, resolve_website_model, website_values
from app.website_models import WEBSITE_MODEL_IDS
from app.website_render import render
from conftest import API
from test_school_community import role_api
from test_school_website_domains import website

CNPJ = '11.222.333/0001-81'
DIGITS = '11222333000181'
ADDRESS = 'Rua das Letras & Artes, 12, sala #3, Centro, Cidade Exemplo – BA, 00000-000'


def school_api(client, admin, document=DIGITS, address=ADDRESS):
    company = client.post('/api/v1/companies', headers=admin, json={
        'name': 'ZZ Mantenedora de teste', 'document': document, 'address': 'Sede em outro município',
    })
    assert company.status_code == 201
    school = client.post('/api/v1/schools', headers=admin, json={
        'name': 'Escola da cidade', 'company_id': company.json()['id'], 'address': address,
    })
    assert school.status_code == 201
    return API(client, admin, school.json())


def test_public_disclosure_requires_publishing_change_and_uses_only_school_record(client, admin):
    api = school_api(client, admin)
    footer = api.get('/website')['footer']
    assert footer['cnpj'] == CNPJ and footer['address'] == ADDRESS
    maps = urlsplit(footer['map_url'])
    assert maps.scheme == 'https' and maps.hostname == 'www.google.com'
    assert parse_qs(maps.query) == {'api': ['1'], 'query': [ADDRESS]} and not maps.fragment
    role_api(api, 'teacher').call('GET', '/website', expect=403)
    host = 'rodape-' + uuid4().hex + '.example.test'
    config = {**website('Escola da cidade', host), 'design': {'composition_version': 2, 'direction': 'asas'}}
    settings = api.call('PUT', '/website', config)

    def published():
        response = client.get('/api/v1/public/website/by-host', headers={'X-Website-Host': host})
        assert response.status_code == 200
        assert 'Sede em outro município' not in response.text
        return response.json()

    def hidden():
        page = published()
        assert 'cnpj' not in page['school'] and CNPJ not in str(page) and DIGITS not in str(page)
        assert escape(ADDRESS) in page['html'] and escape(footer['map_url']) in page['html']

    hidden()
    config['version'] = settings['version']
    config['design']['show_cnpj'] = True
    draft = api.call('PUT', '/website/draft', config)
    assert CNPJ not in str(draft) and DIGITS not in str(draft)
    assert CNPJ in api.post('/website/preview', config, 200)['html']
    hidden()
    changed = api.post('/website/publish', {'version': draft['version']}, 200)
    page = published()
    assert page['school']['cnpj'] == CNPJ and page['html'].count(CNPJ) == 1
    assert DIGITS not in str(page)
    # Um editor anterior ao campo não deve desfazer a escolha explícita do gestor.
    config['design'].pop('show_cnpj')
    preserved = api.call('PUT', '/website', {**config, 'version': changed['version']})
    assert published()['school']['cnpj'] == CNPJ
    config['design']['show_cnpj'] = False
    api.call('PUT', '/website', {**config, 'version': preserved['version']})
    hidden()
    api.update_school(address='Rua da nova escola, 25')
    moved = published()
    assert 'Rua da nova escola, 25' in moved['html'] and escape(ADDRESS) not in moved['html']


@pytest.mark.parametrize('document', [None, '12345678909', '11.222.333/0001-80', '00000000000000'])
def test_empty_address_or_invalid_cnpj_never_falls_back_to_corporate_address(client, admin, document):
    api = school_api(client, admin, document, '')
    assert api.get('/website')['footer'] == {'address': '', 'map_url': '', 'cnpj': ''}
    config = website('Sem documento', 'sem-' + uuid4().hex + '.example.test')
    api.call('PUT', '/website', {**config, 'design': {'show_cnpj': True}})
    response = client.get('/api/v1/public/schools/' + api.school['id'] + '/website')
    assert response.status_code == 200
    assert 'cnpj' not in response.json()['school']
    assert 'CNPJ' not in response.text and 'Sede em outro município' not in response.text
    assert 'Ver no mapa' not in response.text and 'google.com/maps' not in response.text


def test_legacy_site_displays_only_its_own_alphanumeric_cnpj(client, admin):
    api = school_api(client, admin, '12abc34501de35')
    assert api.get('/website')['footer']['cnpj'] == '12.ABC.345/01DE-35'
    config = website('Escola', 'legado-' + uuid4().hex + '.example.test')
    api.call('PUT', '/website', {**config, 'design': {'show_cnpj': True}})
    response = client.get('/api/v1/public/schools/' + api.school['id'] + '/website')
    footer = response.json()['html'].split('<footer', 1)[1]
    assert '12.ABC.345/01DE-35' in footer and 'Ver no mapa' in footer
    assert 'school-footer' not in footer and CNPJ not in response.text


@pytest.mark.parametrize('model_id', WEBSITE_MODEL_IDS)
def test_model_selection_preserves_authorization_and_escapes_contact(model_id):
    school = {'name': 'Escola', 'cnpj': CNPJ, 'address': 'Av. Exemplo <teste> & Centro',
              'phone': '(75) 1234-5678', 'email': 'secretaria@example.test'}
    for show in (False, True):
        settings = website_values(WebsiteInput(design={'show_cnpj': show, 'footer_text': 'Mensagem da escola'}))
        model = resolve_website_model(model_id, settings)
        assert model['design']['show_cnpj'] is show
        for page in (None, model['design']['pages'][0]):
            html = render({'school': school, 'website': model, 'page': page, 'identity': {}, 'posts': []})
            footer = html.split('<footer', 1)[1]
            assert ('CNPJ ' + CNPJ in footer) is show
            assert 'Mensagem da escola' in footer
            assert footer.count('Ver no mapa') == 1 and 'target="_blank" rel="noopener noreferrer"' in footer
            assert 'href="tel:7512345678"' in footer and 'href="mailto:secretaria@example.test"' in footer
            assert escape(school['address']) in footer and '<teste>' not in footer
            assert '<iframe' not in footer and '<script' not in footer and 'src="https://www.google' not in html


def test_only_boolean_can_opt_in_and_no_document_can_be_injected(api):
    for design in ({'show_cnpj': 'true'}, {'show_cnpj': 1}, {'show_cnpj': None}, {'cnpj': DIGITS}):
        api.call('PUT', '/website/draft', {'design': design}, expect=422)


@pytest.mark.parametrize('model_id', WEBSITE_MODEL_IDS)
def test_credits_only_in_closed_disclosure_without_school_contacts(model_id):
    model = resolve_website_model(model_id, website_values(WebsiteInput()))
    for page in (None, *model['design']['pages']):
        html = render({'school': {'name': 'Escola'}, 'website': model, 'page': page, 'identity': {}, 'posts': []})
        before, footer = html.split('<footer', 1)
        school_content, after = footer.split('<details class="developer-credits">', 1)
        panel, end = after.split('</details>', 1)
        assert '</footer>' in end
        assert 'footer-channels' not in footer and 'footer-location' not in footer
        assert 'Análise e desenvolvimento' in panel
        assert escape(credits.NAME) in panel and escape(credits.COMPANY) in panel
        assert f'src="{credits.LOGO}"' in panel and 'loading="lazy"' in panel
        assert f'href="mailto:{credits.EMAIL}"' in panel
        for digits, label in credits.PHONES:
            assert f'href="tel:+{digits}"' in panel and f'{label}</a>' in panel
            assert f'href="https://wa.me/{digits}" target="_blank" rel="noopener noreferrer"' in panel
        for value in (credits.NAME, credits.EMAIL, credits.LOGO, *(number for number, _ in credits.PHONES)):
            assert value not in before + school_content + end


def test_credit_images_are_local_and_limited_to_public_artwork(client):
    for url, mime, magic in [(credits.ICON, 'image/png', b'\x89PNG'), (credits.LOGO, 'image/webp', b'RIFF')]:
        response = client.get(url)
        assert response.status_code == 200 and response.headers['content-type'] == mime
        assert response.headers['x-content-type-options'] == 'nosniff'
        assert response.content.startswith(magic) and len(response.content) <= 128 * 1024
    for name in ['contact.json', 'credits.png', 'wwsoftwares.webp.bak', 'ww.webp']:
        assert client.get('/api/v1/public/website/credits/' + name).status_code == 404
