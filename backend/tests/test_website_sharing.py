"""Cartões de link da página publicada, sem dados privados ou parâmetros da visita."""
from html.parser import HTMLParser

from app.website_models import catalog
from app.website_render import render


class Head(HTMLParser):
    def __init__(self, document):
        super().__init__()
        self.values = {}
        self.feed(document)

    def handle_starttag(self, tag, attrs):
        data = dict(attrs)
        if tag == 'meta':
            self.values[data.get('property') or data.get('name')] = data.get('content')
        if tag == 'link' and data.get('rel') == 'canonical':
            self.values['canonical'] = data['href']


def test_social_card_home_and_page_for_each_school_model():
    origin = 'https://escola.example.org'
    for model in catalog()['items']:
        site = model['website']
        payload = {'website': site, 'school': {'name': 'Escola do Vale'}, 'identity': {}, 'posts': []}
        home = Head(render(payload, origin=origin)).values
        assert home['canonical'] == home['og:url'] == origin + '/'
        assert home['og:image'].startswith(origin + '/api/v1/public/')
        assert home['og:title'] == 'Escola do Vale'
        assert home['twitter:card'] == 'summary_large_image'
        payload['page'] = {'slug': 'visita', 'title': 'Visita & matrícula', 'introduction': 'Conheça a escola.',
                           'image': {'url': 'javascript:alert(1)', 'alt': 'Não exibir'}}
        card = Head(render(payload, origin=origin)).values
        assert card['og:url'] == card['canonical'] == origin + '/visita'
        assert card['og:title'] == 'Visita & matrícula · Escola do Vale'
        assert card['og:description'] == 'Conheça a escola.'
        assert 'og:image' not in card
        assert 'canonical' not in Head(render(payload)).values


def test_editor_identifies_the_exact_slot_without_modifying_published_content():
    import json
    from copy import deepcopy
    for model in catalog()['items']:
        payload = {'website': model['website'], 'school': {'name': 'Escola do Vale'}, 'identity': {}, 'posts': []}
        original = deepcopy(payload)
        assert 'data-photo-slot="hero_image"' in render(payload, preview=True)
        assert 'data-photo-slot' not in render(payload)
        assert payload == original
        assert json.dumps(payload)
    media = {'url': 'https://example.org/shared.jpg', 'alt': 'Imagem'}
    payload['page'] = {'slug': 'equipe', 'title': 'Equipe', 'sections': [
        {'kind': 'gallery', 'items': [{'image': media}, {'image': media}]}]}
    private = render(payload, preview=True)
    assert 'data-photo-slot="sections.0.items.0.image"' in private
    assert 'data-photo-slot="sections.0.items.1.image"' in private
    assert 'data-photo-slot' not in render(payload)
