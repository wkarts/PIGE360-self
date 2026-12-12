"""Agenda da escola com dados sintéticos. Os transportes ficam desligados."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from threading import Barrier
from uuid import uuid4

import pytest
from sqlalchemy import select

from app import models as m
from app.config import settings
from app.db import SessionLocal, engine, now
from app.website_visits import WebsiteVisit
from conftest import API
from test_school_community import role_api
from test_school_website_domains import another_school, website

MANAGER = '/website/visits'
PUBLIC = '/api/v1/public/website/visits'


def publish(api):
    domain = 'agenda-' + uuid4().hex + '.example.test'
    api.call('PUT', '/website', {**website('Visitas', domain),
                                'brand': {'display_name': 'Escola aberta', 'primary_color': '#24477A'}})
    return {'X-Website-Host': domain}


def future(days=1):
    return (now() + timedelta(days=days)).replace(hour=14, minute=30, second=0, microsecond=0)


def create(api, days=1):
    return api.post(MANAGER, {'starts_at': future(days).isoformat()})


def booking(slot, **changes):
    return {'slot_id': slot['id'], 'name': 'Responsável fictício', 'email': 'FAMILIA@example.com',
            'phone': '(75) 99999-0808', 'stage': 'Fundamental I', 'consent': True, **changes}


def decide(api, slot, action, status=200):
    return api.post(MANAGER + '/' + slot['id'], {'action': action, 'version': slot['version']}, status)


def test_booking_queue_is_private_and_consistent(api, client):
    headers = publish(api)
    assert client.get(PUBLIC, headers=headers).json()['slots'] == []
    slot = create(api)
    assert slot['status'] == 'available' and not slot['request']
    assert datetime.fromisoformat(slot['starts_at']) == future()
    api.post(MANAGER, {'starts_at': slot['starts_at']}, 409)
    decide(api, slot, 'confirm', 409)
    available = client.get(PUBLIC, headers=headers)
    assert available.headers['cache-control'] == 'no-store'
    assert available.json()['identity']['primary_color'] == '#24477A'
    assert available.json()['identity']['display_name'] == 'Escola aberta'
    assert available.json()['slots'] == [{'id': slot['id'], 'starts_at': slot['starts_at']}]

    reserved = client.post(PUBLIC, headers=headers, json=booking(slot))
    assert reserved.status_code == 201, reserved.text
    assert reserved.json()['status'] == 'pending'
    assert reserved.json()['starts_at'] == slot['starts_at']
    assert 'familia@example.com' not in reserved.text.lower()
    assert '5575999990808' not in reserved.text and slot['id'] not in reserved.text
    assert client.post(PUBLIC, headers=headers, json=booking(slot)).status_code == 409
    assert client.get(PUBLIC, headers=headers).json()['slots'] == []
    pending, = api.get(MANAGER)['slots']
    assert pending['request']['email'] == 'familia@example.com'
    assert pending['request']['phone'] == '5575999990808'
    assert pending['request']['stage'] == 'Fundamental I'
    assert datetime.fromisoformat(pending['request']['consent_at']).tzinfo
    decide(api, slot, 'cancel', 409)
    confirmed = decide(api, pending, 'confirm')
    assert confirmed['status'] == 'confirmed'
    assert set(confirmed['notifications']) == {'email', 'whatsapp'}
    decide(api, pending, 'confirm', 409)
    decide(api, confirmed, 'confirm', 409)
    cancelled = decide(api, confirmed, 'cancel')
    assert cancelled['status'] == 'cancelled'
    decide(api, cancelled, 'cancel', 409)
    assert client.get(PUBLIC, headers=headers).json()['slots'] == []
    replacement = create(api)
    assert replacement['id'] != slot['id'] and replacement['request'] is None
    assert decide(api, replacement, 'cancel')['status'] == 'cancelled'
    with SessionLocal() as db:
        events = list(db.scalars(select(m.AuditEvent).where(m.AuditEvent.entity_id == slot['id'])))
        assert {e.action for e in events} == {'website.visit.opened', 'website.visit.requested',
                                              'website.visit.confirmed', 'website.visit.cancelled'}
        assert not any(e.details for e in events)
        assert next(e for e in events if e.action == 'website.visit.requested').actor_id is None


def test_visits_require_access_and_published_school_domain(api, client):
    headers = publish(api)
    other = API(client, api.headers, another_school(client, api.headers))
    other_headers = publish(other)
    slot = create(api)
    assert client.get(api.base + MANAGER).status_code == 401
    viewer = role_api(api, 'viewer')
    viewer.call('GET', MANAGER, expect=403)
    viewer.post(MANAGER, {'starts_at': future(2).isoformat()}, 403)
    decide(viewer, slot, 'cancel', 403)
    assert other.get(MANAGER)['slots'] == []
    decide(other, slot, 'cancel', 404)
    assert client.get(PUBLIC).status_code == 400
    assert client.get(PUBLIC, headers={'X-Website-Host': 'unknown.example.test'}).status_code == 404
    assert client.get(PUBLIC, headers=other_headers).json()['slots'] == []
    assert client.post(PUBLIC, headers=other_headers, json=booking(slot)).status_code == 409
    assert client.post(PUBLIC, headers=headers, json=booking(slot, school_id=other.school['id'])).status_code == 422
    current = api.get('/website')['configuration']
    api.post('/website/unpublish', {'version': current['version']}, 200)
    assert client.get(PUBLIC, headers=headers).status_code == 404
    assert client.post(PUBLIC, headers=headers, json=booking(slot)).status_code == 404
    assert api.get(MANAGER)['slots'][0]['status'] == 'available'


def test_visits_authenticate_the_configured_bridge(api, client, monkeypatch):
    headers = publish(api)
    slot = create(api)
    token = 'synthetic-website-service-token-with-more-than-32-bytes'
    monkeypatch.setattr(settings(), 'website_internal_token', token)
    assert client.get(PUBLIC, headers=headers).status_code == 403
    assert client.post(PUBLIC, headers=headers, json=booking(slot)).status_code == 403
    headers.update({'X-Website-Key': token, 'X-Website-Client-IP': '192.0.2.45'})
    assert client.get(PUBLIC, headers=headers).status_code == 200
    assert client.post(PUBLIC, headers=headers, json=booking(slot)).status_code == 201


def test_validation_contact_quota_and_past_slots(api, client):
    headers = publish(api)
    for date in [future(-1), future().replace(tzinfo=None), future().replace(second=1)]:
        api.post(MANAGER, {'starts_at': date.isoformat()}, 422)
    slot = create(api)
    for invalid in [{'name': ''}, {'consent': False}, {'consent': 'yes'}, {'email': 'nao-email'},
                    {'stage': ''}, {'stage': 'Escola\nGrupo'}, {'phone': '00'}, {'phone': 'A75999990808'}]:
        assert client.post(PUBLIC, headers=headers, json=booking(slot, **invalid)).status_code == 422
    assert client.post(PUBLIC, headers=headers, json=booking(slot, name='x' * 9000)).status_code == 413
    assert client.post(PUBLIC, headers=headers, json=booking(slot)).status_code == 201
    second = create(api, 2)
    assert client.post(PUBLIC, headers=headers, json=booking(second, phone='+55 75 98888-7070')).status_code == 409
    assert client.post(PUBLIC, headers=headers, json=booking(second, email='outro@example.com')).status_code == 409
    statuses = [client.post(PUBLIC, headers=headers, json=booking(second)).status_code for _ in range(3)]
    assert statuses == [409, 409, 429]
    with SessionLocal() as db:
        db.get(WebsiteVisit, slot['id']).starts_at = future(-2)
        db.get(WebsiteVisit, second['id']).starts_at = future(-1)
        db.commit()
    assert client.get(PUBLIC, headers=headers).json()['slots'] == []
    assert client.post(PUBLIC, headers=headers, json=booking(
        second, email='terceiro@example.com', phone='75999994545')).status_code == 409
    pending = next(item for item in api.get(MANAGER)['slots'] if item['id'] == slot['id'])
    decide(api, pending, 'confirm', 409)
    assert decide(api, pending, 'cancel')['notifications'] == {}


@pytest.mark.skipif(engine.dialect.name != 'postgresql', reason='Concorrência sobre PostgreSQL real')
@pytest.mark.parametrize('same_family', [True, False])
def test_two_simultaneous_requests_reserve_only_once(api, client, same_family):
    headers = publish(api)
    first = create(api)
    second = create(api, 2) if same_family else first
    other = {} if same_family else {'email': 'segunda@example.com', 'phone': '75999991212'}
    start = Barrier(2)

    def submit(data):
        start.wait(timeout=10)
        return client.post(PUBLIC, headers=headers, json=data).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(submit, [booking(first), booking(second, **other)]))
    assert sorted(responses) == [201, 409]
    assert sum(s['status'] == 'pending' for s in api.get(MANAGER)['slots']) == 1
    assert len(client.get(PUBLIC, headers=headers).json()['slots']) == int(same_family)


def test_agenda_migration_does_not_drop_scheduled_visits():
    from importlib import import_module
    from alembic.migration import MigrationContext
    from alembic.operations import Operations
    from sqlalchemy import create_engine, inspect, text

    migration = import_module('migrations.versions.0082_website_visits')
    with create_engine('sqlite://').begin() as connection:
        connection.execute(text('CREATE TABLE schools (id VARCHAR(36) PRIMARY KEY)'))
        connection.execute(text("INSERT INTO schools VALUES ('school')"))
        with Operations.context(MigrationContext.configure(connection)):
            migration.upgrade()
            migration.downgrade()
            assert not inspect(connection).has_table('website_visits')
            migration.upgrade()
            connection.execute(WebsiteVisit.__table__.insert().values(school_id='school', starts_at=future()))
            with pytest.raises(RuntimeError, match='Preserve-os'):
                migration.downgrade()
            assert connection.scalar(text('SELECT school_id FROM website_visits')) == 'school'
