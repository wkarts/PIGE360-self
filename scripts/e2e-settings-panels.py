"""Painéis da administração e integrações em uma escola local com dados fictícios."""
from pathlib import Path
import runpy

from playwright.sync_api import expect


ui = runpy.run_path(str(Path(__file__).with_name('e2e-usability.py')))


def seed(api):
    api.post('/grades', {'name': 'Ensino Fundamental'})
    api.post('/shifts', {'name': 'Matutino'})


def check(page, width, output):
    main = page.get_by_role('main')

    def open_page(route, heading):
        page.evaluate("route => location.hash = '#/' + route", route)
        expect(main.get_by_role('heading', name=heading, exact=True)).to_be_visible()

    def capture(view):
        ui['layout'](page, view, output)
        overflow = main.locator(
            '.settings-panel, .admin-records, .argws-settings, .integration-settings, '
            '.admin-card, .x-card, .censo-panel, .actions, fieldset'
        ).evaluate_all("""boxes => boxes.filter(b => b.clientWidth && b.scrollWidth > b.clientWidth + 1)
            .map(b => [b.className || b.tagName, b.scrollWidth, b.clientWidth])""")
        assert not overflow, (view, width, overflow)

    open_page('audit', 'Histórico de operações')
    table = main.get_by_role('table', name='Operações da instituição')
    details = table.get_by_role('button', name='Detalhes', exact=True).first
    expect(details).to_be_enabled()
    expect(table.get_by_role('columnheader')).to_have_count(5)
    capture('auditoria')
    details.click()
    expect(table.get_by_text('Endereço de origem', exact=True)).to_be_visible()
    capture('detalhes-auditoria')
    details.click()
    expect(table.get_by_text('Endereço de origem', exact=True)).to_be_hidden()

    open_page('diagnostics', 'Serviços')
    jump = main.get_by_role('button', name='Ir aos eventos', exact=True)
    expect(jump).to_be_enabled()
    capture('diagnostico')
    jump.click()
    expect(main.get_by_role('heading', name='Investigar eventos')).to_be_focused()
    capture('eventos')

    open_page('legacy-import', 'Acesso à portabilidade')
    expect(main.get_by_role('heading', name='Backup completo da instalação')).to_be_visible()
    expect(main.get_by_role('button', name='Analisar arquivo')).to_be_disabled()
    capture('portabilidade')

    open_page('certificate', 'Avisos de vencimento')
    expect(main.locator('#a1-certificate-file')).to_be_visible()
    expect(main.get_by_role('button', name='Salvar certificado')).to_be_disabled()
    capture('certificado-a1')

    open_page('educacenso', 'Seleção da coleta')
    history = main.get_by_role('button', name='Histórico', exact=True)
    expect(history).to_be_enabled()
    capture('educacenso')
    history.click()
    expect(main.get_by_role('heading', name='Histórico de rascunhos')).to_be_visible()

    open_page('assistant', 'Parâmetros do agente')
    expect(main.get_by_role('button', name='Salvar configurações')).to_be_enabled()
    capture('assistente')

    open_page('email', 'Envio de notificações')
    main.get_by_role('button', name='Configurar envio').click()
    main.get_by_label('Modo de envio', exact=True).select_option('school')
    expect(main.get_by_label('Servidor SMTP', exact=True)).to_be_visible()
    capture('envio-email')
    main.get_by_role('tab', name='Caixas institucionais').click()
    expect(main.get_by_role('heading', name='E-mail institucional', exact=True)).to_be_visible()
    capture('caixas-email')
    main.get_by_role('tab', name='Webmail', exact=True).click()
    expect(main.get_by_role('heading', name='Webmail padrão da instituição')).to_be_visible()
    capture('webmail')


if __name__ == '__main__':
    ui['run_scenarios'](check, 'Administração e integrações',
                        [(1366, 900), (768, 1024), (320, 720)], prepare=seed)
