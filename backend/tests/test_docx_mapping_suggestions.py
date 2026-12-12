"""Reconhecimento de lacunas em DOCX sintéticos, sempre com revisão explícita."""
import io
from xml.sax.saxutils import escape
from zipfile import ZipFile

from lxml import etree as ET

from app.contract_templates import FIELDS
from app.docx_layout import NS, fill, mapped, suggest


def _docx(*lines, header=None):
    def paragraphs(rows):
        return ''.join('<w:p>' + ''.join(
            f'<w:r><w:t xml:space="preserve">{escape(chunk)}</w:t></w:r>' for chunk in row
        ) + '</w:p>' for row in rows)
    out = io.BytesIO()
    with ZipFile(out, 'w') as z:
        z.writestr('word/document.xml', f'<w:document xmlns:w="{NS["w"]}"><w:body>'
                   f'{paragraphs(lines)}</w:body></w:document>')
        if header:
            z.writestr('word/header1.xml', f'<w:hdr xmlns:w="{NS["w"]}">{paragraphs([header])}</w:hdr>')
    return out.getvalue()


def test_masks_across_runs_and_continuation_labels_are_reviewed_once():
    original = _docx(
        ('Contratante I: ', 'XXXX', '  Data Nascimento: XX/', 'XX/XXXX  CPF: XXX.', 'XXX.XXX-XX'),
        ('CEP: XXXXX-XXX   Endereço: XXX Bairro: _______ Cidade: ____ UF: XX E-mail: XXXX',),
        ('Contratante II: XXXX   CEP:',), ('XXXXXX-XX   Cidade:',), ('XXXX  UF: RJ',),
        ('DADOS DO ALUNO:',), ('Nome: XXXX Série: XXXXX Data de Nascimento: __/__/____',),
    )
    hints = suggest(original)
    assert [h['field'] for h in hints] == [
        'contratante1.nome', 'contratante1.nascimento', 'contratante1.cpf',
        'contratante1.cep', 'contratante1.endereco', 'contratante1.bairro',
        'contratante1.cidade', 'contratante1.uf', 'contratante1.email',
        'contratante2.nome', 'contratante2.cep', 'contratante2.cidade',
        'aluno.nome', 'matricula.serie', 'aluno.nascimento',
    ]
    assert {h['field'] for h in hints} <= {key for key, *_ in FIELDS}
    assert all(not h['accepted'] and h['confidence'] == 'review' for h in hints)
    assert [h['original'] for h in hints[1:4]] == ['XX/XX/XXXX', 'XXX.XXX.XXX-XX', 'XXXXX-XXX']
    assert hints[10]['start'] == 0 and hints[10]['context'].startswith('CEP:')
    assert hints[11]['start'] == 0 and hints[11]['context'].startswith('Cidade:')
    with ZipFile(io.BytesIO(original)) as a, ZipFile(io.BytesIO(mapped(original, hints))) as b:
        assert a.read('word/document.xml') == b.read('word/document.xml')
    # As mesmas coordenadas valem na aprovação e na emissão.
    values = {h['field']: f'Valor{h["id"]}' for h in hints}
    result = fill(mapped(original, [dict(h, accepted=True) for h in hints]), values)
    with ZipFile(io.BytesIO(result)) as z:
        text = ''.join(ET.fromstring(z.read('word/document.xml')).itertext())
        assert 'Data Nascimento: Valor1  CPF: Valor2' in text
        assert 'CEP:Valor10   Cidade:Valor11  UF: RJ' in text
        assert 'XXX' not in text and '__' not in text and '{{' not in text


def test_no_placeholder_in_signature_lines_separators_or_clothing_sizes():
    original = _docx(
        ('___________________     ___________________',),
        ('Assinatura: _______________',),
        ('Tamanho XXX, XXXG ou XXXL. Cláusula XXX. Art. XX',),
        ('TESTEMUNHAS:',),
        ('NOME I: _______    NOME II: _______',),
        ('CPF: ___.___.___-__    CPF: ___.___.___-__',),
    )
    hints = suggest(original)
    assert [h['field'] for h in hints] == [
        'testemunha1.nome', 'testemunha2.nome', 'testemunha1.cpf', 'testemunha2.cpf',
    ]
    assert [h['id'] for h in hints] == [0, 1, 2, 3]
    assert all(not h['accepted'] for h in hints)


def test_ambiguous_blanks_do_not_inherit_other_fields_or_cross_parts():
    hints = suggest(_docx(
        ('Dados do aluno: Nome: XXX  E-mail: XXX',),
        ('Cláusula 1. Termo',), ('Nome: XXXX',),
        ('Dia _____ de __________ de 2030',),
        ('Contratante 2: XXX',),
        header=('CPF: XXX.XXX.XXX-XX Unidade: {{matricula.', 'unidade}}'),
    ))
    assert [h['field'] for h in hints] == [
        'aluno.nome', '', '', '', '', 'contratante2.nome', '', 'matricula.unidade',
    ]
    assert [h['field'] for h in hints if h['accepted']] == ['matricula.unidade']
    assert hints[-1]['confidence'] == 'explicit' and hints[-1]['part'] == 'word/header1.xml'
