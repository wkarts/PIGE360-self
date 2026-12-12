"""Preferências visuais por escola, independentes do currículo e do fechamento."""
from base64 import b64encode
from typing import Annotated, Literal
from pydantic import Field, StringConstraints, model_validator
from fastapi import APIRouter, Request, UploadFile, File, Form, Response
from .schemas import Input
from .common import audit
from .security import Actor, DB, Scope, check_version, lock_school, require
router = APIRouter(prefix='/api/v1/schools/{school_id}', tags=['Parâmetros de relatórios'])

Orientation = Literal['portrait', 'landscape']
DEFAULT_ENROLLMENT_DECLARATIONS = (
    'Declaro que conferi os dados desta ficha e que as informações fornecidas são verdadeiras. '
    'Comprometo-me a comunicar à instituição as alterações necessárias.\n\n'
    'Estou ciente de que esta ficha registra as informações para matrícula. '
    'Sua emissão não substitui o contrato nem altera a situação acadêmica apresentada no documento.'
)


ReportFamily = Literal['bulletins', 'records', 'diary', 'management']
# Não aparar as linhas do editor separadamente do texto que valida a formatação.
EditorText = Annotated[str, StringConstraints(strip_whitespace=False)]


class TextBlock(Input):
    text: EditorText = Field(default='', max_length=6000)
    rich_text: dict | None = None

    @model_validator(mode='after')
    def valid_format(self):
        if self.rich_text is not None:
            from .rich_text import validate_rich_text
            self.rich_text = validate_rich_text(self.rich_text, self.text)
        return self


class ReportTexts(Input):
    opening: TextBlock = Field(default_factory=TextBlock)
    closing: TextBlock = Field(default_factory=TextBlock)


class Preferences(Input):
    bulletin: Literal['integrated', 'panel', 'journey'] = 'integrated'
    color: str = Field(default='', pattern=r'^(#[0-9a-fA-F]{6})?$')
    font_family: Literal['inherit', 'system', 'arial', 'verdana', 'georgia', 'times'] = 'inherit'
    student: Orientation = 'portrait'
    employee: Orientation = 'portrait'
    teacher: Orientation = 'portrait'
    enrollment_declarations: EditorText = Field(default=DEFAULT_ENROLLMENT_DECLARATIONS, max_length=12000)
    enrollment_declarations_rich_text: dict | None = None
    report_texts: dict[ReportFamily, ReportTexts] = Field(default_factory=dict, max_length=4)
    watermark_documents: list[ReportFamily] = Field(default_factory=list, max_length=4)

    @model_validator(mode='after')
    def valid_declarations(self):
        if self.enrollment_declarations_rich_text is not None:
            if 'enrollment_declarations' not in self.model_fields_set:
                raise ValueError('Envie as declarações da ficha junto com a formatação.')
            from .rich_text import validate_rich_text
            self.enrollment_declarations_rich_text = validate_rich_text(
                self.enrollment_declarations_rich_text, self.enrollment_declarations)
        return self


def school_logo_url(school):
    return 'data:image/png;base64,' + b64encode(school.report_logo).decode('ascii') if school.report_logo else ''


def preferences(school):
    return Preferences.model_validate(school.report_preferences or {}).model_dump()


class UpdatePreferences(Preferences):
    version: int = Field(ge=1)


@router.get('/report-preferences')
def read_preferences(db: DB, user: Actor, school: Scope):
    require(user, 'schools.manage')
    return {**preferences(school), 'version': school.version}


@router.put('/report-preferences')
def update_preferences(data: UpdatePreferences, request: Request, db: DB, user: Actor, school: Scope):
    require(user, 'schools.manage')
    school = lock_school(db, school.id)
    check_version(school, data.version)
    before = preferences(school)
    # Clientes anteriores preservam blocos omitidos. Se modificarem o texto
    # simples, a formatação da declaração anterior deixa de corresponder a ele.
    updated = {**before, **data.model_dump(exclude={'version', 'report_texts'}, exclude_unset=True)}
    if ('enrollment_declarations_rich_text' not in data.model_fields_set
            and updated['enrollment_declarations'] != before['enrollment_declarations']):
        updated['enrollment_declarations_rich_text'] = None
    texts = dict(before['report_texts'])
    for family, blocks in data.report_texts.items():
        previous = texts.get(family, {})
        texts[family] = {**previous, **blocks.model_dump(include=blocks.model_fields_set)}
    updated['report_texts'] = texts
    school.report_preferences = updated
    school.version += 1
    audit(db, request, user, 'school.report_preferences.updated', school, school.id,
          {'before': before, 'after': school.report_preferences})
    return {**preferences(school), 'version': school.version}

@router.put('/report-preferences/logo')
def set_logo(request: Request, db: DB, user: Actor, school: Scope, version: int = Form(...), file: UploadFile = File(...)):
    from io import BytesIO
    from PIL import Image, ImageOps
    from .security import fail
    require(user, 'schools.manage')
    school = lock_school(db, school.id)
    check_version(school, version)
    content = file.file.read(2_000_001)
    if len(content) > 2_000_000:
        fail(422, 'A marca deve ter até 2 MB.')
    try:
        with Image.open(BytesIO(content)) as original:
            if original.format not in {'PNG','JPEG'} or original.width * original.height > 8_000_000:
                fail(422, 'Envie um logotipo PNG ou JPEG de até 8 megapixels.')
            logo = ImageOps.exif_transpose(original).convert('RGBA')
            logo.thumbnail((640,640))
            normalized = BytesIO()
            logo.save(normalized, 'PNG')
    except (OSError, ValueError, Image.DecompressionBombError):
        fail(422, 'Não foi possível ler o logotipo.')
    school.report_logo = normalized.getvalue()
    school.version += 1
    audit(db, request, user, 'school.report_logo.updated', school, school.id)
    return {'version': school.version, 'report_logo': school_logo_url(school)}


class ReportPreview(Input):
    family: Literal['records', 'enrollment', 'bulletins', 'diary', 'management']
    preferences: UpdatePreferences


@router.post('/report-preferences/preview.pdf')
def preview_template(data: ReportPreview, db: DB, user: Actor, school: Scope):
    """Prévia sem matrícula real, sem gravar a preferência nem emitir um documento."""
    from .report_bulletins import MODEL_TITLES
    from .school_reports import render_table

    require(user, 'schools.manage')
    prefs = data.preferences
    family = 'records' if data.family == 'enrollment' else data.family
    titles = {'records': 'Ficha do aluno', 'enrollment': 'Ficha de matrícula',
              'management': 'Relatório de matrículas', 'diary': 'Diário escolar',
              'bulletins': MODEL_TITLES[prefs.bulletin]}
    options = {}
    if family in {'records', 'bulletins'}:
        bulletin = family == 'bulletins'
        options.update(kit=True, layout=prefs.bulletin if bulletin else 'compact_record',
                       reserve_photo=True, orientation='landscape' if bulletin else prefs.student,
                       profile={'name': 'Estudante de exemplo', 'detail': 'Dados de demonstração',
                                'facts': [('Aulas', '20'), ('Presenças', '20'), ('Faltas', '0')]})
    sections = [{'title': 'Dados de exemplo', 'fields': [('Turma', 'Turma de exemplo'), ('Turno', 'Matutino')]}]
    if data.family == 'enrollment':
        sections.append({'title': 'Declarações do responsável', 'declarations': True,
                         'text': prefs.enrollment_declarations or 'Não informado.'})
        options['signatures'] = ['Responsável / aluno maior de idade', 'Secretaria / instituição']
    if family == 'management':
        options['period'] = 'Período de exemplo'
    if family in {'bulletins', 'diary'}:
        sections.append({'title': 'Frequência de exemplo', 'columns': [
            {'key': 'component', 'label': 'Componente'}, {'key': 'frequency', 'label': 'Frequência'}],
            'rows': [{'component': 'Matemática', 'frequency': '100%'}]})
    result = render_table(school, titles[data.family], [], [], db=db, module='Prévia de modelo',
                          report_family=family, preview_copy=True, sections=sections,
                          preview_preferences=prefs.model_dump(exclude={'version'}), **options)
    return Response(result, media_type='application/pdf', headers={
        'Cache-Control': 'no-store', 'Content-Disposition': 'attachment; filename="previa-modelo.pdf"'})
