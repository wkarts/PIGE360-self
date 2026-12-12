"""Medidas explícitas substituem a geometria importada e sobrevivem à emissão."""
from io import BytesIO

import pytest
from pypdf import PdfReader

from app.rich_text import validate_rich_text

EDGES = dict(left=1200, right=1500, top=1700, bottom=1450)


@pytest.mark.parametrize('edges', [{}, {'left': 1200}, {**EDGES, 'extra': 1}, {**EDGES, 'top': False},
                                  {**EDGES, 'bottom': -1}, {**EDGES, 'right': 10000}])
def test_invalid_edges(edges):
    with pytest.raises(ValueError, match='margens'):
        validate_rich_text({'version': 1, 'page_margins': edges, 'paragraphs': []}, '', allow_page_breaks=True)


def test_editor_margins_in_saved_model_and_preview(api):
    def preview(edges):
        body = 'Cláusula de aula'
        rich = {'version': 1, 'page_margins': edges, 'paragraphs': [
            {'align': 'left', 'word_layout': dict(top=2600, bottom=2500, left=2200, right=2200),
             'runs': [{'text': body}]}]}
        data = dict(name='Régua', kind='declaration', body=body, rich_text=rich, header='Topo', footer='Rodapé')
        saved = api.post('/document-templates', {**data, 'name': 'Régua ' + str(edges['left'])})
        assert saved['rich_text']['page_margins'] == edges
        pdf = PdfReader(BytesIO(api.post('/document-templates/preview.pdf', data, 200).content))
        positions = {}

        def collect(text, matrix, text_matrix, font, size):
            if text.strip() in (body, 'Rodapé', 'Topo'):
                positions[text.strip()] = tuple(a + b for a, b in zip(matrix[4:], text_matrix[4:]))

        pdf.pages[0].extract_text(visitor_text=collect)
        return positions

    first = preview(EDGES)
    second = preview(dict(left=1600, right=1900, top=2100, bottom=1850))
    for name in ('Cláusula de aula', 'Rodapé', 'Topo'):
        assert second[name][0] == pytest.approx(first[name][0] + 20, abs=.01)
    assert second['Cláusula de aula'][1] == pytest.approx(first['Cláusula de aula'][1] - 20, abs=.01)
    assert second['Rodapé'][1] > first['Rodapé'][1]
