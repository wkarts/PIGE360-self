"""Prévia, configuração isolada por escola e arquivos gerados pelo editor de relatórios."""
from io import BytesIO
from uuid import uuid4

import pytest
from pypdf import PdfReader

from test_profiles import create_user, login
from test_enrollment_form_complete import issue_form


def block(text, **style):
    return {'text': text, 'rich_text': {'version': 1, 'paragraphs': [
        {'align': 'center', 'runs': [{'text': line, **style}]} for line in text.split('\n')
    ]}}


def read_pdf(response):
    assert response.headers['content-type'] == 'application/pdf'
    assert response.headers['cache-control'] == 'no-store'
    pages = PdfReader(BytesIO(response.content)).pages
    return ' '.join(' '.join(p.extract_text().split()) for p in pages)


@pytest.mark.parametrize(('family', 'model'), [
    ('bulletins', 'integrated'), ('bulletins', 'panel'), ('bulletins', 'journey'),
    ('diary', 'integrated'), ('management', 'integrated'), ('records', 'integrated'),
    ('enrollment', 'integrated')
])
def test_model_preview_does_not_update_school(api, family, model):
    prefs = api.get('/report-preferences')
    key = 'records' if family == 'enrollment' else family
    declaration = block('Aluno {{aluno.nome}}', bold=True, italic=True, size=14)
    sample = {**prefs, 'bulletin': model, 'report_texts': {
        key: {'opening': block('Abertura visual {{escola.nome}}', color='#a45000', underline=True),
              'closing': block('Encerramento visual', font='mono')}},
        'enrollment_declarations': declaration['text'], 'enrollment_declarations_rich_text': declaration['rich_text']}
    result = api.post('/report-preferences/preview.pdf', {'family': family, 'preferences': sample}, 200)
    text = read_pdf(result)
    assert 'PRÉVIA' in text
    assert 'Abertura visual ' + api.school['name'] in text
    assert 'Encerramento visual' in text
    assert 'Dados de exemplo' in text and '{{' not in text
    assert ('Aluno Estudante de exemplo' in text) == (family == 'enrollment')
    assert api.get('/report-preferences') == prefs


def test_management_blocks_persist_and_guard_legacy_updates(api):
    prefs = api.get('/report-preferences')
    opening = block('Aviso {{escola.nome}}', bold=True, size=14)
    # Um marcador pode atravessar trechos com formatações diferentes.
    opening['rich_text']['paragraphs'][0]['runs'] = [
        {'text': 'Aviso {{escola.', 'bold': True}, {'text': 'nome}}', 'italic': True}]
    closing = block('Final {{relatorio.titulo}}\n', font='serif')
    data = {**prefs, 'report_texts': {'management': {'opening': opening, 'closing': closing},
                                    'records': {'opening': block('Somente nas fichas')}}}
    saved = api.call('PUT', '/report-preferences', data)
    assert saved['version'] == prefs['version'] + 1
    assert saved['report_texts']['management'] == data['report_texts']['management']
    api.call('PUT', '/report-preferences', data, 409)
    updated = api.call('PUT', '/report-preferences', {'version': saved['version'], 'color': '#123456'})
    assert updated['report_texts'] == saved['report_texts']
    result = api.get('/reports/management/enrollments.pdf?date_from=2026-01-01&date_to=2026-02-10')
    text = read_pdf(result)
    assert 'Aviso ' + api.school['name'] in text
    assert 'Final Matrículas' in text
    assert 'Somente nas fichas' not in text and '{{' not in text
    assert text.index('Aviso') < text.index('Detalhamento') < text.index('Final Matrículas')


def test_school_registration_does_not_disclose_report_templates_to_profiles(api, client):
    assert 'report_preferences' not in api.school
    sample = block('Abertura exclusiva do modelo escolar', bold=True)
    saved = api.call('PUT', '/report-preferences', {
        'version': api.school['version'], 'report_texts': {'records': {'opening': sample}},
        'enrollment_declarations': 'Declaração exclusiva da ficha de matrícula',
    })
    school = api.patch('', {'version': saved['version'], 'data': {
        'company_id': api.school['company_id'], 'name': 'Escola com documentos personalizados',
    }})
    assert 'report_preferences' not in school
    email = str(uuid4()) + '@example.com'
    create_user(client, api.headers, name='Consulta', email=email, role='viewer',
                school_id=school['id'], person_id=None)
    viewer = login(client, email, 'Profile-Test-Password-2026!')
    for headers in (viewer, api.headers):
        result = client.get('/api/v1/schools', headers=headers)
        assert result.status_code == 200
        item = next(entry for entry in result.json() if entry['id'] == school['id'])
        assert item.keys() == school.keys()
        for key in ('id', 'name', 'company_id', 'active', 'version'):
            assert item[key] == school[key]
        assert 'report_preferences' not in item and sample['text'] not in result.text
        assert saved['enrollment_declarations'] not in result.text
    assert client.get(api.base + '/report-preferences', headers=viewer).status_code == 403
    assert api.get('/report-preferences') == {**saved, 'version': school['version']}


def test_declarations_edit_keeps_issued_pdf_and_plain_clients_compatible(api):
    catalog = api.catalogs()
    child = api.student('Estudante da ficha')
    enrollment = api.enroll(child, catalog['group'])
    prefs = api.get('/report-preferences')
    declaration = block('Conferência de {{aluno.nome}}', underline=True, size=12)
    saved = api.call('PUT', '/report-preferences', {**prefs,
        'enrollment_declarations': declaration['text'], 'enrollment_declarations_rich_text': declaration['rich_text'],
        'report_texts': {'records': {'opening': block('Ficha personalizada'), 'closing': block('Fim da ficha')}}})
    issued, content, _, text = issue_form(api, child, enrollment)
    assert 'Conferência de Estudante da ficha' in text and '{{' not in text
    assert text.index('Ficha personalizada') < text.index('Conferência de Estudante') < text.index('Fim da ficha')
    updated = api.call('PUT', '/report-preferences', {'version': saved['version'], 'enrollment_declarations': 'Texto compatível'})
    assert updated['enrollment_declarations_rich_text'] is None
    assert api.get('/files/'+issued['file_id']+'/download').content == content


def test_reject_invalid_styles_mismatched_text_and_unauthorized_preview(api, client):
    prefs = api.get('/report-preferences')
    mismatched = block('Sem alteração')
    mismatched['text'] = 'Outro texto'
    for invalid in [mismatched, block('Cor inválida', color='url()'), block('Fonte inválida', size=100),
                    block('Inválido', html='<b>HTML</b>'), block('x' * 6001)]:
        api.call('PUT', '/report-preferences', {**prefs, 'report_texts': {'management': {'opening': invalid}}}, 422)
    # O cliente não pode fornecer somente a árvore de estilos sobre outra versão de texto.
    api.call('PUT', '/report-preferences', {'version': prefs['version'],
        'enrollment_declarations_rich_text': block(prefs['enrollment_declarations'])['rich_text']}, 422)
    assert api.get('/report-preferences') == prefs
    email = str(uuid4())+'@example.com'
    create_user(client, api.headers, name='Consulta', email=email, role='viewer', school_id=api.school['id'], person_id=None)
    viewer = login(client, email, 'Profile-Test-Password-2026!')
    denied = client.post(api.base+'/report-preferences/preview.pdf', headers=viewer,
                         json={'family': 'management', 'preferences': prefs})
    assert denied.status_code == 403


def test_pdf_renders_styles_and_valid_fields_only(api):
    prefs = api.get('/report-preferences')
    styled = block('Destaque de teste {{campo.inexistente}}', bold=True, italic=True, size=19, font='mono')
    sample = {**prefs, 'report_texts': {'management': {'opening': styled}}}
    response = api.post('/report-preferences/preview.pdf', {'family': 'management', 'preferences': sample}, 200)
    fragments = []

    def visit(text, matrix, tm, font, size):
        if 'Destaque de teste' in text:
            fragments.append((str(font['/BaseFont']), size))

    page = PdfReader(BytesIO(response.content)).pages[0]
    text = page.extract_text(visitor_text=visit)
    assert '{{' not in text and 'campo.inexistente' not in text
    assert ('/Courier-BoldOblique', 19) in fragments
    # O motor posiciona este trecho centralizado com um deslocamento horizontal Td.
    operations = page.get_contents().operations
    index = next(i for i, (args, op) in enumerate(operations) if op == b'Tj' and 'Destaque' in str(args))
    assert any(op == b'Td' and 100 < args[0] < 200 for args, op in operations[index-4:index])
