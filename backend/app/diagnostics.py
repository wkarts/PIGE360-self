"""Console de diagnóstico e exportação local, exclusivos do administrador."""
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
import hashlib
import html
import json
import shutil
import time
import re
import secrets
import unicodedata
from collections import Counter
from urllib.parse import urlsplit
import zipfile
from typing import Literal
from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, func, text
from . import models as m, telemetry, stack_monitor
from .ocr_health import GRACE_SECONDS
from .config import settings
from .db import SessionLocal
from .security import DB, Actor, fail, request_csrf, utc
from .common import audit
from .portal_access import readiness

router=APIRouter(prefix='/api/v1/diagnostics',tags=['Diagnóstico da instalação'])


def admin_only(user):
    from .admin_tools import require_admin
    require_admin(user)


OCR_REASONS = {
    'ocr_tools_missing': 'Conferir a presença de tesseract e pdftoppm na imagem.',
    'ocr_portuguese_missing': 'Conferir o idioma por em tesseract --list-langs.',
    'ocr_engine_start_failed': 'Conferir a inicialização do Tesseract nos logs do worker-ocr.',
    'ocr_loop_failed': 'Consultar os logs do worker-ocr e a disponibilidade do banco.',
}


def service_observation(service, limit, instant):
    result = {'service':service, 'status':'not_observed', 'last_seen':None,
              'age_seconds':None, 'limit_seconds':limit, 'reason':'heartbeat_missing',
              'action':'Verificar se o serviço iniciou e se compartilha o volume de diagnósticos.'}
    path = telemetry.directory() / (service + '.state.json')
    try:
        if path.is_symlink():
            raise ValueError
        with path.open('rb') as source:
            state = json.loads(source.read(2048))
        stamp = datetime.fromisoformat(state['timestamp'])
        if stamp.tzinfo is None:
            raise ValueError
        age = (instant - stamp).total_seconds()
        result.update(last_seen=stamp.isoformat(), age_seconds=int(age))
        reason = state.get('reason')
        if service == 'worker-ocr' and reason in OCR_REASONS:
            result.update(status='failed', reason=reason, action=OCR_REASONS[reason])
        elif age < 0:
            result.update(status='stale', reason='clock_mismatch', action='Conferir o relógio dos serviços.')
        elif age >= limit:
            result.update(status='stale', reason='heartbeat_stale',
                          action='Consultar a última verificação de saúde e os logs do serviço no host.')
        else:
            result.update(status='recent', reason='ok', action='')
    except FileNotFoundError:
        pass
    except (OSError, KeyError, TypeError, ValueError, OverflowError):
        result.update(reason='heartbeat_unreadable', action='Conferir leitura e integridade do arquivo de atividade.')
    return result


def queue_health(db, model, school_id, instant):
    from .assisted_models import OcrJob
    scope = [model.school_id == school_id]
    if model is OcrJob:
        scope.append(model.expires_at > instant)
    oldest = db.scalar(select(func.min(model.available_at)).where(
        *scope, model.status.in_(('queued','pending','retry')), model.available_at <= instant))
    expired = db.scalar(select(func.count()).select_from(model).where(
        *scope, model.status == 'processing', model.lease_until < instant))
    return {'waiting_seconds':int((instant-utc(oldest)).total_seconds()) if oldest else None,
            'expired_leases':expired}


def health_status(info):
    if info['database']['status'] != 'ok' or any(s['status'] == 'failed' for s in info['services']):
        return 'critical'
    stack = info['stack']
    if stack['status'] == 'recent':
        if any(s in {'dead','unhealthy','exited','missing','restarting'} for s in stack['services'].values()):
            return 'critical'
        if any(s not in {'healthy','running'} for s in stack['services'].values()):
            return 'attention'
    if (info['collection_errors'] or info['storage']['status'] != 'ok' or info['logging']['status'] != 'ok'
            or stack['status'] in {'stale','unreadable'} or any(s['status'] != 'recent' for s in info['services'])
            or any(q['expired_leases'] for q in info['queue_health'].values())):
        return 'attention'
    return 'ok'


def snapshot(db, school_id=None):
    cfg=settings()
    instant = datetime.now(timezone.utc)
    info={'generated_at':instant.isoformat(),'version':cfg.app_version,
          'database':{'status':'unavailable'},'build':{},'storage':{},'services':[],
          'logging':{'status':'degraded' if telemetry.LAST_WRITE_ERROR else 'ok',
                     'retention_days':telemetry.RETENTION_DAYS,'max_bytes_per_service':telemetry.MAX_BYTES*(telemetry.BACKUPS+1),
                     'scope':'app, worker e worker-ocr; sem logs do host/proxy/PostgreSQL'},
          'configuration':{'https':cfg.app_url.startswith('https://'),'secure_cookies':cfg.cookie_secure,
                           'storage_backend':cfg.storage_backend,'smtp_configured':bool(cfg.smtp_host and cfg.smtp_from)},
          'queues':{}, 'queue_health':{}, 'portal':[], 'installation_slug':'escola', 'school_id':school_id,
          'stack':stack_monitor.report(telemetry.directory()), 'collection_errors':[]}
    try:
        data=json.loads((cfg.frontend_path/'build-info.json').read_text())
        info['build']={k:data.get(k) for k in ('version','build_id','pipeline')}
    except (OSError,ValueError):info['build']={'status':'unavailable'}
    try:
        disk=shutil.disk_usage(cfg.storage_path.parent)
        info['storage']={'status':'ok','free_bytes':disk.free,'total_bytes':disk.total,
                         'note':'Disco local do volume; não mede a disponibilidade de S3 remoto.'}
    except OSError:info['storage']={'status':'unavailable'}
    for service in telemetry.SERVICES:
        limit = cfg.ocr_timeout_seconds + GRACE_SECONDS if service == 'worker-ocr' else 360
        info['services'].append(service_observation(service, limit, instant))
    try:
        db.execute(text('SELECT 1'))
        revision=list(db.scalars(text('SELECT version_num FROM alembic_version')))
        info['database']={'status':'ok','dialect':db.bind.dialect.name,'migrations':revision}
    except Exception as exc:
        db.rollback()
        info['database']['error_type'] = type(exc).__name__
        info['health_status'] = health_status(info)
        return info
    try:
        info['installation_slug'] = installation_slug(db, school_id)
    except Exception:
        db.rollback()
        info['collection_errors'].append('institution')
    if school_id:
        from .assisted_models import OcrJob
        from .notification_email import available
        for label, model in [('integrations', m.IntegrationJob), ('communication', m.ConnectMessageJob), ('ocr', OcrJob)]:
            try:
                info['queues'][label] = dict(db.execute(select(model.status, func.count()).where(
                    model.school_id == school_id).group_by(model.status)).all())
                info['queue_health'][label] = queue_health(db, model, school_id, instant)
            except Exception:
                db.rollback()
                info['collection_errors'].append(label)
        try:
            info['configuration']['smtp_configured'] = available(db, school_id)
            school = db.get(m.School, school_id)
            if school:
                info['portal'].append({'school_name':school.name, **readiness(db, school)})
        except Exception:
            db.rollback()
            info['collection_errors'].append('configuration')
    info['health_status'] = health_status(info)
    return info


def installation_slug(db, school_id=None):
    from .institution import identity_data
    school = db.get(m.School, school_id) if school_id else None
    name = (school.name if school else identity_data(db).get('display_name')) or urlsplit(settings().app_url).hostname or 'escola'
    ascii_name = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', ascii_name).strip('-')[:64] or 'escola'


def download_filename(db, prefix='diagnostico', school_id=None):
    stamp = datetime.now(timezone.utc).strftime('%Y-%m-%d_%H-%M-%S')
    return f'{prefix}-{installation_slug(db, school_id)}-{stamp}-UTC-{secrets.token_hex(3)}.zip'


def filters(service='', level='', request_id='', since=None, until=None,
            event='', code='', route='', job_id='', min_status=None):
    if service and service not in telemetry.SERVICES:fail(422,'Serviço inválido.')
    since=utc(since) if since else None;until=utc(until) if until else None
    if since and until and since>until:fail(422,'O início deve ser anterior ao fim do período.')
    return dict(service=service,level=level,request_id=request_id,since=since,until=until,
                event=event,code=code,route=route,job_id=job_id,min_status=min_status)


def event_filters(service:Literal['','app','worker','worker-ocr']='',level:Literal['','INFO','WARNING','ERROR']='',
                  request_id:str=Query('',pattern=r'^([a-f0-9]{24})?$'),since:datetime|None=None,until:datetime|None=None,
                  event:str=Query('',max_length=120,pattern=r'^[A-Za-z0-9_.:-]*$'),
                  code:str=Query('',max_length=120,pattern=r'^[A-Za-z0-9_.:-]*$'),
                  route:str=Query('',max_length=180,pattern=r'^[A-Za-z0-9_/{\}:.\-]*$'),
                  job_id:str=Query('',pattern=r'^([a-f0-9-]{36})?$'),min_status:int|None=Query(None,ge=100,le=599)):
    return filters(service,level,request_id,since,until,event,code,route,job_id,min_status)


def event_statistics(rows):
    levels=Counter(item['level'] for item in rows)
    errors=Counter((item['event'],item.get('code',''),item.get('route','')) for item in rows
                   if item['level'] in ('ERROR','WARNING') or item.get('status',0)>=400)
    return {'levels':dict(levels),'http_errors':sum(item.get('status',0)>=400 for item in rows),
            'recurring':[{'event':key[0],'code':key[1],'route':key[2],'count':value} for key,value in errors.most_common(8)]}


@router.get('/summary')
def summary(db:DB,user:Actor,request:Request):
    admin_only(user)
    school_id = getattr(user, '_active_school_id', None)
    audit(db,request,user,'diagnostics.viewed',user,school_id,details={'scope':'technical_summary'})
    return snapshot(db, school_id)


@router.get('/health')
def health(db:DB, user:Actor):
    admin_only(user)
    return snapshot(db, getattr(user, '_active_school_id', None))


@router.get('/events')
def events(user:Actor,db:DB,request:Request,options:dict=Depends(event_filters),
           page:int=Query(1,ge=1,le=100),page_size:int=Query(50,ge=1,le=100)):
    admin_only(user)
    school_id = getattr(user, '_active_school_id', None)
    found=telemetry.recent_events(**options, school_id=school_id or '')
    rows=found.pop('items');total=len(rows)
    audit(db,request,user,'diagnostics.logs_viewed',user,school_id,details={'service':options['service'],'level':options['level']})
    return {**found,'items':rows[(page-1)*page_size:page*page_size],'total':total,'page':page,'page_size':page_size,
            'statistics':event_statistics(rows)}


def bundle(db,options,school_id=None):
    summary=snapshot(db, school_id)
    found=telemetry.recent_events(**options, school_id=school_id or '')
    serialize=lambda x:json.dumps(x,ensure_ascii=False,indent=2,default=str).encode()
    # Exportação limitada ao recorte retido; nunca exporta .env, dump de banco ou anexos.
    files={'system.json':serialize(summary),
           'events.jsonl':b''.join((json.dumps(r,ensure_ascii=False)+'\n').encode() for r in found['items']),
           'manifest.json':serialize({'created_at':summary['generated_at'],'filters':{**options,'school_id':school_id},'records':len(found['items']),
               'truncated':found['truncated'],'unreadable_records':found['unreadable_records'],'schema_version':1}),
           'LEIA-ME.txt':('Diagnóstico da instalação escolar. Horários em UTC.\n'
               'Logs técnicos sanitizados do período retido, sem senhas, cookies, CPF, OCR, anexos, corpos de requisições ou SQL.\n'
               'Ausência de evento não comprova ausência de erro. Logs anteriores a esta atualização não são reconstruídos.\n'
               'Recent/stale identifica atividade do processo, não é o estado Docker. O campo stack contém a última amostra opcional do host; confira a data e o estado da coleta.\n'
               'Não publique este pacote: compartilhe somente com suporte autorizado.\n').encode(),
           'resumo.html':('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Diagnóstico da escola</title>'
              '<h1>Diagnóstico da instalação</h1><p>Arquivo local, sem scripts ou recursos externos.</p><pre>'+html.escape(json.dumps(summary,ensure_ascii=False,indent=2))+'</pre></html>').encode()}
    files['SHA256SUMS']= ''.join(hashlib.sha256(v).hexdigest()+'  '+k+'\n' for k,v in files.items()).encode()
    output=BytesIO()
    with zipfile.ZipFile(output,'w',zipfile.ZIP_DEFLATED) as z:
        for name,data in files.items():z.writestr(name,data)
    return output.getvalue()


@router.get('/export')
def export(db:DB,user:Actor,request:Request,options:dict=Depends(event_filters)):
    admin_only(user)
    from .portal import rate_limit
    rate_limit(db,request,'diagnostics-export',user.id,6,600)
    school_id = getattr(user, '_active_school_id', None)
    data=bundle(db,options,school_id)
    audit(db,request,user,'diagnostics.exported',user,school_id,details={'bytes':len(data),'service':options['service'],'level':options['level']})
    return Response(data,media_type='application/zip',headers={'Content-Disposition':f'attachment; filename="{download_filename(db, school_id=school_id)}"','Cache-Control':'no-store'})


class ClientEvent(BaseModel):
    model_config=ConfigDict(extra='forbid')
    event:Literal['javascript_error','unhandled_rejection','resource_error','portal_bootstrap_failed']
    area:Literal['school','portal']
    reference:str=Field(default='',pattern=r'^([a-f0-9]{24})?$')


@router.post('/client-event',status_code=202)
def client_event(data:ClientEvent,db:DB,request:Request):
    # Endpoint restrito a códigos conhecidos, sem mensagem, URL, stack, dados de formulário ou texto livre.
    request_csrf(request)
    from .portal import rate_limit
    peer=request.client.host if request.client else 'unknown'
    rate_limit(db,request,'client-telemetry',peer,12,600)
    telemetry.emit('client.'+data.event,level='WARNING',kind=data.area,request_id=data.reference or getattr(request.state,'request_id',''))
    return {'ok':True}


if __name__=='__main__':
    # Uso somente pelo operador com acesso ao container; continua sanitizado se o banco cair.
    import argparse
    parser=argparse.ArgumentParser(description='Exportar diagnóstico técnico local (sem dados pessoais).')
    parser.add_argument('--output',required=True)
    args=parser.parse_args()
    with SessionLocal() as db:data=bundle(db,filters())
    path=Path(args.output)
    import os
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'wb') as f:f.write(data)
    telemetry.emit('diagnostics.cli_exported')
    print('Diagnóstico sanitizado criado.')
