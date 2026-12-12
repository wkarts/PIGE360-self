"""Contrato do editor v1 e do PDF seguro, sem banco nem dados de uma escola."""
from copy import deepcopy
from io import BytesIO

import pytest
from pypdf import PdfReader
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Spacer

from app.rich_text import (
    apply_edits, paragraph_text, plain_text, rich_paragraphs, trim_document, validate_rich_text,
)


def paragraph(*runs, align='left'):
    return {'align': align, 'runs': [{'text': r} if isinstance(r, str) else r for r in runs]}


def document(*paragraphs):
    return {'version': 1, 'paragraphs': list(paragraphs)}


def test_legacy_and_exact_text_with_trimming_only_at_edges():
    assert validate_rich_text(None, 'Texto legado') is None
    data = document(paragraph(' '), paragraph('  ', {'text': 'Nome: ', 'bold': True}, '  Maria'),
                    paragraph(), paragraph({'text': 'Outra linha   ', 'italic': True}), paragraph())
    before = deepcopy(data)
    assert validate_rich_text(data, plain_text(data)) == data
    normalized = validate_rich_text(data, 'Nome:   Maria\n\nOutra linha')
    assert normalized == document(
        paragraph({'text': 'Nome: ', 'bold': True}, '  Maria'),
        paragraph(), paragraph({'text': 'Outra linha', 'italic': True}))
    assert data == before
    with pytest.raises(ValueError, match='não corresponde'):
        validate_rich_text(data, 'Nome: Maria\n\nOutra linha')
    with pytest.raises(ValueError, match='não corresponde'):
        validate_rich_text(data, 'Nome:   Maria\n\nLinha alterada')
    blank = validate_rich_text(document(paragraph('   ')), '')
    assert plain_text(blank) == ''


@pytest.mark.parametrize('invalid', [
    {}, {'version': True, 'paragraphs': []}, {'version': 2, 'paragraphs': []},
    {'version': 1, 'paragraphs': 'a'}, {**document(), 'html': 'a'},
    document({'runs': []}), document({'align': 'left', 'runs': [], 'html': ''}),
    document(paragraph('a', align=[])), document(paragraph('a', align='start')),
    document(paragraph({'text': None})), document(paragraph('a\nb')),
    document(paragraph('a\x00b')), document(paragraph({'text': 'a', 'bold': 1})),
    document(paragraph({'text': 'a', 'italic': 'true'})),
    document(paragraph({'text': 'a', 'underline': None})),
    document(paragraph({'text': 'a', 'size': 7})),
    document(paragraph({'text': 'a', 'size': 37})),
    document(paragraph({'text': 'a', 'size': 12.5})),
    document(paragraph({'text': 'a', 'color': '#abc'})),
    document(paragraph({'text': 'a', 'color': '#ffffff" size="99'})),
    document(paragraph({'text': 'a', 'font': ['sans']})),
    document(paragraph({'text': 'a', 'font': 'arquivo.ttf'})),
    document(paragraph({'text': 'a', 'href': 'https://example.invalid'})),
])
def test_unknown_properties_invalid_styles_and_types_are_rejected(invalid):
    with pytest.raises(ValueError):
        validate_rich_text(invalid, 'a')


def test_render_rechecks_style_attributes_before_generating_markup():
    bad = document(paragraph({'text': 'a', 'size': '12" color="red'}))
    with pytest.raises(ValueError):
        rich_paragraphs(bad, ParagraphStyle('Teste'))


def test_variable_in_multiple_runs_takes_style_of_first_character_without_mutating_template():
    source = paragraph('Nome: ', {'text': '{{al', 'color': '#016C73', 'bold': True},
                       {'text': 'uno.nome}}', 'italic': True}, {'text': ' fim', 'underline': True}, align='right')
    original = deepcopy(source)
    token_end = paragraph_text(source).index(' fim')
    merged = apply_edits(source, [(token_end+1, token_end+4, 'final'), (6, token_end, 'João')])
    assert merged == paragraph('Nome: ', {'text': 'João', 'color': '#016C73', 'bold': True},
                               {'text': ' final', 'underline': True}, align='right')
    assert source == original
    with pytest.raises(ValueError):
        apply_edits(source, [(6, token_end, 'A'), (8, token_end, 'B')])


def test_trim_is_compatible_with_empty_and_multiline_replacements():
    assert trim_document(document()) == document()
    assert trim_document(document(paragraph('  '), paragraph())) == document()
    filled = document(paragraph(' '), paragraph({'text': '  Linha A\nLinha B  ', 'bold': True}, align='center'))
    assert trim_document(filled) == document(paragraph({'text': 'Linha A\nLinha B', 'bold': True}, align='center'))


def test_fields_are_resolved_once_and_markup_is_printed_literally():
    data = document(paragraph({'text': '{{escola', 'bold': True}, '.nome}}', align='center'),
                    paragraph('{{ Campo desconhecido }}'), paragraph(),
                    paragraph({'text': 'Fim', 'underline': True, 'size': 36, 'color': '#AA3366', 'font': 'serif'}, align='justify'))
    text = '<img src="nao-existe"> & <b>nome literal</b>'
    seen = []

    def substitute(token):
        seen.append(token)
        return text if token == '{{escola.nome}}' else ''

    body = ParagraphStyle('Corpo', fontSize=10, leading=14)
    first, space, last = rich_paragraphs(data, body, substitute=substitute)
    assert seen == ['{{escola.nome}}', '{{ Campo desconhecido }}']
    assert first.getPlainText() == text and first.style.alignment == TA_CENTER
    assert all(f.bold and not f.link and not hasattr(f, 'cbDefn') for f in first.frags)
    assert isinstance(space, Spacer) and space.height == 14
    assert last.style.alignment == TA_JUSTIFY and last.style.leading >= 36
    assert last.frags[0].fontName == 'Times-Roman'
    assert last.frags[0].textColor.hexval() == '0xaa3366'
    assert last.frags[0].us_lines
    assert body.leading == 14 and body.fontSize == 10


def test_pdf_long_document_splits_across_pages_with_unicode_and_font_variants():
    from app.school_reports import _readable_fonts

    style = ParagraphStyle('Corpo', fontName=_readable_fonts()[0], fontSize=10, leading=13)
    data = document(
        paragraph({'text': 'Abertura em itálico', 'italic': True}),
        paragraph({'text': 'Secretaria', 'bold': True}),
        paragraph({'text': 'Início da declaração ', 'font': 'sans', 'size': 8},
                  {'text': 'Documento escolar. ' * 580, 'font': 'mono', 'size': 12},
                  {'text': 'Último trecho', 'font': 'serif', 'bold': True, 'italic': True}))
    flow = rich_paragraphs(validate_rich_text(data, plain_text(data)), style)
    assert flow[0].frags[0].italic and flow[0].frags[0].fontName != style.fontName
    assert flow[1].frags[0].fontName == 'SchoolText-Bold'
    assert flow[-1].frags[1].fontName == 'Courier'
    target = BytesIO()
    SimpleDocTemplate(target).build(flow)
    pages = PdfReader(target).pages
    assert len(pages) > 1
    rendered = ' '.join(' '.join(page.extract_text().split()) for page in pages)
    assert 'Abertura em itálico' in rendered and 'Último trecho' in rendered
    assert rendered.count('Documento escolar.') == 580
