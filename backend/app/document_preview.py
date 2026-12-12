"""Prévia de contratos gerados pelo servidor, sem plug-in de PDF no navegador."""

from base64 import b64encode
from io import BytesIO
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

from PIL import Image
from pypdf import PdfReader
from pypdf.errors import PyPdfError

from .security import fail


MAX_PAGES = 24
MAX_PDF_BYTES = 10 * 1024 * 1024
MAX_IMAGES_BYTES = 12 * 1024 * 1024
PAGE_PIXELS = 1600
TIMEOUT = 25


def _unavailable(status, message):
    fail(status, f'{message} Use “Baixar PDF” para conferir o documento completo.')


def _page_count(pdf: bytes) -> int:
    if len(pdf) > MAX_PDF_BYTES:
        _unavailable(413, 'O arquivo excede o limite de 10 MB para a prévia na tela.')
    try:
        reader = PdfReader(BytesIO(pdf), strict=True)
        if reader.is_encrypted:
            _unavailable(422, 'A prévia na tela não aceita PDF protegido.')
        count = len(reader.pages)
    except (PyPdfError, ValueError, TypeError, KeyError, IndexError, RecursionError, OSError):
        _unavailable(422, 'Não foi possível ler o PDF para a prévia.')
    if not count:
        _unavailable(422, 'O PDF não contém páginas para exibir.')
    if count > MAX_PAGES:
        _unavailable(413, f'A prévia na tela aceita até {MAX_PAGES} páginas.')
    return count


def page_preview(pdf: bytes) -> dict:
    """Usa o mesmo PDF para desenhar a prévia e para o download, sem persistir a via."""
    count = _page_count(pdf)
    executable = shutil.which('pdftoppm')
    if not executable:
        _unavailable(503, 'O visualizador de páginas está indisponível.')
    images = []
    try:
        with TemporaryDirectory(prefix='pige-preview-') as folder:
            # O limite de tempo cobre todas as páginas. O Poppler preserva a proporção
            # de cada folha e limita o lado maior mesmo em arquivos com formatos mistos.
            prefix = Path(folder) / 'page'
            subprocess.run(
                [executable, '-f', '1', '-l', str(count), '-scale-to', str(PAGE_PIXELS),
                 '-cropbox', '-jpeg', '-jpegopt', 'quality=90', '-', str(prefix)],
                input=pdf, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                check=True, timeout=TIMEOUT,
            )
            files = {int(p.stem.split('-')[-1]): p for p in Path(folder).glob('page-*.jpg')}
            if set(files) != set(range(1, count + 1)):
                _unavailable(422, 'A prévia ficou incompleta.')
            if sum(p.stat().st_size for p in files.values()) > MAX_IMAGES_BYTES:
                _unavailable(413, 'As imagens são grandes demais para a prévia na tela.')
            for number in range(1, count + 1):
                raw = files[number].read_bytes()
                with Image.open(BytesIO(raw), formats=['JPEG']) as image:
                    if max(image.size) > PAGE_PIXELS + 1 or not raw.endswith(b'\xff\xd9'):
                        _unavailable(422, 'Não foi possível exibir uma página do documento.')
                images.append('data:image/jpeg;base64,' + b64encode(raw).decode('ascii'))
    except subprocess.TimeoutExpired:
        _unavailable(504, 'A geração da prévia demorou demais.')
    except (subprocess.CalledProcessError, OSError, ValueError, Image.DecompressionBombError):
        _unavailable(422, 'Não foi possível gerar a prévia na tela.')
    return {'pages': images, 'page_count': count, 'pdf_base64': b64encode(pdf).decode('ascii')}
