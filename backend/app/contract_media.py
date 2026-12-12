"""Imagens locais do modelo, guardadas na mesma revisão do texto que as utiliza."""
import base64
from io import BytesIO

from PIL import Image, ImageOps
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Flowable


_FORMATS = {'data:image/png;base64': 'PNG', 'data:image/jpeg;base64': 'JPEG'}
_MAX_BYTES = 512 * 1024
_MAX_TOTAL = 2 * 1024 * 1024
_MAX_COUNT = 10


def _decode(src: str) -> tuple[bytes, str]:
    # Nunca entregar ao Pillow ou ReportLab um caminho/URL fornecido pelo cliente.
    if not isinstance(src, str) or len(src) > 4 * ((_MAX_BYTES + 2) // 3) + 23:
        raise ValueError('Cada imagem deve ter no máximo 512 KB.')
    prefix, _, encoded = src.partition(',')
    if prefix not in _FORMATS or not encoded:
        raise ValueError('Insira uma imagem local em PNG ou JPEG.')
    try:
        data = base64.b64decode(encoded, validate=True)
    except ValueError as exc:
        raise ValueError('Não foi possível ler a imagem do modelo.') from exc
    if len(data) > _MAX_BYTES:
        raise ValueError('Cada imagem deve ter no máximo 512 KB.')
    return data, _FORMATS[prefix]


def _bitmap(data: bytes, fmt: str) -> Image.Image:
    try:
        with Image.open(BytesIO(data), formats=[fmt]) as image:
            if image.width * image.height > 4_000_000 or getattr(image, 'is_animated', False):
                raise ValueError
            image.verify()
        with Image.open(BytesIO(data), formats=[fmt]) as image:
            # Decodificar os pixels para recusar também imagens incompletas.
            image.load()
            return ImageOps.exif_transpose(image)
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
        raise ValueError('Confira a imagem. Use PNG ou JPEG estático de até 4 milhões de pixels.') from exc


def image_bytes(src: str) -> bytes:
    """Validação compartilhada pelo modelo nativo e pela conversão do Word."""
    data, fmt = _decode(src)
    _bitmap(data, fmt).close()
    return data


class MediaBudget:
    """Limites cumulativos das três seções, incluindo a marca d'água."""
    def __init__(self):
        self.total = self.count = 0

    def add(self, item, *, watermark=False, rendered=False):
        keys = {'src', 'width', 'opacity'} if watermark else {'src', 'width'}
        if (not isinstance(item, dict) or item.keys() != keys
                or type(item['width']) is not int or not 12 <= item['width'] <= 480):
            raise ValueError('Confira a imagem e informe a largura entre 12 e 480 pontos.')
        if watermark and (type(item['opacity']) is not int or not 5 <= item['opacity'] <= 60):
            raise ValueError("A opacidade da marca d'água deve ficar entre 5% e 60%.")
        if self.count >= _MAX_COUNT:
            raise ValueError("Use até 10 imagens por modelo, incluindo a marca d'água.")
        data, fmt = _decode(item['src'])
        if self.total + len(data) > _MAX_TOTAL:
            raise ValueError('As imagens do modelo devem somar no máximo 2 MB.')
        # Na saída PDF o leitor abaixo já valida cada imagem ao obter seus pixels.
        if not rendered:
            _bitmap(data, fmt).close()
        self.count += 1
        self.total += len(data)


def _reader(src):
    with _bitmap(*_decode(src)) as image:
        # Somente pixels, inclusive o canal alfa. Sem metadados ou arquivo JPEG incorporado.
        return ImageReader(image.convert('RGBA' if image.has_transparency_data else 'RGB'))


def _size(reader, width, height):
    w, h = reader.getSize()
    scale = min(width / w, height / h)
    return w * scale, h * scale


class ContractImage(Flowable):
    """Parágrafo atômico, com alinhamento aplicado também nas margens desenhadas à mão."""
    def __init__(self, item, alignment, max_height):
        super().__init__()
        self.reader = _reader(item['src'])
        self.max_width, self.max_height = item['width'], max_height
        self.align = alignment

    def wrap(self, availWidth, availHeight):
        # A altura restante não deve encolher a figura no fim da folha.
        self.width = availWidth
        self.image_width, self.height = _size(self.reader, min(self.max_width, availWidth), self.max_height)
        return self.width, self.height

    def draw(self):
        x = (self.width - self.image_width) * {'right': 1, 'center': .5}.get(self.align, 0)
        self.canv.drawImage(self.reader, x, 0, width=self.image_width, height=self.height, mask='auto')


class ContractWatermark:
    """Uma única imagem por PDF, repetida sob o conteúdo, sem consumir altura da folha."""
    def __init__(self, item):
        self.reader = _reader(item['src'])
        self.opacity = item['opacity'] / 100
        self.width, self.height = _size(self.reader, item['width'], A4[1] - 72)

    def draw(self, canvas):
        canvas.saveState()
        canvas.setFillAlpha(self.opacity)
        canvas.drawImage(self.reader, (A4[0] - self.width) / 2, (A4[1] - self.height) / 2,
                         width=self.width, height=self.height, mask='auto')
        canvas.restoreState()
