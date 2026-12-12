"""Cópia de trabalho do modelo em Word. Não emite, preenche nem assina contratos."""
from io import BytesIO
from zipfile import ZIP_DEFLATED, ZipFile

from lxml import etree as xml
from PIL import Image

from .docx_layout import archive
from .docx_letterhead import NS, REL
from .docx_options import add_field_options
from .security import fail

CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
TYPES = 'http://schemas.openxmlformats.org/package/2006/content-types'
PACKAGE = 'http://schemas.openxmlformats.org/package/2006/relationships'
PICTURE = 'http://schemas.openxmlformats.org/drawingml/2006/picture'
PREFIX = {**NS, 'pic': PICTURE}
FONTS = {'sans': 'Arial', 'serif': 'Times New Roman', 'mono': 'Courier New'}
# A4, em vigésimos de ponto. As margens correspondem às do editor nativo.
MARGINS = {'top': 2438, 'bottom': 1814, 'left': 1247, 'right': 1247}


def _element(name, **attrs):
    prefix, tag = name.split(':')
    return xml.Element('{' + PREFIX[prefix] + '}' + tag, nsmap=PREFIX,
                       attrib={k: str(v) for k, v in attrs.items()})


def _child(parent, name, /, **attrs):
    prefix, tag = name.split(':')
    element = xml.SubElement(parent, '{' + PREFIX[prefix] + '}' + tag)
    for key, value in attrs.items():
        element.set(('{' + NS['w'] + '}' if prefix == 'w' else '') + key, str(value))
    return element


def _relation(rels, kind, target):
    key = 'rId' + str(len(rels) + 1)
    xml.SubElement(rels, '{' + PACKAGE + '}Relationship', Id=key, Type=REL + '/' + kind, Target=target)
    return key


def _xml(node):
    return xml.tostring(node, encoding='UTF-8', xml_declaration=True, standalone=True)


def _run(paragraph, span, layout):
    run = _child(paragraph, 'w:r')
    if span.keys() - {'text'}:
        props = _child(run, 'w:rPr')
        if span.get('font'):
            font = FONTS[span['font']]
            _child(props, 'w:rFonts', ascii=font, hAnsi=font)
        for key, tag in (('bold', 'b'), ('italic', 'i')):
            if span.get(key):
                _child(props, 'w:' + tag)
        if span.get('color'):
            _child(props, 'w:color', val=span['color'][1:].upper())
        if span.get('size'):
            half_points = span['size'] * 2
            original = layout.get('size')
            if original and span['size'] == (original + 10) // 20:
                half_points = round(original / 10)
            _child(props, 'w:sz', val=half_points)
        if span.get('underline'):
            _child(props, 'w:u', val='single')
    for index, piece in enumerate(span['text'].split('\t')):
        if index:
            _child(run, 'w:tab')
        if piece:
            text = _child(run, 'w:t')
            text.set('{http://www.w3.org/XML/1998/namespace}space', 'preserve')
            text.text = piece


def _paragraph(parent, item, page_break, style=None):
    p = _child(parent, 'w:p')
    props = _child(p, 'w:pPr')
    layout = item.get('word_layout', {})
    if style:
        _child(props, 'w:pStyle', val=style)
    if page_break:
        _child(props, 'w:pageBreakBefore')
    spacing = {key: layout[key] for key in ('before', 'after', 'line') if key in layout}
    if 'line' in spacing:
        spacing['lineRule'] = 'exact'
    if spacing:
        _child(props, 'w:spacing', **spacing)
    if 'indent' in layout:
        _child(props, 'w:ind', left=layout['indent'])
    align = item.get('align', 'left')
    _child(props, 'w:jc', val='both' if align == 'justify' else align)
    if not item.get('image'):
        for span in item['runs']:
            _run(p, span, layout)
    return p


def _paragraphs(data, section):
    rich = data.rich_text if section == 'body' else getattr(data, section + '_rich_text')
    if rich and rich['paragraphs']:
        return rich['paragraphs']
    return [{'runs': [{'text': text}]} for text in getattr(data, section).split('\n')]


def _section(parent, margins, references, *, final=False):
    node = _child(parent, 'w:sectPr')
    for name, key in references.items():
        ref = _child(node, 'w:' + name + 'Reference', type='default')
        ref.set('{' + REL + '}id', key)
    if not final:
        _child(node, 'w:type', val='nextPage')
    _child(node, 'w:pgSz', w=11906, h=16838)
    _child(node, 'w:pgMar', **margins, header=min(624, margins['top']//2),
           footer=min(680, margins['bottom']//2), gutter=0)


class WordPackage:
    """Relações locais distintas para o corpo, o cabeçalho e o rodapé."""

    def __init__(self):
        self.files = {}
        self.types = xml.Element('{' + TYPES + '}Types', nsmap={None: TYPES})
        for ext, mime in (('xml', 'application/xml'), ('rels', 'application/vnd.openxmlformats-package.relationships+xml'),
                          ('png', 'image/png'), ('jpg', 'image/jpeg')):
            xml.SubElement(self.types, '{' + TYPES + '}Default', Extension=ext, ContentType=mime)
        self.rels = {}
        self.picture_id = 0
        self.relate('', 'officeDocument', 'word/document.xml')

    def relate(self, owner, kind, target):
        if owner not in self.rels:
            self.rels[owner] = xml.Element('{' + PACKAGE + '}Relationships', nsmap={None: PACKAGE})
        return _relation(self.rels[owner], kind, target)

    def add_part(self, name, kind, root):
        self.files['word/' + name] = _xml(root)
        xml.SubElement(self.types, '{' + TYPES + '}Override', PartName='/word/' + name,
                       ContentType='application/vnd.openxmlformats-officedocument.wordprocessingml.' + kind + '+xml')

    def picture(self, paragraph, owner, media=None, *, letterhead=None, watermark=False):
        from .contract_media import image_bytes
        data = letterhead or image_bytes(media['src'])
        with Image.open(BytesIO(data)) as bitmap:
            ext = 'png' if bitmap.format == 'PNG' else 'jpg'
            if letterhead:
                cx, cy = 7560000, 10692000
            else:
                max_height = {'header1.xml': 42, 'footer1.xml': 30}.get(owner, 400) if not watermark else 700
                width = min(media['width'], max_height * bitmap.width / bitmap.height)
                cx, cy = round(width * 12700), round(width * 12700 * bitmap.height / bitmap.width)
        self.picture_id += 1
        name = 'imagem' + str(self.picture_id) + '.' + ext
        self.files['word/media/' + name] = data
        key = self.relate(owner, 'image', 'media/' + name)
        drawing = _child(_child(paragraph, 'w:r'), 'w:drawing')
        if letterhead or watermark:
            frame = _child(drawing, 'wp:anchor', behindDoc=1, simplePos=0, relativeHeight=self.picture_id,
                           locked=0, layoutInCell=1, allowOverlap=1)
            _child(frame, 'wp:simplePos', x=0, y=0)
            for axis, offset in (('H', (7560000-cx)//2), ('V', (10692000-cy)//2)):
                position = _child(frame, 'wp:position' + axis, relativeFrom='page')
                _child(position, 'wp:posOffset').text = str(offset)
        else:
            frame = _child(drawing, 'wp:inline')
        _child(frame, 'wp:extent', cx=cx, cy=cy)
        if letterhead or watermark:
            _child(frame, 'wp:wrapNone')
        label = 'Timbre' if letterhead else 'Marca d’água' if watermark else 'Imagem'
        _child(frame, 'wp:docPr', id=self.picture_id, name=f'{label} {self.picture_id}')
        graphic = _child(_child(frame, 'a:graphic'), 'a:graphicData', uri=PICTURE)
        picture = _child(graphic, 'pic:pic')
        props = _child(picture, 'pic:nvPicPr')
        _child(props, 'pic:cNvPr', id=self.picture_id, name=name)
        _child(props, 'pic:cNvPicPr')
        fill = _child(picture, 'pic:blipFill')
        blip = _child(fill, 'a:blip')
        blip.set('{' + REL + '}embed', key)
        if watermark:
            _child(blip, 'a:alphaModFix', amt=media['opacity']*1000)
        _child(_child(fill, 'a:stretch'), 'a:fillRect')
        shape = _child(picture, 'pic:spPr')
        transform = _child(shape, 'a:xfrm')
        _child(transform, 'a:off', x=0, y=0)
        _child(transform, 'a:ext', cx=cx, cy=cy)
        _child(_child(shape, 'a:prstGeom', prst='rect'), 'a:avLst')

    def build(self, data, letterhead):
        references = {}
        watermark = (data.rich_text or {}).get('watermark')
        for name, tag in (('header', 'hdr'), ('footer', 'ftr')):
            if not getattr(data, name) and not (name == 'header' and (letterhead or watermark)):
                continue
            owner = name + '1.xml'
            references[name] = self.relate('document.xml', name, owner)
            margin = _element('w:' + tag)
            for index, item in enumerate(_paragraphs(data, name)):
                p = _paragraph(margin, item, False)
                if name == 'header' and index == 0:
                    if letterhead:
                        self.picture(p, owner, letterhead=letterhead)
                    if watermark:
                        self.picture(p, owner, watermark, watermark=True)
                if item.get('image'):
                    self.picture(p, owner, item['image'])
            self.add_part(owner, name, margin)
        root = _element('w:document')
        body = _child(root, 'w:body')
        previous = None
        margins = dict(MARGINS)
        manual = (data.rich_text or {}).get('page_margins')
        # Manter os padrões do editor como estilo do Word, sem sobrescrever
        # os ajustes de formatação feitos em cada trecho na volta ao sistema.
        styles = _element('w:styles')
        body_style = 'PIGE360Pagina' if manual else 'PIGE360Corpo'
        style = _child(styles, 'w:style', type='paragraph', styleId=body_style)
        _child(style, 'w:name', val='Corpo do modelo escolar')
        _child(_child(style, 'w:pPr'), 'w:spacing', after=283)
        defaults = _child(style, 'w:rPr')
        _child(defaults, 'w:rFonts', ascii='Arial', hAnsi='Arial')
        _child(defaults, 'w:sz', val=22)
        self.relate('document.xml', 'styles', 'styles.xml')
        self.add_part('styles.xml', 'styles', styles)
        for item in _paragraphs(data, 'body'):
            layout = item.get('word_layout', {})
            current = manual or {k: layout.get(k, v) for k, v in margins.items()}
            page_break = item.get('page_break_before') and previous is not None
            if previous is not None and current != margins:
                _section(previous.find('w:pPr', NS), margins, references)
                page_break = False
            margins = current
            previous = _paragraph(body, item, page_break, None if layout.keys() - {'indent'} else body_style)
            if item.get('image'):
                self.picture(previous, 'document.xml', item['image'])
        _section(body, margins, references, final=True)
        self.add_part('document.xml', 'document.main', root)
        for owner, rels in self.rels.items():
            self.files[('word/' if owner else '') + '_rels/' + owner + '.rels'] = _xml(rels)
        self.files['[Content_Types].xml'] = _xml(self.types)
        output = BytesIO()
        with ZipFile(output, 'w', ZIP_DEFLATED) as result:
            for name, content in self.files.items():
                result.writestr(name, content)
        return output.getvalue()


def export_editor(data, letterhead=None):
    try:
        content = WordPackage().build(data, letterhead)
    except (ValueError, OSError, Image.DecompressionBombError):
        fail(422, 'Não foi possível exportar o modelo. Confira as imagens e remova caracteres de controle.')
    content = add_field_options(content, data.field_options)
    with archive(content):
        return content
