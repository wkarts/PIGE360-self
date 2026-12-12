"""Fila real da agenda, com transportes inteiramente simulados."""
from datetime import timedelta
from unittest.mock import Mock
from uuid import uuid4

import pytest
from sqlalchemy import select

from app import integration_worker as worker, models as m, website_visit_notifications as notices
from app.config import settings
from app.db import now, SessionLocal
from app.integration_core import IntegrationFailure, unseal
from app.notification_email import NotificationEmailSettings
from app.website_visits import WebsiteVisit


@pytest.fixture
def visit(api, monkeypatch):
    smtp = Mock(return_value='accepted')
    whatsapp = Mock()
    whatsapp.send_text.return_value = 'remote-message'
    monkeypatch.setattr(worker, 'send_email', smtp)
    monkeypatch.setattr(notices, 'ConnectApiClient', lambda: whatsapp)
    monkeypatch.setattr(settings(), 'smtp_host', 'smtp.example.test')
    monkeypatch.setattr(settings(), 'smtp_from', 'avisos@example.test')
    with SessionLocal() as db:
        school = db.get(m.School, api.school['id'])
        school.email = 'secretaria@example.test'
        line = m.ConnectInstance(name='linha-' + uuid4().hex, school_id=school.id, company_id=school.company_id,
                                 enabled=True, primary=True, status='open')
        slot = WebsiteVisit(school_id=school.id, starts_at=(now() + timedelta(days=2)).replace(
            hour=17, minute=30, second=0, microsecond=0), status='pending', name='Pessoa de teste',
            email='familia@example.test', phone='5575999990000', stage='Texto do visitante', consent_at=now())
        db.add_all([line, slot])
        db.flush()
        yield db, school, slot, line, smtp, whatsapp


def jobs(db, slot):
    return {unseal(job.encrypted_payload)['channel']: job
            for job in db.scalars(select(m.IntegrationJob).where(
                m.IntegrationJob.kind == notices.KIND, m.IntegrationJob.school_id == slot.school_id,
                m.IntegrationJob.dedupe_key.startswith(f'website-visit:{slot.id}:{slot.version}:')))}


def test_public_request_only_queues_one_internal_notice(visit):
    db, school, slot, _, smtp, whatsapp = visit
    for _ in range(2):
        assert notices.notify_visit(db, slot, 'request') == {'email': 'pending', 'whatsapp': 'skipped'}
    assert len(jobs(db, slot)) == 1
    job = jobs(db, slot)['email']
    assert not smtp.called and not whatsapp.send_text.called
    assert worker.execute(db, job) == 'accepted'
    message = smtp.call_args.args[0]
    assert message['to'] == school.email
    assert '14:30' in message['text'] and 'Visitas' in message['text']
    for private in (slot.name, slot.stage, slot.email, slot.phone):
        assert private not in str(message) and private not in str(unseal(job.encrypted_payload))
    school.email = 'diferente@example.test'
    with pytest.raises(IntegrationFailure, match='VISIT_NOTICE_NOT_AUTHORIZED'):
        worker.execute(db, job)
    assert smtp.call_count == 1


@pytest.mark.parametrize('action,status,fragment', [('confirm','confirmed','confirmada'),
                                                    ('cancel','cancelled','cancelada')])
def test_visitor_channels_and_current_delivery(visit, action, status, fragment):
    db, school, slot, line, smtp, whatsapp = visit
    notices.notify_visit(db, slot, 'request')
    old = jobs(db, slot)['email']
    slot.status = status
    slot.version += 1
    db.flush()
    expected = dict.fromkeys(notices.CHANNELS, 'pending')
    assert notices.notify_visit(db, slot, action) == expected
    assert notices.delivery_by_visit(db, school.id, [slot]) == {slot.id: expected}
    assert not notices.delivery_by_visit(db, str(uuid4()), [slot])
    with pytest.raises(IntegrationFailure, match='VISIT_NOTICE_STALE'):
        worker.execute(db, old)
    current = jobs(db, slot)
    assert worker.execute(db, current['email']) == 'accepted'
    assert worker.execute(db, current['whatsapp']) == 'remote-message'
    name, number, message, key = whatsapp.send_text.call_args.args
    assert (name, number, key) == (line.name, slot.phone, current['whatsapp'].dedupe_key)
    mail = smtp.call_args.args[0]
    assert mail['to'] == slot.email and mail['text'] == message
    assert fragment in message and '14:30' in message and school.name in message
    for private in (slot.name, slot.stage, slot.email, slot.phone):
        assert private not in message
        assert all(private not in str(unseal(j.encrypted_payload)) for j in current.values())


@pytest.mark.parametrize('change', ['school', 'consent', 'contact', 'cancelled', 'version', 'expired'])
def test_worker_rechecks_visitor_authorization(visit, change):
    db, school, slot, _, smtp, whatsapp = visit
    slot.status = 'confirmed'
    notices.notify_visit(db, slot, 'confirm')
    current = jobs(db, slot)
    if change == 'school':
        school.active = False
    elif change == 'consent':
        slot.consent_at = None
    elif change == 'contact':
        slot.email, slot.phone = 'alterado@example.test', '5575999993333'
    elif change == 'cancelled':
        slot.status = 'cancelled'
    elif change == 'version':
        slot.version += 1
    else:
        slot.starts_at = now() - timedelta(hours=1)
    db.flush()
    for job in current.values():
        with pytest.raises(IntegrationFailure, match='VISIT_NOTICE_'):
            worker.execute(db, job)
    assert not smtp.called and not whatsapp.send_text.called


def test_unavailable_channels_do_not_block_booking(visit, monkeypatch):
    db, school, slot, line, smtp, whatsapp = visit
    school.email = 'um@example.test, dois@example.test'
    skipped = dict.fromkeys(notices.CHANNELS, 'skipped')
    assert notices.notify_visit(db, slot, 'request') == skipped
    assert notices.notify_visit(db, slot, 'confirm') == skipped
    slot.status = 'confirmed'
    unavailable = dict.fromkeys(notices.CHANNELS, 'unavailable')
    with monkeypatch.context() as patch:
        patch.setattr(settings(), 'integration_encryption_key', '')
        assert notices.notify_visit(db, slot, 'confirm') == unavailable
    db.add(NotificationEmailSettings(school_id=school.id, mode='disabled'))
    line.enabled = False
    db.flush()
    assert notices.notify_visit(db, slot, 'confirm') == unavailable
    assert notices.delivery_by_visit(db, school.id, [slot]) == {slot.id: unavailable}
    assert jobs(db, slot) == {}
    assert not smtp.called and not whatsapp.send_text.called


def test_worker_reports_independent_channel_outcomes(visit):
    db, school, slot, line, smtp, whatsapp = visit
    slot.status = 'confirmed'
    notices.notify_visit(db, slot, 'confirm')
    current = jobs(db, slot)
    line.status = 'close'
    db.commit()
    for channel in ('whatsapp','email'):
        assert worker.process_one(current[channel].id)
    assert notices.delivery_by_visit(db, school.id, [slot]) == {
        slot.id: {'email': 'completed', 'whatsapp': 'retry'}}
    assert smtp.call_count == 1 and not whatsapp.send_text.called
    assert not worker.process_one(current['email'].id)
