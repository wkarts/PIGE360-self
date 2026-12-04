"""Superfícies da Secretaria, da família e do instrutor de atividades."""

from datetime import date
from decimal import Decimal
from typing import Literal
from fastapi import Request
from pydantic import Field
from sqlalchemy import func, select
from . import models as m, workshop_schemas as s
from .access_security import permissions_for
from .common import audit, output
from .crm_bridge_models import CRMBridgeConnection
from .family_portal import guardian_student, may_finance, own_student
from .portal_access import today
from .profiles import allowed_school
from .security import Actor, DB, Scope, fail, require, scoped
from .workshop_catalog import ADMIN, item, lock, offer_view, public_url, published, router, rows
from .workshop_models import ActivityBill, Attendance, Catalog, Instructor, Lesson, Registration, Seat
from .workshop_change_requests import public_movements, requests_by_registration
from .workshop_orders import effective, eligible_age, live, result


def registrations_view(db, reg, financial=False, requests=None, *, family=False):
    snap = reg.snapshot
    view = dict(
        result(reg),
        name=snap["offer"]["name"],
        source=reg.source,
        groups=list(snap["selected"]),
        selected=[g["name"] for g in snap["selected"].values()],
        term=snap["offer"]["term"],
        accepted=snap["accepted"],
        expires=reg.expires,
        day=snap["day"],
        offer_id=reg.offer_id,
        campaign_id=reg.campaign_id,
        changes=snap["policy"]["changes"],
        created_at=reg.created_at,
    )
    view["requests"] = requests or []
    if financial:
        approved = snap.get("approved_billing")
        view.update(
            condition={
                k: v for k, v in snap["condition"].items() if k in ("kind", "starts", "ends", "amount")
            }
            if snap.get("condition")
            else None,
            billing="crm" if approved else snap["policy"]["billing"],
            approved_billing=approved["amount"] if approved else None,
            financial_review=({key: value for key, value in snap["financial_review"].items()
                               if key in ("action", "policy", "status")}
                              if family and snap.get("financial_review") else snap.get("financial_review")),
        )
        view.update(
            price=snap["amount"] if snap["offer"]["price"] is not None else None,
            frequency=snap["offer"]["frequency"],
            bills=[
                dict(period=b.period, amount=c.amount, due=c.due_on, status=c.status)
                for b, c in db.execute(
                    select(ActivityBill, m.BankCharge)
                    .join(m.BankCharge)
                    .where(ActivityBill.registration_id == reg.id)
                )
            ],
        )
    return view


def participant(db, reg):
    if reg.external:
        return reg.external["name"]
    return db.scalar(
        select(m.Person.name)
        .join(m.Student, m.Student.person_id == m.Person.id)
        .where(m.Student.id == reg.student_id)
    )


def assignments(db, group_id, day):
    return list(
        db.scalars(
            select(Instructor).where(
                Instructor.group_id == group_id,
                Instructor.starts <= day,
                Instructor.ends.is_(None) | (Instructor.ends >= day),
            )
        )
    )


def lesson_views(db, lessons):
    group_ids = {lesson.group_id for lesson in lessons}
    if not group_ids:
        return {}
    groups = {g.id: g for g in db.scalars(select(Catalog).where(Catalog.id.in_(group_ids)))}
    staff = {}
    for assignment, name in db.execute(
        select(Instructor, m.Person.name)
        .join(m.Person, m.Person.id == Instructor.person_id)
        .where(Instructor.group_id.in_(group_ids))
        .order_by(Instructor.starts)
    ):
        staff.setdefault(assignment.group_id, []).append((assignment, name))
    views = {}
    for lesson in lessons:
        group = groups[lesson.group_id]
        views[lesson.id] = dict(
            id=lesson.id,
            group_id=group.id,
            name=group.name,
            day=lesson.day,
            **{k: group.config[k] for k in ("begin", "finish", "location", "notice")},
            instructors=[
                name
                for a, name in staff.get(group.id, [])
                if a.starts <= lesson.day and (not a.ends or a.ends >= lesson.day)
            ],
        )
    return views


def agenda(db, school_id, first, last, person_id=None):
    if last < first or (last - first).days > 92:
        fail(422, "Selecione até 93 dias por consulta.")
    query = select(Lesson).where(Lesson.school_id == school_id, Lesson.day.between(first, last))
    if person_id:
        query = query.where(
            select(Instructor.id)
            .where(
                Instructor.group_id == Lesson.group_id,
                Instructor.person_id == person_id,
                Instructor.starts <= Lesson.day,
                Instructor.ends.is_(None) | (Instructor.ends >= Lesson.day),
            )
            .exists()
        )
    lessons = list(db.scalars(query.order_by(Lesson.day, Lesson.group_id)))
    views = lesson_views(db, lessons)
    if not views:
        return []
    occupancy = {
        ident: (confirmed, occupied)
        for ident, confirmed, occupied in db.execute(
            select(
                Seat.lesson_id,
                func.count().filter(Registration.status == "confirmada"),
                func.count().filter(live()),
            )
            .join(Registration)
            .where(Seat.lesson_id.in_(views))
            .group_by(Seat.lesson_id)
        )
    }
    marked = dict(
        db.execute(
            select(Attendance.lesson_id, func.count())
            .where(Attendance.lesson_id.in_(views))
            .group_by(Attendance.lesson_id)
        ).all()
    )
    configs = {
        g.id: g.config
        for g in db.scalars(select(Catalog).where(Catalog.id.in_({l.group_id for l in lessons})))
    }
    for ident, info in views.items():
        cfg = configs[info["group_id"]]
        info["confirmed"], info["occupied"] = occupancy.get(ident, (0, 0))
        info["capacity"] = cfg.get("capacities", {}).get(info["day"].isoformat(), cfg["capacity"])
        info["marked"] = marked.get(ident, 0)
    return list(views.values())


@router.get(ADMIN + "/catalog")
def catalog(db: DB, school: Scope, user: Actor):
    require(user, "workshops.read")
    records = []
    for obj in rows(db, Catalog, school.id):
        record = output(obj)
        if obj.kind == "offers":
            record["offer"] = offer_view(db, obj)
            if "banking.read" not in permissions_for(user, db, school.id):
                record["config"] = {
                    k: v
                    for k, v in record["config"].items()
                    if k not in ("benefit", "benefit_author", "benefit_approved_at")
                }
        if obj.kind == "campaigns" and obj.state == "published":
            record["url"] = public_url(obj.id)
        records.append(record)
    return dict(
        items=records,
        instructors=[
            dict(output(i), name=db.get(m.Person, i.person_id).name) for i in rows(db, Instructor, school.id)
        ],
        permissions=sorted(permissions_for(user, db, school.id)),
        crm=db.scalar(
            select(CRMBridgeConnection.id).where(
                CRMBridgeConnection.school_id == school.id, CRMBridgeConnection.enabled.is_(True)
            )
        )
        if "banking.write" in permissions_for(user, db, school.id)
        else None,
    )


@router.get(ADMIN + "/registrations")
def registrations(
    db: DB,
    school: Scope,
    user: Actor,
    offer_id: str = "",
    campaign_id: str = "",
    group_id: str = "",
    day: date | None = None,
    status: str = "",
):
    if not permissions_for(user, db, school.id).intersection({"workshops.enroll", "workshops.bill"}):
        fail(403, "Sem acesso às adesões da escola.")
    query = select(Registration).where(Registration.school_id == school.id)
    if offer_id:
        query = query.where(Registration.offer_id == offer_id)
    if campaign_id:
        query = query.where(Registration.campaign_id == campaign_id)
    if group_id or day:
        matches = select(Seat.registration_id).join(Lesson)
        if group_id:
            matches = matches.where(Lesson.group_id == group_id)
        if day:
            matches = matches.where(Lesson.day == day)
        query = query.where(Registration.id.in_(matches))
    regs = [r for r in db.scalars(query.order_by(Registration.created_at.desc())) if not status or status == effective(r)]
    requests = requests_by_registration(db, school.id, [r.id for r in regs])
    financial = "banking.read" in permissions_for(user, db, school.id)
    return [
        dict(
            registrations_view(db, r, financial, requests.get(r.id)),
            student=participant(db, r),
        )
        for r in regs
    ]


@router.get(ADMIN + "/agenda")
def manager_agenda(first: date, last: date, db: DB, school: Scope, user: Actor):
    require(user, "workshops.read")
    return agenda(db, school.id, first, last)


def teacher(db, user, school_id):
    allowed_school(db, user, school_id)
    require(user, "workshops.teach")
    person = db.get(m.Person, user.person_id) if user.person_id else None
    if (
        user.role not in ("teacher", "instructor")
        or not person
        or not person.active
        or person.school_id != school_id
    ):
        fail(403, "É necessário um vínculo de instrutor nesta escola.")
    return person.id


TEACHER = "/teacher/schools/{school_id}/workshops"


@router.get(TEACHER + "/agenda")
def teacher_agenda(first: date, last: date, school_id: str, db: DB, user: Actor):
    return agenda(db, school_id, first, last, teacher(db, user, school_id))


def teacher_lesson(db, user, school_id, ident):
    person = teacher(db, user, school_id)
    lesson = scoped(db, Lesson, ident, school_id)
    if person not in {i.person_id for i in assignments(db, lesson.group_id, lesson.day)}:
        fail(403, "A aula está fora da vigência do seu vínculo.")
    return lesson


def roster(db, lesson):
    result = []
    events = {}
    for ident, at, details, name in db.execute(
        select(Attendance.id, m.AuditEvent.created_at, m.AuditEvent.details, m.User.name)
        .join(
            m.AuditEvent,
            (m.AuditEvent.entity_id == Attendance.id) & (m.AuditEvent.action == "workshop.attendance"),
        )
        .join(m.User, m.User.id == m.AuditEvent.actor_id)
        .where(Attendance.lesson_id == lesson.id, m.AuditEvent.school_id == lesson.school_id)
        .order_by(m.AuditEvent.created_at)
    ):
        events.setdefault(ident, []).append(
            dict(at=at, author=name, mark=details["after"]["mark"], note=details["after"]["note"])
        )
    records = db.execute(
        select(Registration, Attendance)
        .select_from(Seat)
        .join(Registration, Registration.id == Seat.registration_id)
        .outerjoin(
            Attendance,
            (Attendance.lesson_id == Seat.lesson_id) & (Attendance.registration_id == Registration.id),
        )
        .where(
            Seat.lesson_id == lesson.id, (Registration.status == "confirmada") | Attendance.id.is_not(None)
        )
    )
    for reg, mark in records:
        result.append(
            dict(
                registration_id=reg.id,
                history=events.get(mark.id, []) if mark else [],
                editable=reg.status == "confirmada",
                name=participant(db, reg),
                mark=mark.mark if mark else "",
                version=mark.version if mark else 0,
                note=mark.note if mark else "",
                arrived=mark.arrived if mark else "",
                departed=mark.departed if mark else "",
            )
        )
    return sorted(result, key=lambda r: r["name"].casefold())


@router.get(TEACHER + "/lessons/{ident}")
def teacher_roster(ident: str, school_id: str, db: DB, user: Actor):
    return roster(db, teacher_lesson(db, user, school_id, ident))


@router.get(ADMIN + "/lessons/{ident}")
def manager_roster(ident: str, db: DB, school: Scope, user: Actor):
    require(user, "workshops.read")
    return roster(db, scoped(db, Lesson, ident, school.id))


def mark(db, user, request, lesson, data):
    reg = scoped(db, Registration, data.registration_id, lesson.school_id)
    if reg.status != "confirmada" or not db.scalar(
        select(Seat.id).where(Seat.registration_id == reg.id, Seat.lesson_id == lesson.id)
    ):
        fail(409, "Participante fora da lista desta aula.")
    if data.departed and (not data.arrived or data.departed < data.arrived):
        fail(422, "Confira os horários de entrada e saída.")
    row = db.scalar(
        select(Attendance).where(Attendance.registration_id == reg.id, Attendance.lesson_id == lesson.id)
    )
    if (row.version if row else 0) != data.version:
        fail(409, "Chamada alterada. Atualize antes de registrar.")
    previous = output(row) if row else {}
    if not row:
        row = Attendance(school_id=lesson.school_id, registration_id=reg.id, lesson_id=lesson.id)
        db.add(row)
    else:
        row.version += 1
    row.author_id = user.id
    for k in ("mark", "note", "arrived", "departed"):
        setattr(row, k, getattr(data, k))
    db.flush()
    audit(
        db,
        request,
        user,
        "workshop.attendance",
        row,
        lesson.school_id,
        {"before": previous, "after": output(row)},
    )
    return dict(version=row.version)


@router.put(TEACHER + "/lessons/{ident}")
def teacher_mark(ident: str, school_id: str, data: s.Mark, db: DB, user: Actor, request: Request):
    lock(db, school_id)
    return mark(db, user, request, teacher_lesson(db, user, school_id, ident), data)


@router.put(ADMIN + "/lessons/{ident}")
def manager_mark(ident: str, data: s.Mark, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "workshops.enroll")
    lock(db, school.id)
    return mark(db, user, request, scoped(db, Lesson, ident, school.id), data)


@router.get("/family/students/{student_id}/workshops")
def family(student_id: str, db: DB, user: Actor):
    student = own_student(db, user, student_id)
    guardian = user.role == "guardian"
    finance = may_finance(db, user, student)
    regs = list(
        db.scalars(
            select(Registration).where(
                Registration.student_id == student.id, Registration.school_id == student.school_id
            )
        )
    )
    requests = requests_by_registration(db, student.school_id, [r.id for r in regs]) if guardian else {}
    movements = public_movements(db, student.school_id, [r.id for r in regs]) if guardian else {}
    entries = [
        dict(registrations_view(db, r, finance, requests.get(r.id), family=True), movements=movements.get(r.id, []))
        for r in regs
    ] if guardian else []
    visible = db.execute(
        select(Lesson, Attendance)
        .select_from(Seat)
        .join(Registration, Registration.id == Seat.registration_id)
        .join(Lesson, Lesson.id == Seat.lesson_id)
        .outerjoin(
            Attendance,
            (Attendance.lesson_id == Seat.lesson_id) & (Attendance.registration_id == Seat.registration_id),
        )
        .where(
            Seat.registration_id.in_([r.id for r in regs]),
            (Registration.status == "confirmada") | Attendance.id.is_not(None),
        )
    ).all()
    views = lesson_views(db, [lesson for lesson, _ in visible])
    lessons = [
        dict(
            views[lesson.id],
            presence=attendance.mark if attendance else "",
            note=attendance.note if attendance else "",
        )
        for lesson, attendance in visible
    ]
    return dict(
        registrations=entries,
        agenda=sorted(lessons, key=lambda x: (x["day"], x["begin"])),
        guardian_id=user.person_id if guardian else None,
    )


class Change(s.Input):
    action: Literal["troca", "cancelamento"]
    reason: str = Field(min_length=1, max_length=500)


@router.post("/family/students/{student_id}/workshops/{ident}/change")
def request_change(student_id: str, ident: str, data: Change, db: DB, user: Actor, request: Request):
    student = guardian_student(db, user, student_id)
    lock(db, student.school_id)
    reg = scoped(db, Registration, ident, student.school_id)
    if reg.student_id != student.id or not reg.snapshot["policy"]["changes"] or reg.status == "cancelada":
        fail(403, "Solicitação indisponível.")
    audit(db, request, user, "workshop.change_requested", reg, student.school_id, data.model_dump())
    return result(reg)


@router.get(ADMIN + "/registrations/{ident}/history")
def history(ident: str, db: DB, school: Scope, user: Actor):
    require(user, "workshops.enroll")
    reg = scoped(db, Registration, ident, school.id)
    private_actions = (
        ()
        if "banking.read" in permissions_for(user, db, school.id)
        else (
            "workshop.condition_approved",
            "workshop.invoice_requested",
            "workshop.billing_approved",
            "workshop.settlement_reviewed",
        )
    )
    return [
        dict(
            action=e.action,
            at=e.created_at,
            details=e.details,
            actor=db.get(m.User, e.actor_id).name if e.actor_id else "",
        )
        for e in db.scalars(
            select(m.AuditEvent)
            .where(
                m.AuditEvent.school_id == school.id,
                m.AuditEvent.entity_type == reg.__tablename__,
                m.AuditEvent.entity_id == reg.id,
                m.AuditEvent.action.not_in(private_actions),
            )
            .order_by(m.AuditEvent.created_at)
        )
    ]


@router.get("/family/students/{student_id}/workshops/campaigns/{ident}")
def family_campaign(student_id: str, ident: str, db: DB, user: Actor):
    student = own_student(db, user, student_id)
    item(db, student.school_id, "campaigns", ident)
    view = published(db, ident)
    birth = db.get(m.Person, student.person_id).birth_date
    view["offers"] = [
        o
        for o in view["offers"]
        if o["starts"] <= today().isoformat() <= o["ends"] and eligible_age(birth, o)
    ]
    return view


def receipt(db, reg, user, request, financial):
    from fastapi.responses import Response
    from .school_reports import format_value, render_table

    snap = reg.snapshot
    offer = snap["offer"]
    names = {g["id"]: g["name"] for rule in offer["groups"] for g in rule["options"]}
    fields = [
        ("Protocolo", reg.protocol),
        ("Participante", participant(db, reg)),
        ("Oferta", offer["name"]),
        ("Situação atual", effective(reg)),
        ("Recebido em", format_value(reg.created_at, "date")),
        ("Turmas no aceite", ", ".join(names[i] for i in snap["accepted_groups"])),
        ("Turmas atuais", ", ".join(g["name"] for g in snap["selected"].values())),
    ]
    if snap["accepted_day"]:
        fields.append(("Data solicitada", format_value(snap["accepted_day"], "date")))
    if financial and offer["price"] is not None:
        fields.append(
            (
                "Valor informado",
                format_value(Decimal(snap["amount"]) / 100, "currency") + " · " + offer["frequency"],
            )
        )
    sections = [dict(title="Adesão", fields=fields)]
    if offer["term"]:
        sections.append(dict(title="Termo aceito", text=offer["term"]))
    pdf = render_table(
        db.get(m.School, reg.school_id),
        "Comprovante de inscrição",
        [],
        [],
        db=db,
        sections=sections,
        issuer=user.name,
        module="Atividades Complementares",
    )
    audit(db, request, user, "workshop.receipt_downloaded", reg, reg.school_id)
    return Response(
        pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{reg.protocol}.pdf"'},
    )


@router.get(ADMIN + "/registrations/{ident}/receipt")
def manager_receipt(ident: str, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "workshops.enroll")
    return receipt(
        db,
        scoped(db, Registration, ident, school.id),
        user,
        request,
        "banking.read" in permissions_for(user, db, school.id),
    )


@router.get("/family/students/{student_id}/workshops/{ident}/receipt")
def family_receipt(student_id: str, ident: str, db: DB, user: Actor, request: Request):
    student = guardian_student(db, user, student_id)
    reg = scoped(db, Registration, ident, student.school_id)
    if reg.student_id != student.id:
        fail(404, "Inscrição indisponível.")
    return receipt(db, reg, user, request, may_finance(db, user, student))
