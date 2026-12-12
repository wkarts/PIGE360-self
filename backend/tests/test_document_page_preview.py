"""A prévia interna mostra o mesmo PDF do download, inclusive em telas sem leitor."""

from base64 import b64decode
from io import BytesIO
from pathlib import Path
import shutil
import subprocess

from fastapi import HTTPException
from PIL import Image
from pypdf import PdfWriter
import pytest
from reportlab.pdfgen.canvas import Canvas

from app import document_preview as preview


def document(count=1):
    output = BytesIO()
    pdf = Canvas(output)
    for index in range(count):
        width, height = (600, 400) if index % 2 else (400, 600)
        pdf.setPageSize((width, height))
        pdf.setFillColorRGB(index / 20, 0.2, 0.4)
        pdf.rect(0, height - 50, width, 50, fill=1, stroke=0)
        pdf.setFillColorRGB(0, 0.5, 0)
        pdf.rect(0, 0, width, 50, fill=1, stroke=0)
        pdf.drawString(100, 100, f'Página {index + 1}')
        pdf.showPage()
    pdf.save()
    return output.getvalue()


@pytest.mark.skipif(not shutil.which('pdftoppm'), reason='A prévia de páginas requer Poppler (pdftoppm).')
def test_pages_use_the_same_pdf_in_order_with_headers_footers_and_mixed_orientation():
    content = document(15)
    result = preview.page_preview(content)
    assert b64decode(result['pdf_base64'], validate=True) == content
    assert result['page_count'] == len(result['pages']) == 15
    for index, url in enumerate(result['pages']):
        label, data = url.split(',', 1)
        assert label == 'data:image/jpeg;base64'
        with Image.open(BytesIO(b64decode(data, validate=True))) as image:
            assert image.format == 'JPEG'
            assert max(image.size) == pytest.approx(preview.PAGE_PIXELS, abs=1)
            assert image.width / image.height == pytest.approx(1.5 if index % 2 else 2 / 3, abs=0.01)
            assert image.getpixel((100, 50)) == pytest.approx((index * 255 / 20, 51, 102), abs=4)
            assert image.getpixel((100, image.height - 50)) == pytest.approx((0, 128, 0), abs=4)


def rejected(content, status):
    with pytest.raises(HTTPException) as error:
        preview.page_preview(content)
    assert error.value.status_code == status
    assert 'Baixar PDF' in error.value.detail


def test_bad_empty_encrypted_or_excessive_documents_do_not_start_a_renderer(monkeypatch):
    monkeypatch.setattr(preview.shutil, 'which', lambda _: pytest.fail('A validação deve anteceder o Poppler'))
    rejected(b'arquivo incompleto', 422)
    out = BytesIO()
    empty = PdfWriter()
    empty.write(out)
    rejected(out.getvalue(), 422)
    out = BytesIO()
    protected = PdfWriter()
    protected.add_blank_page(width=600, height=800)
    protected.encrypt('apenas-teste')
    protected.write(out)
    rejected(out.getvalue(), 422)
    rejected(document(preview.MAX_PAGES + 1), 413)
    content = document()
    monkeypatch.setattr(preview, 'MAX_PDF_BYTES', len(content) - 1)
    rejected(content, 413)


def test_missing_renderer_offers_download(monkeypatch):
    monkeypatch.setattr(preview.shutil, 'which', lambda _: None)
    rejected(document(), 503)


@pytest.mark.parametrize('problem,status', [
    ('timeout', 504), ('failure', 422), ('missing_page', 422), ('corrupt', 422),
    ('dimensions', 422), ('size', 413),
])
def test_rendering_failures_discard_temporary_pages(monkeypatch, problem, status):
    content = document()
    temporary = []

    def renderer(command, **options):
        assert options['timeout'] == preview.TIMEOUT and options['input'] == content
        prefix = Path(command[-1])
        temporary.append(prefix.parent)
        if problem == 'timeout':
            raise subprocess.TimeoutExpired(command, preview.TIMEOUT)
        if problem == 'failure':
            raise subprocess.CalledProcessError(1, command)
        if problem == 'missing_page':
            return
        path = prefix.parent / 'page-1.jpg'
        if problem == 'corrupt':
            path.write_bytes(b'image')
        else:
            Image.new('RGB', (preview.PAGE_PIXELS + 10, 60)).save(path, 'JPEG')

    if problem == 'size':
        monkeypatch.setattr(preview, 'MAX_IMAGES_BYTES', 32)
    monkeypatch.setattr(preview.shutil, 'which', lambda _: 'pdftoppm')
    monkeypatch.setattr(preview.subprocess, 'run', renderer)
    rejected(content, status)
    assert len(temporary) == 1 and not temporary[0].exists()
