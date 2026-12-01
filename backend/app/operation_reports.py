"""As mesmas linhas alimentam consultas e exportações com escopo revalidado."""

import csv, io
from datetime import date, timedelta
from decimal import Decimal
from typing import Literal
from fastapi import APIRouter, Request
from fastapi.responses import Response
from sqlalchemy import select, func
from . import models as m
from .access_security import permissions_for
from .common import output, audit
from .family_portal import own_finance_student, own_student
from .material_catalog import BASE
from .portal_access import today
from .operations_common import docs
from .operations_models import Document, Title, Entry, Product, StockMove, Delivery, StatementLine
from .school_cash import allowed, account, balance
from .school_finance import totals, amounts, external_receipt_paid, policy
from .school_stock import place, position
from .security import DB, Scope, Actor, require, scoped, fail

router = APIRouter(prefix=BASE, tags=["Relatórios operacionais"])
family = APIRouter(prefix="/api/v1/family/students/{student_id}")


def title_rows(db, sid):
    from .crm_bridge_models import CRMBridgeExternalRequest

    booked = dict(
        db.execute(
            select(Entry.title_id, func.sum(Entry.amount))
            .where(Entry.school_id == sid, Entry.title_id.is_not(None))
            .group_by(Entry.title_id)
        ).all()
    )
    metadata = {t.id: t for t in db.scalars(select(Title).where(Title.school_id == sid))}
    result = []
    for c, student, receipt in db.execute(
        select(m.BankCharge, m.Enrollment.student_id, CRMBridgeExternalRequest.receipt)
        .outerjoin(m.Enrollment, m.Enrollment.id == m.BankCharge.enrollment_id)
        .outerjoin(CRMBridgeExternalRequest, CRMBridgeExternalRequest.charge_id == m.BankCharge.id)
        .where(m.BankCharge.school_id == sid)
    ):
        t = metadata.pop(c.id, None)
        if not t:
            t = Title(
                id=c.id,
                charge_id=c.id,
                school_id=sid,
                side="receber",
                amount=int(c.amount * 100),
                label=c.description,
                due=c.due_on,
                state="open",
                person_id=c.payer_snapshot.get("person_id"),
                student_id=student,
                data={"legacy": True, "competence": c.due_on.isoformat()},
            )
        confirmed = c.status in ("received", "received_external") or external_receipt_paid(receipt)
        result.append(dict(output(t), **amounts(t, c, int(booked.get(t.id, 0)), confirmed)))
    for t in metadata.values():
        result.append(dict(output(t), **amounts(t, None, -int(booked.get(t.id, 0)), False)))
    return sorted(result, key=lambda v: (v["due"], v["id"]))


@router.get("/finance")
def dashboard(db: DB, school: Scope, user: Actor):
    require(user, "finance.read")
    sid = school.id
    accounts = [a for a in docs(db, sid, "account") if allowed(a, user)]
    ids = [a.id for a in accounts]
    return dict(
        titles=title_rows(db, sid),
        invoices=[output(v) for k in ("invoice", "expense") for v in docs(db, sid, k)],
        recurrences=[output(r) for r in docs(db, sid, "recurrence")],
        accounts=[dict(output(a), balance=balance(db, a)) for a in accounts],
        entries=[
            output(e)
            for e in db.scalars(
                select(Entry)
                .where(Entry.account_id.in_(ids))
                .order_by(Entry.day.desc(), Entry.created_at.desc())
            )
        ],
        closings=[output(c) for c in docs(db, sid, "closing") if c.data["account_id"] in ids],
        imports=[
            dict(
                id=v.id,
                name=v.name,
                account_id=v.data["account_id"],
                sha256=v.data["sha256"],
                duplicates=sum(r["duplicate"] for r in v.data.get("rows", [])),
                lines=len(v.data.get("rows", [])),
            )
            for v in docs(db, sid, "statement")
            if v.data["account_id"] in ids
        ]
        if "finance.reconcile" in permissions_for(user)
        else [],
        policy=policy(db, sid),
    )


def pdf(title, head, rows):
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.platypus import SimpleDocTemplate, Paragraph, LongTable, TableStyle
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib import colors
    from xml.sax.saxutils import escape

    if len(rows) > 4000:
        fail(422, "Reduza o período para impressão em PDF.")
    buf = io.BytesIO()
    styles = getSampleStyleSheet()
    cells = [[Paragraph(escape(str(v)), styles["BodyText"]) for v in row] for row in [head, *rows]]
    table = LongTable(cells, repeatRows=1, colWidths=[750 / len(head)] * len(head))
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#dbeafe")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LINEBELOW", (0, 0), (-1, -1), 0.3, colors.lightgrey),
            ]
        )
    )
    SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=30, rightMargin=30).build(
        [Paragraph(escape(title), styles["Heading1"]), table]
    )
    return buf.getvalue()


def export(name, fmt, header, rows):
    if fmt == "pdf":
        body = pdf(name, header, rows)
        mime = "application/pdf"
    elif fmt == "xlsx":
        from openpyxl import Workbook

        book = Workbook(write_only=True)
        sheet = book.create_sheet("Relatório")
        from openpyxl.cell import WriteOnlyCell

        for row in [header, *rows]:
            cells = []
            for v in row:
                cell = WriteOnlyCell(sheet, value=v)
                if isinstance(v, str):
                    cell.data_type = "s"
                cells.append(cell)
            sheet.append(cells)
        buf = io.BytesIO()
        book.save(buf)
        body = buf.getvalue()
        mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        buf = io.StringIO()
        writer = csv.writer(buf, delimiter=";")
        writer.writerow(header)
        for row in rows:
            writer.writerow(
                [
                    "'" + v if isinstance(v, str) and v.lstrip().startswith(("=", "+", "-", "@")) else v
                    for v in row
                ]
            )
        body = buf.getvalue().encode("utf-8-sig")
        mime = "text/csv"
    return Response(
        body,
        media_type=mime,
        headers={
            "Content-Disposition": f'attachment; filename="relatorio.{fmt}"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/report/{kind}")
def report(
    kind: Literal[
        "faturamento", "receber", "pagar", "caixa", "competência", "previsto", "conciliação", "auditoria"
    ],
    db: DB,
    school: Scope,
    user: Actor,
    request: Request,
    fmt: Literal["json", "csv", "xlsx", "pdf"] = "json",
    start: date | None = None,
    end: date | None = None,
    account_id: str = "",
    person_id: str = "",
    student_id: str = "",
    class_id: str = "",
    unit_id: str = "",
    category: str = "",
    service: str = "",
    status: str = "",
):
    require(user, "finance.read")
    if fmt != "json":
        require(user, "finance.export")
    if start and end and start > end:
        fail(422, "Período invertido.")
    if account_id:
        account(db, school.id, user, account_id)

    def selected(cfg, day):
        return (
            (not start or day >= start.isoformat())
            and (not end or day <= end.isoformat())
            and all(
                not v or cfg.get(k) == v
                for k, v in dict(
                    person_id=person_id,
                    student_id=student_id,
                    class_id=class_id,
                    unit_id=unit_id,
                    category=category,
                    service=service,
                ).items()
            )
        )

    data = dashboard(db, school, user)
    rows = []
    if kind in ("faturamento", "competência"):
        header = [
            "Origem",
            "Descrição",
            "Competência",
            "Situação",
            "Bruto",
            "Descontos",
            "Juros",
            "Cancelado",
            "Líquido",
        ]
        for d in data["invoices"]:
            cfg = d["data"]
            day = cfg["competence"]
            if (
                not cfg.get("ever_posted")
                or not selected(cfg, day)
                or d["state"] not in ("posted", "cancelled")
                or kind == "faturamento"
                and d["kind"] != "invoice"
            ):
                continue
            sign = -1 if d["kind"] == "expense" else 1
            cancel = cfg["total"] if d["state"] == "cancelled" else 0
            rows.append(
                [
                    d["id"],
                    d["name"],
                    day,
                    d["state"],
                    *[
                        Decimal(v * sign) / 100
                        for v in (
                            cfg["gross"],
                            cfg["discount"],
                            cfg["interest"],
                            cancel,
                            cfg["total"] - cancel,
                        )
                    ],
                ]
            )
    elif kind in ("receber", "pagar", "previsto"):
        header = [
            "Título",
            "Descrição",
            "Vencimento",
            "Situação",
            "Dias em atraso",
            "Valor",
            "Liquidado",
            "Saldo",
        ]
        for t in data["titles"]:
            if (
                kind != "previsto"
                and t["side"] != kind
                or status
                and t["status"] != status
                or not selected(t["data"] | t, t["due"])
            ):
                continue
            sign = -1 if kind == "previsto" and t["side"] == "pagar" else 1
            rows.append(
                [
                    t["id"],
                    t["label"],
                    t["due"],
                    t["status"],
                    max(0, (today() - date.fromisoformat(t["due"])).days) if t["balance"] else 0,
                    *[Decimal(t[v] * sign) / 100 for v in ("amount", "paid", "balance")],
                ]
            )
    elif kind == "caixa":
        header = [
            "Lançamento",
            "Conta",
            "Data de caixa",
            "Classificação",
            "Referência",
            "Movimento",
            "Recebido",
            "Pago",
        ]
        ts = {t["id"]: t for t in data["titles"]}
        acs = {a["id"]: a["name"] for a in data["accounts"]}
        for e in data["entries"]:
            t = ts.get(e["title_id"]) or {}
            if account_id and account_id != e["account_id"] or not selected(t.get("data", {}) | t, e["day"]):
                continue
            value = Decimal(e["amount"]) / 100
            rows.append(
                [
                    e["id"],
                    acs[e["account_id"]],
                    e["day"],
                    e["kind"],
                    e["reference"],
                    value,
                    value if t.get("side") == "receber" else 0,
                    -value if t.get("side") == "pagar" else 0,
                ]
            )
    elif kind == "conciliação":
        header = [
            "Conta",
            "Data",
            "Descrição",
            "Situação",
            "Valor no extrato",
            "Abertura no caixa",
            "Fechamento no caixa",
            "Conciliado",
            "Pendente",
            "Divergente",
        ]
        for a in data["accounts"]:
            if account_id and a["id"] != account_id:
                continue
            ledger = db.get(Document, a["id"])
            opening = (
                balance(db, ledger, start - timedelta(days=1))
                if start and start > date.min
                else ledger.data["opening"]
            )
            rows.append(
                [
                    a["name"],
                    end.isoformat() if end else "",
                    "Saldos do período",
                    "",
                    0,
                    Decimal(opening) / 100,
                    Decimal(balance(db, ledger, end)) / 100,
                    0,
                    0,
                    0,
                ]
            )
            for line in db.scalars(
                select(StatementLine).where(StatementLine.account_id == a["id"]).order_by(StatementLine.day)
            ):
                if selected({}, line.day.isoformat()):
                    value = Decimal(line.amount) / 100
                    rows.append(
                        [
                            a["name"],
                            line.day.isoformat(),
                            line.memo,
                            line.state,
                            value,
                            0,
                            0,
                            *[
                                value if line.state == state else 0
                                for state in ("matched", "pending", "divergent")
                            ],
                        ]
                    )
    else:
        require(user, "audit.read")
        header = ["Registro", "Data", "Autor", "Operação", "Motivo"]
        for e in db.scalars(
            select(m.AuditEvent).where(
                m.AuditEvent.school_id == school.id, m.AuditEvent.action.startswith("operations.")
            )
        ):
            if selected({}, e.created_at.date().isoformat()):
                rows.append(
                    [
                        e.entity_id,
                        e.created_at.date().isoformat(),
                        e.actor_id,
                        e.action,
                        e.details.get("reason", ""),
                    ]
                )
    if kind != "auditoria" and rows:
        sums = [
            sum((r[i] for r in rows), Decimal(0)) if any(isinstance(r[i], Decimal) for r in rows) else ""
            for i in range(len(header))
        ]
        sums[0] = "TOTAL"
        rows.append(sums)
    if fmt == "json":
        return {"headers": header, "rows": rows}
    audit(db, request, user, "operations.report_export", school, school.id, {"report": kind, "format": fmt})
    return export(kind, fmt, header, rows)


@router.get("/stock-report")
def stock_report(
    db: DB,
    school: Scope,
    user: Actor,
    fmt: Literal["csv", "xlsx", "pdf"] = "csv",
    product_id: str = "",
    location_id: str = "",
    kind: str = "",
    lot: str = "",
    class_id: str = "",
    student_id: str = "",
    sector: str = "",
    view: Literal["kardex", "saldos"] = "kardex",
):
    require(user, "stock.export")
    result = position(db, school, user, product_id, location_id, kind, lot, class_id, student_id, sector)
    if view == "kardex":
        rows = [
            [
                r["id"],
                r["created_at"][:10],
                r["data"]["description"],
                r["kind"],
                r["lot"],
                r["data"].get("expires") or "",
                Decimal(r["delta"]) / 1000,
                Decimal(r["after"]) / 1000,
            ]
            for r in result["movements"]
        ]
        labels = ["Movimento", "Data", "Produto", "Origem", "Lote", "Validade", "Quantidade", "Saldo"]
        if result["valuation"] != "Sem valorização" and "stock.values" in permissions_for(user):
            labels += ["Custo unitário (R$)", "Valor do movimento (R$)"]
            for row, move in zip(rows, result["movements"]):
                row.extend(
                    [Decimal(move["unit_cost"]) / 100, Decimal(move["unit_cost"] * move["delta"]) / 100000]
                    if "unit_cost" in move
                    else ["", ""]
                )
        return export("Kardex", fmt, labels, rows)
    locs = {v["id"]: v for v in result["locations"]}
    rows = []
    for r in result["balances"]:
        loc = locs[r["location_id"]]
        p = db.get(Product, r["product_id"])
        minimum = Decimal(loc["data"]["minimum"].get(p.id, 0))
        rows.append(
            [
                p.description,
                loc["name"],
                r["lot"],
                Decimal(r["physical"]) / 1000,
                Decimal(r["reserved"]) / 1000,
                Decimal(r["available"]) / 1000,
                minimum,
                max(0, minimum - Decimal(r["available"]) / 1000),
            ]
        )
    return export(
        "Saldos",
        fmt,
        ["Produto", "Local", "Lote", "Físico", "Reservado", "Disponível", "Mínimo", "Reposição"],
        rows,
    )


def financial_statement(db, student, user):
    rows = []
    for t in db.scalars(
        select(Title).where(
            Title.school_id == student.school_id,
            Title.student_id == student.id,
            Title.person_id == user.person_id,
            Title.side == "receber",
        )
    ):
        d = db.get(Document, t.document_id) if t.document_id else None
        rows.append(
            dict(
                id=t.id,
                label=t.label,
                due=t.due,
                amount=t.amount,
                **totals(db, t),
                invoice=d.name if d else "",
                items=d.data["items"] if d else [],
                receipts=[
                    dict(id=e.id, day=e.day, amount=e.amount, kind=e.kind)
                    for e in db.scalars(select(Entry).where(Entry.title_id == t.id).order_by(Entry.day))
                ],
            )
        )
    return rows


@family.get("/school-finance")
def portal_finance(student_id: str, db: DB, user: Actor):
    return financial_statement(db, own_finance_student(db, user, student_id), user)


def receipt_table(db, r, kind):
    if kind == "cash":
        return ["Lançamento", "Data", "Valor (R$)", "Referência"], [
            [r.id, str(r.day), Decimal(r.amount) / 100, r.reference]
        ]
    if kind == "delivery":
        return ["Protocolo", "Data", "Material", "Operação", "Quantidade"], [
            [r.id, str(r.day), r.data["description"], r.data["kind"], r.data["quantity"]]
        ]
    return ["Movimento", "Material", "Origem", "Quantidade", "Saldo"], [
        [r.id, r.data["description"], r.kind, Decimal(r.delta) / 1000, Decimal(r.after) / 1000]
    ]


@router.get("/receipt/{kind}/{ident}.pdf")
def receipt(kind: Literal["cash", "delivery", "stock"], ident: str, db: DB, school: Scope, user: Actor):
    model, perm = {
        "cash": (Entry, "finance.read"),
        "delivery": (Delivery, "materials.receive"),
        "stock": (StockMove, "stock.read"),
    }[kind]
    require(user, perm)
    r = scoped(db, model, ident, school.id)
    if kind == "cash":
        account(db, school.id, user, r.account_id)
    if kind == "stock":
        place(db, school.id, user, r.location_id)
    return export(school.name + " · Comprovante", "pdf", *receipt_table(db, r, kind))


@family.get("/operation-receipts/{kind}/{ident}.pdf")
def family_receipt(student_id: str, kind: Literal["cash", "delivery"], ident: str, db: DB, user: Actor):
    st = own_finance_student(db, user, student_id) if kind == "cash" else own_student(db, user, student_id)
    if kind == "cash":
        r = scoped(db, Entry, ident, st.school_id)
        t = db.get(Title, r.title_id) if r.title_id else None
        if not t or t.student_id != st.id or t.person_id != user.person_id or t.side != "receber":
            fail(404, "Comprovante indisponível.")
    else:
        r = scoped(db, Delivery, ident, st.school_id)
        if r.student_id != st.id:
            fail(404, "Comprovante indisponível.")
    return export("Comprovante", "pdf", *receipt_table(db, r, kind))
