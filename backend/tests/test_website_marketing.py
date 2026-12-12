"""Configurações de marketing sintéticas, sem scripts nem acessos a provedores."""
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.config import settings
from app.school_website import WebsiteInput, resolve_website_model, website_values
from app.website_design import WebsiteDesign, public_design
from app.website_models import WEBSITE_MODEL_IDS
from test_school_community import role_api
from test_school_website_domains import website
from test_website_visits import PUBLIC, booking, create


MARKETING = {
    'google_analytics_id': 'G-TESTE12345',
    'google_ads_id': 'AW-1234567890',
    'google_tag_manager_id': 'GTM-TESTE12',
    'meta_pixel_id': '123456789012345',
    'google_site_verification': 'teste_google-123',
    'meta_domain_verification': 'teste_meta-123',
    'google_ads_conversion_label': 'teste_visit-123',
    'privacy_url': 'https://escola.example.test/politica-de-privacidade',
}


@pytest.mark.parametrize('invalid', [
    {'google_analytics_id': 'UA-12345678'},
    {'google_tag_manager_id': 'GTM-TESTE</script>'},
    {'google_ads_id': 'AW-TESTE'},
    {'google_ads_conversion_label': 'Sem_Ads'},
    {'google_ads_id': 'AW-12345678', 'google_ads_conversion_label': 'id/label'},
    {'meta_pixel_id': 1234567890},
    {'meta_pixel_id': '１２３４５'},
    {'meta_domain_verification': '<meta name="facebook-domain-verification">'},
    {'google_site_verification': 'x' * 129},
    {'javascript': 'alert(1)'},
    {'access_token': 'valor-indevido'},
    {'privacy_url': 'http://site.example.test/politica'},
    {'privacy_url': 'https://user:pass@site.example.test/politica'},
    {'privacy_url': 'https://site.example.test/%250a'},
    {'privacy_url': 'https://site.example.test/tem espaço'},
    {'privacy_url': 'https://site.example.test/</script>'},
    {'privacy_url': 'https://site.example.test:99999'},
    {'privacy_url': 'javascript:alert(1)'},
    None,
])
def test_marketing_rejects_invalid_identifiers_and_omits_corrupt_snapshots(invalid):
    with pytest.raises(ValidationError):
        WebsiteDesign(marketing=invalid)
    assert public_design({'marketing': invalid, 'footer_text': 'Escola'}) == {'footer_text': 'Escola'}


@pytest.mark.parametrize('model_id', WEBSITE_MODEL_IDS)
def test_model_change_preserves_marketing_and_starts_disabled(model_id):
    empty = resolve_website_model(model_id, website_values(WebsiteInput()))
    assert 'marketing' not in public_design(empty['design'])
    configured = website_values(WebsiteInput(design={'marketing': MARKETING}))
    applied = resolve_website_model(model_id, configured)
    assert applied['design']['marketing'] == MARKETING


def test_marketing_is_opt_in_versioned_and_limited_to_published_data(api, client):
    domain = 'marketing-' + uuid4().hex + '.example.test'
    config = website('Site da escola', domain)

    def published():
        response = client.get('/api/v1/public/website/by-host', headers={'X-Website-Host': domain})
        assert response.status_code == 200
        return response.json()['website']['design']

    initial = api.call('PUT', '/website', {**config, 'design': {'show_cnpj': True}})
    assert 'marketing' not in published()
    changes = {**config, 'version': initial['version'], 'design': {'marketing': MARKETING}}
    role_api(api, 'viewer').call('PUT', '/website/draft', changes, expect=403)
    api.call('PUT', '/website/draft', {**changes, 'design': {'marketing': {'secret': 'invalido'}}}, expect=422)
    assert not api.get('/website')['configuration']['draft']
    preview = api.post('/website/preview', changes, 200)['html']
    assert all(value not in preview for value in MARKETING.values())
    draft = api.call('PUT', '/website/draft', changes)
    assert draft['draft']['design']['marketing'] == MARKETING
    assert draft['draft']['design']['show_cnpj']
    assert 'marketing' not in published()
    # Um cliente sem o novo grupo de campos pode editar outras partes do site.
    legacy = api.call('PUT', '/website/draft', {**config, 'version': draft['version'], 'design': {'show_cnpj': False}})
    assert legacy['draft']['design']['marketing'] == MARKETING
    api.post('/website/publish', {'version': draft['version']}, 409)
    assert 'marketing' not in published()
    live = api.post('/website/publish', {'version': legacy['version']}, 200)
    assert published()['marketing'] == MARKETING
    preserved = api.call('PUT', '/website', {**config, 'version': live['version'], 'design': {}})
    assert published()['marketing'] == MARKETING
    clear = api.call('PUT', '/website/draft', {**config, 'version': preserved['version'], 'design': {'marketing': {}}})
    assert published()['marketing'] == MARKETING
    api.post('/website/publish', {'version': clear['version']}, 200)
    assert 'marketing' not in published()


@pytest.mark.parametrize('published', [{'google_site_verification': 'teste'}, MARKETING])
def test_only_successful_booking_uses_published_tracking_ids(api, client, published):
    domain = 'agenda-' + uuid4().hex + '.example.test'
    config = website('Agenda', domain)
    headers = {'X-Website-Host': domain}
    live = api.call('PUT', '/website', {**config, 'design': {'marketing': published}})
    api.call('PUT', '/website/draft', {**config, 'version': live['version'],
                                      'design': {'marketing': {'google_analytics_id': 'G-DRAFT12345'}}})
    slot = create(api)
    assert 'website_marketing' not in client.get(PUBLIC, headers=headers).json()
    data = booking(slot)
    reserved = client.post(PUBLIC, headers=headers, json=data)
    assert reserved.status_code == 201
    assert all(data[field].lower() not in reserved.text.lower() for field in ('name', 'email', 'phone', 'stage', 'slot_id'))
    assert 'G-DRAFT12345' not in reserved.text
    if published == MARKETING:
        assert reserved.json()['website_marketing'] == MARKETING
        assert reserved.json()['school']['id'] == api.school['id']
    else:
        assert 'website_marketing' not in reserved.json()
    duplicate = client.post(PUBLIC, headers=headers, json=data)
    assert duplicate.status_code == 409 and 'website_marketing' not in duplicate.json()


@pytest.mark.parametrize('origin', ['app_url', 'portal_public_url', 'teacher_portal_public_url'])
def test_shared_authentication_domain_never_exposes_tags(api, client, monkeypatch, origin):
    domain = 'protegido-' + uuid4().hex + '.example.test'
    headers = {'X-Website-Host': domain}
    config = website('Domínio compartilhado', domain)
    api.call('PUT', '/website', {**config, 'design': {'marketing': MARKETING}})
    slot = create(api)
    monkeypatch.setattr(settings(), origin, f'https://{domain.upper()}.:8443/')
    public = client.get('/api/v1/public/website/by-host', headers=headers)
    assert public.status_code == 200 and 'marketing' not in public.json()['website']['design']
    reserved = client.post(PUBLIC, headers=headers, json=booking(slot))
    assert reserved.status_code == 201 and 'website_marketing' not in reserved.json()
