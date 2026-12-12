"""Fila persistente: efeitos remotos incertos nunca são repetidos automaticamente.

Um advisory lock de sessão serializa os jobs de cada escola no PostgreSQL,
mesmo entre commits de checkpoints. SQLite destina-se somente aos testes.
"""
import argparse
import base64
import hashlib
import hmac
import io
import json
import logging
import smtplib
import ssl
import time
from collections import deque
from datetime import datetime, timedelta
from email.message import EmailMessage
from importlib import import_module
from pathlib import Path
from sqlalchemy import select, text
from sqlalchemy.orm import Session
from PIL import Image
from . import models as m
from .db import engine, now
from .config import settings
from .security import lock_school, utc
from .integration_core import AsaasProvider, ConnectProvider, IntegrationFailure, unseal, enqueue
from .connect_core import ConnectApiClient
from .banking import apply_remote, queue_charge_sync, crm_issue_attempted

LOG = logging.getLogger('pige360.worker')
HEARTBEAT = Path('/tmp/pige360-worker-heartbeat')
SAFE_KINDS = {'asaas_card_sync', 'bank_sync', 'mailbox_provision', 'legacy_import'}

def refresh_pix(db, charge, provider):
    if charge.billing_type != 'PIX' or charge.status not in ('pending', 'overdue'):
        return
    result = provider.pix(charge.remote_payment_id)
    payload, encoded = result.get('payload', ''), result.get('encodedImage', '')
    if not isinstance(payload, str) or len(payload) > 15000 or not isinstance(encoded, str) or len(encoded) > 500000:
        raise IntegrationFailure('PIX_INVALID_RESPONSE')
    if encoded:
        try:
            raw = base64.b64decode(encoded, validate=True)
            with Image.open(io.BytesIO(raw)) as image:
                if image.format != 'PNG' or image.width * image.height > 4_000_000:
                    raise ValueError()
                image.verify()
        except Exception:
            raise IntegrationFailure('PIX_INVALID_IMAGE')
    charge.pix_copy_paste = payload
    charge.pix_image = encoded
    charge.pix_expires_at = str(result.get('expirationDate', ''))[:60]
    db.commit()

def customer_reference(charge):
    key = settings().app_secret_key.encode()
    content = f'{charge.school_id}:{charge.payer_snapshot["cpf"]}'.encode()
    return 'pige360-payer:' + hmac.new(key, content, hashlib.sha256).hexdigest()

def verify_recovered_customer(provider, charge, payment):
    if charge.remote_customer_id:
        return
    expected = customer_reference(charge)
    customer = provider.find('customers', expected)
    cpf = ''.join(c for c in str((customer or {}).get('cpfCnpj') or '') if c.isdigit())
    if (not customer or not customer.get('id') or customer.get('externalReference') != expected
            or customer['id'] != payment.get('customer') or not cpf or cpf != charge.payer_snapshot.get('cpf')):
        raise IntegrationFailure('BANK_CUSTOMER_REQUIRES_RECONCILIATION', uncertain=True)
    charge.remote_customer_id = customer['id']


def bank_job(db, job, payload, conn):
    charge = db.get(m.BankCharge, payload['charge_id'])
    if not charge or charge.school_id != job.school_id or charge.connection_id != conn.id:
        raise IntegrationFailure('CHARGE_SCOPE_MISMATCH')
    from .asaas_auto_pix import holds_charge, local_cycle, process_job as process_auto_pix
    if holds_charge(db, charge.id):
        cycle = local_cycle(db,charge.id)
        if job.kind == 'bank_sync':
            return process_auto_pix(db,job,{'auth_id':cycle.authorization_id, 'cycle_id':cycle.id},conn)
        raise IntegrationFailure('PIX_AUTO_CHARGE_RESERVED')
    provider = AsaasProvider(conn)
    if job.kind == 'bank_issue':
        if charge.status in {'cancelled', 'received', 'received_external', 'refunded', 'partially_refunded', 'disputed', 'confirmed'}:
            return charge.remote_payment_id or ''
        if charge.remote_payment_id:
            payment = provider.get_payment(charge.remote_payment_id)
        else:
            payment = provider.find('payments', charge.external_reference)
            if payment is None:
                if crm_issue_attempted(db, charge):
                    raise IntegrationFailure('CRM_EXTERNAL_ISSUE_REQUIRES_REVIEW', uncertain=True)
                if charge.payment_attempted:
                    raise IntegrationFailure('PAYMENT_POST_REQUIRES_RECONCILIATION', uncertain=True)
                if not charge.remote_customer_id:
                    reference = customer_reference(charge)
                    customer = provider.find('customers', reference)
                    if customer is None:
                        if charge.customer_attempted:
                            raise IntegrationFailure('CUSTOMER_POST_REQUIRES_RECONCILIATION', uncertain=True)
                        # Checkpoint durável ANTES do POST: crash/timeout não autoriza outra criação.
                        charge.customer_attempted = True
                        db.commit()
                        customer = provider.customer(charge.payer_snapshot, reference)
                    if not isinstance(customer.get('id'), str) or not customer['id']:
                        raise IntegrationFailure('CUSTOMER_ID_MISSING', uncertain=True)
                    remote_cpf = ''.join(c for c in str(customer.get('cpfCnpj', '')) if c.isdigit())
                    if remote_cpf and remote_cpf != charge.payer_snapshot['cpf']:
                        raise IntegrationFailure('CUSTOMER_DOCUMENT_MISMATCH')
                    charge.remote_customer_id = customer['id']
                    db.commit()
                charge.payment_attempted = True
                db.commit()
                payment = provider.create_payment(charge)
        verify_recovered_customer(provider, charge, payment)
        apply_remote(db, charge, payment, 'issue')
        db.commit()  # Resultado financeiro não depende da chamada secundária de QR Code.
        refresh_pix(db, charge, provider)
        return charge.remote_payment_id or ''
    if job.kind == 'bank_sync':
        payment = provider.get_payment(charge.remote_payment_id) if charge.remote_payment_id else provider.find('payments', charge.external_reference)
        if payment is None:
            raise IntegrationFailure('REMOTE_PAYMENT_NOT_FOUND', uncertain=charge.payment_attempted)
        verify_recovered_customer(provider, charge, payment)
        apply_remote(db, charge, payment, 'reconciliation')
        db.commit()
        refresh_pix(db, charge, provider)
        return charge.remote_payment_id or ''
    if job.kind == 'bank_cancel':
        if not charge.remote_payment_id:
            raise IntegrationFailure('REMOTE_PAYMENT_ID_MISSING')
        payment = provider.get_payment(charge.remote_payment_id)
        apply_remote(db, charge, payment, 'before_cancel')
        db.commit()
        if charge.status == 'cancelled':
            return charge.remote_payment_id
        if charge.status not in ('pending', 'overdue'):
            raise IntegrationFailure('PAYMENT_NOT_CANCELLABLE')
        result = provider.cancel(charge.remote_payment_id)
        if result.get('deleted') is not True or result.get('id', charge.remote_payment_id) != charge.remote_payment_id:
            raise IntegrationFailure('CANCELLATION_NOT_CONFIRMED', uncertain=True)
        payment['deleted'] = True
        apply_remote(db, charge, payment, 'cancel')
        db.commit()
        return charge.remote_payment_id
    raise IntegrationFailure('UNKNOWN_BANK_JOB')

def send_email(payload):
    cfg = settings()
    if not cfg.smtp_host or not cfg.smtp_from:
        raise IntegrationFailure('SMTP_NOT_CONFIGURED')
    message = EmailMessage()
    message['From'] = cfg.smtp_from
    message['To'] = payload['to']
    message['Subject'] = payload.get('subject', 'Confirmação de acesso')
    message.set_content(payload['text'])
    sending = False
    try:
        context = ssl.create_default_context()
        factory = smtplib.SMTP_SSL if cfg.smtp_security == 'ssl' else smtplib.SMTP
        kwargs = {'timeout': cfg.integration_timeout_seconds}
        if cfg.smtp_security == 'ssl': kwargs['context'] = context
        with factory(cfg.smtp_host, cfg.smtp_port, **kwargs) as smtp:
            if cfg.smtp_security == 'starttls': smtp.starttls(context=context)
            if cfg.smtp_username: smtp.login(cfg.smtp_username, cfg.smtp_password)
            sending = True
            smtp.send_message(message)
    except smtplib.SMTPRecipientsRefused:
        raise IntegrationFailure('SMTP_RECIPIENT_REFUSED') from None
    except (OSError, smtplib.SMTPException):
        raise IntegrationFailure('SMTP_SEND_FAILED', uncertain=sending)
    return ''

def execute(db, job):
    payload = unseal(job.encrypted_payload)
    if payload.get('expires_at') and utc(datetime.fromisoformat(payload['expires_at'])) <= now():
        raise IntegrationFailure('MESSAGE_EXPIRED')
    conn = db.get(m.IntegrationConnection, job.connection_id) if job.connection_id else None
    if job.connection_id and (not conn or not conn.enabled or conn.school_id != job.school_id):
        raise IntegrationFailure('INTEGRATION_DISABLED')
    if job.kind in {'pix_auto_cycle','pix_auto_sync'}:
        from .asaas_auto_pix import process_job
        return process_job(db,job,payload,conn)
    if job.kind in {'asaas_card_sync','asaas_card_invoice'}:
        from .asaas_cards import execute_job
        return execute_job(db,job,payload)
    if job.kind.startswith('bank_'):
        if not conn or conn.provider != 'asaas': raise IntegrationFailure('BANK_NOT_CONFIGURED')
        return bank_job(db, job, payload, conn)
    if job.kind == 'connect_text':
        if not conn or conn.provider != 'connect_api': raise IntegrationFailure('CONNECT_NOT_CONFIGURED')
        return ConnectProvider(conn).send(payload['number'], payload['text'], job.dedupe_key)
    if job.kind == 'mailbox_provision':
        from .mailcow import provision_job
        return provision_job(db, job, payload)
    if job.kind == 'certificate_expiry_alert':
        from .certificate_alerts import execute_certificate_alert
        from .notification_email import send
        return execute_certificate_alert(db, job, payload, lambda message: send(db, job.school_id, message, send_email))
    if job.kind == 'website_visit_notice':
        from .website_visit_notifications import execute_visit_notice
        from .notification_email import send
        return execute_visit_notice(db, job, payload, lambda message: send(db, job.school_id, message, send_email))
    if job.kind == 'protocol_notice':
        from .protocol_notifications import execute_protocol_notice
        from .notification_email import send
        return execute_protocol_notice(db, job, payload, lambda message: send(db, job.school_id, message, send_email))
    if job.kind == 'legacy_import':
        from .import_operations import execute as import_package
        return import_package(db,job,payload)
    if job.kind == 'backup_send':
        from .backup_delivery import execute as deliver_backup
        return deliver_backup(db,job,payload)
    if job.kind == 'smtp_email':
        from .user_invitations import validate_email_job
        validate_email_job(db,payload)
        from .notification_email import send
        return send(db, job.school_id, payload, send_email)
    raise IntegrationFailure('UNKNOWN_JOB_KIND')

def recover_expired(db):
    from .user_invitations import UserInvitation,state
    for invitation in db.scalars(select(UserInvitation)):
        if state(invitation)!='pending':
            message=db.get(m.IntegrationJob,invitation.job_id)
            if message and message.status!='processing':
                message.encrypted_payload=''
                if message.status in {'pending','retry'}:message.status='failed';message.error_code='INVITATION_UNAVAILABLE'

    rows = db.scalars(select(m.IntegrationJob).where(m.IntegrationJob.status == 'processing', m.IntegrationJob.lease_until < now()).with_for_update(skip_locked=True))
    for row in rows:
        if row.kind=='legacy_import':
            from .import_operations import read_progress
            heartbeat=read_progress(unseal(row.encrypted_payload)['operation_id']).get('heartbeat_at')
            if heartbeat and utc(datetime.fromisoformat(heartbeat))+timedelta(minutes=5)>now():
                row.lease_until=now()+timedelta(minutes=5)
                continue
        row.status = 'failed' if row.kind=='legacy_import' and row.attempts>=5 else ('retry' if row.kind in SAFE_KINDS else 'uncertain')
        row.error_code = 'WORKER_LEASE_EXPIRED'
        row.available_at = now() + timedelta(seconds=30)
        row.lease_until = None
        if row.kind == 'asaas_card_invoice':
            from .asaas_cards import reconcile_invoice_job
            reconcile_invoice_job(db,row)
        if row.kind == 'backup_send':
            from .backup_delivery import sync_state
            sync_state(db,row)
        if row.kind == 'bank_issue':
            payload = unseal(row.encrypted_payload)
            charge = db.get(m.BankCharge, payload.get('charge_id'))
            if charge and not charge.remote_payment_id and charge.status != 'cancelled': charge.status = 'uncertain'
    db.commit()

from .telemetry import emit, heartbeat as diagnostic_heartbeat

def process_one(job_id=None):
    """Executa no máximo um job. Retorna False quando não houver trabalho elegível."""
    # Conexão dedicada mantém o advisory lock entre os checkpoints (commits).
    with engine.connect() as sql_conn, Session(bind=sql_conn, expire_on_commit=False) as db:
        recover_expired(db)
        query = select(m.IntegrationJob).where(m.IntegrationJob.status.in_(['pending', 'retry']), m.IntegrationJob.available_at <= now())
        if job_id: query = query.where(m.IntegrationJob.id == job_id)
        job = db.scalar(query.order_by(m.IntegrationJob.created_at).with_for_update(skip_locked=True).limit(1))
        if not job: return False
        lock_key = int.from_bytes(hashlib.sha256(job.school_id.encode()).digest()[:8], 'big', signed=True)
        locked = False
        try:
            if engine.dialect.name == 'postgresql':
                locked = bool(db.scalar(text('SELECT pg_try_advisory_lock(:key)'), {'key': lock_key}))
                if not locked: db.rollback(); return False
            job.status = 'processing'; job.attempts += 1
            job.lease_until = now() + timedelta(minutes=5); job.error_code = ''
            db.commit()
            try:
                remote_id = execute(db, job)
                job.remote_id = remote_id or job.remote_id
                job.status = 'completed'; job.completed_at = now()
                if job.kind=='smtp_email' and unseal(job.encrypted_payload).get('invitation_id'):job.encrypted_payload=''
                if job.kind == 'connect_text': job.delivery_status = 'sent'
            except IntegrationFailure as error:
                db.rollback(); db.refresh(job)
                job.error_code = error.code
                job.status = 'uncertain' if error.uncertain else ('retry' if error.retryable and job.attempts < 5 else 'failed')
                if job.status == 'retry': job.available_at = now() + timedelta(seconds=min(900, 15 * 2 ** job.attempts))
                if job.kind == 'bank_issue':
                    payload = unseal(job.encrypted_payload)
                    charge = db.get(m.BankCharge, payload['charge_id'])
                    if charge and not charge.remote_payment_id and charge.status != 'cancelled':
                        charge.status = 'uncertain' if error.uncertain else 'failed'
                LOG.warning('job=%s kind=%s code=%s', job.id, job.kind, job.error_code)
            except Exception:
                # Nunca incluir corpo, credencial, OTP ou traceback com variáveis no log.
                db.rollback(); db.refresh(job)
                job.status = 'failed' if job.kind in SAFE_KINDS else 'uncertain'
                job.error_code = 'UNEXPECTED_WORKER_ERROR'
                if job.kind != 'asaas_card_invoice':
                    LOG.error('job=%s kind=%s code=%s', job.id, job.kind, job.error_code)
            if job.kind == 'asaas_card_invoice' and job.status in ('failed','uncertain'):
                from .asaas_cards import reconcile_invoice_job
                reconcile_invoice_job(db,job)
            job.lease_until = None
            if job.kind == 'backup_send':
                from .backup_delivery import sync_state
                sync_state(db,job)
            db.commit()
            emit('integration.job_finished', service='worker', level='INFO' if job.status=='completed' else 'WARNING', job_id=job.id, school_id=job.school_id, kind=job.kind, state=job.status, code=job.error_code, attempts=job.attempts)
            return True
        finally:
            if locked:
                db.execute(text('SELECT pg_advisory_unlock(:key)'), {'key': lock_key}); db.commit()


def process_connect_one():
    """Processa uma mensagem Connect API sem compartilhar a fila financeira."""
    with engine.connect() as sql_conn, Session(bind=sql_conn, expire_on_commit=False) as db:
        rows = db.scalars(select(m.ConnectMessageJob).where(
            m.ConnectMessageJob.status == 'processing',
            m.ConnectMessageJob.lease_until < now(),
        ).with_for_update(skip_locked=True))
        for row in rows:
            row.status = 'uncertain'
            row.error_code = 'WORKER_LEASE_EXPIRED'
            row.available_at = now() + timedelta(seconds=30)
            row.lease_until = None
        db.commit()
        job = db.scalar(select(m.ConnectMessageJob).where(
            m.ConnectMessageJob.status.in_(['pending', 'retry']),
            m.ConnectMessageJob.available_at <= now(),
        ).order_by(m.ConnectMessageJob.created_at).with_for_update(skip_locked=True).limit(1))
        if not job:
            return False
        lock_key = int.from_bytes(hashlib.sha256(job.instance_id.encode()).digest()[:8], 'big', signed=True)
        locked = False
        try:
            if engine.dialect.name == 'postgresql':
                locked = bool(db.scalar(text('SELECT pg_try_advisory_lock(:key)'), {'key': lock_key}))
                if not locked:
                    db.rollback()
                    return False
            job.status = 'processing'
            job.attempts += 1
            job.lease_until = now() + timedelta(minutes=5)
            job.error_code = ''
            db.commit()
            try:
                payload = unseal(job.encrypted_payload)
                if payload.get('expires_at') and utc(datetime.fromisoformat(payload['expires_at'])) <= now():
                    raise IntegrationFailure('MESSAGE_EXPIRED')
                instance = db.get(m.ConnectInstance, job.instance_id)
                if not instance or instance.school_id != job.school_id or not instance.enabled or instance.status == 'deleted':
                    raise IntegrationFailure('CONNECT_INSTANCE_DISABLED')
                remote_id = ConnectApiClient().send_text(
                    instance.name,
                    payload['number'],
                    payload['text'],
                    job.dedupe_key,
                )
                job.remote_id = remote_id
                job.delivery_status = 'sent'
                job.status = 'completed'
                job.completed_at = now()
            except IntegrationFailure as error:
                db.rollback()
                db.refresh(job)
                job.error_code = error.code
                job.status = 'uncertain' if error.uncertain else (
                    'retry' if error.retryable and job.attempts < 5 else 'failed'
                )
                if job.status == 'retry':
                    job.available_at = now() + timedelta(seconds=min(900, 15 * 2 ** job.attempts))
                LOG.warning('connect_job=%s code=%s', job.id, job.error_code)
            except Exception:
                db.rollback()
                db.refresh(job)
                job.status = 'uncertain'
                job.error_code = 'UNEXPECTED_CONNECT_WORKER_ERROR'
                LOG.error('connect_job=%s code=%s', job.id, job.error_code)
            job.lease_until = None
            db.commit()
            emit('integration.job_finished', service='worker', level='INFO' if job.status=='completed' else 'WARNING', job_id=job.id, school_id=job.school_id, kind=job.kind, state=job.status, code=job.error_code, attempts=job.attempts)
            return True
        finally:
            if locked:
                db.execute(text('SELECT pg_advisory_unlock(:key)'), {'key': lock_key})
                db.commit()

def schedule_reconciliations():
    """Agenda consultas de pagamentos segundo a política de cada escola."""
    from .asaas_policy import policy_for
    from .asaas_auto_pix import schedule_periodic
    interval=settings().bank_reconcile_interval_seconds
    at=now()
    cutoff=at-timedelta(seconds=interval)
    bucket=int(at.timestamp())//interval
    with Session(engine,expire_on_commit=False) as db:
        schedule_periodic(db,cutoff,interval)
        db.commit()
        accounts=db.execute(select(m.IntegrationConnection.school_id,m.IntegrationConnection.id).where(
            m.IntegrationConnection.provider=='asaas',m.IntegrationConnection.enabled.is_(True)
        ).order_by(m.IntegrationConnection.school_id)).all()
        for school_id,connection_id in accounts:
            lock_school(db,school_id)
            account=db.get(m.IntegrationConnection,connection_id,populate_existing=True)
            policy=policy_for(account)
            if account and account.enabled and policy.periodic_reconciliation_enabled:
                charge=m.BankCharge
                eligible=charge.status.in_(['pending','overdue','confirmed','uncertain','refund_requested','disputed'])
                if policy.settled_review_days:
                    # A janela começa no recebimento registrado, e não na última consulta da API.
                    settled=('received','received_external')
                    recent=select(m.BankEvent.id).where(m.BankEvent.school_id==school_id,
                        m.BankEvent.charge_id==charge.id,m.BankEvent.status.in_(settled),
                        m.BankEvent.created_at>=at-timedelta(days=policy.settled_review_days)).exists()
                    eligible=eligible|(charge.status.in_(settled)&recent)
                rows=db.scalars(select(charge).where(charge.school_id==school_id,charge.connection_id==connection_id,charge.collection_mode=='provider',
                    eligible,charge.last_synced_at.is_(None)|(charge.last_synced_at<cutoff)
                ).order_by(charge.last_synced_at.asc().nulls_first(),charge.created_at,charge.id)
                    .limit(policy.reconciliation_batch_size))
                for row in rows:
                    queue_charge_sync(db,row,f'bank-periodic:{row.id}:{bucket}')
            db.commit()

def process_next_queue(queues):
    """Avança a fila inicial a cada tentativa e executa até um trabalho no ciclo."""
    for _ in range(len(queues)):
        name, consume = queues[0]
        queues.rotate(-1)
        try:
            if consume():
                return True
        except Exception:
            emit('worker.queue_failed', service='worker', level='ERROR', code='WORKER_QUEUE_FAILED')
            LOG.error('code=WORKER_QUEUE_FAILED queue=%s', name)
    return False


def main():
    from .queue_notifications import install, wait_for_integration
    install()
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--once', action='store_true')
    parser.add_argument('--limit', type=int, default=100)
    parser.add_argument('--health', action='store_true')
    args = parser.parse_args()
    if args.health:
        raise SystemExit(0 if HEARTBEAT.exists() and time.time() - HEARTBEAT.stat().st_mtime < 360 else 1)
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
    emit('service.started',service='worker')
    done = 0
    next_reconcile = 0.0
    queues = deque([
        ('integrations', process_one),
        ('connect', process_connect_one),
        ('crm', lambda: import_module('.crm_bridge', __package__).process_one()),
        ('crm_external', lambda: import_module('.crm_bridge_external', __package__).process_one()),
        ('backup', lambda: import_module('.backups', __package__).process_one()),
    ])
    while True:
        HEARTBEAT.touch()
        diagnostic_heartbeat('worker')
        try:
            if time.monotonic() >= next_reconcile:
                schedule_reconciliations()
                from .certificate_alerts import schedule_certificate_alerts
                with Session(engine, expire_on_commit=False) as db:
                    schedule_certificate_alerts(db)
                    db.commit()
                from .operation_cycles import run_due
                run_due(engine)
                next_reconcile=time.monotonic()+60
            worked = process_next_queue(queues)
        except Exception:
            emit('worker.loop_failed',service='worker',level='ERROR',code='WORKER_DATABASE_OR_CONFIGURATION_ERROR')
            LOG.error('code=WORKER_DATABASE_OR_CONFIGURATION_ERROR'); worked = False
        done += int(worked)
        if args.once and (not worked or done >= args.limit): return
        if not worked: wait_for_integration(settings().worker_poll_seconds)

if __name__ == '__main__': main()
