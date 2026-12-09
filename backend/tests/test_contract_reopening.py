"""Reabertura HTTP de vias contratuais, com armazenamento e assinaturas reais."""
from datetime import date, timedelta
from hashlib import sha256
from io import BytesIO
from uuid import uuid4

from cryptography.hazmat.primitives import serialization
from pypdf import PdfReader
from sqlalchemy import select

from conftest import API
from test_assistant_core import member
from test_contract_signatures import certificate, blank_pdf
from test_online import online, approve, draft, submit, pc, CPF
from test_personal_signing import signing_case, form_post


def prepared_contract(o, **template_options):
    api = o['api']
    template = api.post('/document-templates', {
        'name': 'Contrato fictício para correção', 'kind': 'educational_contract',
        'academic_year_id': o['cat']['year']['id'], 'require_signature': True,
        'body': 'Aluno {{aluno.nome}}. Mensalidade {{financeiro.valor_parcela}}.',
        'field_options': {'financeiro.valor_parcela': {'required': True}},
        **template_options,
    })
    campaign = o['campaign']
    keys = ('slug', 'title', 'instructions', 'privacy_notice', 'terms_version',
            'class_group_ids', 'opens_on', 'closes_on', 'active', 'require_verified_contact',
            'require_documents', 'require_payment_before_enrollment')
    api.patch('/admission-campaigns/' + campaign['id'], {
        **{key: campaign[key] for key in keys}, 'version': campaign['version'],
        'contract_template_id': template['id'],
    })
    admission = approve(o, submit(o, draft(o)))
    payload = {'enrollment_id': admission['enrollment_id'], 'template_version': template['version'],
               'issue_revision': 1, 'values': {'financeiro.valor_parcela': '840.00'}}
    issued = api.post('/document-templates/' + template['id'] + '/issue', payload)
    return template, admission, issued, payload


def reopen(api, document, **changes):
    return api.post('/issued-documents/' + document['id'] + '/reopen', {
        'version': document['version'], 'reason': 'Correção de preenchimento feita pela escola.', **changes,
    }, 200)


def test_reopen_keeps_manual_values_reads_corrected_registry_and_does_not_change_model(online):
    from app import models as m
    from app.db import SessionLocal
    o = online; api = o['api']
    template, admission, issued, payload = prepared_contract(o)
    listing_path = '/enrollments/' + admission['enrollment_id'] + '/contracts'
    before = api.get(listing_path)
    assert before['preparations'] == []
    assert before['items'][0]['can_reopen'] is True
    original_number = before['items'][0]['contract_number']
    with SessionLocal() as db:
        student = db.get(m.Student, admission['student_id'])
        person = db.get(m.Person, student.person_id)
        person_id, person_version = person.id, person.version
    api.patch('/persons/' + person_id, {
        'version': person_version, 'data': {'name': 'Aluno com nome corrigido'},
    })
    correction = reopen(api, issued)
    assert correction['enrollment_id'] == admission['enrollment_id']
    assert correction['template_version'] == template['version']
    assert correction['issue_revision'] == 2
    assert correction['values']['financeiro.valor_parcela'] == '840,00'
    assert 'aluno.nome' not in correction['values']
    pending_admission = api.get('/admissions/' + admission['id'])
    assert pending_admission['status'] == 'approved'
    assert pending_admission['contract_correction_open'] is False
    assert pending_admission['enrollment']['status'] == 'draft'
    pending = api.get(listing_path)
    assert pending['items'][0]['superseded'] is True
    assert pending['items'][0]['can_reopen'] is False
    assert pending['items'][0]['correction_pending'] is True
    assert pending['preparations'][0]['issue_revision'] == 2
    preview = api.call('POST', '/document-templates/' + template['id'] + '/preview', {
        **payload, 'issue_revision': 2, 'values': correction['values'],
    })
    assert 'Aluno com nome corrigido' in preview['content']
    assert '840,00' in preview['content']
    saved = api.call('PUT', '/document-templates/' + template['id'] + '/preparation', {
        **payload, 'issue_revision': 2, 'version': correction['version'],
        'values': {'financeiro.valor_parcela': '900.00'},
    })
    assert saved['issue_revision'] == 2
    corrected_payload = {**payload, 'issue_revision': 2, 'values': saved['values']}
    corrected = api.post('/document-templates/' + template['id'] + '/issue', corrected_payload)
    repeated = api.post('/document-templates/' + template['id'] + '/issue', corrected_payload)
    assert corrected['id'] != issued['id']
    assert corrected['template_version'] == issued['template_version']
    assert corrected['issue_revision'] == 2
    assert corrected['signature_status'] == 'unsigned'
    assert repeated['id'] == corrected['id'] and repeated['replayed']
    done = api.get(listing_path)
    assert len(done['items']) == 2 and done['preparations'] == []
    assert {row['contract_number'] for row in done['items']} == {original_number}
    assert api.get('/document-templates/' + template['id'])['version'] == template['version']
    assert len(api.get('/document-templates/' + template['id'] + '/revisions')['items']) == 1
    pdf = pc(o, 'GET', f"/admissions/{admission['id']}/issued/{corrected['id']}").content
    text = '\n'.join(page.extract_text() for page in PdfReader(BytesIO(pdf)).pages)
    assert '900,00' in text and 'Via corrigida 2' in text
    assert api.get('/admissions/' + admission['id'])['contract']['issued_document_id'] == corrected['id']


def test_reopening_rejects_stale_documents_forms_and_repeated_command(online):
    from app import models as m
    from app.db import SessionLocal
    api = online['api']
    template, admission, issued, payload = prepared_contract(online)
    path = '/issued-documents/' + issued['id'] + '/reopen'
    api.post(path, {'version': issued['version'] + 1, 'reason': 'Versão desatualizada.'}, 409)
    api.post(path, {'version': issued['version'], 'reason': '   '}, 422)
    with SessionLocal() as db:
        assert db.get(m.IssuedDocument, issued['id']).superseded_at is None
        assert db.scalar(select(m.ContractPreparationDraft.id).where(
            m.ContractPreparationDraft.enrollment_id == admission['enrollment_id'])) is None
    correction = reopen(api, issued)
    api.post(path, {'version': issued['version'], 'reason': 'Repetição da requisição.'}, 409)
    api.post(path, {'version': issued['version'] + 1, 'reason': 'Via já substituída.'}, 409)
    api.post('/document-templates/' + template['id'] + '/issue', payload, 409)
    api.call('POST', '/document-templates/' + template['id'] + '/preview', payload, expect=409)
    api.call('PUT', '/document-templates/' + template['id'] + '/preparation', {
        **payload, 'version': correction['version'],
    }, expect=409)
    second = api.post('/document-templates/' + template['id'] + '/issue', {**payload, 'issue_revision': 2})
    assert second['id'] != issued['id'] and second['issue_revision'] == 2
    assert api.get('/enrollments/' + admission['enrollment_id'] + '/contracts')['preparations'] == []


def test_signed_original_remains_identical_and_cannot_sign_the_corrected_copy(online, tmp_path, monkeypatch):
    from app import models as m
    from app.config import settings
    from app.contract_signatures import IssuedDocumentSignature
    from app.db import SessionLocal
    from app.pdf_signing import sign_pdf_pfx
    o = online; api = o['api']
    template, admission, issued, payload = prepared_contract(o)
    cert, pfx = certificate('Responsável sintético', '2.16.76.1.3.1', '01011990' + CPF)
    roots = tmp_path / 'roots'; roots.mkdir()
    (roots / 'guardian.pem').write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    monkeypatch.setattr(settings(), 'signature_trust_roots_dir', roots)
    original = pc(o, 'GET', f"/admissions/{admission['id']}/issued/{issued['id']}").content
    signed = sign_pdf_pfx(original, pfx, 'senha-teste', 'Responsavel')
    pc(o, 'POST', f"/admissions/{admission['id']}/issued/{issued['id']}/external-signature",
       files={'file': ('via-assinada.pdf', signed, 'application/pdf')})
    validated = api.client.post(api.base + f"/issued-documents/{issued['id']}/validate-signature",
        headers=api.headers, data={'signer_cpf': CPF, 'validation_reference': 'ITI-TEST-REOPEN-001'},
        files={'report': ('validacao-ficticia.pdf', blank_pdf(), 'application/pdf')})
    assert validated.status_code == 200, validated.text
    current = api.get('/enrollments/' + admission['enrollment_id'] + '/contracts')['items'][0]
    assert current['signature_status'] == 'verified'
    with SessionLocal() as db:
        row = db.get(m.IssuedDocument, issued['id'])
        original_file_id = row.file_id
        original_snapshot = dict(row.snapshot)
        signature = db.scalar(select(IssuedDocumentSignature).where(
            IssuedDocumentSignature.issued_document_id == row.id))
        signature_id, signature_hash, signed_file_id = signature.id, signature.sha256, signature.file_id
    reopen(api, current)
    assert pc(o, 'GET', f"/admissions/{admission['id']}/issued/{issued['id']}").content == signed
    preserved = pc(o, 'GET', '/admissions/' + admission['id'])['preserved_contracts']
    assert [row['id'] for row in preserved] == [issued['id']]
    correction = api.post('/document-templates/' + template['id'] + '/issue', {
        **payload, 'issue_revision': 2, 'values': {'financeiro.valor_parcela': '930.00'},
    })
    pc(o, 'POST', f"/admissions/{admission['id']}/issued/{correction['id']}/external-signature",
       files={'file': ('assinatura-antiga.pdf', signed, 'application/pdf')}, status=422)
    current_admission = api.get('/admissions/' + admission['id'])
    api.post('/admissions/' + admission['id'] + '/finalize', {
        'version': current_admission['version'], 'reason': 'A via corrigida ainda não foi assinada.',
    }, 409)
    assert api.get('/issued-documents/' + issued['id'] + '/signatures')['cryptographic_valid']
    with SessionLocal() as db:
        old = db.get(m.IssuedDocument, issued['id'])
        new = db.get(m.IssuedDocument, correction['id'])
        signature = db.get(IssuedDocumentSignature, signature_id)
        assert old.file_id == original_file_id and old.snapshot == original_snapshot
        assert signature.file_id == signed_file_id and signature.sha256 == signature_hash == sha256(signed).hexdigest()
        assert new.signature_status == 'unsigned'
        assert new.snapshot['replaces_document_id'] == old.id
        assert new.snapshot['contract_number'] == old.snapshot['contract_number']
        assert db.scalar(select(IssuedDocumentSignature.id).where(
            IssuedDocumentSignature.issued_document_id == new.id)) is None


def test_frozen_contract_can_be_corrected_after_validity_and_model_deactivation(online, monkeypatch):
    from app import contract_templates
    api = online['api']
    today = date.today()
    template, admission, issued, payload = prepared_contract(online, valid_until=str(today + timedelta(days=1)))
    changed = api.patch('/document-templates/' + template['id'], {
        'version': template['version'], 'active': False,
        'body': 'Texto global posterior {{aluno.nome}}. Valor {{financeiro.valor_parcela}}.',
    })

    class LaterDate(date):
        @classmethod
        def today(cls):
            return today + timedelta(days=5)

    monkeypatch.setattr(contract_templates, 'date', LaterDate)
    correction = reopen(api, issued)
    assert correction['template_version'] == template['version']
    second = api.post('/document-templates/' + template['id'] + '/issue', {**payload, 'issue_revision': 2})
    assert second['issue_revision'] == 2
    assert second['template_version'] == str(template['version'])
    assert api.get('/document-templates/' + template['id'])['version'] == changed['version']
    frozen_pdf = pc(online, 'GET', f"/admissions/{admission['id']}/issued/{second['id']}").content
    assert 'Texto global posterior' not in ''.join(page.extract_text() for page in PdfReader(BytesIO(frozen_pdf)).pages)


def test_permission_and_school_checks_leave_original_unchanged(online, client, admin):
    from app import models as m
    from app.db import SessionLocal
    api = online['api']
    _, admission, issued, _ = prepared_contract(online)
    path = '/issued-documents/' + issued['id'] + '/reopen'
    request = {'version': issued['version'], 'reason': 'Tentativa fora da permissão.'}
    for role in ('viewer', 'secretary'):
        peer = API(client, member(api, role), api.school)
        peer.post(path, request, 403)
        assert peer.get('/enrollments/' + admission['enrollment_id'] + '/contracts')['items'][0]['can_reopen'] is False
    other = client.post('/api/v1/schools', headers=admin, json={
        'company_id': api.school['company_id'], 'name': 'Outra escola do teste de correção',
    })
    assert other.status_code == 201
    foreign = API(client, admin, other.json())
    foreign.post(path, request, 404)
    foreign.call('GET', '/enrollments/' + admission['enrollment_id'] + '/contracts', expect=404)
    with SessionLocal() as db:
        document = db.get(m.IssuedDocument, issued['id'])
        assert document.superseded_at is None and document.version == issued['version']
        assert db.scalar(select(m.ContractPreparationDraft.id).where(
            m.ContractPreparationDraft.enrollment_id == admission['enrollment_id'])) is None


def test_reopening_does_not_accept_a_declaration(api):
    catalog = api.catalogs()
    student = api.student()
    enrollment = api.enroll(student, catalog['group'])
    template = api.post('/document-templates', {
        'name': 'Declaração fictícia', 'kind': 'declaration', 'body': 'Declaração {{aluno.nome}}.',
    })
    issued = api.post('/document-templates/' + template['id'] + '/issue', {'enrollment_id': enrollment['id']})
    api.post('/issued-documents/' + issued['id'] + '/reopen', {
        'version': issued['version'], 'reason': 'Operação exclusiva de contratos.',
    }, 409)
    assert api.get('/enrollments/' + enrollment['id'] + '/contracts') == {'items': [], 'preparations': []}


def test_contract_without_online_admission_reopens_and_keeps_original_school_signature(api, tmp_path, monkeypatch):
    from app import models as m
    from app.config import settings
    from app.db import SessionLocal
    with SessionLocal() as db:
        company = db.get(m.Company, api.school['company_id'])
        cnpj = ''.join(char for char in (company.document or '') if char.isdigit()) or '12345678000190'
    cert, pfx = certificate('Escola sintética', '2.16.76.1.3.3', cnpj)
    roots = tmp_path / 'school-roots'; roots.mkdir()
    (roots / 'school.pem').write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    monkeypatch.setattr(settings(), 'signature_trust_roots_dir', roots)
    configured = api.client.put(api.base + '/signing-certificate/a1', headers=api.headers,
        files={'file': ('escola-teste.p12', pfx)}, data={'password': 'senha-teste'})
    assert configured.status_code == 200, configured.text
    catalog = api.catalogs()
    student = api.student()
    api.guardian(student)
    enrollment = api.enroll(student, catalog['group'])
    template = api.post('/document-templates', {
        'name': 'Contrato da matrícula manual', 'kind': 'educational_contract',
        'body': 'Contrato de {{aluno.nome}}.', 'require_signature': True,
    })
    payload = {'enrollment_id': enrollment['id'], 'template_version': template['version'], 'issue_revision': 1, 'confirm_without_values': True}
    first = api.post('/document-templates/' + template['id'] + '/issue', payload)
    assert first['signature_status'] == 'company_signed'
    signature = api.get('/issued-documents/' + first['id'] + '/signatures')
    signed_bytes = api.call('GET', '/files/' + signature['file_id'] + '/download').content
    correction = reopen(api, first)
    assert correction['admission_id'] is None
    second = api.post('/document-templates/' + template['id'] + '/issue', {**payload, 'issue_revision': 2})
    assert second['id'] != first['id'] and second['signature_status'] == 'company_signed'
    old_signature = api.get('/issued-documents/' + first['id'] + '/signatures')
    assert old_signature['cryptographic_valid'] and old_signature['superseded']
    assert old_signature['file_id'] == signature['file_id']
    assert api.call('GET', '/files/' + old_signature['file_id'] + '/download').content == signed_bytes
    assert api.get('/enrollments/' + enrollment['id'])['status'] == 'draft'


def test_completed_contract_corrects_twice_without_recreating_enrollment_charges_or_receipt(online, tmp_path, monkeypatch):
    from app import models as m
    from app.common import output
    from app.config import settings
    from app.contract_signatures import IssuedDocumentSignature
    from app.db import SessionLocal
    from app.pdf_signing import sign_pdf_pfx
    o = online; api = o['api']
    template, admission, issued, payload = prepared_contract(o)
    admission_path = '/admissions/' + admission['id']
    with SessionLocal() as db:
        company = db.get(m.Company, api.school['company_id'])
        cnpj = ''.join(char for char in (company.document or '') if char.isdigit()) or '12345678000190'
    school_cert, school_pfx = certificate('Escola fictícia da correção', '2.16.76.1.3.3', cnpj)
    guardian_cert, guardian_pfx = certificate('Responsável fictício da correção', '2.16.76.1.3.1', '01011990' + CPF)
    roots = tmp_path / 'complete-roots'; roots.mkdir()
    for name, cert in [('school', school_cert), ('guardian', guardian_cert)]:
        (roots / (name + '.pem')).write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    monkeypatch.setattr(settings(), 'signature_trust_roots_dir', roots)

    def configure_school_certificate():
        response = api.client.put(api.base + '/signing-certificate/a1', headers=api.headers,
            files={'file': ('escola-teste.p12', school_pfx)}, data={'password': 'senha-teste'})
        assert response.status_code == 200, response.text

    def sign_and_validate(document):
        unsigned = pc(o, 'GET', f"{admission_path}/issued/{document['id']}").content
        signed = sign_pdf_pfx(unsigned, guardian_pfx, 'senha-teste', 'Responsavel')
        pc(o, 'POST', f"{admission_path}/issued/{document['id']}/external-signature",
           files={'file': ('via-assinada-ficticia.pdf', signed, 'application/pdf')})
        response = api.client.post(api.base + f"/issued-documents/{document['id']}/validate-signature",
            headers=api.headers, data={'signer_cpf': CPF, 'validation_reference': 'ITI-TEST-' + document['id']},
            files={'report': ('validacao-ficticia.pdf', blank_pdf(), 'application/pdf')})
        assert response.status_code == 200, response.text

    def business_snapshot():
        with SessionLocal() as db:
            return {
                'enrollment': output(db.get(m.Enrollment, admission['enrollment_id'])),
                'events': [output(event) for event in db.scalars(select(m.EnrollmentEvent).where(
                    m.EnrollmentEvent.enrollment_id == admission['enrollment_id']).order_by(m.EnrollmentEvent.id))],
                'charges': [output(charge) for charge in db.scalars(select(m.BankCharge).where(
                    m.BankCharge.enrollment_id == admission['enrollment_id']).order_by(m.BankCharge.id))],
                'receipts': [output(receipt) for receipt in db.scalars(select(m.IssuedDocument).where(
                    m.IssuedDocument.enrollment_id == admission['enrollment_id'],
                    m.IssuedDocument.kind == 'enrollment_receipt').order_by(m.IssuedDocument.id))],
            }

    configure_school_certificate()
    sign_and_validate(issued)
    completed = api.post(admission_path + '/finalize', {
        'version': admission['version'], 'reason': 'Conferência das duas assinaturas da matrícula.',
    }, 200)
    assert completed['status'] == 'enrolled' and completed['enrollment']['status'] == 'active'
    original_signed = pc(o, 'GET', f"{admission_path}/issued/{issued['id']}").content
    original_signatures = api.get('/issued-documents/' + issued['id'] + '/signatures')
    assert original_signatures['cryptographic_valid'] and len(original_signatures['signatures']) == 2
    api.post('/bank-charges', {
        'enrollment_id': admission['enrollment_id'], 'collection_mode': 'manual', 'amount': '150.00',
        'due_on': date.today().isoformat(), 'description': 'Mensalidade posterior à efetivação',
        'required_for_enrollment': True, 'client_key': str(uuid4()),
    })
    original_business = business_snapshot()
    assert len(original_business['receipts']) == len(original_business['charges']) == 1
    original_ids = {item['id'] for item in completed['issued_documents']}
    assert api.call('DELETE', '/signing-certificate/a1') == {'configured': False}
    reopened = api.post(admission_path + '/reopen', {
        'version': completed['version'], 'reason': 'Reabertura administrativa para conferir dados.',
    }, 200)
    readiness = api.get(admission_path + '/readiness')
    assert readiness['ready'] and readiness['correction_pending']
    assert all(item['ready'] for item in readiness['checks'] if item['code'] == 'certificate')
    completed = api.post(admission_path + '/finalize', {
        'version': reopened['version'], 'reason': 'Dados conferidos sem alterar a via assinada.',
    }, 200)
    assert {item['id'] for item in completed['issued_documents']} == original_ids
    assert business_snapshot() == original_business
    assert pc(o, 'GET', f"{admission_path}/issued/{issued['id']}").content == original_signed

    previous_signed = original_signed
    for issue_revision in (2, 3):
        reopened = api.post(admission_path + '/contract-reopen', {
            'version': completed['version'], 'reason': f'Correção humana da via {issue_revision}.',
        }, 200)
        assert reopened['status'] == 'approved' and reopened['contract_correction_open']
        assert reopened['contract']['issued_document_id'] is None
        assert reopened['contract']['issue_revision'] == issue_revision
        assert business_snapshot() == original_business
        new_document = api.post('/document-templates/' + template['id'] + '/issue', {
            **payload, 'issue_revision': issue_revision,
            'values': {'financeiro.valor_parcela': str(840 + issue_revision)},
        })
        api.post(admission_path + '/finalize', {
            'version': reopened['version'], 'reason': 'Não reutilizar assinatura da via anterior.',
        }, 409)
        pc(o, 'POST', f"{admission_path}/issued/{new_document['id']}/external-signature",
           files={'file': ('via-anterior.pdf', previous_signed, 'application/pdf')}, status=422)
        sign_and_validate(new_document)
        if issue_revision == 2:
            readiness = api.get(admission_path + '/readiness')
            assert not readiness['ready']
            assert not next(item for item in readiness['checks'] if item['code'] == 'certificate')['ready']
            api.post(admission_path + '/finalize', {
                'version': reopened['version'], 'reason': 'A nova via precisa de assinatura institucional.',
            }, 409)
            configure_school_certificate()
        assert api.get(admission_path + '/readiness')['ready']
        completed = api.post(admission_path + '/finalize', {
            'version': reopened['version'], 'reason': f'Conferida e concluída a correção {issue_revision}.',
        }, 200)
        assert completed['status'] == 'enrolled' and not completed['contract_correction_open']
        assert completed['enrollment']['status'] == 'active'
        assert completed['contract']['issued_document_id'] == new_document['id']
        assert business_snapshot() == original_business
        signed_status = api.get('/issued-documents/' + new_document['id'] + '/signatures')
        assert signed_status['cryptographic_valid'] and len(signed_status['signatures']) == 2
        previous_signed = pc(o, 'GET', f"{admission_path}/issued/{new_document['id']}").content
        assert pc(o, 'GET', f"{admission_path}/issued/{issued['id']}").content == original_signed

    with SessionLocal() as db:
        documents = db.scalars(select(m.IssuedDocument).where(
            m.IssuedDocument.enrollment_id == admission['enrollment_id'],
            m.IssuedDocument.template_id == template['id']).order_by(m.IssuedDocument.issue_revision)).all()
        assert [document.issue_revision for document in documents] == [1, 2, 3]
        assert len({document.snapshot['contract_number'] for document in documents}) == 1
        for document in documents:
            signatures = db.scalars(select(IssuedDocumentSignature).where(
                IssuedDocumentSignature.issued_document_id == document.id)).all()
            assert len(signatures) == 2


def test_historical_copy_cannot_start_personal_a1_or_govbr_signature(signing_case, monkeypatch):
    from app import personal_signing as module
    from app.contract_signatures import IssuedDocumentSignature
    from app.db import SessionLocal
    from app.govbr_login import GovBRLoginConfig
    from app.govbr_signing import GovBRConfig
    from app.personal_signing import GovBRSignatureSession
    o = signing_case; api = o['api']
    assert o['issued']['signature_status'] == 'company_signed'
    reopen(api, o['issued'])
    login = GovBRLoginConfig('test-login-client', 'test-login-secret', 'https://sso.staging.acesso.gov.br',
                            'https://escola.example.test/api/v1/portal/signing/govbr/callback')
    config = GovBRConfig(True, True, True, 'test-sign-client', 'test-sign-secret', login.redirect_uri,
                        'https://cas.staging.iti.br/oauth2.0', 'https://assinatura-api.staging.iti.br')
    monkeypatch.setattr(module, 'configuration', lambda: (config, login))

    def unexpected_signing(*args, **kwargs):
        raise AssertionError('Uma via histórica não pode iniciar assinatura nem autorização externa.')

    monkeypatch.setattr(module, 'sign_pdf_pfx', unexpected_signing)
    monkeypatch.setattr(module.GovBRLoginClient, 'authorization_url', unexpected_signing)
    form_post(o, o['path'] + '/sign-a1', files={'file': ('responsavel-teste.pfx', o['pfx'])},
              data={'password': 'senha-teste', 'consent': 'true'}, status=409)
    form_post(o, o['path'] + '/sign-govbr', data={'consent': 'true'}, status=409)
    with SessionLocal() as db:
        assert db.scalar(select(GovBRSignatureSession.id).where(
            GovBRSignatureSession.issued_document_id == o['issued']['id'])) is None
        signatures = db.scalars(select(IssuedDocumentSignature).where(
            IssuedDocumentSignature.issued_document_id == o['issued']['id'])).all()
        assert len(signatures) == 1 and signatures[0].source == 'company_a1'
