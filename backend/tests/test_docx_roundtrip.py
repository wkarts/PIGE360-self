"""Modelos sintéticos. O DOCX exportado volta pelos mesmos endpoints usados no editor."""
from base64 import b64decode
from io import BytesIO
from zipfile import ZIP_DEFLATED, ZipFile

from lxml import etree as xml
from PIL import Image
from pypdf import PdfReader

from app.docx_export import CONTENT_TYPE
from app.docx_layout import archive, pdf
from app.docx_letterhead import NS, writer_watermark
from app.rich_text import plain_text
from test_contract_media import model as illustrated
from test_docx_layout import document as original_word
from test_docx_letterhead import image as artwork
from test_record_lifecycle import role_api

EDITABLE = '/document-templates/export.docx'
SOURCE = '/document-sources/export.docx'


def _model():
    data = illustrated()
    data['rich_text']['page_margins'] = {'top': 2200, 'bottom': 1750, 'left': 1360, 'right': 1470}
    data['rich_text']['paragraphs'][0] = {
        'align': 'justify',
        'word_layout': {'indent': 340, 'before': 18, 'after': 26, 'line': 300},
        'runs': [{'text': 'Cláusula 1 <início> & fim.\t', 'font': 'serif', 'size': 12, 'color': '#145424',
                  'bold': True, 'italic': True, 'underline': True},
                 {'text': '{{aluno.', 'bold': True}, {'text': 'nome}}', 'font': 'mono'}]}
    data['header_rich_text']['paragraphs'].append({'align': 'center', 'runs': [
        {'text': 'Contrato de {{escola.nome}}', 'size': 10, 'font': 'sans'}]})
    data['footer_rich_text']['paragraphs'].append({'align': 'right', 'runs': [
        {'text': 'Documento {{matricula.numero}}', 'size': 8, 'italic': True}]})
    data['field_options'] = {'aluno.nome': {'required': True, 'input_type': 'text'},
                             'matricula.numero': {'required': False, 'input_type': 'integer'}}
    data.update(body=plain_text(data['rich_text']), header=plain_text(data['header_rich_text']),
                footer=plain_text(data['footer_rich_text']))
    return data


def _upload(api, data):
    return api.call('POST', '/document-sources/inspect', expect=201, files={'file': ('Modelo.docx', data)})


def _prepare(api, data):
    stored = _upload(api, data)
    request = {'source_file_id': stored['source_file_id'], 'mapping': stored['suggestions']}
    return api.post('/document-sources/prepare', request, 200)


def _copy(prepared):
    keys = ('body', 'header', 'footer', 'rich_text', 'header_rich_text', 'footer_rich_text', 'field_options')
    return {'name': 'Cópia editável', 'require_signature': True, **{k: prepared[k] for k in keys}}


def test_unsaved_template_is_an_editable_word_file_with_headers_images_and_fields(api):
    data = _model()
    response = api.post(EDITABLE, data, 200)
    assert response.headers['content-type'] == CONTENT_TYPE
    assert 'no-store' in response.headers['cache-control']
    assert response.headers['content-disposition'] == 'attachment; filename="modelo.docx"'
    assert api.get('/document-templates?include_inactive=true')['items'] == []
    with archive(writer_watermark(response.content)) as rendered:
        with Image.open(BytesIO(rendered.read('word/media/pige-watermark.png'))) as watermark:
            assert watermark.getchannel('A').getextrema() == (38, 38)
    with archive(response.content) as word:
        root = xml.fromstring(word.read('word/document.xml'))
        assert root.find('.//w:pageBreakBefore', NS) is not None
        assert root.find('.//w:tab', NS) is not None
        assert '[[imagem]]' not in ''.join(root.itertext())
        assert len([name for name in word.namelist() if name.startswith('word/media/')]) == 4
        assert b'alphaModFix' in word.read('word/header1.xml')
        assert 'word/header1.xml' in word.namelist() and 'word/footer1.xml' in word.namelist()
        assert 'docProps/custom.xml' in word.namelist()
        assert all(b'TargetMode="External"' not in word.read(f) for f in word.namelist() if f.endswith('.rels'))
    pages = PdfReader(BytesIO(pdf(response.content))).pages
    assert len(pages) == 2
    for page in pages:
        text = page.extract_text()
        assert '{{escola.nome}}' in text and '{{matricula.numero}}' in text
        assert len(page.images) >= 3
    assert 'Cláusula 1 <início> & fim.' in pages[0].extract_text()
    result = _prepare(api, response.content)
    assert not result['warnings']
    assert '[[imagem]]' not in result['source_body']
    assert result['source_header'] == 'Contrato de {{escola.nome}}'
    for key in ('body', 'header', 'footer', 'header_rich_text', 'footer_rich_text', 'field_options'):
        assert result[key] == data[key]
    rich = result['rich_text']
    assert rich['page_margins'] == data['rich_text']['page_margins']
    assert rich['watermark'] == data['rich_text']['watermark']
    assert rich['paragraphs'][0]['runs'] == data['rich_text']['paragraphs'][0]['runs']
    assert rich['paragraphs'][0]['align'] == 'justify'
    assert rich['paragraphs'][0]['word_layout'] == {
        **data['rich_text']['page_margins'], **data['rich_text']['paragraphs'][0]['word_layout']}
    assert rich['paragraphs'][1]['page_break_before']
    assert rich['paragraphs'][1]['image'] == data['rich_text']['paragraphs'][1]['image']
    assert rich['paragraphs'][-1] == data['rich_text']['paragraphs'][-1]
    copy = _copy(result)
    copy['rich_text']['paragraphs'][-1]['runs'][0]['text'] = 'Uma cláusula alterada pelo editor.'
    copy['body'] = plain_text(copy['rich_text'])
    saved = api.post('/document-templates', copy)
    assert saved['body'] == copy['body']
    another = api.post(EDITABLE, {**copy, 'template_id': saved['id']}, 200)
    assert _prepare(api, another.content)['body'] == copy['body']


def test_header_logo_inside_a_table_is_not_discarded_in_editable_copy(api):
    data = _model()
    source = api.post(EDITABLE, data, 200).content
    result = BytesIO()
    word = '{' + NS['w'] + '}'
    with archive(source) as original, ZipFile(result, 'w', ZIP_DEFLATED) as exported:
        for name in original.namelist():
            part = original.read(name)
            if name == 'word/header1.xml':
                root = xml.fromstring(part)
                table = xml.SubElement(root, word + 'tbl')
                cell = xml.SubElement(xml.SubElement(table, word + 'tr'), word + 'tc')
                for paragraph in root.findall('w:p', NS):
                    cell.append(paragraph)
                part = xml.tostring(root)
            exported.writestr(name, part)
    prepared = _prepare(api, result.getvalue())
    assert prepared['header'] == data['header']
    assert prepared['header_rich_text']['paragraphs'][0]['image'] == data['header_rich_text']['paragraphs'][0]['image']
    assert prepared['rich_text']['watermark'] == data['rich_text']['watermark']


def test_letterhead_and_watermark_coexist_with_inline_header_and_stamps(api):
    data = _model()
    png = artwork()
    created = api.post('/document-templates', data)
    path = '/document-templates/' + created['id'] + '/letterhead'
    api.call('POST', path, files={'file': ('papel.png', png)})
    for mark in ('escola_ultima', 'manual', 'govbr'):
        data['rich_text']['paragraphs'].append({'align': 'center', 'runs': [
            {'text': '[[assinatura.' + mark + ']]'}]})
    data['body'] = plain_text(data['rich_text'])
    result = api.post(EDITABLE, {**data, 'template_id': created['id']}, 200)
    source = _upload(api, result.content)
    prepared = api.post('/document-sources/prepare', {'source_file_id': source['source_file_id']}, 200)
    assert prepared['has_letterhead'] and b64decode(prepared['letterhead_url'].split(',')[1]) == png
    assert prepared['rich_text']['watermark'] == data['rich_text']['watermark']
    assert prepared['header_rich_text'] == data['header_rich_text']
    assert prepared['body'] == data['body']
    copy = {**_copy(prepared), 'letterhead_source_id': source['source_file_id']}
    exported = api.post(EDITABLE, copy, 200)
    assert _prepare(api, exported.content)['letterhead_url'] == prepared['letterhead_url']
    assert api.post('/document-templates', copy)['letterhead_file_id']


def test_export_preserved_word_keeps_tables_media_and_mapping_without_touching_original(api):
    original = original_word()
    source = _upload(api, original)
    source['suggestions'][0]['accepted'] = True
    options = {'aluno.nome': {'required': True}}
    req = {'source_file_id': source['source_file_id'], 'mapping': source['suggestions'], 'field_options': options}
    result = api.post(SOURCE, req, 200)
    with archive(result.content) as word:
        root = xml.fromstring(word.read('word/document.xml'))
        assert root.find('.//w:tbl', NS) is not None
        assert word.read('word/media/preserved.bin') == b'unchanged-artwork'
        assert '{{aluno.nome}}' in ''.join(root.itertext())
    prepared = _prepare(api, result.content)
    assert prepared['field_options'] == options
    assert 'tabela' in ' '.join(prepared['warnings'])
    assert api.get('/files/' + source['source_file_id'] + '/download').content == original
    assert api.post(SOURCE, {'source_file_id': source['source_file_id']}, 200).content == original
    req['mapping'][0]['original'] = 'texto alterado'
    api.post(SOURCE, req, 409)


def test_style_inheritance_content_controls_watermark_and_active_headers(api):
    output = BytesIO()
    with ZipFile(output, 'w', ZIP_DEFLATED) as word:
        word.writestr('word/styles.xml', f'''<w:styles xmlns:w="{NS['w']}">
            <w:docDefaults><w:rPrDefault><w:rPr><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>
            <w:style w:type="paragraph" w:styleId="Base"><w:rPr><w:b/><w:i/></w:rPr></w:style>
            <w:style w:type="paragraph" w:styleId="Custom"><w:basedOn w:val="Base"/>
              <w:pPr><w:jc w:val="center"/></w:pPr></w:style>
            <w:style w:type="character" w:styleId="Ink"><w:rPr><w:color w:val="FACC00"/></w:rPr></w:style>
            </w:styles>''')
        word.writestr('word/document.xml', f'''<w:document xmlns:w="{NS['w']}" xmlns:r="{NS['r']}"><w:body>
            <w:p><w:pPr><w:pStyle w:val="Custom"/></w:pPr>
            <w:r><w:rPr><w:rStyle w:val="Ink"/><w:i w:val="0"/></w:rPr>
            <w:t>Estilo herdado com alterações locais.</w:t></w:r></w:p>
            <w:sectPr><w:headerReference w:type="default" r:id="r2"/></w:sectPr></w:body></w:document>''')
        word.writestr('word/header1.xml', f'<w:hdr xmlns:w="{NS["w"]}"><w:p><w:r><w:t>Órfão</w:t></w:r></w:p></w:hdr>')
        word.writestr('word/header2.xml', f'''<w:hdr xmlns:w="{NS['w']}" xmlns:v="urn:schemas-microsoft-com:vml">
            <w:sdt><w:sdtContent><w:p><w:r><w:t>Identificação da escola</w:t></w:r></w:p></w:sdtContent></w:sdt>
            <w:p><w:r><w:pict><v:shape style="width:240pt;rotation:315">
            <v:textpath string="RASCUNHO"/></v:shape></w:pict></w:r></w:p></w:hdr>''')
        word.writestr('word/_rels/document.xml.rels', f'''<Relationships>
            <Relationship Id="r2" Target="header2.xml" Type="{NS['r']}/header"/></Relationships>''')
    prepared = api.call('POST', '/document-templates/import-docx', files={'file': ('Modelo.docx', output.getvalue())})
    assert prepared['header'] == 'Identificação da escola'
    p = prepared['rich_text']['paragraphs'][0]
    assert p['align'] == 'center'
    assert p['runs'][0] == {'text': prepared['body'], 'bold': True, 'color': '#facc00', 'size': 11}
    assert prepared['rich_text']['watermark']['width'] == 240
    assert prepared['rich_text']['watermark']['src'].startswith('data:image/png;base64,')
    assert 'marca de texto' in ' '.join(prepared['warnings'])


def test_export_enforces_role_input_integrity_and_scope(api):
    data = _model()
    created = api.post('/document-templates', data)
    stored = _upload(api, original_word())
    viewer = role_api(api, 'viewer')
    other = api.client.post('/api/v1/schools', headers=api.headers,
                            json={'company_id': api.school['company_id'], 'name': 'Outra escola de teste'}).json()
    for route, payload in ((EDITABLE, {**data, 'template_id': created['id']}),
                           (SOURCE, {'source_file_id': stored['source_file_id']})):
        viewer.post(route, payload, 403)
        response = api.client.post('/api/v1/schools/' + other['id'] + route, headers=api.headers, json=payload)
        assert response.status_code == 404
    api.post(EDITABLE, {'body': 'Conteúdo com \x01 controle.', 'kind': 'declaration'}, 422)
    api.post(SOURCE, {'source_file_id': stored['source_file_id'], 'field_options': {'{{chave}}': {}}}, 422)
    data['rich_text']['watermark']['src'] = 'https://example.invalid/remoto.png'
    api.post(EDITABLE, data, 422)


def test_word_rewrites_start_indent_page_breaks_and_unused_header_variants(api):
    origin = BytesIO()
    with ZipFile(origin, 'w') as word:
        word.writestr('word/document.xml', f'''<w:document xmlns:w="{NS['w']}" xmlns:r="{NS['r']}"><w:body>
            <w:p><w:pPr><w:ind w:start="240"/></w:pPr>
            <w:r><w:t>Primeira folha</w:t><w:br w:type="page"/></w:r></w:p>
            <w:p><w:r><w:t>Segunda folha</w:t></w:r></w:p>
            <w:sectPr><w:headerReference w:type="first" r:id="r1"/>
            <w:headerReference w:type="default" r:id="r2"/>
            <w:headerReference w:type="even" r:id="r3"/></w:sectPr></w:body></w:document>''')
        word.writestr('word/_rels/document.xml.rels', f'''<Relationships>
            <Relationship Id="r2" Target="header2.xml" Type="{NS['r']}/header"/></Relationships>''')
        word.writestr('word/header2.xml', f'''<w:hdr xmlns:w="{NS['w']}">
            <w:p><w:r><w:t>Cabeçalho vigente</w:t></w:r></w:p></w:hdr>''')
    copy = _prepare(api, origin.getvalue())
    assert not copy['warnings']
    assert copy['body'] == 'Primeira folha\nSegunda folha'
    assert copy['source_body'] == 'Primeira folha\n\nSegunda folha'
    assert copy['header'] == 'Cabeçalho vigente'
    first, second = copy['rich_text']['paragraphs']
    assert first['word_layout']['indent'] == 240 and second['page_break_before']


def test_requirement_beyond_header_summary_is_preserved_in_linked_word(api):
    data = api.post(EDITABLE, _model(), 200).content
    output = BytesIO()
    with archive(data) as original, ZipFile(output, 'w', ZIP_DEFLATED) as saved:
        for name in original.namelist():
            part = original.read(name)
            if name == 'word/header1.xml':
                root = xml.fromstring(part)
                paragraph = xml.SubElement(root, '{'+NS['w']+'}p')
                run = xml.SubElement(paragraph, '{'+NS['w']+'}r')
                xml.SubElement(run, '{'+NS['w']+'}t').text = 'x' * 505 + ' {{escola.cnpj}}'
                part = xml.tostring(root)
            saved.writestr(name, part)
    source = _upload(api, output.getvalue())
    options = {'escola.cnpj': {'required': True}}
    word = api.post(SOURCE, {'source_file_id': source['source_file_id'],
                             'mapping': source['suggestions'], 'field_options': options}, 200)
    prepared = _prepare(api, word.content)
    assert 'escola.cnpj' not in prepared['source_header']
    assert prepared['field_options'] == options
