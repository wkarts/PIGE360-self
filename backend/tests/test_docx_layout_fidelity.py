"""Somente OOXML e imagens sintéticos. O conversor é o mesmo da emissão."""
from io import BytesIO
from zipfile import ZIP_DEFLATED, ZipFile

from lxml import etree as et
from PIL import Image, ImageDraw
from pypdf import PdfReader

from app.docx_layout import NS, fill, mapped, pdf, suggest

RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
PACKAGE = 'http://schemas.openxmlformats.org/package/2006/relationships'


def _relationships(kind, target):
    return (f'<Relationships xmlns="{PACKAGE}">'
            f'<Relationship Id="rId1" Type="{RELS}/{kind}" Target="{target}"/>'
            '</Relationships>')


def _docx(body, artwork=None):
    stream = BytesIO()
    with ZipFile(stream, 'w', ZIP_DEFLATED) as out:
        out.writestr('[Content_Types].xml', '''
          <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
            <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
            <Default Extension="xml" ContentType="application/xml"/>
            <Default Extension="png" ContentType="image/png"/>
            <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
            <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
          </Types>''')
        out.writestr('_rels/.rels', _relationships('officeDocument', 'word/document.xml'))
        out.writestr('word/document.xml',
                     f'<w:document xmlns:w="{NS["w"]}" xmlns:r="{RELS}"><w:body>{body}</w:body></w:document>')
        if artwork:
            out.writestr('word/_rels/document.xml.rels', _relationships('header', 'header1.xml'))
            out.writestr('word/_rels/header1.xml.rels', _relationships('image', 'media/papel.png'))
            out.writestr('word/media/papel.png', artwork)
            out.writestr('word/header1.xml', f'''
              <w:hdr xmlns:w="{NS["w"]}" xmlns:r="{RELS}"
                     xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
                     xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
                     xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
                <w:p><w:r><w:drawing>
                  <wp:anchor behindDoc="1" simplePos="0" relativeHeight="0" locked="1" layoutInCell="1" allowOverlap="1">
                    <wp:simplePos x="0" y="0"/>
                    <wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH>
                    <wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV>
                    <wp:extent cx="7560000" cy="10692000"/><wp:wrapNone/>
                    <wp:docPr id="1" name="Folha de teste"/>
                    <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
                      <pic:pic>
                        <pic:nvPicPr><pic:cNvPr id="0" name="papel.png"/><pic:cNvPicPr/></pic:nvPicPr>
                        <pic:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
                        <pic:spPr>
                          <a:xfrm><a:off x="0" y="0"/><a:ext cx="7560000" cy="10692000"/></a:xfrm>
                          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
                        </pic:spPr>
                      </pic:pic>
                    </a:graphicData></a:graphic>
                  </wp:anchor>
                </w:drawing></w:r></w:p>
              </w:hdr>''')
    return stream.getvalue()


def _document(data):
    with ZipFile(BytesIO(data)) as z:
        return et.fromstring(z.read('word/document.xml'))


def test_unmapped_original_keeps_signatures_and_spacing_byte_for_byte():
    doc = _docx('<w:p><w:r><w:t xml:space="preserve">   Assinatura      __________  </w:t></w:r></w:p>')
    assert mapped(doc, []) == doc
    assert fill(doc, {}) == doc


def test_split_field_preserves_leading_run_and_fixed_signatures():
    doc = _docx('''
        <w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">   {{alu</w:t></w:r>
        <w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">no.nome}}  </w:t></w:r></w:p>
        <w:p><w:r><w:t xml:space="preserve">   Assinatura       __________  </w:t></w:r></w:p>''')
    output = _document(fill(doc, {'aluno.nome': 'Aluno de nome composto'}))
    runs = output.findall('.//w:r', NS)
    assert runs[0].find('w:rPr/w:b', NS) is not None
    assert [r.findtext('w:t', namespaces=NS) for r in runs] == [
        '   Aluno de nome composto', '  ', '   Assinatura       __________  ']


def test_empty_optional_field_keeps_section_and_page_breaks():
    doc = _docx('''
        <w:p><w:pPr><w:sectPr><w:pgMar w:top="1700"/></w:sectPr></w:pPr>
          <w:r><w:t>CPF: {{aluno.cpf}}</w:t></w:r></w:p>
        <w:p><w:r><w:br w:type="page"/><w:t>Nome: {{testemunha1.nome}}</w:t></w:r></w:p>
        <w:sectPr><w:pgMar w:top="1200"/></w:sectPr>''')
    output = _document(fill(doc, {}))
    assert len(output.findall('.//w:sectPr', NS)) == 2
    assert output.find('.//w:br', NS) is not None
    assert not ''.join(output.itertext()).strip()


def test_pdf_keeps_repeated_background_losslessly_after_mapping_and_filling():
    paper = Image.new('RGB', (280, 396), 'white')
    draw = ImageDraw.Draw(paper)
    draw.rectangle((0, 8, 279, 27), fill='#006770')
    draw.ellipse((52, 100, 228, 276), fill='#F2F8FA')
    draw.line((22, 379, 258, 379), fill='#153256', width=2)
    pixels = BytesIO()
    paper.save(pixels, format='PNG')
    page = '<w:pgSz w:w="11906" w:h="16838"/>'
    doc = _docx(
        '<w:p><w:r><w:t>Ficha do estudante: {{aluno.nome}}</w:t></w:r></w:p>'
        '<w:p><w:pPr><w:sectPr><w:headerReference w:type="default" r:id="rId1"/>'
        + page + '<w:pgMar w:top="2000" w:bottom="1200" w:left="900" w:right="900" w:header="0" w:footer="0" w:gutter="0"/>'
        '</w:sectPr></w:pPr><w:r><w:t>Referência: {{codigo}}</w:t></w:r></w:p>'
        '<w:p><w:r><w:t>Encerramento do documento</w:t></w:r></w:p>'
        '<w:sectPr>' + page + '</w:sectPr>', pixels.getvalue())
    choices = suggest(doc)
    choices[0]['field'] = 'contratante1.nome'
    rendered = fill(mapped(doc, choices), {'contratante1.nome': 'Responsável de teste'})
    with ZipFile(BytesIO(doc)) as original, ZipFile(BytesIO(rendered)) as issued:
        for part in ('word/header1.xml', 'word/media/papel.png', 'word/_rels/header1.xml.rels'):
            assert issued.read(part) == original.read(part)
    pages = PdfReader(BytesIO(pdf(rendered))).pages
    assert len(pages) == 2
    assert 'Responsável de teste' in pages[0].extract_text()
    assert 'Referência:' not in pages[0].extract_text()
    assert 'Encerramento do documento' in pages[1].extract_text()
    for page in pages:
        assert len(page.images) == 1
        embedded = page.images[0].image.convert('RGB')
        assert embedded.size == paper.size
        assert embedded.tobytes() == paper.tobytes()
