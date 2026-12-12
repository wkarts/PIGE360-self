#!/usr/bin/env python3
"""Native PIGE package and bundled Core, synthetic documents, real Chromium."""
import io
import json
import os
from pathlib import Path
import socket
import sys
import threading
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT/'backend'), str(ROOT/'backend/tests')]
# The real OCR worker starts another Python process. It must resolve the same
# host package when this browser suite is launched from the repository root.
os.environ['PYTHONPATH'] = os.pathsep.join(filter(None, [str(ROOT/'backend'), os.environ.get('PYTHONPATH')]))
import conftest as fixture
from playwright.sync_api import sync_playwright, expect
from reportlab.pdfgen import canvas
from uvicorn import Config, Server


def main():
    evidence = ROOT/'ci-evidence/assistant-embedded'
    evidence.mkdir(parents=True, exist_ok=True)
    sock = socket.socket()
    sock.bind(('127.0.0.1', 0))
    address = f'http://127.0.0.1:{sock.getsockname()[1]}'
    os.environ['APP_URL'] = address
    clients = fixture.client.__wrapped__()
    client = next(clients)
    from app.main import app
    from app.ocr_worker import process_one
    server = Server(Config(app, lifespan='off', access_log=False, log_level='error'))
    thread = threading.Thread(target=server.run, kwargs={'sockets': [sock]}, daemon=True)
    thread.start()
    try:
        for _ in range(100):
            if server.started: break
            time.sleep(.05)
        assert server.started
        sample = io.BytesIO()
        pdf = canvas.Canvas(sample)
        for index, line in enumerate(('DOCUMENTO FICTICIO DE HOMOLOGACAO', 'Nome: Aluno Ficticio Navegador',
                                      'Data de nascimento: 15/05/2018')):
            pdf.drawString(50, 780-index*30, line)
        pdf.save()
        # Responses protocol fixture; original OCR and native services stay real.
        import httpx
        app.state.assistant_operator.state()
        ai = app.state.assistant_operator.ai
        def protocol(request):
            if request.url.path == '/v1/audio/transcriptions':
                return httpx.Response(200, json={'text': 'Transcrição de homologação para revisar.'})
            if request.url.path == '/v1/models':
                return httpx.Response(200, json={'data': [{'id': 'gpt-protocol-fixture'}, {'id': 'audio-protocol-fixture'}]})
            return httpx.Response(200, json={'status': 'completed', 'output': [{'type': 'message', 'role': 'assistant',
                'content': [{'type': 'output_text', 'text': 'Olá! Esta resposta valida o protocolo de conversa em homologação.'}]}]})
        ai.transport = httpx.MockTransport(protocol)
        ai.configure({'revision': 0, 'api_key': 'test-not-real-key', 'model': 'gpt-protocol-fixture', 'enabled': True, 'voice_enabled': True, 'transcription_model': 'audio-protocol-fixture'})
        with sync_playwright() as runtime:
            browser = runtime.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
            for name, width in [('desktop', 1440), ('mobile', 390)]:
                page = browser.new_page(viewport={'width': width, 'height': 900}, locale='pt-BR', permissions=['microphone'])
                errors, external = [], []
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.on('request', lambda request: external.append(request.url) if not request.url.startswith(address) else None)
                page.goto(address, wait_until='networkidle')
                page.get_by_label('E-mail', exact=True).fill('admin@example.com')
                page.get_by_label('Senha', exact=True).fill(fixture.PASSWORD)
                page.get_by_role('button', name='Entrar na aplicação').click()
                launcher = page.get_by_role('button', name='Abrir assistente', exact=True)
                expect(launcher).to_have_count(1)
                floating = page.locator('body > button.argws-launcher')
                expect(floating).to_have_count(1)
                if name == 'mobile':
                    expect(floating).to_be_hidden()
                    expect(page.locator('.topbar').get_by_role('button', name='Abrir assistente', exact=True)).to_be_visible()
                    box = launcher.bounding_box()
                    assert box and min(box['width'], box['height']) >= 44, box
                else:
                    expect(floating).to_be_visible()
                launcher.click()
                expect(page.locator('.topbar .assistant-launch')).to_have_attribute('aria-expanded', 'true')
                panel = page.get_by_role('region', name='Assistente integrado')
                replies=panel.get_by_text('Olá! Esta resposta valida o protocolo', exact=False)
                if name=='desktop':
                    expect(panel.get_by_role('heading', name='Como posso ajudar?', exact=True)).to_be_visible()
                else:
                    # A second viewport resumes this user's existing conversation.
                    expect(replies).to_have_count(3)
                expect(panel.get_by_role('button', name='Enviar', exact=True)).to_be_enabled()
                previous_replies=replies.count()
                panel.get_by_label('Mensagem para o assistente').fill('Consultar alunos')
                panel.get_by_role('button', name='Enviar', exact=True).click()
                expect(replies).to_have_count(previous_replies+1)
                expect(replies.last).to_be_visible()
                for followup in ('Agora consulte o próximo ano letivo.', 'Continue com o ano solicitado.'):
                    panel.get_by_label('Mensagem para o assistente').fill(followup)
                    expect(panel.get_by_role('button', name='Enviar', exact=True)).to_be_enabled()
                    panel.get_by_role('button', name='Enviar', exact=True).click()
                    previous_replies += 1
                    expect(replies).to_have_count(previous_replies+1)
                if width > 600:
                    window = panel.locator('.argws-operator')
                    before = window.bounding_box()
                    panel.get_by_role('button', name='Mover conversa', exact=True).press('Alt+ArrowLeft')
                    assert window.bounding_box()['x'] < before['x']
                    panel.get_by_role('button', name='Redimensionar conversa', exact=True).press('Alt+ArrowLeft')
                    assert window.bounding_box()['width'] < before['width']
                draft = panel.get_by_label('Mensagem para o assistente')
                draft.fill('Texto já digitado.')
                panel.get_by_role('button', name='Gravar mensagem de voz', exact=True).click()
                expect(panel.get_by_text('Gravando', exact=True)).to_be_visible()
                page.wait_for_timeout(400)
                with page.expect_response(lambda response: response.url.endswith('/assistant/v2/transcriptions')) as transcription:
                    panel.get_by_role('button', name='Concluir gravação', exact=True).click()
                assert transcription.value.status == 200, transcription.value.text()
                expect(draft).to_have_value('Texto já digitado.\nTranscrição de homologação para revisar.')
                expect(panel.get_by_text('Pronto para enviar · revise o texto abaixo', exact=True)).to_be_visible()
                expect(panel.get_by_role('button', name='Enviar', exact=True)).to_be_enabled()
                draft.fill('')
                with page.expect_file_chooser() as chooser:
                    panel.get_by_role('button', name='Anexar arquivos', exact=True).click()
                with page.expect_response(lambda response: response.url.endswith('/assistant/v2/attachments') and response.request.method=='POST') as upload:
                    chooser.value.set_files({'name': name+'-aluno-ficticio.pdf',
                        'mimeType': 'application/pdf', 'buffer': sample.getvalue()+b'\n% viewport '+name.encode()+b'\n'})
                assert upload.value.status==200, upload.value.text()
                expect(panel.get_by_role('checkbox', name=name+'-aluno-ficticio.pdf ·', exact=False)).to_be_checked()
                def is_analysis(response):
                    return response.url.endswith('/assistant/v2/attachments/analyze') and response.request.method == 'POST'
                page.screenshot(path=str(evidence/(name+'-before-analysis.png')))
                with page.expect_response(is_analysis) as first_analysis:
                    panel.get_by_role('button', name='Analisar seleção').click()
                initial = first_analysis.value.json()
                assert initial['items'][0]['ocr']['status'] in {'queued', 'succeeded'}, initial
                # Consume the host's real local OCR queue, without replacing any parser.
                for _ in range(10):
                    if not process_one(): break
                with page.expect_response(is_analysis) as processed_analysis:
                    panel.get_by_role('button', name='Analisar seleção').click()
                processed = processed_analysis.value.json()
                assert processed['items'][0]['ocr']['status'] == 'succeeded', processed
                draft = panel.get_by_role('button', name='Revisar cadastro de aluno extraído').first
                expect(draft).to_be_visible()
                draft.click()
                expect(panel.get_by_role('button', name='Preparar prévia')).to_be_visible()
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'), name
                page.screenshot(path=str(evidence/(name+'.png')), full_page=True)
                assert not errors, errors
                assert not external, external
                page.close()
            browser.close()
        auth = fixture.admin.__wrapped__(client)
        school = client.get('/api/v1/schools', headers=auth).json()[0]
        api = fixture.API(client, auth, school)
        assert api.get('/students')['total'] == 0
        # A failed Core state accessor cannot prevent the independent manual route.
        original = app.state.assistant_operator.state
        def unavailable(): raise RuntimeError('Synthetic unavailable Core')
        app.state.assistant_operator.state = unavailable
        try:
            student = api.student('Aluno manual com Core indisponível')
            assert api.get('/students/'+student['id'])['id'] == student['id']
        finally:
            app.state.assistant_operator.state = original
        lock = json.loads((ROOT/'backend/app/_assistant_vendor/core.lock.json').read_text())
        (evidence/'result.json').write_text(json.dumps({'desktop': True, 'mobile': True, 'native_ocr': True, 'model_protocol_fixture': True,
            'conversation_resumed_on_mobile': True, 'three_consecutive_messages': True, 'draggable_resizable_conversation': True, 'records_before_approval': 0, 'manual_without_core': True, 'external_requests': 0,
            'core_version': lock['version'], 'core_revision': lock['revision'], 'core_sha256': lock['sha256']}, indent=2)+'\n')
    except Exception as exc:
        (evidence/'failure.json').write_text(json.dumps({'error': str(exc), 'synthetic_only': True}, ensure_ascii=False, indent=2)+'\n')
        try:
            if 'page' in locals() and not page.is_closed():
                page.screenshot(path=str(evidence/'failure.png'), full_page=True)
        except Exception:
            pass
        raise
    finally:
        server.should_exit = True
        thread.join(10)
        clients.close()


if __name__ == '__main__': main()
