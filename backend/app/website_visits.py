"""Agenda de visitas. A página pública só vê horários livres do domínio publicado."""
from datetime import UTC, datetime
from ipaddress import ip_address
import re
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Request
from pydantic import AwareDatetime, EmailStr, Field, StrictBool, field_validator
from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, or_, select, text, update
from sqlalchemy.orm import Mapped, aliased, mapped_column

from . import models as m
from .common import audit
from .config import settings
from .db import Base, Record, now
from .institution import public_identity
from .portal import rate_limit
from .schemas import Input
from .website_marketing import TRACKERS, allows_marketing, public_marketing
from .website_origins import normalized_authority, public_origin
from .school_website import (
    SchoolWebsite, authorize_website_service, website_host_header, website_row_for_host,
)
from .security import Actor, DB, Scope, check_version, fail, require, utc

router = APIRouter(prefix='/api/v1', tags=['Visitas à escola'])
MANAGER = '/schools/{school_id}/website/visits'
PUBLIC = '/public/website/visits'


class WebsiteVisit(Record, Base):
    __tablename__ = 'website_visits'
    __table_args__ = (
        CheckConstraint("status IN ('available','pending','confirmed','cancelled')", name='visit_status'),
        Index('ix_website_visits_school_date', 'school_id', 'starts_at'),
        # Ao reabrir um horário, preserve o pedido cancelado e o histórico dos envios.
        Index('uq_website_visits_active', 'school_id', 'starts_at', unique=True,
              postgresql_where=text("status <> 'cancelled'"), sqlite_where=text("status <> 'cancelled'")),
    )
    school_id: Mapped[str] = mapped_column(ForeignKey('schools.id'))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(16), default='available')
    name: Mapped[str] = mapped_column(String(120), default='')
    email: Mapped[str] = mapped_column(String(254), default='')
    phone: Mapped[str] = mapped_column(String(13), default='')
    stage: Mapped[str] = mapped_column(String(100), default='')
    consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class NewSlot(Input):
    starts_at: AwareDatetime

    @field_validator('starts_at')
    @classmethod
    def validate_time(cls, value):
        value = value.astimezone(UTC)
        if value.second or value.microsecond or value <= now():
            raise ValueError('Informe uma data futura, com hora e minuto.')
        return value


class VisitDecision(Input):
    action: Literal['confirm', 'cancel']
    version: int = Field(ge=1)


class VisitRequest(Input):
    slot_id: UUID
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr = Field(max_length=254)
    phone: str = Field(max_length=24)
    stage: str = Field(min_length=1, max_length=100)
    consent: StrictBool

    @field_validator('name', 'stage', 'email')
    @classmethod
    def single_line(cls, value):
        if not value.isprintable():
            raise ValueError('Use uma única linha de texto.')
        return value

    @field_validator('phone')
    @classmethod
    def normalize_phone(cls, value):
        if not re.fullmatch(r'\+?[0-9(). \-]+', value):
            raise ValueError('Informe um WhatsApp com DDD.')
        digits = re.sub('[^0-9]', '', value)
        if len(digits) in (10, 11) and not value.startswith('+'):
            digits = '55' + digits
        if not re.fullmatch(r'55[1-9][0-9][2-9][0-9]{7,8}', digits):
            raise ValueError('Informe um WhatsApp brasileiro com DDD.')
        return digits

    @field_validator('consent')
    @classmethod
    def accepted(cls, value):
        if not value:
            raise ValueError('Autorize o contato da escola para solicitar a visita.')
        return value


def _manager_view(slot, notifications):
    return {
        'id': slot.id, 'starts_at': utc(slot.starts_at).astimezone(UTC), 'version': slot.version,
        'status': slot.status, 'notifications': notifications,
        'request': {
            'name': slot.name, 'email': slot.email, 'phone': slot.phone,
            'stage': slot.stage, 'consent_at': utc(slot.consent_at).astimezone(UTC),
        } if slot.consent_at else None,
    }


@router.get(MANAGER)
def list_visits(db: DB, user: Actor, school: Scope):
    from .website_visit_notifications import delivery_by_visit
    require(user, 'schools.manage')
    slots = list(db.scalars(select(WebsiteVisit).where(WebsiteVisit.school_id == school.id)
                            .order_by(WebsiteVisit.starts_at, WebsiteVisit.id)))
    deliveries = delivery_by_visit(db, school.id, slots)
    return {'slots': [_manager_view(slot, deliveries.get(slot.id, {})) for slot in slots]}


@router.post(MANAGER, status_code=201)
def create_slot(data: NewSlot, db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'schools.manage')
    if db.scalar(select(WebsiteVisit.id).where(
        WebsiteVisit.school_id == school.id, WebsiteVisit.starts_at == data.starts_at,
        WebsiteVisit.status != 'cancelled',
    )):
        fail(409, 'Este horário já está na agenda.')
    slot = WebsiteVisit(school_id=school.id, starts_at=data.starts_at)
    db.add(slot)
    db.flush()
    audit(db, request, user, 'website.visit.opened', slot, school.id)
    return _manager_view(slot, {})


@router.post(MANAGER + '/{slot_id}')
def decide_visit(slot_id: UUID, data: VisitDecision, db: DB, user: Actor, school: Scope, request: Request):
    from .website_visit_notifications import notify_visit
    require(user, 'schools.manage')
    slot = db.scalar(select(WebsiteVisit).where(
        WebsiteVisit.id == str(slot_id), WebsiteVisit.school_id == school.id,
    ).with_for_update())
    if not slot:
        fail(404, 'Horário não encontrado nesta escola.')
    check_version(slot, data.version)
    past = utc(slot.starts_at) <= now()
    if data.action == 'confirm':
        if slot.status != 'pending' or past:
            fail(409, 'Confirme apenas solicitações pendentes com horário futuro.')
        status = 'confirmed'
    else:
        if slot.status == 'cancelled' or (past and slot.status != 'pending'):
            fail(409, 'Este horário não pode mais ser cancelado.')
        status = 'cancelled'
    changed = db.execute(update(WebsiteVisit).where(
        WebsiteVisit.id == slot.id, WebsiteVisit.version == data.version,
    ).values(status=status, version=data.version + 1))
    if changed.rowcount != 1:
        fail(409, 'A agenda mudou. Atualize a lista de visitas.')
    db.refresh(slot)
    audit(db, request, user, 'website.visit.' + status, slot, school.id)
    deliveries = notify_visit(db, slot, data.action) if slot.consent_at and not past else {}
    return _manager_view(slot, deliveries)


def _website(db, request):
    if settings().website_internal_token:
        authorize_website_service(request)
    return website_row_for_host(db, website_host_header(request))


def _public_info(db, row):
    school = db.get(m.School, row.school_id)
    identity = public_identity(db)
    identity.update({key: value for key, value in (row.brand or {}).items() if value})
    return {
        'school': {'name': school.name, 'email': school.email, 'phone': school.phone},
        'identity': {key: identity.get(key, '') for key in
                     ('display_name', 'primary_color', 'secondary_color', 'logo_url', 'font_family')},
    }


@router.get(PUBLIC)
def available_slots(db: DB, request: Request):
    row = _website(db, request)
    slots = db.execute(select(WebsiteVisit.id, WebsiteVisit.starts_at).where(
        WebsiteVisit.school_id == row.school_id, WebsiteVisit.status == 'available',
        WebsiteVisit.starts_at > now(),
    ).order_by(WebsiteVisit.starts_at))
    return {**_public_info(db, row),
            'slots': [{'id': key, 'starts_at': utc(date).astimezone(UTC)} for key, date in slots]}


def _limit_contact(db, request, school_id, email, phone):
    # A ponte envia apenas o IP do par imediato. Nunca confiar em X-Forwarded-For do visitante.
    source = request.headers.get('x-website-client-ip')
    if settings().website_internal_token and source:
        try:
            peer = str(ip_address(source))
        except ValueError:
            fail(400, 'Endereço de origem inválido.')
        rate_limit(db, request, 'visit-peer', school_id + ':' + peer, 60)
    # rate_limit persiste apenas os hashes das chaves e confirma a tentativa antes da reserva.
    rate_limit(db, request, 'visit-email', school_id + ':' + email, 4)
    rate_limit(db, request, 'visit-phone', school_id + ':' + phone, 4)


@router.post(PUBLIC, status_code=201)
def request_visit(data: VisitRequest, db: DB, request: Request):
    from .website_visit_notifications import notify_visit
    site = _website(db, request)
    email = data.email.lower()
    _limit_contact(db, request, site.school_id, email, data.phone)

    # Revalidar a publicação após os commits do limitador. O bloqueio só serializa
    # pedidos deste site, sem bloquear toda a Secretaria durante o agendamento.
    row = db.scalar(select(SchoolWebsite).join(m.School).where(
        SchoolWebsite.id == site.id, SchoolWebsite.enabled.is_(True), m.School.active.is_(True),
    ).execution_options(populate_existing=True).with_for_update(of=SchoolWebsite))
    if not row or public_origin(row.public_url) != normalized_authority(website_host_header(request)):
        fail(404, 'Site não publicado neste domínio.')
    current = now()
    other = aliased(WebsiteVisit)
    active_contact = select(other.id).where(
        other.school_id == row.school_id, other.status.in_(('pending', 'confirmed')),
        other.starts_at > current, or_(other.email == email, other.phone == data.phone),
    ).exists()
    # Mesmo no SQLite, validar e reservar em um único UPDATE impede duas famílias
    # de ocupar a mesma vaga ou de gerar avisos duplicados.
    key = str(data.slot_id)
    result = db.execute(update(WebsiteVisit).where(
        WebsiteVisit.id == key, WebsiteVisit.school_id == row.school_id,
        WebsiteVisit.status == 'available', WebsiteVisit.starts_at > current, ~active_contact,
    ).values(status='pending', version=WebsiteVisit.version + 1, name=data.name, stage=data.stage,
             email=email, phone=data.phone, consent_at=current).execution_options(synchronize_session=False))
    if result.rowcount != 1:
        fail(409, 'Horário indisponível ou visita já solicitada. Consulte a agenda ou fale com a escola.')
    slot = db.get(WebsiteVisit, key)
    audit(db, request, None, 'website.visit.requested', slot, row.school_id)
    notify_visit(db, slot, 'request')
    info = _public_info(db, row)
    # Só a confirmação da reserva usa a configuração publicada deste domínio.
    # A ponte não precisa de nenhum dado de identificação do visitante.
    marketing = public_marketing((row.design or {}).get('marketing'))
    if any(key in marketing for key in TRACKERS) and allows_marketing(row.public_url):
        info['school']['id'] = row.school_id
        info['website_marketing'] = marketing
    return {**info, 'status': 'pending', 'starts_at': utc(slot.starts_at).astimezone(UTC)}
