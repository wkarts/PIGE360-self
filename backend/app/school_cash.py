"""Caixa por conta, liquidação parcial, compensações e fechamento."""

from datetime import date
from typing import Literal
from fastapi import APIRouter, Request
from pydantic import Field
from sqlalchemy import select, func
from . import models as m
from .common import output
from .material_catalog import BASE, Text
from .portal_access import today
from .operations_common import attachment_scope, Action, add_doc, docs, document, execute, refs
from .operations_models import Entry, StatementLine, Title
from .school_finance import Bill, Decision, find_title, totals, external_paid
from .security import DB, Scope, Actor, require, fail, scoped

router = APIRouter(prefix=BASE, tags=["Caixa e contas bancárias"])


class Account(Action):
    name: str = Field(min_length=1, max_length=180)
    kind: Literal["caixa", "banco"]
    currency: Literal["BRL"] = "BRL"
    opening: int = Field(default=0, ge=-999999999999, le=999999999999)
    cutoff: date
    unit_id: str | None = None
    users: list[str] = Field(default_factory=list, max_length=100)


def allowed(row, user):
    return user.role == "admin" or not row.data["users"] or user.id in row.data["users"]


def account(db, sid, user, ident, day=None):
    row = document(db, sid, "account", ident)
    if not allowed(row, user):
        fail(403, "Conta restrita.")
    if day and (
        day.isoformat() < row.data["cutoff"]
        or any(
            c.data["account_id"] == ident and c.state == "closed" and day.isoformat() <= c.data["end"]
            for c in docs(db, sid, "closing")
        )
    ):
        fail(409, "Data anterior ao início da conta ou período fechado.")
    return row


@router.post("/accounts", status_code=201)
def create(data: Account, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "finance.configure")

    def make():
        refs(db, school.id, unit_id=data.unit_id)
        for ident in data.users:
            if not db.scalar(
                select(m.SchoolAccess.user_id).where(
                    m.SchoolAccess.school_id == school.id,
                    m.SchoolAccess.user_id == ident,
                    m.SchoolAccess.active.is_(True),
                )
            ):
                fail(422, "Usuário não vinculado à escola.")
        return output(
            add_doc(
                db, school.id, "account", data.name, data.model_dump(mode="json"), origin=data.name.casefold()
            )
        )

    return execute(db, school, user, request, "account-create", data, make)


def entry(db, sid, user, account_id, day, amount, kind, ref, data, title=None, reversal=None):
    account(db, sid, user, account_id, day)
    row = Entry(
        school_id=sid,
        author_id=user.id,
        account_id=account_id,
        title_id=title.id if title else None,
        day=day,
        amount=amount,
        kind=kind,
        reference=ref,
        data=data,
        reversal_id=reversal,
    )
    db.add(row)
    db.flush()
    return row


class Cash(Action):
    person_id: str | None = None
    account_id: str
    day: date
    amount: int = Field(gt=0, le=999999999999)
    title_id: str | None = None
    target_id: str | None = None
    kind: Literal["baixa", "tarifa", "crédito", "adiantamento", "devolução", "transferência", "saída"] = (
        "baixa"
    )
    method: Text = ""
    reference: str = Field(default="", max_length=180)
    reason: str = Field(min_length=1, max_length=500)
    file_id: str | None = None


def apply_cash(db, sid, user, data):
    attachment_scope(db, sid, data.file_id, "finance", user)
    refs(db, sid, file_id=data.file_id, person_id=data.person_id)
    info = data.model_dump(mode="json")
    if data.kind == "transferência":
        if not data.target_id or data.account_id == data.target_id:
            fail(422, "Selecione contas distintas.")
        out = entry(db, sid, user, data.account_id, data.day, -data.amount, data.kind, data.reference, info)
        dest = entry(
            db,
            sid,
            user,
            data.target_id,
            data.day,
            data.amount,
            data.kind,
            data.reference,
            dict(info, paired=out.id),
        )
        out.data = dict(info, paired=dest.id)
        return out
    if data.kind != "baixa":
        if data.title_id:
            fail(422, "Selecione baixa para liquidar um título.")
        return entry(
            db,
            sid,
            user,
            data.account_id,
            data.day,
            data.amount * (1 if data.kind in ("crédito", "adiantamento") else -1),
            data.kind,
            data.reference,
            info,
        )
    t = find_title(db, sid, data.title_id)
    summary = totals(db, t)
    if data.reference and data.method != "crédito":
        previous = db.scalar(
            select(Entry).where(
                Entry.title_id == t.id, Entry.kind == "baixa", Entry.reference == data.reference
            )
        )
        if previous:
            fail(409, "Esta referência já possui baixa. Concilie o lançamento existente.")
    account(db, sid, user, data.account_id, data.day)
    if summary["status"] == "cancelled" or data.amount > t.amount - summary["booked"]:
        fail(409, "Valor excede o saldo a registrar.")
    c = db.get(m.BankCharge, t.charge_id) if t.charge_id else None
    if c and c.status in ("refunded", "refund_requested", "disputed"):
        fail(409, "Cobrança em revisão.")
    # Um crédito confirmado externamente ainda pode precisar de sua conta de caixa.
    if c and c.collection_mode != "manual" and not external_paid(db, c):
        proven = int((c.manual_paid_amount or 0) * 100)
        if summary["booked"] + data.amount > proven:
            fail(409, "Aguarde confirmação do instrumento bancário.")
    if c:
        from .crm_bridge_models import CRMBridgeExternalRequest

        if not external_paid(db, c) and db.scalar(
            select(CRMBridgeExternalRequest.id).where(CRMBridgeExternalRequest.charge_id == c.id)
        ):
            fail(409, "Confira o instrumento em aberto antes de lançar baixa manual.")
    e = entry(
        db,
        sid,
        user,
        data.account_id,
        data.day,
        data.amount if t.side == "receber" else -data.amount,
        "baixa",
        data.reference,
        info,
        t,
    )
    if c and not external_paid(db, c) and summary["booked"] + data.amount == t.amount:
        c.status = "received_external"
        c.version += 1
        t.data = dict(t.data, ledger_settled=True)
        from .banking import payment_changed

        payment_changed(db, c)
    return e


@router.post("/cash", status_code=201)
def cash(data: Cash, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "finance.settle")
    return execute(
        db, school, user, request, "cash-post", data, lambda: output(apply_cash(db, school.id, user, data))
    )


class Reversal(Decision):
    day: date


def reverse_entry(db, sid, user, data):
    old = scoped(db, Entry, data.id, sid)
    items = [old]
    if old.kind in ("crédito", "adiantamento") and db.scalar(
        select(func.sum(Entry.amount)).where(Entry.data["credit_id"].as_string() == old.id)
    ):
        fail(409, "Revise a aplicação do crédito antes do estorno.")
    if old.data.get("paired"):
        items.append(scoped(db, Entry, old.data["paired"], sid))
    result = []
    for v in items:
        account(db, sid, user, v.account_id)
        if v.reversal_id or db.scalar(select(Entry.id).where(Entry.reversal_id == v.id)):
            fail(409, "Registro já compensado.")
        if data.day < v.day:
            fail(422, "A data de estorno antecede o lançamento.")
        t = db.get(Title, v.title_id) if v.title_id else None
        result.append(
            entry(
                db,
                sid,
                user,
                v.account_id,
                data.day,
                -v.amount,
                "estorno",
                v.reference,
                dict(reason=data.reason, original_kind=v.kind, credit_id=v.data.get("credit_id")),
                t,
                v.id,
            )
        )
        if t and t.charge_id and t.data.get("ledger_settled"):
            c = db.get(m.BankCharge, t.charge_id)
            c.status = "pending"
            c.version += 1
            t.data = dict(t.data, ledger_settled=False)
            from .banking import payment_changed

            payment_changed(db, c)
    return result[0]


@router.post("/cash-reversals")
def reverse(data: Reversal, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "finance.reverse")
    return execute(
        db,
        school,
        user,
        request,
        "cash-reverse",
        data,
        lambda: output(reverse_entry(db, school.id, user, data)),
    )


class Close(Action):
    account_id: str
    end: date
    balance: int
    reason: str = Field(min_length=1, max_length=500)


def balance(db, row, day=None):
    q = select(func.coalesce(func.sum(Entry.amount), 0)).where(Entry.account_id == row.id)
    if day:
        q = q.where(Entry.day <= day)
    return row.data["opening"] + int(db.scalar(q))


@router.post("/account-closings")
def close(data: Close, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "finance.close")

    def run():
        a = account(db, school.id, user, data.account_id, data.end)
        if data.end > today() or balance(db, a, data.end) != data.balance:
            fail(409, "Confira o período e o saldo de fechamento.")
        if db.scalar(
            select(StatementLine.id)
            .where(
                StatementLine.account_id == a.id,
                StatementLine.day <= data.end,
                StatementLine.state != "matched",
            )
            .limit(1)
        ):
            fail(409, "Há movimentos de extrato pendentes.")
        return output(
            add_doc(
                db,
                school.id,
                "closing",
                a.name,
                data.model_dump(mode="json") | {"author": user.id},
                state="closed",
            )
        )

    return execute(db, school, user, request, "account-close", data, run)


@router.post("/account-reopenings")
def reopen(data: Decision, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "finance.reopen")

    def run():
        row = document(db, school.id, "closing", data.id)
        account(db, school.id, user, row.data["account_id"])
        if row.state != "closed" or any(
            v.state == "closed"
            and v.data["account_id"] == row.data["account_id"]
            and v.data["end"] > row.data["end"]
            for v in docs(db, school.id, "closing")
        ):
            fail(409, "Reabra primeiro o fechamento mais recente.")
        row.state = "reopened"
        row.version += 1
        return output(row)

    return execute(db, school, user, request, "account-reopen", data, run)


class PaidExpense(Action):
    expense: Bill
    account_id: str
    day: date
    method: Text = ""
    reference: Text = ""
    reason: str = Field(min_length=1, max_length=500)


@router.post("/paid-expenses", status_code=201)
def paid_expense(data: PaidExpense, db: DB, school: Scope, user: Actor, request: Request):
    from .school_finance import create_doc, finalize, policy

    require(user, "finance.write")
    require(user, "finance.settle")

    def apply():
        if data.expense.side != "pagar" or data.expense.title_ids:
            fail(422, "Informe uma nova despesa.")
        row = create_doc(db, school.id, user, data.expense)
        if policy(db, school.id)["approval"]:
            require(user, "finance.approve")
            row.state = "approved"
        titles = finalize(db, school.id, user, row)
        rs = [
            apply_cash(
                db,
                school.id,
                user,
                Cash(
                    key=data.key,
                    account_id=data.account_id,
                    title_id=t.id,
                    day=data.day,
                    amount=t.amount,
                    method=data.method,
                    reference=data.reference,
                    reason=data.reason,
                ),
            ).id
            for t in titles
        ]
        return dict(id=row.id, entries=rs)

    return execute(db, school, user, request, "paid-expense", data, apply)


class Credit(Action):
    entry_id: str
    title_id: str
    amount: int = Field(gt=0, le=999999999999)
    day: date
    reason: str = Field(min_length=1, max_length=500)


@router.post("/credit-applications")
def consume_credit(data: Credit, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "finance.settle")
    require(user, "finance.approve")

    def apply():
        old = scoped(db, Entry, data.entry_id, school.id)
        if (
            old.kind not in ("adiantamento", "crédito")
            or data.day < old.day
            or db.scalar(select(Entry.id).where(Entry.reversal_id == old.id))
        ):
            fail(409, "Crédito indisponível.")
        t = find_title(db, school.id, data.title_id)
        if t.side != "receber" or not old.data.get("person_id") or t.person_id != old.data["person_id"]:
            fail(409, "O crédito e o título precisam pertencer ao mesmo pagador.")
        used = -int(
            db.scalar(
                select(func.coalesce(func.sum(Entry.amount), 0)).where(
                    Entry.data["credit_id"].as_string() == old.id
                )
            )
            or 0
        )
        if used + data.amount > old.amount:
            fail(409, "Crédito insuficiente.")
        adjustment = entry(
            db,
            school.id,
            user,
            old.account_id,
            data.day,
            -data.amount,
            "aplicação de crédito",
            old.reference,
            {"credit_id": old.id, "reason": data.reason},
        )
        receipt = apply_cash(
            db,
            school.id,
            user,
            Cash(
                key=data.key,
                account_id=old.account_id,
                day=data.day,
                amount=data.amount,
                title_id=t.id,
                method="crédito",
                reference=old.reference,
                reason=data.reason,
            ),
        )
        adjustment.data = dict(adjustment.data, paired=receipt.id)
        receipt.data = dict(receipt.data, paired=adjustment.id)
        return dict(id=receipt.id, offset=adjustment.id)

    return execute(db, school, user, request, "credit-application", data, apply)
