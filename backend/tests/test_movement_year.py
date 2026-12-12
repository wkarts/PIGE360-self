"""O filtro opcional do Gestor deve atuar antes da paginação e respeitar o vínculo escolar."""
from conftest import API
from test_online import draft, online, submit


def another_year(api, catalog):
    year = api.post('/academic-years', {'name': 'Novo ciclo', 'starts_on': '2028-01-01', 'ends_on': '2028-12-31'})
    return api.post('/class-groups', {'name': 'Outra turma', 'unit_id': catalog['unit']['id'],
                                      'academic_year_id': year['id'], 'grade_id': catalog['grade']['id'],
                                      'shift_id': catalog['shift']['id'], 'capacity': 17})


def test_dashboard_scopes_counts_and_recent_rows_before_the_limit(api):
    entries = api.catalogs(capacity=3)
    old = api.enroll(api.student('Matrícula do período anterior'), entries['group'])
    new_group = another_year(api, entries)
    for index in range(7):
        api.post('/enrollments', {'student_id': api.student(f'Aluno de teste {index}')['id'],
                                  'class_group_id': new_group['id'], 'enrolled_on': '2028-01-15'})
    api.student('Sem matrícula')
    api.post('/protocols', {'kind': 'Prazo geral da escola'})
    all_years = api.get('/dashboard')
    assert (all_years['students'], all_years['drafts'], all_years['classes'], all_years['available']) == (9, 8, 2, 20)
    assert old['id'] not in {item['id'] for item in all_years['recent_enrollments']}
    previous = api.get('/dashboard?academic_year_id=' + entries['year']['id'])
    assert (previous['students'], previous['drafts'], previous['classes'], previous['available']) == (1, 1, 1, 3)
    assert [item['id'] for item in previous['recent_enrollments']] == [old['id']]
    assert [item['id'] for item in previous['operations']['activity'] if item['page'] == 'enrollments'] == [old['id']]
    following = api.get('/dashboard?academic_year_id=' + new_group['academic_year_id'])
    assert (following['students'], following['drafts'], following['classes'], following['available']) == (7, 7, 1, 17)
    assert previous['open_protocols'] == following['open_protocols'] == 1
    assert api.get('/dashboard?academic_year_id=') == all_years


def test_admissions_count_uses_the_same_year_as_the_queue(online):
    api = online['api']
    submit(online, draft(online))
    new_group = another_year(api, online['cat'])
    for year_id, expected in [(online['cat']['year']['id'], 1), (new_group['academic_year_id'], 0), ('', 1)]:
        query = '?academic_year_id=' + year_id
        assert api.get('/dashboard' + query)['operations']['counts']['admissions_review'] == expected
        assert api.get('/admissions-summary' + query)['total'] == api.get('/admissions' + query)['total'] == expected


def test_year_cannot_belong_to_another_school(api, client, admin):
    school = client.post('/api/v1/schools', headers=admin,
                         json={'company_id': api.school['company_id'], 'name': 'Outra instituição de teste'})
    year = API(client, admin, school.json()).catalogs()['year']
    for path in ('/dashboard', '/admissions-summary'):
        api.call('GET', path + '?academic_year_id=' + year['id'], expect=404)
