from datetime import date
from fastapi import APIRouter, Request
from sqlalchemy import func, select
from sqlalchemy.orm import defer
from pydantic import ValidationError
from fastapi.exceptions import RequestValidationError
from . import models as m, schemas as s
from .common import audit, output
from .security import Actor, DB, Scope, check_version, fail, lock_school, require, scoped
from .lifecycle_models import ArchiveFilter, archive_output, filter_archived, require_available

router = APIRouter(prefix='/api/v1', tags=['Institucional e estrutura acadêmica'])

def _school_output(school):
    # A seleção de escola é compartilhada entre perfis. Os modelos de relatório
    # têm leitura e gravação próprias, limitadas a quem administra a escola.
    return output(school, ('report_preferences',))

@router.get('/schools')
def schools(db: DB, user: Actor):
    stmt = select(m.School).options(defer(m.School.report_preferences)).where(m.School.active.is_(True))
    stmt = stmt.join(m.SchoolAccess, m.SchoolAccess.school_id == m.School.id).where(
        m.SchoolAccess.user_id == user.id, m.SchoolAccess.active.is_(True), m.SchoolAccess.archived_at.is_(None))
    return [_school_output(x) for x in db.scalars(stmt.order_by(m.School.name))]

@router.get('/companies')
def companies(db: DB, user: Actor):
    if user.role != 'admin' and not getattr(user, '_active_school_id', None):
        fail(422, 'Selecione a instituição antes de consultar a mantenedora.')
    require(user, 'schools.manage')
    stmt = select(m.Company)
    school_id = getattr(user, '_active_school_id', None)
    if school_id:
        stmt = stmt.join(m.School, m.School.company_id == m.Company.id).where(m.School.id == school_id)
    else:
        stmt = stmt.where(m.Company.id.in_(select(m.School.company_id).join(
            m.SchoolAccess, m.SchoolAccess.school_id == m.School.id).where(
            m.SchoolAccess.user_id == user.id, m.SchoolAccess.active.is_(True),
            m.SchoolAccess.archived_at.is_(None), m.School.active.is_(True))))
    return [output(x) for x in db.scalars(stmt.order_by(m.Company.name))]

@router.post('/companies', status_code=201)
def add_company(data: s.CompanyInput, db: DB, user: Actor, request: Request):
    if user.role != 'admin':
        fail(403, 'Somente o administrador pode cadastrar mantenedoras.')
    require(user, 'schools.manage')
    obj = m.Company(**data.model_dump()); db.add(obj); db.flush()
    audit(db, request, user, 'company.created', obj)
    return output(obj)

@router.post('/schools', status_code=201)
def add_school(data: s.SchoolInput, db: DB, user: Actor, request: Request):
    if user.role != 'admin':
        fail(403, 'Somente o administrador pode cadastrar instituições.')
    require(user, 'schools.manage')
    if not db.get(m.Company, data.company_id):
        fail(422, 'Empresa inválida.')
    obj = m.School(**data.model_dump(exclude_none=True)); db.add(obj); db.flush()
    db.add(m.SchoolAccess(user_id=user.id, school_id=obj.id))
    audit(db, request, user, 'school.created', obj, obj.id)
    return _school_output(obj)

@router.patch('/schools/{school_id}')
def edit_school(data: s.Edit, db: DB, user: Actor, school: Scope, request: Request):
    require(user, 'schools.manage')
    lock_school(db, school.id)
    db.refresh(school)
    check_version(school, data.version)
    payload = validate(s.SchoolInput, data.data)
    if payload.company_id != school.company_id:
        fail(422, 'A empresa da escola não pode ser trocada nesta versão.')
    before = _school_output(school)
    for key, value in payload.model_dump(exclude_none=True).items():
        setattr(school, key, value)
    school.version += 1
    db.flush()
    after = _school_output(school)
    audit(db, request, user, 'school.updated', school, school.id, {'before': before, 'after': after})
    return after

def validate(schema, payload):
    try:
        return schema.model_validate(payload)
    except ValidationError as exc:
        raise RequestValidationError(exc.errors()) from exc

def occupancy(db, class_id, exclude_enrollment_id=None):
    from .admission_reservations import reserved_count
    return reserved_count(db, class_id, exclude_enrollment_id) + (db.scalar(select(func.count()).select_from(m.Enrollment).where(m.Enrollment.class_group_id == class_id, m.Enrollment.status.in_(['active','suspended']))) or 0)

def catalog_output(db, obj):
    data = {**output(obj), **archive_output(db, obj)}
    if isinstance(obj, m.ClassGroup):
        data['occupied'] = occupancy(db, obj.id)
        data['available'] = max(0, obj.capacity - data['occupied'])
        # Listas de seleção ocultam arquivados; o texto histórico da turma não.
        names = db.info.setdefault('catalog_display_names', {})
        for key, field, model in [('unit_name', 'unit_id', m.Unit), ('year_name', 'academic_year_id', m.AcademicYear),
                                  ('grade_name', 'grade_id', m.Grade), ('shift_name', 'shift_id', m.Shift)]:
            record_id = getattr(obj, field)
            cache_key = (model.__tablename__, record_id)
            if cache_key not in names:
                target = db.get(model, record_id)
                names[cache_key] = target.name if target else '—'
            data[key] = names[cache_key]
    return data

def validate_refs(db, model, data, school_id, existing=None):
    if model is m.ClassGroup:
        for field, ref in [('unit_id', m.Unit), ('academic_year_id', m.AcademicYear), ('grade_id', m.Grade), ('shift_id', m.Shift)]:
            target = scoped(db, ref, data[field], school_id)
            require_available(db, target)
            if hasattr(target, 'active') and not target.active:
                fail(422, 'Não é permitido utilizar cadastro acadêmico inativo.')
        year = scoped(db, m.AcademicYear, data['academic_year_id'], school_id)
        if year.status != 'active':
            fail(409, 'O ano letivo está fechado.')
        if existing:
            count = db.scalar(select(func.count()).select_from(m.Enrollment).where(m.Enrollment.class_group_id == existing.id))
            if count and any(data[k] != getattr(existing, k) for k in ['academic_year_id','grade_id','unit_id','shift_id']):
                fail(409, 'Turma com matrículas não pode mudar ano, série, unidade ou turno. Cadastre outra turma e movimente as matrículas.')
            if data['capacity'] < occupancy(db, existing.id):
                fail(409, 'A capacidade não pode ficar abaixo das vagas ocupadas.')
    if model is m.DocumentType and data.get('grade_id'):
        require_available(db, scoped(db, m.Grade, data['grade_id'], school_id))

CATALOGS = {
    'units': (m.Unit, s.UnitInput),
    'academic-years': (m.AcademicYear, s.YearInput),
    'grades': (m.Grade, s.GradeInput),
    'shifts': (m.Shift, s.ShiftInput),
    'class-groups': (m.ClassGroup, s.ClassInput),
    'document-types': (m.DocumentType, s.DocumentTypeInput),
}

def register_catalog(resource, model, schema):
    permission = 'documents.write' if model is m.DocumentType else 'academic.write'
    def listing(db: DB, user: Actor, school: Scope, archived: ArchiveFilter = 'active'):
        require(user, 'documents.read' if model is m.DocumentType else 'academic.read')
        stmt = filter_archived(select(model).where(model.school_id == school.id), model, archived)
        return [catalog_output(db, x) for x in db.scalars(stmt.order_by(model.name))]
    def create(data, db: DB, user: Actor, school: Scope, request: Request):
        require(user, permission); lock_school(db, school.id)
        values = data.model_dump(); validate_refs(db, model, values, school.id)
        obj = model(school_id=school.id, **values); db.add(obj); db.flush()
        audit(db, request, user, resource + '.created', obj, school.id)
        return catalog_output(db, obj)
    create.__annotations__['data'] = schema
    def update(record_id: str, data: s.Edit, db: DB, user: Actor, school: Scope, request: Request):
        require(user, permission); lock_school(db, school.id)
        obj = scoped(db, model, record_id, school.id); check_version(obj, data.version)
        require_available(db, obj)
        payload = data.data
        if model is m.Shift:
            payload = {'entry_time': obj.entry_time, 'exit_time': obj.exit_time, **payload}
        values = validate(schema, payload).model_dump(); validate_refs(db, model, values, school.id, obj)
        before = output(obj)
        for key, value in values.items():
            setattr(obj, key, value)
        obj.version += 1
        audit(db, request, user, resource + '.updated', obj, school.id, {'before': before, 'after': output(obj)})
        db.flush(); return catalog_output(db, obj)
    base = '/schools/{school_id}/' + resource
    router.add_api_route(base, listing, methods=['GET'], name='list_' + resource)
    router.add_api_route(base, create, methods=['POST'], status_code=201, name='create_' + resource)
    router.add_api_route(base + '/{record_id}', update, methods=['PATCH'], name='update_' + resource)

for key, (model, schema) in CATALOGS.items():
    register_catalog(key, model, schema)

from .record_lifecycle import router as lifecycle_router  # noqa: E402
router.include_router(lifecycle_router)
