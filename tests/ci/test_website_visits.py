"""Ponte HTTP entre o site e a agenda. Todos os dados e destinos são locais."""
import importlib.util
import json
from pathlib import Path
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import build_opener, ProxyHandler, Request
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location('website_visits_proxy', ROOT/'services/website/server.py')
website = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(website)
HOST = 'escola.example.test'
LOCATION = '/site/agendar-visita'
API = '/api/v1/public/website/visits'
LOGO = '/api/v1/institution/assets/' + 'd'*64 + '.png'
SLOT = {'id': '00000000-1111-4222-8333-444444444444', 'starts_at': '2030-02-04T13:30:00Z'}
FORM = {'slot_id': SLOT['id'], 'stage': 'Fundamental I', 'name': 'Responsável de Teste',
        'email': 'responsavel@example.com', 'phone': '(71) 90000-0000', 'consent': 'yes'}


class Upstream(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def send_result(self):
        data = self.rfile.read(int(self.headers.get('Content-Length', '0')))
        self.server.calls.append((self.command, self.path, self.headers, data))
        status, result = self.server.replies.pop(0)
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps(result).encode())

    do_GET = do_POST = send_result


def serve(handler):
    service = ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=service.serve_forever, daemon=True).start()
    return service, f'http://127.0.0.1:{service.server_port}'


class VisitProxyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.upstream, cls.api = serve(Upstream)
        cls.server, cls.origin = serve(website.Handler)
        for service in (cls.server, cls.upstream):
            cls.addClassCleanup(service.server_close)
            cls.addClassCleanup(service.shutdown)

    def setUp(self):
        self.upstream.calls = []
        self.upstream.replies = []
        self.enterContext(patch.multiple(website, ORIGIN=self.api, TOKEN='synthetic-test-key',
                                         SCHOOL='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'))
        self.brand = {'identity': {'display_name': 'Escola & Companhia', 'logo_url': LOGO,
                                   'primary_color': '#b04452', 'secondary_color': '#223344'},
                      'school': {'phone': '(71) 3000-0000', 'email': 'secretaria@example.test'}}

    def exchange(self, status, *, path=LOCATION, form=None, headers=None):
        req = Request(self.origin + path, data=form,
                      headers={'Host': HOST, 'Origin': 'https://' + HOST, **(headers or {})})
        try:
            response = build_opener(ProxyHandler({})).open(req, timeout=5)
        except HTTPError as exc:
            response = exc
        with response:
            self.assertEqual(response.code, status)
            text = response.read().decode()
            self.assertNotIn('synthetic-test-key', text)
            self.assertNotIn('private upstream error', text)
            self.assertNotIn('http://app:', text)
            return response.headers, text

    def test_get_empty_and_full_agenda_show_scoped_logo_and_public_times(self):
        self.upstream.replies = [(200, {**self.brand, 'slots': []}), (200, {**self.brand, 'slots': [SLOT]})]
        empty, result = self.exchange(200)
        self.assertIn('Não há horários', result)
        self.assertIn(self.brand['school']['email'], result)
        self.assertNotIn('<form', result)
        self.assertIn("form-action 'none'", empty['Content-Security-Policy'])
        headers, page = self.exchange(200)
        self.assertIn("form-action 'self'", headers['Content-Security-Policy'])
        self.assertIn("default-src 'none'", headers['Content-Security-Policy'])
        self.assertEqual(headers['Cache-Control'], 'no-store')
        for expected in [LOGO, '#b04452', '#223344', 'Escola &amp; Companhia', '04/02/2030 às 10:30',
                         'href="/"', 'method="post" action="' + LOCATION + '"',
                         'type="checkbox" name="consent" value="yes" required', SLOT['id']]:
            self.assertIn(expected, page)
        self.assertNotIn('<script', page)
        self.assertEqual([c[:2] for c in self.upstream.calls], [('GET', API), ('GET', API)])
        css_headers, css = self.exchange(200, path='/site/visitas.css')
        self.assertEqual(css_headers['Content-Type'], 'text/css')
        self.assertIn('--institution-font', css)

    def test_public_campaign_links_open_the_clean_agenda(self):
        for path in (LOCATION + '?utm_source=campanha&fbclid=sample', LOCATION + '/'):
            self.upstream.replies = [(200, {**self.brand, 'slots': [SLOT]})]
            _, page = self.exchange(200, path=path)
            self.assertIn(SLOT['id'], page)
            self.assertNotIn('utm_source', page)
        self.assertEqual([c[:2] for c in self.upstream.calls], [('GET', API), ('GET', API)])

    def test_submit_is_fixed_json_never_forwards_browser_credentials(self):
        self.upstream.replies = [(201, {**self.brand, 'status': 'pending', 'starts_at': SLOT['starts_at']})]
        headers, page = self.exchange(201, form=urlencode(FORM).encode(), headers={
            'Cookie': 'session=secret', 'Authorization': 'Bearer sensitive',
            'X-Website-Host': 'another.example.test', 'X-Website-Key': 'untrusted',
            'X-Website-Client-IP': '192.0.2.42', 'X-Forwarded-For': '192.0.2.42',
        })
        self.assertIn(LOGO, page)
        self.assertIn('Solicitação recebida', page)
        self.assertIn('Aguarde a confirmação', page)
        self.assertIn("form-action 'none'", headers['Content-Security-Policy'])
        self.assertNotIn(FORM['name'], page)
        self.assertNotIn(FORM['email'], page)
        self.assertNotIn(FORM['phone'], page)
        method, path, sent, body = self.upstream.calls[0]
        self.assertEqual((method, path), ('POST', API))
        self.assertEqual(sent['Content-Type'], 'application/json')
        self.assertEqual(sent['X-Website-Host'], HOST)
        self.assertEqual(sent['X-Website-Key'], 'synthetic-test-key')
        self.assertEqual(sent['X-Website-Client-IP'], '127.0.0.1')
        for private in ('X-Forwarded-For', 'Cookie', 'Authorization', 'Origin'):
            self.assertIsNone(sent.get(private))
        self.assertEqual(json.loads(body), {**FORM, 'consent': True})

    def test_unkeyed_installation_omits_peer_and_accepts_standard_https_port(self):
        self.upstream.replies = [(201, {**self.brand, 'status': 'pending', 'starts_at': SLOT['starts_at']})]
        with patch.object(website, 'TOKEN', ''):
            self.exchange(201, form=urlencode(FORM).encode(), headers={'Host': HOST + ':443'})
        sent = self.upstream.calls[0][2]
        self.assertEqual(sent['X-Website-Host'], HOST + ':443')
        self.assertIsNone(sent.get('X-Website-Key'))
        self.assertIsNone(sent.get('X-Website-Client-IP'))

    def test_contact_conflict_and_validation_keep_escaped_fields_refresh_slots(self):
        for status in (409, 422):
            alternate = {**SLOT, 'id': '11111111-4444-4111-8333-444444444444'}
            self.upstream.replies = [(status, {'detail': 'private upstream error'}),
                                     (200, {**self.brand, 'slots': [alternate]})]
            _, result = self.exchange(status, form=urlencode({**FORM, 'name': 'Ana "><script>'}).encode())
            self.assertIn('role="alert"', result)
            self.assertIn('Ana &quot;&gt;&lt;script&gt;', result)
            self.assertNotIn(SLOT['id'], result)
            self.assertIn(alternate['id'], result)
            self.assertNotIn('<script>', result)
            self.assertNotIn('checked', result)
            self.assertEqual([c[0] for c in self.upstream.calls[-2:]], ['POST', 'GET'])

    def test_blocks_wrong_origin_unsupported_routes_bad_input_before_api(self):
        form = urlencode(FORM).encode()
        for headers, code in [({'Origin': 'https://escola.example.test.evil.invalid'}, 403),
                              ({'Origin': 'null'}, 403), ({'Sec-Fetch-Site': 'cross-site'}, 403),
                              ({'Origin': 'http://' + HOST}, 403), ({'Content-Type': 'application/json'}, 415)]:
            self.exchange(code, form=form, headers=headers)
        self.exchange(413, form=b'x' * 8193)
        self.exchange(400, form=form + b'&name=another')
        self.exchange(400, form=form + b'&school_id=another')
        for path in ('/', '/agendar-visita', '/site/visitas.css', LOCATION+'?other=true', API):
            self.exchange(404, path=path, form=form)
        self.assertEqual(self.upstream.calls, [])
        self.upstream.replies = [(200, {**self.brand, 'slots': [SLOT]})]
        self.exchange(422, form=urlencode({**FORM, 'consent': ''}).encode())
        self.assertEqual([c[0] for c in self.upstream.calls], ['GET'])

    def test_errors_never_select_a_fallback_school_or_expose_data(self):
        for status, code in [(404, 404), (429, 429), (500, 503)]:
            self.upstream.replies = [(status, {'detail': 'private upstream error'})]
            _, page = self.exchange(code)
            self.assertIn('Voltar ao início', page)
            self.assertNotIn('<form', page)
        self.assertEqual([c[1] for c in self.upstream.calls], [API]*3)

    def test_untrusted_brand_and_contact_are_not_markup(self):
        self.upstream.replies = [(200, {'identity': {'logo_url': 'https://external.example/logo.png',
                                          'display_name': '<script>school</script>',
                                          'primary_color': '#000000}</style><script>alert(1)</script>'},
                                      'school': {'email': '<img src="//evil">'}, 'slots': []})]
        _, page = self.exchange(200)
        self.assertIn('&lt;script&gt;school&lt;/script&gt;', page)
        self.assertIn('&lt;img src=', page)
        self.assertNotIn('<script', page)
        self.assertNotIn('external.example', page)
