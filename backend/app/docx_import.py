"""Extrair estilos e desenhos internos para a cópia, sem regravar o Word vinculado."""
from base64 import b64encode
from io import BytesIO
import re
from xml.etree import ElementTree as ET

from PIL import Image

from .docx_letterhead import NS, REL, _related, _page_image

W = '{' + NS['w'] + '}'
V = '{urn:schemas-microsoft-com:vml}'
R = '{' + REL + '}'
RUN_TAGS = ('b', 'i', 'u', 'sz', 'color', 'rFonts')
PARAGRAPH_TAGS = ('jc', 'spacing', 'ind', 'pageBreakBefore')


def _value(parent, path):
    node = parent.find(path, NS)
    return node.get(W + 'val') if node is not None else None


class Styles:
    """Resolve Normal e basedOn sem copiar XML desconhecido ou confiar nos nomes das fontes."""

    def __init__(self, z):
        self.styles = {}
        self.defaults = {}
        self.normal = None
        if 'word/styles.xml' not in z.namelist():
            return
        styles = ET.fromstring(z.read('word/styles.xml'))
        for name in ('rPr', 'pPr'):
            self.defaults[name] = styles.find(f'w:docDefaults/w:{name}Default/w:{name}', NS)
        for style in styles.findall('w:style', NS):
            key = style.get(W + 'styleId')
            if key:
                self.styles[key] = style
                if style.get(W + 'type') == 'paragraph' and style.get(W + 'default') in ('1', 'true', 'on'):
                    self.normal = key

    def _chain(self, key):
        chain = []
        while key in self.styles and len(chain) < 20 and self.styles[key] not in chain:
            node = self.styles[key]
            chain.append(node)
            key = _value(node, 'w:basedOn')
        return list(reversed(chain))

    def _resolve(self, block, name, tags, chain):
        props = block.find('w:' + name, NS)
        sources = [self.defaults.get(name)] + [style.find('w:' + name, NS) for style in chain]
        for source in reversed(sources):
            if source is None:
                continue
            for tag in tags:
                base = source.find('w:' + tag, NS)
                if base is None:
                    continue
                if props is None:
                    props = ET.Element(W + name)
                    block.insert(0, props)
                item = props.find('w:' + tag, NS)
                if item is None:
                    ET.SubElement(props, W + tag, base.attrib)
                elif tag in ('spacing', 'ind'):
                    for key, value in base.attrib.items():
                        item.attrib.setdefault(key, value)

    def apply(self, block):
        key = _value(block, 'w:pPr/w:pStyle') or self.normal
        chain = self._chain(key)
        if key in ('PIGE360Corpo', 'PIGE360Pagina') and key in self.styles:
            # As propriedades diretas de edições no Word continuam no bloco.
            # O PDF do editor já contém os padrões de fonte e espaçamento.
            return
        self._resolve(block, 'pPr', PARAGRAPH_TAGS, chain)
        for run in block.iterfind('.//w:r', NS):
            char_styles = self._chain(_value(run, 'w:rPr/w:rStyle'))
            self._resolve(run, 'rPr', RUN_TAGS, chain + char_styles)


class EditableWord:
    """A mídia da cópia compartilha os limites do modelo, inclusive entre as três partes."""

    def __init__(self, z, letterhead):
        from .contract_media import MediaBudget
        self.z = z
        self.letterhead = letterhead
        self.styles = Styles(z)
        self.watermark = None
        self.warnings = []
        self.budget = MediaBudget()
        self.attempts = 0
        self.document = ET.fromstring(z.read('word/document.xml'))
        self.page_margins = None
        self.native_styles = set()
        if 'PIGE360Pagina' in self.styles.styles or 'PIGE360Corpo' in self.styles.styles:
            from .docx_export import MARGINS
            from .rich_text import WORD_LIMITS
            sections = self.document.findall('.//w:sectPr/w:pgMar', NS)
            if len(sections) == 1:
                page = {k: sections[0].get(W + k, '') for k in MARGINS}
                if all(re.fullmatch('[0-9]{1,5}', v) and WORD_LIMITS[k][0] <= int(v) <= WORD_LIMITS[k][1]
                       for k, v in page.items()):
                    self.native_styles = {'PIGE360Corpo', 'PIGE360Pagina'} & self.styles.styles.keys()
                    margins = {k: int(v) for k, v in page.items()}
                    if margins != MARGINS or 'PIGE360Pagina' in self.styles.styles:
                        self.page_margins = margins
        if self.document.find('.//w:tbl', NS) is not None:
            self.warn('Na cópia editável, as células de tabela são separadas por barras. O Word vinculado mantém a tabela.')
        if self.document.find('.//w:numPr', NS) is not None:
            self.warn('Confira a numeração automática de listas. A cópia importa o texto, sem os contadores do Word.')

    def warn(self, message):
        if message not in self.warnings:
            self.warnings.append(message)

    def margins(self, name):
        candidates = sorted(n for n in self.z.namelist() if re.fullmatch(rf'word/{name}\d+\.xml', n))
        refs = self.document.findall('.//w:sectPr/w:' + name + 'Reference', NS)
        if not refs:
            return candidates
        label = 'cabeçalho' if name == 'header' else 'rodapé'
        ids = list(dict.fromkeys(r.get(R + 'id') for r in refs if r.get(W + 'type') == 'default'))
        if (len(ids) != 1 or self.document.find('.//w:sectPr/w:titlePg', NS) is not None
                or ('word/settings.xml' in self.z.namelist() and
                    ET.fromstring(self.z.read('word/settings.xml')).find('w:evenAndOddHeaders', NS) is not None)):
            self.warn(f'O Word possui variações de {label}. A cópia usa apenas o primeiro {label} padrão.')
        if not ids:
            return []
        try:
            target = _related(self.z, 'word/document.xml', ids[0], name)
            if target in candidates:
                return [target]
        except KeyError:
            pass
        self.warn(f'Não foi possível identificar o {label} padrão do Word.')
        return []

    def _load(self, part, key):
        target = _related(self.z, part, key, 'image')
        if not re.fullmatch(r'word/media/[^/]+\.(?:png|jpe?g)', target, re.I):
            raise ValueError()
        if self.z.getinfo(target).file_size > 512 * 1024:
            raise ValueError()
        raw = self.z.read(target)
        mime = 'image/png' if raw.startswith(b'\x89PNG') else 'image/jpeg'
        return f'data:{mime};base64,' + b64encode(raw).decode('ascii')

    def _drawing(self, frame, part):
        if self.letterhead and part.startswith('word/header') and _page_image(self.z, part, frame):
            return
        blip = frame.find('.//a:blip', NS)
        extent = frame.find('wp:extent', NS)
        if blip is None or extent is None:
            raise ValueError()
        width = round(int(extent.get('cx', '0')) / 12700)
        alpha = blip.find('a:alphaModFix', NS)
        opacity = round(int(alpha.get('amt', '15000')) / 1000) if alpha is not None else 15
        behind = frame.get('behindDoc') in ('1', 'true') and part.startswith('word/header')
        if behind and width > 540:
            raise ValueError()
        if frame.tag.endswith('anchor') and not behind:
            self.warn('As imagens flutuantes ficam em parágrafos próprios na cópia editável.')
        return self._load(part, blip.get(R + 'embed')), width, opacity if behind else None

    def _vml(self, shape, part):
        # Marcas do Word clássico usam um desenho VML, inclusive para texto em diagonal.
        style = shape.get('style', '')
        match = re.search(r'\bwidth:\s*([0-9.]+)(pt|in|cm|mm)', style)
        width = round(float(match[1]) * {'pt': 1, 'in': 72, 'cm': 72/2.54, 'mm': 72/25.4}[match[2]]) if match else 300
        image = shape.find(V + 'imagedata')
        if image is not None:
            return self._load(part, image.get(R + 'id')), width, 15 if part.startswith('word/header') else None
        path = shape.find(V + 'textpath')
        text = path.get('string', '').strip() if path is not None else ''
        if not text or len(text) > 100 or not part.startswith('word/header'):
            raise ValueError()
        from PIL import ImageDraw, ImageFont
        font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 64)
        x, y, right, bottom = font.getbbox(text)
        bitmap = Image.new('RGBA', (right-x+8, bottom-y+8))
        color = shape.get('fillcolor', '')[:7]
        ImageDraw.Draw(bitmap).text((4-x, 4-y), text, font=font,
                                    fill=color if re.fullmatch(r'#[0-9a-fA-F]{6}', color) else '#606060')
        rotation = re.search(r'\brotation:\s*(-?[0-9.]+)', style)
        if rotation:
            bitmap.thumbnail((1400, 360))
            bitmap = bitmap.rotate(-float(rotation[1]), expand=True, resample=Image.Resampling.BICUBIC)
        output = BytesIO()
        bitmap.save(output, 'PNG')
        self.warn('A marca de texto do Word foi convertida em imagem. Confira a posição e a intensidade.')
        return 'data:image/png;base64,' + b64encode(output.getvalue()).decode('ascii'), width, 25

    def images(self, block, part):
        pictures = []
        frames = block.findall('.//wp:inline', NS) + block.findall('.//wp:anchor', NS)
        # Se o Word oferece um desenho moderno e um substituto VML, não duplicar a figura.
        if not frames:
            frames = list(block.iter(V + 'shape'))
        for frame in frames:
            self.attempts += 1
            try:
                if self.attempts > 20:
                    raise ValueError()
                info = self._vml(frame, part) if frame.tag == V + 'shape' else self._drawing(frame, part)
                if info is None:
                    continue
                src, width, opacity = info
                picture = {'src': src, 'width': max(12, min(width, 480))}
                if opacity is not None:
                    if self.watermark:
                        raise ValueError()
                    picture['opacity'] = max(5, min(opacity, 60))
                    self.budget.add(picture, watermark=True)
                    self.watermark = picture
                else:
                    self.budget.add(picture)
                    pictures.append(picture)
            except (KeyError, ValueError, OSError, OverflowError, Image.DecompressionBombError):
                self.warn('Há desenhos não compatíveis ou acima do limite. O arquivo Word vinculado mantém a arte original.')
        return pictures
