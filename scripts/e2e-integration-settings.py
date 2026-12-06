#!/usr/bin/env python3
"""Desktop/mobile smoke: real Gestor, temporary school and simulated Connect responses."""
import os
from pathlib import Path
import socket
import sys
import tempfile
import threading
import time

import httpx
from playwright.sync_api import expect, sync_playwright
from uvicorn import Config, Server

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT/'backend'), str(ROOT/'backend/tests')]
import conftest as fixture


def main():
    out = Path(os.environ.get('PIGE_INTEGRATION_SETTINGS_EVIDENCE', tempfile.mkdtemp(prefix='pige-integrations-evidence-')))
    out.mkdir(parents=True, exist_ok=True)
    sock = socket.socket()
    sock.bind(('127.0.0.1', 0))
    origin = f'http://127.0.0.1:{sock.getsockname()[1]}'
    os.environ['APP_URL'] = origin
    clients = fixture.client.__wrapped__()
    next(clients)
    from app.main import app
    app.state.assistant_operator.state()
    ai = app.state.assistant_operator.ai
    def models(request):
        assert request.method == 'GET' and request.url.path == '/v1/models'
        return httpx.Response(200, json={'data': [
            {'id': 'modelo-original-fixture'}, {'id': 'modelo-ficticio-sem-envio'},
            {'id': 'transcricao-fixture'},
        ]})
    ai.transport = httpx.MockTransport(models)
    ai.configure({'revision': 0, 'api_key': 'test-not-real-key', 'model': 'modelo-original-fixture'})
    server = Server(Config(app, lifespan='off', access_log=False, log_level='warning'))
    thread = threading.Thread(target=server.run, kwargs={'sockets': [sock]}, daemon=True)
    thread.start()
    try:
        for _ in range(100):
            if server.started:
                break
            time.sleep(.05)
        assert server.started
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
            for device, width in [('desktop', 1440), ('mobile', 390)]:
                page = browser.new_page(viewport={'width': width, 'height': 1000}, locale='pt-BR')
                issues, writes, external = [], [], []
                page.set_default_timeout(8000)
                page.on('pageerror', lambda exc: issues.append(str(exc)))

                def inspect(route):
                    req = route.request
                    if not req.url.startswith(origin+'/'):
                        external.append(req.url)
                        route.abort()
                    elif '/api/v1/schools/' in req.url and any(
                        part in req.url for part in ('/notification-email', '/mailcow/', '/connect', '/email/webmail-default', '/assistant/v2/settings')
                    ) and req.method not in {'GET', 'HEAD', 'OPTIONS'}:
                        writes.append((req.method, req.url))
                        route.abort()
                    elif req.url.endswith('/connect'):
                        route.fulfill(json={
                            'config': {'configured': True, 'base_url': 'https://connect.example.test',
                                       'effective_host': 'connect.example.test', 'instance_prefix': 'PIGE',
                                       'api_key_configured': True},
                            'items': [{'id': 'local-fixture', 'display_name': 'Secretaria de teste',
                                       'name': 'pige-escola-teste', 'managed_by_pige360': True, 'preferred_for_school': True,
                                       'connection_state': 'open', 'remote_configured': True,
                                       'phone': '+5575999990000'}], 'units': [],
                        })
                    else:
                        route.continue_()

                page.route('**/*', inspect)
                page.goto(origin)
                page.get_by_label('E-mail', exact=True).fill('admin@example.com')
                page.get_by_label('Senha', exact=True).fill(fixture.PASSWORD)
                page.get_by_role('button', name='Entrar na aplicação').click()
                expect(page.get_by_role('heading', name='Visão geral', exact=True)).to_be_visible()
                # Navigation via normal app hash; the school remains the synthetic one in this fixture.
                page.evaluate("location.hash='#/email'")
                email = page.get_by_role('region', name='Parâmetros de e-mail')
                expect(email.get_by_role('tab', name='Envio de avisos')).to_have_attribute('aria-selected', 'true')
                email.get_by_role('button', name='Configurar envio').click()
                mode = email.get_by_label('Modo de envio', exact=True)
                mode.select_option('school')
                mailboxes = email.get_by_role('tab', name='Caixas institucionais')
                mailboxes.click()
                expect(email.get_by_role('heading', name='E-mail institucional')).to_be_visible()
                email.get_by_role('tab', name='Envio de avisos').click()
                expect(mode).to_have_value('school')
                email.get_by_role('button', name='Cancelar', exact=True).click()
                expect(email.get_by_text('Descartar as alterações não salvas no envio de avisos?', exact=True)).to_be_visible()
                expect(email.get_by_role('dialog')).to_have_count(0)
                email.get_by_role('button', name='Continuar editando').click()
                expect(mode).to_have_value('school')
                email.get_by_role('button', name='Cancelar', exact=True).click()
                email.get_by_role('button', name='Descartar alterações').click()
                expect(mode).to_have_count(0)
                page.screenshot(path=str(out/f'{device}-email.png'), full_page=True)
                mailboxes.click()
                host = email.get_by_label('Endereço do servidor de e-mail')
                host.fill('https://mail-escola.example.test')
                email.get_by_role('button', name='Cancelar', exact=True).click()
                email.get_by_role('button', name='Continuar editando').click()
                expect(host).to_have_value('https://mail-escola.example.test')
                mailboxes.focus()
                page.keyboard.press('ArrowRight')
                expect(email.get_by_role('tab', name='Webmail', exact=True)).to_be_focused()
                expect(email.get_by_role('heading', name='Webmail padrão da instituição')).to_be_visible()
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')

                page.evaluate("location.hash='#/connect'")
                connect = page.get_by_role('region', name='Configurações do WhatsApp')
                expect(connect.get_by_role('heading', name='Instâncias da instituição')).to_be_visible()
                open_details = connect.get_by_role('button', name='Gerenciar instância')
                expect(open_details).to_have_attribute('aria-expanded', 'false')
                expect(connect.get_by_role('button', name='Gerar QR Code')).to_be_hidden()
                open_details.click()
                expect(connect.get_by_role('button', name='Gerar QR Code')).to_be_visible()
                phone = connect.get_by_label('Telefone da instância', exact=True).filter(visible=True)
                phone.fill('+5575999990001')
                connect.get_by_role('tab', name='Adicionar').click()
                expect(connect.get_by_role('heading', name='Adicionar uma instância')).to_be_visible()
                connect.get_by_role('tab', name='Fila de mensagens').click()
                expect(connect.get_by_role('heading', name='Fila operacional do WhatsApp')).to_be_visible()
                connect.get_by_role('tab', name='Instâncias').click()
                expect(phone).to_have_value('+5575999990001')
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
                page.evaluate('window.scrollTo(0,0)')
                page.screenshot(path=str(out/f'{device}-whatsapp.png'), full_page=True)

                page.evaluate("location.hash='#/assistant'")
                settings = page.get_by_role('region', name='Configurações do assistente', exact=True)
                expect(settings.get_by_role('heading', name='Parâmetros do agente')).to_be_visible()
                expect(settings).not_to_contain_text('OpenAI')
                expect(settings.get_by_role('button', name='Salvar configurações')).to_be_enabled()
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
                model = settings.get_by_role('combobox', name='Modelo do agente', exact=True)
                expect(model.locator('option')).to_have_count(4)
                original_model = model.input_value()
                model.select_option('modelo-ficticio-sem-envio')
                settings.get_by_role('button', name='Descartar edição').click()
                expect(settings.get_by_text('Descartar as alterações não salvas do assistente?')).to_be_visible()
                settings.get_by_role('button', name='Continuar editando').click()
                expect(model).to_have_value('modelo-ficticio-sem-envio')
                settings.get_by_role('button', name='Descartar edição').click()
                settings.get_by_role('button', name='Descartar alterações').click()
                expect(model).to_have_value(original_model)
                page.evaluate('window.scrollTo(0,0)')
                page.screenshot(path=str(out/f'{device}-assistant.png'), full_page=True)
                assert not writes, writes
                assert not external, external
                assert not issues, issues
                page.close()
            browser.close()
        print(f'Configurações do Gestor: desktop e mobile passaram; capturas em {out}.')
    finally:
        server.should_exit = True
        thread.join(timeout=10)
        clients.close()


if __name__ == '__main__':
    main()
