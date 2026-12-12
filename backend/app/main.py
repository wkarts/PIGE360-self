import asyncio
import logging
import re
import secrets
from contextlib import asynccontextmanager
from pathlib import Path
import httpx
from . import operations, operation_reports, school_cash, school_statements, school_stock, school_materials, school_finance, material_catalog
from . import educacenso, educacenso_reports
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, HTMLResponse, RedirectResponse
from starlette.middleware.gzip import GZipMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from . import enrollment_batches, academic_preparation, admission_matching, notification_email
from . import restore_control,family_portal,user_invitations, import_operations, school_website, backups, portability_access
from . import diary_components,crm_bridge,crm_bridge_external
from .config import settings
from .portal_proxy import PortalClientMiddleware
from .db import engine
from .storage import ensure_storage
from .queue_notifications import install as install_queue_notifications
from starlette.concurrency import run_in_threadpool
from . import teacher_portal, protocol_portal, workshops
from . import website_visits
from . import embedding, embedding_settings, mfa, dossiers, ocr, lookups, diagnostics, telemetry, diary
from . import report_emission, report_preferences
from . import assistant_core, auth, people, registry, enrollments, documents, contract_templates, reports, portal, admissions, integrations, connect, banking, profiles, support, institution, business_people, account, legacy_import
from . import contract_signatures, contract_reopening, personal_signing, mailcow, school_community, email_client, fiscal_signing, certificate_alerts

# Os módulos registram suas operações no roteador bancário compartilhado.
from . import asaas_native, asaas_reports, asaas_monitor, asaas_policy, asaas_cards, asaas_auto_pix

cfg = settings()
install_queue_notifications()
logger = logging.getLogger('pige360')

@asynccontextmanager
async def lifespan(app):
    # A local MinIO container can still be starting after PostgreSQL becomes
    # healthy. Bound the wait; a missing bucket or invalid credentials still
    # fail startup instead of silently falling back to local storage.
    for attempt in range(12):
        try:
            await run_in_threadpool(ensure_storage)
            break
        except Exception:
            if cfg.storage_backend != 's3' or attempt == 11:
                raise
            await asyncio.sleep(2)
    # Keep connections to the internal SOGo service pooled across the many
    # parallel CSS/JS requests made when the webmail opens.
    webmail_http = httpx.AsyncClient(
        timeout=httpx.Timeout(60, connect=8, pool=10),
        limits=httpx.Limits(max_connections=100, max_keepalive_connections=20, keepalive_expiry=30),
        follow_redirects=False,
        trust_env=False,
    )
    app.state.webmail_http = webmail_http
    operator_task = asyncio.create_task(app.state.assistant_operator_worker())
    try:
        telemetry.emit('service.started')
        telemetry.heartbeat('app', force=True)
        yield
    finally:
        operator_task.cancel()
        await asyncio.gather(operator_task, return_exceptions=True)
        await webmail_http.aclose()
        engine.dispose()

app = FastAPI(title='PIGE360 Self — Gestão Educacional', version=cfg.app_version, lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url='/api/v1/openapi.json')
for router in [workshops.router, protocol_portal.router, report_emission.router, report_preferences.router, educacenso.router, enrollment_batches.router, academic_preparation.router, admission_matching.router, notification_email.router, restore_control.router,family_portal.router,user_invitations.router,import_operations.router,school_website.router, backups.router, portability_access.router,crm_bridge.router, crm_bridge_external.router, crm_bridge.hooks, auth.router, registry.router, people.router, enrollments.router, documents.router, contract_reopening.router, contract_templates.router, contract_signatures.router, personal_signing.router, reports.router, portal.router, admissions.router, integrations.router, integrations.hooks, connect.router, banking.router, profiles.router, support.router, institution.router, business_people.router, account.router, embedding_settings.router, mfa.router, dossiers.router, ocr.router, lookups.router, diagnostics.router, teacher_portal.router, legacy_import.router, mailcow.router, school_community.router, email_client.router, email_client.webmail_router, fiscal_signing.router, certificate_alerts.router]:
    app.include_router(router)
app.include_router(assistant_core.router)
app.include_router(website_visits.router)
async def unavailable_operator():
    return None
app.state.assistant_operator_worker = unavailable_operator
try:
    from .assistant_operator import register as register_operator
    register_operator(app)
except Exception:
    app.state.assistant_operator_error = 'package_unavailable'
for module in (operations, operation_reports, school_cash, school_statements, school_stock, school_materials, school_finance, material_catalog):
    app.include_router(module.router)
app.include_router(school_materials.family)
app.include_router(operation_reports.family)
app.include_router(educacenso_reports.router)
app.include_router(asaas_native.router)
app.include_router(asaas_auto_pix.family_router)
app.include_router(asaas_cards.family_router)
app.include_router(diary_components.router)
app.include_router(diary.router, prefix="/api/v1")

@app.exception_handler(HTTPException)
async def http_error(request, exc):
    return JSONResponse({'detail':exc.detail, 'request_id':getattr(request.state,'request_id','')}, status_code=exc.status_code, headers=exc.headers)

@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    from .validation_messages import message
    errors = [{'field':'.'.join(str(p) for p in e['loc']), 'message':message(e)} for e in exc.errors()]
    return JSONResponse({'detail':'Revise os campos informados.', 'errors':errors, 'request_id':getattr(request.state,'request_id','')}, status_code=422)

@app.exception_handler(IntegrityError)
async def integrity_error(request, exc):
    return JSONResponse({'detail':'Conflito de integridade: já existe CPF/CNPJ, cadastro, vínculo ou matrícula equivalente, ou um registro relacionado impede esta alteração.', 'request_id':getattr(request.state,'request_id','')}, status_code=409)

@app.exception_handler(Exception)
async def internal_error(request, exc):
    ref = getattr(request.state, 'request_id', '')
    logger.error('request_id=%s exception_type=%s', ref, type(exc).__name__)
    return JSONResponse({'detail':'Não foi possível concluir a operação. Consulte o administrador com o código de referência.', 'request_id':ref}, status_code=500)

@app.middleware('http')
async def security_headers(request: Request, call_next):
    if not getattr(request.state, 'request_id', None):
        request.state.request_id = secrets.token_hex(12)
    origin = request.headers.get('origin')
    if request.method not in ('GET','HEAD','OPTIONS') and origin and not auth.allowed_request_origin(origin,request.url.path):
        return JSONResponse({'detail':'Origem não autorizada.'}, status_code=403)
    # Webmail tem CSP próprio no proxy; consultar políticas de embed/HUB em
    # cada ativo SOGo abria duas sessões de banco sem uso e atrasava o carregamento.
    is_webmail = request.url.path.startswith('/webmail/')
    if is_webmail:
        parents, hub_origins, hub_sockets = [], [], []
    else:
        parents = await run_in_threadpool(embedding.frame_sources)
        hub_origins, hub_sockets = await run_in_threadpool(support.csp_sources)
    response = await call_next(request)
    response.headers['X-Request-ID'] = request.state.request_id
    response.headers['X-App-Version'] = cfg.app_version
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['Referrer-Policy'] = 'no-referrer' if '/first-access' in request.url.path else 'same-origin'
    if not parents and not is_webmail:
        response.headers['X-Frame-Options'] = 'DENY'
    response.headers['Permissions-Policy'] = 'camera=(self), microphone=(self), geolocation=()'
    hub_script_sources = ' '.join(hub_origins)
    # O SDK opcional do HUB injeta estilos Inter. Permissão restrita aos dois
    # hosts de fontes somente quando há um HUB ativo; a identidade da escola é local.
    hub_style_sources = 'https://fonts.googleapis.com' if hub_origins or cfg.sogo_upstream_url else ''
    hub_font_sources = 'https://fonts.gstatic.com' if hub_origins or cfg.sogo_upstream_url else ''
    hub_connect_sources = ' '.join(hub_origins + hub_sockets)
    # Downloads de conteúdo externo podem declarar uma política mais restrita.
    response.headers.setdefault('Content-Security-Policy', (
        "default-src 'self'; "
        f"script-src 'self' {hub_script_sources}; "
        f"style-src 'self' 'unsafe-inline' {hub_style_sources}; "
        f"style-src-elem 'self' 'unsafe-inline' {hub_style_sources}; "
        "img-src 'self' data: blob:; "
        f"font-src 'self' {hub_font_sources}; "
        f"connect-src 'self' {hub_connect_sources}; "
        f"frame-src 'self' {hub_script_sources}; "
        "object-src 'none'; base-uri 'self'; form-action 'self'; "
        + ("frame-ancestors 'self' " + ' '.join(parents) if parents else "frame-ancestors 'none'")
    ))
    if request.url.path.startswith('/api') or request.url.path in ('/','/online','/news','/family','/professor','/first-access','/index.html','/online.html','/news.html','/sw.js','/manifest.webmanifest'):
        response.headers['Cache-Control'] = 'no-store'
    # Cache público somente dos ativos de identidade; jamais sessão, perfil ou foto pessoal.
    public_asset = request.url.path.startswith('/api/v1/institution/assets/')
    public_variant = request.url.path in ('/api/v1/institution/theme.css', '/api/v1/institution/icon.png')
    if response.status_code == 200 and (public_asset or public_variant):
        response.headers['Cache-Control'] = 'public, max-age=86400, immutable' if public_asset else 'public, max-age=60, must-revalidate'
    if cfg.cookie_secure:
        response.headers['Strict-Transport-Security'] = 'max-age=31536000'
    return response

class BodyTooLarge(HTTPException):
    def __init__(self):
        # FastAPI's multipart parser preserves HTTP exceptions; a plain custom
        # exception would be converted into a misleading 400 on streamed bodies.
        super().__init__(status_code=413, detail='Requisição acima do limite permitido.')

@app.exception_handler(BodyTooLarge)
async def body_too_large(request, exc):
    return JSONResponse({'detail':'Requisição acima do limite permitido.'}, status_code=413)

class BodyLimitMiddleware:
    def __init__(self, app, maximum, legacy_maximum, restore_maximum=None, ocr_maximum=None):
        self.app, self.maximum, self.legacy_maximum = app, maximum, legacy_maximum
        self.restore_maximum = maximum if restore_maximum is None else restore_maximum
        self.ocr_maximum = maximum if ocr_maximum is None else ocr_maximum
    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http':
            return await self.app(scope, receive, send)
        path = scope.get('path', '')
        maximum = self.legacy_maximum if '/legacy-import/' in path else self.maximum
        if path == website_visits.router.prefix + website_visits.PUBLIC:
            maximum = min(maximum, 8192)
        if path == '/api/v1/backups/restore/upload':
            maximum = self.restore_maximum
        # OCR has its own file limit. Keep the multipart envelope bounded without
        # raising the limit of ordinary documents or similarly named endpoints.
        if scope.get('method') == 'POST' and (
            path == '/api/v1/portal/ocr/jobs'
            or re.fullmatch(r'/api/v1/schools/[^/]+/ocr/jobs', path)
        ):
            maximum = self.ocr_maximum
        headers = dict(scope.get('headers', []))
        try:
            length = int(headers.get(b'content-length', b'0'))
        except ValueError:
            return await JSONResponse({'detail':'Content-Length inválido.'}, status_code=400)(scope,receive,send)
        if length > maximum:
            return await JSONResponse({'detail':'Requisição acima do limite permitido.'}, status_code=413)(scope,receive,send)
        consumed, started, too_large = 0, False, False
        async def limited_receive():
            nonlocal consumed, too_large
            message = await receive()
            consumed += len(message.get('body', b''))
            if consumed > maximum:
                too_large = True
                raise BodyTooLarge()
            return message
        async def track_send(message):
            nonlocal started
            if too_large:
                # Multipart parsers/middleware can wrap a receive exception and
                # turn it into a generic 400. Preserve the actual bounded-body
                # failure (and never forward a success after exceeding it).
                if not started:
                    started = True
                    await JSONResponse({'detail':'Requisição acima do limite permitido.'}, status_code=413)(scope, receive, send)
                return
            if message['type'] == 'http.response.start': started = True
            await send(message)
        try:
            await self.app(scope, limited_receive, track_send)
        except BodyTooLarge:
            if not started:
                await JSONResponse({'detail':'Requisição acima do limite permitido.'}, status_code=413)(scope, receive, send)

app.add_middleware(BodyLimitMiddleware, maximum=(cfg.max_upload_mb+1)*1024*1024,
                   legacy_maximum=(cfg.legacy_import_max_mb*2+1)*1024*1024,
                   restore_maximum=(cfg.restore_max_upload_mb+1)*1024*1024,
                   ocr_maximum=(cfg.ocr_max_upload_mb+1)*1024*1024)
app.add_middleware(PortalClientMiddleware)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=cfg.hosts)
app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(telemetry.RequestTelemetry)

@app.get('/health/live', include_in_schema=False)
def live():
    return {'status':'ok', 'version':cfg.app_version}

@app.get('/health/ready', include_in_schema=False)
def ready():
    try:
        with engine.connect() as connection:
            connection.execute(text('SELECT configured FROM installation WHERE id=1')).first()
        return {'status':'ready'}
    except Exception:
        return JSONResponse({'status':'not_ready'}, status_code=503)

@app.api_route('/{path:path}', methods=['GET', 'HEAD'], include_in_schema=False)
def frontend(path: str, request: Request, db: auth.DB):
    if path.startswith(('api/', 'health/')):
        raise HTTPException(404, 'Rota não encontrada.')
    routes = {'index': '', 'online': 'online', 'news': 'news', 'family': 'family',
              'professor': 'professor', 'first-access': 'first-access'}
    name = path.removesuffix('.html').rstrip('/')
    query = '?' + request.url.query if request.url.query else ''
    credential_pages = {surface + '/' + action: (role, action) for surface, role in
                        (('professor','teacher'),('family','student')) for action in ('first-access','recuperar-senha')}
    if name in credential_pages:
        role, action = credential_pages[name]
        from .security import portal_origin
        origin = portal_origin(role)
        if origin:
            target = '/first-access' if action == 'first-access' else '/' + name
            return RedirectResponse(origin + target + query, status_code=302)
        path = 'first-access.html'
    if name == 'professor' and cfg.teacher_portal_public_url:
        return RedirectResponse(cfg.teacher_portal_public_url.rstrip('/') + '/' + query, status_code=302)
    if name == 'family' and cfg.portal_public_url:
        return RedirectResponse(cfg.portal_public_url.rstrip('/') + '/family' + query, status_code=302)
    if name in routes:
        if path.endswith('.html') or name == 'index' or path.endswith('/'):
            return RedirectResponse('/' + routes[name] + query, status_code=302)
        path = name + '.html'
    root = cfg.frontend_path.resolve()
    requested = (root / path).resolve()
    if not requested.is_relative_to(root):
        raise HTTPException(404, 'Arquivo não encontrado.')
    if not requested.is_file():
        if Path(path).suffix:
            raise HTTPException(404, 'Arquivo não encontrado.')
        requested = root / 'index.html'
    if not requested.is_file():
        raise HTTPException(503, 'Frontend ainda não compilado. Execute node frontend/build.mjs.')
    if requested.name in ('index.html', 'online.html', 'news.html', 'professor.html', 'family.html', 'first-access.html'):
        from .branding import branded_html
        content = branded_html(requested, db)
        headers = {'Cache-Control':'no-store', 'Content-Length':str(len(content.encode('utf-8')))}
        return HTMLResponse('' if request.method == 'HEAD' else content, headers=headers)
    return FileResponse(requested)
