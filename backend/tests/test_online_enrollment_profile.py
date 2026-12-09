"""Ficha do portal preservada na inscrição e conferida antes do cadastro oficial."""
from io import BytesIO
from uuid import uuid4

from pypdf import PdfReader
from sqlalchemy import func, select
from app import models as m
from app.db import SessionLocal
from test_online import approve, draft, online, pc, submit


def profile():
    return {'nis': '12345678901', 'sus_card': '123456789012345', 'health_plan': 'Plano sintético',
        'allergies': 'Alergia alimentar declarada.', 'medications': 'Medicação sintética declarada.',
        'health_notes': 'Condição especial para conferência.', 'special_needs': 'Apoio visual nas atividades.',
        'authorized_transport': 'Transporte escolar sintético', 'student_notes': 'Observação do aluno.',
        'enrollment_details': {'religion': 'Religião declarada', 'resides_with': 'other', 'resides_with_other': 'Avó responsável',
            'has_health_plan': True, 'preferred_hospital': 'Hospital sintético', 'continuous_medication': True,
            'has_allergies': True, 'has_disability': True, 'disabilities': ['low_vision', 'autism'],
            'has_learning_disorder': True, 'learning_disorders': ['dyslexia', 'adhd'], 'image_authorization': False}}


def create_profile(o, values=None):
    return pc(o, 'POST', '/admissions', {'campaign_id': o['campaign']['id'],
        'class_group_id': o['cat']['group']['id'], 'client_key': str(uuid4()),
        'student': {'name': 'Aluna da ficha online', 'birth_date': '2017-03-10', 'sex': 'female',
            'race_color': 'parda', 'nationality': 'Brasileira', 'rg': 'RG-SINTETICO',
            'birth_certificate': 'CERTIDAO-SINTETICA', 'emergency_contact_name': 'Contato Sintético',
            'emergency_contact_phone': '75999990001'}, 'previous_school': 'Escola anterior sintética',
        'student_profile': profile() if values is None else values, 'relationship': 'Mãe'}, 201)


def test_online_profile_persists_to_new_student_and_enrollment_form(online):
    o = online; api = o['api']; account = pc(o, 'GET', '/me')
    pc(o, 'PATCH', '/me', {'version': account['version'], 'name': account['name'], 'cpf': account['cpf'],
        'phone': account['phone'], 'address': account['address'], 'whatsapp_opt_in': True,
        'marital_status': 'married', 'occupation': 'Profissão sintética'})
    a = create_profile(o)
    assert pc(o, 'GET', '/admissions/' + a['id'])['student_data']['student_profile'] == profile()
    submitted = submit(o, a)
    assert submitted['guardian_snapshot']['marital_status'] == 'married'
    assert submitted['guardian_snapshot']['occupation'] == 'Profissão sintética'
    approved = approve(o, submitted); student = api.get('/students/' + approved['student_id'])
    for key, value in profile().items(): assert student[key] == value, key
    assert student['person']['sex'] == 'female' and student['person']['race_color'] == 'parda'
    assert student['person']['emergency_contact_name'] == 'Contato Sintético'
    assert student['previous_school'] == 'Escola anterior sintética'
    assert student['enrollment_details']['image_authorization'] is False  # WhatsApp não autoriza uso de imagem.
    assert approve(o, submitted)['enrollment_id'] == approved['enrollment_id']
    document = api.post('/students/' + student['id'] + '/issued-documents',
        {'kind': 'enrollment_form', 'enrollment_id': approved['enrollment_id']})
    raw = api.client.get(api.base + '/files/' + document['file_id'] + '/download', headers=api.headers).content
    text = '\n'.join(page.extract_text() for page in PdfReader(BytesIO(raw)).pages)
    for expected in ('Aluna da ficha online', 'Hospital sintético', 'Baixa visão', 'Dislexia', 'Profissão sintética'):
        assert expected in text, expected
    with SessionLocal() as db:
        assert db.get(m.IssuedDocument, document['id']).snapshot['enrollment_details']['image_authorization'] is False
        assert db.scalar(select(func.count()).select_from(m.Enrollment).where(m.Enrollment.student_id == student['id'])) == 1


def test_existing_student_keeps_official_data_and_family_snapshot_for_review(online):
    o = online; api = o['api']
    existing = api.post('/students', {'person': {'name': 'Aluna oficial', 'birth_date': '2017-03-10',
        'emergency_contact_name': 'Contato cadastrado'}, 'health_plan': 'Plano cadastrado',
        'enrollment_details': {'religion': 'Informação já cadastrada', 'image_authorization': True}})
    before = api.get('/students/' + existing['id']); a = submit(o, create_profile(o))
    approved = api.post('/admissions/' + a['id'] + '/approve', {'version': a['version'],
        'identity_confirmed': True, 'existing_student_id': existing['id'],
        'reason': 'Identidade conferida sem sobrescrever cadastro existente.'}, 200)
    after = api.get('/students/' + existing['id'])
    for key in ('health_plan', 'enrollment_details', 'previous_school', 'allergies', 'medications', 'health_notes', 'special_needs'):
        assert after[key] == before[key], key
    assert after['person']['name'] == 'Aluna oficial' and after['person']['emergency_contact_name'] == 'Contato cadastrado'
    assert approved['student_data']['student_profile'] == profile()
    assert any(row['kind'] == 'profile_review' and row['internal'] for row in approved['messages'])
    assert not any(row['kind'] == 'profile_review' for row in pc(o, 'GET', '/admissions/' + a['id'])['messages'])
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(m.Student).where(m.Student.school_id == api.school['id'])) == 1
        assert db.scalar(select(func.count()).select_from(m.Enrollment).where(m.Enrollment.student_id == existing['id'])) == 1


def test_previous_client_edit_preserves_profile_and_unknown_answers(online):
    o = online
    a = create_profile(o, {'health_plan': 'Informação parcial', 'enrollment_details': {'disabilities': ['low_vision']}})
    details = a['student_data']['student_profile']['enrollment_details']
    assert details['has_disability'] is None and details['disabilities'] == ['low_vision']
    assert details['image_authorization'] is None
    changed = pc(o, 'PATCH', '/admissions/' + a['id'], {'version': a['version'],
        'class_group_id': a['class_group_id'], 'student': {'name': 'Nome corrigido', 'birth_date': '2017-03-10'}})
    assert changed['student_data']['student_profile'] == a['student_data']['student_profile']
    approved = approve(o, submit(o, changed)); stored = o['api'].get('/students/' + approved['student_id'])
    assert stored['enrollment_details']['has_disability'] is None and stored['enrollment_details']['image_authorization'] is None
    assert stored['health_plan'] == 'Informação parcial'


def test_online_profile_rejects_unknown_fields_choices_and_contradictions(online):
    o = online; a = draft(o)
    payload = {'version': a['version'], 'class_group_id': a['class_group_id'],
        'student': {'name': 'Aluno Online', 'birth_date': '2017-03-10'}}
    for invalid in ({'inep_code': 'internal-code'}, {'enrollment_details': {'disabilities': ['unknown']}},
                    {'enrollment_details': {'has_disability': False, 'disabilities': ['autism']}},
                    {'enrollment_details': {'has_learning_disorder': False, 'learning_disorders': ['adhd']}}):
        pc(o, 'PATCH', '/admissions/' + a['id'], {**payload, 'student_profile': invalid}, 422)
    current = pc(o, 'GET', '/admissions/' + a['id'])
    assert current['version'] == a['version'] and 'student_profile' not in current['student_data']
