"""Prepara os campos do contrato antes da primeira assinatura."""
from io import BytesIO

from pypdf import PdfReader, PdfWriter
from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
from pyhanko.sign.fields import SigFieldSpec, append_signature_field
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas

from .contract_marks import GUARDIAN_FIELD, SCHOOL_FIELD, SignatureLayout

_NO_VALUES = 'Valores financeiros não informados nesta via. Isso não indica gratuidade.'


def financial_notes(disclosure, values):
    lines = [_NO_VALUES] if disclosure else []
    if values:
        lines.append('Condições financeiras complementares')
        for key, label in [('financeiro.valor_matricula', 'Valor da matrícula'),
                           ('financeiro.valor_contraturno', 'Valor do contraturno')]:
            if value := values.get(key):
                lines.append(f'{label}: R$ {value.removeprefix("R$ ").strip()}')
    return lines


def prepare_contract(pdf: bytes, number: str, revision: int, footer: bool, *,
                     issue_revision: int = 1, financial_disclosure: bool = False,
                     supplemental_values: dict[str, str] | None = None,
                     layout: SignatureLayout | None = None, watermark: dict | None = None) -> bytes:
    writer = PdfWriter()
    writer.append(PdfReader(BytesIO(pdf)))
    fields = {}
    # Manter a folha tradicional quando faltar uma posição. Não repetir campos
    # já distribuídos pelo modelo nem criar página vazia para os avisos financeiros.
    if not layout or layout.needs_sheet:
        last = len(writer.pages)
        sheet = BytesIO()
        canvas = Canvas(sheet, pagesize=A4)
        if watermark:
            from .contract_media import ContractWatermark
            ContractWatermark(watermark).draw(canvas)
        canvas.setFont('Helvetica-Bold', 14)
        canvas.drawString(48, 770, 'Assinaturas do contrato ' + number)
        canvas.setFont('Helvetica', 11)
        if issue_revision > 1:
            canvas.drawString(48, 745, f'Via corrigida {issue_revision} — revisão do modelo {revision}')
        if financial_disclosure:
            canvas.drawString(48, 725, _NO_VALUES)
        if not layout or not layout.guardians:
            canvas.drawString(48, 710, 'Responsável pela matrícula')
            fields[GUARDIAN_FIELD] = (last, (48, 616, 540, 693))
        if not layout or not layout.school:
            canvas.drawString(48, 550, 'Escola / mantenedora')
            fields[SCHOOL_FIELD] = (last, (48, 456, 540, 533))
        for i, line in enumerate(financial_notes(False, supplemental_values)):
            canvas.drawString(48, 421 - 19 * i, line)
        canvas.save()
        writer.add_page(PdfReader(sheet).pages[0])
    if layout:
        fields.update(layout.decorate(writer, number, revision, issue_revision))
        if set(fields) != {SCHOOL_FIELD, GUARDIAN_FIELD}:
            from .security import fail
            fail(422, 'Não foi possível posicionar as assinaturas. Revise os carimbos do modelo.')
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
    for name, (index, box) in fields.items():
        append_signature_field(signer, SigFieldSpec(name, on_page=index, box=box))
    ready = BytesIO()
    signer.write(ready)
    return ready.getvalue()
