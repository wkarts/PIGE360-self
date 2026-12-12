"""O opt-in pertence apenas ao site público atendido pelo domínio cadastrado."""
import importlib.util
import json
from pathlib import Path
import re
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import urlopen
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location('website_marketing_proxy', ROOT / 'services/website/server.py')
site = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(site)
HTML = b'<html><head></head><body><main>Teste</main><footer></footer></body></html>'
SCHOOL = {'id': 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'}


def page(tags, body=HTML):
    return site.marketing_page(body, {'school': SCHOOL, 'website': {'design': {'marketing': tags}}})


class MarketingTest(unittest.TestCase):
    def test_default_verification_and_invalid_config_load_no_script(self):
        self.assertEqual(page({}), (HTML, None))
        html, policy = page(dict(google_site_verification='abc-def', meta_domain_verification='meta_123'))
        self.assertIn(b'<meta name="google-site-verification" content="abc-def">', html)
        self.assertIn(b'<meta name="facebook-domain-verification" content="meta_123">', html)
        self.assertNotIn(b'<script', html)
        self.assertIsNone(policy)
        for invalid in [dict(script='html'), dict(google_ads_conversion_label='missingID'),
                        dict(google_ads_id='AW-1'), dict(meta_pixel_id='123456;'),
                        dict(google_tag_manager_id='GTM-FAKE?x=1'), dict(google_analytics_id='G-TEST<script>'),
                        dict(meta_domain_verification='bad"'), dict(privacy_url='https://user@example.test/'),
                        dict(privacy_url='javascript:alert(1)'), dict(privacy_url='https://example.test/%0A')]:
            self.assertEqual(page({'google_analytics_id': 'G-ABCD', **invalid}), (HTML, None))

    def test_service_csp_per_provider_and_nonce_per_response(self):
        for tags, required, absent in [
            (dict(meta_pixel_id='12345678'), 'connect.facebook.net', 'google'),
            (dict(google_analytics_id='G-ABCD'), 'www.google-analytics.com', 'doubleclick.net'),
            (dict(google_ads_id='AW-123456'), 'googleads.g.doubleclick.net', 'facebook'),
            (dict(google_tag_manager_id='GTM-TEST'), 'www.googletagmanager.com', 'facebook'),
        ]:
            html, policy = page(tags)
            nonce = re.search(rb'<script nonce="([^"]+)"', html)[1].decode()
            script_policy = next(v for v in policy.split(';') if 'script-src' in v)
            self.assertIn("'nonce-" + nonce + "'", script_policy)
            self.assertNotIn("unsafe", script_policy)
            self.assertNotIn("*", script_policy)
            self.assertNotIn(nonce, page(tags)[1])
            self.assertIn(required, policy)
            self.assertNotIn(absent, policy)
            self.assertIn(b'data-cookie-settings', html)

    def test_editorial_image_hosts_never_become_script_or_connection_origins(self):
        tags = {'meta_pixel_id': '123456789'}
        source = HTML.replace(b'<main>', b'<main><img src="https://fotos.example.test/abc.jpg"><input type="radio">')
        result, policy = page(tags, source)
        self.assertIn(b'data-event="page"', result)
        self.assertEqual([v.split()[0] for v in policy.split(';') if 'fotos.example.test' in v], ['img-src'])
        self.assertNotIn('https:;', policy)
        form = source.replace(b'type="radio"', b'type="email"')
        self.assertEqual(page(tags, form), (form, None))

    def test_no_marketing_on_form_or_legacy_school_fallback(self):
        tags = {'meta_pixel_id': '123456789', 'google_site_verification': 'example'}
        form = HTML.replace(b'<main>', b'<main><form method="post"></form>')
        self.assertEqual(page(tags, form), (form, None))
        server = site.ThreadingHTTPServer(('127.0.0.1', 0), site.Handler)
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        published = json.dumps({'school': SCHOOL, 'website': {'design': {'marketing': tags}},
                                'html': HTML.decode()}).encode()
        url = f'http://127.0.0.1:{server.server_port}/'
        missing = HTTPError('/', 404, 'missing', {}, None)
        with patch.multiple(site, SCHOOL=SCHOOL['id'], TOKEN=''), patch.object(site, 'fetch', side_effect=[
                missing, (published, 'application/json'), (published, 'application/json')]):
            with urlopen(url, timeout=4) as legacy:
                self.assertEqual(legacy.read(), HTML)
                self.assertNotIn('script-src', legacy.headers['Content-Security-Policy'])
            with urlopen(url, timeout=4) as public:
                self.assertIn(b'data-event="page"', public.read())
                self.assertEqual('no-referrer', public.headers['Referrer-Policy'])
                self.assertIn('connect.facebook.net', public.headers['Content-Security-Policy'])
