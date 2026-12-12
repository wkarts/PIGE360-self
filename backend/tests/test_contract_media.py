"""Mídias sintéticas em revisões nativas, prévia e emissão do contrato."""
import base64
from io import BytesIO

from PIL import Image
from pypdf import PdfReader
import pytest

from app.contract_media import ContractImage, image_bytes
from app.contract_templates import TemplateInput
from app.rich_text import plain_text, validate_rich_text
from test_online import approve, draft, online, submit


def bitmap(width, height=20, fmt='PNG', **options):
    stream = BytesIO()
    Image.new('RGB', (width, height), '#204060').save(stream, fmt, **options)
    return f'data:image/{fmt.lower()};base64,' + base64.b64encode(stream.getvalue()).decode()


def figure(width, fmt='PNG'):
    return {'align': 'center', 'runs': [{'text': '[[imagem]]'}],
            'image': {'src': bitmap(width, fmt=fmt), 'width': 100}}


def model():
    rich = {'version': 1,
            'watermark': {'src': bitmap(140), 'width': 240, 'opacity': 15},
            'paragraphs': [
                {'align': 'left', 'runs': [{'text': 'Modelo de {{aluno.nome}}'}]},
                {**figure(120, 'JPEG'), 'page_break_before': True},
                {'align': 'right', 'runs': [{'text': 'Continuação do contrato'}]},
            ]}
    header = {'version': 1, 'paragraphs': [figure(110)]}
    footer = {'version': 1, 'paragraphs': [figure(130)]}
    return {'name': 'Documento ilustrado', 'require_signature': True,
            'header': plain_text(header), 'header_rich_text': header,
            'body': plain_text(rich), 'rich_text': rich,
            'footer': plain_text(footer), 'footer_rich_text': footer}


def page_images(page):
    resources = page['/Resources']
    # A marca deve continuar discreta após a composição do PDF.
    assert any(float(item.get_object().get('/ca', 1)) == .15 for item in resources['/ExtGState'].values())
    assert '[[imagem]]' not in page.extract_text()
    return {int(obj.get_object()['/Width']) for obj in resources['/XObject'].values()
            if obj.get_object()['/Subtype'] == '/Image'}


def test_page_break_and_repeated_media_in_native_preview(api):
    result = api.post('/document-templates/preview.pdf', model(), 200)
    pages = PdfReader(BytesIO(result.content)).pages
    assert len(pages) == 2
    assert page_images(pages[0]) == {110, 130, 140}
    assert page_images(pages[1]) == {110, 120, 130, 140}
    assert 'Modelo de [Nome do aluno]' in pages[0].extract_text()
    assert 'Continuação do contrato' in pages[1].extract_text()


def test_tall_margin_images_fit_inside_reduced_header_and_footer(api):
    data = model()
    data['rich_text']['page_margins'] = dict(top=600, right=1900, bottom=600, left=1900)
    for section, width in [('header_rich_text', 110), ('footer_rich_text', 130)]:
        data[section]['paragraphs'][0]['image']['src'] = bitmap(width, 300)
    result = api.post('/document-templates/preview.pdf', data, 200)
    assert page_images(PdfReader(BytesIO(result.content)).pages[0]) == {110, 130, 140}


def test_bound_media_survive_revision_change_and_issuance(online):
    api = online['api']
    admission = approve(online, submit(online, draft(online)))
    original = model()
    created = api.post('/document-templates', original)
    path = '/document-templates/' + created['id']
    api.post('/admissions/' + admission['id'] + '/contract-revision', {
        'version': admission['version'], 'template_id': created['id'], 'template_version': 1,
        'reason': 'Mídias e paginação conferidas.'}, 200)
    edited = model()['rich_text']
    edited.pop('watermark')
    edited['paragraphs'][1] = figure(125)
    api.patch(path, {'version': 1, 'rich_text': edited})
    assert api.get(path)['rich_text'] == edited
    assert api.get(path + '/revisions/1')['content']['rich_text'] == original['rich_text']
    payload = {'enrollment_id': admission['enrollment_id'], 'template_version': 1, 'confirm_without_values': True}
    proof = api.post(path + '/preview.pdf', payload, 200)
    issued = api.post(path + '/issue', payload)
    for data in (proof.content, api.get('/files/' + issued['file_id'] + '/download').content):
        pages = PdfReader(BytesIO(data)).pages
        assert len(pages) == 3
        assert page_images(pages[0]) == {110, 130, 140}
        assert page_images(pages[1]) == {110, 120, 130, 140}
        assert 140 in page_images(pages[-1])


@pytest.mark.parametrize('bad', [
    'https://example.test/logo.png', '/tmp/logo.png', 'data:image/svg+xml;base64,PHN2Zy8+',
    'data:image/png;base64,@@@', 'data:image/png;base64,AA==',
    bitmap(128).replace('png', 'jpeg'), bitmap(2001, 2000),
    bitmap(450, 400, compress_level=0), bitmap(120, save_all=True, append_images=[Image.new('RGB', (120, 20))]),
], ids=['remota', 'arquivo', 'svg', 'base64', 'incompleta', 'tipo', 'pixels', 'bytes', 'animada'])
def test_images_must_be_static_local_bounded_png_or_jpeg(bad):
    with pytest.raises(ValueError):
        image_bytes(bad)


def test_invalid_media_cannot_hide_text_or_be_used_in_other_editors(api):
    data = model()
    with pytest.raises(ValueError):
        validate_rich_text(data['header_rich_text'], data['header'])
    data['rich_text']['paragraphs'][0]['image'] = figure(120)['image']
    api.post('/document-templates', data, 422)
    data = model()
    data.pop('header_rich_text')
    api.post('/document-templates', data, 422)
    data = model()
    data['header_rich_text']['watermark'] = data['rich_text']['watermark']
    api.post('/document-templates', data, 422)
    data = model()
    data['footer_rich_text']['paragraphs'][0]['image']['src'] = 'https://example.test/footer.png'
    api.post('/document-templates/preview.pdf', data, 422)
    assert api.get('/document-templates')['items'] == []


@pytest.mark.parametrize('change', [{'opacity': 0}, {'opacity': 61}, {'opacity': 15.5},
                                    {'width': True}, {'width': 481}, {'href': 'externo'}])
def test_watermark_bounds_and_properties_are_enforced(change):
    data = model()
    data['rich_text']['watermark'].update(change)
    with pytest.raises(ValueError):
        TemplateInput.model_validate(data)


def test_budget_is_shared_by_all_three_sections_and_watermark():
    data = model()
    header = data['header_rich_text']
    header['paragraphs'] = [figure(120)] * 8
    data['header'] = plain_text(header)
    with pytest.raises(ValueError, match='10 imagens'):
        TemplateInput.model_validate(data)
    data = model()
    header = data['header_rich_text']
    header['paragraphs'] *= 2
    data['header'] = plain_text(header)
    src = bitmap(400, 400, compress_level=0)
    for section in ('header_rich_text', 'footer_rich_text', 'rich_text'):
        for paragraph in data[section]['paragraphs']:
            if 'image' in paragraph:
                paragraph['image']['src'] = src
    data['rich_text']['watermark']['src'] = src
    with pytest.raises(ValueError, match='2 MB'):
        TemplateInput.model_validate(data)


def test_figure_keeps_aspect_ratio_and_does_not_shrink_near_the_page_break():
    item = ContractImage({'src': bitmap(100, 200), 'width': 240}, 'right', 400)
    assert item.wrap(300, 40) == (300, 400)
    assert item.image_width == 200
    assert item.wrap(120, 500) == (120, 240)
    assert item.image_width == 120
