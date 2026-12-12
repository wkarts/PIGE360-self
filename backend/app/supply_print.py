"""Vias individuais de materiais, com o mesmo identificador opaco nos dois leitores."""
from html import escape
from io import BytesIO
from zoneinfo import ZoneInfo

import qrcode
from reportlab.graphics.barcode.code128 import Code128
from reportlab.graphics.shapes import Drawing, Rect
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.platypus import CondPageBreak, KeepInFrame, LongTable, Paragraph, SimpleDocTemplate, Spacer, Table

from .db import now
from .institution import InstitutionAsset, foreground, identity_data
from .models import School
from .school_reports import _LOCK, _font, format_value


def _quantity(value):
    """Os movimentos e saldos são inteiros em milésimos."""
    whole, fraction = divmod(value, 1000)
    return f"{whole},{fraction:03d}".rstrip("0").rstrip(",")


def supply_pdf(db, school_id: str, checklist: dict, *, student_name: str, student_number: str,
               class_name: str, guardian_name: str, code: str, pending_only: bool = False) -> bytes:
    school = db.get(School, school_id)
    identity = identity_data(db)
    prefs = school.report_preferences or {}
    if prefs.get("font_family", "inherit") != "inherit":
        identity["font_family"] = prefs["font_family"]
    logo = school.report_logo
    if not logo and identity["logo_asset_id"]:
        asset = db.get(InstitutionAsset, identity["logo_asset_id"])
        logo = asset.content if asset else None
    mark = ImageReader(BytesIO(logo)) if logo else None
    color = prefs.get("color") or identity["primary_color"]
    ink, muted, pale, line = map(colors.HexColor, ("#15273A", "#475569", "#F1F5F9", "#CBD5E1"))
    accent = colors.HexColor(color) if foreground(color) == "#FFFFFF" else ink

    required = [item for item in checklist["items"] if not item["optional"]]
    optional = [item for item in checklist["items"] if item["optional"]]
    outstanding = [item for item in required if item["pending"] > 0]
    delivery = checklist.get("last_delivery", []) if pending_only else []
    title = "Lista de materiais"
    if pending_only:
        if outstanding:
            title = "Comprovante de entrega" if delivery else "Materiais a entregar"
            required, optional = outstanding, []
        else:
            title = ("Comprovante de entrega" if any(item["received"] for item in checklist["items"])
                     else "Comprovante de regularidade")
            optional = [item for item in optional if item["received"] or item["waived"]]

    # O QR e o Code 128 contêm apenas o código da via, sem URL nem dados pessoais.
    png = BytesIO()
    qrcode.make(code, box_size=8, border=4).save(png, format="PNG")
    qr = ImageReader(png)
    bars = Code128(code, barWidth=0.9, barHeight=36, quiet=True)
    stamp = now().astimezone(ZoneInfo("America/Bahia")).strftime("%d/%m/%Y às %H:%M")
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, title=title, author=school.name,
                            leftMargin=30, rightMargin=30, topMargin=86, bottomMargin=124)
    # SimpleDocTemplate recua o conteúdo em mais 6 pontos de cada lado.
    width, left, top = doc.width - 12, doc.leftMargin + 6, A4[1] - 30

    with _LOCK:
        regular, bold = _font(identity, db)

        def text(value, size=9, *, strong=False, color=ink, centered=False):
            style = ParagraphStyle("Supply", fontName=bold if strong else regular, fontSize=size,
                                   leading=size * 1.3, textColor=color, alignment=TA_CENTER if centered else 0)
            return Paragraph(escape(str(value or "–")), style)

        def frame(canvas, document):
            canvas.saveState()
            offset = 50 if mark else 0
            if mark:
                canvas.drawImage(mark, left, top - 42, 42, 42, preserveAspectRatio=True, mask="auto")
            label = KeepInFrame(width - offset - 146, 45, [
                text(school.name, 13, strong=True, color=accent),
                text(f"Secretaria escolar   /   {student_number}", 8.5, color=muted),
            ])
            _, height = label.wrapOn(canvas, width - offset - 146, 45)
            label.drawOn(canvas, left + offset, top - 21 - height / 2)
            canvas.setFillColor(ink)
            canvas.setFont(bold, 9)
            canvas.drawRightString(left + width, top - 18, f"Página {document.page}")
            canvas.setFillColor(muted)
            canvas.setFont(regular, 8)
            canvas.drawRightString(left + width, top - 32, f"Emissão em {stamp}")
            canvas.setStrokeColor(colors.HexColor(color))
            canvas.setLineWidth(1.5)
            canvas.line(left, top - 50, left + width, top - 50)
            canvas.setStrokeColor(line)
            canvas.setLineWidth(0.6)
            canvas.line(left, 116, left + width, 116)
            canvas.drawImage(qr, left, 25, 86, 86)
            center = left + (width + 86) / 2
            canvas.setFillColor(ink)
            canvas.setFont(regular, 8.5)
            canvas.drawCentredString(center, 96, "Apresente este código na secretaria a cada entrega.")
            canvas.setFillColor(colors.black)
            bars.drawOn(canvas, center - bars.width / 2, 49)
            canvas.setFont("Courier-Bold", 11)
            canvas.drawCentredString(center, 32, code)
            canvas.restoreState()

        def field(label, value):
            return [text(label, 8, color=muted), text(value, 10, strong=True)]

        def amount(item, key):
            value = _quantity(item[key])
            pending = key == "pending"
            # Não quebrar a parte decimal em outra linha, mesmo com o limite de 12 dígitos.
            size = min(9, 57 / stringWidth(value, bold if pending else regular, 1))
            return text(value, size, centered=True, strong=pending, color=accent if pending else ink)

        fields = [
            [field("Aluno", student_name), field("Turma", class_name)],
            [field("Responsável", guardian_name or "_______________________________"),
             field("Ano letivo", checklist["audience"]["year"])],
        ]
        info_style = [
            ("BACKGROUND", (0, 0), (-1, -1), pale), ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 10), ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ]
        subtitle = "   ·   ".join(filter(None, (checklist["name"], checklist["period"])))
        story = [text(title, 21, strong=True), Spacer(1, 3), text(subtitle, 10, color=muted),
                 Spacer(1, 12), Table(fields, colWidths=[width * .62, width * .38], style=info_style)]
        if checklist.get("delivered_on"):
            details = [field("Última entrega", format_value(checklist["delivered_on"], "date"))]
            if checklist.get("delivered_by"):
                details.append(field("Entregue por", checklist["delivered_by"]))
            if delivery and checklist.get("received_by"):
                details.append(field("Conferido por", checklist["received_by"]))
            widths = [width] if len(details) == 1 else [width * .25] + ["*"] * (len(details) - 1)
            story.append(Table([details], colWidths=widths, style=info_style))

        table_style = [
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LINEBELOW", (0, 0), (-1, -1), .45, line),
            ("BACKGROUND", (-1, 0), (-1, -1), pale),
            ("LINEBELOW", (0, 0), (-1, 0), 1, accent),
        ]
        if delivery:
            # O recibo descreve só o último lote. A segunda seção usa os saldos acumulados.
            rows = [[text("Recebido nesta entrega", 10, strong=True, color=accent),
                     text("Unidade", 8, strong=True), text("Quantidade", 8, strong=True, centered=True)]]
            rows.extend([text(item["description"]), text(item["unit"], 8, color=muted), amount(item, "quantity")]
                        for item in delivery)
            story.append(LongTable(rows, colWidths=[width - 204, 134, 70], repeatRows=1,
                                   spaceBefore=10, style=table_style))

        if outstanding:
            message = "Confira a coluna “Falta” para separar o que ainda precisa entregar."
        else:
            message = "Sem pendências obrigatórias. As dispensas não contam como materiais recebidos."
        if delivery:
            heading = "Materiais a entregar" if outstanding else "Totais da lista"
            story.extend([CondPageBreak(120), Spacer(1, 12), text(heading, 13, strong=True)])
        story.extend([Spacer(1, 3 if delivery else 13), text(message, 9, color=accent)])
        box = Drawing(10, 10)
        box.add(Rect(0, 0, 10, 10, fillColor=None, strokeColor=muted, strokeWidth=.7))
        for items, heading, balance in ((required, "Materiais obrigatórios", "Falta"),
                                        (optional, "Opcionais · entrega livre", "Saldo")):
            if not items:
                continue
            rows = [[text(heading, 9, strong=True, color=accent), ""] + [
                text(label, 8, strong=True, centered=True)
                for label in ("Solicitado", "Total recebido" if delivery else "Recebido", "Dispensa", balance)
            ]]
            for item in items:
                unit = item["unit"]
                if item.get("due"):
                    unit += "   ·   Até " + format_value(item["due"], "date")
                rows.append([box if item["pending"] else "", [text(item["description"]), text(unit, 8, color=muted)]] + [
                    amount(item, key) for key in ("expected", "received", "waived", "pending")
                ])
            pad = 4 if delivery else 6
            story.append(LongTable(rows, colWidths=[22, width - 22 - 4 * 70, 70, 70, 70, 70], repeatRows=1,
                                   spaceBefore=8 if delivery else 12, style=table_style + [
                ("SPAN", (0, 0), (1, 0)),
                ("TOPPADDING", (0, 0), (-1, -1), pad), ("BOTTOMPADDING", (0, 0), (-1, -1), pad),
            ]))
        doc.build(story, onFirstPage=frame, onLaterPages=frame)
    return buffer.getvalue()
