"""Prepara os campos do contrato antes da primeira assinatura."""
from io import BytesIO

from pypdf import PdfReader, PdfWriter
from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
from pyhanko.sign.fields import SigFieldSpec, append_signature_field
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas


SCHOOL_FIELD = 'Assinatura_da_escola'


def prepare_contract(pdf: bytes, number: str, revision: int, footer: bool, *, issue_revision: int = 1, financial_disclosure: bool = False, supplemental_values: dict[str, str] | None = None) -> bytes:
    writer = PdfWriter()
    writer.append(PdfReader(BytesIO(pdf)))
    sheet = BytesIO()
    canvas = Canvas(sheet, pagesize=A4)
    canvas.setFont('Helvetica-Bold', 14)
    canvas.drawString(48, 770, 'Assinaturas do contrato ' + number)
    canvas.setFont('Helvetica', 11)
    if issue_revision > 1:
        canvas.drawString(48, 745, f'Via corrigida {issue_revision} — revisão do modelo {revision}')
    if financial_disclosure:
        canvas.drawString(48, 725, 'Valores financeiros não informados nesta via. Isso não indica gratuidade.')
    canvas.drawString(48, 710, 'Responsável pela matrícula')
    canvas.drawString(48, 550, 'Escola / mantenedora')
    if supplemental_values:
        canvas.setFont('Helvetica-Bold', 11)
        canvas.drawString(48, 421, 'Condições financeiras complementares')
        canvas.setFont('Helvetica', 11)
        for y, (key, label) in zip((402, 384), (
                ('financeiro.valor_matricula', 'Valor da matrícula'),
                ('financeiro.valor_contraturno', 'Valor do contraturno'))):
            if value := supplemental_values.get(key):
                canvas.drawString(48, y, f'{label}: R$ {value.removeprefix("R$ ").strip()}')
    canvas.save()
    writer.add_page(PdfReader(sheet).pages[0])
    if footer:
        total = len(writer.pages)
        for index, page in enumerate(writer.pages, start=1):
            page.transfer_rotation_to_content()
            bounds = page.cropbox
            left, bottom = float(bounds.left), float(bounds.bottom)
            width = float(bounds.width)
            page.mediabox.bottom = min(float(page.mediabox.bottom), bottom - 22)
            page.cropbox.bottom = bottom - 22
            strip = BytesIO()
            canvas = Canvas(strip, pagesize=(width, 22))
            canvas.setFont('Helvetica', 8)
            issue_label = f' | Via {issue_revision}' if issue_revision > 1 else ''
            canvas.drawCentredString(width / 2, 7,
                f'Contrato {number} | Revisão {revision}{issue_label} | Página {index} de {total}')
            canvas.save()
            page.merge_translated_page(PdfReader(strip).pages[0], left, bottom - 22)
    unsigned = BytesIO()
    writer.write(unsigned)
    signer = IncrementalPdfFileWriter(unsigned)
    last = len(writer.pages) - 1
    for name, box in [('Responsavel', (48, 616, 540, 693)), (SCHOOL_FIELD, (48, 456, 540, 533))]:
        append_signature_field(signer, SigFieldSpec(name, on_page=last, box=box))
    ready = BytesIO()
    signer.write(ready)
    return ready.getvalue()
