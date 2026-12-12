"""Timbre sintético no Word, na cópia editável e nos PDFs antes e depois de salvar."""
from base64 import b64decode
from hashlib import sha256
from io import BytesIO
from zipfile import ZipFile

from PIL import Image
from pypdf import PdfReader
import pytest

from app import contract_templates, models as m
from app.db import SessionLocal
from app.docx_layout import archive
from app.docx_letterhead import NS, REL, extract_letterhead
from test_record_lifecycle import role_api


def image(fmt='PNG', size=(210, 297)):
    output = BytesIO()
    bitmap = Image.new('RGB', size, 'white')
    bitmap.paste('#225570', (0, 0, size[0], 10))
    bitmap.paste('#e9ecf2', (50, 100, 160, 210))
    bitmap.paste('#1d7785', (0, size[1] - 10, size[0], size[1]))
    bitmap.save(output, fmt)
    return output.getvalue()


def document(data, *, width=7560000, behind=1, offset=0, extra='', ext='png'):
    result = BytesIO()
    ns = ' '.join(f'xmlns:{key}="{value}"' for key, value in NS.items())
    size = '<w:pgSz w:w="11906" w:h="16838"/>'
    with ZipFile(result, 'w') as z:
        z.writestr('word/document.xml', f'''<w:document {ns}><w:body>
            <w:p><w:r><w:t>Modelo de teste com papel timbrado.</w:t></w:r></w:p>
            <w:p><w:pPr><w:sectPr><w:headerReference w:type="default" r:id="h1"/>
            {size}</w:sectPr></w:pPr></w:p>
            <w:sectPr>{extra}{size}</w:sectPr></w:body></w:document>''')
        z.writestr('word/_rels/document.xml.rels', f'''<Relationships>
            <Relationship Id="h1" Type="{REL}/header" Target="header2.xml"/>
            <Relationship Id="h2" Type="{REL}/header" Target="header3.xml"/>
            </Relationships>''')
        z.writestr('word/header2.xml', f'''<w:hdr {ns}><w:p><w:r><w:drawing>
            <wp:anchor behindDoc="{behind}">
            <wp:positionH relativeFrom="page"><wp:posOffset>{offset}</wp:posOffset></wp:positionH>
            <wp:positionV relativeFrom="page"><wp:posOffset>-1000</wp:posOffset></wp:positionV>
            <wp:extent cx="{width}" cy="10692000"/>
            <a:graphic><a:graphicData><a:blip r:embed="img"/></a:graphicData></a:graphic>
            </wp:anchor></w:drawing></w:r></w:p></w:hdr>''')
        z.writestr('word/_rels/header2.xml.rels', f'''<Relationships>
            <Relationship Id="img" Type="{REL}/image" Target="media/papel.{ext}"/>
            </Relationships>''')
        z.writestr(f'word/media/papel.{ext}', data)
        z.writestr('word/media/icone.png', b'Ignorar arquivos sem relacionamento')
    return result.getvalue()


def inspect(api, original):
    return api.call('POST', '/document-sources/inspect', expect=201,
                    files={'file': ('Modelo.docx', original)})['source_file_id']


def model(source):
    return {'letterhead_source_id': source, 'name': 'Declaração com papel timbrado', 'kind': 'declaration',
            'body': '\n'.join('Parágrafo de teste ' + str(i) for i in range(54)), 'active': False}


def assert_pdf(content, expected):
    pages = PdfReader(BytesIO(content)).pages
    assert len(pages) >= 2
    with Image.open(BytesIO(expected)) as bitmap:
        for page in pages:
            assert len(page.images) == 1
            picture = page.images[0].image
            assert picture.size == bitmap.size
            assert picture.convert('RGB').tobytes() == bitmap.tobytes()
            assert 'Parágrafo de teste' in page.extract_text()


def test_copy_preview_and_first_revision_preserve_artwork(api):
    png = image()
    original = document(png)
    ident = inspect(api, original)
    prepared = api.post('/document-sources/prepare', {'source_file_id': ident}, 200)
    assert prepared['has_letterhead']
    prefix, encoded = prepared['letterhead_url'].split(',', 1)
    assert prefix == 'data:image/png;base64' and b64decode(encoded) == png
    preview = api.post('/document-templates/preview.pdf', model(ident), 200)
    assert_pdf(preview.content, png)
    with SessionLocal() as db:
        assert db.query(m.FileRecord).filter_by(school_id=api.school['id']).count() == 1
    saved = api.post('/document-templates', model(ident))
    path = '/document-templates/' + saved['id']
    assert saved['version'] == 1 and not saved['source_docx_file_id']
    assert saved['letterhead_file_id'] and saved['letterhead_file_id'] != ident
    revision = api.get(path + '/revisions/1')['content']
    assert 'letterhead_source_id' not in revision
    assert revision['letterhead_sha256'] == sha256(png).hexdigest()
    assert revision['letterhead_file_id'] == saved['letterhead_file_id']
    assert api.get('/files/' + ident + '/download').content == original
    assert api.get('/files/' + saved['letterhead_file_id'] + '/download').content == png
    preview_data = {**model(ident), 'template_id': saved['id']}
    api.post('/document-templates/preview.pdf', preview_data, 422)
    del preview_data['letterhead_source_id']
    assert_pdf(api.post('/document-templates/preview.pdf', preview_data, 200).content, png)
    api.patch(path, {'version': 1, 'letterhead_source_id': ident}, 422)
    api.post('/document-templates', model(saved['letterhead_file_id']), 422)


def test_origin_is_private_and_verified_for_preview_and_create(api, monkeypatch):
    ident = inspect(api, document(image()))
    viewer = role_api(api, 'viewer')
    other = api.client.post('/api/v1/schools', headers=api.headers,
                            json={'company_id': api.school['company_id'], 'name': 'Outra unidade de teste'}).json()
    routes = ['/document-templates', '/document-templates/preview.pdf']
    for route in routes:
        viewer.post(route, model(ident), 403)
        response = api.client.post('/api/v1/schools/' + other['id'] + route, headers=api.headers, json=model(ident))
        assert response.status_code == 404
    api.post('/document-templates', {**model(ident), 'source_docx_file_id': ident}, 422)
    monkeypatch.setattr(contract_templates, 'read_bytes', lambda record: b'conteudo alterado')
    for route in routes:
        api.post(route, model(ident), 409)
    assert not api.get('/document-templates?include_inactive=true')['items']


def test_logo_is_not_a_page_background(api):
    original = document(image(), width=900000)
    ident = inspect(api, original)
    prepared = api.post('/document-sources/prepare', {'source_file_id': ident}, 200)
    assert not prepared['has_letterhead'] and not prepared.get('letterhead_url')
    api.post('/document-templates', model(ident), 422)
    assert api.get('/files/' + ident + '/download').content == original


@pytest.mark.parametrize('options', [
    {'behind': 0}, {'offset': 500000}, {'extra': '<w:titlePg/>'},
    {'extra': '<w:headerReference w:type="default" r:id="h2"/>'},
])
def test_skip_ambiguous_or_different_backgrounds(options):
    with archive(document(image(), **options)) as z:
        assert extract_letterhead(z) is None


def test_only_intact_bounded_portrait_artwork_is_copied():
    jpeg = image('JPEG')
    with archive(document(jpeg, ext='jpg')) as z:
        result = extract_letterhead(z)
        assert result.mime == 'image/jpeg' and result.content == jpeg
    for data in (b'invalido', image() + b'x' * (2 * 1024 * 1024), image(size=(200, 200))):
        with archive(document(data)) as z:
            assert extract_letterhead(z) is None
