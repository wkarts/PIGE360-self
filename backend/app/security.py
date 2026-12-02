import hashlib
import re
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated
import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, InvalidHashError
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session
from .config import settings
from .db import get_db
from .models import User, AuthSession, School, SchoolAccess

hasher = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=4)
bearer = HTTPBearer(auto_error=False)
DB = Annotated[Session, Depends(get_db, scope='function')]

ROLE_LABELS = {
    'admin': 'Administrador',
    'direction': 'Direção',
    'coordination': 'Coordenação',
    'secretary': 'Secretaria',
    'finance': 'Financeiro',
    'instructor': 'Instrutor de Atividades',
    'teacher': 'Professor',
    'student': 'Aluno',
    'guardian': 'Responsável',
    'viewer': 'Consulta',
}

# Catálogo único de capacidades. Os endpoints continuam autorizando por capacidade,
# nunca por texto apresentado no perfil.
ASAAS_ACCOUNT_PERMISSIONS = {'asaas.reports.read', 'asaas.reports.export', 'asaas.monitor.read', 'asaas.reconcile', 'asaas.refund'}

FINANCE_PERMISSIONS = {
    'finance.read','finance.write','finance.settle','finance.approve','finance.reverse',
    'finance.reconcile','finance.configure','finance.close','finance.reopen','finance.export',
}
MATERIAL_PERMISSIONS = {
    'materials.read','materials.catalog','materials.lists','materials.receive',
    'stock.values','stock.read','stock.manage','stock.issue','stock.inventory','stock.adjust','stock.export',
}
ALL_PERMISSIONS = ASAAS_ACCOUNT_PERMISSIONS | FINANCE_PERMISSIONS | MATERIAL_PERMISSIONS | {
    'workshops.read', 'workshops.manage', 'workshops.publish', 'workshops.enroll', 'workshops.teach', 'workshops.bill',
    'educacenso.manage', 'read', 'dashboard.read',
    'people.read', 'people.write', 'students.read', 'students.write',
    'guardians.read', 'guardians.write',
    'academic.read', 'academic.write',
    'enrollments.read', 'enrollments.write',
    'documents.read', 'documents.write', 'documents.validate', 'documents.waive', 'documents.generate',
    'protocols.read', 'protocols.write',
    'reports.read', 'audit.read',
    'users.manage', 'schools.manage',
    'admissions.read', 'admissions.write', 'admissions.manage',
    'banking.read', 'banking.write', 'integrations.manage', 'connect.manage', 'communications.send',
    'profile.read', 'profile.self',
    'teacher.classes.read', 'teacher.students.read',
    'student.self.read', 'guardian.self.read',
    'staff.assignments.read', 'staff.assignments.write',
    'diary.read', 'diary.write', 'diary.attendance', 'diary.assessments', 'diary.review', 'diary.close', 'diary.reopen', 'diary.reports', 'diary.configure',
}

PERMISSIONS = {
    'admin': set(ALL_PERMISSIONS),
    'direction': set(ALL_PERMISSIONS) - {'integrations.manage', 'audit.read'},
    'coordination': {'workshops.read', 'workshops.manage', 'workshops.enroll',
        'read', 'dashboard.read', 'people.read', 'people.write', 'students.read', 'students.write',
        'guardians.read', 'guardians.write', 'academic.read', 'academic.write',
        'enrollments.read', 'enrollments.write', 'documents.read', 'documents.validate',
        'documents.waive', 'documents.generate', 'protocols.read', 'protocols.write',
        'reports.read', 'admissions.read', 'admissions.manage',
        'communications.send', 'profile.read', 'staff.assignments.read', 'staff.assignments.write',
        'diary.read', 'diary.write', 'diary.attendance', 'diary.assessments', 'diary.review', 'diary.close', 'diary.reopen', 'diary.reports', 'diary.configure',
    },
    'finance': ASAAS_ACCOUNT_PERMISSIONS | FINANCE_PERMISSIONS | {'workshops.read', 'workshops.bill','profile.read', 'banking.read', 'banking.write', 'enrollments.read'},
    'secretary': MATERIAL_PERMISSIONS | {'workshops.read', 'workshops.manage', 'workshops.publish', 'workshops.enroll',
        'read', 'dashboard.read', 'people.read', 'people.write', 'students.read', 'students.write',
        'guardians.read', 'guardians.write', 'academic.read', 'academic.write',
        'enrollments.read', 'enrollments.write', 'documents.read', 'documents.write',
        'documents.validate', 'documents.waive', 'documents.generate',
        'protocols.read', 'protocols.write', 'reports.read',
        'admissions.read', 'admissions.write', 'banking.read', 'communications.send',
        'profile.read', 'diary.read', 'diary.reports',
    },
    'instructor': {'workshops.teach'},
    'teacher': {'workshops.teach',
        'read', 'profile.read', 'profile.self', 'academic.read',
        'teacher.classes.read', 'teacher.students.read', 'communications.send',
        'diary.read', 'diary.write', 'diary.attendance', 'diary.assessments', 'diary.reports',
    },
    'student': {
        'read', 'profile.read', 'profile.self', 'student.self.read',
    },
    'guardian': {
        'read', 'profile.read', 'profile.self', 'guardian.self.read',
    },
    'viewer': {'read', 'dashboard.read', 'reports.read', 'profile.read',
               'people.read', 'students.read', 'guardians.read', 'academic.read',
               'enrollments.read', 'documents.read', 'protocols.read'},
}

def fail(status: int, detail: str):
    raise HTTPException(status, detail)

def utc(value: datetime):
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value

def digest(value: str):
    return hashlib.sha256(value.encode()).hexdigest()

def hash_password(password: str):
    if len(password) < 12 or len(password) > 128:
        fail(422, 'A senha deve conter de 12 a 128 caracteres.')
    return hasher.hash(password)

def verify(password: str, password_hash: str):
    try:
        return hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False

def access_token(user: User, session: AuthSession):
    cfg = settings()
    now = datetime.now(UTC)
    return jwt.encode({'sub': user.id, 'sid': session.id, 'typ': 'access', 'aud': 'pige360-self', 'iss': cfg.app_url,
                       'iat': now, 'exp': now + timedelta(minutes=cfg.access_token_minutes)}, cfg.app_secret_key, algorithm='HS256')

def current_user(request: Request, db: DB, credential: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]) -> User:
    if not credential:
        fail(401, 'Autenticação necessária.')
    cfg = settings()
    try:
        payload = jwt.decode(credential.credentials, cfg.app_secret_key, algorithms=['HS256'], audience='pige360-self', issuer=cfg.app_url,
                             options={'require': ['sub', 'sid', 'exp', 'iat', 'aud', 'iss', 'typ']})
        if payload['typ'] != 'access':
            fail(401, 'Sessão inválida.')
    except jwt.PyJWTError:
        fail(401, 'Sessão expirada ou inválida.')
    session = db.get(AuthSession, payload['sid'])
    user = db.get(User, payload['sub'])
    if not session or session.revoked or session.user_id != payload['sub'] or utc(session.expires_at) <= datetime.now(UTC) or not user or not user.active:
        fail(401, 'Sessão revogada ou usuário inativo.')
    if user.role == 'instructor' and not (request.url.path.startswith(('/api/v1/auth/', '/api/v1/mfa/')) or request.url.path == '/api/v1/teacher/schools' or re.fullmatch(r'/api/v1/teacher/schools/[0-9a-f-]{36}/workshops/(agenda|lessons/[0-9a-f-]{36})', request.url.path)):
        fail(403, 'Acesso restrito às oficinas vinculadas.')
    from .mfa import enforce_session
    enforce_session(db, 'user', user, session)
    request.state.auth_session_id = session.id
    # A entidade vem do endereço operacional ou da seleção explícita da interface.
    # Nunca permitir que um cabeçalho antigo direcione ações para outra escola.
    user._active_school_id = None
    # O seletor precisa continuar acessível quando o vínculo antes ativo foi revogado.
    selected_id = '' if request.method == 'GET' and request.url.path in {'/api/v1/schools', '/api/v1/teacher/schools'} else request.headers.get('X-School-Id', '')
    scopes = [value.strip() for value in (
        request.path_params.get('school_id', ''), selected_id,
        request.query_params.get('school_id', ''),
    ) if value and value.strip()]
    if len(set(scopes)) > 1:
        fail(409, 'A instituição ativa foi alterada. Reabra a tela antes de continuar.')
    if scopes:
        school = db.get(School, scopes[0])
        if not school or not school.active:
            fail(404, 'Escola não encontrada.')
        from .access_security import bind_access
        bind_access(db, user, school.id)
        request.state.school_id = school.id
    return user

Actor = Annotated[User, Depends(current_user)]

def require(user: User, permission: str):
    from .access_security import permissions_for
    if permission not in permissions_for(user):
        fail(403, 'Seu perfil não possui permissão para esta operação.')

def school_scope(school_id: str, db: DB, user: Actor) -> School:
    # Os endpoints administrativos existentes não podem ser usados como atalho
    # por alunos, responsáveis ou professores para consultar toda a escola.
    if user.role in {'instructor', 'teacher', 'student', 'guardian'}:
        fail(403, 'Este recurso pertence à operação administrativa da escola.')
    school = db.get(School, school_id)
    if not school or not school.active:
        fail(404, 'Escola não encontrada.')
    from .access_security import bind_access
    bind_access(db, user, school_id)
    return school

Scope = Annotated[School, Depends(school_scope)]

def scoped(db: Session, model, record_id: str, school_id: str):
    obj = db.scalar(select(model).where(model.id == record_id, model.school_id == school_id))
    if obj is None:
        fail(404, 'Registro não encontrado nesta escola.')
    return obj

def lock_school(db: Session, school_id: str):
    # Serializa operações de vaga/numeração por escola no PostgreSQL.
    return db.scalar(select(School).where(School.id == school_id).with_for_update())

def check_version(obj, expected: int):
    if obj.version != expected:
        fail(409, 'O registro foi alterado por outro usuário. Recarregue antes de salvar.')

PORTAL_LOGIN_PATHS = {'instructor': '/professor', 'teacher': '/professor', 'student': '/family', 'guardian': '/family'}


def portal_origin(role):
    if role in ('teacher','instructor'):
        return settings().teacher_portal_public_url.rstrip('/')
    if role in {'student', 'guardian'}:
        return settings().portal_public_url.rstrip('/')
    return ''


def allowed_request_origin(origin,path):
    if origin.rstrip('/')==settings().app_url.rstrip('/'):return True
    portal=settings().portal_public_url.rstrip('/')
    teacher = settings().teacher_portal_public_url.rstrip('/')
    if origin.rstrip('/') and origin.rstrip('/') in {portal, teacher}:
        if re.fullmatch(r'/api/v1/schools/[0-9a-f-]{36}/assistant/v2/[a-z0-9/-]+', path):
            # Transport permission only; embedded host revalidates the native
            # identity, role, school and each operation, including portal links.
            return True
        if re.fullmatch(r'/api/v1/schools/[0-9a-f-]{36}/email/(account|connection/(automatic|linked)|webmail-ticket)', path):
            return True
        if path.startswith('/webmail/'):
            return True
    if teacher and origin.rstrip('/') == teacher:
        return path.startswith(('/api/v1/teacher/', '/api/v1/auth/', '/api/v1/invitations/'))
    if not portal or origin.rstrip('/')!=portal:return False
    return path.startswith(('/api/v1/portal/','/api/v1/family/','/api/v1/profile/learning','/api/v1/invitations/','/api/v1/auth/'))

def require_portal_role(request, user):
    origin = request.headers.get('origin', '').rstrip('/')
    if not origin:
        return
    config = settings()
    if origin == config.teacher_portal_public_url.rstrip('/') and user.role not in ('teacher','instructor'):
        fail(403, 'Esta área requer uma conta de Professor. Confira o perfil com a Secretaria.')
    if origin == config.portal_public_url.rstrip('/') and user.role not in {'student', 'guardian'}:
        fail(403, 'Esta área requer uma conta de aluno ou responsável.')

def request_csrf(request: Request):
    if request.headers.get('X-CSRF-Protection') != '1':
        fail(403, 'Cabeçalho de proteção CSRF ausente.')
    origin = request.headers.get('origin')
    if origin and not allowed_request_origin(origin,request.url.path):
        fail(403, 'Origem não autorizada.')
