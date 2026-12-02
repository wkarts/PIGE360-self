"""Listas publicadas, custódia individual e comprovantes do aluno."""

from datetime import date
from typing import Literal
from fastapi import APIRouter, Request
from pydantic import Field
from sqlalchemy import select
from . import models as m
from .common import output
from .family_portal import own_student
from .material_catalog import BASE, Qty, Text
from .operations_common import attachment_scope, Action, Input, add_doc, document, execute, refs, docs
from .operations_models import Product, Delivery, Document
from .security import Actor, DB, Scope, fail, require, scoped

router = APIRouter(prefix=BASE, tags=["Materiais escolares"])
family = APIRouter(prefix="/api/v1/family/students/{student_id}", tags=["Materiais escolares"])


def units(value):
    return int(value * 1000)


class ListItem(Input):
    product_id: str
    quantity: Qty
    unit: Text = ""
    optional: bool = False
    due: date | None = None
    substitutes: list[str] = Field(default_factory=list, max_length=50)


class ListInput(Action):
    name: str = Field(min_length=1, max_length=200)
    class_id: str | None = None
    grade_id: str | None = None
    # Omit the new field on legacy requests to retain command fingerprints.
    student_id: str | None = Field(default=None, exclude_if=lambda value: value is None)
    year_id: str
    period: Text
    previous_id: str | None = None
    items: list[ListItem] = Field(min_length=1, max_length=500)


def enrolled(db, sid, config):
    query = (
        select(m.Enrollment.student_id)
        .join(m.ClassGroup, m.ClassGroup.id == m.Enrollment.class_group_id)
        .where(
            m.Enrollment.school_id == sid,
            m.ClassGroup.school_id == sid,
            m.Enrollment.academic_year_id == config["year_id"],
            m.Enrollment.status == "active",
        )
    )
    if config.get("student_id"):
        query = query.where(m.Enrollment.student_id == config["student_id"])
    if config["class_id"]:
        query = query.where(m.Enrollment.class_group_id == config["class_id"])
    if config["grade_id"]:
        query = query.where(m.ClassGroup.grade_id == config["grade_id"])
    return query.distinct()


@router.post("/lists", status_code=201)
def new_list(data: ListInput, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "materials.lists")

    def make():
        refs(db, school.id, class_id=data.class_id, grade_id=data.grade_id, year_id=data.year_id, student_id=data.student_id)
        if not (data.student_id or data.class_id or data.grade_id) or len({i.product_id for i in data.items}) != len(data.items):
            fail(422, "Confira o público e os itens repetidos da lista.")
        if data.class_id:
            group = scoped(db, m.ClassGroup, data.class_id, school.id)
            if group.academic_year_id != data.year_id or data.grade_id and group.grade_id != data.grade_id:
                fail(422, "Turma incompatível com o ano ou série.")
        cfg = data.model_dump(mode="json", exclude={"key"})
        if data.student_id:
            if data.class_id or data.grade_id:
                fail(422, "Uma lista individual não pode ter uma turma ou série como público adicional.")
            if db.scalar(enrolled(db, school.id, cfg)) is None:
                fail(422, "Selecione um aluno com matrícula ativa nesta escola e ano letivo.")
        cfg["audience"] = audience(db, school.id, cfg)
        if data.previous_id:
            prior = document(db, school.id, "list", data.previous_id)
            cfg["root"] = prior.data.get("root") or prior.id
        else:
            cfg["root"] = None
        for item, raw in zip(data.items, cfg["items"]):
            p = scoped(db, Product, item.product_id, school.id)
            if not p.active:
                fail(409, "Produto inativo.")
            raw.update(
                description=p.description,
                unit=item.unit or p.specs["unit"] or "un",
                expected=units(item.quantity),
            )
            for alt in item.substitutes:
                scoped(db, Product, alt, school.id)
        return output(add_doc(db, school.id, "list", data.name, cfg, state="draft"))

    return execute(db, school, user, request, "list-create", data, make)


class Publish(Action):
    list_id: str


@router.post("/list-publications")
def publish(data: Publish, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "materials.lists")

    def run():
        row = document(db, school.id, "list", data.list_id)
        if row.state == "draft":
            if row.data.get("student_id") and db.scalar(enrolled(db, school.id, row.data)) is None:
                fail(409, "O aluno não possui mais matrícula ativa no ano desta lista.")
            row.state = "published"
            row.version += 1
            if prev := row.data.get("previous_id"):
                old = document(db, school.id, "list", prev)
                if old.state != "published":
                    fail(409, "A versão anterior já mudou.")
                old.state = "superseded"
            for student in db.scalars(enrolled(db, school.id, row.data)):
                pin(db, row, student)
            db.flush()
        return output(row)

    return execute(db, school, user, request, "list-publish", data, run)


class Receipt(Action):
    list_id: str
    student_id: str
    product_id: str
    quantity: Qty
    kind: Literal["entrega", "devolução", "dispensa", "reabrir dispensa", "destinação coletiva", "uso pelo aluno"]
    day: date
    reason: str = Field(min_length=1, max_length=500)
    condition: Text = ""
    substitute_id: str | None = None
    file_id: str | None = None
    location_id: str | None = None


def pin_key(row, student):
    return (row.data.get("root") or row.id) + ":" + student


def pin(db, row, student):
    origin = pin_key(row, student)
    existing = db.scalar(
        select(Document).where(
            Document.school_id == row.school_id, Document.kind == "list_assignment", Document.origin == origin
        )
    )
    return existing or add_doc(
        db,
        row.school_id,
        "list_assignment",
        row.name,
        dict(list_id=row.id, student_id=student),
        origin=origin,
    )


def applicable(db, row, student):
    if row.state == "draft":
        return False
    assigned = db.scalar(
        select(Document).where(
            Document.school_id == row.school_id,
            Document.kind == "list_assignment",
            Document.origin == pin_key(row, student),
        )
    )
    if assigned:
        return assigned.data["list_id"] == row.id
    return row.state == "published" and bool(
        db.scalar(enrolled(db, row.school_id, row.data).where(m.Enrollment.student_id == student))
    )


def checklist(db, row, student):
    events = list(
        db.scalars(
            select(Delivery)
            .where(Delivery.list_id == row.id, Delivery.student_id == student)
            .order_by(Delivery.created_at)
        )
    )
    result = []
    for item in row.data["items"]:
        history = [e for e in events if e.product_id == item["product_id"]]
        received = sum(e.received for e in history)
        waived = sum(e.waived for e in history)
        donated = sum(e.data.get("donated", 0) for e in history)
        consumed = sum(e.data.get("consumed", 0) for e in history)
        result.append(
            dict(
                item,
                received=received,
                custody=received - donated - consumed,
                consumed=consumed,
                waived=waived,
                pending=max(0, item["expected"] - received - waived),
                history=[
                    dict(
                        id=e.id,
                        day=e.day,
                        kind=e.data["kind"],
                        quantity=e.data["quantity"],
                        condition=e.data.get("condition", ""),
                    )
                    for e in history
                ],
            )
        )
    return dict(id=row.id, name=row.name, period=row.data["period"], items=result,
                audience=audience(db, row.school_id, row.data))


def audience(db, sid, cfg):
    # Store identifiers as the authority. Display the documented audience as of creation,
    # even if a later school-year cleanup archived/deleted the linked catalog entry.
    if snapshot := cfg.get("audience"):
        return snapshot
    if student_id := cfg.get("student_id"):
        kind = "Aluno"
        label = db.scalar(select(m.Person.name).join(m.Student, m.Student.person_id == m.Person.id)
                          .where(m.Student.id == student_id, m.Student.school_id == sid, m.Person.school_id == sid))
    else:
        model, ident, kind = (m.ClassGroup, cfg["class_id"], "Turma") if cfg.get("class_id") else (m.Grade, cfg.get("grade_id"), "Série")
        label = db.scalar(select(model.name).where(model.id == ident, model.school_id == sid))
    year = db.scalar(select(m.AcademicYear.name).where(m.AcademicYear.id == cfg.get("year_id"), m.AcademicYear.school_id == sid))
    return dict(kind=kind, name=label or "Cadastro não disponível", year=year or "Ano não disponível")


@router.post("/deliveries", status_code=201)
def deliver(data: Receipt, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "materials.receive")
    if data.kind == "destinação coletiva":
        require(user, "stock.issue")

    def make():
        row = document(db, school.id, "list", data.list_id)
        attachment_scope(db, school.id, data.file_id, "delivery", user)
        refs(db, school.id, student_id=data.student_id, file_id=data.file_id)
        if not applicable(db, row, data.student_id):
            fail(409, "Lista não aplicável ao aluno.")
        pin(db, row, data.student_id)
        item = next(
            (i for i in checklist(db, row, data.student_id)["items"] if i["product_id"] == data.product_id),
            None,
        )
        if not item or data.substitute_id and data.substitute_id not in item["substitutes"]:
            fail(422, "Produto ou equivalência fora da lista.")
        n = units(data.quantity)
        received = waived = 0
        if data.kind == "entrega":
            received = n
        elif data.kind == "dispensa":
            waived = n
        elif data.kind == "devolução":
            received = -n
        elif data.kind == "reabrir dispensa":
            waived = -n
        if (
            received + waived > item["pending"]
            or received + item["custody"] < 0
            or waived + item["waived"] < 0
        ):
            fail(409, "Quantidade superior à pendência ou custódia.")
        cfg = data.model_dump(mode="json")
        actual = data.substitute_id or data.product_id
        if data.kind in ("devolução", "destinação coletiva", "uso pelo aluno"):
            history = db.scalars(
                select(Delivery).where(
                    Delivery.list_id == row.id,
                    Delivery.student_id == data.student_id,
                    Delivery.product_id == data.product_id,
                )
            )
            actual_custody = sum(
                e.received - e.data.get("donated", 0) - e.data.get("consumed", 0)
                for e in history
                if (e.data.get("substitute_id") or e.product_id) == actual
            )
            if n > actual_custody:
                fail(409, "O item físico indicado não está em custódia nessa quantidade.")
        if data.kind == "uso pelo aluno":
            cfg["consumed"] = n  # saída apenas da custódia pessoal, sem tocar no Kardex
        if data.kind == "destinação coletiva":
            from decimal import Decimal

            p = scoped(db, Product, actual, school.id)
            unit = item["unit"]
            if unit == (p.specs["unit"] or "un"):
                factor = Decimal(1)
            else:
                packaging = next((pack for pack in p.specs["packages"] if pack["name"] == unit), None)
                if not packaging:
                    fail(
                        409,
                        "Defina a equivalência entre a unidade da lista e a unidade de estoque antes da doação.",
                    )
                factor = Decimal(packaging["factor"])
            converted = n * factor
            if converted != int(converted):
                fail(422, "Conversão incompatível com a precisão do estoque.")
            if not data.location_id or n > item["custody"]:
                fail(409, "Informe o destino e confira a custódia.")
            from .school_stock import movement

            move = movement(
                db,
                school.id,
                user,
                actual,
                data.location_id,
                "",
                int(converted),
                0,
                "doação",
                data.key,
                dict(cfg, unit=unit, factor=str(factor)),
            )
            cfg.update(donated=n, movement_id=move.id)
        event = Delivery(
            school_id=school.id,
            list_id=row.id,
            student_id=data.student_id,
            product_id=data.product_id,
            day=data.day,
            received=received,
            waived=waived,
            author_id=user.id,
            data=dict(cfg, description=item["description"]),
        )
        db.add(event)
        db.flush()
        return output(event)

    return execute(db, school, user, request, "material-delivery", data, make)


@router.get("/lists")
def lists(db: DB, school: Scope, user: Actor):
    require(user, "materials.read")
    return [dict(output(v), audience=audience(db, school.id, v.data)) for v in docs(db, school.id, "list")]


def student_lists(db, student):
    return [
        checklist(db, l, student.id)
        for l in docs(db, student.school_id, "list")
        if applicable(db, l, student.id)
    ]


@router.get("/students/{student_id}/lists")
def internal(student_id: str, db: DB, school: Scope, user: Actor):
    require(user, "materials.receive")
    return student_lists(db, scoped(db, m.Student, student_id, school.id))


@family.get("/supply-lists")
def portal(student_id: str, db: DB, user: Actor):
    return student_lists(db, own_student(db, user, student_id))


class Correction(Action):
    id: str
    day: date
    reason: str = Field(min_length=1, max_length=500)


@router.post("/delivery-corrections")
def correct(data: Correction, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "materials.receive")

    def run():
        old = scoped(db, Delivery, data.id, school.id)
        if (
            old.data.get("correction_of")
            or old.data.get("donated")
            or data.day < old.day
            or db.scalar(select(Delivery.id).where(Delivery.data["correction_of"].as_string() == old.id))
        ):
            fail(409, "O registro exige outra operação de conferência.")
        row = document(db, school.id, "list", old.list_id)
        item = next(
            i for i in checklist(db, row, old.student_id)["items"] if i["product_id"] == old.product_id
        )
        if (
            item["custody"] - old.received < 0
            or item["waived"] - old.waived < 0
            or item["pending"] + old.received + old.waived < 0
        ):
            fail(409, "Confira as operações posteriores antes de corrigir.")
        actual = old.data.get("substitute_id") or old.product_id
        actual_balance = sum(
            e.received - e.data.get("donated", 0) - e.data.get("consumed", 0)
            for e in db.scalars(select(Delivery).where(Delivery.list_id == row.id,
                Delivery.student_id == old.student_id, Delivery.product_id == old.product_id))
            if (e.data.get("substitute_id") or e.product_id) == actual
        )
        if actual_balance - old.received + old.data.get("consumed", 0) < 0:
            fail(409, "O material físico já foi utilizado; confira os movimentos anteriores.")
        rec = Delivery(
            school_id=school.id,
            list_id=row.id,
            student_id=old.student_id,
            product_id=old.product_id,
            day=data.day,
            author_id=user.id,
            received=-old.received,
            waived=-old.waived,
            data=dict(old.data, correction_of=old.id, kind="correção", reason=data.reason, consumed=-old.data.get("consumed", 0)),
        )
        db.add(rec)
        db.flush()
        return output(rec)

    return execute(db, school, user, request, "delivery-correction", data, run)
