"""Diário, revisão de ocorrências, comunicação e busca de assinaturas com dados fictícios."""
from pathlib import Path
import runpy

from playwright.sync_api import expect

ui = runpy.run_path(str(Path(__file__).with_name('e2e-usability.py')))


def seed(api):
    from app import models as m
    from app.db import SessionLocal

    year = api.get('/academic-years')[0]['id']
    group = api.post('/class-groups', {
        'name': '3º Ano A', 'capacity': 25, 'academic_year_id': year,
        'unit_id': api.get('/units')[0]['id'],
        'grade_id': api.post('/grades', {'name': '3º Ano'})['id'],
        'shift_id': api.post('/shifts', {'name': 'Matutino'})['id'],
    })
    template = api.post('/document-templates', {
        'name': 'Declaração de matrícula', 'kind': 'declaration',
        'body': 'Declaramos a matrícula de {{aluno.nome}} em {{escola.nome}}.',
        'academic_year_id': year, 'require_signature': False,
    })
    for name in ('Ana Exemplo', 'Bruno Exemplo'):
        student = api.student(name)
        api.guardian(student)
        enrollment = api.enroll(student, group)
        api.post(f"/document-templates/{template['id']}/issue", {
            'enrollment_id': enrollment['id'], 'confirm_without_values': True})
        with SessionLocal() as db:
            db.get(m.Enrollment, enrollment['id']).status = 'active'
            db.commit()

    api.post('/academic-periods', {
        'academic_year_id': year, 'name': '4º Bimestre', 'active': True,
        'starts_on': '2026-09-01', 'ends_on': '2026-12-20', 'order_index': 4,
    })
    component = api.post('/curriculum-components', {
        'name': 'Língua Portuguesa', 'code': 'LP', 'workload_hours': 160, 'active': True,
    })
    api.post('/diaries', {'class_group_id': group['id'], 'component_id': component['id']})


def check(page, width, output):
    main = page.get_by_role('main')
    diary = main.locator('.diary-workspace')

    def open_area(label, value):
        if diary.locator('.diary-tab-picker').is_visible():
            diary.get_by_label('Área do Diário').select_option(value)
        else:
            ui['button'](diary, label).click()

    def capture(name):
        main.evaluate("el => el.scrollTop = 0")
        ui['layout'](page, name, output)
        issues = main.locator('.diary-workspace, .diary-columns, .x-form, .review-table, .review-toolbar').evaluate_all(
            """items => items.filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
               .map(el => [el.className, el.scrollWidth, el.clientWidth])""")
        assert not issues, (name, width, issues)

    page.evaluate("location.hash = '#/diary'")
    expect(diary.get_by_text('3º Ano A · Língua Portuguesa')).to_be_visible()
    open_area('Configuração', 'setup')
    expect(diary.get_by_role('heading', name='Abrir diário ou vincular professor')).to_be_visible()
    ui['button'](diary, 'Componentes').click()
    expect(diary.get_by_role('heading', name='Abrir diário ou vincular professor')).to_be_hidden()
    diary.get_by_label('Pesquisar componente').fill('lingua')
    expect(diary.get_by_text('Língua Portuguesa', exact=True)).to_be_visible()
    capture('diario-componentes')
    ui['button'](diary, 'Períodos letivos').click()
    expect(diary.get_by_text('4º Bimestre', exact=True)).to_be_visible()
    capture('diario-periodos')
    open_area('Ocorrências', 'occurrences')
    diary.get_by_text('3º Ano A · Língua Portuguesa').click()
    ui['button'](diary, 'Nova ocorrência').click()
    form = diary.locator('form')
    form.get_by_label('Aluno').select_option(index=1)
    form.get_by_label('Período').select_option(index=1)
    form.get_by_label('Data').fill('2026-09-24')
    form.get_by_label('Título').fill(f'Leitura em grupo {width}')
    form.get_by_label('Descrição').fill('Participou da apresentação do livro escolhido pela turma.')
    ui['button'](diary, 'Registrar ocorrência').click()
    summary = diary.locator('summary').filter(has_text=f'Leitura em grupo {width}')
    summary.click()
    ui['button'](diary, 'Editar ou revisar').click()
    form.get_by_label('Situação').select_option('reviewed')
    ui['button'](diary, 'Concluir revisão').click()
    ui['button'](page, 'Finalizar revisão').click()
    expect(summary).to_contain_text('Revisada')
    summary.click()
    expect(ui['button'](diary, 'Preparar comunicado')).to_be_enabled()
    capture('diario-ocorrencias')
    ui['button'](diary, 'Preparar comunicado').click()
    expect(diary.get_by_text('Nenhum responsável com acesso', exact=False)).to_be_visible()
    expect(form.get_by_label('Mensagem')).to_have_value('')
    expect(form.get_by_label('Período de referência')).to_be_disabled()
    expect(ui['button'](diary, 'Disponibilizar no portal')).to_be_disabled()
    capture('diario-comunicacoes')
    ui['button'](diary, 'Cancelar').click()
    page.evaluate("location.hash = '#/pending-signatures'")
    expect(main.get_by_text('Ana Exemplo', exact=True)).to_be_visible()
    capture('assinaturas-pendentes')
    main.get_by_label('Pesquisar aluno ou matrícula').fill('Bruno')
    ui['button'](main, 'Buscar').click()
    expect(main.get_by_text('Ana Exemplo', exact=True)).to_be_hidden()
    expect(main.get_by_text('Bruno Exemplo', exact=True)).to_be_visible()


if __name__ == '__main__':
    ui['run_scenarios'](check, __doc__, [(1366, 900), (390, 844), (320, 720)], seed)
