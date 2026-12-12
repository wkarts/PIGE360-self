"""A prévia em guia preserva a escola, as permissões e o PDF de cada modo."""

from base64 import b64decode
from io import BytesIO
import shutil
from uuid import uuid4

from PIL import Image
from pypdf import PdfReader
import pytest

from app import models as m
from app.db import SessionLocal
from test_docx_layout import document
from test_profiles import create_user, login


poppler = pytest.mark.skipif(not shutil.which('pdftoppm'), reason='Prévia em guia requer Poppler.')


def preview(api, path, payload):
    response = api.client.post(api.base + path + '/preview-pages', headers=api.headers, json=payload)
    assert response.status_code == 200, response.text[:250]
    assert response.headers['cache-control'] == 'no-store'
    assert response.headers['content-type'].startswith('application/json')
    result = response.json()
    pdf = b64decode(result['pdf_base64'], validate=True)
    assert pdf.startswith(b'%PDF-')
    pages = PdfReader(BytesIO(pdf)).pages
    assert result['page_count'] == len(pages) == len(result['pages'])
    for data in result['pages']:
        prefix, content = data.split(',', 1)
        assert prefix == 'data:image/jpeg;base64'
        with Image.open(BytesIO(b64decode(content, validate=True))) as image:
            assert image.format == 'JPEG'
            image.load()
    # As datas internas do PDF podem mudar entre chamadas. A paginação e o texto devem coincidir.
    download = api.post(path + '/preview.pdf', payload, 200)
    assert download.headers['cache-control'] == 'no-store'
    texts = [page.extract_text() for page in pages]
    assert texts == [page.extract_text() for page in PdfReader(BytesIO(download.content)).pages]
    return texts


def check_storage(api, *, revisions, files):
    with SessionLocal() as db:
        for model, count in ((m.DocumentTemplateRevision, revisions), (m.FileRecord, files),
                             (m.IssuedDocument, 0)):
            assert db.query(model).filter_by(school_id=api.school['id']).count() == count


@poppler
def test_draft_preview_shows_current_content_without_saving_a_revision(api):
    saved = {'name': 'Contrato escolar', 'body': 'Conteúdo anterior.', 'require_signature': True}
    model = api.post('/document-templates', saved)
    draft = {**saved, 'template_id': model['id'], 'header': 'Unidade {{escola.nome}}',
             'footer': 'Secretaria de teste', 'body': 'Responsável pela matrícula de {{aluno.nome}}.\n' * 65}
    texts = preview(api, '/document-templates', draft)
    assert len(texts) > 1
    for text in texts:
        assert 'Unidade [Nome da escola]' in text and 'Secretaria de teste' in text
        assert 'PRÉVIA DO MODELO' in text and '[Nome do aluno]' in text
        assert 'Conteúdo anterior' not in text
    assert api.get('/document-templates/' + model['id'])['body'] == saved['body']
    check_storage(api, revisions=1, files=0)


@poppler
@pytest.mark.skipif(not (shutil.which('soffice') or shutil.which('libreoffice')),
                    reason='A conversão do original requer LibreOffice Writer.')
def test_word_preview_uses_approved_mapping_without_changing_original(api):
    original = document()
    source = api.call('POST', '/document-sources/inspect', expect=201, files={'file': ('Modelo.docx', original)})
    item = source['suggestions'][0]
    payload = {'source_file_id': source['source_file_id'], 'mapping': [{**item, 'accepted': True}]}
    text = ' '.join(preview(api, '/document-sources', payload))
    assert 'XXXXXX' not in text and 'aluno.nome' in text
    assert 'Cláusula que permanece intacta.' in text
    assert api.get('/files/' + source['source_file_id'] + '/download').content == original
    assert not api.get('/document-templates?include_inactive=true')['items']
    check_storage(api, revisions=0, files=1)


def test_page_preview_requires_write_access_and_uses_only_the_active_school(api, client):
    source = api.call('POST', '/document-sources/inspect', expect=201, files={'file': ('Modelo.docx', document())})
    model = {'name': 'Contrato privado', 'body': 'Cláusula desta instituição.', 'require_signature': True}
    template = api.post('/document-templates', model)
    other = client.post('/api/v1/schools', headers=api.headers, json={
        'company_id': api.school['company_id'], 'name': 'Unidade de teste ' + uuid4().hex[:8]})
    assert other.status_code == 201
    foreign = '/api/v1/schools/' + other.json()['id']
    email = f'consulta-{uuid4().hex}@example.com'
    create_user(client, api.headers, name='Consulta de contratos', email=email, role='viewer',
                school_id=api.school['id'], person_id=None)
    viewer = login(client, email, 'Profile-Test-Password-2026!')
    for path, payload in (
        ('/document-templates/preview-pages', {**model, 'template_id': template['id']}),
        ('/document-sources/preview-pages', {'source_file_id': source['source_file_id']}),
    ):
        assert client.post(api.base + path, headers=viewer, json=payload).status_code == 403
        assert client.post(foreign + path, headers=api.headers, json=payload).status_code == 404
    check_storage(api, revisions=1, files=1)
