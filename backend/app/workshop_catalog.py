"""Catálogo por escola, calendário real e aprovação explícita da página pública."""

import hashlib
import io
import json
from datetime import UTC, date, datetime, timedelta
from typing import Literal

import qrcode
from fastapi import APIRouter, Request, UploadFile
from fastapi.responses import Response
from pydantic import ValidationError
from sqlalchemy import func, select, text

from . import models as m, workshop_schemas as s
from .common import audit, output
from .config import settings
from .portal_access import today
from .security import Actor, DB, Scope, check_version, fail, lock_school, require, scoped
from .workshop_models import Catalog, Instructor, Lesson, Seat, Attendance, Registration

router = APIRouter(prefix="/api/v1")
ADMIN = "/schools/{school_id}/workshops"
TYPES = {
    "programs": s.Named,
    "types": s.Named,
    "activities": s.Activity,
    "spaces": s.Space,
    "groups": s.Group,
    "offers": s.Offer,
    "campaigns": s.Campaign,
}


def lock(db, school_id):
    # SQLite ignora FOR UPDATE. O primeiro comando de escrita serializa a decisão
    # antes de ler lotação, versões ou chaves de idempotência.
    if db.get_bind().dialect.name == "sqlite":
        db.execute(text("UPDATE workshop_catalog SET version=version WHERE 0"))
    lock_school(db, school_id)


def item(db, school_id, kind, ident):
    row = scoped(db, Catalog, ident, school_id)
    if row.kind != kind:
        fail(422, "Tipo de cadastro incompatível.")
    return row


def rows(db, model, school_id):
    return db.scalars(select(model).where(model.school_id == school_id).order_by(model.created_at))


def fingerprint(data):
    return hashlib.sha256(json.dumps(data, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def days(group):
    first, last = group.starts, group.ends
    result = set(group.extra)
    for offset in range((last - first).days + 1):
        day = first + timedelta(days=offset)
        if day.weekday() in group.weekdays:
            result.add(day)
    return sorted(result.difference(group.excluded))


def form(db, school_id, kind, payload):
    if kind not in TYPES:
        fail(404, "Cadastro desconhecido.")
    try:
        data = TYPES[kind].model_validate(payload)
    except ValidationError as exc:
        fail(422, " · ".join(".".join(map(str, e["loc"])) + " " + e["msg"] for e in exc.errors()))
    refs = {
        "activities": [("types", "type_id"), ("programs", "program_id")],
        "groups": [("activities", "activity_id"), ("spaces", "space_id")],
    }
    for target, field in refs.get(kind, []):
        if ident := getattr(data, field):
            item(db, school_id, target, ident)
    if kind == "offers":
        for choice in data.groups:
            activities = {
                item(db, school_id, "groups", ident).config["activity_id"] for ident in choice.groups
            }
            if choice.minimum > len(activities):
                fail(422, "Número de atividades distintas insuficiente para este grupo.")
    if kind == "campaigns":
        if (
            data.poster_file
            and scoped(db, m.FileRecord, data.poster_file, school_id).file_kind != "workshop_poster"
        ):
            fail(422, "Arquivo incompatível com o cartaz de campanha.")
        for ident in data.offers:
            item(db, school_id, "offers", ident)
    return data


def save(db, school, user, request, kind, payload, ident=None):
    require(user, "workshops.manage")
    lock(db, school.id)
    data = form(db, school.id, kind, payload)
    row = item(db, school.id, kind, ident) if ident else Catalog(school_id=school.id, kind=kind)
    if ident:
        check_version(row, data.version)
        if row.state == "published":
            fail(409, "Pause a campanha antes de editar.")
    duplicate = db.scalar(
        select(Catalog.id).where(
            Catalog.school_id == school.id,
            Catalog.kind == kind,
            Catalog.name == data.name,
            Catalog.id != (ident or ""),
        )
    )
    if duplicate:
        fail(409, "Já existe um cadastro com esse nome.")
    config = data.model_dump(mode="json", exclude={"version", "name"})
    if kind == "offers":
        old = row.config if ident else {}
        if ident and "benefit" not in payload:
            config["benefit"] = old.get("benefit")
        if old.get("benefit") != config.get("benefit"):
            require(user, "banking.write")
            require(user, "workshops.bill")
            if config.get("benefit"):
                config["benefit_author"] = user.id
                config["benefit_approved_at"] = datetime.now(UTC).isoformat()
        elif config.get("benefit"):
            config.update(
                benefit_author=old["benefit_author"], benefit_approved_at=old["benefit_approved_at"]
            )
    if ident and kind in ("groups", "spaces") and row.config != config:
        from .workshop_orders import identity, live

        occupied = (
            select(Lesson, Registration, Catalog)
            .select_from(Seat)
            .join(Lesson, Lesson.id == Seat.lesson_id)
            .join(Registration, Registration.id == Seat.registration_id)
            .join(Catalog, Catalog.id == Lesson.group_id)
            .where(Seat.school_id == school.id, Lesson.day >= today(), live())
        )
        if kind == "groups":
            used = db.scalar(select(Seat.id).join(Lesson).where(Lesson.group_id == ident).limit(1))
            if used and any(
                row.config[k] != config[k] for k in config if k not in ("notice", "capacity", "capacities")
            ):
                fail(409, "Há inscrições nesta agenda. Crie outra turma para mudar o calendário.")
            counts = (
                occupied.with_only_columns(Lesson.day, func.count())
                .where(Lesson.group_id == ident)
                .group_by(Lesson.day)
            )
            for day, total in db.execute(counts):
                if total > config["capacities"].get(day.isoformat(), config["capacity"]):
                    fail(409, "A lotação informada é inferior às vagas já ocupadas na turma.")
        elif config["capacity"] < row.config["capacity"]:
            intervals = {}
            for lesson, reg, group in db.execute(
                occupied.where(Catalog.config["space_id"].as_string() == ident)
            ):
                intervals.setdefault(lesson.day, []).append(
                    (group.config["begin"], group.config["finish"], identity(reg))
                )
            for entries in intervals.values():
                for start in {begin for begin, _, _ in entries}:
                    if (
                        len({person for begin, end, person in entries if begin <= start < end})
                        > config["capacity"]
                    ):
                        fail(409, "A lotação informada é inferior às vagas já ocupadas no espaço.")
    row.config, row.name = config, data.name
    if ident:
        row.version += 1
    db.add(row)
    db.flush()
    if kind == "groups":
        existing = {r.day: r for r in db.scalars(select(Lesson).where(Lesson.group_id == row.id))}
        schedule = set(days(data))
        for day in schedule - existing.keys():
            db.add(Lesson(group_id=row.id, school_id=school.id, day=day))
        for day in existing.keys() - schedule:
            db.delete(existing[day])
    audit(db, request, user, "workshop.catalog_saved", row, school.id)
    if kind == "offers" and old.get("benefit") != config.get("benefit"):
        audit(
            db,
            request,
            user,
            "workshop.offer_benefit_changed",
            row,
            school.id,
            {"before": old.get("benefit"), "after": config.get("benefit")},
        )
    return output(row)


@router.post(ADMIN + "/catalog/{kind}", status_code=201)
def create(kind: str, payload: dict, db: DB, school: Scope, user: Actor, request: Request):
    return save(db, school, user, request, kind, payload)


@router.put(ADMIN + "/catalog/{kind}/{ident}")
def edit(kind: str, ident: str, payload: dict, db: DB, school: Scope, user: Actor, request: Request):
    return save(db, school, user, request, kind, payload, ident)


def offer_view(db, offer):
    cfg = offer.config
    groups = []
    for choice in cfg["groups"]:
        options = []
        for ident in choice["groups"]:
            group = item(db, offer.school_id, "groups", ident)
            dates = list(db.scalars(select(Lesson.day).where(Lesson.group_id == ident).order_by(Lesson.day)))
            options.append(
                dict(
                    id=ident,
                    name=group.name,
                    activity=group.config["activity_id"],
                    begin=group.config["begin"],
                    finish=group.config["finish"],
                    location=group.config["location"],
                    dates=[d.isoformat() for d in dates],
                    version=group.version,
                )
            )
        groups.append(dict(choice, options=options))
    result = {
        k: cfg[k]
        for k in (
            "kind",
            "public_text",
            "starts",
            "ends",
            "age_min",
            "age_max",
            "age_date",
            "audience",
            "frequency",
            "term",
            "cancellation_policy",
            "combinable",
            "per_activity",
        )
    }
    result.update(
        id=offer.id, name=offer.name, price=cfg["price"] if cfg["disclose"] else None, groups=groups
    )
    result["revision"] = fingerprint([offer.version, result])
    return result


def campaign_view(db, campaign):
    cfg = campaign.config
    offers = [offer_view(db, item(db, campaign.school_id, "offers", ident)) for ident in cfg["offers"]]
    return dict(
        id=campaign.id,
        name=campaign.name,
        school_id=campaign.school_id,
        description=cfg["description"],
        poster=cfg["poster"],
        poster_file=cfg.get("poster_file"),
        starts=cfg["starts"],
        ends=cfg["ends"],
        offers=offers,
    )


def published(db, ident):
    campaign = db.get(Catalog, ident)
    if (
        not campaign
        or campaign.kind != "campaigns"
        or campaign.state != "published"
        or not db.get(m.School, campaign.school_id).active
    ):
        fail(404, "Campanha indisponível.")
    cfg = campaign.config
    if not cfg["starts"] <= today().isoformat() <= cfg["ends"]:
        fail(404, "Inscrições encerradas ou ainda não iniciadas.")
    view = campaign_view(db, campaign)
    if cfg.get("approved") != fingerprint(view):
        fail(409, "A campanha aguarda revisão da escola.")
    return view


def public_url(ident):
    cfg = settings()
    return (cfg.portal_public_url or cfg.app_url).rstrip("/") + "/family?view=workshops&campaign=" + ident


@router.get(ADMIN + "/campaigns/{ident}/preview")
def preview(ident: str, db: DB, school: Scope, user: Actor):
    require(user, "workshops.manage")
    view = campaign_view(db, item(db, school.id, "campaigns", ident))
    if view["poster_file"]:
        import base64
        from .storage import read_bytes

        asset = scoped(db, m.FileRecord, view["poster_file"], school.id)
        view["image"] = "data:image/jpeg;base64," + base64.b64encode(read_bytes(asset)).decode()
    return view


@router.post(ADMIN + "/campaigns/{ident}/{action}")
def publish(
    ident: str,
    action: Literal["publish", "pause", "close"],
    version: int,
    db: DB,
    school: Scope,
    user: Actor,
    request: Request,
):
    require(user, "workshops.publish")
    lock(db, school.id)
    campaign = item(db, school.id, "campaigns", ident)
    check_version(campaign, version)
    if action == "publish":
        view = campaign_view(db, campaign)
        if not view["offers"] or campaign.config["ends"] < today().isoformat():
            fail(422, "A campanha precisa ter ofertas e janela vigente ou futura.")
        for offer in view["offers"]:
            if max(offer["starts"], view["starts"]) > min(offer["ends"], view["ends"]):
                fail(422, "Vigência da oferta fora da janela da campanha.")
            if offer["kind"] == "diária":
                dates = {
                    d
                    for c in offer["groups"]
                    for g in c["options"]
                    for d in g["dates"]
                    if d >= today().isoformat()
                }
                if not any(
                    all(
                        len({g["activity"] for g in c["options"] if d in g["dates"]}) >= c["minimum"]
                        for c in offer["groups"]
                    )
                    for d in dates
                ):
                    fail(422, "Nenhuma data comporta os componentes obrigatórios da diária.")
            for choice in offer["groups"]:
                eligible = {
                    g["activity"]
                    for g in choice["options"]
                    if any(d >= today().isoformat() for d in g["dates"])
                }
                if len(eligible) < choice["minimum"] or not eligible:
                    fail(422, "Oferta sem turmas ou datas elegíveis.")
        campaign.config = dict(campaign.config, approved=fingerprint(view))
    campaign.state = {"publish": "published", "pause": "paused", "close": "closed"}[action]
    campaign.version += 1
    audit(db, request, user, "workshop.campaign_" + action, campaign, school.id)
    return dict(state=campaign.state, url=public_url(ident) if action == "publish" else None)


@router.get("/family/workshop-campaigns/{ident}")
def public(ident: str, db: DB):
    return published(db, ident)


@router.get(ADMIN + "/campaigns/{ident}/qr")
def qr(ident: str, db: DB, user: Actor, school: Scope):
    require(user, "workshops.publish")
    campaign = item(db, school.id, "campaigns", ident)
    if campaign.state != "published":
        fail(404, "Campanha sem link ativo.")
    stream = io.BytesIO()
    qrcode.make(public_url(ident)).save(stream, format="PNG")
    return Response(stream.getvalue(), media_type="image/png", headers={"Cache-Control": "no-store"})


@router.post(ADMIN + "/groups/{ident}/instructors", status_code=201)
def assign(ident: str, data: s.Assignment, db: DB, user: Actor, school: Scope, request: Request):
    require(user, "workshops.manage")
    lock(db, school.id)
    item(db, school.id, "groups", ident)
    person = scoped(db, m.Person, data.person_id, school.id)
    from .lifecycle_models import require_available

    require_available(db, person)
    if not person.active or person.entity_kind != "individual":
        fail(422, "Selecione uma pessoa física ativa.")
    if (data.ends and data.ends < data.starts) or (data.role == "substituto" and not data.ends):
        fail(422, "Confira as datas de vigência.")
    if data.replace_id:
        old = scoped(db, Instructor, data.replace_id, school.id)
        if (
            old.group_id != ident
            or old.role != data.role
            or data.starts <= old.starts
            or (old.ends and old.ends < data.starts)
        ):
            fail(409, "Vínculo anterior incompatível com a substituição.")
        if db.scalar(
            select(Attendance.id)
            .join(Lesson)
            .join(m.User, m.User.id == Attendance.author_id)
            .where(Lesson.group_id == ident, Lesson.day >= data.starts, m.User.person_id == old.person_id)
            .limit(1)
        ):
            fail(409, "A vigência inclui chamada já registrada pelo instrutor anterior.")
        old.ends = data.starts - timedelta(days=1)
        old.version += 1
        audit(
            db,
            request,
            user,
            "workshop.assignment_ended",
            old,
            school.id,
            {"ends": old.ends.isoformat(), "reason": data.reason},
        )
        db.flush()
    overlap = select(Instructor).where(
        Instructor.group_id == ident,
        Instructor.starts <= (data.ends or date.max),
        (Instructor.ends.is_(None) | (Instructor.ends >= data.starts)),
    )
    for other in db.scalars(overlap):
        if other.person_id == person.id or other.role == data.role == "titular":
            fail(409, "Já existe vínculo sobreposto nesta vigência.")
    row = Instructor(
        school_id=school.id, group_id=ident, author_id=user.id, **data.model_dump(exclude={"replace_id"})
    )
    db.add(row)
    db.flush()
    audit(db, request, user, "workshop.instructor_assigned", row, school.id)
    return output(row)


@router.post(ADMIN + "/posters", status_code=201)
def upload_poster(db: DB, user: Actor, school: Scope, file: UploadFile):
    from PIL import Image, ImageOps
    from .documents import validate_upload, write_file

    require(user, "workshops.manage")
    raw = file.file.read(4 * 1024 * 1024 + 1)
    if len(raw) > 4 * 1024 * 1024 or validate_upload(raw, file.filename or "") not in (
        "image/png",
        "image/jpeg",
    ):
        fail(422, "Envie um cartaz PNG ou JPEG de até 4 MB.")
    # Recodificação remove EXIF e mantém um arquivo próprio para exibição nos portais.
    with Image.open(io.BytesIO(raw)) as image:
        poster = ImageOps.exif_transpose(image).convert("RGB")
        poster.thumbnail((1800, 2400))
        stream = io.BytesIO()
        poster.save(stream, "JPEG", quality=85)
    asset = write_file(
        db, school.id, user.id, "cartaz.jpg", "image/jpeg", stream.getvalue(), "workshop_poster"
    )
    return dict(id=asset.id)


@router.get("/family/workshop-campaigns/{ident}/poster")
def public_poster(ident: str, db: DB):
    from .storage import read_bytes

    view = published(db, ident)
    if not view["poster_file"]:
        fail(404, "Campanha sem cartaz.")
    asset = scoped(db, m.FileRecord, view["poster_file"], view["school_id"])
    if asset.file_kind != "workshop_poster":
        fail(404, "Cartaz indisponível.")
    return Response(read_bytes(asset), media_type="image/jpeg", headers={"Cache-Control": "no-store"})
