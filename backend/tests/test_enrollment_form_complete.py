"""Ficha completa emitida por HTTP, com famílias e imagens inteiramente fictícias."""
from copy import deepcopy
from datetime import date
from hashlib import sha256
from io import BytesIO
from uuid import uuid4

import pytest
from pypdf import PdfReader
from sqlalchemy import select

from app import models as m
from app.db import SessionLocal
from app.documents import write_file
from conftest import API
from test_profiles import create_user, login
from test_school_report_kit import artwork


def issue_form(api, student, enrollment, orientation='portrait'):
    issued = api.post(f"/students/{student['id']}/issued-documents", {
        'kind': 'enrollment_form', 'enrollment_id': enrollment['id'], 'orientation': orientation,
    })
    content = api.get(f"/files/{issued['file_id']}/download").content
    pages = PdfReader(BytesIO(content)).pages
    return issued, content, pages, ' '.join(' '.join(page.extract_text().split()) for page in pages)


def complete_family(api):
    catalog = api.catalogs(year='2034')
    api.patch('/shifts/' + catalog['shift']['id'], {'version': catalog['shift']['version'], 'data': {
        'name': 'Integral de ensaio', 'entry_time': '08:15', 'exit_time': '16:35',
    }})
    student = api.post('/students', {
        'person': {
            'name': 'Helena de Albuquerque — cadastro fictício', 'social_name': 'Lena',
            'birth_date': '2020-08-03', 'cpf': '52998224725', 'rg': '12345678901',
            'rg_issuer': 'SSP', 'rg_state': 'BA', 'rg_issued_on': '2021-01-04',
            'birth_certificate': '123456 01 55 2020 1 00012 345 0006789 00',
            'birth_city': 'Cidade do Saber', 'birth_state': 'BA', 'nationality': 'Brasileira',
            'sex': 'female', 'race_color': 'parda', 'phone': '5575999911111',
            'phone_secondary': '5575999922222', 'email': 'aluna@example.com',
            'street': 'Rua das Acácias', 'address_number': '123', 'address_complement': 'Casa azul',
            'district': 'Bairro da Amostra', 'city': 'Cidade do Saber', 'state': 'BA', 'postal_code': '44570000',
            'mother_name': 'Clara de Albuquerque', 'father_name': 'Roberto de Albuquerque',
            'emergency_contact_name': 'Dora de Ensaio', 'emergency_contact_phone': '5575999933333',
            'notes': 'Conferir o contato de referência na portaria.',
        },
        'previous_school': 'Escola anterior do cadastro', 'sus_card': '123456789012345', 'nis': '98765432100',
        'inep_code': 'INEP-ENSAIO-2034', 'health_plan': 'Plano Família de Ensaio',
        'allergies': 'Alergia a amendoim; orientação entregue pela família.',
        'medications': 'Medicamento de ensaio conforme prescrição da família.',
        'health_notes': 'Acompanhamento respiratório informado pela família.',
        'special_needs': 'Material ampliado e apoio pedagógico.',
        'authorized_transport': 'Transporte escolar cadastrado', 'student_notes': 'Acolhimento no primeiro mês.',
        'enrollment_details': {
            'religion': 'Religião informada pela família', 'resides_with': 'other',
            'resides_with_other': 'Avó e tia', 'has_health_plan': True,
            'preferred_hospital': 'Hospital Fictício das Flores', 'continuous_medication': True,
            'has_allergies': True, 'has_disability': True, 'disabilities': ['low_vision', 'autism', 'giftedness'],
            'has_learning_disorder': True, 'learning_disorders': ['dyslexia', 'adhd', 'auditory_processing_disorder'],
            'image_authorization': False,
        },
    })
    guardians = []
    for name, relationship, marital, occupation, pickup in [
        ('Clara de Albuquerque', 'Mãe', 'married', 'Engenheira de ensaio', True),
        ('Roberto de Albuquerque', 'Pai', 'married', 'Professor de ensaio', False),
        ('Dora de Ensaio', 'Avó', 'widowed', 'Artesã de ensaio', True),
    ]:
        guardian = api.post('/persons', {'name': name, 'is_guardian': True, 'marital_status': marital,
            'occupation': occupation, 'phone': '5575999944444', 'phone_secondary': '5575999955555',
            'email': f'responsavel{len(guardians)}@example.com', 'address': 'Alameda da Família, 45',
            'rg': 'RG-ENSAIO-' + relationship, 'rg_issuer': 'SSP', 'rg_state': 'BA'})
        api.post(f"/students/{student['id']}/guardians", {'person_id': guardian['id'],
            'relationship': relationship, 'legal': True, 'financial': relationship == 'Mãe', 'pickup': pickup})
        guardians.append(guardian)
    enrollment = api.post('/enrollments', {'student_id': student['id'], 'class_group_id': catalog['group']['id'],
        'enrolled_on': '2034-02-12', 'origin_school': 'Escola de origem desta matrícula',
        'notes': 'Observação específica da matrícula atual.'})
    return student, enrollment, guardians, catalog


@pytest.mark.parametrize('orientation', ['portrait', 'landscape'])
def test_complete_form_prints_manual_fields_and_school_identity(api, tmp_path, monkeypatch, orientation):
    monkeypatch.setattr('app.student_reports.today', lambda: date(2034, 3, 1))
    api.update_school(name='Colégio Horizonte de Ensaio', address='Praça do Conhecimento, 42', email='escola@example.test')
    prefs = api.get('/report-preferences')
    declarations = 'Declaro que conferi os dados deste formulário. A política desta escola será apresentada separadamente.'
    api.call('PUT', '/report-preferences', {**prefs, 'enrollment_declarations': declarations})
    prefs = api.get('/report-preferences')
    logo = api.client.put(api.base + '/report-preferences/logo', headers=api.headers,
        files={'file': ('escola.png', artwork(True), 'image/png')}, data={'version': str(prefs['version'])})
    assert logo.status_code == 200
    student, enrollment, guardians, catalog = complete_family(api)
    with SessionLocal.begin() as db:
        author = db.scalar(select(m.User.id).where(m.User.email == 'admin@example.com'))
        photo = write_file(db, api.school['id'], author, 'aluna-ficticia.png', 'image/png', artwork())
        db.get(m.Person, student['person']['id']).photo_file_id = photo.id
    issued, content, pages, text = issue_form(api, student, enrollment, orientation)
    (tmp_path / f'ficha-completa-{orientation}.pdf').write_bytes(content)
    assert len(pages) > 1
    assert len(pages[0].images) >= 2
    for index, page in enumerate(pages, 1):
        page_text = page.extract_text()
        assert page.images
        assert 'Colégio Horizonte de Ensaio' in page_text and 'escola@example.test' in page_text
        assert 'Ficha de matrícula · 2034' in page_text
        assert f'Página {index} de {len(pages)}' in page_text
        assert (page.mediabox.width > page.mediabox.height) == (orientation == 'landscape')
    for expected in [
        'Helena de Albuquerque', 'Lena', '03/08/2020', '13 anos', '529.982.247-25', '12345678901 / SSP / BA',
        '04/01/2021', '123456 01 55 2020 1 00012 345 0006789 00', 'Feminino', 'Parda', 'Brasileira',
        'Religião informada pela família', 'Avó e tia', 'Rua das Acácias', 'Casa azul', 'Bairro da Amostra',
        'aluna@example.com', 'Plano Família de Ensaio', 'Hospital Fictício das Flores',
        'Acompanhamento respiratório informado pela família.', 'Medicamento de ensaio conforme prescrição da família.',
        'Alergia a amendoim', 'Dora de Ensaio', '5575999933333', 'Baixa visão', 'Transtorno do espectro autista',
        'Altas habilidades ou superdotação', 'Material ampliado e apoio pedagógico.', 'Dislexia',
        'Transtorno do Déficit de Atenção com Hiperatividade (TDAH)', 'Transtorno do Processamento Auditivo Central (TPAC)',
        'Clara de Albuquerque', 'Roberto de Albuquerque', 'Casado(a)', 'Viúvo(a)', 'Engenheira de ensaio',
        'Professor de ensaio', 'Artesã de ensaio', 'Pessoas autorizadas a buscar o aluno',
        'Autoriza o uso da imagem do aluno? Não', 'Integral de ensaio', '08:15', '16:35', '12/02/2034',
        'Escola de origem desta matrícula', 'Observação específica da matrícula atual.', 'Acolhimento no primeiro mês.',
        'Conferir o contato de referência na portaria.', declarations, 'Local e data',
        'Responsável / aluno maior de idade', 'Assinatura da instituição / Secretaria', 'Não contém assinatura digital',
    ]:
        assert expected in text, expected
    assert 'Escola anterior do cadastro' not in text
    assert 'SAMU' not in text and 'Navegantes' not in text and '07:45' not in text and '2027' not in text
    with SessionLocal() as db:
        document = db.get(m.IssuedDocument, issued['id'])
        snapshot = deepcopy(document.snapshot)
        assert document.template_version == snapshot['template_version'] == '4'
        assert snapshot['layout_version'] == '11'
        assert snapshot['enrollment_details']['image_authorization'] is False
        assert snapshot['shift']['entry_time'] == '08:15'
        assert snapshot['guardians'][0]['person']['marital_status']
        pickup = next(s for s in snapshot['report_sections'] if s['title'] == 'Pessoas autorizadas a buscar o aluno')
        assert {r['name'] for r in pickup['rows']} == {'Clara de Albuquerque', 'Dora de Ensaio'}
    with SessionLocal.begin() as db:
        db.get(m.Student, student['id']).health_plan = 'Plano alterado posteriormente'
        db.get(m.Person, guardians[0]['id']).occupation = 'Ocupação alterada posteriormente'
        db.get(m.Shift, catalog['shift']['id']).entry_time = '09:00'
        db.get(m.School, api.school['id']).report_preferences = {'enrollment_declarations': 'Texto posterior'}
    downloaded = api.get(f"/files/{issued['file_id']}/download").content
    assert downloaded == content and sha256(downloaded).hexdigest() == issued['file']['sha256']
    with SessionLocal() as db:
        assert db.get(m.IssuedDocument, issued['id']).snapshot == snapshot


def test_unanswered_form_does_not_invent_health_or_image_consent(api):
    student = api.student()
    enrollment = api.enroll(student, api.catalogs()['group'])
    issued, _, _, text = issue_form(api, student, enrollment)
    for label in ['Possui plano de saúde?', 'Uso contínuo de medicamentos?', 'Possui alergias?',
                  'Possui deficiência, TEA ou altas habilidades / superdotação?', 'Possui transtorno de aprendizagem?',
                  'Autoriza o uso da imagem do aluno?', 'Horário de entrada', 'Horário de saída']:
        assert label + ' Não informado' in text
    assert 'SAMU' not in text
    assert 'nenhum vínculo ativo com autorização de retirada cadastrado' in text
    with SessionLocal() as db:
        snapshot = db.get(m.IssuedDocument, issued['id']).snapshot
        assert snapshot['enrollment_details']['image_authorization'] is None
        assert snapshot['enrollment_details']['has_disability'] is None


@pytest.mark.parametrize('orientation', ['portrait', 'landscape'])
def test_long_form_keeps_every_observation_and_escapes_untrusted_markup(api, tmp_path, orientation):
    student = api.student('Aluno <b>nome literal</b> & família')
    lines = [f'Observação familiar {index:03}: texto integral para conferência.' for index in range(60)]
    declarations = [f'Declaração escolar {index:03}: ler antes de assinar.' for index in range(100)]
    markup = '<img src="https://invalid.example.test/pixel"> & <script>alert("ensaio")</script>'
    with SessionLocal.begin() as db:
        db.get(m.Student, student['id']).health_notes = '\n'.join(lines) + '\n' + markup
        db.get(m.School, api.school['id']).report_preferences = {'enrollment_declarations': '\n'.join(declarations)}
    enrollment = api.enroll(student, api.catalogs()['group'])
    _, content, pages, text = issue_form(api, student, enrollment, orientation)
    (tmp_path / f'ficha-extensa-{orientation}.pdf').write_bytes(content)
    assert len(pages) > 3
    assert 'Aluno <b>nome literal</b> & família' in text
    assert markup in text
    # Uma observação pode continuar após o cabeçalho da próxima folha.
    # Conferimos cada identificador e todas as frases, incluindo as terminações.
    for index in range(len(lines)):
        assert text.count(f'Observação familiar {index:03}:') == 1
    assert text.count('texto integral para') == len(lines)
    assert text.count('conferência.') == len(lines)
    for line in declarations:
        assert text.count(line) == 1, line
    assert text.count('Não contém assinatura digital') == 1
    assert text.count('Carimbo de identificação institucional') == 1
    assert 'Conferência e assinatura' in pages[-1].extract_text()
    assert 'Responsável / aluno maior de idade' in pages[-1].extract_text()
    assert 'Assinatura da instituição / Secretaria' in pages[-1].extract_text()
    assert not any(page.get('/Annots') for page in pages)


def test_student_record_keeps_compact_layout_and_document_masks(api, tmp_path):
    student = api.post('/students', {'person': {'name': 'Aluno cadastral de ensaio', 'birth_date': '2018-05-15', 'cpf': '52998224725',
        'rg': '12345678901', 'birth_certificate': 'CERTIDAO-INTEGRAL-PRIVADA'}, 'health_notes': 'SAUDE-PRIVADA',
        'enrollment_details': {'religion': 'RELIGIAO-PRIVADA', 'image_authorization': True}})
    issued = api.post(f"/students/{student['id']}/issued-documents", {'kind': 'student_record'})
    content = api.get(f"/files/{issued['file_id']}/download").content
    (tmp_path / 'ficha-cadastral-compacta.pdf').write_bytes(content)
    pages = PdfReader(BytesIO(content)).pages
    text = pages[0].extract_text()
    assert len(pages) == 1
    assert '***.982.247-**' in text and '***01' in text and 'Cadastrada' in text
    for private in ('529.982.247-25', '12345678901', 'CERTIDAO-INTEGRAL-PRIVADA', 'SAUDE-PRIVADA', 'RELIGIAO-PRIVADA'):
        assert private not in text
    with SessionLocal() as db:
        document = db.get(m.IssuedDocument, issued['id'])
        assert document.template_version == '3' and document.snapshot['layout_version'] == '10'


def test_form_and_download_require_school_scope_and_document_permission(api, client, admin):
    student = api.student()
    enrollment = api.enroll(student, api.catalogs()['group'])
    issued, _, _, _ = issue_form(api, student, enrollment)
    other_school = client.post('/api/v1/schools', headers=admin, json={
        'company_id': api.school['company_id'], 'name': 'Outra escola ' + uuid4().hex,
    }).json()
    other = API(client, admin, other_school)
    other.post(f"/students/{student['id']}/issued-documents", {'kind': 'enrollment_form', 'enrollment_id': enrollment['id']}, 404)
    other.call('GET', f"/files/{issued['file_id']}/download", expect=404)
    foreign_student = other.student()
    other.post(f"/students/{foreign_student['id']}/issued-documents", {'kind': 'enrollment_form', 'enrollment_id': enrollment['id']}, 404)
    email = 'consulta-ficha-' + uuid4().hex + '@example.com'
    create_user(client, admin, name='Consulta escolar', email=email, role='viewer', school_id=api.school['id'], person_id=None)
    viewer = API(client, login(client, email, 'Profile-Test-Password-2026!'), api.school)
    viewer.post(f"/students/{student['id']}/issued-documents", {'kind': 'enrollment_form', 'enrollment_id': enrollment['id']}, 403)
