"""Listas publicadas, custódia individual e comprovantes do aluno."""

from datetime import date
from typing import Literal
from fastapi import APIRouter, Query, Request, Response
from pydantic import Field
from sqlalchemy import and_, func, or_, select
from . import models as m
from .admission_matching import name_column
from .common import audit, output
from .family_portal import own_student
from .material_catalog import BASE, Qty, Text
from .operations_common import Action, Input, add_doc, attachment_scope, digest, docs, document, execute, lock, refs
from .operations_models import Product, Delivery, Document
from .security import Actor, DB, Scope, fail, require, scoped
from .supply_assignment import guardians, identified_name, list_code, pin_key, resolve_code, student_info
from .supply_print import supply_pdf
from .text_normalization import normalized_name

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


def assignment(db, row, student):
    return db.scalar(
        select(Document).where(
            Document.school_id == row.school_id,
            Document.kind == "list_assignment",
            Document.origin == pin_key(row, student),
        )
    )


def pin(db, row, student):
    return assignment(db, row, student) or add_doc(
        db,
        row.school_id,
        "list_assignment",
        row.name,
        dict(list_id=row.id, student_id=student),
        origin=pin_key(row, student),
    )


def applicable(db, row, student, assigned):
    if row.state not in ("published", "superseded"):
        return False
    if assigned:
        return assigned.data["list_id"] == row.id
    return row.state == "published" and bool(
        db.scalar(enrolled(db, row.school_id, row.data).where(m.Enrollment.student_id == student))
    )


def last_delivery(db, row, events, *, internal):
    """Via da última conferência. Uma entrada avulsa é um lote de um só item."""
    result = dict(last_delivery=[], delivered_on="")
    if internal:
        result.update(delivered_by="", received_by="")
    corrected = {e.data.get("correction_of") for e in events}
    latest = next((e for e in reversed(events) if e.data["kind"] == "entrega"), None)
    if not latest:
        return result
    receipt_id = latest.data.get("receipt_id")
    items = {item["product_id"]: item for item in row.data["items"]}
    returned = {}
    # Devoluções não apontam um lote. Abater primeiro da última entrega do mesmo
    # item físico evita comprovar como recebido o que já foi devolvido à família.
    for event in reversed(events):
        if event.id in corrected or event.data.get("correction_of"):
            continue
        alternate = event.data.get("substitute_id")
        physical = (event.product_id, alternate)
        if event.data["kind"] == "devolução":
            returned[physical] = returned.get(physical, 0) - event.received
        if event.data["kind"] != "entrega":
            continue
        if event.id != latest.id and (not receipt_id or event.data.get("receipt_id") != receipt_id):
            break
        quantity = event.received - returned.get(physical, 0)
        if quantity > 0:
            item = items[event.product_id]
            description = event.data.get("description") or item["description"]
            if alternate:
                description = scoped(db, Product, alternate, row.school_id).description
            result["last_delivery"].append(dict(description=description, unit=item["unit"], quantity=quantity))
    if not result["last_delivery"]:
        return result
    result["last_delivery"].reverse()
    result["delivered_on"] = latest.day.isoformat()
    if internal:
        if receipt_id:
            receipt = document(db, row.school_id, "list_receipt", receipt_id)
            result["delivered_by"] = receipt.data["delivered_by"]
            result["received_by"] = receipt.data.get("received_by", "")
        if not result["received_by"]:
            result["received_by"] = db.scalar(select(m.User.name).where(m.User.id == latest.author_id)) or ""
    return result


def checklist(db, row, student, *, assigned=None, internal=False, for_print=False):
    events = list(
        db.scalars(
            select(Delivery)
            .where(Delivery.school_id == row.school_id, Delivery.list_id == row.id, Delivery.student_id == student)
            .order_by(Delivery.created_at, Delivery.id)
        )
    )
    by_product = {}
    for event in events:
        by_product.setdefault(event.product_id, []).append(event)
    result = []
    for item in row.data["items"]:
        history = by_product.get(item["product_id"], [])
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
    view = dict(id=row.id, name=row.name, period=row.data["period"], items=result,
                audience=audience(db, row.school_id, row.data), code=list_code(assigned.id) if assigned else "")
    if internal:
        info = assigned.data if assigned else {}
        # Os dois fluxos (individual e em lote) e as correções invalidam a conferência em aberto.
        view.update(
            recipient_name=info.get("recipient_name", ""), recipient_id=info.get("recipient_id", ""),
            revision=digest([row.id, student, info.get("issue_id"), [e.id for e in events]]),
        )
    if internal or for_print:
        view.update(last_delivery(db, row, events, internal=internal))
    return view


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


def delivery_event(row, user, data, item, cfg, received, waived=0):
    return Delivery(
        school_id=row.school_id,
        list_id=row.id,
        student_id=data.student_id,
        product_id=data.product_id,
        day=data.day,
        received=received,
        waived=waived,
        author_id=user.id,
        data=dict(cfg, description=item["description"]),
    )


@router.post("/deliveries", status_code=201)
def deliver(data: Receipt, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "materials.receive")
    if data.kind == "destinação coletiva":
        require(user, "stock.issue")

    def make():
        row = document(db, school.id, "list", data.list_id)
        attachment_scope(db, school.id, data.file_id, "delivery", user)
        refs(db, school.id, student_id=data.student_id, file_id=data.file_id)
        if not applicable(db, row, data.student_id, assignment(db, row, data.student_id)):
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
        event = delivery_event(row, user, data, item, cfg, received, waived)
        db.add(event)
        db.flush()
        return output(event)

    return execute(db, school, user, request, "material-delivery", data, make)


@router.get("/lists")
def lists(db: DB, school: Scope, user: Actor):
    require(user, "materials.read")
    return [dict(output(v), audience=audience(db, school.id, v.data)) for v in docs(db, school.id, "list")]


@router.get("/lists/{list_id}/students")
def list_students(
    list_id: str, db: DB, school: Scope, user: Actor,
    q: str = Query("", max_length=180), page: int = Query(1, ge=1), size: int = Query(20, ge=1, le=100),
):
    require(user, "materials.receive")
    row = document(db, school.id, "list", list_id)
    if row.state not in ("published", "superseded"):
        fail(409, "Publique a lista antes de emitir as vias dos alunos.")
    # A versão fixada prevalece mesmo depois da troca de turma ou da publicação de uma revisão.
    eligible = Document.data["list_id"].as_string() == row.id
    if row.state == "published":
        eligible = or_(eligible, and_(Document.id.is_(None), m.Student.id.in_(enrolled(db, school.id, row.data))))
    query = (
        select(m.Student.id, m.Person.name, m.Student.number, Document.id, Document.data["recipient_name"].as_string())
        .select_from(m.Student)
        .join(m.Person, m.Student.person_id == m.Person.id)
        .outerjoin(Document, and_(
            Document.school_id == school.id, Document.kind == "list_assignment",
            Document.origin == pin_key(row, m.Student.id),
        ))
        .where(m.Student.school_id == school.id, m.Person.school_id == school.id, eligible)
    )
    if term := normalized_name(q):
        query = query.where(or_(
            name_column(db).contains(term, autoescape=True),
            m.Student.number.icontains(term, autoescape=True),
            m.Student.imported_number.icontains(term, autoescape=True),
        ))
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    results = db.execute(query.order_by(m.Person.name, m.Student.id).offset((page - 1) * size).limit(size))
    return dict(page=page, size=size, total=total, items=[
        dict(student_id=ident, student_name=name, student_number=number,
             code=list_code(aid) if aid else "", recipient_name=recipient or "")
        for ident, name, number, aid, recipient in results
    ])


def internal_list(db, row, student, assigned, contacts):
    view = checklist(db, row, student.id, assigned=assigned, internal=True)
    return dict(view, student_id=student.id, guardians=contacts, **student_info(db, row, student, view["audience"]))


def student_lists(db, student, *, internal=False):
    pins = {
        doc.origin: doc for doc in db.scalars(select(Document).where(
            Document.school_id == student.school_id, Document.kind == "list_assignment",
            Document.data["student_id"].as_string() == student.id,
        ))
    }
    contacts = guardians(db, student) if internal else []
    result = []
    for row in docs(db, student.school_id, "list"):
        assigned = pins.get(pin_key(row, student.id))
        if not applicable(db, row, student.id, assigned):
            continue
        if internal:
            result.append(internal_list(db, row, student, assigned, contacts))
        else:
            result.append(checklist(db, row, student.id, assigned=assigned))
    return result


@router.get("/students/{student_id}/lists")
def internal(student_id: str, db: DB, school: Scope, user: Actor):
    require(user, "materials.receive")
    return student_lists(db, scoped(db, m.Student, student_id, school.id), internal=True)


@family.get("/supply-lists")
def portal(student_id: str, db: DB, user: Actor):
    return student_lists(db, own_student(db, user, student_id))


class ListIssue(Action):
    student_id: str
    list_id: str
    guardian_id: str | None = None
    recipient_name: str | None = Field(default=None, max_length=180)


@router.post("/list-issues")
def issue_list(data: ListIssue, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "materials.receive")

    def issue():
        row = document(db, school.id, "list", data.list_id)
        student = scoped(db, m.Student, data.student_id, school.id)
        assigned = assignment(db, row, student.id)
        if not applicable(db, row, student.id, assigned):
            fail(409, "Lista não aplicável ao aluno.")
        name = identified_name(db, student, data.guardian_id, data.recipient_name)
        assigned = assigned or pin(db, row, student.id)
        recipient = dict(recipient_id=data.guardian_id or "", recipient_name=name)
        record = add_doc(db, school.id, "list_issue", row.name, dict(
            list_id=row.id, student_id=student.id, assignment_id=assigned.id, author_id=user.id, **recipient
        ))
        assigned.data = dict(assigned.data, issue_id=record.id, **recipient)
        assigned.version += 1
        return dict(id=record.id, code=list_code(assigned.id))

    return execute(db, school, user, request, "list-issue", data, issue)


class ListScan(Input):
    code: str = Field(min_length=1, max_length=64)


@router.post("/list-scan")
def scan_list(data: ListScan, db: DB, school: Scope, user: Actor):
    require(user, "materials.receive")
    row, student, assigned = resolve_code(db, school.id, data.code)
    return internal_list(db, row, student, assigned, guardians(db, student))


class ReceiptItem(Input):
    product_id: str
    quantity: Qty


class ListReceipt(Action, ListScan):
    revision: str = Field(min_length=1, max_length=64)
    day: date
    guardian_id: str | None = None
    delivered_by: str | None = Field(default=None, max_length=180)
    items: list[ReceiptItem] = Field(min_length=1, max_length=500)


@router.post("/list-receipts")
def receive_list(data: ListReceipt, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "materials.receive")

    def receive():
        row, student, assigned = resolve_code(db, school.id, data.code)
        view = checklist(db, row, student.id, assigned=assigned, internal=True)
        if view["revision"] != data.revision:
            fail(409, "A lista mudou. Reabra a conferência antes de receber os materiais.")
        name = identified_name(db, student, data.guardian_id, data.delivered_by)
        remaining = {item["product_id"]: item for item in view["items"]}
        entries = []
        for line in data.items:
            item = remaining.pop(line.product_id, None)
            if not item:
                fail(422, "Material repetido ou fora da lista deste aluno.")
            quantity = units(line.quantity)
            if quantity > item["pending"]:
                fail(409, "Quantidade superior à pendência de " + item["description"] + ".")
            event = Receipt(
                key=data.key, list_id=row.id, student_id=student.id, product_id=line.product_id,
                quantity=line.quantity, kind="entrega", day=data.day, reason="Conferência da lista individual",
            )
            entries.append(delivery_event(row, user, event, item, event.model_dump(mode="json"), quantity))
        record = add_doc(db, school.id, "list_receipt", row.name, dict(
            list_id=row.id, student_id=student.id, assignment_id=assigned.id, author_id=user.id,
            day=data.day.isoformat(), guardian_id=data.guardian_id, delivered_by=name, received_by=user.name,
        ))
        for entry in entries:
            entry.data["receipt_id"] = record.id
        db.add_all(entries)
        return dict(id=record.id, code=view["code"])

    return execute(db, school, user, request, "list-receipt", data, receive)


@family.post("/supply-lists/{list_id}/prepare")
def prepare_list(student_id: str, list_id: str, db: DB, user: Actor, request: Request):
    # Matrículas posteriores à publicação precisam fixar a versão. Nenhum GET grava dados.
    student = own_student(db, user, student_id)
    lock(db, student.school_id)
    row = document(db, student.school_id, "list", list_id)
    assigned = assignment(db, row, student.id)
    if not applicable(db, row, student.id, assigned):
        fail(404, "Lista não disponível para este aluno.")
    if not assigned:
        assigned = pin(db, row, student.id)
        audit(db, request, user, "operations.list-prepare", assigned, student.school_id)
    return dict(id=row.id, code=list_code(assigned.id))


def print_list(db, student, list_id, pending, *, portal_user=None):
    row = document(db, student.school_id, "list", list_id)
    assigned = assignment(db, row, student.id)
    if not applicable(db, row, student.id, assigned):
        fail(404, "Lista não disponível para este aluno.")
    if not assigned:
        fail(409, "Prepare a via individual antes de imprimir.")
    view = checklist(db, row, student.id, assigned=assigned, internal=portal_user is None, for_print=True)
    # No portal, o titular só vê o próprio nome, nunca o de outra pessoa que retirou a lista.
    guardian_name = assigned.data.get("recipient_name", "")
    if portal_user is not None and assigned.data.get("recipient_id") != portal_user.person_id:
        guardian_name = ""
    content = supply_pdf(
        db, student.school_id, view, code=view["code"], pending_only=pending, guardian_name=guardian_name,
        **student_info(db, row, student, view["audience"]),
    )
    return Response(content, media_type="application/pdf", headers={
        "Content-Disposition": 'attachment; filename="lista-materiais.pdf"',
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    })


@router.get("/students/{student_id}/lists/{list_id}/print.pdf")
def internal_pdf(student_id: str, list_id: str, db: DB, school: Scope, user: Actor, pending: bool = False):
    require(user, "materials.receive")
    return print_list(db, scoped(db, m.Student, student_id, school.id), list_id, pending)


@family.get("/supply-lists/{list_id}/print.pdf")
def portal_pdf(student_id: str, list_id: str, db: DB, user: Actor, pending: bool = False):
    return print_list(db, own_student(db, user, student_id), list_id, pending, portal_user=user)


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
