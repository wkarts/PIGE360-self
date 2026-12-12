"""Editor de contratos, cópia Word e saída PDF usando dados fictícios."""
from io import BytesIO
from zipfile import ZipFile

from PIL import Image
from pypdf import PdfReader
import pytest

from app import models as m
from app.db import SessionLocal
from app.rich_text import plain_text
from test_online import approve, draft, online, submit


def document(size=18):
    rich = {'version': 1, 'paragraphs': [
        {'align': 'center', 'runs': [{'text': 'Contrato escolar', 'bold': True, 'font': 'serif',
                                       'size': size, 'color': '#123456'}]},
        {'align': 'left', 'runs': [
            {'text': 'Aluno: '}, {'text': '{{aluno.', 'underline': True, 'font': 'mono', 'italic': True},
            {'text': 'nome}}'}, {'text': ' · CPF: {{aluno.cpf}}'}]},
        {'align': 'right', 'runs': [{'text': 'Testemunhas'}]},
        {'align': 'left', 'runs': [{'text': 'Nome: {{testemunha1.nome}}'}]},
        {'align': 'justify', 'runs': [{'text': 'Conteúdo literal <i>teste</i> & cláusula final.'}]},
    ]}
    return {'name': 'Modelo de matrícula', 'kind': 'educational_contract', 'require_signature': True,
            'header': 'Documento da instituição', 'footer': 'Rodapé oficial', 'body': plain_text(rich),
            'rich_text': rich}


def pdf_text(data, size=18):
    page = PdfReader(BytesIO(data)).pages[0]
    fonts = []
    def visitor(text, cm, tm, font, font_size):
        if font and text.strip():
            fonts.append((text.strip(), font['/BaseFont'], font_size))
    text = page.extract_text(visitor_text=visitor)
    assert any('Contrato escolar' in title and 'Times-Bold' in font and pt == size
               for title, font, pt in fonts), fonts
    # O ReportLab centraliza com deslocamento local Td e restaura a posição após o texto.
    operations = page.get_contents().operations
    title = next(i for i, (args, op) in enumerate(operations) if op == b'Tj' and str(args[0]) == 'Contrato escolar')
    shift, op = operations[title - 1]
    assert op == b'Td' and shift[0] > 100
    assert 'Documento da instituição' in text and 'Rodapé oficial' in text
    assert '<i>teste</i>' in text and '{{' not in text and '}}' not in text
    return text


def test_editor_preview_has_no_persistent_side_effects(api):
    data = document()
    data.pop('name')
    preview = api.post('/document-templates/preview.pdf', data, 200)
    text = pdf_text(preview.content)
    assert 'PRÉVIA DO MODELO' in text and '[Nome do aluno]' in text
    assert preview.headers['cache-control'] == 'no-store'
    assert api.get('/document-templates?include_inactive=true')['items'] == []
    with SessionLocal() as db:
        for model in (m.DocumentTemplateRevision, m.IssuedDocument, m.FileRecord):
            assert db.query(model).filter_by(school_id=api.school['id']).count() == 0


def test_formatted_preview_keeps_multiline_values_in_sync_with_plain_text(api):
    rich = {'version': 1, 'paragraphs': [
        {'align': 'left', 'runs': [{'text': '   Conteúdo escolar', 'bold': True}]},
        {'align': 'left', 'runs': []}, {'align': 'left', 'runs': []},
        {'align': 'right', 'runs': [
            {'text': '{{texto.livre}}', 'italic': True}, {'text': ' concluído.   '}]},
    ]}
    created = api.post('/document-templates', {**document(), 'kind': 'declaration', 'require_signature': False,
                                                'body': plain_text(rich), 'rich_text': rich})
    path = '/document-templates/' + created['id']
    payload = {'values': {'texto.livre': 'Linha 1\r\nLinha 2'}}
    preview = api.post(path + '/preview', payload, 200)
    assert plain_text(preview['rich_text']) == preview['content'] == 'Conteúdo escolar\n\nLinha 1\nLinha 2 concluído.'
    assert preview['rich_text']['paragraphs'][0]['runs'][0] == {'text': 'Conteúdo escolar', 'bold': True}
    proof = api.post(path + '/preview.pdf', payload, 200)
    text = PdfReader(BytesIO(proof.content)).pages[0].extract_text()
    assert 'Linha 1' in text and 'Linha 2 concluído.' in text


def test_style_revision_survives_metadata_letterhead_and_plain_client_changes(api):
    data = document()
    created = api.post('/document-templates', data)
    path = '/document-templates/' + created['id']
    rich = data['rich_text']
    assert created['rich_text'] == rich
    assert api.get(path)['rich_text'] == rich
    assert api.get('/document-templates')['items'][0]['rich_text'] == rich
    first = api.get(path + '/revisions/1')
    assert first['content']['rich_text'] == rich
    updated = api.patch(path, {'version': 1, 'name': 'Novo nome'})
    assert updated['rich_text'] == rich
    png = BytesIO()
    Image.new('RGB', (40, 60), 'white').save(png, 'PNG')
    sent = api.call('POST', path + '/letterhead', files={'file': ('timbrado.png', png.getvalue(), 'image/png')})
    assert sent['rich_text'] == rich
    assert api.get(path + '/revisions/3')['content']['rich_text'] == rich
    pdf_text(api.post('/document-templates/preview.pdf', {**data, 'template_id': created['id']}, 200).content)
    removed = api.call('DELETE', path + '/letterhead')
    assert removed['rich_text'] == rich
    updated = api.patch(path, {'version': removed['version'], 'body': 'Corpo alterado por cliente sem formatação.'})
    assert updated['rich_text'] is None and api.get(path)['rich_text'] is None
    assert api.get(path + '/revisions/1') == first
    assert api.get('/document-templates')['items'][0]['rich_text'] is None


def test_online_contract_uses_exact_approved_style_and_resolves_split_fields(online):
    api = online['api']
    admission = approve(online, submit(online, draft(online)))
    created = api.post('/document-templates', document())
    path = '/document-templates/' + created['id']
    bound = api.post('/admissions/' + admission['id'] + '/contract-revision', {
        'version': admission['version'], 'template_id': created['id'], 'template_version': 1,
        'reason': 'Modelo e apresentação conferidos pela direção.'}, 200)
    api.patch(path, {'version': 1, 'rich_text': document(24)['rich_text']})
    first = api.get(path + '/revisions/1')
    assert first['sha256'] == bound['contract_template_revision_sha256']
    assert api.get(path + '/revisions/2')['sha256'] != first['sha256']
    payload = {'enrollment_id': admission['enrollment_id'], 'template_version': 1, 'confirm_without_values': True}
    preview = api.post(path + '/preview', payload, 200)
    assert plain_text(preview['rich_text']) == preview['content']
    student = preview['rich_text']['paragraphs'][1]['runs'][1]
    assert student == {'text': 'Aluno Online', 'italic': True, 'underline': True, 'font': 'mono'}
    proof = api.post(path + '/preview.pdf', payload, 200)
    issued = api.post(path + '/issue', payload)
    assert api.post(path + '/issue', payload)['id'] == issued['id']
    for data in (proof.content, api.get('/files/' + issued['file_id'] + '/download').content):
        text = pdf_text(data)
        assert 'Aluno Online' in text and 'CPF:' not in text and 'Testemunhas' not in text
        assert 'PRÉVIA DO MODELO' not in text
    with SessionLocal() as db:
        stored = db.get(m.IssuedDocument, issued['id'])
        assert stored.snapshot['rich_text'] == first['content']['rich_text']
        assert stored.snapshot['template_revision_sha256'] == first['sha256']


@pytest.mark.parametrize('invalid', [{'text': 'Outro corpo de documento'}, {'color': 'url(arquivo)'},
                                      {'html': '<b>teste</b>'}, {'size': 600}, {'font': 'externa'}])
def test_invalid_format_cannot_replace_text_or_create_a_revision(api, invalid):
    created = api.post('/document-templates', document())
    path = '/document-templates/' + created['id']
    data = document()
    data['rich_text']['paragraphs'][0]['runs'][0].update(invalid)
    api.post('/document-templates', data, 422)
    api.post('/document-templates/preview.pdf', data, 422)
    api.patch(path, {**data, 'version': 1}, 422)
    assert len(api.get(path + '/revisions')['items']) == 1
    assert api.get(path)['rich_text'] == created['rich_text']


def test_word_copy_extracts_direct_styles_and_keeps_source_untouched(api):
    stream = BytesIO()
    with ZipFile(stream, 'w') as archive:
        archive.writestr('word/document.xml', '''<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
            <w:body><w:p><w:pPr><w:jc w:val="both"/></w:pPr><w:r><w:rPr><w:b/><w:i w:val="0"/>
            <w:u w:val="single"/><w:sz w:val="28"/><w:color w:val="A12B3C"/><w:rFonts w:ascii="Times New Roman"/>
            </w:rPr><w:t>Nome do aluno</w:t><w:br/><w:t>{{aluno.nome}}</w:t></w:r></w:p>
            <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Rodada escolar</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
            </w:body></w:document>''')
    uploaded = api.call('POST', '/document-sources/inspect', expect=201,
                        files={'file': ('Modelo.docx', stream.getvalue())})
    source = uploaded['source_file_id']
    prepared = api.post('/document-sources/prepare', {'source_file_id': source, 'mapping': []}, 200)
    rich = prepared['rich_text']
    assert plain_text(rich) == prepared['body'] == 'Nome do aluno\n{{aluno.nome}}\nRodada escolar'
    assert rich['paragraphs'][0] == {'align': 'justify', 'runs': [
        {'text': 'Nome do aluno', 'bold': True, 'underline': True, 'size': 14, 'color': '#a12b3c', 'font': 'serif'}]}
    copy = {**document(), 'body': prepared['body'], 'rich_text': rich}
    api.post('/document-templates', {**copy, 'source_docx_file_id': source}, 422)
    saved = api.post('/document-templates', copy)
    assert saved['source_docx_file_id'] is None and saved['rich_text'] == rich
    assert api.get('/files/' + source + '/download').content == stream.getvalue()
