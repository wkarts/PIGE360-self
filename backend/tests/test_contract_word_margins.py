"""Cópia com estilos de cabeçalho e rodapé, sem alterar o DOCX de origem."""
from io import BytesIO
from zipfile import ZipFile

from app.docx_layout import NS
from app.rich_text import plain_text


def _source():
    stream = BytesIO()
    with ZipFile(stream, 'w') as archive:
        archive.writestr('word/document.xml', '<w:document xmlns:w="' + NS['w'] + '">'
                         '<w:body><w:p><w:r><w:t>Documento de acompanhamento escolar.</w:t></w:r></w:p>'
                         '</w:body></w:document>')
        archive.writestr('word/header1.xml', '<w:hdr xmlns:w="' + NS['w'] + '">'
                         '<w:p><w:pPr><w:jc w:val="center"/></w:pPr>'
                         '<w:r><w:rPr><w:b/><w:sz w:val="26"/></w:rPr><w:t>{{escola.nome}}</w:t></w:r>'
                         '</w:p></w:hdr>')
        archive.writestr('word/footer1.xml', '<w:ftr xmlns:w="' + NS['w'] + '">'
                         '<w:p><w:pPr><w:jc w:val="right"/></w:pPr>'
                         '<w:r><w:rPr><w:i/><w:color w:val="124AAD"/></w:rPr><w:t>{{aluno.nome}}</w:t></w:r>'
                         '</w:p></w:ftr>')
    return stream.getvalue()


def _check_margins(data, footer):
    header_style, footer_style = data['header_rich_text'], data['footer_rich_text']
    assert plain_text(header_style) == data['header'] == '{{escola.nome}}'
    assert plain_text(footer_style) == data['footer'] == '{{' + footer + '}}'
    assert set(data['placeholders']) == {'escola.nome', footer}
    header_p, footer_p = header_style['paragraphs'][0], footer_style['paragraphs'][0]
    assert header_p['align'] == 'center' and footer_p['align'] == 'right'
    assert header_p['runs'][0]['bold'] and header_p['runs'][0]['size'] == 13
    assert footer_p['runs'][0]['italic'] and footer_p['runs'][0]['color'].lower() == '#124aad'


def test_import_docx_returns_editable_styled_margins(api):
    result = api.call('POST', '/document-templates/import-docx', files={'file': ('Escola.docx', _source())})
    _check_margins(result, 'aluno.nome')
    assert api.get('/document-templates?include_inactive=true')['items'] == []


def test_prepared_copy_keeps_mapped_styles_and_original_rejects_editor_overrides(api):
    original = _source()
    source = api.call('POST', '/document-sources/inspect', expect=201, files={'file': ('Escola.docx', original)})
    file_id, mapping = source['source_file_id'], source['suggestions']
    next(item for item in mapping if item['part'] == 'word/footer1.xml')['field'] = 'matricula.numero'
    prepared = api.post('/document-sources/prepare', {'source_file_id': file_id, 'mapping': mapping}, 200)
    _check_margins(prepared, 'matricula.numero')

    payload = {'name': 'Modelo com timbre', 'kind': 'educational_contract', 'require_signature': True,
               'active': False, **{key: prepared[key] for key in ('header', 'body', 'footer')}}
    word = {**payload, 'source_docx_file_id': file_id, 'docx_mapping': mapping}
    keys = ('header_rich_text', 'footer_rich_text')
    for key in keys:
        api.post('/document-templates', {**word, key: prepared[key]}, 422)
    preserved = api.post('/document-templates', word)
    assert preserved['source_docx_file_id'] == file_id and all(preserved[key] is None for key in keys)

    copy = api.post('/document-templates', {**payload, **{key: prepared[key] for key in keys}})
    assert copy['source_docx_file_id'] is None and all(copy[key] == prepared[key] for key in keys)
    assert api.get('/files/' + file_id + '/download').content == original
