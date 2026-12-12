"""Ano letivo do Gestor com duas instituições, duas turmas e dados exclusivamente sintéticos."""
from pathlib import Path
import runpy
from uuid import uuid4

from playwright.sync_api import expect

ui = runpy.run_path(str(Path(__file__).with_name('e2e-usability.py')))


def seed(api):
    from conftest import API
    # A elegibilidade local exibe o envelope no menu. Nenhum servidor de e-mail é consultado.
    api.call('PUT', '/mailcow/config', {'enabled': True, 'base_url': 'https://mail.example.test',
                                       'domain': 'example.com', 'api_key': uuid4().hex,
                                       'default_quota_mb': 2048})
    other = api.client.post('/api/v1/schools', headers=api.headers,
                            json={'name': 'Unidade de Teste', 'company_id': api.school['company_id']})
    assert other.status_code == 201
    API(api.client, api.headers, other.json()).catalogs(year='2028')
    year = api.get('/academic-years')[0]
    group = {'unit_id': api.get('/units')[0]['id'],
             'grade_id': api.post('/grades', {'name': '3º Ano'})['id'],
             'shift_id': api.post('/shifts', {'name': 'Matutino'})['id']}
    for period, suffix in ((year, '2026'), (api.post('/academic-years', {
            'name': 'Ano letivo 2027', 'starts_on': '2027-01-01', 'ends_on': '2027-12-31'}), '2027')):
        classroom = api.post('/class-groups', {**group, 'academic_year_id': period['id'],
                                              'name': 'Turma ' + suffix, 'capacity': 20})
        api.enroll(api.student('Estudante ' + suffix), classroom)
        api.post('/admission-campaigns', {'slug': 'ingresso-' + suffix, 'title': 'Ingresso ' + suffix,
                                         'class_group_ids': [classroom['id']], 'opens_on': suffix + '-01-01',
                                         'closes_on': suffix + '-12-01', 'active': False,
                                         'privacy_notice': 'Dados de testes da instituição para avaliação das inscrições.'})


def check(page, width, output):
    main = page.get_by_role('main')
    switch = page.get_by_role('combobox', name='Ano letivo de movimento')
    school = page.get_by_role('combobox', name='Selecionar escola')
    expect(switch).to_be_enabled()
    expect(switch).to_have_value('')
    expect(switch).to_have_attribute('aria-keyshortcuts', 'F8')
    expect(main.locator('.dashboard-enrollment-link')).to_have_count(2)
    expect(page.locator('nav a[href="#/webmail"] use')).to_have_attribute('href', '/ui-icons.svg#webmail')

    def activate(route):
        page.evaluate("route => location.hash = '#/' + route", route)
        expect(page.locator('aside a[aria-current="page"]')).to_have_attribute('href', '#/' + route)
        expect(page.locator('.app-root')).to_have_attribute('aria-busy', 'false')

    if width > 800:
        page.keyboard.press('F8')
        expect(switch).to_be_focused()
        page.keyboard.press('Escape')
        ui['layout'](page, 'atalho-f8', output)
    year = switch.select_option(label='Ano letivo 2027')[0]
    expect(main.locator('.dashboard-enrollment-link')).to_have_count(1)
    expect(main.locator('.dashboard-enrollment-link')).to_have_text('Estudante 2027')
    ui['layout'](page, 'ano-letivo', output)
    activate('enrollments')
    local_year = main.locator('.list-filters select[aria-label="Ano letivo"]')
    expect(local_year).to_have_value(year)
    expect(main.locator('tbody')).to_contain_text('Estudante 2027')
    expect(main.locator('tbody')).not_to_contain_text('Estudante 2026')
    if width > 800:
        ui['layout'](page, 'matriculas-ano', output)
        local_year.select_option('')
        main.get_by_role('button', name='Aplicar filtros').click()
        expect(main.locator('tbody')).to_contain_text('Estudante 2026')
        expect(switch).to_have_value(year)
        main.get_by_role('button', name='Assistente de matrícula').click()
        wizard = page.get_by_role('dialog', name='Assistente de matrícula')
        wizard.get_by_role('button', name='Selecionar', exact=True).first.click()
        wizard.get_by_role('button', name='Avançar').click()
        expect(wizard.get_by_label('Período destino', exact=True)).to_have_value(year)
        wizard.get_by_role('button', name='Fechar janela').click()
        wizard.get_by_role('button', name='Descartar alterações').click()
        expect(wizard).to_have_count(0)
        activate('documents')
        expect(local_year).to_have_value(year)
        activate('reports')
        report_year = main.locator('.report-secondary label').filter(has_text='Ano letivo').locator('select')
        expect(report_year).to_have_value(year)
    activate('academic')
    expect(main.locator('tbody')).to_contain_text('Turma 2027')
    expect(main.locator('tbody')).not_to_contain_text('Turma 2026')
    switch.select_option('')
    expect(main.locator('tbody')).to_contain_text('Turma 2026')
    expect(main.locator('tbody')).to_contain_text('Turma 2027')
    activate('enrollments')
    expect(main.locator('tbody')).to_contain_text('Estudante 2026')
    switch.select_option(year)
    activate('online')
    main.get_by_role('button', name='Processos e link público').click()
    expect(main.locator('.admissions-process')).to_have_count(1)
    expect(main.locator('.admissions-process')).to_contain_text('Ingresso 2027')
    main.get_by_role('button', name='+ Novo processo').click()
    name = main.get_by_label('Nome do processo', exact=True)
    name.fill('Rascunho em andamento')
    switch.select_option('')
    expect(name).to_have_value('Rascunho em andamento')
    expect(main.get_by_label('Período letivo do processo')).to_have_value(year)
    main.get_by_role('button', name='Voltar aos processos').click()
    page.get_by_role('dialog').get_by_role('button', name='Descartar e voltar').click()
    expect(main.locator('.admissions-process')).to_have_count(2)
    if width > 800:
        activate('dashboard')
        switch.select_option(year)
        expect(main.locator('.dashboard-enrollment-link')).to_have_count(1)
        initial = school.input_value()
        school.select_option(label='Unidade de Teste')
        expect(switch.locator('option')).to_have_count(2)
        expect(switch).to_have_value('')
        school.select_option(initial)
        expect(switch).to_have_value(year)
        expect(main.locator('.dashboard-enrollment-link')).to_have_count(1)
        switch.select_option('')
        expect(main.locator('.dashboard-enrollment-link')).to_have_count(2)


if __name__ == '__main__':
    ui['run_scenarios'](check, 'Ano letivo e F8', [(1366, 768), (820, 760), (768, 1024), (360, 800), (320, 740)], prepare=seed)
