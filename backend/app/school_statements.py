"""Extratos locais em OFX SGML/XML e CSV. A prévia não grava registros."""

import base64, binascii, csv, hashlib, io, re
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation
from typing import Literal
from fastapi import APIRouter, Request
from pydantic import Field
from sqlalchemy import select
from .common import output
from .material_catalog import BASE, Text
from .operations_common import Action, Input, add_doc, digest, execute
from .operations_models import Entry, StatementLine, Title
from .school_cash import Cash, account, apply_cash, entry
from .school_finance import find_title, policy, totals
from .security import DB, Scope, Actor, require, fail, scoped

router = APIRouter(prefix=BASE, tags=["Conciliação por extrato"])


class Import(Action):
    account_id: str
    filename: str = Field(min_length=1, max_length=180)
    content: str = Field(default="", max_length=4_000_000)
    file_base64: str = Field(default="", max_length=5_400_000)
    format: Literal["OFX", "CSV"]
    delimiter: Literal[";", ",", "\t"] = ";"
    date_column: Text = "data"
    amount_column: Text = "valor"
    memo_column: Text = "descricao"
    id_column: Text = "id"
    date_format: Literal["%Y-%m-%d", "%d/%m/%Y"] = "%Y-%m-%d"
    decimal_separator: Literal[".", ","] = ","
    start: date | None = None
    end: date | None = None


def cents(raw, comma):
    value = raw.strip()
    if comma:
        value = value.replace(".", "").replace(",", ".")
    n = Decimal(value) * 100
    if not n.is_finite() or n != int(n) or abs(n) > 999999999999 or not n:
        raise ValueError()
    return int(n)


def parse(data):
    if data.start and data.end and data.start > data.end:
        fail(422, "Período inválido.")
    rows = []
    try:
        if data.format == "CSV":
            reader = csv.DictReader(
                io.StringIO(data.content.lstrip("\ufeff")), delimiter=data.delimiter, strict=True
            )
            for i, row in enumerate(reader, 2):
                day = datetime.strptime(row[data.date_column].strip(), data.date_format).date()
                rows.append(
                    (
                        i,
                        day,
                        cents(row[data.amount_column], data.decimal_separator == ","),
                        row.get(data.memo_column, "") or "",
                        row.get(data.id_column, "") or "",
                    )
                )
        else:

            def tag(block, key):
                match = re.search("<" + key + r">\s*([^<\r\n]+)", block, re.I)
                return match[1].strip() if match else ""

            for i, block in enumerate(re.split(r"<STMTTRN\s*>", data.content, flags=re.I)[1:], 1):
                block = re.split(r"</(?:STMTTRN|BANKTRANLIST)>", block, 1, flags=re.I)[0]
                rows.append(
                    (
                        i,
                        datetime.strptime(tag(block, "DTPOSTED")[:8], "%Y%m%d").date(),
                        cents(tag(block, "TRNAMT"), False),
                        tag(block, "MEMO") or tag(block, "NAME"),
                        tag(block, "FITID"),
                    )
                )
    except (KeyError, TypeError, ValueError, InvalidOperation, csv.Error, AttributeError):
        fail(422, "Confira o mapeamento, as datas e os valores na linha " + str(len(rows) + 1) + ".")
    if not rows or len(rows) > 10000:
        fail(422, "Extrato vazio ou acima de 10.000 linhas.")
    seen = {}
    result = []
    for line, day, amount, memo, ref in rows:
        if data.start and day < data.start or data.end and day > data.end:
            continue
        memo = memo.strip()
        ref = ref.strip()
        if len(memo) > 500 or len(ref) > 180:
            fail(422, "Referência ou descrição muito longa.")
        sign = digest([day.isoformat(), amount, memo])
        ident = digest(["id", ref]) if ref else sign
        if ident in seen and (not ref or seen[ident] != sign):
            fail(409, "Linhas ambíguas. Informe identificadores distintos no arquivo.")
        result.append(
            dict(
                line=line,
                day=day,
                amount=amount,
                memo=memo,
                reference=ref,
                identity=ident,
                repeated=ident in seen,
            )
        )
        seen[ident] = sign
    return result


def used_amount(db, line_account, entry_id):
    rows = db.scalars(
        select(StatementLine).where(
            StatementLine.account_id == line_account, StatementLine.state == "matched"
        )
    )
    return sum(
        abs(a["amount"]) for row in rows for a in row.data.get("links", []) if a["entry_id"] == entry_id
    )


def suggestions(db, row, window):
    options = db.scalars(
        select(Entry).where(
            Entry.account_id == row.account_id,
            Entry.amount == row.amount,
            Entry.day.between(row.day - timedelta(days=window), row.day + timedelta(days=window)),
        )
    )
    matches = [
        dict(
            id=e.id,
            type="cash",
            ref=e.reference,
            day=e.day,
            amount=e.amount,
            exact=bool(e.reference and e.reference == row.data.get("reference")),
        )
        for e in options
        if not used_amount(db, row.account_id, e.id)
    ]
    for t in db.scalars(
        select(Title).where(
            Title.school_id == row.school_id,
            Title.side == ("receber" if row.amount > 0 else "pagar"),
            Title.due.between(row.day - timedelta(days=window), row.day + timedelta(days=window)),
        )
    ):
        values = totals(db, t)
        if values["balance"] == abs(row.amount) and values["status"] != "cancelled":
            matches.append(
                dict(
                    id=t.id,
                    type="title",
                    ref=t.data.get("reference") or t.label,
                    day=t.due,
                    amount=row.amount,
                    exact=False,
                )
            )
    return matches


@router.post("/statements/{stage}")
def process(
    stage: Literal["preview", "confirm"], data: Import, db: DB, school: Scope, user: Actor, request: Request
):
    require(user, "finance.reconcile")

    def run():
        account(db, school.id, user, data.account_id)
        if data.file_base64:
            if data.content:
                fail(422, "Informe uma única origem para o arquivo.")
            try:
                source = base64.b64decode(data.file_base64, validate=True)
            except (ValueError, binascii.Error):
                fail(422, "Arquivo inválido.")
            if len(source) > 4_000_000:
                fail(422, "Arquivo excede o limite.")
            try:
                content = source.decode("utf-8-sig")
            except UnicodeDecodeError:
                content = source.decode("latin-1")
        else:
            source = data.content.encode()
            content = data.content
        raw = parse(data.model_copy(update={"content": content}))
        old = {
            v.identity: v
            for v in db.scalars(
                select(StatementLine).where(
                    StatementLine.account_id == data.account_id,
                    StatementLine.identity.in_([v["identity"] for v in raw]),
                )
            )
        }
        file_hash = hashlib.sha256(source).hexdigest()
        batch = None
        items = []
        cfg = policy(db, school.id)
        if stage == "confirm":
            batch = add_doc(
                db,
                school.id,
                "statement",
                data.filename,
                dict(account_id=data.account_id, sha256=file_hash, format=data.format, actor=user.id),
            )
        for r in raw:
            prior = old.get(r["identity"])
            if prior and (prior.day != r["day"] or prior.amount != r["amount"]):
                fail(409, "Identificador bancário repetido com data ou valor divergente.")
            duplicate = bool(prior or r["repeated"])
            ident = prior.id if prior else None
            if batch and not duplicate:
                account(db, school.id, user, data.account_id, r["day"])
                row = StatementLine(
                    school_id=school.id,
                    batch_id=batch.id,
                    account_id=data.account_id,
                    identity=r["identity"],
                    day=r["day"],
                    amount=r["amount"],
                    memo=r["memo"],
                    state="pending",
                    data={"line": r["line"], "reference": r["reference"]},
                )
                db.add(row)
                db.flush()
                ident = row.id
                old[r["identity"]] = row
                if cfg["auto_match"]:
                    choices = suggestions(db, row, cfg["window"])
                    if len(choices) == 1 and choices[0]["type"] == "cash" and choices[0]["exact"]:
                        row.state = "matched"
                        row.data = dict(
                            row.data,
                            links=[dict(entry_id=choices[0]["id"], amount=row.amount)],
                            auto=True,
                            author=user.id,
                        )
            items.append(dict(r, id=ident, duplicate=duplicate))
        if batch:
            batch.data = dict(
                batch.data, rows=[dict(line=r["line"], id=r["id"], duplicate=r["duplicate"]) for r in items]
            )
        return dict(id=batch.id if batch else None, sha256=file_hash, items=items)

    return run() if stage == "preview" else execute(db, school, user, request, "statement-import", data, run)


class Allocation(Input):
    entry_id: str | None = None
    title_id: str | None = None
    amount: int = Field(gt=0, le=999999999999)


class Match(Action):
    line_id: str
    allocations: list[Allocation] = Field(default_factory=list, max_length=250)
    fee: int = Field(default=0, ge=0, le=999999999999)
    kind: Literal["títulos", "tarifa", "crédito", "adiantamento", "saída", "transferência", "devolução"] = (
        "títulos"
    )
    target_id: str | None = None
    reason: str = Field(min_length=1, max_length=500)


@router.post("/statement-matches")
def match(data: Match, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "finance.reconcile")

    def run():
        row = scoped(db, StatementLine, data.line_id, school.id)
        account(db, school.id, user, row.account_id, row.day)
        if row.state == "matched":
            fail(409, "Movimento já conciliado.")
        links = []
        used = set()
        ref = row.data["reference"] or row.identity
        for a in data.allocations:
            if bool(a.entry_id) == bool(a.title_id):
                fail(422, "Informe um lançamento ou um título por parcela da conciliação.")
            if a.entry_id:
                e = scoped(db, Entry, a.entry_id, school.id)
            else:
                require(user, "finance.settle")
                t = find_title(db, school.id, a.title_id)
                existing = list(
                    db.scalars(
                        select(Entry).where(
                            Entry.title_id == t.id, Entry.account_id == row.account_id, Entry.kind == "baixa"
                        )
                    )
                )
                remaining = [v for v in existing if abs(v.amount) > used_amount(db, row.account_id, v.id)]
                if remaining:
                    fail(
                        409, "Já existe baixa no caixa. Selecione o lançamento existente ou concilie-o antes."
                    )
                e = apply_cash(
                    db,
                    school.id,
                    user,
                    Cash(
                        key=data.key,
                        account_id=row.account_id,
                        day=row.day,
                        amount=a.amount,
                        title_id=t.id,
                        reference=ref,
                        reason=data.reason,
                    ),
                )
            if (
                e.account_id != row.account_id
                or e.id in used
                or a.amount > abs(e.amount) - used_amount(db, row.account_id, e.id)
            ):
                fail(409, "Valor indisponível ou conta divergente.")
            used.add(e.id)
            links.append(dict(entry_id=e.id, amount=a.amount * (1 if e.amount > 0 else -1)))
        if data.fee:
            require(user, "finance.settle")
            e = entry(
                db,
                school.id,
                user,
                row.account_id,
                row.day,
                -data.fee,
                "tarifa",
                ref,
                {"reason": data.reason},
            )
            links.append(dict(entry_id=e.id, amount=e.amount))
        if data.kind != "títulos":
            require(user, "finance.settle")
            if links:
                fail(422, "Para classificação avulsa, remova os vínculos.")
            if data.kind == "transferência" and row.amount > 0:
                fail(422, "Classifique primeiro a ponta de saída e vincule a entrada existente.")
            e = apply_cash(
                db,
                school.id,
                user,
                Cash(
                    key=data.key,
                    account_id=row.account_id,
                    target_id=data.target_id,
                    day=row.day,
                    amount=abs(row.amount),
                    kind=data.kind,
                    reference=ref,
                    reason=data.reason,
                ),
            )
            links.append(dict(entry_id=e.id, amount=e.amount))
        if sum(v["amount"] for v in links) != row.amount:
            fail(409, "A soma das baixas e tarifas diverge do líquido do extrato.")
        row.state = "matched"
        row.data = dict(row.data, links=links, reason=data.reason, author=user.id)
        return output(row)

    return execute(db, school, user, request, "statement-match", data, run)


@router.get("/statement-lines/{account_id}")
def lines(account_id: str, db: DB, school: Scope, user: Actor):
    require(user, "finance.reconcile")
    account(db, school.id, user, account_id)
    window = policy(db, school.id)["window"]
    return [
        dict(output(v), suggestions=suggestions(db, v, window) if v.state == "pending" else [])
        for v in db.scalars(
            select(StatementLine)
            .where(StatementLine.account_id == account_id)
            .order_by(StatementLine.day.desc())
        )
    ]


class Divergence(Action):
    line_id: str
    reason: str = Field(min_length=1, max_length=500)


@router.post("/statement-divergences")
def flag(data: Divergence, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "finance.reconcile")

    def run():
        line = scoped(db, StatementLine, data.line_id, school.id)
        account(db, school.id, user, line.account_id, line.day)
        if line.state == "matched":
            fail(409, "Movimento já conciliado.")
        line.state = "divergent"
        line.data = dict(line.data, reason=data.reason, author=user.id)
        return output(line)

    return execute(db, school, user, request, "statement-divergence", data, run)
