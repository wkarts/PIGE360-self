"""Posição e ordem das assinaturas com certificados e matrículas sintéticos."""
import asyncio
from io import BytesIO

from cryptography.hazmat.primitives import serialization
from pypdf import PdfReader
import pytest

from app import models as m
from app.config import settings
from app.contract_marks import GUARDIAN_FIELD, SCHOOL_FIELD
from app.db import SessionLocal
from app.govbr_signing import sign_pdf_with_govbr
from app.pdf_signing import inspect_signatures, sign_pdf_pfx, trust_roots
from test_contract_signatures import certificate
from test_govbr_signing import MockGovBRSigner, certificate as gov_certificate


def model(mode):
    lines = ['Contrato educacional com {{aluno.nome}}.', '[[assinatura.manual]]',
             '[[assinatura.' + mode + ']]', 'Outra página do contrato.', '[[assinatura.govbr]]']
    paragraphs = [{'align': 'center', 'runs': [{'text': line}]} for line in lines]
    paragraphs[3]['page_break_before'] = True
    return dict(name='Contrato com assinaturas', require_signature=True, body='\n'.join(lines),
                rich_text={'version': 1, 'paragraphs': paragraphs}, footer='Secretaria')


def fields(pdf):
    return {widget['/T']: (index, widget) for index, page in enumerate(pdf.pages)
            for ref in page.get('/Annots', []) if (widget := ref.get_object()).get('/T')}


@pytest.mark.parametrize('mode,expected', [('escola', [0]), ('escola_ultima', [1]), ('escola_todas', [0, 1])])
def test_editor_stamp_placement_does_not_sign(api, mode, expected):
    proof = api.post('/document-templates/preview.pdf', model(mode), 200)
    pdf = PdfReader(BytesIO(proof.content))
    assert len(pdf.pages) == 2
    texts = [page.extract_text() for page in pdf.pages]
    assert all('[[assinatura' not in text and 'Secretaria' in text for text in texts)
    assert [i for i, text in enumerate(texts) if 'Certificado A1 da escola' in text] == expected
    assert 'Assinatura manual' in texts[0] and 'via GOV.BR' in texts[1]
    widgets = fields(pdf)
    assert widgets[GUARDIAN_FIELD][0] == 1
    page, widget = widgets[SCHOOL_FIELD]
    assert page == expected[-1] and '/V' not in widget
    assert (float(widget['/Rect'][1]) > 400) == (mode == 'escola')
    assert not api.get('/document-templates')['items']


def test_plain_text_footer_and_invalid_anchors(api):
    base = dict(name='Modelo simples', body='Contrato escolar de {{aluno.nome}}.\n[[assinatura.govbr]]',
                footer='Rodapé do contrato\n[[assinatura.escola]]', require_signature=True)
    for patch in ({'kind': 'declaration'}, {'header': '[[assinatura.manual]]'},
                  {'footer': '[[assinatura.govbr]]'}, {'footer': 'texto [[assinatura.escola]]'},
                  {'body': base['body'] + '\n[[assinatura.escola_todas]]'},
                  {'body': base['body'] + '\n[[assinatura.manual]]' * 8}):
        api.post('/document-templates', {**base, **patch}, 422)
    template = api.post('/document-templates', base)
    path = '/document-templates/' + template['id']
    api.post(path + '/preview.pdf', {'values': {'aluno.nome': '[[assinatura.manual]]'}}, 422)
    preview = api.post(path + '/preview.pdf', {'values': {'aluno.nome': 'Exemplo', 'financeiro.valor_matricula': '55,75'}}, 200)
    text = PdfReader(BytesIO(preview.content)).pages[0].extract_text()
    assert 'Rodapé do contrato' in text and 'Certificado A1 da escola' in text
    assert 'Valor da matrícula: R$ 55,75' in text and '[[assinatura' not in text


def test_repeated_stamp_on_complementary_sheet(api):
    base = dict(name='Modelo com folha complementar', require_signature=True,
                body='Contrato de serviços escolares.', footer='[[assinatura.escola_todas]]')
    proof = api.post('/document-templates/preview.pdf', base, 200)
    pdf = PdfReader(BytesIO(proof.content))
    assert len(pdf.pages) == 2
    assert all('Certificado A1 da escola' in page.extract_text() for page in pdf.pages)
    assert 'Responsável pela matrícula' in pdf.pages[-1].extract_text()
    positions = fields(pdf)
    assert positions[SCHOOL_FIELD][0] == positions[GUARDIAN_FIELD][0] == 1
    assert positions[SCHOOL_FIELD][1]['/Rect'][3] < positions[GUARDIAN_FIELD][1]['/Rect'][1]


def test_school_first_repeated_visual_stamp_and_one_pades_revision(api, tmp_path, monkeypatch):
    year = api.catalogs()
    enrollment = api.enroll(api.student('Aluno sintético'), year['group'])
    with SessionLocal() as db:
        company = db.get(m.Company, api.school['company_id'])
        cnpj = ''.join(c for c in (company.document or '') if c.isdigit()) or '12345678000190'
        company_name = company.name
    cert, pfx = certificate('Escola Teste', '2.16.76.1.3.3', cnpj)
    guardian, personal = certificate('Responsavel', '2.16.76.1.3.1', '0101199012345678901')
    for i, item in enumerate((cert, guardian)):
        (tmp_path / f'root-{i}.pem').write_bytes(item.public_bytes(serialization.Encoding.PEM))
    monkeypatch.setattr(settings(), 'signature_trust_roots_dir', tmp_path)
    api.call('PUT', '/signing-certificate/a1', files={'file': ('escola.p12', pfx)},
             data={'password': 'senha-teste'})
    template = api.post('/document-templates', model('escola_todas'))
    path = '/document-templates/' + template['id'] + '/issue'
    payload = {'enrollment_id': enrollment['id'], 'confirm_without_values': True,
               'identification_footer': True}
    result = api.post(path, payload)
    assert result['signature_status'] == 'company_signed'
    assert api.post(path, payload)['id'] == result['id']
    status = api.get('/issued-documents/' + result['id'] + '/signatures')
    assert status['signature_valid'] and len(status['signatures']) == 1
    unsigned = api.get('/files/' + result['file_id'] + '/download').content
    signed = api.get('/files/' + status['file_id'] + '/download').content
    assert signed.startswith(unsigned)
    before, after = PdfReader(BytesIO(unsigned)), PdfReader(BytesIO(signed))
    assert len(before.pages) == len(after.pages) == 2
    assert 'Assinado digitalmente' not in before.pages[0].extract_text()
    assert 'Assinado digitalmente com A1' in after.pages[0].extract_text()
    for page in after.pages:
        text = page.extract_text()
        assert company_name in text and 'Certificado A1 da escola' in text
        assert '[[assinatura' not in text
    assert 'Valores financeiros não informados' in after.pages[-1].extract_text()
    assert fields(after)[SCHOOL_FIELD][1]['/V']
    assert '/V' not in fields(after)[GUARDIAN_FIELD][1]
    roots = trust_roots(tmp_path)
    second = sign_pdf_pfx(signed, personal, 'senha-teste', GUARDIAN_FIELD)
    assert inspect_signatures(second, roots=roots)['chain_trusted']
    # O provedor simulado devolve um PKCS#7 de teste. A anotação permanece
    # exatamente no lugar escolhido pelo autor do modelo.
    provider = MockGovBRSigner(gov_certificate()[1])
    gov_pdf = asyncio.run(sign_pdf_with_govbr(signed, provider, 'mock-token', GUARDIAN_FIELD))
    assert len(provider.hashes) == 1 and gov_pdf.startswith(signed)
    assert len(inspect_signatures(gov_pdf)['signatures']) == 2
    index, guardian_widget = fields(PdfReader(BytesIO(gov_pdf)))[GUARDIAN_FIELD]
    assert index == 1 and guardian_widget['/V'] and guardian_widget['/AP']
    assert guardian_widget['/Rect'] == fields(after)[GUARDIAN_FIELD][1]['/Rect']
    # Na ordem inversa, só o campo reservado pode mudar após a assinatura familiar.
    first = sign_pdf_pfx(unsigned, personal, 'senha-teste', GUARDIAN_FIELD)
    final = sign_pdf_pfx(first, pfx, 'senha-teste', SCHOOL_FIELD, school_stamp='escola_todas')
    assert final.startswith(first)
    checked = inspect_signatures(final, roots=roots)
    assert checked['chain_trusted'] and len(checked['signatures']) == 2
    assert fields(PdfReader(BytesIO(final)))[SCHOOL_FIELD][1]['/V']
