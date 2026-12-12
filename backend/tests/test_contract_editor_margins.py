"""Margens do modelo em revisões, edição, prévias e emissão com dados sintéticos."""
from io import BytesIO

from PIL import Image
from pypdf import PdfReader
import pytest

from app import models as m
from app.db import SessionLocal
from app.rich_text import plain_text
from test_online import approve, draft, online, submit


def margin_model():
    header = {'version': 1, 'paragraphs': [
        {'align': 'center', 'runs': [
            {'text': 'Titular: {{aluno.', 'bold': True, 'font': 'serif', 'size': 14},
            {'text': 'nome}}', 'italic': True}]},
        {'align': 'left', 'runs': [{'text': 'CPF: {{aluno.cpf}}'}]},
    ]}
    footer = {'version': 1, 'paragraphs': [
        {'align': 'right', 'runs': [
            {'text': 'Turma {{matricula.turma}}', 'color': '#006d77', 'italic': True,
             'size': 11, 'font': 'mono', 'underline': True}]},
        {'align': 'left', 'runs': [{'text': 'Exemplo literal <i>modelo</i> & fim'}]},
    ]}
    return {'name': 'Modelo de matrícula', 'kind': 'educational_contract', 'require_signature': True,
            'body': 'Cláusula de exemplo para conferência do documento.',
            'header': plain_text(header), 'header_rich_text': header,
            'footer': plain_text(footer), 'footer_rich_text': footer}


def test_margin_styles_survive_revisions_and_legacy_updates_independently(api):
    data = margin_model()
    created = api.post('/document-templates', data)
    path = '/document-templates/' + created['id']
    first = api.get(path + '/revisions/1')
    renamed = api.patch(path, {'name': 'Nome corrigido', 'version': 1})
    png = BytesIO()
    Image.new('RGB', (40, 65), 'white').save(png, 'PNG')
    sent = api.call('POST', path + '/letterhead', files={'file': ('timbre.png', png.getvalue(), 'image/png')})
    removed = api.call('DELETE', path + '/letterhead')
    edited = api.patch(path, {'version': removed['version'], 'body': 'Novas cláusulas para a família.'})
    for row in [created, renamed, first['content'], sent, removed, edited, api.get(path),
                api.get(path + '/revisions/3')['content'], api.get('/document-templates')['items'][0]]:
        for key in ('header', 'header_rich_text', 'footer', 'footer_rich_text'):
            assert row[key] == data[key]
    legacy = api.patch(path, {'version': edited['version'], 'footer': 'Rodapé em texto simples'})
    assert legacy['footer_rich_text'] is None
    assert legacy['header_rich_text'] == data['header_rich_text']
    assert api.get(path + '/revisions/1') == first
    cleared = api.patch(path, {'version': legacy['version'], 'header_rich_text': None})
    assert cleared['header_rich_text'] is None and cleared['header'] == data['header']


def test_old_plain_margins_remain_when_formatting_body(api):
    data = {'name': 'Declaração simples', 'kind': 'declaration', 'body': 'Novo corpo formatado.',
            'header': 'Identificação de {{aluno.nome}}', 'footer': 'Secretaria da escola'}
    path = '/document-templates/' + api.post('/document-templates', data)['id']
    body = {'version': 1, 'paragraphs': [{'align': 'left', 'runs': [{'text': data['body'], 'bold': True}]}]}
    result = api.patch(path, {'version': 1, 'rich_text': body})
    assert result['header'] == data['header'] and result['footer'] == data['footer']
    assert not result['header_rich_text'] and not result['footer_rich_text']
    pdf = api.post(path + '/preview.pdf', {'values': {'aluno.nome': 'Pessoa Sintética'}}, 200)
    text = PdfReader(BytesIO(pdf.content)).pages[0].extract_text()
    assert 'Identificação de Pessoa Sintética' in text
    assert data['body'] in text and data['footer'] in text


@pytest.mark.parametrize('section,label', [('header', 'Cabeçalho'), ('footer', 'Rodapé')])
def test_margin_style_matches_the_text_and_fits_the_reserved_area(api, section, label):
    data = margin_model()
    key = section + '_rich_text'
    data[key]['paragraphs'][0]['runs'][0]['text'] = 'Trecho divergente'
    api.post('/document-templates', data, 422)
    api.post('/document-templates/preview.pdf', data, 422)
    data[key]['paragraphs'] = [{'align': 'left', 'runs': [{'text': 'Curto', 'size': 36}]}] * 3
    data[section] = plain_text(data[key])
    error = api.post('/document-templates/preview.pdf', data, 422)
    assert label in str(error) and 'Reduza' in str(error)
    assert not api.get('/document-templates')['items']


def test_rich_margins_resolve_in_each_page_of_preview_and_issued_revision(online):
    api = online['api']
    admission = approve(online, submit(online, draft(online)))
    data = margin_model()
    data['body'] = '\n'.join('Parágrafo de teste número ' + str(i) for i in range(48))
    preview = api.post('/document-templates/preview.pdf', data, 200)
    pages = PdfReader(BytesIO(preview.content)).pages
    assert len(pages) > 1
    for page in pages:
        text = page.extract_text()
        assert 'Titular: [Nome do aluno]' in text and 'Turma [Turma]' in text
        assert 'PRÉVIA DO MODELO' in text and 'Parágrafo de teste' in text
    created = api.post('/document-templates', data)
    path = '/document-templates/' + created['id']
    api.post('/admissions/' + admission['id'] + '/contract-revision', {
        'version': admission['version'], 'template_id': created['id'], 'template_version': 1,
        'reason': 'Conferida a primeira versão das margens.'}, 200)
    updated = margin_model()['header_rich_text']
    updated['paragraphs'][0]['runs'][0]['size'] = 16
    api.patch(path, {'version': 1, 'header_rich_text': updated})
    assert api.get(path + '/revisions/2')['sha256'] != api.get(path + '/revisions/1')['sha256']
    payload = {'enrollment_id': admission['enrollment_id'], 'template_version': 1,
               'confirm_without_values': True, 'identification_footer': True}
    fields = api.post(path + '/preview', payload, 200)
    assert fields['header'] == plain_text(fields['header_rich_text']) == 'Titular: Aluno Online'
    assert fields['header_rich_text']['paragraphs'][0]['runs'][0]['bold']
    assert fields['footer'] == plain_text(fields['footer_rich_text'])
    proof = api.post(path + '/preview.pdf', payload, 200)
    issued = api.post(path + '/issue', payload)
    for content in (proof.content, api.get('/files/' + issued['file_id'] + '/download').content):
        pages = PdfReader(BytesIO(content)).pages
        assert len(pages) >= 3
        assert 'Assinaturas do contrato' in pages[-1].extract_text()
        for page in pages[:-1]:
            tokens = []
            def visit(text, cm, tm, font, size):
                if text.strip() and font:
                    tokens.append((text.strip(), font['/BaseFont'], size))
            text = page.extract_text(visitor_text=visit)
            assert any('Titular: Aluno Online' in t and 'Times-Bold' in f and s == 14 for t, f, s in tokens)
            assert any('Turma ' in t and 'Courier-Oblique' in f and s == 11 for t, f, s in tokens)
            assert '<i>modelo</i>' in text and 'Parágrafo de teste' in text
            assert 'CPF:' not in text and '{{' not in text and '}}' not in text
    with SessionLocal() as db:
        snapshot = db.get(m.IssuedDocument, issued['id']).snapshot
        for key in ('header_rich_text', 'footer_rich_text'):
            assert snapshot[key] == data[key]
