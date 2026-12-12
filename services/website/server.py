"""Site público independente. Leitura de conteúdo publicado e solicitações de visita."""
from datetime import datetime, timedelta, timezone
import html
import hashlib
import json
import logging
import os
from pathlib import Path
import re
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener, ProxyHandler, HTTPRedirectHandler
from urllib.parse import urlsplit, parse_qs

ORIGIN=os.environ.get('PIGE_INTERNAL_URL','http://app:8000').rstrip('/')
SCHOOL=os.environ.get('WEBSITE_SCHOOL_ID','')
TOKEN=os.environ.get('WEBSITE_INTERNAL_TOKEN','')
logger=logging.getLogger('pige360.website')
RESERVED_PAGES={'api','assets','online','portal','family','index','health','robots','sitemap','admin','login','logout','site','manifest','institution'}
CREDIT_IMAGES = {
    '/api/v1/public/website/credits/ww.png': 'image/png',
    '/api/v1/public/website/credits/wwsoftwares.webp': 'image/webp',
}

def page_path(path):
    return bool(re.fullmatch(r'/[a-z][a-z0-9-]{0,59}',path)) and path[1:] not in RESERVED_PAGES


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None


def fetch(path,limit=2*1024*1024,host='',*,visit=None,peer=''):
    # O navegador nunca recebe a origem interna nem cookies/sessões do gestor.
    headers={'Host':'localhost','Accept':'application/json'}
    if TOKEN:headers['X-Website-Key']=TOKEN
    if host:
        if len(host)>255 or any(ord(char)<33 or ord(char)>126 for char in host):raise ValueError('Domínio inválido')
        headers['X-Website-Host']=host
    payload = None
    if visit is not None:
        if path != VISIT_API or not host:
            raise ValueError('Destino de visita inválido')
        payload = json.dumps(visit, ensure_ascii=False).encode()
        headers['Content-Type'] = 'application/json'
        if TOKEN:
            headers['X-Website-Client-IP'] = peer
    req = Request(ORIGIN+path, data=payload, headers=headers)
    with build_opener(ProxyHandler({}),NoRedirect()).open(req,timeout=8) as response:
        data=response.read(limit+1)
        if len(data)>limit:raise ValueError('Resposta acima do limite')
        return data,response.headers.get('Content-Type','application/octet-stream')


def error_page(status, message, request_id, category):
    title = 'Site em manutenção'
    description = 'Estamos preparando o site da escola. Por favor, volte em breve. Agradecemos a compreensão e pedimos desculpas pelo transtorno.'
    if category == 'page_not_published':
        title, description = 'Página indisponível', 'Esta página ainda não foi publicada ou foi retirada do site.'
    elif category != 'domain_not_published':
        title = 'Site temporariamente indisponível' if status >= 500 else 'Conteúdo indisponível'
        description = message
    # Institution assets are already served by this surface. The notice remains
    # readable even when the upstream serving the logo and theme is offline.
    home = '<p><a href="/">Voltar ao início</a></p>' if category == 'page_not_published' else ''
    return f'''<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>{title}</title><link rel="stylesheet" href="/api/v1/institution/theme.css">
<style>*{{box-sizing:border-box}}body{{min-height:100vh;margin:0;display:grid;place-items:center;padding:1rem;
background:#f5f6f7;color:#263746;font:1rem/1.6 var(--institution-font,system-ui,sans-serif)}}
main{{width:min(100%,37rem);padding:clamp(1.5rem,6vw,3rem);background:white;border:1px solid #dce1e4;
border-top:4px solid var(--primary,#006d77);border-radius:12px}}
.brand{{display:block;width:6rem;height:6rem;background:url("/api/v1/institution/icon.png?size=192") center/contain no-repeat}}
h1{{color:var(--ink,#172b3a);line-height:1.15;font-size:clamp(1.6rem,5vw,2.4rem);margin:1rem 0}}
p{{margin:.8rem 0}}small{{display:block;margin-top:2rem;color:#4a5560;overflow-wrap:anywhere}}a{{color:inherit}}</style>
</head><body><main><span class="brand" aria-hidden="true"></span><h1>{title}</h1>
<p>{html.escape(description)}</p>{home}<small>Código de atendimento: {html.escape(request_id)}</small></main></body></html>'''.encode()


def render(data):
    if isinstance(data.get('html'),str):return data['html']
    e=lambda value:html.escape(str(value or ''),quote=True)
    school,site,identity=data['school'],data['website'],data['identity']
    name=identity.get('display_name') or school['name']
    theme=site['theme'] if site['theme'] in {'horizon','editorial','campus'} else 'horizon'
    colors=[identity.get('primary_color','#006D77'),identity.get('secondary_color','#0D1B2A')]
    colors=[c if re.fullmatch(r'#[0-9a-fA-F]{6}',c) else '#006D77' for c in colors]
    logo=identity.get('logo_url','')
    logo_html=f'<img class="logo" src="{e(logo)}" alt="">' if re.fullmatch(r'/api/v1/institution/assets/[0-9a-f]{64}\.png',logo) else ''
    portal=site.get('portal_url','')
    valid=urlsplit(portal)
    portal=portal if valid.scheme=='https' and valid.hostname and not valid.username and not valid.password else ''
    action=f'<a class="button" href="{e(portal)}">Matrícula e portal da família <span aria-hidden="true">↗</span></a>' if portal else '<a class="button" href="#contato">Converse com a escola</a>'
    cards=[]
    for post in data['posts']:
        paragraphs=''.join('<p>'+e(p)+'</p>' for p in post['content'].split('\n\n'))
        event=('<p class="date">'+e(post.get('event_start',''))[:16].replace('T',' · ')+' · '+e(post.get('location',''))+'</p>') if post['kind']=='event' else ''
        cards.append(f'<article class="card"><span class="tag">{"Agenda" if post["kind"]=="event" else "Na escola"}</span><h3>{e(post["title"])}</h3>{event}<p>{e(post["summary"])}</p><details><summary>Ler publicação</summary>{paragraphs}</details></article>')
    notice=f'<aside class="notice" role="status">{e(site["notice"])}</aside>' if site.get('notice') else ''
    return f'''<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="{e(site['introduction'])}"><meta name="theme-color" content="{colors[0]}"><title>{e(name)}</title><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" type="image/png" href="/api/v1/institution/icon.png?size=32"><link rel="apple-touch-icon" href="/api/v1/institution/icon.png?size=180"><link rel="stylesheet" href="/site.css"><link rel="stylesheet" href="/api/v1/institution/theme.css"><style>:root{{--brand:var(--primary,{colors[0]});--ink:{colors[1]}}}</style></head><body class="{theme}"><a class="skip" href="#conteudo">Ir para o conteúdo</a><header><a class="wordmark" href="/" aria-label="{e(name)} · Página inicial">{logo_html}{e(name)}</a><nav aria-label="Navegação principal"><a href="/" aria-current="page">Início</a><a href="#escola">A escola</a><a href="#novidades">Novidades e agenda</a><a href="#contato">Contato</a></nav></header><main id="conteudo"><section class="hero"><div class="hero-copy"><p class="eyebrow">APRENDER · CONVIVER · DESCOBRIR</p><h1>{e(site['headline'])}</h1><p class="lead">{e(site['introduction'])}</p>{action}</div><div class="hero-art" aria-hidden="true"><span class="shape one"></span><span class="shape two"></span><span class="shape three"></span><span class="art-label">Cada descoberta<br>abre um caminho.</span></div></section>{notice}<section id="escola" class="about"><p class="eyebrow">NOSSA ESCOLA</p><h2>Um lugar para crescer.</h2><div class="prose">{''.join('<p>'+e(p)+'</p>' for p in site['about'].split(chr(10)+chr(10)))}</div></section><section id="novidades"><div class="section-head"><div><p class="eyebrow">VIDA EM COMUNIDADE</p><h2>Acontece por aqui.</h2></div><span>Notícias, encontros e próximos passos</span></div><div class="cards">{''.join(cards) or '<p>Em breve, novidades da nossa comunidade.</p>'}</div></section><section id="contato" class="contact"><div><p class="eyebrow">VAMOS CONVERSAR</p><h2>Estamos perto.</h2></div><address>{e(school['address'])}<br>{e(school['phone'])}<br>{e(school['email'])}</address>{action}</section></main><footer><strong>{e(name)}</strong><p>Educação feita de encontros e possibilidades.</p><a href="#conteudo">Voltar ao início ↑</a></footer></body></html>'''


VISIT_PATH = '/site/agendar-visita'
VISIT_API = '/api/v1/public/website/visits'
VISIT_LIMIT = 1024 * 1024
VISIT_BODY_LIMIT = 8192
VISIT_FIELDS = {'slot_id': 36, 'stage': 100, 'name': 120, 'email': 254, 'phone': 24}
VISIT_MESSAGES = {
    400: 'Não foi possível ler o formulário. Abra a página novamente.',
    403: 'Abra o formulário no site oficial da escola para solicitar a visita.',
    404: 'A escola ainda não disponibilizou a agenda neste endereço.',
    409: 'O horário já foi reservado ou há uma visita em aberto para este contato. Confira a agenda ou fale com a secretaria.',
    413: 'O formulário excedeu o tamanho permitido.',
    415: 'Envie a solicitação pelo formulário da escola.',
    422: 'Confira o horário, a etapa, seu nome, o e-mail, o WhatsApp com DDD e a autorização de contato.',
    429: 'Foram feitas várias tentativas. Aguarde alguns minutos antes de tentar novamente.',
    503: 'A conexão com a agenda foi interrompida. Se você já enviou o pedido, confirme com a secretaria antes de tentar novamente.',
}


def visit_time(value):
    when = datetime.fromisoformat(value.replace('Z', '+00:00'))
    if when.tzinfo is None:
        raise ValueError('Horário sem fuso')
    local = when.astimezone(timezone(timedelta(hours=-3)))
    days = ('Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo')
    return f'{days[local.weekday()]}, {local:%d/%m/%Y} às {local:%H:%M}'


def visit_origin(headers, host):
    """Confere a origem com o domínio público, sem usar cabeçalhos de encaminhamento."""
    origins = headers.get_all('Origin', [])
    if len(origins) != 1 or headers.get('Sec-Fetch-Site', 'same-origin') != 'same-origin':
        return False
    if not re.fullmatch(r'[a-zA-Z0-9.-]+(?::[0-9]{1,5})?', host):
        return False
    host = host.lower()
    origin = origins[0].lower()
    if host.split(':')[0] in ('localhost', '127.0.0.1') and origin == 'http://' + host:
        return True
    return origin == 'https://' + host.removesuffix(':443') or origin == 'https://' + host


def visit_form(slots, values):
    def field(key):
        return html.escape(values.get(key, ''), quote=True)

    options = ['<option value="">Escolha uma data e um horário</option>']
    for slot in slots:
        identifier = str(uuid.UUID(slot['id']))
        selected = ' selected' if identifier == values.get('slot_id') else ''
        options.append(f'<option value="{identifier}"{selected}>{visit_time(slot["starts_at"])}</option>')
    return f'''<form method="post" action="{VISIT_PATH}" accept-charset="UTF-8">
    <fieldset><legend>Data e horário</legend>
      <label>Horário de Brasília (UTC−3)
        <select name="slot_id" required>{"".join(options)}</select>
      </label>
      <label>Etapa ou série de interesse
        <input name="stage" maxlength="100" value="{field("stage")}" placeholder="Ex. 2º ano do Fundamental" required>
      </label>
    </fieldset>
    <fieldset><legend>Contato do responsável</legend>
      <label class="wide">Nome completo
        <input name="name" autocomplete="name" minlength="2" maxlength="120" value="{field("name")}" required>
      </label>
      <label>E-mail
        <input type="email" name="email" autocomplete="email" maxlength="254" value="{field("email")}" placeholder="nome@exemplo.com" required>
      </label>
      <label>WhatsApp com DDD
        <input type="tel" name="phone" autocomplete="tel" minlength="10" maxlength="24" value="{field("phone")}" placeholder="(00) 00000-0000" required>
      </label>
      <label class="wide consent">
        <input type="checkbox" name="consent" value="yes" required>
        Autorizo a escola a usar meus dados e entrar em contato por e-mail e WhatsApp sobre esta visita.
      </label>
    </fieldset>
    <button type="submit">Solicitar visita</button>
    </form>'''


def visit_page(data, *, status=200, values=None, reference=''):
    identity = data.get('identity') or {}
    school = data.get('school') or {}
    name = html.escape(identity.get('display_name') or school.get('name') or 'Secretaria escolar')
    logo = identity.get('logo_url') or ''
    if not re.fullmatch(r'/api/v1/institution/assets/[0-9a-f]{64}\.png', logo):
        logo = '/api/v1/institution/icon.png?size=192'
    fonts = {
        'arial': 'Arial,Helvetica,sans-serif', 'verdana': 'Verdana,Geneva,sans-serif',
        'georgia': 'Georgia,serif', 'times': '"Times New Roman",Times,serif',
        'serif': 'Georgia,serif', 'sans': 'Arial,sans-serif',
    }
    font = fonts.get(identity.get('font_family'), 'var(--institution-font,system-ui,sans-serif)')
    colors = []
    for field, fallback in [('primary_color', '#006d77'), ('secondary_color', '#132e51')]:
        color = identity.get(field) or ''
        colors.append(color if re.fullmatch(r'#[0-9a-fA-F]{6}', color) else fallback)
    contacts = ' · '.join(html.escape(school[key]) for key in ('phone', 'email') if school.get(key))
    contact = f'<footer>Secretaria <strong>{contacts}</strong></footer>' if contacts else ''
    title = 'Agende uma visita'
    slots = data.get('slots', [])
    if status == 201:
        title = 'Solicitação recebida'
        content = (f'<p class="appointment">{visit_time(data["starts_at"])}</p>'
                   '<p>Horário de Brasília. Aguarde a confirmação da secretaria antes de vir à escola.</p>')
    elif status != 200:
        content = f'<p role="alert">{VISIT_MESSAGES[status]}</p>'
        if slots:
            content += visit_form(slots, values or {})
        else:
            content += f'<a class="retry" href="{VISIT_PATH}">Consultar horários</a>'
        if status == 503:
            content += f'<small>Código de atendimento {html.escape(reference)}</small>'
    elif slots:
        content = ('<p>Escolha um horário e informe os dados do responsável. '
                   'Aguarde a confirmação da secretaria antes de vir à escola.</p>' + visit_form(slots, {}))
    else:
        content = '<p>Não há horários disponíveis no momento. Consulte a secretaria para saber quando a agenda será reaberta.</p>'

    return f'''<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
    <title>{title} · {name}</title><link rel="icon" href="/api/v1/institution/icon.png?size=32">
    <link rel="stylesheet" href="/api/v1/institution/theme.css">
    <link rel="stylesheet" href="/site/visitas.css">
    <style>:root{{--visit-primary:{colors[0]};--visit-secondary:{colors[1]};--visit-font:{font}}}</style></head>
    <body><header><a class="brand" href="/"><img src="{logo}" alt="">{name}</a>
    <a class="home" href="/">Voltar ao início</a></header>
    <main><h1>{title}</h1>{content}{contact}</main></body></html>'''.encode()


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*_):pass

    def respond(self,status,body,mime,request_id,headers=(),*,allow_form=False):
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('X-Request-ID',request_id)
        form_policy = "'self'" if allow_form else "'none'"
        self.send_header('Content-Security-Policy',"default-src 'none'; img-src 'self' https:; style-src 'self' 'unsafe-inline'; font-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action " + form_policy)
        self.send_header('Referrer-Policy','strict-origin-when-cross-origin')
        for key,value in headers:self.send_header(key,value)
        self.end_headers();self.wfile.write(body)

    def fail(self,status,message,category,request_id,upstream_status=0):
        host=self.headers.get('Host','')
        host_fingerprint=hashlib.sha256(host.encode('utf-8','replace')).hexdigest()[:12]
        path=urlsplit(self.path).path
        route='website' if path=='/' or page_path(path) else 'readiness' if path=='/health/ready' else 'public_asset'
        logger.warning('website_request_failed category=%s status=%s upstream_status=%s route=%s request_id=%s host_fingerprint=%s',
                       category,status,upstream_status,route,request_id,host_fingerprint)
        self.respond(status,error_page(status,message,request_id,category),'text/html; charset=utf-8',request_id)

    def do_POST(self):
        if self.path != VISIT_PATH:
            self.send_error(404)
            return
        self.handle_visit(uuid.uuid4().hex[:12])

    def read_visit(self, host):
        if not visit_origin(self.headers, host):
            return 403, {}
        if (len(self.headers.get_all('Content-Type', [])) != 1
                or self.headers.get_content_type() != 'application/x-www-form-urlencoded'
                or 'Content-Encoding' in self.headers):
            return 415, {}
        lengths = self.headers.get_all('Content-Length', [])
        if 'Transfer-Encoding' in self.headers or len(lengths) != 1 or not re.fullmatch(r'[0-9]{1,8}', lengths[0]):
            return 400, {}
        length = int(lengths[0])
        if length > VISIT_BODY_LIMIT:
            return 413, {}
        self.connection.settimeout(8)
        body = self.rfile.read(length)
        if len(body) != length:
            return 400, {}
        try:
            form = parse_qs(body.decode('utf-8'), keep_blank_values=True, strict_parsing=True,
                            errors='strict', max_num_fields=len(VISIT_FIELDS) + 1)
        except ValueError:
            return 400, {}
        if any(len(items) != 1 for items in form.values()) or form.keys() - VISIT_FIELDS.keys() - {'consent'}:
            return 400, {}
        values = {key: form.get(key, [''])[0].strip() for key in VISIT_FIELDS}
        if any(len(v) > VISIT_FIELDS[k] or not v.isprintable() for k, v in values.items()):
            return 400, {}
        if not all(values.values()) or form.get('consent') != ['yes']:
            return 422, values
        values['consent'] = True
        return 200, values

    def handle_visit(self, request_id):
        status, data, values = 200, {}, {}
        hosts = self.headers.get_all('Host', [])
        if len(hosts) != 1 or not hosts[0] or self.path != VISIT_PATH:
            return self.respond(400, visit_page({}, status=400), 'text/html; charset=utf-8', request_id)
        host = hosts[0]
        try:
            if self.command == 'POST':
                status, values = self.read_visit(host)
                if status == 200:
                    try:
                        raw, _ = fetch(VISIT_API, limit=VISIT_LIMIT, host=host, visit=values, peer=self.client_address[0])
                        data = json.loads(raw)
                        if data['status'] != 'pending':
                            raise ValueError('Resposta de visita inválida')
                        status = 201
                    except HTTPError as exc:
                        status = exc.code if exc.code in VISIT_MESSAGES else 503
                        exc.close()
            if status in (200, 409, 422):
                # A agenda exige domínio cadastrado e nunca usa o ID da escola legada.
                raw, _ = fetch(VISIT_API, limit=VISIT_LIMIT, host=host)
                data = json.loads(raw)
            body = visit_page(data, status=status, values=values, reference=request_id)
        except HTTPError as exc:
            status = exc.code if exc.code in (403, 404, 429) else 503
            exc.close()
            body = visit_page({}, status=status, reference=request_id)
        except (URLError, OSError, ValueError, KeyError, TypeError, AttributeError, OverflowError):
            status = 503
            body = visit_page({}, status=status, reference=request_id)
        if status == 503:
            logger.warning('website_visit_unavailable request_id=%s', request_id)
        self.respond(status, body, 'text/html; charset=utf-8', request_id,
                     allow_form=status in (200, 409, 422) and bool(data.get('slots')))

    def do_GET(self):
        request_id=uuid.uuid4().hex[:12]
        try:
            parsed=urlsplit(self.path);path=parsed.path
            if '%' in path or '..' in path or '\\' in path or self.path.startswith('//'):self.send_error(400);return
            if path in (VISIT_PATH, VISIT_PATH + '/') and self.path.startswith(VISIT_PATH):
                if self.path != VISIT_PATH:
                    # Campaign links may carry tracking parameters. Never relay them to the visit API.
                    return self.respond(302, b'', 'text/plain', request_id, [('Location', VISIT_PATH)])
                return self.handle_visit(request_id)
            if path == '/index.html' or (path.endswith('/') and page_path(path[:-1])):
                target = '/' if path == '/index.html' else path[:-1]
                return self.respond(302, b'', 'text/plain', request_id, [('Location',target + ('?' + parsed.query if parsed.query else ''))])
            if path=='/health/live':body=b'{"status":"live"}';mime='application/json; charset=utf-8'
            elif path=='/health/ready':
                payload,_=fetch('/health/ready')
                ready=json.loads(payload)
                if not isinstance(ready,dict):raise TypeError('Resposta de readiness inválida')
                if ready.get('status')!='ready':raise RuntimeError('upstream_not_ready')
                body=b'{"status":"ready"}';mime='application/json; charset=utf-8'
            elif path=='/site.css':body=Path(__file__).with_name('site.css').read_bytes();mime='text/css'
            elif path=='/site/visitas.css':body=Path(__file__).with_name('visitas.css').read_bytes();mime='text/css'
            elif path=='/manifest.webmanifest':body,mime=fetch('/manifest.webmanifest?surface=website')
            elif re.fullmatch(r'/api/v1/institution/(?:assets/[0-9a-f]{64}\.(?:png|ttf|woff2)|theme.css|icon.png)',path):
                params=parse_qs(parsed.query,keep_blank_values=True)
                if len(parsed.query)>100 or any(key not in {'size','v'} or len(values)!=1 or not values[0].isdigit() for key,values in params.items()):self.send_error(400);return
                body,mime=fetch(self.path)
            elif re.fullmatch(r'/api/v1/public/schools/[0-9a-f-]{36}/website-assets/[0-9a-f-]{36}',path):
                if parsed.query:self.send_error(400);return
                body,mime=fetch(path,limit=3*1024*1024)
                if mime!='image/png':raise ValueError('Formato de imagem inesperado')
            elif path in CREDIT_IMAGES:
                if parsed.query:self.send_error(400);return
                body,mime=fetch(path,limit=128*1024)
                if mime!=CREDIT_IMAGES[path]:raise ValueError('Formato de imagem inesperado')
            elif re.fullmatch(r'/api/v1/public/website-model-assets/(?:garden|community|library|theatre|lab|sport|preschool|aviao|patio|farol|travessia|almanaque|mosaico)\.jpg',path):
                if parsed.query:self.send_error(400);return
                body,mime=fetch(path,limit=3*1024*1024)
                if mime!='image/jpeg':raise ValueError('Formato de imagem inesperado')
            elif path=='/' or page_path(path):
                page='' if path=='/' else path[1:]
                upstream_path='/api/v1/internal/website/by-host' if TOKEN else '/api/v1/public/website/by-host'
                try:
                    payload,_=fetch(upstream_path,limit=8*1024*1024,host=self.headers.get('Host',''))
                except HTTPError as error:
                    # Resolve the public Host first. Keep the old school-ID behavior only
                    # for installations that have not yet registered this domain.
                    if error.code!=404 or not SCHOOL or not re.fullmatch(r'[0-9a-f-]{36}',SCHOOL):raise
                    upstream_path=f'/api/v1/internal/website?school_id={SCHOOL}' if TOKEN else f'/api/v1/public/schools/{SCHOOL}/website'
                    payload,_=fetch(upstream_path,limit=8*1024*1024)
                if page:
                    # Resolve the domain first. A missing page must never fall back to a different school.
                    page_url=upstream_path+('&' if '?' in upstream_path else '?')+'page='+page
                    payload,_=fetch(page_url,limit=8*1024*1024,host=self.headers.get('Host','') if upstream_path.endswith('/by-host') else '')
                body=render(json.loads(payload)).encode();mime='text/html; charset=utf-8'
            else:self.send_error(404);return
            self.respond(200,body,mime,request_id)
        except HTTPError as error:
            if error.code==404 and path=='/':
                self.fail(404,'Este domínio ainda não está associado a um site publicado da escola.','domain_not_published',request_id,error.code)
            elif error.code==404 and page_path(path):
                self.fail(404,'Esta página não está publicada.','page_not_published',request_id,error.code)
            elif error.code==404:
                self.fail(404,'Imagem não publicada.','asset_not_published',request_id,error.code)
            elif error.code==409:
                self.fail(409,'A configuração deste domínio precisa ser revisada pela escola.','domain_conflict',request_id,error.code)
            elif error.code==400:
                self.fail(400,'O domínio informado não é válido.','invalid_domain',request_id,error.code)
            else:self.fail(503,'O site está temporariamente indisponível. Tente novamente em instantes.','upstream_http_error',request_id,error.code)
        except (URLError,TimeoutError,OSError):
            self.fail(503,'O site está temporariamente indisponível. Tente novamente em instantes.','upstream_unavailable',request_id)
        except (json.JSONDecodeError,KeyError,TypeError,AttributeError,IndexError,UnicodeDecodeError):
            self.fail(502,'A publicação não pôde ser carregada com a resposta atual.','invalid_upstream_payload',request_id)
        except RuntimeError:
            self.fail(503,'O site está temporariamente indisponível. Tente novamente em instantes.','upstream_not_ready',request_id)
        except ValueError:
            self.fail(503,'A configuração do site precisa ser revisada pela escola.','invalid_site_configuration',request_id)


if __name__=='__main__':ThreadingHTTPServer(('0.0.0.0',int(os.environ.get('PORT','8080'))),Handler).serve_forever()
