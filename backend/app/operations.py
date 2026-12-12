"""Pontos de entrada do Gestor e ponte com os contratos existentes de cobrança."""

from typing import Literal
from fastapi import APIRouter, Request, Query
from sqlalchemy import select
from . import models as m
from .access_security import permissions_for
from .material_catalog import BASE
from .operations_common import Input, lock
from .operations_models import Product, Title, Entry
from .school_finance import find_title, totals
from .security import DB, Scope, Actor, require, scoped, fail

router = APIRouter(prefix=BASE, tags=["Operação escolar"])


@router.get("/options/{kind}")
def options(
    kind: Literal["pessoas", "alunos", "turmas", "anos", "séries", "unidades", "produtos", "usuarios"],
    db: DB,
    school: Scope,
    user: Actor,
    q: str = "",
    year_id: str | None = None,
    limit: int = Query(50, ge=1, le=200),
    selected_id: list[str] | None = Query(default=None, max_length=100),
):
    perms = permissions_for(user, db, school.id)
    if kind == "usuarios":
        if not perms.intersection({"finance.configure", "stock.manage"}):
            fail(403, "Gestão de responsáveis não autorizada.")
        label = m.User.name
        query = (
            select(m.User.id, label)
            .join(m.SchoolAccess, m.User.id == m.SchoolAccess.user_id)
            .where(
                m.SchoolAccess.school_id == school.id,
                m.SchoolAccess.active.is_(True),
                m.User.active.is_(True),
            )
        )
    elif kind == "alunos":
        query = (
            select(m.Student.id, m.Person.name)
            .join(m.Person, m.Person.id == m.Student.person_id)
            .where(m.Student.school_id == school.id)
        )
        if year_id:
            query = query.where(m.Student.id.in_(select(m.Enrollment.student_id).where(
                m.Enrollment.school_id == school.id, m.Enrollment.academic_year_id == year_id,
                m.Enrollment.status == "active")))
        label = m.Person.name
    else:
        model = {
            "pessoas": m.Person,
            "turmas": m.ClassGroup,
            "anos": m.AcademicYear,
            "séries": m.Grade,
            "unidades": m.Unit,
            "produtos": Product,
        }[kind]
        label = model.description if kind == "produtos" else model.name
        query = select(model.id, label).where(model.school_id == school.id)
        if kind == "turmas" and year_id:
            query = query.where(m.ClassGroup.academic_year_id == year_id)
        if kind == "produtos":
            query = query.where(Product.active.is_(True))
    if kind != "usuarios" and not perms.intersection(
        {
            "finance.write", "finance.read", "finance.configure", "materials.read",
            "materials.lists", "materials.receive", "stock.read", "stock.issue",
            "stock.manage", "materials.catalog",
        }
    ):
        fail(403, "Acesso não autorizado.")
    if q:
        query = query.where(label.icontains(q, autoescape=True))
    # Resolva os vínculos do cadastro mesmo quando estiverem fora da primeira página.
    # A mesma consulta mantém os filtros de escola, perfil, situação e ano letivo.
    if selected_id:
        query = query.where(query.selected_columns[0].in_(selected_id))
        limit = len(selected_id)
    return [dict(id=i, name=name) for i, name in db.execute(query.order_by(label).limit(limit))]


class Instrument(Input):
    title_id: str
    channel: Literal["crm-finance", "asaas-existente"]
    billing_type: Literal["PIX", "BOLETO"]


@router.post("/instruments", status_code=202)
def issue(data: Instrument, db: DB, user: Actor, school: Scope, request: Request):
    from . import banking
    from .asaas_policy import policy_for, enabled_for, check_single_charge, single_terms_snapshot
    from .asaas_native import lock_issuance_channel
    from .crm_bridge_models import CRMBridgeRequest, CRMBridgeExternalRequest
    from .integration_core import connection, enqueue
    from .school_finance import policy
    from .common import audit

    require(user, "finance.write")
    require(user, "banking.write")
    lock(db, school.id)
    t = find_title(db, school.id, data.title_id)
    if data.channel == "crm-finance":
        fail(409, "A ponte v1 do ARGWS-CRM-Finance recebe solicitações, mas não emite Pix ou boleto.")
    if not policy(db, school.id).get("native_issue"):
        fail(409, "Habilite o canal Asaas existente nas configurações financeiras da entidade.")
    if t.side != "receber" or totals(db, t)["balance"] != t.amount:
        fail(409, "Confira o saldo do título antes de emitir.")
    charge = lock_issuance_channel(db, school.id, t.id, "native")
    if charge.collection_mode == "provider":
        if charge.billing_type != data.billing_type:
            fail(
                409,
                "Há um instrumento vinculado. Confira o cancelamento no canal de origem antes de trocar o meio.",
            )
        return dict(id=charge.id, stage=charge.status, charge_id=charge.id)
    if (
        not t.person_id
        or charge.status not in ("pending", "overdue")
        or charge.payment_attempted
        or charge.remote_payment_id
    ):
        fail(409, "O título não está disponível para emissão.")
    if any(
        db.scalar(select(model.id).where(model.charge_id == t.id))
        for model in (CRMBridgeRequest, CRMBridgeExternalRequest)
    ):
        fail(409, "Título já associado a uma origem financeira externa.")
    conn = connection(db, school.id, "asaas")
    cfg = policy_for(conn)
    if not enabled_for(cfg, data.billing_type):
        fail(409, "Modalidade desativada para a entidade.")
    check_single_charge(cfg, charge.amount)
    payer = scoped(db, m.Person, t.person_id, school.id)
    snap = {k: getattr(payer, k) for k in ("name", "cpf", "email", "phone", "address")}
    try:
        cpf = banking.PersonInput.cpf_valid(snap["cpf"])
    except (ValueError, TypeError):
        cpf = None
    if not cpf:
        fail(422, "Complete o CPF do pagador no Cadastro Único antes de emitir.")
    charge.payer_snapshot = dict(charge.payer_snapshot, **(snap | {"cpf": cpf}), **single_terms_snapshot(cfg))
    charge.billing_type = data.billing_type
    charge.collection_mode = "provider"
    charge.connection_id = conn.id
    charge.status = "queued"
    charge.version += 1
    enqueue(db, school.id, "bank_issue", {"charge_id": charge.id}, "bank-issue:" + charge.id, conn.id)
    audit(
        db,
        request,
        user,
        "operations.instrument_requested",
        charge,
        school.id,
        {"channel": data.channel, "method": data.billing_type},
    )
    return dict(id=charge.id, stage="queued", charge_id=charge.id)


def guard_existing_settlements(db, charge):
    if db.scalar(select(Entry.id).where(Entry.title_id == charge.id).limit(1)):
        fail(409, "O título tem histórico de baixas no Financeiro escolar. Confira o saldo nesse módulo.")


from fastapi import UploadFile
from fastapi.responses import Response


@router.post("/uploads/{purpose}", status_code=201)
def upload(
    purpose: Literal["finance", "delivery", "stock", "product"],
    file: UploadFile,
    db: DB,
    user: Actor,
    school: Scope,
    request: Request,
):
    import hashlib
    from .config import settings
    from .documents import write_file, validate_upload
    from .common import audit

    perms = permissions_for(user, db, school.id)
    choices = {
        "finance": {"finance.settle", "finance.write"},
        "delivery": {"materials.receive"},
        "stock": {"stock.issue", "stock.inventory"},
        "product": {"materials.catalog"},
    }
    if not perms.intersection(choices[purpose]):
        fail(403, "Acesso ao anexo não autorizado.")
    limit = settings().max_upload_mb * 1024 * 1024
    data = file.file.read(limit + 1)
    if len(data) > limit:
        fail(413, "Arquivo maior que o limite da instalação.")
    mime = validate_upload(data, file.filename or "")
    if purpose == "product" and not mime.startswith("image/"):
        fail(422, "Selecione uma imagem do produto.")
    lock(db, school.id)
    row = db.scalar(
        select(m.FileRecord)
        .where(
            m.FileRecord.school_id == school.id,
            m.FileRecord.created_by == user.id,
            m.FileRecord.file_kind == "ops_" + purpose,
            m.FileRecord.sha256 == hashlib.sha256(data).hexdigest(),
        )
        .limit(1)
    )
    if not row:
        row = write_file(db, school.id, user.id, file.filename or "anexo", mime, data, "ops_" + purpose)
        audit(db, request, user, "operations.file_uploaded", row, school.id)
    return {"id": row.id, "name": row.original_name}


@router.get("/attachments/{kind}/{ident}")
def attachment(
    kind: Literal["invoice", "title", "cash", "delivery", "stock", "product"],
    ident: str,
    db: DB,
    school: Scope,
    user: Actor,
    request: Request,
):
    from .school_stock import place
    from .school_cash import account
    from .operations_models import Delivery, StockMove, Document
    from .storage import read_bytes
    from .common import audit
    from urllib.parse import quote
    import hashlib

    model, perm = {
        "invoice": (Document, "finance.read"),
        "cash": (Entry, "finance.read"),
        "title": (Title, "finance.read"),
        "delivery": (Delivery, "materials.receive"),
        "stock": (StockMove, "stock.read"),
        "product": (Product, "materials.read"),
    }[kind]
    require(user, perm)
    row = scoped(db, model, ident, school.id)
    if kind == "invoice" and row.kind not in ("invoice", "expense"):
        fail(404, "Documento financeiro indisponível.")
    if kind == "cash":
        account(db, school.id, user, row.account_id)
    if kind == "stock":
        place(db, school.id, user, row.location_id)
    file_id = row.specs.get("photo_id") if kind == "product" else row.data.get("file_id")
    file = scoped(db, m.FileRecord, file_id, school.id)
    if file.file_kind != "ops_" + (
        {"title": "finance", "cash": "finance", "invoice": "finance"}.get(kind, kind)
    ):
        fail(404, "Anexo indisponível.")
    try:
        content = read_bytes(file)
    except (FileNotFoundError, KeyError):
        fail(404, "Anexo não localizado.")
    if hashlib.sha256(content).hexdigest() != file.sha256:
        fail(409, "Falha de integridade do anexo.")
    audit(db, request, user, "operations.attachment_read", row, school.id)
    return Response(
        content,
        media_type=file.mime_type,
        headers={
            "Cache-Control": "no-store",
            "Content-Disposition": "attachment; filename*=UTF-8''" + quote(file.original_name, safe=""),
        },
    )
