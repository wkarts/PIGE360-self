"""The Secretary explicitly publishes, sees the financial change, and controls notices."""
from io import BytesIO

from pypdf import PdfReader

from test_contract_reopening import prepared_contract, reopen
from test_online import online, pc


def test_reopening_comparison_and_optional_notice_once(online):
    o = online
    api = o['api']
    template, admission, original, payload = prepared_contract(o)
    old = reopen(api, original)
    path = '/document-templates/' + template['id']
    change = {**payload, 'issue_revision': old['issue_revision'],
              'values': {'financeiro.valor_parcela': '588.00', 'financeiro.valor_matricula': '294.00'}}
    preview = api.post(path + '/preview', change, 200)
    financial = {row['key']:row for row in preview['financial_review']['rows']}
    assert financial['financeiro.valor_parcela']['previous'] == '840,00'
    assert financial['financeiro.valor_parcela']['current'] == '588,00'
    assert financial['financeiro.valor_matricula']['current'] == '294,00'
    public = f"/admissions/{admission['id']}"
    before = pc(o,'GET',public)
    assert not any(row['kind'] in ('reopened','contract_published') for row in before['messages'])
    issued = api.post(path + '/issue', change)
    after = pc(o,'GET',public)
    assert after['contract']['issued_document_id'] == issued['id']
    assert not any(row['kind']=='contract_published' for row in after['messages'])
    pdf = pc(o,'GET',f"{public}/issued/{issued['id']}").content
    assert 'Valor da matrícula: R$ 294,00' in '\n'.join(p.extract_text() or '' for p in PdfReader(BytesIO(pdf)).pages)
    notify = f"/issued-documents/{issued['id']}/notify-family"
    assert api.post(notify,{},200)['replayed'] is False
    assert api.post(notify,{},200)['replayed'] is True
    assert api.post(path + '/issue', {**change,'notify_family':True})['id'] == issued['id']
    assert sum(row['kind']=='contract_published' for row in pc(o,'GET',public)['messages']) == 1
    api.post(f"/issued-documents/{original['id']}/notify-family",{},409)


def test_emission_without_amounts_needs_explicit_review_and_disclosure(online):
    o = online
    api = o['api']
    template, admission, original, payload = prepared_contract(o,field_options={})
    old = reopen(api, original)
    data = {**payload, 'issue_revision': old['issue_revision'], 'values': {}}
    path='/document-templates/'+template['id']
    preview=api.post(path+'/preview',data,200)
    assert preview['financial_review']['without_values'] is True
    api.post(path+'/issue',data,422)
    issued=api.post(path+'/issue',{**data,'confirm_without_values':True})
    pdf=pc(o,'GET',f"/admissions/{admission['id']}/issued/{issued['id']}").content
    assert 'Valores financeiros não informados nesta via' in '\n'.join(p.extract_text() or '' for p in PdfReader(BytesIO(pdf)).pages)
