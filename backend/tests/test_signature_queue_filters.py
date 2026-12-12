"""Pesquisa e ano são aplicados antes da paginação das filas de assinaturas."""
from urllib.parse import urlencode


def test_signature_queue_filters(api):
    catalog = api.catalogs(capacity=3, year='2027')
    template = api.post('/document-templates', {
        'name': 'Comprovante escolar', 'kind': 'declaration',
        'body': 'Declaração de {{aluno.nome}} junto a {{escola.nome}}.',
        'academic_year_id': catalog['year']['id'], 'require_signature': False,
    })
    for name in ('Ana Teste', 'Bruno Teste'):
        student = api.student(name)
        api.guardian(student)
        enrollment = api.enroll(student, catalog['group'])
        api.post(f"/document-templates/{template['id']}/issue", {
            'enrollment_id': enrollment['id'], 'confirm_without_values': True})
    path = '/issued-documents/signatures/unsigned?'
    query = {'limit': 1, 'academic_year_id': catalog['year']['id']}
    assert api.get(path + urlencode(query))['total'] == 2
    assert api.get(path + urlencode({**query, 'q': 'ana'}))['items'][0]['student_name'] == 'Ana Teste'
    found = api.get(path + urlencode({**query, 'q': enrollment['number']}))
    assert found['total'] == 1
    assert found['items'][0]['template_name'] == template['name']
    assert found['items'][0]['enrollment_number'] == enrollment['number']
    assert api.get(path + 'q=%25')['total'] == 0
    assert api.get(path + 'academic_year_id=outro')['total'] == 0
    api.call('GET', path + 'q=' + 'X' * 161, expect=422)
