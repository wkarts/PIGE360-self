"""Menu e atendimento da secretaria em uma escola efêmera, com dados fictícios."""
from datetime import date, timedelta
from pathlib import Path
import runpy
import xml.etree.ElementTree as ET

from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
ui = runpy.run_path(str(ROOT / 'scripts/e2e-usability.py'))


def seed(api):
    student = api.student('Ana Exemplo')
    for kind, status, days, body in (
        ('Declaração escolar', 'in_progress', -2, 'Solicitação de declaração de frequência para o semestre.'),
        ('Histórico escolar', 'waiting', 3, 'Aguardando a conferência de documentos.'),
        ('Atendimento pedagógico', 'open', None, 'Agendar conversa com a coordenação.'),
        ('Atualização cadastral', 'completed', -1, 'Endereço conferido pela secretaria.'),
    ):
        api.post('/protocols', dict(kind=kind, status=status, description=body, student_id=student['id'],
                                    due_on=str(date.today() + timedelta(days=days)) if days else None))


def check(page, width, output):
    sidebar = page.locator('#school-navigation')
    group_icons = sidebar.locator('.nav-group-toggle .nav-icon use')
    icons = group_icons.evaluate_all("items=>items.map(i=>i.getAttribute('href'))")
    assert len(icons) >= 10 and len(icons) == len(set(icons)), icons
    sprite = ET.parse(ROOT / 'frontend/dist/ui-icons.svg')
    names = ['/ui-icons.svg#'+s.get('id') for s in sprite.findall('{*}symbol')]
    assert len(names) == len(set(names))
    menu_icons = sidebar.locator('.nav-icon use').evaluate_all("items=>items.map(i=>i.getAttribute('href'))")
    assert set(menu_icons) <= set(names)
    duplicates = {icon for icon in menu_icons if menu_icons.count(icon) > 1}
    assert not duplicates, duplicates
    for selector in ('#materials-menu', '#stock-menu', '#finance-menu', '#workshops-menu'):
        refs = sidebar.locator(selector+' a use').evaluate_all("items=>items.map(i=>i.getAttribute('href'))")
        assert len(refs) > 1 and len(refs) == len(set(refs)), refs
    links = sidebar.locator('#finance-menu a')
    expect(links.nth(0)).to_have_attribute('href', '#/finOverview')
    expect(links.nth(1)).to_have_attribute('href', '#/banking')
    expect(links.nth(1)).to_have_text('Cobranças')
    if width > 800:
        query = sidebar.get_by_role('searchbox', name='Buscar no menu')
        query.fill('kardex')
        hit = sidebar.locator('.menu-results a[href="#/stockLedger"]')
        expect(hit.locator('use')).to_have_attribute('href', '/ui-icons.svg#ledger')
        query.press('Escape')
        page.get_by_role('button', name='Recolher menu lateral').click()
        toggle = sidebar.get_by_role('button', name='Financeiro', exact=True)
        toggle.click()
        expect(links.nth(1)).to_be_visible()
        ui['layout'](page, 'menu-financeiro', output)
        page.keyboard.press('Escape')
        page.get_by_role('button', name='Expandir menu lateral').click()
    else:
        page.get_by_role('button', name='Abrir menu').click()
    sidebar.locator('a[href="#/protocols"]').click()
    main = page.get_by_role('main')
    form = main.get_by_role('form', name='Pesquisar protocolos')
    rows = main.locator('.protocol-list tbody tr')
    expect(rows).to_have_count(4)
    expect(main.locator('.protocol-list')).to_contain_text('Ana Exemplo')
    expect(main.get_by_text('Prazo vencido', exact=True)).to_have_count(1)
    expect(page.locator('.assistant-launch')).to_be_visible()
    expect(page.locator('button.argws-launcher')).to_be_hidden()
    ui['layout'](page, 'protocolos', output)
    if width <= 800:
        form.get_by_role('button', name='Mais filtros').click()
    form.get_by_label('Somente prazos vencidos').check()
    form.get_by_role('button', name='Aplicar filtros').click()
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text('Declaração escolar')
    form.get_by_role('button', name='Limpar').click()
    expect(rows).to_have_count(4)
    query = form.get_by_role('searchbox')
    query.fill('Histórico')
    query.press('Enter')
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text('Histórico escolar')
    rows.first.get_by_role('button', name='Ver atendimento').click()
    dialog = page.get_by_role('dialog')
    expect(dialog).to_contain_text('Aguardando a conferência')
    ui['layout'](page, 'atendimento', output)
    dialog.get_by_role('button', name='Registrar atendimento').click()
    dialog.get_by_label('Registro do atendimento').fill('Documentação recebida no balcão.')
    dialog.get_by_role('button', name='Salvar', exact=True).click()
    expect(dialog).to_contain_text('Documentação recebida no balcão.')


if __name__ == '__main__':
    ui['run_scenarios'](check, 'Menu e protocolos', [(1366, 850), (768, 1024), (360, 800)], prepare=seed)
