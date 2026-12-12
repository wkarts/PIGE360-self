"""Paginação do corpo do contrato. Modelos nativos e timbres mantêm as regras anteriores."""
from io import BytesIO

from pypdf import PdfReader
import pytest
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import PageBreak, SimpleDocTemplate

from app.contract_templates import NS, _docx_editor_section, _formatted_content, _word_margins
from app.rich_text import apply_edits, plain_text, rich_paragraphs, validate_rich_text


def paragraph(text, **options):
    return {'align': 'left', 'runs': [{'text': text}] if text else [], **options}


def document(*blocks):
    return {'version': 1, 'paragraphs': list(blocks)}


def pages(data):
    output = BytesIO()
    flow = rich_paragraphs(data, ParagraphStyle('Body'), allow_page_breaks=True)
    SimpleDocTemplate(output).build(flow)
    return [page.extract_text().strip() for page in PdfReader(output).pages]


@pytest.mark.parametrize('bad', [False, 1, 'true', None])
def test_only_true_or_absent_is_valid(bad):
    value = document(paragraph('Texto', page_break_before=bad))
    with pytest.raises(ValueError):
        validate_rich_text(value, 'Texto', allow_page_breaks=True)


@pytest.mark.parametrize('bad', [
    None, [], {}, {'line': -1}, {'line': True}, {'size': 72}, {'top': '3000'},
    {'left': 55.5}, {'right': 9999999}, {'html': 'tag'},
])
def test_word_layout_only_allows_bounded_integer_measurements(bad):
    value = document(paragraph('Texto', word_layout=bad))
    with pytest.raises(ValueError):
        validate_rich_text(value, 'Texto', allow_page_breaks=True)


def test_page_break_survives_empty_fields_and_never_creates_empty_pages():
    rich = document(
        paragraph('Primeira página', page_break_before=True),
        paragraph('Nome: {{aluno.nome}}', page_break_before=True),
        paragraph(''),
        paragraph('Segunda página'),
        paragraph('', page_break_before=True),
    )
    data = _formatted_content(rich, {}, ['aluno.nome'])
    assert pages(data) == ['Primeira página', 'Segunda página']
    assert pages(document(paragraph('Página sem conteúdo seguinte'),
                          paragraph('', page_break_before=True))) == ['Página sem conteúdo seguinte']


def test_native_text_keeps_its_original_geometry_and_style():
    style = ParagraphStyle('Teste', leading=17, spaceAfter=20, leftIndent=10, fontSize=10)
    rich = document(paragraph('Contrato educacional'))
    first, = rich_paragraphs(rich, style, allow_page_breaks=True)
    assert (first.style.leading, first.style.spaceAfter, first.style.leftIndent) == (17, 20, 10)
    assert not isinstance(first, PageBreak)


def test_ruler_indent_only_moves_the_selected_paragraph_in_preview_pdf(api):
    def positions(**options):
        rich = document(paragraph('Antes'), paragraph('Recuado', **options), paragraph('Depois'))
        rich['paragraphs'][1]['runs'][0]['font'] = 'sans'
        data = {'name': 'Termo de teste', 'kind': 'declaration', 'body': plain_text(rich), 'rich_text': rich}
        result = api.post('/document-templates/preview.pdf', data, 200)
        proof = PdfReader(BytesIO(result.content))
        assert len(proof.pages) == 1
        found = {}

        def collect(text, matrix, text_matrix, font, size):
            if text.strip() in ('Antes', 'Recuado', 'Depois'):
                x, y = text_matrix[4:]
                found[text.strip()] = (matrix[4] + x, matrix[5] + y, font['/BaseFont'], size)

        proof.pages[0].extract_text(visitor_text=collect)
        return found

    original = positions()
    adjusted = positions(word_layout={'indent': 567})
    assert adjusted['Antes'] == original['Antes']
    assert adjusted['Recuado'][0] == pytest.approx(original['Recuado'][0] + cm, abs=0.01)
    assert adjusted['Recuado'][1:] == original['Recuado'][1:]
    assert adjusted['Depois'] == original['Depois']


def test_ruler_does_not_resize_an_imported_page_with_new_paragraphs():
    first = paragraph('Importado', word_layout={'top': 3200, 'left': 2100, 'right': 2000, 'bottom': 2200})
    rich = document(first, paragraph('Novo', word_layout={'indent': 567}))
    margins = _word_margins({'rich_text': rich, 'header': '', 'footer': ''})
    assert margins == dict(top=160, left=105, right=100, bottom=110)


def test_word_sections_and_explicit_breaks_preserve_layout_in_editable_copy():
    xml = f'''<w:document xmlns:w="{NS["w"]}"><w:body>
        <w:p><w:pPr><w:pageBreakBefore/><w:spacing w:lineRule="exact" w:line="228" w:before="20" w:after="0"/>
          <w:ind w:left="120"/></w:pPr>
          <w:r><w:rPr><w:sz w:val="19"/><w:rFonts w:ascii="Arial"/></w:rPr>
          <w:t>Texto inicial</w:t></w:r></w:p>
        <w:p><w:pPr><w:sectPr><w:pgMar w:top="2400" w:bottom="1100" w:left="800" w:right="900"/></w:sectPr></w:pPr></w:p>
        <w:p><w:r><w:t>Segundo trecho</w:t><w:br w:type="page"/><w:t>Terceiro trecho</w:t></w:r></w:p>
        <w:p><w:pPr><w:pageBreakBefore/></w:pPr><w:r><w:t>Fim do contrato</w:t></w:r></w:p>
        <w:sectPr><w:pgMar w:top="3000" w:bottom="1100" w:left="800" w:right="900"/></w:sectPr>
    </w:body></w:document>'''
    body, data = _docx_editor_section(xml.encode())
    assert plain_text(data) == body
    first = data['paragraphs'][0]
    assert first['word_layout'] == dict(top=2400, bottom=1100, left=800, right=900, line=228,
                                        before=20, after=0, indent=120, size=190)
    assert data['paragraphs'][-1]['word_layout']['top'] == 3000
    assert pages(data) == ['Texto inicial', 'Segundo trecho', 'Terceiro trecho', 'Fim do contrato']
    first_pdf = rich_paragraphs(data, ParagraphStyle('Teste'), allow_page_breaks=True)[0]
    assert first_pdf.style.leading == 11.4
    assert first_pdf.style.leftIndent == 6 and first_pdf.style.spaceBefore == 1
    assert first_pdf.frags[0].fontSize == 9.5
    final = apply_edits(data['paragraphs'][-1], [(0, 3, 'Final')])
    assert final['page_break_before'] and final['word_layout']['top'] == 3000


def test_break_in_body_only_and_round_trip_in_saved_model(api):
    first = paragraph('Primeira página')
    second = paragraph('Nome: {{escola.nome}}', page_break_before=True, word_layout={'line': 275})
    rich = document(first, second)
    data = {'name': 'Termo de teste', 'kind': 'declaration', 'body': plain_text(rich), 'rich_text': rich}
    for name in ['header', 'footer']:
        api.post('/document-templates', {**data, name: data['body'], name+'_rich_text': rich}, 422)
    saved = api.post('/document-templates', data)
    assert api.get('/document-templates/'+saved['id'])['rich_text'] == rich
    result = api.post('/document-templates/preview.pdf', data, 200)
    proof = PdfReader(BytesIO(result.content))
    assert len(proof.pages) == 2
    assert 'Primeira página' in proof.pages[0].extract_text()
    assert '[Nome da escola]' in proof.pages[1].extract_text()
