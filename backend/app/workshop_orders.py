"""Seleção de turmas e alocação transacional das ocorrências de cada adesão."""

from datetime import date, timedelta
from decimal import Decimal

from fastapi import Request
from pydantic import Field
from sqlalchemy import or_, select

from . import models as m, workshop_schemas as s
from .common import audit, number
from .crm_bridge import InvoiceQueueInput, queue_invoice
from .crm_bridge_charge_contract import SETTLED_PAYMENT_STATES
from .crm_bridge_models import CRMBridgeExternalRequest
from .db import now
from .family_portal import guardian_student
from .portal_access import today
from .security import Actor, DB, Scope, check_version, fail, require, scoped, utc
from .workshop_change_requests import ANSWER, pending
from .workshop_catalog import ADMIN, fingerprint, item, lock, offer_view, published, router
from .workshop_models import ActivityBill, Catalog, Lesson, Registration, Seat


def effective(reg):
    if reg.status == "reservada" and reg.expires and utc(reg.expires) <= now():
        return "expirada"
    return reg.status


def result(reg):
    return dict(id=reg.id, protocol=reg.protocol, status=effective(reg), version=reg.version)


def live():
    return or_(
        Registration.status == "confirmada",
        (Registration.status == "reservada")
        & (Registration.expires.is_(None) | (Registration.expires > now())),
    )


def selection(db, view, ids, day, first):
    chosen = set(ids)
    if len(chosen) != len(ids):
        fail(422, "A mesma turma foi selecionada duas vezes.")
    chosen_groups, lessons, activities = {}, [], set()
    for rule in view["groups"]:
        selected = [g for g in rule["options"] if g["id"] in chosen]
        if not rule["minimum"] <= len(selected) <= rule["maximum"]:
            fail(422, "Confira o número de escolhas em " + rule["name"] + ".")
        for group in selected:
            if group["activity"] in activities:
                fail(422, "Selecione uma turma por atividade.")
            activities.add(group["activity"])
            chosen_groups[group["id"]] = dict(group, container=rule["container"])
            query = select(Lesson).where(Lesson.group_id == group["id"], Lesson.day >= first)
            if day:
                query = query.where(Lesson.day == day)
            targets = list(db.scalars(query.order_by(Lesson.day)))
            if not targets:
                fail(422, "Turma sem aula elegível para a seleção.")
            lessons.extend(targets)
    if chosen != chosen_groups.keys() or (view["kind"] == "diária") != bool(day):
        fail(422, "Seleção de turmas ou data incompatível com a oferta.")
    return chosen_groups, lessons


def identity(reg):
    if reg.student_id:
        return reg.student_id
    return fingerprint([reg.external[k].strip().casefold() for k in ("name", "birth_date", "contact")])


def slots(db, reg, lessons):
    """Confere todas as turmas antes de mudar o estado; lock da escola já adquirido."""
    dates = {l.day for l in lessons}
    groups = {
        g.id: g.config
        for g in db.scalars(select(Catalog).where(Catalog.id.in_({l.group_id for l in lessons})))
    }
    shared = {g["space_id"] for g in groups.values() if g.get("space_id")}
    occupied = db.execute(
        select(Lesson, Registration, Catalog)
        .select_from(Seat)
        .join(Lesson, Lesson.id == Seat.lesson_id)
        .join(Registration, Registration.id == Seat.registration_id)
        .join(Catalog, Catalog.id == Lesson.group_id)
        .where(
            Seat.school_id == reg.school_id,
            Lesson.day.in_(dates),
            Registration.id != reg.id,
            live(),
            or_(
                Registration.student_id == reg.student_id,
                Lesson.group_id.in_(groups),
                Catalog.config["space_id"].as_string().in_(shared),
            ),
        )
    ).all()
    counts, calendar, spaces = {}, {}, {}
    for lesson, other, group in occupied:
        student = identity(other)
        cfg = group.config
        counts[lesson.id] = counts.get(lesson.id, 0) + 1
        calendar.setdefault((lesson.day, student), []).append((cfg, False, other))
        if cfg["space_id"]:
            spaces.setdefault((lesson.day, cfg["space_id"]), []).append(
                (cfg["begin"], cfg["finish"], student)
            )
    enough = True
    for lesson in lessons:
        cfg = groups[lesson.group_id]
        container = reg.snapshot["selected"][lesson.group_id]["container"]
        student = identity(reg)
        for existing, enclosing, other in calendar.get((lesson.day, student), []):
            if cfg["activity_id"] == existing["activity_id"]:
                fail(409, "O participante já possui essa atividade no período.")
            if other and (
                not reg.snapshot["policy"]["combinable"] or not other.snapshot["policy"]["combinable"]
            ):
                fail(409, "Esta oferta não admite combinação no mesmo dia.")
            if cfg["begin"] < existing["finish"] and existing["begin"] < cfg["finish"]:
                nested = not other and (
                    (enclosing and existing["begin"] <= cfg["begin"] and existing["finish"] >= cfg["finish"])
                    or (
                        container
                        and cfg["begin"] <= existing["begin"]
                        and cfg["finish"] >= existing["finish"]
                    )
                )
                if not nested:
                    fail(409, "Conflito de horário entre atividades.")
        calendar.setdefault((lesson.day, student), []).append((cfg, container, None))
        if counts.get(lesson.id, 0) >= cfg.get("capacities", {}).get(lesson.day.isoformat(), cfg["capacity"]):
            enough = False
        if cfg["space_id"]:
            key = (lesson.day, cfg["space_id"])
            spaces.setdefault(key, []).append((cfg["begin"], cfg["finish"], student))
    limits = {}
    for (day, ident), intervals in spaces.items():
        if ident not in limits:
            limits[ident] = item(db, reg.school_id, "spaces", ident).config["capacity"]
        for start in {a for a, _, _ in intervals}:
            if len({p for a, b, p in intervals if a <= start < b}) > limits[ident]:
                return False
    return enough


def final_amount(reg, day):
    condition = reg.snapshot.get("condition")
    if (
        condition
        and condition["starts"] <= day.isoformat()
        and (not condition["ends"] or day.isoformat() <= condition["ends"])
    ):
        return condition["amount"]
    return reg.snapshot.get("approved_billing", {}).get("amount", reg.snapshot["amount"])


def paid(db, reg):
    if final_amount(reg, today()) == 0 and reg.snapshot.get("condition"):
        return True
    bills = list(db.scalars(select(ActivityBill.charge_id).where(ActivityBill.registration_id == reg.id)))
    if not bills:
        return False
    for ident in bills:
        if db.get(m.BankCharge, ident).status in (
            "received",
            "received_external",
            "confirmed",
            "paid",
            "settled",
        ):
            continue
        crm = db.scalar(select(CRMBridgeExternalRequest).where(CRMBridgeExternalRequest.charge_id == ident))
        receipt = (crm.receipt or {}) if crm else {}
        if (
            receipt.get("status") not in SETTLED_PAYMENT_STATES
            and receipt.get("reconciliation_status") != "reconciled"
        ):
            return False
    return True


def transition(db, reg, target, *, automatic=False):
    policy = reg.snapshot["policy"]
    if target == "espera" and not policy["waitlist"]:
        fail(409, "A oferta não utiliza lista de espera.")
    if target in ("confirmada", "reservada"):
        if target == "confirmada" and effective(reg) == "expirada":
            fail(409, "Revise a solicitação e faça nova reserva após o vencimento.")
        if target == "confirmada" and policy["require_paid"] and not paid(db, reg):
            fail(409, "A política exige recebimento confirmado.")
        lessons = list(
            db.scalars(select(Lesson).join(Seat).where(Seat.registration_id == reg.id, Lesson.day >= today()))
        )
        if not lessons:
            fail(409, "A inscrição não possui datas futuras.")
        if not slots(db, reg, lessons):
            if not automatic or not policy["waitlist"]:
                fail(409, "Não há vaga para toda a seleção.")
            target = "espera"
    reg.status = target
    reg.expires = (
        now() + timedelta(minutes=policy["hold_minutes"])
        if target == "reservada" and policy["hold_minutes"]
        else None
    )
    reg.version += 1


def eligible_age(birth, cfg):
    if cfg["age_min"] is None and cfg["age_max"] is None:
        return True
    ref = date.fromisoformat(cfg["age_date"]) if cfg["age_date"] else today()
    age = ref.year - birth.year - ((ref.month, ref.day) < (birth.month, birth.day)) if birth else -1
    return (cfg["age_min"] or 0) <= age <= (cfg["age_max"] if cfg["age_max"] is not None else 120)


def register(db, school_id, user, request, order, source):
    lock(db, school_id)
    actor = user.id if user else "external:" + fingerprint(order.external.contact.casefold())
    digest = fingerprint(order.model_dump(mode="json"))
    previous = db.scalar(
        select(Registration).where(
            Registration.school_id == school_id,
            Registration.actor_key == actor,
            Registration.client_key == str(order.client_key),
        )
    )
    if previous:
        if source != "gestor":
            published(db, order.campaign_id)
        if previous.fingerprint != digest:
            fail(409, "A chave de envio já identifica outro pedido.")
        return result(previous)
    offer = item(db, school_id, "offers", order.offer_id)
    cfg = offer.config
    view = offer_view(db, offer)
    campaign = None
    if order.campaign_id:
        campaign = item(db, school_id, "campaigns", order.campaign_id)
        if offer.id not in campaign.config["offers"]:
            fail(422, "Oferta fora desta campanha.")
    if source != "gestor":
        if not campaign:
            fail(404, "Selecione uma campanha publicada.")
        published(db, campaign.id)
    if order.revision != view["revision"]:
        fail(409, "As condições mudaram. Confira a oferta novamente.")
    if not cfg["starts"] <= today().isoformat() <= cfg["ends"] or (cfg["term"] and not order.accepted):
        fail(422, "Confira a vigência e o aceite do termo da oferta.")
    if order.external:
        if cfg["audience"] != "aberto" or order.student_id or order.guardian_id:
            fail(422, "Identificação externa incompatível com a oferta.")
        birth = order.external.birth_date
    else:
        student = scoped(db, m.Student, order.student_id, school_id)
        from .lifecycle_models import require_available

        require_available(db, student)
        require_available(db, scoped(db, m.Person, order.guardian_id, school_id))
        if student.status != "active":
            fail(422, "O aluno precisa estar ativo.")
        if not db.scalar(
            select(m.GuardianLink.id).where(
                m.GuardianLink.school_id == school_id,
                m.GuardianLink.student_id == student.id,
                m.GuardianLink.person_id == order.guardian_id,
                m.GuardianLink.legal.is_(True),
                m.GuardianLink.active.is_(True),
            )
        ):
            fail(422, "Selecione um responsável legal vinculado ao aluno.")
        birth = db.get(m.Person, student.person_id).birth_date
    if not eligible_age(birth, cfg):
        fail(422, "Idade incompatível ou data de nascimento ausente.")
    selected, lessons = selection(db, view, order.groups, order.day, today())
    reg = Registration(
        school_id=school_id,
        offer_id=offer.id,
        campaign_id=order.campaign_id,
        student_id=order.student_id,
        guardian_id=order.guardian_id,
        external=order.external.model_dump(mode="json") if order.external else None,
        protocol=number(db, school_id, "workshop", "AC-"),
        source=source,
        client_key=str(order.client_key),
        actor_key=actor,
        fingerprint=digest,
        status="solicitada",
        snapshot=dict(
            offer=view,
            policy=cfg,
            amount=(
                cfg["price"] * len(selected)
                if cfg["per_activity"] and cfg["price"] is not None
                else cfg["price"]
            ),
            selected=selected,
            day=order.day.isoformat() if order.day else None,
            campaign={k: campaign.config[k] for k in ("description", "poster", "poster_file")}
            if campaign
            else None,
            accepted=order.accepted,
            accepted_at=now().isoformat(),
        ),
    )
    if benefit := cfg.get("benefit"):
        reg.snapshot["condition"] = dict(
            benefit,
            amount=benefit["amount"] * (len(selected) if cfg["per_activity"] else 1),
            author_id=cfg["benefit_author"],
            at=cfg["benefit_approved_at"],
        )
    reg.snapshot.update(accepted_groups=list(selected), accepted_day=reg.snapshot["day"])
    for other in db.scalars(
        select(Registration).where(
            Registration.school_id == school_id,
            Registration.offer_id == offer.id,
            Registration.student_id == order.student_id,
            Registration.status != "cancelada",
        )
    ):
        if (
            effective(other) != "expirada"
            and identity(other) == identity(reg)
            and set(other.snapshot["selected"]) == set(selected)
            and other.snapshot["day"] == reg.snapshot["day"]
        ):
            fail(409, "Já existe uma inscrição para essa seleção.")
    db.add(reg)
    db.flush()
    for lesson in lessons:
        db.add(Seat(school_id=school_id, registration_id=reg.id, lesson_id=lesson.id))
    db.flush()
    target = cfg.get("external_on_submit", "solicitada") if source == "externo" else cfg["on_submit"]
    if target == "solicitada":
        slots(db, reg, lessons)  # valida conflitos mesmo quando a escola só coleta o pedido
    transition(db, reg, target, automatic=True)
    audit(db, request, user, "workshop.registered", reg, school_id, {"source": source, "status": reg.status})
    return result(reg)


@router.post(ADMIN + "/registrations", status_code=201)
def counter(order: s.Order, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "workshops.enroll")
    return register(db, school.id, user, request, order, "gestor")


@router.post("/family/students/{student_id}/workshops", status_code=201)
def online(student_id: str, order: s.Order, db: DB, user: Actor, request: Request):
    student = guardian_student(db, user, student_id)
    if order.student_id != student.id or order.guardian_id != user.person_id or order.external:
        fail(403, "Seleção de participante inválida.")
    return register(db, student.school_id, user, request, order, "online")


@router.post("/family/workshop-campaigns/{ident}/external", status_code=201)
def external(ident: str, order: s.Order, db: DB, request: Request):
    from .portal import rate_limit
    from .security import request_csrf

    request_csrf(request)
    view = published(db, ident)
    if not order.external or order.campaign_id != ident:
        fail(422, "Informe os dados do participante e do responsável.")
    rate_limit(db, request, "workshop-external", fingerprint([ident, order.external.contact.casefold()]), 12)
    return register(db, view["school_id"], None, request, order, "externo")


def flag_financial_review(db, reg, action):
    if db.scalar(select(ActivityBill.id).where(ActivityBill.registration_id == reg.id).limit(1)):
        reg.snapshot = dict(
            reg.snapshot,
            financial_review=dict(
                status="pendente",
                action=action,
                policy=reg.snapshot["policy"].get("settlement", "análise"),
                at=now().isoformat(),
            ),
        )


@router.post(ADMIN + "/registrations/{ident}/decision")
def decide(ident: str, data: s.Decision, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "workshops.enroll")
    lock(db, school.id)
    reg = scoped(db, Registration, ident, school.id)
    check_version(reg, data.version)
    if data.request_id:
        pending(db, reg, data.request_id, "cancelamento")
        if data.status != "cancelada":
            fail(422, "Aprovar o cancelamento exige cancelar a inscrição.")
    if reg.status == "cancelada" or (
        reg.status == "confirmada" and data.status not in ("confirmada", "cancelada")
    ):
        fail(409, "Transição indisponível para a situação atual.")
    transition(db, reg, data.status)
    if data.status == "cancelada":
        flag_financial_review(db, reg, "cancelamento")
    audit(
        db, request, user, "workshop.decision", reg, school.id, {"status": data.status, "reason": data.reason}
    )
    if data.request_id:
        audit(db, request, user, ANSWER, reg, school.id, {"request_id": data.request_id, "status": "aprovada"})
    return result(reg)


class Transfer(s.Input):
    request_id: s.Id | None = None
    groups: list[s.Id] = Field(min_length=1, max_length=100)
    day: date | None = None
    version: int
    reason: str = Field(min_length=1, max_length=500)


@router.post(ADMIN + "/registrations/{ident}/transfer")
def transfer(ident: str, data: Transfer, db: DB, school: Scope, user: Actor, request: Request):
    from .workshop_models import Attendance

    require(user, "workshops.enroll")
    lock(db, school.id)
    reg = scoped(db, Registration, ident, school.id)
    check_version(reg, data.version)
    if data.request_id:
        pending(db, reg, data.request_id, "troca")
        if set(data.groups) == set(reg.snapshot["selected"]) and (data.day.isoformat() if data.day else None) == reg.snapshot["day"]:
            fail(422, "Selecione a nova turma ou data para atender à troca.")
    if effective(reg) not in ("confirmada", "reservada"):
        fail(409, "A troca exige inscrição confirmada ou reservada.")
    original = reg.snapshot
    selected, lessons = selection(db, original["offer"], data.groups, data.day, today())
    if original["policy"]["per_activity"] and len(selected) != len(original["selected"]):
        fail(409, "A troca deve manter a quantidade contratada de oficinas avulsas.")
    reg.snapshot = dict(original, selected=selected, day=data.day.isoformat() if data.day else None)
    if not slots(db, reg, lessons):
        fail(409, "Não há vaga no destino. A vaga de origem está preservada.")
    old = {
        x.lesson_id: x
        for x in db.scalars(
            select(Seat).join(Lesson).where(Seat.registration_id == reg.id, Lesson.day >= today())
        )
    }
    target = {l.id for l in lessons}
    for key in old.keys() - target:
        if db.scalar(
            select(Attendance.id).where(Attendance.lesson_id == key, Attendance.registration_id == reg.id)
        ):
            fail(409, "Há chamada registrada em uma das aulas afetadas.")
        db.delete(old[key])
    for key in target - old.keys():
        db.add(Seat(school_id=school.id, registration_id=reg.id, lesson_id=key))
    flag_financial_review(db, reg, "troca")
    reg.version += 1
    audit(
        db,
        request,
        user,
        "workshop.transferred",
        reg,
        school.id,
        {"from": list(original["selected"]), "to": data.groups, "reason": data.reason},
    )
    if data.request_id:
        audit(db, request, user, ANSWER, reg, school.id, {"request_id": data.request_id, "status": "aprovada"})
    return result(reg)


class Decline(s.Input):
    version: int
    reason: str = Field(min_length=1, max_length=500)


@router.post(ADMIN + "/registrations/{ident}/requests/{request_id}/decline")
def decline_change(ident: str, request_id: str, data: Decline, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "workshops.enroll")
    lock(db, school.id)
    reg = scoped(db, Registration, ident, school.id)
    check_version(reg, data.version)
    pending(db, reg, request_id)
    reg.version += 1
    audit(db, request, user, ANSWER, reg, school.id,
          {"request_id": request_id, "status": "indeferida", "reason": data.reason})
    return result(reg)


@router.post(ADMIN + "/registrations/{ident}/invoice", status_code=202)
def invoice(ident: str, data: s.Bill, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "banking.write")
    require(user, "workshops.bill")
    lock(db, school.id)
    reg = scoped(db, Registration, ident, school.id)
    cfg = reg.snapshot["policy"]
    if (cfg["billing"] != "crm" and not reg.snapshot.get("approved_billing")) or effective(reg) not in (
        "solicitada",
        "reservada",
        "confirmada",
    ):
        fail(409, "A política ou a situação da adesão não permite emissão.")
    period = data.due.strftime("%Y-%m") if cfg["frequency"] == "mensal" else reg.snapshot["day"] or "única"
    bill = db.scalar(
        select(ActivityBill).where(ActivityBill.registration_id == reg.id, ActivityBill.period == period)
    )
    if bill and db.get(m.BankCharge, bill.charge_id).due_on != data.due:
        fail(409, "Já existe título para esta competência com outro vencimento.")
    if not bill:
        if reg.snapshot.get("financial_review", {}).get("status") == "pendente":
            fail(409, "Conclua a revisão financeira da troca antes de faturar novamente.")
        amount = final_amount(reg, data.due)
        if amount == 0:
            fail(409, "A condição aprovada dispensa a emissão nesta competência.")
        if cfg.get("issue_stage", "solicitada") == "confirmada" and reg.status != "confirmada":
            fail(409, "Esta oferta só permite faturar depois da confirmação.")
        if cfg.get("issue_stage") == "reservada" and reg.status not in ("reservada", "confirmada"):
            fail(409, "Reserve a vaga antes de faturar esta oferta.")
        person = db.get(m.Person, reg.guardian_id) if reg.guardian_id else None
        payer = {
            "name": person.name if person else reg.external["guardian"],
            "person_id": reg.guardian_id,
            "private_payer": True,
        }
        charge = m.BankCharge(
            school_id=school.id,
            collection_mode="manual",
            payer_snapshot=payer,
            description=reg.snapshot["offer"]["name"] + " · " + reg.protocol,
            amount=Decimal(amount) / 100,
            due_on=data.due,
            billing_type="MANUAL",
            external_reference="workshop:" + reg.id + ":" + period,
            client_key=reg.id + ":" + period,
            status="pending",
            created_by=user.id,
        )
        db.add(charge)
        db.flush()
        bill = ActivityBill(school_id=school.id, registration_id=reg.id, period=period, charge_id=charge.id)
        db.add(bill)
        db.flush()
    audit(
        db,
        request,
        user,
        "workshop.invoice_requested",
        reg,
        school.id,
        {"period": period, "charge_id": bill.charge_id},
    )
    return queue_invoice(
        InvoiceQueueInput(
            connection_id=data.connection_id, charge_id=bill.charge_id, client_id=data.client_id
        ),
        db,
        user,
        school,
        request,
    )


class Condition(s.Benefit):
    version: int


@router.post(ADMIN + "/registrations/{ident}/condition")
def condition(ident: str, data: Condition, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "workshops.bill")
    require(user, "banking.write")
    lock(db, school.id)
    reg = scoped(db, Registration, ident, school.id)
    check_version(reg, data.version)
    cfg = reg.snapshot["policy"]
    if (
        (cfg["billing"] != "crm" and not reg.snapshot.get("approved_billing"))
        or data.amount > reg.snapshot.get("approved_billing", {}).get("amount", reg.snapshot["amount"])
        or (data.ends and data.ends < data.starts)
        or (data.kind in ("isenção", "gratuidade") and data.amount)
    ):
        fail(422, "Confira o valor, vigência e política da condição aprovada.")
    approved = dict(
        data.model_dump(mode="json", exclude={"version"}), author_id=user.id, at=now().isoformat()
    )
    reg.snapshot = dict(reg.snapshot, condition=approved)
    reg.version += 1
    audit(db, request, user, "workshop.condition_approved", reg, school.id, approved)
    return result(reg)


class BillingApproval(s.Input):
    amount: int = Field(gt=0, le=9999999999)
    version: int
    reason: str = Field(min_length=1, max_length=500)


@router.post(ADMIN + "/registrations/{ident}/approve-billing")
def approve_billing(ident: str, data: BillingApproval, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "banking.write")
    require(user, "workshops.bill")
    lock(db, school.id)
    reg = scoped(db, Registration, ident, school.id)
    check_version(reg, data.version)
    if (
        reg.status == "cancelada"
        or reg.snapshot["policy"]["billing"] == "crm"
        or reg.snapshot.get("approved_billing")
    ):
        fail(409, "A adesão não admite nova autorização de faturamento.")
    approval = dict(data.model_dump(exclude={"version"}), author_id=user.id, at=now().isoformat())
    reg.snapshot = dict(reg.snapshot, approved_billing=approval)
    reg.version += 1
    audit(db, request, user, "workshop.billing_approved", reg, school.id, approval)
    return result(reg)


class Settlement(s.Input):
    version: int
    amount: int = Field(ge=0, le=9999999999)
    reference: str = Field(min_length=1, max_length=160)
    reason: str = Field(min_length=1, max_length=500)


@router.post(ADMIN + "/registrations/{ident}/settlement")
def settle(ident: str, data: Settlement, db: DB, school: Scope, user: Actor, request: Request):
    require(user, "banking.write")
    require(user, "workshops.bill")
    lock(db, school.id)
    reg = scoped(db, Registration, ident, school.id)
    check_version(reg, data.version)
    review = reg.snapshot.get("financial_review", {})
    if review.get("status") != "pendente":
        fail(409, "Não há acerto pendente para esta adesão.")
    resolution = dict(
        review,
        **data.model_dump(exclude={"version"}),
        status="concluída",
        author_id=user.id,
        resolved_at=now().isoformat(),
    )
    reg.snapshot = dict(reg.snapshot, financial_review=resolution)
    reg.version += 1
    audit(db, request, user, "workshop.settlement_reviewed", reg, school.id, resolution)
    return result(reg)
