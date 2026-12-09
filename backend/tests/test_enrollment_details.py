"""Cadastro complementar e upgrade de uma instalação anterior com dados reais sintéticos."""
from datetime import date

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import MetaData, Table, create_engine, event, inspect, text
from sqlalchemy.orm import Session

from app.enrollment_details import EnrollmentDetails
from conftest import ROOT


FLAGS = ('has_health_plan', 'continuous_medication', 'has_allergies',
         'has_disability', 'has_learning_disorder', 'image_authorization')
PREVIOUS = '0080_contract_reopening'
REVISION = '0081_enrollment_form_details'
PRESERVED_TABLES = ('companies', 'schools', 'persons', 'students', 'student_guardians',
                    'shifts', 'academic_years', 'units', 'grades', 'class_groups', 'enrollments')


def test_student_details_survive_legacy_update_and_can_be_explicitly_cleared(api):
    details = {'religion': 'Informação declarada', 'resides_with': 'other',
               'resides_with_other': 'Avó', 'preferred_hospital': 'Hospital sintético',
               'has_disability': True, 'disabilities': ['autism', 'giftedness'],
               'image_authorization': False}
    student = api.post('/students', {
        'person': {'name': 'Aluno com ficha complementar', 'birth_date': '2018-05-15'},
        'enrollment_details': details,
    })
    expected = EnrollmentDetails(**details).model_dump()
    assert student['enrollment_details'] == expected
    student = api.patch('/students/' + student['id'], {
        'version': student['version'], 'data': {'previous_school': 'Escola anterior sintética'},
    })
    assert student['enrollment_details'] == expected
    assert api.get('/students/' + student['id'])['enrollment_details'] == expected
    student = api.patch('/students/' + student['id'], {
        'version': student['version'], 'data': {'enrollment_details': {'image_authorization': True}},
    })
    expected['image_authorization'] = True
    assert student['enrollment_details'] == expected
    student = api.patch('/students/' + student['id'], {
        'version': student['version'], 'data': {'enrollment_details': {}},
    })
    assert student['enrollment_details'] == expected
    student = api.patch('/students/' + student['id'], {
        'version': student['version'],
        'data': {'enrollment_details': EnrollmentDetails().model_dump()},
    })
    assert student['enrollment_details'] == EnrollmentDetails().model_dump()
    assert all(student['enrollment_details'][key] is None for key in FLAGS)


def test_dossier_round_trip_preserves_details_for_legacy_clients_and_checks_version(api):
    details = {'resides_with': 'mother', 'has_allergies': False,
               'has_learning_disorder': True, 'learning_disorders': ['dyslexia'],
               'image_authorization': False}
    dossier = api.post('/person-dossiers', {
        'person': {'name': 'Aluno do dossiê complementar', 'birth_date': '2017-04-10',
                   'person_types': ['student']},
        'profiles': {'student': {'data': {'enrollment_details': details, 'allergies': 'Registro histórico'}}},
    }, expect=200)
    student = dossier['profiles']['student']
    expected = EnrollmentDetails(**details).model_dump()
    assert student['enrollment_details'] == expected
    dossier = api.post('/person-dossiers', {
        'person_id': dossier['person']['id'], 'version': dossier['person']['version'],
        'person': {'phone': '5575999991111'},
        'profiles': {'student': {'version': student['version'], 'data': {'previous_school': 'Escola histórica'}}},
    }, expect=200)
    assert dossier['profiles']['student']['enrollment_details'] == expected
    assert dossier['profiles']['student']['allergies'] == 'Registro histórico'
    loaded = api.get('/persons/' + dossier['person']['id'] + '/dossier')
    assert loaded['profiles']['student']['enrollment_details'] == expected
    api.post('/person-dossiers', {
        'person_id': dossier['person']['id'], 'version': dossier['person']['version'],
        'person': {'name': 'Alteração que deve reverter'},
        'profiles': {'student': {'version': student['version'], 'data': {'enrollment_details': {}}}},
    }, expect=409)
    unchanged = api.get('/persons/' + dossier['person']['id'] + '/dossier')
    assert unchanged['person']['name'] == dossier['person']['name']
    assert unchanged['profiles']['student']['enrollment_details'] == expected


@pytest.mark.parametrize('answer', [None, False, True])
def test_explicit_nullable_answers_are_not_inferred_from_other_student_fields(api, answer):
    student = api.post('/students', {
        'person': {'name': 'Aluno com respostas explícitas', 'birth_date': '2019-01-15'},
        'health_plan': 'Plano histórico', 'medications': 'Informação histórica',
        'allergies': 'Informação histórica', 'special_needs': 'Descrição histórica',
        'enrollment_details': {key: answer for key in FLAGS},
    })
    assert all(student['enrollment_details'][key] is answer for key in FLAGS)
    assert student['enrollment_details']['disabilities'] == []
    assert student['enrollment_details']['learning_disorders'] == []


def test_old_student_create_keeps_unknown_answers_distinct_from_no(api):
    student = api.student()
    assert all(student['enrollment_details'][key] is None for key in FLAGS)


@pytest.mark.parametrize('invalid', [
    {'resides_with': 'unknown'},
    {'disabilities': ['not-a-disability']},
    {'learning_disorders': ['not-a-disorder']},
    {'has_disability': False, 'disabilities': ['autism']},
    {'has_learning_disorder': False, 'learning_disorders': ['dyslexia']},
    {'disabilities': ['autism', 'autism']},
    {'learning_disorders': ['adhd', 'adhd']},
    {'image_authorization': 'não informado'},
    {'invented_field': 'não deve ser salvo'},
])
def test_invalid_details_are_rejected_without_overwriting_previous_answers(api, invalid):
    student = api.post('/students', {
        'person': {'name': 'Aluno preservado após erro', 'birth_date': '2018-05-15'},
        'enrollment_details': {'image_authorization': False, 'preferred_hospital': 'Hospital anterior'},
    })
    api.patch('/students/' + student['id'], {
        'version': student['version'], 'data': {'enrollment_details': invalid},
    }, expect=422)
    unchanged = api.get('/students/' + student['id'])
    assert unchanged['version'] == student['version']
    assert unchanged['enrollment_details'] == student['enrollment_details']


def test_shift_times_round_trip_and_legacy_update_preserves_them(api):
    shift = api.post('/shifts', {'name': 'Matutino com horários', 'entry_time': '07:45', 'exit_time': '11:45'})
    shift = api.patch('/shifts/' + shift['id'], {
        'version': shift['version'], 'data': {'name': 'Matutino atualizado'},
    })
    assert (shift['entry_time'], shift['exit_time']) == ('07:45', '11:45')
    shift = api.patch('/shifts/' + shift['id'], {
        'version': shift['version'], 'data': {'name': shift['name'], 'entry_time': ''},
    })
    assert (shift['entry_time'], shift['exit_time']) == ('', '11:45')
    listed = next(row for row in api.get('/shifts') if row['id'] == shift['id'])
    assert (listed['entry_time'], listed['exit_time']) == ('', '11:45')
    legacy = api.post('/shifts', {'name': 'Sem horário informado'})
    assert (legacy['entry_time'], legacy['exit_time']) == ('', '')


@pytest.mark.parametrize('field,value', [
    ('entry_time', '7:45'), ('entry_time', '24:00'), ('entry_time', '08:60'),
    ('exit_time', '-1:00'), ('exit_time', '12:30:00'), ('exit_time', 'amanhã'),
])
def test_shift_rejects_invalid_clock_times(api, field, value):
    api.post('/shifts', {'name': 'Turno inválido', field: value}, expect=422)
    assert api.get('/shifts') == []


def _rows(engine):
    with engine.connect() as connection:
        return {name: [dict(row) for row in connection.execute(
            text(f'SELECT * FROM {name} ORDER BY id')).mappings()]
            for name in PRESERVED_TABLES}


def _schema(engine):
    with engine.connect() as connection:
        return connection.execute(text(
            'SELECT type, name, tbl_name, sql FROM sqlite_master ORDER BY type, name')).all()


def _integrity(engine, revision):
    with engine.connect() as connection:
        assert connection.scalar(text('PRAGMA foreign_keys')) == 1
        assert connection.execute(text('PRAGMA foreign_key_check')).all() == []
        assert connection.scalar(text('SELECT version_num FROM alembic_version')) == revision


@pytest.fixture
def installation_before_enrollment_details(tmp_path, monkeypatch):
    from app import models as m
    from app.config import settings
    from app.db import now, uid

    url = 'sqlite:///' + str(tmp_path / 'before-enrollment-details.db')
    monkeypatch.setattr(settings(), 'database_url', url)
    cfg = Config(str(ROOT / 'alembic.ini'))
    cfg.set_main_option('script_location', str(ROOT / 'migrations'))
    command.upgrade(cfg, PREVIOUS)
    engine = create_engine(url)

    @event.listens_for(engine, 'connect')
    def foreign_keys(connection, _):
        connection.execute('PRAGMA foreign_keys=ON')

    try:
        with Session(engine) as db:
            def add(model, **values):
                row = model(**values)
                db.add(row)
                db.flush()
                return row.id

            company = add(m.Company, name='Mantenedora anterior sintética')
            school = add(m.School, company_id=company, name='Escola anterior sintética')
            person = add(m.Person, school_id=school, name='Aluno anterior sintético',
                         birth_date=date(2018, 5, 15), notes='Informação pessoal preservada')
            guardian = add(m.Person, school_id=school, name='Responsável anterior sintético')
            metadata = MetaData()

            def legacy(table_name, **values):
                table = Table(table_name, metadata, autoload_with=db.connection())
                ident = uid()
                db.execute(table.insert().values(id=ident, school_id=school,
                    created_at=now(), updated_at=now(), version=5, **values))
                return ident

            student = legacy('students', person_id=person, number='ALU-2026-001', imported_number='LEG-001',
                previous_school='Escola de origem anterior', nis='', sus_card='', inep_code='',
                health_plan='Plano anterior', allergies='Alergia anterior', medications='Medicação anterior',
                health_notes='Observação médica anterior', special_needs='Descrição anterior',
                authorized_transport='Transporte anterior', student_notes='Observação do aluno', status='active')
            shift = legacy('shifts', name='Matutino anterior', active=True)
            add(m.GuardianLink, school_id=school, student_id=student, person_id=guardian,
                relationship='Mãe', legal=True, financial=True, pickup=True)
            year = add(m.AcademicYear, school_id=school, name='2026',
                       starts_on=date(2026, 1, 1), ends_on=date(2026, 12, 31))
            group = add(m.ClassGroup, school_id=school, name='Turma anterior', academic_year_id=year,
                        unit_id=add(m.Unit, school_id=school, name='Unidade anterior'),
                        grade_id=add(m.Grade, school_id=school, name='Série anterior'), shift_id=shift)
            add(m.Enrollment, school_id=school, student_id=student, academic_year_id=year,
                class_group_id=group, number='MAT-2026-001', enrolled_on=date(2026, 1, 10),
                status='active', financial_person_id=guardian, notes='Matrícula anterior preservada')
            db.commit()
        _integrity(engine, PREVIOUS)
        yield cfg, engine, {'students': student, 'shifts': shift}, _rows(engine)
    finally:
        engine.dispose()


@pytest.mark.parametrize('empty_details', [{}, EnrollmentDetails().model_dump()])
def test_populated_upgrade_and_unused_downgrade_preserve_students_and_references(
        installation_before_enrollment_details, empty_details):
    cfg, engine, ids, before = installation_before_enrollment_details
    command.upgrade(cfg, REVISION)
    command.upgrade(cfg, REVISION)
    after = _rows(engine)
    assert {name: [{key: value for key, value in row.items()
                   if key not in {'enrollment_details', 'entry_time', 'exit_time'}} for row in rows]
            for name, rows in after.items()} == before
    table = Table('students', MetaData(), autoload_with=engine)
    with engine.begin() as connection:
        assert connection.execute(table.select()).mappings().one()['enrollment_details'] == {}
        connection.execute(table.update().where(table.c.id == ids['students']).values(enrollment_details=empty_details))
    assert after['shifts'][0]['entry_time'] == after['shifts'][0]['exit_time'] == ''
    _integrity(engine, REVISION)
    command.downgrade(cfg, PREVIOUS)
    assert _rows(engine) == before
    assert 'enrollment_details' not in {column['name'] for column in inspect(engine).get_columns('students')}
    assert not {'entry_time', 'exit_time'} & {column['name'] for column in inspect(engine).get_columns('shifts')}
    _integrity(engine, PREVIOUS)


@pytest.mark.parametrize('table_name,changes', [
    ('students', {'enrollment_details': {'image_authorization': False}}),
    ('students', {'enrollment_details': {'has_disability': False}}),
    ('students', {'enrollment_details': {'religion': 'Informação declarada'}}),
    ('students', {'enrollment_details': {'disabilities': ['autism']}}),
    ('shifts', {'entry_time': '07:45'}),
    ('shifts', {'exit_time': '11:45'}),
])
def test_downgrade_with_details_or_times_is_refused_without_changes(
        installation_before_enrollment_details, table_name, changes):
    cfg, engine, ids, _ = installation_before_enrollment_details
    command.upgrade(cfg, REVISION)
    table = Table(table_name, MetaData(), autoload_with=engine)
    with engine.begin() as connection:
        connection.execute(table.update().where(table.c.id == ids[table_name]).values(**changes))
    before, old_schema = _rows(engine), _schema(engine)
    with pytest.raises(RuntimeError, match='Preserve-os antes de reverter'):
        command.downgrade(cfg, PREVIOUS)
    assert _rows(engine) == before
    assert _schema(engine) == old_schema
    _integrity(engine, REVISION)
