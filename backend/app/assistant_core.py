"""Integração host do Assistant Core. O serviço remoto autoriza, o PIGE consulta localmente."""
from datetime import date
import hashlib
import hmac
import ipaddress
import json
import re
import socket
from time import monotonic
from typing import Literal
from urllib.parse import urlsplit
from uuid import uuid4

import httpx
import jwt
from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import func, select

from . import models as m
from .access_security import permissions_for
from .assistant_core_models import AssistantCoreInstallation, AssistantCoreSchool
from .common import audit
from .db import now
from .integration_core import IntegrationFailure, unseal
from .reports import collect_pendencies
from .security import Actor, DB, Scope, check_version, fail, lock_school, request_csrf

router = APIRouter(prefix='/api/v1/schools/{school_id}/assistant', tags=['Assistant Core'])
PRIVATE_ORIGIN = 'http://assistant-core:8000'
CONTRACT_VERSION = '1.0'
APP = 'pige'
MAX_RESPONSE = 65_536


def installation_origin(origin, mode):
    """O destino vem da instalação, nunca do usuário/sessão/contrato remoto."""
    if mode == 'private' and origin == PRIVATE_ORIGIN:
        return origin
    if mode != 'remote' or not isinstance(origin, str) or not re.fullmatch(
        r'https://[a-z0-9](?:[a-z0-9.-]{0,246}[a-z0-9])?(?::443)?/?', origin
    ):
        raise ValueError('Informe uma origem HTTPS pública ou a origem privada fixa.')
    host = urlsplit(origin).hostname
    if '.' not in host or not host.rsplit('.', 1)[-1].isalpha() or any(
        not re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', label) for label in host.split('.')
    ) or host.rsplit('.', 1)[-1] in {'test', 'invalid', 'localhost', 'local', 'internal'}:
        raise ValueError('O destino remoto precisa ser um domínio público.')
    return 'https://' + host


def credentials(installation):
    stored = unseal(installation.encrypted_credentials)
    secret, alias_key = stored['secret'], stored['alias_key']
    if not isinstance(secret, str) or len(secret.encode()) < 32 or not re.fullmatch(r'[a-f0-9]{64}', alias_key):
        raise ValueError('Credencial inválida.')
    return secret, alias_key


def aliases(alias_key, school_id, user_id):
    key = bytes.fromhex(alias_key)
    return tuple(hmac.new(key, value.encode(), hashlib.sha256).hexdigest()
                 for value in ('tenant:' + school_id, 'subject:' + school_id + ':' + user_id))


def catalog_token(installation, school, user, scope='catalog'):
    secret, alias_key = credentials(installation)
    tenant, subject = aliases(alias_key, school.id, user.id)
    key_id = unseal(installation.encrypted_credentials).get('installation_id', '')
    if key_id:
        tenant, subject = key_id + ':' + tenant, key_id + ':' + subject
    issued = int(now().timestamp())
    claims = dict(iss=APP, aud='assistant-core', sub=subject, tenant=tenant,
                  role=user.role, scope=scope, iat=issued, exp=issued + 45, jti=str(uuid4()))
    return jwt.encode(claims, secret, algorithm='HS256', headers={'kid':key_id} if key_id else None)


def pinned_destination(origin, mode):
    if mode == 'private':
        return origin, {}, {}
    host = urlsplit(origin).hostname
    addresses = {item[4][0] for item in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)}
    # Uma resposta mista também falha. Usa o IP validado para a conexão HTTP, com
    # SNI e validação TLS pelo hostname original: nenhuma resolução posterior.
    if not addresses or any(not ipaddress.ip_address(address).is_global for address in addresses):
        raise ValueError('Destino remoto indisponível.')
    address = sorted(addresses, key=lambda ip: (ipaddress.ip_address(ip).version, ip))[0]
    literal = '[' + address + ']' if ':' in address else address
    return 'https://' + literal, {'Host': host}, {'sni_hostname': host}


def request_core(installation, school, user, action=None):
    origin = installation_origin(installation.origin, installation.mode)
    target, headers, extensions = pinned_destination(origin, installation.mode)
    headers.update({'Accept': 'application/json', 'Accept-Encoding': 'identity',
                    'Authorization': 'Bearer ' + catalog_token(installation, school, user, 'action:' + action if action else 'catalog')})
    deadline = monotonic() + 6
    with httpx.Client(timeout=httpx.Timeout(4, connect=2), follow_redirects=False, trust_env=False) as client:
        endpoint = '/v1/authorizations/pige/' + action if action else '/v1/contracts'
        with client.stream('POST' if action else 'GET', target + endpoint, headers=headers,
                           extensions=extensions, **({'json':{}} if action else {})) as response:
            if response.status_code == 403:
                fail(403, 'Ação não autorizada pelo Assistant Core.')
            if (response.status_code != 200 or response.headers.get('content-encoding', 'identity') != 'identity'
                    or response.headers.get('content-type', '').split(';')[0] != 'application/json'):
                raise ValueError('Catálogo indisponível.')
            body = bytearray()
            for chunk in response.iter_bytes():
                if monotonic() > deadline:
                    raise ValueError('Tempo de catálogo excedido.')
                if len(body) + len(chunk) > MAX_RESPONSE:
                    raise ValueError('Resposta acima do limite.')
                body.extend(chunk)
    return json.loads(body)


def request_catalog(installation, school, user):
    return request_core(installation, school, user)


def local_access(db, user, school):
    permissions = permissions_for(user, db, school.id)
    return {
        'enrollments': 'enrollments.read' in permissions,
        'documents': 'documents.read' in permissions,
        'charge_preview': {'banking.read', 'banking.write'} <= permissions,
        'create_charge': {'banking.read', 'banking.write'} <= permissions,
        'configure': user.role == 'admin' and 'integrations.manage' in permissions,
    }


def status_of(db, school, local):
    installation = db.get(AssistantCoreInstallation, 1)
    settings = db.get(AssistantCoreSchool, school.id)
    enabled = bool(installation and settings and settings.enabled)
    return {
        'enabled': enabled,
        'can_configure': local['configure'],
        'configured': bool(installation) if local['configure'] else enabled,
        'version': (settings.version if settings else 0) if local['configure'] else None,
    }


def catalog_for(db, school, user, local):
    if not any(local[key] for key in ('enrollments', 'documents', 'charge_preview')):
        fail(403, 'Seu perfil não possui acesso às ações do Assistant Core.')
    if not status_of(db, school, local)['enabled']:
        fail(409, 'O Assistant Core está desativado para esta escola.')
    installation = db.get(AssistantCoreInstallation, 1)
    try:
        remote = request_catalog(installation, school, user)
        if not isinstance(remote, dict) or remote.get('contract_version') != CONTRACT_VERSION or not isinstance(remote.get('apps'), list):
            raise ValueError('Versão de contrato incompatível.')
        matches = [app for app in remote['apps'] if isinstance(app, dict) and app.get('app') == APP]
        if len(matches) > 1:
            raise ValueError('Catálogo ambíguo.')
        if not matches:
            return []
        app = matches[0]
        if app.get('contract_version') != CONTRACT_VERSION or not isinstance(app.get('actions'), list):
            raise ValueError('Contrato do PIGE incompatível.')
        modes = {'summary':'read', 'charge_preview':'read', 'create_charge':'write'}
        ids = [action['id'] for action in app['actions'] if isinstance(action, dict)
               and action.get('id') in modes and action.get('mode') == modes[action['id']]
               and action.get('execution') == 'host'
               and (action['id'] != 'create_charge' or action.get('confirmation') == 'required')]
        return [key for key in modes if ids.count(key) == 1 and
                ((local['enrollments'] or local['documents']) if key == 'summary' else local[key])]
    except (httpx.HTTPError, OSError, ValueError, KeyError, TypeError, IntegrationFailure):
        # Não propagar URL, JWT, CID, payload ou respostas internas.
        fail(503, 'O catálogo do Assistant Core está indisponível ou é incompatível.')


class ToggleInput(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
    enabled: bool
    version: int = Field(ge=0)


@router.get('/status')
def status(db: DB, user: Actor, school: Scope):
    return status_of(db, school, local_access(db, user, school))


@router.put('/settings')
def save_settings(payload: ToggleInput, db: DB, user: Actor, school: Scope, request: Request):
    local = local_access(db, user, school)
    if not local['configure']:
        fail(403, 'Somente a administração da escola pode habilitar o Assistant Core.')
    request_csrf(request)
    lock_school(db, school.id)
    row = db.get(AssistantCoreSchool, school.id)
    if payload.enabled and not db.get(AssistantCoreInstallation, 1):
        fail(409, 'O serviço deve ser provisionado pela administração da instalação.')
    if row is None:
        if payload.version != 0:
            fail(409, 'Recarregue as configurações antes de continuar.')
        row = AssistantCoreSchool(school_id=school.id, enabled=payload.enabled)
        db.add(row)
    else:
        check_version(row, payload.version)
        if row.enabled == payload.enabled:
            return status_of(db, school, local)
        row.enabled = payload.enabled
        row.version += 1
    db.flush()
    audit(db, request, user, 'assistant_core.school_option_changed', school, school.id, {'enabled': row.enabled})
    return status_of(db, school, local)


@router.get('/catalog')
def catalog(db: DB, user: Actor, school: Scope):
    return {'contract_version': CONTRACT_VERSION, 'actions': catalog_for(db, school, user, local_access(db, user, school))}


class SummaryInput(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)


class ChargePreviewInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    amount_cents: int = Field(strict=True, gt=0, le=10_000_000)
    due_on: date

    @field_validator('due_on', mode='before')
    @classmethod
    def iso_date(cls, value):
        if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', value):
            raise ValueError('Use uma data no formato AAAA-MM-DD.')
        return value


class EnrollmentCounts(BaseModel):
    draft: int = Field(ge=0)
    active: int = Field(ge=0)
    suspended: int = Field(ge=0)


class DocumentCounts(BaseModel):
    students_pending: int = Field(ge=0)
    documents_pending: int = Field(ge=0)
    scanned_students: int = Field(ge=0)
    truncated: bool


class SummaryResult(BaseModel):
    source: Literal['pige360']
    enrollments: EnrollmentCounts | None = None
    documents: DocumentCounts | None = None


class ChargePreviewResult(BaseModel):
    amount_cents: int = Field(gt=0, le=10_000_000)
    due_on: date
    currency: Literal['BRL']
    simulated: Literal[True]
    external_write: Literal[False]


def revalidate(db, user, school, request):
    """Read current session, role, school membership and ACL after network I/O."""
    from fastapi.security import HTTPAuthorizationCredentials
    from .security import current_user, school_scope
    db.expire_all()
    bearer = request.headers.get('authorization', '').partition(' ')[2]
    live = current_user(request, db, HTTPAuthorizationCredentials(scheme='Bearer', credentials=bearer))
    if live.id != user.id:
        fail(401, 'Sessão alterada.')
    school_scope(school.id, db, live)
    return local_access(db, live, school)


def authorize_action(db, user, school, action, request):
    identity = user.id, user.role
    installation = db.get(AssistantCoreInstallation, 1)
    installation_version = installation.version if installation else None
    local = local_access(db, user, school)
    allowed = local['enrollments'] or local['documents'] if action == 'summary' else local[action]
    if not allowed or action not in catalog_for(db, school, user, local):
        fail(403, 'Esta ação não está liberada para seu perfil.')
    try:
        result = request_core(db.get(AssistantCoreInstallation, 1), school, user, action)
        expected = {'contract_version':'1.0', 'app':APP, 'action':action, 'execution':'host',
                    'mode':'write' if action == 'create_charge' else 'read'}
        if (not isinstance(result, dict) or result.get('authorized') is not True
                or any(result.get(key) != value for key, value in expected.items())
                or (action == 'create_charge' and result.get('confirmation') != 'required')):
            raise ValueError('Autorização incompatível.')
    except (httpx.HTTPError, OSError, ValueError, KeyError, TypeError, IntegrationFailure):
        fail(503, 'Autorização do Assistant Core indisponível.')
    current = revalidate(db, user, school, request)
    live_installation = db.get(AssistantCoreInstallation, 1)
    if (current != local or (user.id, user.role) != identity or not live_installation
            or live_installation.version != installation_version or not status_of(db, school, current)['enabled']):
        fail(409, 'Permissões ou adesão alteradas. Atualize o assistente.')
    return current


@router.post('/summary', response_model=SummaryResult, response_model_exclude_none=True)
def summary(payload: SummaryInput, db: DB, user: Actor, school: Scope, request: Request):
    request_csrf(request)
    local = authorize_action(db, user, school, 'summary', request)
    result = {'source': 'pige360'}
    if local['enrollments']:
        counts = dict(db.execute(select(m.Enrollment.status, func.count(m.Enrollment.id)).where(
            m.Enrollment.school_id == school.id, m.Enrollment.status.in_(('draft', 'active', 'suspended'))
        ).group_by(m.Enrollment.status)).all())
        result['enrollments'] = {status: counts.get(status, 0) for status in ('draft', 'active', 'suspended')}
    if local['documents']:
        pending = collect_pendencies(db, school.id)
        result['documents'] = {'students_pending': pending['total'], 'documents_pending': pending['total_documents'],
                               'scanned_students': pending['scanned_students'], 'truncated': pending['truncated']}
    return result


@router.post('/charge-preview', response_model=ChargePreviewResult)
def charge_preview(payload: ChargePreviewInput, db: DB, user: Actor, school: Scope, request: Request):
    request_csrf(request)
    authorize_action(db, user, school, 'charge_preview', request)
    # Não há entidade de cobrança, adquirente, fila, callback ou envio.
    return {'amount_cents': payload.amount_cents, 'due_on': payload.due_on,
            'currency': 'BRL', 'simulated': True, 'external_write': False}


from .assistant_core_operations import register as register_operations
register_operations(router)
