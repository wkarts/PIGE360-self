"""Upgrade de uma instalação populada, independente do banco HTTP dos testes."""
from datetime import date
from hashlib import sha256

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import MetaData, Table, create_engine, event, inspect, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from conftest import ROOT


PREVIOUS = '0079_merge_assistant_operations'
REVISION = '0080_contract_reopening'
PRESERVED_TABLES = ('enrollments', 'admissions', 'contract_preparation_drafts',
                    'issued_documents', 'issued_document_signatures', 'files',
                    'document_templates', 'document_template_revisions')


def contents(engine):
    with engine.connect() as connection:
        return {name: [dict(row) for row in connection.execute(
            text(f'SELECT * FROM {name} ORDER BY id')).mappings()]
            for name in PRESERVED_TABLES}


def schema(engine):
    with engine.connect() as connection:
        return connection.execute(text(
            'SELECT type, name, tbl_name, sql FROM sqlite_master ORDER BY type, name')).all()


def assert_integrity(engine, revision):
    with engine.connect() as connection:
        assert connection.scalar(text('PRAGMA foreign_keys')) == 1
        assert connection.execute(text('PRAGMA foreign_key_check')).all() == []
        assert connection.scalar(text('SELECT version_num FROM alembic_version')) == revision


def without_new_columns(rows):
    return {name: [{key: value for key, value in row.items()
                    if key not in {'issue_revision', 'contract_correction_open'}} for row in items]
            for name, items in rows.items()}


@pytest.fixture
def existing_installation(tmp_path, monkeypatch):
    from app import models as m
    from app.config import settings
    from app.contract_signatures import IssuedDocumentSignature
    from app.db import now, uid

    url = 'sqlite:///' + str(tmp_path / 'existing-installation.db')
    monkeypatch.setattr(settings(), 'database_url', url)
    cfg = Config(str(ROOT / 'alembic.ini'))
    cfg.set_main_option('script_location', str(ROOT / 'migrations'))
    command.upgrade(cfg, PREVIOUS)
    engine = create_engine(url)

    @event.listens_for(engine, 'connect')
    def foreign_keys(connection, _):
        connection.execute('PRAGMA foreign_keys=ON')

    original = tmp_path / 'contrato-original.pdf'
    signed = tmp_path / 'contrato-assinado.pdf'
    original.write_bytes(b'%PDF-1.7\nContrato sintetico preexistente\n%%EOF')
    signed.write_bytes(original.read_bytes() + b'\nAssinatura sintetica preservada\n%%EOF')
    files = {path: path.read_bytes() for path in (original, signed)}
    try:
        with Session(engine) as db:
            def add(model, **values):
                row = model(**values)
                db.add(row)
                db.flush()
                return row.id

            company = add(m.Company, name='Mantenedora sintética anterior')
            school = add(m.School, company_id=company, name='Escola sintética anterior')
            actor = add(m.User, name='Operador sintético', role='admin',
                        email='migration@example.test', password_hash='inativo')
            person = add(m.Person, school_id=school, name='Aluno sintético')
            # A instalação anterior não conhece os complementos da ficha adicionados em 0081.
            metadata = MetaData()
            def legacy(table_name, **values):
                table = Table(table_name, metadata, autoload_with=db.connection(), extend_existing=True)
                ident = uid()
                db.execute(table.insert().values(id=ident, school_id=school,
                    created_at=now(), updated_at=now(), version=4, **values))
                return ident
            student = legacy('students', person_id=person, number='ALU-2026-001',
                previous_school='', nis='', sus_card='', inep_code='', health_plan='', allergies='',
                medications='', health_notes='', special_needs='', authorized_transport='', student_notes='', status='active')
            year = add(m.AcademicYear, school_id=school, name='2026',
                       starts_on=date(2026, 1, 1), ends_on=date(2026, 12, 31))
            group = add(m.ClassGroup, school_id=school, name='Turma anterior', academic_year_id=year,
                        unit_id=add(m.Unit, school_id=school, name='Unidade'),
                        grade_id=add(m.Grade, school_id=school, name='Série'),
                        shift_id=legacy('shifts', name='Turno', active=True))
            enrollment = add(m.Enrollment, school_id=school, student_id=student, academic_year_id=year,
                             class_group_id=group, number='MAT-2026-001',
                             enrolled_on=date(2026, 1, 10), status='active')
            template = add(m.DocumentTemplate, school_id=school, name='Contrato anterior',
                           body='Contrato anterior {{aluno.nome}}', require_signature=True)
            revision_hash = 'a' * 64
            add(m.DocumentTemplateRevision, school_id=school, template_id=template, version_number=1,
                sha256=revision_hash, content={'body': 'Contrato anterior {{aluno.nome}}'}, created_by=actor)
            account = add(m.PortalAccount, school_id=school, name='Responsável sintético',
                          email='family@example.test', password_hash='inativo')
            campaign = add(m.AdmissionCampaign, school_id=school, slug='campanha-anterior',
                           title='Campanha anterior', privacy_notice='Aviso sintético',
                           opens_on=date(2026, 1, 1), closes_on=date(2026, 12, 31),
                           class_group_ids=[group], contract_template_id=template)
            file_ids = [add(m.FileRecord, school_id=school, original_name=path.name,
                            storage_key=path.name, mime_type='application/pdf', size=len(raw),
                            sha256=sha256(raw).hexdigest(), created_by=actor)
                        for path, raw in files.items()]

            # Refletir também estas tabelas evita usar as colunas que só existem em 0080.
            admission = legacy('admissions', campaign_id=campaign, account_id=account,
                number='INS-2026-001', client_key='admission-before-upgrade', class_group_id=group,
                student_data={'name': 'Aluno sintético'}, guardian_snapshot={}, relationship='Responsável legal',
                notes='Atendimento anterior', status='enrolled', consent={}, reviewed_by=actor,
                student_id=student, enrollment_id=enrollment, contract_template_id=template,
                contract_template_version=1, contract_template_revision_sha256=revision_hash)
            draft = legacy('contract_preparation_drafts', enrollment_id=enrollment, template_id=template,
                template_version=1, values={'financeiro.valor_parcela': '840.00'}, updated_by=actor)
            issued = legacy('issued_documents', student_id=student, enrollment_id=enrollment,
                kind='template', file_id=file_ids[0], template_id=template, template_version='1',
                idempotency_key='issued-before-upgrade', signature_status='verified', created_by=actor,
                snapshot={'contract_number': 'CTR-2026-000001', 'template_revision_sha256': revision_hash,
                          'variables': {'aluno.nome': 'Aluno sintético', 'financeiro.valor_parcela': '840,00'}})
            add(IssuedDocumentSignature, school_id=school, issued_document_id=issued,
                file_id=file_ids[1], previous_sha256=sha256(files[original]).hexdigest(),
                sha256=sha256(files[signed]).hexdigest(), source='external_portal', signature_count=1,
                trust_status='trusted', signer='Responsável sintético', certificate_sha256='b' * 64,
                idempotency_key='signature-before-upgrade', created_by=actor, validated_by=actor)
            db.commit()
        assert_integrity(engine, PREVIOUS)
        yield cfg, engine, {'admissions': admission, 'contract_preparation_drafts': draft,
                            'issued_documents': issued}, contents(engine), files
    finally:
        engine.dispose()


def test_upgrade_and_unused_downgrade_preserve_existing_contract_and_signature(existing_installation):
    cfg, engine, _, before, files = existing_installation
    command.upgrade(cfg, REVISION)
    command.upgrade(cfg, REVISION)
    after = contents(engine)
    assert without_new_columns(after) == before
    assert after['issued_documents'][0]['issue_revision'] == 1
    assert after['contract_preparation_drafts'][0]['issue_revision'] == 1
    assert after['admissions'][0]['contract_correction_open'] == 0
    constraints = {row['name']: row['column_names']
                   for row in inspect(engine).get_unique_constraints('issued_documents')}
    assert constraints['uq_issued_document_template_enrollment_issue'] == [
        'school_id', 'enrollment_id', 'template_id', 'template_version', 'issue_revision']
    assert 'uq_issued_document_template_enrollment_version' not in constraints
    assert_integrity(engine, REVISION)

    command.downgrade(cfg, PREVIOUS)
    assert contents(engine) == before
    assert {row['name'] for row in inspect(engine).get_unique_constraints('issued_documents')} >= {
        'uq_issued_document_template_enrollment_version', 'uq_issued_document_idempotency'}
    assert_integrity(engine, PREVIOUS)
    assert all(path.read_bytes() == raw for path, raw in files.items())


@pytest.mark.parametrize('table_name, changes', [
    ('issued_documents', {'issue_revision': 2}),
    ('contract_preparation_drafts', {'issue_revision': 2}),
    ('admissions', {'contract_correction_open': True}),
])
def test_downgrade_after_correction_is_refused_without_schema_or_data_changes(
        existing_installation, table_name, changes):
    from app.db import uid

    cfg, engine, ids, legacy, files = existing_installation
    command.upgrade(cfg, REVISION)
    table = Table(table_name, MetaData(), autoload_with=engine)
    with engine.begin() as connection:
        if table_name == 'issued_documents':
            corrected = dict(connection.execute(select(table).where(table.c.id == ids[table_name])).mappings().one())
            corrected.update(id=uid(), idempotency_key='corrected-issue', **changes)
            connection.execute(table.insert().values(**corrected))
        else:
            connection.execute(table.update().where(table.c.id == ids[table_name]).values(**changes))
    if table_name == 'issued_documents':
        # Uma segunda via é permitida; duplicar a mesma geração continua proibido.
        with pytest.raises(IntegrityError):
            with engine.begin() as connection:
                connection.execute(table.insert().values(**{
                    **corrected, 'id': uid(), 'idempotency_key': 'duplicate-corrected-issue'}))
        old = next(row for row in contents(engine)['issued_documents'] if row['id'] == ids[table_name])
        assert {key: value for key, value in old.items() if key != 'issue_revision'} == legacy[table_name][0]

    before, old_schema = contents(engine), schema(engine)
    with pytest.raises(RuntimeError, match='correções'):
        command.downgrade(cfg, PREVIOUS)
    assert contents(engine) == before
    assert schema(engine) == old_schema
    assert_integrity(engine, REVISION)
    assert all(path.read_bytes() == raw for path, raw in files.items())
