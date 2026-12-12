"""Site e formulário locais. Todos os pedidos de terceiros são interceptados e respondidos sem rede."""
import argparse
import json
import os
from pathlib import Path
import sys
import threading
from urllib.error import HTTPError
from unittest.mock import patch

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'backend'), str(ROOT / 'services/website')]
from app.website_models import current_model, ASSET_ROOT, WEBSITE_MODEL_IDS
from app.website_render import render
import server as site

SCHOOL = {'id': 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'name': 'Colégio Aurora'}
TAGS = dict(google_analytics_id='G-TEST123', google_tag_manager_id='GTM-DEMO12', google_ads_id='AW-123456',
            google_ads_conversion_label='Agenda_teste', meta_pixel_id='1234567890',
            google_site_verification='google-test', meta_domain_verification='meta-test',
            privacy_url='https://example.test/privacidade')
SLOT = dict(id='bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', starts_at='2031-03-14T14:00:00Z')


def fetch(path, *args, visit=None, **kwargs):
    if path.startswith('/api/v1/public/website-model-assets/'):
        return (ASSET_ROOT / Path(path).name).read_bytes(), 'image/jpeg'
    if path.endswith('.css'):
        return b'', 'text/css'
    if path.startswith('/api/v1/institution/icon.png') or path in site.CREDIT_IMAGES:
        return b'', site.CREDIT_IMAGES.get(path, 'image/png')
    if path.startswith('/api/v1/public/website/by-host'):
        model = path.split('?page=')[-1]
        data = dict(school=SCHOOL, website=current_model(model if model in WEBSITE_MODEL_IDS else 'asas')['website'],
                    identity={}, posts=[])
        data['website']['design']['marketing'] = TAGS
        data['html'] = render(data)
        assert '<script' not in data['html']
    elif path == site.VISIT_API:
        data = dict(school=SCHOOL, identity={}, slots=[SLOT])
        if visit:
            if visit['stage'] == 'Conflito':
                raise HTTPError(path, 409, 'ocupado', {}, None)
            data.update(website_marketing=TAGS, status='pending', starts_at=SLOT['starts_at'])
    else:
        raise HTTPError(path, 404, 'indisponível', {}, None)
    return json.dumps(data).encode(), 'application/json'


def exercise(browser, url, output):
    calls, errors = [], []
    context = browser.new_context(locale='pt-BR', viewport=dict(width=1366, height=820), service_workers='block')

    def intercept(route):
        req = route.request
        if req.url.startswith(url + '/'):
            route.continue_()
        else:
            calls.append((req.url, req.headers.get('referer')))
            route.fulfill(status=200, content_type='application/javascript', body='/* Terceiro simulado */')

    context.route('**/*', intercept)
    page = context.new_page()
    page.on('pageerror', lambda err: errors.append(str(err)))
    privacy = page.get_by_role('complementary', name='Preferências de privacidade')
    settings = page.get_by_role('button', name='Preferências de cookies')
    accept = page.get_by_role('button', name='Aceitar', exact=True)
    reject = page.get_by_role('button', name='Recusar', exact=True)
    for model in WEBSITE_MODEL_IDS:
        page.goto(url + '/' + model)
        expect(privacy).to_be_visible()
        assert page.locator('meta[name="google-site-verification"]').get_attribute('content') == 'google-test'
        assert not calls
    page.goto(url + '/?email=contato%40example.test&utm_campaign=visitas-2027&utm_source=ads&utm_term=11922223333#privado')
    expect(privacy).to_be_visible()
    assert not calls
    if output:
        page.screenshot(path=output / 'site-consentimento.png')
    page.set_viewport_size(dict(width=360, height=780))
    assert privacy.evaluate('(e) => e.clientWidth >= e.scrollWidth && e.clientHeight >= e.scrollHeight')
    if output:
        page.screenshot(path=output / 'site-consentimento-celular.png')
    reject.click()
    page.reload()
    expect(privacy).to_be_hidden()
    assert not calls
    settings.click()
    accept.click()
    page.wait_for_load_state('networkidle')
    assert page.url == url + '/?utm_campaign=visitas-2027&utm_source=ads', page.url
    assert len(calls) == 3 and not any(ref for _, ref in calls), calls
    assert page.evaluate('fbq.queue.map(item => [...item]).at(-1)') == ['track', 'PageView']
    assert page.evaluate("dataLayer.filter(a=>a[0]==='event' && a[1]==='page_view').length") == 1
    page.goto(url + '/noticias')
    assert len(calls) == 6
    expect(privacy).to_be_hidden()
    page.goto(url + site.VISIT_PATH)
    expect(page.get_by_role('button', name='Solicitar visita')).to_be_visible()
    assert len(calls) == 6 and not page.locator('script').count()

    def submit_visit(stage):
        page.locator('[name=slot_id]').select_option(SLOT['id'])
        page.locator('[name=stage]').fill(stage)
        page.locator('[name=name]').fill('Responsável fictício')
        page.locator('[name=phone]').fill('11955554444')
        page.locator('[name=email]').fill('contato@example.test')
        page.locator('[name=consent]').check()
        with page.expect_navigation() as result:
            page.get_by_role('button', name='Solicitar visita').click()
        return result.value.status

    assert submit_visit('Conflito') == 409 and not page.locator('script').count() and len(calls) == 6
    assert submit_visit('Série fictícia') == 201 and len(calls) == 9, calls
    assert page.evaluate('fbq.queue.map(item => [...item]).at(-1)') == ['track', 'Lead']
    events = page.evaluate("dataLayer.filter(a=>a[0]==='event').map(a => [...a])")
    assert [e[1] for e in events] == ['generate_lead', 'conversion']
    assert events[-1][2]['send_to'] == 'AW-123456/Agenda_teste'
    payload = page.evaluate('JSON.stringify([fbq.queue,dataLayer])') + repr(calls)
    assert all(v not in payload for v in ['contato', '11955554444', 'fictício', 'fictícia', SLOT['id']])
    page.goto(url + '/')
    settings.click()
    with page.expect_navigation():
        reject.click()
    expect(privacy).to_be_hidden()
    assert len(calls) == 12 and not page.evaluate('window.fbq || window.dataLayer')
    # Autorizar o contato no formulário não equivale a consentir com publicidade.
    page.goto(url + site.VISIT_PATH)
    assert submit_visit('Série fictícia') == 201 and len(calls) == 12
    assert not page.evaluate('window.fbq || window.dataLayer')
    TAGS['meta_pixel_id'] = '1234567891'
    page.goto(url + '/')
    expect(privacy).to_be_visible()
    assert len(calls) == 12 and not errors, (calls, errors)
    context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chromium', default=os.getenv('CHROMIUM_PATH'))
    parser.add_argument('--evidencias', type=Path)
    args = parser.parse_args()
    if args.evidencias:
        args.evidencias.mkdir(parents=True, exist_ok=True)
    with site.ThreadingHTTPServer(('127.0.0.1', 0), site.Handler) as server, patch.multiple(site, fetch=fetch, TOKEN=''):
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=args.chromium, args=['--no-sandbox'])
                exercise(browser, f'http://127.0.0.1:{server.server_port}', args.evidencias)
                browser.close()
        finally:
            server.shutdown()
    print('OK · recusa, aceite, limpeza de URL, publicação, visita 409/201, revogação e troca de configuração.')
