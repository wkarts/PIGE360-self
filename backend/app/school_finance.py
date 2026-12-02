"""Faturas, obrigações e competências. BankCharge permanece o título canônico a receber."""

import calendar
from datetime import date
from decimal import Decimal
from typing import Literal
from fastapi import APIRouter, Request
from pydantic import Field
from sqlalchemy import select, func
from . import models as m
from .common import output
from .db import uid
from .material_catalog import BASE, Text, Cost
from .portal_access import today
from .operations_common import attachment_scope, Action, Input, add_doc, document, docs, execute, refs
from .operations_models import Document, Title, Entry
from .security import DB, Actor, Scope, require, scoped, fail
from .crm_bridge_models import CRMBridgeExternalRequest
from .crm_bridge_charge_contract import SETTLED_PAYMENT_STATES

router = APIRouter(prefix=BASE, tags=["Financeiro escolar"])


def month(day, offset):
    y, mth = divmod(day.year * 12 + day.month - 1 + offset, 12)
    return date(y, mth + 1, min(day.day, calendar.monthrange(y, mth + 1)[1]))


class Item(Input):
    label: str = Field(min_length=1, max_length=200)
    quantity: int = Field(ge=1, le=100000)
    price: Cost


class Bill(Action):
    side: Literal["receber", "pagar"] = "receber"
    name: str = Field(min_length=1, max_length=180)
    person_id: str
    student_id: str | None = None
    unit_id: str | None = None
    class_id: str | None = None
    due: date
    competence: date
    installments: int = Field(default=1, ge=1, le=120)
    category: Text = ""
    center: Text = ""
    service: Text = ""
    items: list[Item] = Field(min_length=1, max_length=500)
    discount: Cost = 0
    interest: Cost = 0
    allocations: dict[str, Cost] = Field(default_factory=dict)
    file_id: str | None = None
    reference: Text = ""
    title_ids: list[str] = Field(default_factory=list, max_length=120)


class Decision(Action):
    id: str
    reason: str = Field(default="Operação autorizada", min_length=1, max_length=500)


def policy(db, sid):
    rows = docs(db, sid, "policy")
    return (
        rows[0].data if rows else {"approval": False, "auto_match": False, "window": 5, "native_issue": False}
    )


class Policy(Action):
    native_issue: bool = False
    approval: bool = False
    auto_match: bool = False
    window: int = Field(default=5, ge=0, le=90)


@router.post("/finance-policy")
def set_policy(data: Policy, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "finance.configure")

    def save():
        cfg = data.model_dump(exclude={"key"})
        rows = docs(db, school.id, "policy")
        if not rows:
            return output(add_doc(db, school.id, "policy", "Financeiro", cfg, origin="policy"))
        row = rows[0]
        row.data = cfg
        row.version += 1
        return output(row)

    return execute(db, school, user, request, "finance-policy", data, save)


def validate_bill(db, sid, user, data):
    attachment_scope(db, sid, data.file_id, "finance", user)
    refs(
        db,
        sid,
        person_id=data.person_id,
        student_id=data.student_id,
        unit_id=data.unit_id,
        class_id=data.class_id,
        file_id=data.file_id,
    )
    if data.discount:
        require(user, "finance.approve")
    gross = sum(i.quantity * i.price for i in data.items)
    total = gross - data.discount + data.interest
    if (
        not data.installments <= total <= 999999999999
        or data.allocations
        and sum(data.allocations.values()) != total
    ):
        fail(422, "Total incompatível com parcelas ou rateio.")
    if len(set(data.title_ids)) != len(data.title_ids):
        fail(422, "Título repetido.")
    return dict(data.model_dump(mode="json", exclude={"key"}), gross=gross, total=total)


def create_doc(db, sid, user, data, origin=None):
    cfg = validate_bill(db, sid, user, data)
    kind = "invoice" if data.side == "receber" else "expense"
    if not origin and data.reference:
        origin = data.person_id + ":" + data.reference
    return add_doc(db, sid, kind, data.name, cfg, state="draft", origin=origin)


@router.post("/invoices", status_code=201)
def draft(data: Bill, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "finance.write")
    return execute(
        db,
        school,
        user,
        request,
        "finance-draft",
        data,
        lambda: output(create_doc(db, school.id, user, data)),
    )


def split_amount(total, count):
    part, remainder = divmod(total, count)
    return [part + (i < remainder) for i in range(count)]


def make_titles(db, sid, user, cfg, doc_id=None):
    result = []
    side = cfg["side"]
    person = scoped(db, m.Person, cfg["person_id"], sid)
    for index, value in enumerate(split_amount(cfg["total"], cfg["installments"])):
        ident = uid()
        due = month(date.fromisoformat(cfg["due"]), index)
        if side == "receber":
            c = m.BankCharge(
                id=ident,
                school_id=sid,
                collection_mode="manual",
                billing_type="MANUAL",
                status="pending",
                payer_snapshot={"name": person.name, "person_id": person.id, "private_payer": True},
                description=cfg["name"],
                amount=Decimal(value) / 100,
                due_on=due,
                required_for_enrollment=False,
                external_reference="pige360:" + sid + ":" + ident,
                client_key="fin:" + ident,
                created_by=user.id,
            )
            db.add(c)
            db.flush()
        title = Title(
            id=ident,
            school_id=sid,
            charge_id=ident if side == "receber" else None,
            person_id=person.id,
            student_id=cfg["student_id"],
            document_id=doc_id,
            amount=value,
            due=due,
            label=cfg["name"],
            state="open",
            side=side,
            data={
                k: cfg[k]
                for k in (
                    "category",
                    "center",
                    "unit_id",
                    "class_id",
                    "service",
                    "allocations",
                    "competence",
                    "reference",
                    "file_id",
                )
            }
            | {"installment": index + 1},
        )
        db.add(title)
        db.flush()
        result.append(title)
    return result


def legacy_values(db, charge):
    payer = (charge.payer_snapshot or {}).get("person_id")
    enrollment = db.get(m.Enrollment, charge.enrollment_id) if charge.enrollment_id else None
    return dict(
        id=charge.id,
        charge_id=charge.id,
        school_id=charge.school_id,
        amount=int(charge.amount * 100),
        label=charge.description[:240],
        side="receber",
        due=charge.due_on,
        state="cancelled" if charge.status == "cancelled" else "open",
        person_id=payer
        if payer
        and db.scalar(select(m.Person.id).where(m.Person.id == payer, m.Person.school_id == charge.school_id))
        else None,
        student_id=enrollment.student_id if enrollment else None,
        data={"legacy": True, "competence": charge.due_on.isoformat()},
    )


def find_title(db, sid, ident):
    row = db.scalar(select(Title).where(Title.school_id == sid, Title.id == ident))
    if not row:
        charge = scoped(db, m.BankCharge, ident, sid)
        row = Title(**legacy_values(db, charge))
        db.add(row)
        db.flush()
    return row


def external_paid(db, charge):
    if not charge:
        return False
    if charge.status in ("received", "received_external"):
        return True
    external = db.scalar(
        select(CRMBridgeExternalRequest).where(
            CRMBridgeExternalRequest.charge_id == charge.id,
            CRMBridgeExternalRequest.school_id == charge.school_id,
        )
    )
    receipt = external.receipt if external else {}
    return external_receipt_paid(receipt)


def external_receipt_paid(receipt):
    return bool(
        receipt
        and (
            receipt.get("status") in SETTLED_PAYMENT_STATES
            or receipt.get("reconciliation_status") == "reconciled"
        )
    )


def settled(db, t):
    amount = int(
        db.scalar(select(func.coalesce(func.sum(Entry.amount), 0)).where(Entry.title_id == t.id)) or 0
    )
    return amount if t.side == "receber" else -amount


def totals(db, t):
    charge = db.get(m.BankCharge, t.charge_id) if t.charge_id else None
    return amounts(t, charge, settled(db, t), external_paid(db, charge))


def amounts(t, charge, posted, confirmed):
    native_partial = int((charge.manual_paid_amount or Decimal(0)) * 100) if charge else 0
    paid = t.amount if confirmed else max(posted, native_partial)
    if charge and charge.status in ("refunded", "refund_requested", "disputed"):
        return dict(paid=posted, balance=0, booked=posted, status=charge.status)
    inactive = t.state == "cancelled" or charge and charge.status == "cancelled"
    return dict(
        paid=paid,
        balance=0 if inactive else t.amount - paid,
        booked=posted,
        status="cancelled"
        if inactive
        else "paid"
        if paid == t.amount
        else "partial"
        if paid
        else "overdue"
        if t.due < today()
        else "open",
    )


def finalize(db, sid, user, row):
    if row.kind not in ("invoice", "expense"):
        fail(422, "Documento financeiro incompatível.")
    if row.state == "posted":
        return [v for v in db.scalars(select(Title).where(Title.document_id == row.id).order_by(Title.due))]
    if row.state == "cancelled":
        fail(409, "Documento cancelado.")
    if row.kind == "expense" and policy(db, sid)["approval"] and row.state != "approved":
        fail(409, "Aprovação de despesa pendente.")
    cfg = row.data
    if cfg["title_ids"]:
        titles = [find_title(db, sid, ident) for ident in cfg["title_ids"]]
        if (
            any(
                t.document_id
                or t.person_id != cfg["person_id"]
                or t.student_id != cfg["student_id"]
                or t.side != cfg["side"]
                or totals(db, t)["status"] == "cancelled"
                for t in titles
            )
            or sum(t.amount for t in titles) != cfg["total"]
        ):
            fail(409, "Títulos já vinculados ou incompatíveis com o documento.")
        for t in titles:
            t.document_id = row.id
    else:
        titles = make_titles(db, sid, user, cfg, row.id)
    row.state = "posted"
    row.data = dict(cfg, ever_posted=True)
    row.version += 1
    db.flush()
    return titles


@router.post("/invoice-actions/{action}")
def bill_action(
    action: Literal["efetivar", "aprovar", "cancelar"],
    data: Decision,
    db: DB,
    school: Scope,
    user: Actor,
    request: Request,
):
    require(
        user,
        "finance.approve"
        if action == "aprovar"
        else "finance.reverse"
        if action == "cancelar"
        else "finance.write",
    )

    def apply():
        row = scoped(db, Document, data.id, school.id)
        if row.kind not in ("invoice", "expense"):
            fail(422, "Documento incompatível.")
        if action == "efetivar":
            return dict(id=row.id, titles=[output(t) for t in finalize(db, school.id, user, row)])
        if action == "aprovar":
            if row.kind != "expense" or row.state != "draft":
                fail(409, "Despesa fora da etapa de aprovação.")
            row.state = "approved"
        else:
            from .crm_bridge_models import CRMBridgeRequest

            for t in db.scalars(select(Title).where(Title.document_id == row.id)):
                c = db.get(m.BankCharge, t.charge_id) if t.charge_id else None
                if (
                    totals(db, t)["paid"]
                    or c
                    and (
                        c.collection_mode != "manual"
                        or db.scalar(select(CRMBridgeRequest.id).where(CRMBridgeRequest.charge_id == c.id))
                    )
                ):
                    fail(409, "Revise recebimentos e instrumentos antes de cancelar.")
                if c:
                    c.status = "cancelled"
                    c.version += 1
                t.state = "cancelled"
            row.state = "cancelled"
        row.version += 1
        return output(row)

    return execute(db, school, user, request, "bill-" + action, data, apply)


@router.post("/titles", status_code=201)
def manual_title(data: Bill, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "finance.write")

    def make():
        if data.title_ids:
            fail(422, "Para vincular títulos existentes, crie uma fatura.")
        if data.side == "pagar":
            doc = create_doc(db, school.id, user, data)
            titles = [] if policy(db, school.id)["approval"] else finalize(db, school.id, user, doc)
            return dict(id=doc.id, titles=[output(t) for t in titles])
        cfg = validate_bill(db, school.id, user, data)
        if data.reference and db.scalar(
            select(Title.id).where(
                Title.school_id == school.id,
                Title.person_id == data.person_id,
                Title.data["reference"].as_string() == data.reference,
            )
        ):
            fail(409, "Documento já lançado para este pagador.")
        titles = make_titles(db, school.id, user, cfg)
        return dict(id=titles[0].id, titles=[output(t) for t in titles])

    return execute(db, school, user, request, "manual-title", data, make)


class Rule(Bill):
    automatic: bool = False
    instrument: Literal["PIX", "BOLETO"] | None = None
    channel: Literal["asaas-existente", "crm-finance"] | None = None
    interval: int = Field(default=1, ge=1, le=36)
    end: date | None = None


@router.post("/recurrences", status_code=201)
def recurrence(data: Rule, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "finance.write")

    def make():
        validate_bill(db, school.id, user, data)
        if data.end and data.end < data.due or data.title_ids:
            fail(422, "Vigência ou títulos incompatíveis.")
        if data.instrument:
            require(user, "banking.write")
            if (
                data.side != "receber"
                or data.channel != "asaas-existente"
                or not policy(db, school.id).get("native_issue")
            ):
                fail(409, "A emissão por ciclo exige um canal habilitado com suporte à modalidade.")
        cfg = data.model_dump(mode="json")
        cfg.update(next=cfg["due"], author_id=user.id)
        return output(add_doc(db, school.id, "recurrence", data.name, cfg))

    return execute(db, school, user, request, "recurrence-create", data, make)


class Cycle(Decision):
    due: date
    new_price: Cost | None = None


@router.post("/recurrence-actions/{action}")
def cycle(
    action: Literal["gerar", "pausar", "retomar", "encerrar", "reajustar"],
    data: Cycle,
    db: DB,
    school: Scope,
    user: Actor,
    request: Request,
):
    require(user, "finance.approve" if action == "reajustar" else "finance.write")

    def run():
        rule = document(db, school.id, "recurrence", data.id)
        cfg = rule.data.copy()
        if action != "gerar":
            if rule.state == "closed":
                fail(409, "Regra encerrada.")
            if action == "reajustar":
                if data.new_price is None or len(cfg["items"]) != 1:
                    fail(422, "Informe valor e uma regra de item único.")
                cfg["items"] = [dict(cfg["items"][0], price=data.new_price)]
                rule.data = cfg
            else:
                rule.state = {"pausar": "paused", "retomar": "active", "encerrar": "closed"}[action]
            rule.version += 1
            return output(rule)
        key = rule.id + ":" + data.due.strftime("%Y-%m")
        existing = db.scalar(
            select(Document).where(
                Document.school_id == school.id,
                Document.origin == key,
                Document.kind.in_(["invoice", "expense"]),
            )
        )
        if existing:
            return output(existing)
        if (
            rule.state != "active"
            or data.due.isoformat() != cfg["next"]
            or cfg["end"]
            and cfg["end"] < cfg["next"]
        ):
            fail(409, "Competência fora do próximo ciclo ativo.")
        bill = Bill(
            **(
                {k: v for k, v in cfg.items() if k in Bill.model_fields}
                | {"due": data.due, "competence": data.due}
            )
        )
        doc = create_doc(db, school.id, user, bill, key)
        if doc.kind != "expense" or not policy(db, school.id)["approval"]:
            finalize(db, school.id, user, doc)
        if cfg.get("instrument"):
            for t in db.scalars(select(Title).where(Title.document_id == doc.id)):
                add_doc(
                    db,
                    school.id,
                    "cycle_instrument",
                    t.label,
                    dict(
                        rule_id=rule.id,
                        author_id=user.id,
                        title_id=t.id,
                        channel=cfg["channel"],
                        billing_type=cfg["instrument"],
                    ),
                    state="pending",
                    origin=t.id,
                )
        start = date.fromisoformat(cfg["due"])
        months = (data.due.year - start.year) * 12 + data.due.month - start.month
        rule.data = dict(cfg, next=month(start, months + cfg["interval"]).isoformat())
        rule.version += 1
        return output(doc)

    return execute(db, school, user, request, "recurrence-" + action, data, run)


class Batch(Action):
    bills: list[Bill] = Field(min_length=1, max_length=300)


@router.post("/billing-batches/{stage}")
def batch(
    stage: Literal["preview", "confirm"], data: Batch, db: DB, school: Scope, user: Actor, request: Request
):
    require(user, "finance.write")

    def make():
        rows = []
        for bill in data.bills:
            if not bill.reference:
                fail(422, "Informe a referência estável de cada origem no lote.")
            cfg = validate_bill(db, school.id, user, bill)
            if stage == "preview":
                rows.append(dict(name=bill.name, total=cfg["total"], installments=bill.installments))
            else:
                doc = create_doc(db, school.id, user, bill)
                if doc.kind != "expense" or not policy(db, school.id)["approval"]:
                    finalize(db, school.id, user, doc)
                rows.append(output(doc))
        return {"items": rows}

    return make() if stage == "preview" else execute(db, school, user, request, "billing-batch", data, make)


class Drafts(Action):
    ids: list[str] = Field(min_length=1, max_length=300)


@router.post("/draft-batches/{stage}")
def finalize_batch(
    stage: Literal["preview", "confirm"], data: Drafts, db: DB, school: Scope, user: Actor, request: Request
):
    require(user, "finance.write")
    if len(set(data.ids)) != len(data.ids):
        fail(422, "Documento repetido no lote.")

    def run():
        result = []
        for ident in data.ids:
            row = document(db, school.id, "invoice", ident)
            if stage == "confirm":
                finalize(db, school.id, user, row)
            elif row.state != "draft":
                fail(409, "Selecione apenas rascunhos na prévia.")
            result.append(
                dict(id=row.id, name=row.name, total=row.data["total"], installments=row.data["installments"])
            )
        return {"items": result}

    return run() if stage == "preview" else execute(db, school, user, request, "draft-batch", data, run)
