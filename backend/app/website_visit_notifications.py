"""Avisos de visita. A fila recebe referências e nunca o formulário da família."""
import hashlib
import hmac
import re
from zoneinfo import ZoneInfo

from email_validator import EmailNotValidError, validate_email
from fastapi import HTTPException
from sqlalchemy import select

from . import models as m, notification_email
from .config import settings
from .connect_core import ConnectApiClient, connect_instance_for_school
from .db import now
from .integration_core import IntegrationFailure, cipher, enqueue
from .security import utc

KIND = 'website_visit_notice'
ACTIONS = {'pending': 'request', 'confirmed': 'confirm', 'cancelled': 'cancel'}
CHANNELS = ('email', 'whatsapp')


def _key(slot, action, channel):
    return f'website-visit:{slot.id}:{slot.version}:{action}:{channel}'


def _destination(school, slot, action, channel):
    if not school or not school.active or slot.school_id != school.id or not slot.consent_at:
        return ''
    if action == 'request' and channel != 'email':
        return ''
    if channel == 'email':
        # O e-mail institucional é um campo de texto. Não aceite listas ou apelidos.
        address = school.email if action == 'request' else slot.email
        try:
            return validate_email((address or '').strip(), check_deliverability=False,
                                  test_environment=settings().app_env == 'test').normalized
        except EmailNotValidError:
            return ''
    if channel == 'whatsapp' and re.fullmatch(r'55[0-9]{10,11}', slot.phone or ''):
        return slot.phone
    return ''


def _fingerprint(address):
    return hmac.new(settings().app_secret_key.encode(), address.encode(), hashlib.sha256).hexdigest()


def notify_visit(db, slot, action):
    """Enfileira uma vez por transição, na mesma transação que reserva o horário."""
    result = dict.fromkeys(CHANNELS, 'skipped')
    if not action or action != ACTIONS.get(slot.status) or utc(slot.starts_at) <= now():
        return result
    school = db.get(m.School, slot.school_id)
    try:
        cipher()
    except HTTPException:
        # A indisponibilidade de uma integração opcional não desfaz a reserva.
        encrypted_queue = False
    else:
        encrypted_queue = True
    for channel in CHANNELS:
        address = _destination(school, slot, action, channel)
        if not address:
            continue
        result[channel] = 'unavailable'
        if not encrypted_queue:
            continue
        if channel == 'email':
            if not notification_email.available(db, slot.school_id):
                continue
        elif not (settings().connect_api_key and settings().connect_api_base_url
                  and connect_instance_for_school(db, slot.school_id, required=False)):
            continue
        payload = {'visit_id': slot.id, 'action': action, 'channel': channel,
                   'destination_hash': _fingerprint(address), 'expires_at': utc(slot.starts_at).isoformat()}
        job = enqueue(db, slot.school_id, KIND, payload, _key(slot, action, channel))
        result[channel] = job.status
    return result


def delivery_by_visit(db, school_id, slots):
    """Somente a situação dos avisos da transição atual, sem consultas por horário."""
    keys = {}
    result = {}
    school = db.get(m.School, school_id)
    for slot in slots:
        if slot.school_id != school_id:
            continue
        result[slot.id] = dict.fromkeys(CHANNELS, 'skipped')
        action = ACTIONS.get(slot.status)
        if not action:
            continue
        for channel in CHANNELS:
            if _destination(school, slot, action, channel):
                if utc(slot.starts_at) > now():
                    result[slot.id][channel] = 'unavailable'
                keys[_key(slot, action, channel)] = (slot.id, channel)
    identifiers = list(keys)
    for start in range(0, len(identifiers), 500):
        query = select(m.IntegrationJob.dedupe_key, m.IntegrationJob.status).where(
            m.IntegrationJob.school_id == school_id, m.IntegrationJob.kind == KIND,
            m.IntegrationJob.dedupe_key.in_(identifiers[start:start + 500]))
        for key, status in db.execute(query):
            slot_id, channel = keys[key]
            result[slot_id][channel] = status
    return result


def execute_visit_notice(db, job, payload, send_email):
    """Não encaminha pedidos públicos a contatos arbitrários nem confirmações obsoletas."""
    from .website_visits import WebsiteVisit

    action = payload.get('action')
    channel = payload.get('channel')
    slot = db.scalar(select(WebsiteVisit).where(
        WebsiteVisit.school_id == job.school_id, WebsiteVisit.id == payload.get('visit_id')
    ).with_for_update())
    if (not slot or action not in ACTIONS.values() or action != ACTIONS.get(slot.status)
            or channel not in CHANNELS or job.dedupe_key != _key(slot, action, channel)
            or utc(slot.starts_at) <= now()):
        raise IntegrationFailure('VISIT_NOTICE_STALE')
    school = db.get(m.School, job.school_id)
    address = _destination(school, slot, action, channel)
    if not address or _fingerprint(address) != payload.get('destination_hash'):
        raise IntegrationFailure('VISIT_NOTICE_NOT_AUTHORIZED')

    date = utc(slot.starts_at).astimezone(ZoneInfo('America/Bahia')).strftime('%d/%m/%Y às %H:%M')
    subject, message = {
        'request': ('Nova solicitação de visita',
                    f'Há uma solicitação de visita para {date}. Abra Site da escola e consulte a guia Visitas no Gestor.'),
        'confirm': ('Visita confirmada', f'Sua visita está confirmada para {date}. Aguardamos você!'),
        'cancel': ('Visita cancelada',
                   f'A visita prevista para {date} foi cancelada. Para escolher outro horário, entre em contato com a escola.'),
    }[action]
    name = ' '.join(school.name.split())
    text = f'{name}\n{message}'
    if channel == 'email':
        return send_email({'to': address, 'subject': f'{name} · {subject}', 'text': text})
    instance = connect_instance_for_school(db, school.id, required=False)
    if not instance or instance.status != 'open':
        raise IntegrationFailure('VISIT_WHATSAPP_OFFLINE', retryable=True)
    return ConnectApiClient().send_text(instance.name, address, text, job.dedupe_key)
