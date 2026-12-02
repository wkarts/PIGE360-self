"""Movimentação física com reserva separada, lotes e contrapartidas de transferência."""

from datetime import date
from decimal import Decimal
from typing import Literal
from fastapi import APIRouter, Request
from pydantic import Field
from sqlalchemy import select, func
from .access_security import permissions_for
from .common import output
from .material_catalog import BASE, Qty, Text
from .operations_common import attachment_scope, Action, add_doc, document, docs, execute, refs
from .operations_models import Product, StockMove, Document
from .security import DB, Actor, Scope, require, scoped, fail

router = APIRouter(prefix=BASE, tags=["Almoxarifado e Kardex"])


class Valuation(Action):
    method: Literal["Sem valorização", "Custo de referência"]


def valuation(db, sid):
    rules = docs(db, sid, "stock_valuation")
    return rules[0].data["method"] if rules else "Sem valorização"


@router.post("/stock-valuation")
def set_valuation(data: Valuation, db: DB, user: Actor, school: Scope, request: Request):
    require(user, "stock.manage")

    def save():
        rules = docs(db, school.id, "stock_valuation")
        cfg = {"method": data.method}
        if rules:
            rules[0].data = cfg
            rules[0].version += 1
            return output(rules[0])
        return output(add_doc(db, school.id, "stock_valuation", "Valorização", cfg, origin="policy"))

    return execute(db, school, user, request, "stock-valuation", data, save)


class Location(Action):
    name: str = Field(min_length=1, max_length=180)
    unit_id: str | None = None
    shelf: Text = ""
    managers: list[str] = Field(default_factory=list, max_length=100)
    minimum: dict[str, Qty] = Field(default_factory=dict)
    maximum: dict[str, Qty] = Field(default_factory=dict)


def place(db, sid, user, ident):
    loc = document(db, sid, "location", ident)
    if loc.data["managers"] and user.role != "admin" and user.id not in loc.data["managers"]:
        fail(403, "Local restrito a seus responsáveis.")
    return loc


@router.post("/locations", status_code=201)
def new_location(data: Location, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "stock.manage")

    def make():
        from .models import SchoolAccess

        refs(db, school.id, unit_id=data.unit_id)
        for ident in data.managers:
            if not db.scalar(
                select(SchoolAccess.user_id).where(
                    SchoolAccess.user_id == ident,
                    SchoolAccess.school_id == school.id,
                    SchoolAccess.active.is_(True),
                )
            ):
                fail(422, "Responsável não vinculado à escola.")
        for ident in set(data.minimum) | set(data.maximum):
            scoped(db, Product, ident, school.id)
            if ident in data.minimum and ident in data.maximum and data.minimum[ident] > data.maximum[ident]:
                fail(422, "Limite máximo inferior ao mínimo.")
        return output(
            add_doc(
                db,
                school.id,
                "location",
                data.name,
                data.model_dump(mode="json"),
                origin=data.name.casefold(),
            )
        )

    return execute(db, school, user, request, "stock-location", data, make)


def balances(db, sid, product, location, lot):
    physical, reserved = db.execute(
        select(
            func.coalesce(func.sum(StockMove.delta), 0), func.coalesce(func.sum(StockMove.reserved), 0)
        ).where(
            StockMove.school_id == sid,
            StockMove.product_id == product,
            StockMove.location_id == location,
            StockMove.lot == lot,
        )
    ).one()
    return int(physical), int(reserved)


def movement(
    db, sid, user, product, location, lot, delta, reserved, kind, origin, info, request_id=None, reversal=None
):
    p = scoped(db, Product, product, sid)
    place(db, sid, user, location)
    before, held = balances(db, sid, product, location, lot)
    if abs(delta) > 10**17 or abs(before + delta) > 10**17:
        fail(422, "Quantidade ou saldo fora do limite suportado.")
    if held + reserved < 0 or before + delta < held + reserved:
        fail(409, "Saldo físico ou disponível insuficiente.")
    row = StockMove(
        school_id=sid,
        product_id=p.id,
        location_id=location,
        request_id=request_id,
        lot=lot,
        delta=delta,
        reserved=reserved,
        before=before,
        after=before + delta,
        kind=kind,
        origin=origin,
        author_id=user.id,
        reversal_id=reversal,
        data=dict(
            info,
            description=p.description,
            unit=info.get("unit") or p.specs["unit"] or "un",
            reserved_after=held + reserved,
        ),
    )
    db.add(row)
    db.flush()
    if delta and valuation(db, sid) == "Custo de referência":
        cost = p.specs.get("cost")
        if reversal:
            previous = next(
                iter(
                    db.scalars(
                        select(Document).where(
                            Document.school_id == sid,
                            Document.kind == "stock_cost",
                            Document.origin == reversal,
                        )
                    )
                ),
                None,
            )
            cost = previous.data["cost"] if previous else None
        if cost is not None:
            add_doc(db, sid, "stock_cost", p.description, dict(cost=cost), origin=row.id)
    return row


class StockAction(Action):
    kind: Literal[
        "abertura",
        "entrada",
        "doação",
        "devolução",
        "perda",
        "consumo",
        "dispensação",
        "transferência",
        "devolução fornecedor",
        "requisição",
        "atendimento",
        "liberar reserva",
        "inventário",
    ]
    product_id: str
    location_id: str
    quantity: Decimal = Field(ge=0, max_digits=12, decimal_places=3)
    target_id: str | None = None
    request_id: str | None = None
    lot: str = Field(default="", max_length=100)
    expires: date | None = None
    serial: Text = ""
    package: Text = ""
    reference: Text = ""
    receiver: Text = ""
    student_id: str | None = None
    class_id: str | None = None
    sector: Text = ""
    reason: str = Field(min_length=1, max_length=500)
    file_id: str | None = None


@router.post("/stock-movements", status_code=201)
def stock(data: StockAction, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "stock.inventory" if data.kind == "inventário" else "stock.issue")

    def apply():
        attachment_scope(db, school.id, data.file_id, "stock", user)
        refs(db, school.id, student_id=data.student_id, class_id=data.class_id, file_id=data.file_id)
        p = scoped(db, Product, data.product_id, school.id)
        place(db, school.id, user, data.location_id)
        factor = Decimal(1)
        if data.package:
            pack = next((v for v in p.specs["packages"] if v["name"] == data.package), None)
            if not pack:
                fail(422, "Embalagem desconhecida.")
            factor = Decimal(pack["factor"])
        raw = data.quantity * factor * 1000
        n = int(raw)
        if raw != n or (not n and data.kind != "inventário"):
            fail(422, "Quantidade incompatível com a precisão da unidade.")
        info = dict(data.model_dump(mode="json"), factor=str(factor))
        args = (db, school.id, user, p.id, data.location_id, data.lot)
        if data.kind == "inventário":
            before, held = balances(db, school.id, p.id, data.location_id, data.lot)
            return output(
                add_doc(
                    db,
                    school.id,
                    "inventory",
                    p.description,
                    dict(info, counted=n, before=before, reserved=held),
                    state="review",
                )
            )
        if data.kind == "transferência":
            if not data.target_id or data.location_id == data.target_id:
                fail(422, "Selecione outro local controlado.")
            out = movement(*args, -n, 0, data.kind, data.key, info)
            dest = movement(
                db,
                school.id,
                user,
                p.id,
                data.target_id,
                data.lot,
                n,
                0,
                data.kind,
                data.key,
                dict(info, paired=out.id),
            )
            return dict(output(out), paired=dest.id)
        if data.kind == "requisição":
            if not (data.student_id or data.class_id or data.sector):
                fail(422, "Informe o destino da requisição.")
            if data.request_id:
                demand = document(db, school.id, "teacher_requisition", data.request_id)
                if (
                    demand.state != "requested"
                    or any(demand.data[k] != info[k] for k in ("product_id", "location_id", "class_id"))
                    or Decimal(demand.data["quantity"]) * 1000 != n
                ):
                    fail(409, "A reserva deve corresponder à solicitação pendente.")
                demand.state = "reserved"
            req = add_doc(
                db, school.id, "requisition", p.description, dict(info, requested=n), state="reserved"
            )
            movement(*args, 0, n, data.kind, data.key, info, req.id)
            return output(req)
        if data.kind in ("atendimento", "liberar reserva"):
            req = document(db, school.id, "requisition", data.request_id)
            if any(req.data[k] != info[k] for k in ("product_id", "location_id", "lot")):
                fail(409, "A requisição pertence a outro item, lote ou local.")
            remaining = int(
                db.scalar(select(func.sum(StockMove.reserved)).where(StockMove.request_id == req.id)) or 0
            )
            if n > remaining:
                fail(409, "Quantidade acima da reserva pendente.")
            if data.kind == "atendimento" and not data.receiver:
                fail(422, "Identifique quem recebeu.")
            req.state = "partial" if remaining > n else "closed"
            return output(
                movement(
                    *args,
                    -n if data.kind == "atendimento" else 0,
                    -n,
                    data.kind,
                    data.key,
                    dict(
                        info,
                        student_id=req.data["student_id"],
                        class_id=req.data["class_id"],
                        sector=req.data["sector"],
                    ),
                    req.id,
                )
            )
        if data.kind == "dispensação" and not (data.student_id or data.class_id or data.sector):
            fail(422, "Informe o destinatário.")
        delta = n if data.kind in ("abertura", "entrada", "doação", "devolução") else -n
        return output(movement(*args, delta, 0, data.kind, data.key, info))

    return execute(db, school, user, request, "stock-move", data, apply)


class Review(Action):
    id: str
    reason: str = Field(min_length=1, max_length=500)


@router.post("/inventory-adjustments")
def adjust(data: Review, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "stock.adjust")

    def apply():
        doc = document(db, school.id, "inventory", data.id)
        cfg = doc.data
        if doc.state != "review":
            fail(409, "Contagem já aplicada.")
        before, held = balances(db, school.id, cfg["product_id"], cfg["location_id"], cfg["lot"])
        if (before, held) != (cfg["before"], cfg["reserved"]):
            fail(409, "Houve movimentação. Refaça a contagem.")
        row = movement(
            db,
            school.id,
            user,
            cfg["product_id"],
            cfg["location_id"],
            cfg["lot"],
            cfg["counted"] - before,
            0,
            "ajuste",
            data.key,
            dict(cfg, inventory=doc.id, reason=data.reason),
        )
        doc.state = "posted"
        return output(row)

    return execute(db, school, user, request, "inventory-adjust", data, apply)


@router.post("/stock-reversals")
def reverse(data: Review, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "stock.adjust")

    def apply():
        source = scoped(db, StockMove, data.id, school.id)
        if source.reversal_id or source.data.get("kind") == "destinação coletiva":
            fail(409, "A origem exige revisão de custódia.")
        legs = [source]
        if source.kind == "transferência":
            legs = list(
                db.scalars(
                    select(StockMove)
                    .where(
                        StockMove.school_id == school.id,
                        StockMove.origin == source.origin,
                        StockMove.kind == "transferência",
                    )
                    .order_by(StockMove.delta.desc())
                )
            )
        result = []
        for leg in legs:
            if db.scalar(select(StockMove.id).where(StockMove.reversal_id == leg.id)):
                fail(409, "Movimento já estornado.")
            result.append(
                output(
                    movement(
                        db,
                        school.id,
                        user,
                        leg.product_id,
                        leg.location_id,
                        leg.lot,
                        -leg.delta,
                        -leg.reserved,
                        "estorno",
                        data.key,
                        dict(leg.data, reason=data.reason),
                        leg.request_id,
                        leg.id,
                    )
                )
            )
            if leg.request_id:
                pending = db.scalar(
                    select(func.sum(StockMove.reserved)).where(StockMove.request_id == leg.request_id)
                )
                if pending < 0:
                    fail(409, "Requisição já atendida. Estorne o atendimento primeiro.")
                document(db, school.id, "requisition", leg.request_id).state = (
                    "partial" if pending else "closed"
                )
        return {"id": result[0]["id"], "movements": result}

    return execute(db, school, user, request, "stock-reverse", data, apply)


@router.get("/stock")
def position(
    db: DB,
    school: Scope,
    user: Actor,
    product_id: str = "",
    location_id: str = "",
    kind: str = "",
    lot: str = "",
    class_id: str = "",
    student_id: str = "",
    sector: str = "",
):
    require(user, "stock.read")
    places = [
        l
        for l in docs(db, school.id, "location")
        if not l.data["managers"] or user.role == "admin" or user.id in l.data["managers"]
    ]
    allowed = [l.id for l in places]
    if location_id:
        place(db, school.id, user, location_id)
        allowed = [location_id]
    scope = [StockMove.school_id == school.id, StockMove.location_id.in_(allowed)]
    if product_id:
        scope.append(StockMove.product_id == product_id)
    if lot:
        scope.append(StockMove.lot == lot)
    pos = (
        select(
            StockMove.product_id,
            StockMove.location_id,
            StockMove.lot,
            func.sum(StockMove.delta),
            func.sum(StockMove.reserved),
        )
        .where(*scope)
        .group_by(StockMove.product_id, StockMove.location_id, StockMove.lot)
    )
    history = select(StockMove).where(*scope)
    if kind:
        history = history.where(StockMove.kind == kind)
    for k, v in dict(student_id=student_id, class_id=class_id, sector=sector).items():
        if v:
            history = history.where(StockMove.data[k].as_string() == v)
    method = valuation(db, school.id)
    moves = [output(v) for v in db.scalars(history.order_by(StockMove.created_at.desc()))]
    if method != "Sem valorização" and "stock.values" in permissions_for(user):
        quotes = {v.origin: v.data["cost"] for v in docs(db, school.id, "stock_cost")}
        for move in moves:
            if move["id"] in quotes:
                move["unit_cost"] = quotes[move["id"]]
    return dict(
        valuation=method,
        locations=[output(l) for l in places],
        balances=[
            dict(product_id=p, location_id=l, lot=b, physical=int(n), reserved=int(r), available=int(n - r))
            for p, l, b, n, r in db.execute(pos)
        ],
        movements=moves,
        demands=[
            output(v)
            for v in docs(db, school.id, "teacher_requisition")
            if v.state == "requested" and v.data["location_id"] in allowed
        ],
        requests=[output(v) for v in docs(db, school.id, "requisition") if v.data["location_id"] in allowed],
        inventories=[output(v) for v in docs(db, school.id, "inventory") if v.data["location_id"] in allowed],
    )


@router.get("/stock-sale-source/{ident}")
def fiscal_source(ident: str, db: DB, school: Scope, user: Actor):
    require(user, "stock.read")
    row = scoped(db, StockMove, ident, school.id)
    place(db, school.id, user, row.location_id)
    p = scoped(db, Product, row.product_id, school.id)
    if (
        not (p.active and p.for_sale)
        or row.delta >= 0
        or row.kind not in ("dispensação", "atendimento", "consumo")
        or db.scalar(select(StockMove.id).where(StockMove.reversal_id == ident))
    ):
        fail(409, "Saída não elegível para vinculação.")
    return {"existing_movement_id": row.id, "product_id": p.id, "quantity": -row.delta}


class RequestAccess(Action):
    location_id: str
    teachers: list[str] = Field(max_length=200)


@router.post("/teacher-request-access")
def request_access(data: RequestAccess, db: DB, school: Scope, user: Actor, request: Request):
    from .models import SchoolAccess, User

    require(user, "stock.manage")

    def apply():
        loc = place(db, school.id, user, data.location_id)
        selected = set(data.teachers)
        active = set(
            db.scalars(
                select(User.id)
                .join(SchoolAccess)
                .where(
                    SchoolAccess.school_id == school.id,
                    SchoolAccess.active.is_(True),
                    SchoolAccess.archived_at.is_(None),
                    User.active.is_(True),
                    User.role == "teacher",
                    User.id.in_(selected),
                )
            )
        )
        if active != selected:
            fail(422, "Selecione somente professores ativos da entidade.")
        loc.data = dict(loc.data, requesters=sorted(active))
        loc.version += 1
        return {"id": loc.id}

    return execute(db, school, user, request, "stock-teacher-access", data, apply)
