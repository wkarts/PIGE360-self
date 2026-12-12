"""Modelos de documentos da escola: DOCX local editável, prévia e emissão PDF."""
import hashlib
import io
import json
import re
import zipfile
from datetime import date
from html import escape as html_escape
from pathlib import Path
from types import SimpleNamespace
from typing import Annotated
from threading import RLock
from xml.etree import ElementTree as ET

from fastapi import APIRouter, File, Request, UploadFile
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError, model_validator
from sqlalchemy import select
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

from . import models as m
from .common import audit, output
from .contract_marks import GUARDIAN_FIELD, SIGNATURE_PREFIX, SignatureLayout, markers
from .documents import validate_upload, write_file
from .docx_letterhead import extract_letterhead
from .institution import InstitutionAsset, identity_data
from .security import Actor, DB, Scope, check_version, fail, lock_school, require, scoped
from .storage import read_bytes
from .contract_fields import (FieldOptions, clean_paragraph, empty_heading, input_type, input_value,
                              normalize_value, paragraph_edits, render_text)

router = APIRouter(prefix='/api/v1/schools/{school_id}', tags=['Modelos de documentos'])
PLACEHOLDER = re.compile(r'\{\{\s*([a-z][a-z0-9_.]{0,79})\s*\}\}')
ANY_PLACEHOLDER = re.compile(r'\{\{([^{}]*)\}\}')
KIND = re.compile(r'^[a-z][a-z0-9_]{1,39}$')
NS = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
FIELDS = [
    ('escola.nome', 'Nome da escola', 'cadastro'),
    ('escola.razao_social', 'Razão social da mantenedora', 'cadastro'),
    ('escola.cnpj', 'CNPJ da mantenedora', 'cadastro'),
    ('escola.endereco', 'Endereço da escola', 'cadastro'),
    ('escola.cep', 'CEP', 'cadastro'), ('escola.bairro', 'Bairro', 'cadastro'),
    ('escola.cidade', 'Cidade', 'cadastro'), ('escola.uf', 'UF', 'cadastro'),
    ('escola.telefone', 'Telefone', 'cadastro'), ('escola.email', 'E-mail', 'cadastro'),
    ('aluno.nome', 'Nome do aluno', 'cadastro'), ('aluno.nascimento', 'Nascimento do aluno', 'cadastro'),
    ('aluno.cpf', 'CPF do aluno', 'cadastro'),
    ('matricula.numero', 'Número da matrícula', 'cadastro'),
    ('matricula.data', 'Data da matrícula', 'cadastro'),
    ('matricula.ano_letivo', 'Ano letivo', 'cadastro'),
    ('matricula.serie', 'Série ou etapa', 'cadastro'),
    ('matricula.turma', 'Turma', 'cadastro'),
    ('matricula.turno', 'Turno', 'cadastro'),
    ('matricula.unidade', 'Unidade', 'cadastro'),
    ('contratante1.nome', 'Contratante I', 'cadastro'),
    ('contratante1.nascimento', 'Nascimento do contratante I', 'cadastro'),
    ('contratante1.cpf', 'CPF do contratante I', 'cadastro'),
    ('contratante1.cep', 'CEP do contratante I', 'cadastro'),
    ('contratante1.endereco', 'Endereço do contratante I', 'cadastro'),
    ('contratante1.bairro', 'Bairro do contratante I', 'cadastro'),
    ('contratante1.cidade', 'Cidade do contratante I', 'cadastro'),
    ('contratante1.uf', 'UF do contratante I', 'cadastro'),
    ('contratante1.email', 'E-mail do contratante I', 'cadastro'),
    ('contratante2.nome', 'Contratante II', 'cadastro'),
    ('contratante2.nascimento', 'Nascimento do contratante II', 'cadastro'),
    ('contratante2.cpf', 'CPF do contratante II', 'cadastro'),
    ('contratante2.cep', 'CEP do contratante II', 'cadastro'),
    ('contratante2.endereco', 'Endereço do contratante II', 'cadastro'),
    ('contratante2.bairro', 'Bairro do contratante II', 'cadastro'),
    ('contratante2.cidade', 'Cidade do contratante II', 'cadastro'),
    ('contratante2.uf', 'UF do contratante II', 'cadastro'),
    ('contratante2.email', 'E-mail do contratante II', 'cadastro'),
    ('financeiro.valor_matricula', 'Valor da matrícula', 'manual'),
    ('financeiro.valor_contraturno', 'Valor do contraturno', 'manual'),
    ('financeiro.anuidade', 'Valor da anuidade', 'manual'),
    ('financeiro.parcelas', 'Número de parcelas', 'manual'),
    ('financeiro.valor_parcela', 'Valor da parcela', 'manual'),
    ('financeiro.dia_vencimento', 'Dia de vencimento', 'manual'),
    ('financeiro.desconto_pontualidade', 'Desconto de pontualidade', 'manual'),
    ('financeiro.desconto_especial', 'Benefício especial', 'manual'),
    ('assinatura.cidade', 'Cidade da assinatura', 'manual'),
    ('assinatura.uf', 'UF da assinatura', 'manual'),
    ('assinatura.data', 'Data da assinatura', 'manual'),
    ('testemunha1.nome', 'Nome da testemunha I', 'manual'),
    ('testemunha1.cpf', 'CPF da testemunha I', 'manual'),
    ('testemunha2.nome', 'Nome da testemunha II', 'manual'),
    ('testemunha2.cpf', 'CPF da testemunha II', 'manual'),
]
STUDENT_FORM_FIELDS = {
    'plano_saude': ('health_plan','Plano de saúde'),
    'alergias': ('allergies','Alergias informadas'),
    'medicamentos': ('medications','Medicamentos informados'),
    'observacoes_saude': ('health_notes','Observações de saúde'),
    'necessidades_especificas': ('special_needs','Necessidades específicas informadas'),
    'transporte_autorizado': ('authorized_transport','Transporte autorizado'),
    'escola_anterior': ('previous_school','Escola anterior'),
    'nis': ('nis','NIS do aluno'), 'sus': ('sus_card','Cartão SUS'),
    'observacoes': ('student_notes','Observações da ficha'),
}
FIELDS += [('aluno.'+key,label,'cadastro') for key,(_,label) in STUDENT_FORM_FIELDS.items()]
FIELDS += [('consentimento.imagem','Consentimento de imagem — conferir declaração expressa','manual')]
AUTOMATIC_FIELDS = {key for key, _, source in FIELDS if source == 'cadastro'}
PDF_LOCK = RLock()


def _is_contract_kind(kind: str) -> bool:
    """Contratos em inglês ou português exigem assinatura A1 da escola."""
    return bool({'contract', 'contracts', 'contrato', 'contratos'} & set(kind.split('_')))


# Preservar espaços entre trechos e limites de parágrafo do editor visual.
TemplateBody = Annotated[str, StringConstraints(strip_whitespace=False, min_length=10, max_length=100000)]
TemplateMargin = Annotated[str, StringConstraints(strip_whitespace=False, max_length=500)]
# Os três textos continuam nas colunas do modelo. Apenas a formatação usa o JSON da revisão.
FORMATTED_SECTIONS = {'rich_text': 'body', 'header_rich_text': 'header', 'footer_rich_text': 'footer'}
FORMAT_KEYS = set(FORMATTED_SECTIONS)


class TemplateInput(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    name: str = Field(min_length=2, max_length=160)
    kind: str = Field(default='educational_contract', pattern=r'^[a-z][a-z0-9_]{1,39}$')
    header: TemplateMargin = ''
    header_rich_text: dict | None = None
    body: TemplateBody
    rich_text: dict | None = None
    footer: TemplateMargin = ''
    footer_rich_text: dict | None = None
    academic_year_id: str | None = None
    valid_from: date | None = None
    valid_until: date | None = None
    active: bool = True
    require_signature: bool = False
    source_docx_file_id: str | None = None
    docx_mapping: list[dict] = Field(default_factory=list,max_length=500)
    docx_reviewed: bool = False
    field_options: dict[str, FieldOptions] = Field(default_factory=dict, max_length=160)

    @model_validator(mode='after')
    def validate_period(self):
        if len(self.body.strip()) < 10:
            raise ValueError('Digite pelo menos 10 caracteres no corpo do modelo.')
        from .contract_media import MediaBudget
        from .rich_text import validate_rich_text
        media_budget = MediaBudget()
        for key, section in FORMATTED_SECTIONS.items():
            styles, text = getattr(self, key), getattr(self, section)
            if styles is None:
                setattr(self, section, text.strip())
            elif self.source_docx_file_id:
                raise ValueError('Use o editor visual ou preserve o layout do Word em cada modelo.')
            else:
                setattr(self, key, validate_rich_text(
                    styles, text, allow_page_breaks=section == 'body', allow_images=True,
                    media_budget=media_budget))
            if not self.source_docx_file_id and '[[imagem]]' in text:
                images = sum('image' in p for p in (styles or {}).get('paragraphs', []))
                if images != text.count('[[imagem]]'):
                    raise ValueError('Imagem sem arquivo. Remova o marcador e insira a imagem pelo editor.')
        if self.valid_from and self.valid_until and self.valid_until < self.valid_from:
            raise ValueError('O término da vigência deve ser posterior ao início.')
        if _is_contract_kind(self.kind) and not self.require_signature:
            raise ValueError('Modelos de contrato exigem assinatura A1 da escola.')
        markers(self.header, self.body, self.footer,
                native_contract=_is_contract_kind(self.kind) and not self.source_docx_file_id)
        _placeholders(self.header + '\n' + self.body + '\n' + self.footer)
        if any(not PLACEHOLDER.fullmatch('{{' + key + '}}') for key in self.field_options):
            raise ValueError('Parâmetro de variável inválido.')
        return self


class TemplateCreate(TemplateInput):
    # A origem serve só para extrair o timbre. A cópia ganha seu próprio arquivo na primeira revisão.
    letterhead_source_id: str | None = Field(default=None, min_length=1, max_length=36, exclude=True)

    @model_validator(mode='after')
    def check_letterhead(self):
        if self.letterhead_source_id and self.source_docx_file_id:
            raise ValueError('O Word original já possui seu próprio layout.')
        return self


class TemplatePreview(TemplateCreate):
    name: str = Field(default='Prévia do modelo', max_length=160)
    template_id: str | None = Field(default=None, max_length=36)


class TemplatePatch(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    version: int = Field(ge=1)
    name: str | None = None
    kind: str | None = None
    header: TemplateMargin | None = None
    header_rich_text: dict | None = None
    body: TemplateBody | None = None
    rich_text: dict | None = None
    footer: TemplateMargin | None = None
    footer_rich_text: dict | None = None
    academic_year_id: str | None = None
    valid_from: date | None = None
    valid_until: date | None = None
    active: bool | None = None
    require_signature: bool | None = None
    source_docx_file_id: str | None = None
    docx_mapping: list[dict] | None = None
    docx_reviewed: bool | None = None
    field_options: dict[str, FieldOptions] | None = None


class RenderInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    enrollment_id: str | None = None
    template_version: int | None = Field(default=None, ge=1)
    issue_revision: int | None = Field(default=None, ge=1)
    identification_footer: bool = False
    confirm_without_values: bool = Field(default=False, strict=True)
    values: dict[str, str] = Field(default_factory=dict)

    @model_validator(mode='after')
    def validate_values(self):
        if len(self.values) > 160:
            raise ValueError('Limite de 160 campos excedido.')
        if any(not PLACEHOLDER.fullmatch('{{' + key + '}}') or len(value) > 2000 for key, value in self.values.items()):
            raise ValueError('Chave ou valor de campo inválido.')
        return self


class IssueInput(RenderInput):
    enrollment_id: str
    notify_family: bool = Field(default=False, strict=True)
    idempotency_key: str | None = Field(default=None, min_length=8, max_length=120, pattern=r'^[A-Za-z0-9._:-]+$')


def _placeholders(content: str) -> list[str]:
    names = list(dict.fromkeys(PLACEHOLDER.findall(content)))
    if len(names) > 160 or any(not PLACEHOLDER.fullmatch('{{' + key + '}}') for key in ANY_PLACEHOLDER.findall(content)):
        fail(422, 'Modelo com campos inválidos ou mais de 160 campos distintos.')
    return names


def _template_fields(template):
    # O documento formatado pertence ao JSON da revisão, não às variáveis do modelo.
    return {key: getattr(template, key) for key in TemplateInput.model_fields if key not in FORMAT_KEYS}


def _formatting(template):
    return {key: getattr(template, key, None) for key in FORMATTED_SECTIONS}


def _current_formatting(db, template):
    revision = m.DocumentTemplateRevision
    row = db.execute(select(*(revision.content[key] for key in FORMATTED_SECTIONS)).where(
        revision.school_id == template.school_id, revision.template_id == template.id,
        revision.version_number == template.version)).one_or_none()
    return dict(zip(FORMATTED_SECTIONS, row)) if row else dict.fromkeys(FORMATTED_SECTIONS)


def _save_revision(db, template: m.DocumentTemplate, actor_id: str, formatting):
    payload = _template_fields(template)
    payload.update({key: value for key, value in formatting.items() if value is not None})
    for key in ('valid_from', 'valid_until'):
        payload[key] = payload[key].isoformat() if payload[key] else None
    payload['source_docx_sha256'] = scoped(db,m.FileRecord,template.source_docx_file_id,template.school_id).sha256 if template.source_docx_file_id else None
    payload['letterhead_file_id'] = template.letterhead_file_id
    payload['letterhead_sha256'] = (
        scoped(db, m.FileRecord, template.letterhead_file_id, template.school_id).sha256
        if template.letterhead_file_id else None
    )
    digest = hashlib.sha256(json.dumps(payload, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    revision = m.DocumentTemplateRevision(school_id=template.school_id, template_id=template.id,
                                          version_number=template.version, content=payload,
                                          sha256=digest, created_by=actor_id)
    db.add(revision)
    db.flush()
    return revision


def _versioned_template(db, template: m.DocumentTemplate, version_number: int | None):
    revision = db.scalar(select(m.DocumentTemplateRevision).where(
        m.DocumentTemplateRevision.school_id == template.school_id,
        m.DocumentTemplateRevision.template_id == template.id,
        m.DocumentTemplateRevision.version_number == (version_number or template.version),
    ))
    if not revision:
        fail(404, 'Versão do modelo não encontrada nesta escola.')
    values = dict(revision.content)
    values.setdefault('field_options', {})
    for key in ('valid_from', 'valid_until'):
        values[key] = date.fromisoformat(values[key]) if values.get(key) else None
    return SimpleNamespace(id=template.id, version=revision.version_number,
                           revision_sha256=revision.sha256, **values)


def _format_date(value) -> str:
    return value.strftime('%d/%m/%Y') if value else ''


def _person_values(person, prefix: str) -> dict[str, str]:
    if not person:
        return {}
    return {
        f'{prefix}.nome': person.name or '',
        f'{prefix}.nascimento': _format_date(person.birth_date),
        f'{prefix}.cpf': person.cpf or '',
        f'{prefix}.cep': person.postal_code or '',
        f'{prefix}.endereco': person.address or (f'{person.street}, {person.address_number}'.strip(', ') if person.street else ''),
        f'{prefix}.bairro': person.district or '',
        f'{prefix}.cidade': person.city or '',
        f'{prefix}.uf': person.state or '',
        f'{prefix}.email': person.email or '',
    }


def _context(db, school: m.School, enrollment: m.Enrollment | None, signer_id=None) -> dict[str, str]:
    company = db.get(m.Company, school.company_id)
    school_name = identity_data(db)['display_name']
    result = {
        'escola.nome': school_name,
        'escola.razao_social': company.name if company else '',
        'escola.cnpj': (company.document or '') if company else '',
        'escola.endereco': school.address or ((company.address or '') if company else ''),
        'escola.cep': (company.postal_code or '') if company else '',
        'escola.bairro': (company.district or '') if company else '',
        'escola.cidade': (company.city or '') if company else '',
        'escola.uf': (company.state or '') if company else '',
        'escola.telefone': school.phone or '',
        'escola.email': school.email or '',
    }
    if not enrollment:
        return result
    student = scoped(db, m.Student, enrollment.student_id, school.id)
    pupil = scoped(db, m.Person, student.person_id, school.id)
    group = scoped(db, m.ClassGroup, enrollment.class_group_id, school.id)
    year = scoped(db, m.AcademicYear, enrollment.academic_year_id, school.id)
    grade = scoped(db, m.Grade, group.grade_id, school.id)
    shift = scoped(db, m.Shift, group.shift_id, school.id)
    unit = scoped(db, m.Unit, group.unit_id, school.id)
    result.update(_person_values(pupil, 'aluno'))
    result.update({'aluno.'+key:str(getattr(student,attribute) or '') for key,(attribute,_) in STUDENT_FORM_FIELDS.items()})
    result.update({
        'matricula.numero': enrollment.number or '',
        'matricula.data': _format_date(enrollment.enrolled_on),
        'matricula.ano_letivo': year.name,
        'matricula.serie': grade.name,
        'matricula.turma': group.name,
        'matricula.turno': shift.name,
        'matricula.unidade': unit.name,
    })
    guardian_links = db.scalars(select(m.GuardianLink).where(
        m.GuardianLink.school_id == school.id, m.GuardianLink.student_id == student.id,
        m.GuardianLink.active.is_(True),
    ).order_by(m.GuardianLink.created_at, m.GuardianLink.id)).all()
    persons = {link.person_id: scoped(db, m.Person, link.person_id, school.id) for link in guardian_links}
    ordered = sorted(guardian_links, key=lambda link: (
        bool(signer_id) and link.person_id != signer_id,
        link.person_id != enrollment.financial_person_id,
        not link.legal,
        not link.primary_contact,
        link.created_at,
        link.id,
    ))
    for index, link in enumerate(ordered[:2], start=1):
        result.update(_person_values(persons[link.person_id], f'contratante{index}'))
    return result


def _applicable(template: m.DocumentTemplate, enrollment: m.Enrollment) -> bool:
    return (not template.academic_year_id or template.academic_year_id == enrollment.academic_year_id) and (
        not template.valid_from or date.today() >= template.valid_from
    ) and (not template.valid_until or date.today() <= template.valid_until)


def _formatted_content(document, selected, fields):
    """Interpolar por parágrafo, mesmo quando a variável cruza trechos de estilos diferentes."""
    from .rich_text import apply_edits, paragraph_text, trim_document
    paragraphs = []
    available = set(fields)
    pending_break = False
    for paragraph in document['paragraphs']:
        pending_break |= paragraph.get('page_break_before', False)
        text = paragraph_text(paragraph)
        if empty_heading(text, selected, available):
            continue
        rendered = re.sub(r'\n{3,}', '\n\n', clean_paragraph(text, selected))
        if not rendered.strip() and (text.strip() or not paragraphs):
            continue
        if not rendered and not paragraph_text(paragraphs[-1]):
            continue
        # Substituir primeiro os tokens completos para a resposta herdar o estilo
        # da abertura. O mesmo tratamento de campos vazios do DOCX remove rótulos.
        edits = [(m.start(), m.end(), selected.get(m.group(1), '')) for m in PLACEHOLDER.finditer(text)]
        current = apply_edits(paragraph, edits) if edits else paragraph
        before = paragraph_text(current)
        if before != rendered:
            current = apply_edits(current, paragraph_edits(before, rendered))
        if pending_break and rendered.strip():
            current = {**current, 'page_break_before': True}
            pending_break = False
        paragraphs.append(current)
    return trim_document({**document, 'paragraphs': paragraphs})


def _render(template, values: dict[str, str]):
    fields = _placeholders('\n'.join((template.header, template.body, template.footer)))
    selected = {key: str(values.get(key, '') or '').strip() for key in fields}
    if any(SIGNATURE_PREFIX in value for value in selected.values()):
        fail(422, 'Insira carimbos apenas no modelo, nunca nos valores dos campos.')
    formatting = _formatting(template)
    if any(formatting.values()):
        selected = {k: v.replace('\r\n', '\n').replace('\r', '\n') for k, v in selected.items()}
    options = getattr(template, 'field_options', {}) or {}
    missing = [key for key, value in selected.items() if not value and options.get(key, {}).get('required', False)]
    def replace(content):
        try: return render_text(content, selected, fields)
        except ValueError as exc: fail(422, str(exc))
    result = {'header': replace(template.header), 'content': replace(template.body),
              'footer': replace(template.footer), 'variables': selected,
              'missing_fields': missing, 'template_version': getattr(template, 'version', None)}
    for key, styles in formatting.items():
        if styles is not None:
            result[key] = _formatted_content(styles, selected, fields)
    return result


def _word_fields(z):
    """Inclui variantes de primeira página e páginas pares, mesmo fora do resumo do editor."""
    from .docx_layout import parts, NS as DOCX_NS
    from lxml import etree
    for part in parts(z):
        root = etree.fromstring(z.read(part))
        for paragraph in root.findall('.//w:p', DOCX_NS):
            yield from _placeholders(''.join(n.text or '' for n in paragraph.findall('.//w:t', DOCX_NS)))


def _available_fields(db, school, template):
    available = set(_placeholders('\n'.join((template.header, template.body, template.footer))))
    if getattr(template, 'source_docx_file_id', None):
        from .docx_layout import mapped, archive
        content = mapped(source_bytes(db, school.id, template.source_docx_file_id), template.docx_mapping)
        with archive(content) as z:
            available.update(_word_fields(z))
    return available


def _render_with_context(db, school, template, enrollment, supplied, actor=None):
    mapped = _available_fields(db, school, template)
    supplemental_keys = {'financeiro.valor_matricula', 'financeiro.valor_contraturno'} if _is_contract_kind(template.kind) else set()
    available = mapped | supplemental_keys
    if available & {'aluno.'+key for key in STUDENT_FORM_FIELDS}:
        if actor is None:fail(403,'Acesso à ficha do aluno necessário para preencher estes campos.')
        require(actor,'students.read')
    if set(supplied) - available:
        fail(422, 'A requisição contém campos que não existem neste modelo.')
    admission = db.scalar(select(m.Admission).where(m.Admission.school_id == school.id, m.Admission.enrollment_id == enrollment.id)) if enrollment else None
    signer_id = (admission.guardian_snapshot or {}).get('signer_person_id') if admission else None
    if signer_id:
        from .admission_parties import signer
        if not signer(db, admission, enrollment):
            fail(409, 'A Secretaria precisa conferir o vínculo legal e o CPF do titular signatário.')
    official = _context(db, school, enrollment, signer_id)
    options = getattr(template, 'field_options', {}) or {}
    sources = {key: 'cadastro' for key, value in official.items() if value}
    # Only fill absent registry values from the snapshot actually approved for this enrollment.
    # Existing nonempty values are never overwritten or silently reconciled.
    if enrollment:
        if admission and admission.status in {'approved', 'enrolled'}:
            from types import SimpleNamespace
            for snapshot, prefix in [(admission.student_data, 'aluno'), (admission.guardian_snapshot, 'contratante1')]:
                if not snapshot: continue
                person = scoped(db, m.Person, scoped(db, m.Student, enrollment.student_id, school.id).person_id if prefix == 'aluno' else (signer_id or enrollment.financial_person_id), school.id) if (prefix == 'aluno' or signer_id or enrollment.financial_person_id) else None
                if not person: continue
                if snapshot.get('cpf') and person.cpf and snapshot['cpf'] != person.cpf: continue
                if snapshot.get('name') and snapshot['name'].strip().casefold() != person.name.strip().casefold(): continue
                if official.get(prefix+'.nome') and official[prefix+'.nome'] != person.name: continue
                # Do not combine structured addresses from conflicting addresses.
                address_conflict = bool(person.address and snapshot.get('address') and person.address.strip().casefold() != snapshot['address'].strip().casefold())
                raw = {key: snapshot.get(key) or (None if key == 'birth_date' else '') for key in ('name', 'birth_date', 'cpf', 'postal_code', 'address', 'street', 'address_number', 'district', 'city', 'state', 'email')}
                try: raw['birth_date'] = date.fromisoformat(raw['birth_date']) if isinstance(raw['birth_date'], str) and raw['birth_date'] else raw['birth_date']
                except ValueError: raw['birth_date'] = None
                for key, value in _person_values(SimpleNamespace(**raw), prefix).items():
                    if address_conflict and key.rsplit('.', 1)[-1] in {'cep', 'endereco', 'bairro', 'cidade', 'uf'}: continue
                    if value and not official.get(key): official[key] = value; sources[key] = 'inscrição conferida'
    normalized = {}
    labels = {key: label for key, label, _ in FIELDS}
    for key, value in supplied.items():
        try: normalized[key] = normalize_value(key, value, options)
        except ValueError as exc: fail(422, f'{labels.get(key, key)}: {exc}')
    for key, value in normalized.items():
        if key in AUTOMATIC_FIELDS and official.get(key) and str(value).strip() != official[key]:
            fail(409, f'O campo {key} já possui valor cadastrado. Corrija o cadastro de origem antes de emitir.')
    values={**official, **normalized}
    result=_render(template,values)
    result['variables']={key:str(values.get(key,'') or '').strip() for key in sorted(available)}
    result['supplemental_financial_values'] = {key:result['variables'][key] for key in sorted(supplemental_keys - mapped)
                                             if result['variables'][key]}
    result['missing_fields']=[key for key,value in result['variables'].items() if not value and options.get(key, {}).get('required', False)]
    result['omitted_fields']=[key for key,value in result['variables'].items() if not value and key not in result['missing_fields']]
    result['field_meta']={key:{'label':labels.get(key,key), 'input_type':input_type(key,options),
        'required':bool(options.get(key,{}).get('required',False)),
        'min':1 if key in {'financeiro.parcelas','financeiro.dia_vencimento'} else 0,
        'max':31 if key=='financeiro.dia_vencimento' else 120 if key=='financeiro.parcelas' else None,
        'source':'desta emissão' if key in normalized else sources.get(key,'não informado'),
        'automatic':bool(official.get(key)), 'input_value':input_value(key,value,options)} for key,value in result['variables'].items()}
    return result


def _pdf_font(db, brand):
    if brand.get('font_family') == 'custom':
        from .school_reports import _font
        return _font(brand, db)
    serif = brand.get('font_family') in {'times', 'georgia'}
    family = 'DejaVuSerif' if serif else 'DejaVuSans'
    regular_path = f'/usr/share/fonts/truetype/dejavu/{family}.ttf'
    bold_path = f'/usr/share/fonts/truetype/dejavu/{family}-Bold.ttf'
    if not Path(regular_path).is_file() or not Path(bold_path).is_file():
        fail(503, 'Fontes PDF da instalação indisponíveis. Instale fonts-dejavu-core.')
    if family not in pdfmetrics.getRegisteredFontNames():
        pdfmetrics.registerFont(TTFont(family, regular_path))
        pdfmetrics.registerFont(TTFont(family+'-Bold', bold_path))
        pdfmetrics.registerFontFamily(family, normal=family, bold=family+'-Bold')
    return family, family+'-Bold'


def _pdf(db, school: m.School, name: str, preview: dict) -> bytes:
    with PDF_LOCK:
        return _render_pdf(db, school, name, preview)


def _word_margins(preview):
    """Combinar seções do Word em uma área útil comum, sem invadir o timbre gerado."""
    # A régua do editor é uma escolha explícita para o documento inteiro.
    manual = (preview.get('rich_text') or {}).get('page_margins')
    if manual:
        return {edge: twips / 20 for edge, twips in manual.items()}
    layouts = [p['word_layout'] for p in (preview.get('rich_text') or {}).get('paragraphs', [])
               if 'word_layout' in p and p['word_layout'].keys() != {'indent'}]
    if not layouts or not any('top' in layout for layout in layouts):
        return None
    default = dict(left=22*mm+6, right=22*mm+6, top=43*mm+6, bottom=32*mm+6)
    margins = {key: min(layout.get(key, value*20) / 20 for layout in layouts)
               for key, value in default.items()}
    paper = preview.get('letterhead_file') or preview.get('letterhead_bytes')
    if not paper or preview['header']:
        margins['top'] = max(margins['top'], default['top'])
    if preview['footer']:
        margins['bottom'] = max(margins['bottom'], default['bottom'])
    return margins


def _render_pdf(db, school: m.School, name: str, preview: dict) -> bytes:
    """Papel timbrado local; entrada é texto, nunca HTML ativo."""
    brand = identity_data(db)
    regular_name, bold_name = _pdf_font(db, brand)
    primary = brand.get('primary_color', '#006D77')
    try:
        accent = colors.HexColor(primary)
    except ValueError:
        accent = colors.black
    buffer = io.BytesIO()
    page_width, page_height = A4
    margins = _word_margins(preview)
    # O Frame criado por SimpleDocTemplate já inclui seis pontos em cada lado.
    page_options = ({key+'Margin': value - 6 for key, value in margins.items()} if margins else
                    dict(leftMargin=22*mm, rightMargin=22*mm, topMargin=43*mm, bottomMargin=32*mm))
    layout = preview.get('signature_layout')
    if layout:
        layout.reserve(page_options)
    doc = SimpleDocTemplate(buffer, pagesize=A4, title=name, author=brand['display_name'], **page_options)
    regular = ParagraphStyle('Contract', fontName=regular_name, fontSize=10, leading=15, spaceAfter=5*mm)
    heading = ParagraphStyle('ContractHeading', parent=regular, fontName=bold_name, fontSize=10.5, leading=15, spaceBefore=4*mm, spaceAfter=2*mm, textColor=accent)
    if preview.get('rich_text'):
        from .rich_text import rich_paragraphs
        flow = rich_paragraphs(preview['rich_text'], regular, allow_page_breaks=True, word_margins=margins,
                               image_height=min(400, doc.height - 12),
                               special_block=layout.block if layout else None)
    else:
        flow = []
        for raw in preview['content'].splitlines():
            line = raw.strip()
            if layout and (block := layout.block(line)):
                flow.append(block)
                continue
            if not line:
                flow.append(Spacer(1, 3*mm))
            else:
                line = ''.join(ch for ch in line if ch == '\t' or ord(ch) >= 32).replace('\t', '    ')
                style = heading if line.upper().startswith(('CLÁUSULA ', 'CLAUSULA ', 'CONTRATO DE ')) else regular
                flow.append(Paragraph(html_escape(line), style))
    if not flow:
        fail(422, 'O corpo do modelo não pode ficar vazio.')
    logo_id = brand.get('logo_asset_id')
    logo = db.get(InstitutionAsset, logo_id) if logo_id else None
    letterhead = preview.get('letterhead_file')
    artwork = read_bytes(letterhead) if letterhead else preview.get('letterhead_bytes')
    background = ImageReader(io.BytesIO(artwork)) if artwork else None
    from .contract_media import ContractWatermark
    mark = (preview.get('rich_text') or {}).get('watermark')
    watermark = ContractWatermark(mark) if mark else None
    custom_header_image = any('image' in p for p in (preview.get('header_rich_text') or {}).get('paragraphs', []))
    logo_reader = None
    if logo and not custom_header_image:
        try:
            logo_reader = ImageReader(io.BytesIO(logo.content))
        except Exception:
            logo_reader = None
    text_style = ParagraphStyle('Letterhead', fontName=regular_name, fontSize=8.5, leading=11, textColor=colors.black)
    footer_style = ParagraphStyle('Letterfooter', parent=text_style, fontSize=7.5, leading=9)

    # Modelos anteriores mantêm as coordenadas originais. Ao mover as réguas,
    # o cabeçalho acompanha a folha e o corpo nunca cobre o rodapé.
    manual = (preview.get('rich_text') or {}).get('page_margins')
    left = margins['left'] if manual else 22*mm
    right = margins['right'] if manual else 22*mm
    top_space = margins['top'] if manual else 43*mm
    bottom_space = margins['bottom'] if manual else 32*mm
    header_inset = min(11*mm, top_space * .22) if manual else 11*mm
    footer_inset = min(12*mm, bottom_space * .32) if manual else 12*mm
    baseline = min(8*mm, bottom_space * .18) if manual else 8*mm
    rule_y = page_height - top_space + (min(7*mm, top_space * .1) if manual else 7*mm)
    def margin(section, style, x, width, max_height):
        # Medir o conteúdo já preenchido uma vez, antes de desenhar a primeira página.
        text = preview[section]
        styles = preview.get(section + '_rich_text')
        if text and styles:
            from .rich_text import rich_paragraphs
            blocks = rich_paragraphs(styles, style, image_height=min(max_height, 42 if section == 'header' else 30))
        else:
            if section == 'header' and not text and not background:
                text = brand['display_name']
            blocks = [Paragraph(html_escape(text).replace('\n', '<br/>'), style)] if text else []
        height = 0
        lines = []
        for block in blocks:
            height += block.wrap(width, max_height)[1]
            if height > max_height:
                label = 'Cabeçalho' if section == 'header' else 'Rodapé'
                fail(422, f'{label} do modelo excede a área reservada. Reduza o texto, as linhas ou o tamanho da fonte.')
            lines.append((block, height))
        top = page_height - header_inset if section == 'header' else footer_inset + height
        return [(block, x, top - end) for block, end in lines]

    header_x = left + (42*mm if logo_reader and not background else 0)
    if not manual and not custom_header_image:
        header = margin('header', text_style, 64*mm, page_width - 85*mm, 23*mm)
    else:
        header = margin('header', text_style, header_x, page_width - header_x - right, top_space * .64)
    footer = margin('footer', footer_style, left, page_width - left - right,
                    bottom_space * .60 if manual else 17*mm)

    def page(canvas, pdf_doc):
        canvas.saveState()
        if background:
            canvas.drawImage(background, 0, 0, width=page_width, height=page_height, mask='auto')
        if watermark:
            watermark.draw(canvas)
        if logo_reader and not background:
            w, h = logo_reader.getSize()
            width = min(38*mm, w * min(13*mm, top_space * .6)/h)
            logo_y = page_height - (header_inset + width*h/w if manual else 22*mm)
            canvas.drawImage(logo_reader, left, logo_y, width=width,
                             height=width*h/w, preserveAspectRatio=True, mask='auto')
        for block, x, y in header + footer:
            block.drawOn(canvas, x, y)
        if not background:
            canvas.setStrokeColor(accent)
            canvas.line(left, rule_y, page_width - right, rule_y)
        canvas.setFont(regular_name, 7)
        if preview.get('editor_preview'):
            canvas.drawString(left, baseline, 'PRÉVIA DO MODELO · SEM VALOR DE EMISSÃO')
        if not preview.get('identification_footer'):
            canvas.drawRightString(page_width - right, baseline, f'Página {pdf_doc.page}')
        canvas.restoreState()
    doc.build(flow, onFirstPage=page, onLaterPages=page)
    return buffer.getvalue()


def _paragraph_text(element) -> str:
    parts = []
    for node in element.iter():
        if not node.tag.startswith('{' + NS['w'] + '}'):
            continue
        tag = node.tag.rsplit('}', 1)[-1]
        if tag == 't':
            parts.append(node.text or '')
        elif tag == 'tab':
            parts.append('\t')
        elif tag in ('br', 'cr'):
            parts.append('\n')
    return ''.join(parts)


def _docx_blocks(root, part: str):
    parent = root.find('w:body', NS) if part == 'word/document.xml' else root
    if parent is None:
        return
    for block in parent:
        tag = block.tag.rsplit('}', 1)[-1]
        if tag == 'p':
            yield _paragraph_text(block), block
        elif tag == 'sdt':
            # O Word usa controles de conteúdo para blocos da galeria de cabeçalhos.
            content = block.find('w:sdtContent', NS)
            if content is not None:
                yield from _docx_blocks(content, 'sdt')
        elif tag == 'tbl':
            for row in block.findall('w:tr', NS):
                cells = []
                for cell in row.findall('w:tc', NS):
                    cells.append(' / '.join(filter(None, (_paragraph_text(p).strip() for p in cell.findall('.//w:p', NS)))))
                yield ' | '.join(cells), row


def _docx_part(data: bytes, part: str) -> str:
    return '\n'.join(text for text, _ in _docx_blocks(ET.fromstring(data), part)).strip()


def _docx_run_style(run):
    """Apenas as propriedades de texto aceitas pelo editor. Não importar HTML ou referências."""
    style = {}
    attr = '{' + NS['w'] + '}'
    props = run.find('w:rPr', NS)
    if props is None:
        return style
    for tag, key in [('b', 'bold'), ('i', 'italic'), ('u', 'underline')]:
        element = props.find('w:' + tag, NS)
        if element is not None and element.get(attr + 'val', '').lower() not in {'false', '0', 'off', 'none'}:
            style[key] = True
    size = props.find('w:sz', NS)
    points = size.get(attr + 'val', '') if size is not None else ''
    if re.fullmatch('[0-9]{1,3}', points) and 16 <= int(points) <= 72:
        style['size'] = (int(points) + 1) // 2
    color = props.find('w:color', NS)
    hex_color = color.get(attr + 'val', '') if color is not None else ''
    if re.fullmatch('[0-9a-fA-F]{6}', hex_color):
        style['color'] = '#' + hex_color.lower()
    fonts = props.find('w:rFonts', NS)
    if fonts is not None:
        family = (fonts.get(attr + 'ascii') or fonts.get(attr + 'hAnsi') or '').lower()
        if family:
            style['font'] = ('mono' if re.search(r'courier|mono|consolas', family) else
                             'serif' if re.search(r'times|georgia|garamond|cambria|^serif|palatino', family) else 'sans')
    return style


def _word_layout(block, section):
    """Importar só medidas numéricas explícitas. As chaves não aceitam expressões nem caminhos."""
    from .rich_text import WORD_LIMITS
    layout = {}
    attr = '{' + NS['w'] + '}'

    def measure(node, name, key):
        raw = node.get(attr + name, '') if node is not None else ''
        if re.fullmatch(r'[0-9]{1,5}', raw) and WORD_LIMITS[key][0] <= int(raw) <= WORD_LIMITS[key][1]:
            layout[key] = int(raw)

    if section is not None:
        page = section.find('w:pgMar', NS)
        for key in ('top', 'bottom', 'left', 'right'):
            measure(page, key, key)
    if block is None:
        return layout
    space = block.find('w:pPr/w:spacing', NS)
    if space is not None:
        for key in ('before', 'after'):
            measure(space, key, key)
        if space.get(attr + 'lineRule') in {'exact', 'atLeast'}:
            measure(space, 'line', 'line')
    indent = block.find('w:pPr/w:ind', NS)
    measure(indent, 'left', 'indent')
    measure(indent, 'start', 'indent')
    sizes = {e.get(attr + 'val', '') for e in block.findall('.//w:r/w:rPr/w:sz', NS)}
    if len(sizes) == 1:
        raw = sizes.pop()
        if re.fullmatch(r'[0-9]{1,3}', raw) and 16 <= int(raw) <= 72 and int(raw) % 2:
            layout['size'] = int(raw) * 10
    return layout


def _docx_editor_section(data: bytes, part: str = 'word/document.xml', *, copy=None):
    """Cópia editável. O modo de layout original continua usando o OOXML armazenado."""
    from .rich_text import apply_edits, plain_text, validate_rich_text
    root = ET.fromstring(data)
    blocks = list(_docx_blocks(root, part))
    body = '\n'.join(text for text, _ in blocks).strip()
    limit = 100000 if part == 'word/document.xml' else 500
    if len(body) > limit or len(blocks) > 10000:
        return body, None
    paragraphs = []
    count = 0
    main = part == 'word/document.xml'
    attr = '{' + NS['w'] + '}'
    next_page = False
    trailing_break = False
    # As propriedades de seção vêm no fim da seção, e não no primeiro parágrafo.
    sections = [None] * len(blocks)
    if main:
        current = root.find('w:body/w:sectPr', NS)
        for index in reversed(range(len(blocks))):
            item = blocks[index][1]
            boundary = item.find('w:pPr/w:sectPr', NS)
            if boundary is not None:
                current = boundary
            sections[index] = current

    def start_line(align, layout, *, page=False):
        nonlocal next_page
        paragraph = {'align': align, 'runs': []}
        if layout:
            paragraph['word_layout'] = layout
        if main and paragraphs and (page or next_page):
            paragraph['page_break_before'] = True
        paragraphs.append(paragraph)
        next_page = False

    for (text, block), current in zip(blocks, sections):
        if block.tag == attr + 'tr':
            # Logotipos em células de cabeçalho também precisam de uma linha própria.
            layout = _word_layout(None, current) if main else None
            pictures = copy.images(block, part) if copy else []
            for image in pictures:
                start_line('left', layout)
                paragraphs[-1].update(image=image, runs=[{'text': '[[imagem]]'}])
            for line in (text.split('\n') if text or not pictures else []):
                start_line('left', layout)
                paragraphs[-1]['runs'].append({'text': line})
            continue
        if copy:
            copy.styles.apply(block)
        layout = _word_layout(block, current) if main else None
        style = block.find('w:pPr/w:pStyle', NS)
        if main and copy and style is not None and style.get(attr+'val') in copy.native_styles:
            layout = {k: v for k, v in layout.items() if k not in ('top', 'bottom', 'left', 'right')}
        jc = block.find('w:pPr/w:jc', NS)
        value = jc.get('{' + NS['w'] + '}val') if jc is not None else None
        align = {'both': 'justify', 'center': 'center', 'right': 'right', 'end': 'right'}.get(value, 'left')
        before = block.find('w:pPr/w:pageBreakBefore', NS)
        start_line(align, layout, page=before is not None and before.get(attr + 'val') not in {'false', '0', 'off'})
        pictures = copy.images(block, part) if copy else []
        for index, image in enumerate(pictures):
            if index:
                start_line(align, layout)
            paragraphs[-1].update(image=image, runs=[{'text': '[[imagem]]'}])
        if pictures and text:
            copy.warn('Imagens junto ao texto foram separadas em parágrafos. Confira a posição na cópia.')
            start_line(align, layout)
        for run in block.iterfind('.//w:r', NS):
            style = _docx_run_style(run)
            breaks = [n.get(attr + 'type') == 'page' for n in run.iter() if n.tag in (attr+'br', attr+'cr')]
            for index, chunk in enumerate(_paragraph_text(run).split('\n')):
                if index:
                    start_line(align, layout, page=index <= len(breaks) and breaks[index-1])
                if chunk:
                    paragraphs[-1]['runs'].append({'text': chunk, **style})
                    count += 1
                if count > 20000 or len(paragraphs) > 10000:
                    return body, None
        # O Writer pode gravar a quebra da próxima folha no fim do parágrafo anterior.
        if main and text.endswith('\n') and not paragraphs[-1]['runs'] and paragraphs[-1].get('page_break_before'):
            paragraphs.pop()
            next_page = trailing_break = True
        section = block.find('w:pPr/w:sectPr', NS)
        if section is not None:
            kind = section.find('w:type', NS)
            next_page = kind is None or kind.get(attr + 'val') not in {'continuous', 'nextColumn'}
    try:
        # Exportadores de PDF geram milhares de trechos, às vezes um por letra.
        # Reunir trechos adjacentes com a mesma formatação sem unir parágrafos.
        paragraphs = [apply_edits(p, ()) if len(p['runs']) > 1 else p for p in paragraphs]
        document = {'version': 1, 'paragraphs': paragraphs}
        edited = body
        if trailing_break or any('image' in p for p in paragraphs):
            # Uma imagem no meio do texto pode criar uma linha própria, nunca alterar as cláusulas.
            text_only = plain_text({'paragraphs': [p for p in paragraphs if 'image' not in p]})
            edited = plain_text(document).strip()
            if len(edited) > limit or text_only.replace('\n', '').strip() != body.replace('\n', '').strip():
                if copy:
                    copy.warn('Confira as imagens do Word que não puderam ser separadas do texto.')
                return body, None
        if not edited:
            return body, None
        return edited, validate_rich_text(document, edited, allow_page_breaks=main, allow_images=True)
    except ValueError:
        # Ex.: elementos complexos não representáveis na cópia. Nunca substituir o texto.
        return body, None


def _docx_margin(z, section, copy):
    parts = [_docx_editor_section(z.read(name), name, copy=copy) for name in copy.margins(section)]
    parts = [part for part in parts if part[0]]
    text = '\n'.join(value for value, _ in parts)
    if not text or len(text) > 500 or any(value and not styles for value, styles in parts):
        return text, None
    paragraphs = []
    for _, styles in parts:
        paragraphs.extend(styles['paragraphs'] if styles else [{'align': 'left', 'runs': []}])
    return text, {'version': 1, 'paragraphs': paragraphs}


def _editable_word(z, *, linked=False):
    from .docx_import import EditableWord
    from .docx_options import field_options
    artwork = extract_letterhead(z)
    copy = EditableWord(z, artwork)
    original = z.read('word/document.xml')
    body, rich = _docx_editor_section(original, copy=copy)
    header, header_rich = _docx_margin(z, 'header', copy)
    footer, footer_rich = _docx_margin(z, 'footer', copy)
    if rich and copy.watermark:
        rich['watermark'] = copy.watermark
    if rich and copy.page_margins:
        rich['page_margins'] = copy.page_margins
    if any('[[assinatura.' in section for section in (body, header, footer)):
        copy.warn('As posições de assinatura exigem uma cópia editável. No Word, aparecem como marcadores de texto.')
    if len(header) > 500 or len(footer) > 500:
        copy.warn('Cabeçalho ou rodapé com mais de 500 caracteres. A cópia limita cada um aos primeiros 500.')
    if not rich:
        copy.warn('A cópia ficou em texto simples. Confira o layout do Word antes de salvar.')
    keys = _placeholders('\n'.join((body, header, footer)))
    if linked:
        keys = list(dict.fromkeys([*keys, *_word_fields(z)]))
    return {'body': body, 'rich_text': rich, 'header': header[:500], 'footer': footer[:500],
            'source_body': _docx_part(original, 'word/document.xml'),
            'source_header': '\n'.join(_docx_part(z.read(n), n) for n in copy.margins('header'))[:500],
            'source_footer': '\n'.join(_docx_part(z.read(n), n) for n in copy.margins('footer'))[:500],
            'has_letterhead': artwork is not None, 'letterhead_url': artwork.url if artwork else None,
            'header_rich_text': header_rich, 'footer_rich_text': footer_rich,
            'placeholders': keys, 'field_options': field_options(z, keys), 'warnings': copy.warnings}


@router.get('/document-template-models')
def template_models(db:DB, user:Actor, school:Scope):
    require(user, 'documents.read')
    model = json.loads((Path(__file__).parent / 'template_models' / 'educational_contract.json').read_text())
    # Validate the distributed model through the same schema as imported contracts.
    return {'items': [TemplateInput.model_validate(model).model_dump(mode='json')]}


@router.get('/document-templates/fields')
def fields(db: DB, user: Actor, school: Scope):
    require(user, 'documents.read')
    return {'fields': [{'key': key, 'label': label, 'source': source} for key, label, source in FIELDS]}


@router.post('/document-templates/import-docx')
def import_docx(db: DB, user: Actor, school: Scope, file: UploadFile = File(...)):
    require(user, 'academic.write')
    if not (file.filename or '').lower().endswith('.docx'):
        fail(422, 'Envie um arquivo DOCX válido.')
    from .docx_layout import MAX_UPLOAD,archive
    data = file.file.read(MAX_UPLOAD + 1)
    try:
        with archive(data) as z:
            info = z.infolist()
            if len(info) > 500 or sum(member.file_size for member in info) > 12*1024*1024 or 'word/document.xml' not in z.namelist():
                fail(422, 'Arquivo DOCX inválido ou demasiado grande após descompactação.')
            result = _editable_word(z)
    except (zipfile.BadZipFile, ET.ParseError, KeyError, RuntimeError, ValueError):
        fail(422, 'DOCX inválido ou com XML danificado.')
    if not 10 <= len(result['body']) <= 100000:
        fail(422, 'DOCX sem texto editável ou acima de 100 mil caracteres.')
    result['warnings'].append('Substitua campos em branco ou XXXXXX por {{variavel}} antes da emissão.')
    return {'name': Path(file.filename).stem[:160], **result}


@router.get('/document-templates')
def list_templates(db: DB, user: Actor, school: Scope, enrollment_id: str | None = None, include_inactive: bool = False):
    require(user, 'documents.read')
    enrollment = scoped(db, m.Enrollment, enrollment_id, school.id) if enrollment_id else None
    model, revision = m.DocumentTemplate, m.DocumentTemplateRevision
    stmt = select(model, *(revision.content[key] for key in FORMATTED_SECTIONS)).outerjoin(revision, (
        (revision.school_id == model.school_id) & (revision.template_id == model.id) &
        (revision.version_number == model.version))).where(model.school_id == school.id)
    if not include_inactive:
        stmt = stmt.where(model.active.is_(True))
    return {'items': [{**output(template), **dict(zip(FORMATTED_SECTIONS, formats))}
                      for template, *formats in db.execute(stmt.order_by(model.name, model.id))
                      if enrollment is None or _applicable(template, enrollment)]}


@router.post('/document-templates/preview.pdf')
def preview_editor(data: TemplatePreview, db: DB, user: Actor, school: Scope):
    """Prévia do rascunho sem criar uma revisão, número, arquivo ou vínculo acadêmico."""
    require(user, 'academic.write')
    require(user, 'documents.read')
    if data.source_docx_file_id:
        fail(422, 'Use a prévia do arquivo Word para conferir o layout original.')
    labels = {key: label for key, label, _ in FIELDS}
    keys = _placeholders('\n'.join([data.header, data.body, data.footer]))
    preview = _render(data, {key: '[' + labels.get(key, key) + ']' for key in keys})
    preview['editor_preview'] = True
    if data.letterhead_source_id:
        if data.template_id:
            fail(422, 'O timbre do Word só pode ser importado em uma nova cópia editável.')
        preview['letterhead_bytes'] = _source_letterhead(db, school.id, data.letterhead_source_id).content
    if data.template_id:
        template = scoped(db, m.DocumentTemplate, data.template_id, school.id)
        if template.letterhead_file_id:
            preview['letterhead_file'] = scoped(db, m.FileRecord, template.letterhead_file_id, school.id)
    pdf = template_pdf(db, school, data, preview)
    if layout := preview.get('signature_layout'):
        from .contract_presentation import prepare_contract
        pdf = prepare_contract(pdf, 'PRÉVIA', 1, False, layout=layout,
                               watermark=(preview.get('rich_text') or {}).get('watermark'))
    return Response(pdf, media_type='application/pdf',
                    headers={'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'})


def _preview_pages(document: Response) -> JSONResponse:
    # Reaproveitar exatamente o PDF que contém o timbre e a paginação da emissão.
    from .document_preview import page_preview
    return JSONResponse(page_preview(bytes(document.body)), headers={
        'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    })


@router.post('/document-templates/preview-pages')
def editor_pages(data: TemplatePreview, db: DB, user: Actor, school: Scope):
    return _preview_pages(preview_editor(data, db, user, school))


@router.post('/document-templates', status_code=201)
def create_template(data: TemplateCreate, db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'academic.write')
    if data.academic_year_id:
        scoped(db, m.AcademicYear, data.academic_year_id, school.id)
    validate_docx_template(db,school,data)
    if set(data.field_options) - _available_fields(db, school, data):
        fail(422, 'Os parâmetros contêm variáveis ausentes no texto ou no mapeamento deste modelo.')
    obj = m.DocumentTemplate(school_id=school.id, **data.model_dump(exclude=FORMAT_KEYS))
    if data.letterhead_source_id:
        artwork = _source_letterhead(db, school.id, data.letterhead_source_id)
        stored = write_file(db, school.id, user.id, artwork.filename, artwork.mime, artwork.content, file_kind='letterhead')
        obj.letterhead_file_id = stored.id
    db.add(obj); db.flush()
    formatting = _formatting(data)
    _save_revision(db, obj, user.id, formatting)
    audit(db, request, user, 'document_template.created', obj, school.id, {'kind': obj.kind})
    return {**output(obj), **formatting}


@router.get('/document-templates/{template_id}')
def get_template(template_id: str, db: DB, user: Actor, school: Scope):
    require(user, 'documents.read')
    obj = scoped(db, m.DocumentTemplate, template_id, school.id)
    return {**output(obj), **_current_formatting(db, obj)}


@router.get('/document-templates/{template_id}/revisions')
def list_revisions(template_id: str, db: DB, user: Actor, school: Scope):
    require(user, 'documents.read')
    scoped(db, m.DocumentTemplate, template_id, school.id)
    rows = db.scalars(select(m.DocumentTemplateRevision).where(
        m.DocumentTemplateRevision.school_id == school.id,
        m.DocumentTemplateRevision.template_id == template_id,
    ).order_by(m.DocumentTemplateRevision.version_number.desc())).all()
    return {'items': [output(row, ('content',)) for row in rows]}


@router.get('/document-templates/{template_id}/revisions/{version_number}')
def get_revision(template_id: str, version_number: int, db: DB, user: Actor, school: Scope):
    require(user, 'documents.read')
    template = scoped(db, m.DocumentTemplate, template_id, school.id)
    revision = _versioned_template(db, template, version_number)
    return {'version_number': version_number, 'sha256': revision.revision_sha256,
            'content': {key: value.isoformat() if isinstance(value, date) else value
                        for key, value in vars(revision).items() if key not in {'id', 'version', 'revision_sha256'}}}


@router.patch('/document-templates/{template_id}')
def edit_template(template_id: str, data: TemplatePatch, db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'academic.write')
    lock_school(db, school.id)
    obj = scoped(db, m.DocumentTemplate, template_id, school.id)
    check_version(obj, data.version)
    current = _template_fields(obj)
    changes = data.model_dump(exclude={'version'}, exclude_unset=True)
    # Clientes antigos ainda alteram metadados. Conservar a formatação quando
    # o texto não mudou e nunca reaplicar estilos sobre outro conteúdo.
    if not changes.get('source_docx_file_id') and not FORMAT_KEYS.issubset(changes):
        styles = _current_formatting(db, obj)
        for key, section in FORMATTED_SECTIONS.items():
            if key not in changes and changes.get(section, current[section]) == current[section]:
                current[key] = styles[key]
    try:
        validated = TemplateInput.model_validate({**current, **changes})
    except ValidationError as exc:
        business_error = next((e for e in exc.errors() if e['type'] == 'value_error'), None)
        if business_error:
            from .validation_messages import message
            fail(422, message(business_error))
        fail(422, 'Revise os campos e a assinatura A1 obrigatória do modelo.')
    if validated.academic_year_id:
        scoped(db, m.AcademicYear, validated.academic_year_id, school.id)
    validate_docx_template(db,school,validated,previous=obj)
    if set(validated.field_options) - _available_fields(db, school, validated):
        fail(422, 'Remova dos parâmetros as variáveis que não existem mais neste modelo.')
    for key, value in validated.model_dump(exclude=FORMAT_KEYS).items():
        setattr(obj, key, value)
    obj.version += 1
    db.flush()
    formatting = _formatting(validated)
    _save_revision(db, obj, user.id, formatting)
    audit(db, request, user, 'document_template.updated', obj, school.id, {'version': obj.version})
    return {**output(obj), **formatting}


@router.post('/document-templates/{template_id}/letterhead')
def upload_letterhead(template_id: str, db: DB, user: Actor, school: Scope, request: Request, file: UploadFile = File(...)):
    require(user, 'academic.write')
    lock_school(db, school.id)
    obj = scoped(db, m.DocumentTemplate, template_id, school.id)
    data = file.file.read(2*1024*1024 + 1)
    if len(data) > 2*1024*1024:
        fail(413, 'O papel timbrado deve ter até 2 MB.')
    mime = validate_upload(data, file.filename or '')
    if mime not in ('image/png', 'image/jpeg'):
        fail(422, 'Papel timbrado deve ser PNG ou JPEG.')
    stored = write_file(db, school.id, user.id, file.filename or 'papel-timbrado.png', mime, data, file_kind='letterhead')
    formatting = _current_formatting(db, obj)
    obj.letterhead_file_id = stored.id
    obj.version += 1
    db.flush()
    _save_revision(db, obj, user.id, formatting)
    audit(db, request, user, 'document_template.letterhead_uploaded', obj, school.id, {'sha256': stored.sha256})
    return {**output(obj), **formatting}


@router.delete('/document-templates/{template_id}/letterhead')
def remove_letterhead(template_id: str, db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'academic.write')
    lock_school(db, school.id)
    obj = scoped(db, m.DocumentTemplate, template_id, school.id)
    formatting = _current_formatting(db, obj)
    if obj.letterhead_file_id:
        obj.letterhead_file_id = None
        obj.version += 1
        db.flush()
        _save_revision(db, obj, user.id, formatting)
        audit(db, request, user, 'document_template.letterhead_removed', obj, school.id)
    return {**output(obj), **formatting}


def ensure_bound_contract(db, school, template, enrollment):
    if not enrollment or not _is_contract_kind(template.kind):
        return
    admission = db.scalar(select(m.Admission).where(
        m.Admission.school_id == school.id, m.Admission.enrollment_id == enrollment.id))
    if (admission and admission.contract_template_id and
            (admission.contract_template_id, admission.contract_template_version, admission.contract_template_revision_sha256)
            != (template.id, template.version, template.revision_sha256)):
        fail(409, 'Use somente a revisão contratual atualmente vinculada à matrícula.')


def preparation_revision(db, school_id, template, enrollment_id, expected=None):
    draft = db.scalar(select(m.ContractPreparationDraft).where(
        m.ContractPreparationDraft.school_id == school_id,
        m.ContractPreparationDraft.enrollment_id == enrollment_id,
        m.ContractPreparationDraft.template_id == template.id,
        m.ContractPreparationDraft.template_version == template.version)) if enrollment_id else None
    revision = draft.issue_revision if draft else 1
    if expected is not None and revision != expected:
        fail(409, 'O contrato foi reaberto por outro usuário. Recarregue o rascunho antes de continuar.')
    return revision


FINANCIAL_AMOUNTS = ('financeiro.valor_matricula', 'financeiro.anuidade',
                     'financeiro.valor_parcela', 'financeiro.valor_contraturno')


def financial_review(db, school_id, template, enrollment_id, revision, preview):
    if not enrollment_id or not _is_contract_kind(template.kind):
        return None
    previous = db.scalar(select(m.IssuedDocument).where(
        m.IssuedDocument.school_id == school_id, m.IssuedDocument.enrollment_id == enrollment_id,
        m.IssuedDocument.template_id == template.id,
        m.IssuedDocument.template_version == str(template.version),
        m.IssuedDocument.issue_revision == revision - 1,
        m.IssuedDocument.superseded_at.is_not(None), m.IssuedDocument.history_removed_at.is_(None),
    ).order_by(m.IssuedDocument.superseded_at.desc(), m.IssuedDocument.id.desc())) if revision > 1 else None
    old = (previous.snapshot or {}).get('variables', {}) if previous else {}
    variables = preview['variables']
    mapped_amounts = [key for key in FINANCIAL_AMOUNTS if key in variables]
    labels = {key:label for key,label,_ in FIELDS}
    return {'without_values': not any(variables.get(key) for key in mapped_amounts),
            'amount_fields_mapped': bool(mapped_amounts),
            'rows': [{'key':key, 'label':labels.get(key,key), 'previous':old.get(key,''),
                      'current':variables.get(key,''), 'mapped':key in variables}
                     for key in dict.fromkeys(('financeiro.valor_matricula', *variables, *old))
                     if key.startswith('financeiro.')],
            'previous_issue_revision':previous.issue_revision if previous else None}


def review_issuance(db, school_id, template, enrollment_id, revision, preview, confirmed):
    review = financial_review(db, school_id, template, enrollment_id, revision, preview)
    if review and review['without_values'] and not confirmed:
        fail(422, 'O modelo não recebeu valores financeiros. Confirme a opção Emitir sem valores informados ou volte ao preenchimento.')
    if review and review['without_values']:
        preview['financial_disclosure'] = True
    return review


@router.post('/document-templates/{template_id}/preview')
def preview_template(template_id: str, data: RenderInput, db: DB, user: Actor, school: Scope):
    require(user, 'documents.read')
    obj = _versioned_template(db, scoped(db, m.DocumentTemplate, template_id, school.id), data.template_version)
    enrollment = scoped(db, m.Enrollment, data.enrollment_id, school.id) if data.enrollment_id else None
    revision = preparation_revision(db, school.id, obj, data.enrollment_id, data.issue_revision)
    preview = _render_with_context(db, school, obj, enrollment, data.values, user)
    admission = db.scalar(select(m.Admission.id).where(m.Admission.school_id==school.id,
        m.Admission.enrollment_id==enrollment.id)) if enrollment else None
    return {**preview, 'issue_revision': revision, 'can_notify_family': bool(admission),
            'financial_review': financial_review(db,school.id,obj,data.enrollment_id,revision,preview)}


@router.post('/document-templates/{template_id}/preview.pdf')
def preview_pdf(template_id: str, data: RenderInput, db: DB, user: Actor, school: Scope):
    require(user, 'documents.read')
    obj = _versioned_template(db, scoped(db, m.DocumentTemplate, template_id, school.id), data.template_version)
    enrollment = scoped(db, m.Enrollment, data.enrollment_id, school.id) if data.enrollment_id else None
    ensure_bound_contract(db, school, obj, enrollment)
    issue_revision = preparation_revision(db, school.id, obj, data.enrollment_id, data.issue_revision)
    preview = _render_with_context(db, school, obj, enrollment, data.values, user)
    if preview['missing_fields']:
        fail(422, 'Preencha os campos obrigatórios antes de gerar o PDF: ' + ', '.join(preview['field_meta'][key]['label'] for key in preview['missing_fields']))
    review = financial_review(db,school.id,obj,data.enrollment_id,issue_revision,preview)
    if review and review['without_values']:
        preview['financial_disclosure'] = True
    if obj.letterhead_file_id:
        preview['letterhead_file'] = scoped(db, m.FileRecord, obj.letterhead_file_id, school.id)
    preview['identification_footer'] = data.identification_footer and _is_contract_kind(obj.kind)
    pdf = template_pdf(db, school, obj, preview)
    if _is_contract_kind(obj.kind):
        from .contract_presentation import prepare_contract
        pdf = prepare_contract(pdf, 'PRÉVIA', obj.version, data.identification_footer, issue_revision=issue_revision,
                               layout=preview.get('signature_layout'),
                               watermark=(preview.get('rich_text') or {}).get('watermark'),
                               financial_disclosure=bool(preview.get('financial_disclosure')),
                               supplemental_values=preview['supplemental_financial_values'])
    return Response(pdf, media_type='application/pdf',
                    headers={'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'})


@router.post('/document-templates/{template_id}/issue', status_code=201)
def issue_template(template_id: str, data: IssueInput, db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'documents.generate')
    lock_school(db, school.id)
    obj = _versioned_template(db, scoped(db, m.DocumentTemplate, template_id, school.id), data.template_version)
    enrollment = scoped(db, m.Enrollment, data.enrollment_id, school.id)
    issue_revision = preparation_revision(db, school.id, obj, enrollment.id, data.issue_revision)
    input_hash = hashlib.sha256(json.dumps({'template': obj.id, 'version': obj.version,
         'revision_sha256': obj.revision_sha256,
         'enrollment': enrollment.id, 'values': data.values,
         **({'issue_revision': issue_revision} if issue_revision > 1 else {}),
         **({'confirm_without_values': True} if data.confirm_without_values else {}),
         **({'identification_footer': True} if data.identification_footer else {})}, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    admission = db.scalar(select(m.Admission).where(m.Admission.school_id==school.id,
        m.Admission.enrollment_id==enrollment.id))
    if data.notify_family and (not admission or not _is_contract_kind(obj.kind)):
        fail(422, 'Não há inscrição vinculada para avisar a família deste documento.')
    ensure_bound_contract(db, school, obj, enrollment)
    applicant_first = bool(admission and admission.contract_signing_order=='applicant_first'
        and admission.contract_template_id==obj.id)
    key = data.idempotency_key or input_hash
    existing = db.scalar(select(m.IssuedDocument).where(m.IssuedDocument.school_id == school.id,
         m.IssuedDocument.idempotency_key == key))
    if existing:
        from .contract_signatures import ensure_current_contract
        ensure_current_contract(db, existing)
        if existing.snapshot.get('input_hash') != input_hash:
            fail(409, 'A chave de idempotência já foi usada para outro conteúdo.')
        if not applicant_first and _is_contract_kind(obj.kind) and existing.signature_status == 'unsigned':
            from .contract_signatures import auto_sign_issued_document
            auto_sign_issued_document(db, existing, user.id, request)
        if data.notify_family: notify_publication(db, request, user, school, existing, admission)
        result = output(existing, ('snapshot',))
        return {**result, 'template_name': existing.snapshot.get('template_name', ''), 'replayed': True}
    issued_for_version = db.scalar(select(m.IssuedDocument).where(
        m.IssuedDocument.school_id == school.id,
        m.IssuedDocument.enrollment_id == enrollment.id,
        m.IssuedDocument.template_id == obj.id,
        m.IssuedDocument.template_version == str(obj.version),
        m.IssuedDocument.issue_revision == issue_revision,
    ).limit(1))
    if issued_for_version:
        from .contract_signatures import ensure_current_contract
        ensure_current_contract(db, issued_for_version)
        if issued_for_version.snapshot.get('input_hash') == input_hash:
            if not applicant_first and _is_contract_kind(obj.kind) and issued_for_version.signature_status == 'unsigned':
                from .contract_signatures import auto_sign_issued_document
                auto_sign_issued_document(db, issued_for_version, user.id, request)
            if data.notify_family: notify_publication(db, request, user, school, issued_for_version, admission)
            return {**output(issued_for_version, ('snapshot',)),
                    'template_name': issued_for_version.snapshot.get('template_name', ''), 'replayed': True}
        fail(409, 'Esta via já foi emitida com outros dados. Use Reabrir contrato para corrigir o preenchimento.')
    previous = db.scalar(select(m.IssuedDocument).where(
        m.IssuedDocument.school_id == school.id, m.IssuedDocument.enrollment_id == enrollment.id,
        m.IssuedDocument.template_id == obj.id, m.IssuedDocument.template_version == str(obj.version),
        m.IssuedDocument.issue_revision == issue_revision - 1,
        m.IssuedDocument.superseded_at.is_not(None))) if issue_revision > 1 else None
    if issue_revision > 1 and previous is None:
        fail(409, 'A via anterior da correção não foi encontrada. Atualize o contrato.')
    if previous is None and (not obj.active or not _applicable(obj, enrollment)):
        fail(409, 'Modelo inativo ou fora da vigência/ano letivo desta matrícula.')
    preview = _render_with_context(db, school, obj, enrollment, data.values, user)
    if preview['missing_fields']:
        fail(422, 'Preencha os campos pendentes: ' + ', '.join(preview['missing_fields']))
    review_issuance(db,school.id,obj,enrollment.id,issue_revision,preview,data.confirm_without_values)
    if obj.letterhead_file_id:
        preview['letterhead_file'] = scoped(db, m.FileRecord, obj.letterhead_file_id, school.id)
    request_hash = hashlib.sha256(json.dumps({'template': obj.id, 'version': obj.version,
         'revision_sha256': obj.revision_sha256, 'enrollment': enrollment.id,
         'variables': preview['variables']}, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    preview['identification_footer'] = data.identification_footer and _is_contract_kind(obj.kind)
    pdf = template_pdf(db, school, obj, preview)
    presentation = {}
    if _is_contract_kind(obj.kind):
        from .common import number
        from .contract_presentation import prepare_contract, SCHOOL_FIELD
        contract_number = (previous.snapshot or {}).get('contract_number') if previous else None
        contract_number = contract_number or number(db, school.id, 'contract', 'CTR')
        pdf = prepare_contract(pdf, contract_number, obj.version, data.identification_footer,
                               layout=preview.get('signature_layout'),
                               watermark=(preview.get('rich_text') or {}).get('watermark'),
                               issue_revision=issue_revision, financial_disclosure=bool(preview.get('financial_disclosure')),
                               supplemental_values=preview['supplemental_financial_values'])
        presentation = {'contract_number': contract_number, 'institutional_signature_field': SCHOOL_FIELD,
                        'identification_footer': data.identification_footer,
                        'issued_without_financial_values': bool(preview.get('financial_disclosure'))}
        if layout := preview.get('signature_layout'):
            presentation['school_stamp'] = layout.school
            if 'govbr' in layout.guardians:
                presentation['guardian_signature_field'] = GUARDIAN_FIELD
    stored = write_file(db, school.id, user.id, f'modelo-{obj.id}-matricula-{enrollment.number}.pdf', 'application/pdf', pdf)
    issued = m.IssuedDocument(school_id=school.id, student_id=enrollment.student_id,
                              enrollment_id=enrollment.id, kind='template', file_id=stored.id,
                              template_id=obj.id, template_version=str(obj.version), idempotency_key=key,
                              issue_revision=issue_revision,
                              signature_status='unsigned',
                              snapshot={**presentation, 'template_name': obj.name, 'template_kind': obj.kind,
                                        'template_revision_sha256': obj.revision_sha256,
                                        'template_version': obj.version, 'header': obj.header,
                                        'body': obj.body, 'footer': obj.footer,
                                        **{k: v for k, v in _formatting(obj).items() if v is not None},
                                        'variables': preview['variables'], 'request_hash': request_hash,
                                        'input_hash': input_hash,
                                        **({'issue_revision': issue_revision, 'replaces_document_id': previous.id} if previous else {}),
                                        'source_docx_file_id':getattr(obj,'source_docx_file_id',None),
                                        'pdf_sha256': stored.sha256, 'academic_year_id': enrollment.academic_year_id,
                                        'letterhead_file_id': obj.letterhead_file_id,
                                        'letterhead_sha256': preview['letterhead_file'].sha256 if obj.letterhead_file_id else None,
                                        'signing_order': 'applicant_first' if applicant_first else 'school_first',
                                        'require_signature': obj.require_signature or _is_contract_kind(obj.kind)},
                              created_by=user.id)
    db.add(issued); db.flush()
    if not applicant_first and (obj.require_signature or _is_contract_kind(obj.kind)):
        from .contract_signatures import auto_sign_issued_document
        auto_sign_issued_document(db, issued, user.id, request)
    audit(db, request, user, 'document_template.issued', issued, school.id,
          {'template_id': obj.id, 'template_version': obj.version, 'issue_revision': issue_revision,
           'replaces_document_id': previous.id if previous else None, 'sha256': stored.sha256})
    if data.notify_family: notify_publication(db,request,user,school,issued,admission)
    return {**output(issued, ('snapshot',)), 'template_name': obj.name, 'replayed': False}


def notify_publication(db, request, user, school, issued, admission):
    from .admissions import current_contract
    from .contract_signatures import ensure_current_contract
    from .integration_core import admission_notification
    from .portal import add_message
    require(user, 'admissions.write')
    if not admission or admission.status not in ('approved','enrolled'):
        fail(409, 'Não há inscrição apta para receber o aviso.')
    current = current_contract(db, admission)
    if (not current or current.id != issued.id or
            (issued.snapshot or {}).get('template_revision_sha256') != admission.contract_template_revision_sha256):
        fail(409, 'Apenas o contrato atual da inscrição pode ser divulgado.')
    ensure_current_contract(db,issued)
    if admission.contract_signing_order != 'applicant_first' and issued.signature_status == 'unsigned':
        fail(409, 'A via ainda não está disponível para a família. Confira a assinatura da escola.')
    if db.scalar(select(m.AuditEvent.id).where(m.AuditEvent.school_id==school.id,
            m.AuditEvent.entity_id==issued.id, m.AuditEvent.action=='contract.family_notice_requested').limit(1)):
        return {'noticed': True, 'replayed': True}
    message = 'Uma nova via do contrato está disponível. Confira o documento e as orientações de assinatura no portal.'
    add_message(db,admission,message,'contract_published',user=user)
    admission_notification(db,admission,message,'contract-published-'+issued.id)
    audit(db,request,user,'contract.family_notice_requested',issued,school.id,
          {'admission_id':admission.id, 'issue_revision':issued.issue_revision})
    return {'noticed': True, 'replayed': False}


@router.post('/issued-documents/{document_id}/notify-family')
def notify_issued_contract(document_id: str, db: DB, user: Actor, school: Scope, request: Request):
    require(user,'documents.generate')
    lock_school(db,school.id)
    issued = scoped(db,m.IssuedDocument,document_id,school.id)
    if not _is_contract_kind((issued.snapshot or {}).get('template_kind','')):
        fail(409,'Selecione um contrato.')
    admission = db.scalar(select(m.Admission).where(m.Admission.school_id==school.id,
        m.Admission.enrollment_id==issued.enrollment_id)) if issued.enrollment_id else None
    return notify_publication(db,request,user,school,issued,admission)


@router.get('/issued-documents/{document_id}/verification')
def verify_document(document_id: str, db: DB, user: Actor, school: Scope):
    require(user, 'documents.read')
    document = scoped(db, m.IssuedDocument, document_id, school.id)
    if document.history_removed_at is not None:
        fail(404, 'Documento não encontrado.')
    from .contract_history import access_state
    if not access_state(db, document)['downloadable']:
        fail(409, 'Esta via substituída não está disponível para verificação operacional.')
    stored = scoped(db, m.FileRecord, document.file_id, school.id)
    try:
        current_hash = hashlib.sha256(read_bytes(stored)).hexdigest()
    except (FileNotFoundError, KeyError):
        current_hash = ''
    result = {'document_id': document.id, 'signature_status': document.signature_status,
              'sha256': stored.sha256, 'integrity_valid': bool(current_hash and current_hash == stored.sha256),
              'signature_valid': False}
    if document.signature_status != 'unsigned':
        from .contract_signatures import verify_document_signatures
        signed = verify_document_signatures(db, document)
        result.update({key: value for key, value in signed.items() if key != 'integrity_valid'})
        result['signed_integrity_valid'] = signed.get('integrity_valid')
    return result


class DocxMappingInput(BaseModel):
    source_file_id:str
    mapping:list[dict]=Field(default_factory=list,max_length=500)


@router.post('/document-sources/inspect',status_code=201)
def inspect_docx_source(db:DB,user:Actor,school:Scope,request:Request,file:UploadFile=File(...)):
    require(user,'academic.write')
    from .docx_layout import MAX_UPLOAD,suggest
    data=file.file.read(MAX_UPLOAD+1)
    suggestions = suggest(data)
    if len(suggestions) > 500:
        fail(422, 'O documento excede o limite de 500 vínculos. Reduza as lacunas do Word e importe novamente.')
    stored=write_file(db,school.id,user.id,'original.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document',data,file_kind='template_docx_source')
    audit(db,request,user,'document_source.imported',stored,school.id,{'sha256':stored.sha256})
    return {'source_file_id':stored.id,'sha256':stored.sha256,'suggestions':suggestions,'name':Path(file.filename or 'Modelo').stem[:160]}


def source_bytes(db,school_id,ident):
    source=scoped(db,m.FileRecord,ident,school_id)
    if source.file_kind!='template_docx_source':fail(422,'Selecione um original DOCX importado para modelos.')
    data=read_bytes(source)
    if hashlib.sha256(data).hexdigest()!=source.sha256:fail(409,'Integridade do original divergente.')
    return data


def _source_letterhead(db, school_id, ident):
    from .docx_layout import archive
    with archive(source_bytes(db, school_id, ident)) as z:
        artwork = extract_letterhead(z)
    if not artwork:
        fail(422, 'Não foi possível identificar um timbre único de página inteira neste documento.')
    return artwork


@router.post('/document-sources/prepare')
def prepare_docx_source(data:DocxMappingInput,db:DB,user:Actor,school:Scope):
    require(user,'academic.write')
    from .docx_layout import mapped,archive
    content=mapped(source_bytes(db,school.id,data.source_file_id),data.mapping)
    try:
        with archive(content) as z:
            return _editable_word(z, linked=True)
    except (zipfile.BadZipFile, ET.ParseError, KeyError, RuntimeError, ValueError):
        fail(422, 'Não foi possível converter o Word. Confira o arquivo e os campos.')


class WordExportInput(DocxMappingInput):
    field_options: dict[str, FieldOptions] | None = Field(default=None, max_length=160)


def _word_response(content):
    from .docx_export import CONTENT_TYPE
    return Response(content, media_type=CONTENT_TYPE, headers={
        'Content-Disposition': 'attachment; filename="modelo.docx"',
        'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    })


@router.post('/document-sources/export.docx')
def export_source(data: WordExportInput, db: DB, user: Actor, school: Scope):
    """Reutilizar o OOXML original com os vínculos aceitos. O arquivo privado não é alterado."""
    from .docx_layout import mapped, archive
    from .docx_options import add_field_options
    require(user, 'academic.write')
    require(user, 'documents.read')
    if any(not PLACEHOLDER.fullmatch('{{' + key + '}}') for key in data.field_options or {}):
        fail(422, 'Parâmetro de variável inválido.')
    original = source_bytes(db, school.id, data.source_file_id)
    content = add_field_options(mapped(original, data.mapping), data.field_options)
    with archive(content):
        return _word_response(content)


@router.post('/document-templates/export.docx')
def export_template(data: TemplatePreview, db: DB, user: Actor, school: Scope):
    """Exportar diretamente do rascunho editável, sem salvar, numerar ou escolher aluno."""
    from .docx_export import export_editor
    require(user, 'academic.write')
    require(user, 'documents.read')
    if data.source_docx_file_id:
        fail(422, 'Para um modelo vinculado, exporte o Word a partir da origem.')
    letterhead = None
    if data.letterhead_source_id:
        if data.template_id:
            fail(422, 'O timbre do Word só pode ser importado em uma nova cópia editável.')
        letterhead = _source_letterhead(db, school.id, data.letterhead_source_id).content
    if data.template_id:
        template = scoped(db, m.DocumentTemplate, data.template_id, school.id)
        if template.letterhead_file_id:
            file = scoped(db, m.FileRecord, template.letterhead_file_id, school.id)
            letterhead = read_bytes(file)
            if file.file_kind != 'letterhead' or hashlib.sha256(letterhead).hexdigest() != file.sha256:
                fail(409, 'Não foi possível verificar o timbre deste modelo.')
    return _word_response(export_editor(data, letterhead))


@router.post('/document-sources/preview.pdf')
def preview_docx_source(data:DocxMappingInput,db:DB,user:Actor,school:Scope):
    require(user,'academic.write')
    from .docx_layout import mapped,pdf
    content=mapped(source_bytes(db,school.id,data.source_file_id),data.mapping)
    return Response(pdf(content),media_type='application/pdf',headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})


@router.post('/document-sources/preview-pages')
def source_pages(data: DocxMappingInput, db: DB, user: Actor, school: Scope):
    return _preview_pages(preview_docx_source(data, db, user, school))


def validate_docx_template(db,school,data,previous=None):
    if not data.source_docx_file_id:return
    from .docx_layout import mapped,archive,pdf
    content=mapped(source_bytes(db,school.id,data.source_docx_file_id),data.docx_mapping)
    with archive(content) as z:
        body=_docx_part(z.read('word/document.xml'),'word/document.xml')
    if body.strip()!=data.body.strip():fail(422,'No modo preservar layout, o corpo vem do original e do mapeamento. Prepare novamente após revisar os campos.')
    if data.active:
        from .docx_layout import suggest
        decisions={(i.get('part'),i.get('paragraph'),i.get('start'),i.get('end')):i for i in data.docx_mapping}
        # Uma revisão já ativa pode ter sido aprovada com regiões menores (CPF ou data
        # em várias partes). Alterar somente os metadados não deve refazer essas escolhas.
        unchanged = (previous is not None and previous.active and previous.docx_reviewed
                     and previous.source_docx_file_id == data.source_docx_file_id
                     and previous.docx_mapping == data.docx_mapping)
        for region in ([] if unchanged else suggest(source_bytes(db,school.id,data.source_docx_file_id))):
            decision=decisions.get((region['part'],region['paragraph'],region['start'],region['end']),{})
            if not decision.get('accepted') and not (decision.get('preserve') is True and region['confidence']!='explicit'):
                fail(422,'Revise cada região: aprove um campo ou confirme a preservação literal antes de ativar.')
        if not data.docx_reviewed:fail(422,'Confira todas as páginas da prévia antes de ativar o modelo.')
        pdf(content)  # Uma falha real de renderização impede a publicação.


def template_pdf(db,school,obj,preview):
    if preview.get('missing_fields'):
        fail(422, 'Há variáveis obrigatórias pendentes neste contrato.')
    if getattr(obj,'source_docx_file_id',None):
        from .docx_layout import mapped,fill,pdf
        original=source_bytes(db,school.id,obj.source_docx_file_id)
        rendered = pdf(fill(mapped(original,obj.docx_mapping),preview['variables']))
    else:
        from .contract_presentation import financial_notes
        try:
            positions = markers(obj.header, obj.body, obj.footer, native_contract=_is_contract_kind(obj.kind))
            if markers(preview['header'], preview['content'], preview['footer'],
                       native_contract=_is_contract_kind(obj.kind)) != positions:
                fail(422, 'O preenchimento alterou a posição das assinaturas. Revise o modelo.')
        except ValueError as exc:
            fail(422, str(exc))
        if positions:
            company = db.get(m.Company, school.company_id)
            layout = SignatureLayout(*positions, company.name if company else school.name,
                                     (company.document or '') if company else '')
            if not layout.needs_sheet:
                layout.notes = financial_notes(preview.get('financial_disclosure'),
                                               preview.get('supplemental_financial_values'))
            preview['signature_layout'] = layout
            rendered = _pdf(db, school, obj.name, layout.content(preview))
        else:
            rendered = _pdf(db, school, obj.name, preview)
    # Enforce the same invariant on the actual artifact, including DOCX headers/tables.
    from pypdf import PdfReader
    text = '\n'.join(page.extract_text() or '' for page in PdfReader(io.BytesIO(rendered)).pages)
    if '{{' in text or '}}' in text or SIGNATURE_PREFIX in text:
        fail(422, 'O PDF contém marcadores não resolvidos. Revise os parâmetros do modelo.')
    return rendered


class PreparationInput(RenderInput):
    enrollment_id: str
    version: int = Field(default=0, ge=0)


@router.get('/document-templates/{template_id}/preparation')
def get_preparation(template_id: str, enrollment_id: str, db: DB, user: Actor, school: Scope, template_version: int | None = None):
    require(user, 'documents.read')
    scoped(db, m.Enrollment, enrollment_id, school.id)
    template = _versioned_template(db, scoped(db, m.DocumentTemplate, template_id, school.id), template_version)
    row = db.scalar(select(m.ContractPreparationDraft).where(m.ContractPreparationDraft.school_id == school.id,
        m.ContractPreparationDraft.enrollment_id == enrollment_id, m.ContractPreparationDraft.template_id == template_id,
        m.ContractPreparationDraft.template_version == template.version))
    return {'version': row.version if row else 0, 'values': row.values if row else {},
            'issue_revision': row.issue_revision if row else 1,
            'template_version': template.version, 'updated_at': row.updated_at if row else None}


@router.put('/document-templates/{template_id}/preparation')
def save_preparation(template_id: str, data: PreparationInput, db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'documents.generate'); lock_school(db, school.id)
    scoped(db, m.Enrollment, data.enrollment_id, school.id)
    template = _versioned_template(db, scoped(db, m.DocumentTemplate, template_id, school.id), data.template_version)
    preparation_revision(db, school.id, template, data.enrollment_id, data.issue_revision)
    allowed = _available_fields(db, school, template)
    if _is_contract_kind(template.kind):
        allowed |= {'financeiro.valor_matricula', 'financeiro.valor_contraturno'}
    if set(data.values) - allowed: fail(422, 'O rascunho contém campos ausentes neste modelo.')
    row = db.scalar(select(m.ContractPreparationDraft).where(m.ContractPreparationDraft.school_id == school.id,
        m.ContractPreparationDraft.enrollment_id == data.enrollment_id, m.ContractPreparationDraft.template_id == template_id,
        m.ContractPreparationDraft.template_version == template.version))
    if row:
        check_version(row, data.version)
        row.values = dict(data.values); row.updated_by = user.id; row.version += 1
    else:
        if data.version: fail(409, 'O rascunho mudou. Atualize antes de salvar.')
        row = m.ContractPreparationDraft(school_id=school.id, enrollment_id=data.enrollment_id,
            template_id=template_id, template_version=template.version, values=dict(data.values), updated_by=user.id)
        db.add(row)
    db.flush()
    audit(db, request, user, 'document_template.preparation_saved', row, school.id,
          {'template_id': template_id, 'template_version': template.version, 'fields': sorted(data.values)})
    return {'version': row.version, 'values': row.values, 'template_version': template.version,
            'issue_revision': row.issue_revision, 'updated_at': row.updated_at}
