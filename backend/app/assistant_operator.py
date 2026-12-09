"""Embedded Assistant Core, native PIGE permissions/services and private host state."""
from __future__ import annotations
from dataclasses import dataclass, replace
import inspect
import json
import threading
from hashlib import sha256
from datetime import date
from pathlib import Path
from typing import Literal

from fastapi import HTTPException, Request, Response
from fastapi.security import HTTPAuthorizationCredentials
from fastapi.params import Param
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select, update

from . import models as m, schemas as s, people, registry, enrollments, family_portal, teacher_portal, reports
from . import admissions, online_schemas, contract_templates, contract_reopening, documents
from .access_security import permissions_for
from .assistant_core_models import AssistantCoreOperation as Receipt
from .common import audit, output
from .config import settings
from .db import SessionLocal, now
from .security import current_user, school_scope, scoped, lock_school, request_csrf, require
from ._assistant_vendor.argws_assistant.contracts import Context, Fault, Manifest, Operation, fingerprint
from ._assistant_vendor.argws_assistant.engine import Engine
from ._assistant_vendor.argws_assistant.scope import ScopePolicy
from ._assistant_vendor.argws_assistant import __version__ as CORE_VERSION
from ._assistant_vendor.argws_assistant.store import Store
from ._assistant_vendor.argws_assistant.vault import Vault, local_cipher

PREFIX = '/api/v1/schools/{school_id}/assistant/v2'
EMPTY = {'type': 'object', 'properties': {}, 'additionalProperties': False}


def schema(properties, required=()):
    return {'type': 'object', 'properties': properties, 'required': list(required), 'additionalProperties': False}


class EnrollmentFormInput(s.IssueInput):
    kind: Literal['enrollment_form'] = 'enrollment_form'
    enrollment_id: str = Field(min_length=1, max_length=36)


@dataclass(frozen=True)
class Binding:
    operation: Operation
    function: object
    model: object = None
    record: object = None
    record_field: str = ''
    edit_model: object = None
    roles: tuple = ()
    record_version: bool = True


def bindings():
    result = {}
    def add(ident, title, function, permission, *, model=None, record=None, field='', edit_model=None,
            inputs=None, roles=(), risk='medium', effects=(), module='secretaria', read_only=False,
            record_version=True):
        write = model is not None and not read_only
        fields, required = {}, []
        if model:
            form = model.model_json_schema()
            if edit_model:
                form['properties']['data'] = edit_model.model_json_schema()
                # Keep model references local to the top-level schema.
                defs = form['properties']['data'].pop('$defs', {})
                form.setdefault('$defs', {}).update(defs)
            definitions = form.pop('$defs', {})
            fields['data'] = form
            required.append('data')
            if ident.endswith('.create'):
                fields['source_attachment'] = {'type': 'string', 'format': 'uuid', 'title': 'Anexo revisado'}
        else: definitions = {}
        if field:
            fields[field] = {'type': 'string', 'format': 'uuid', 'title': 'Registro nativo'}
            required.append(field)
        inputs = inputs or schema(fields, required)
        if not roles:
            inputs['properties']['scope'] = schema({
                'period': {'type': 'string', 'minLength': 1, 'maxLength': 160,
                    'description': 'Ano letivo solicitado (nome ou ID), inclusive outro ano; all para todos. Omitir usa a seleção ativa.'},
                'unit': {'type': 'string', 'minLength': 1, 'maxLength': 160,
                    'description': 'Unidade solicitada (nome ou ID); all para todas. Omitir usa a seleção ativa.'}})
        if definitions: inputs['$defs'] = definitions
        permissions = (permission,) if isinstance(permission, str) else tuple(permission)
        op = Operation(ident, module, title, title, inputs, {'type': 'object'}, permissions,
            ('school', 'unit', 'period', 'portal'), risk if write else 'low', effects or ((ident,) if write else ()),
            mode='write' if write else 'read', approval='explicit' if write else 'none',
            source={'path': inspect.getsourcefile(function).split('/app/')[-1], 'handler': function.__name__, 'version': 'native-package'},
            reversal='native_versioned_correction', idempotency='native_transaction' if write else 'read_only')
        result[ident] = Binding(op, function, model, record, field, edit_model, roles, record_version)
    for name, model, record, create, edit, field, label in (
        ('students', s.StudentInput, m.Student, people.create_student, people.update_student, 'student_id', 'aluno'),
        ('persons', s.PersonInput, m.Person, people.create_person, people.update_person, 'person_id', 'pessoa'),
        ('teachers', s.TeacherInput, m.TeacherProfile, people.create_teacher, people.update_teacher, 'teacher_id', 'professor'),
        ('employees', s.EmployeeInput, m.EmployeeProfile, people.create_employee, people.update_employee, 'employee_id', 'colaborador')):
        edit_model = {'students': s.StudentData, 'persons': s.PersonInput, 'teachers': s.TeacherData, 'employees': s.EmployeeData}[name]
        add(name+'.create', 'Cadastrar '+label, create, 'people.write', model=model, record=record)
        add(name+'.correct', 'Corrigir '+label, edit, 'people.write', model=s.Edit, record=record, field=field, edit_model=edit_model)
    add('students.detail', 'Consultar aluno e vínculos', people.student, 'students.read', record=m.Student, field='student_id')
    add('students.list', 'Consultar alunos', people.list_students, 'students.read', inputs=schema({
        'q': {'type': 'string', 'maxLength': 160, 'title': 'Busca'},
        'page': {'type': 'integer', 'minimum': 1, 'default': 1},
        'page_size': {'type': 'integer', 'minimum': 1, 'maximum': 100, 'default': 30}}))
    for resource, (record, model) in registry.CATALOGS.items():
        route_root = '/api/v1/schools/{school_id}/'+resource
        routes = {next(iter(r.methods)): r.endpoint for r in registry.router.routes
                  if r.path in {route_root, route_root+'/{record_id}'}}
        # The router is declared with /api/v1 prefix; these are native handler references.
        if not routes:
            raise RuntimeError('Native catalog binding missing: '+resource)
        permission = 'documents' if resource == 'document-types' else 'academic'
        label = {'units': 'unidade', 'academic-years': 'ano letivo', 'grades': 'série', 'shifts': 'turno',
                 'class-groups': 'turma', 'document-types': 'tipo de documento'}[resource]
        add(resource+'.list', 'Consultar '+label, routes['GET'], permission+'.read', record=record, module='academico')
        add(resource+'.create', 'Cadastrar '+label, routes['POST'], permission+'.write', model=model, record=record, module='academico')
        add(resource+'.correct', 'Corrigir '+label, routes['PATCH'], permission+'.write', model=s.Edit, record=record,
            field='record_id', edit_model=model, module='academico')
    add('enrollments.draft', 'Preparar matrícula em rascunho', enrollments.create_enrollment, 'enrollments.write',
        model=s.EnrollmentInput, record=m.Enrollment, effects=('native_draft_enrollment',), risk='high')
    add('enrollments.detail', 'Consultar matrícula', enrollments.enrollment_detail, 'enrollments.read',
        record=m.Enrollment, field='enrollment_id')
    add('admissions.list', 'Localizar inscrições online pelo aluno, número ou situação', admissions.list_admissions,
        'admissions.read', inputs=schema({
            'q': {'type': 'string', 'maxLength': 160},
            'status': {'type': 'string', 'enum': ['', *admissions.STATUS_LABELS]},
            'page': {'type': 'integer', 'minimum': 1, 'default': 1},
            'page_size': {'type': 'integer', 'minimum': 1, 'maximum': 100, 'default': 30}}), module='inscricoes')
    add('admissions.detail', 'Consultar inscrição online e contrato vinculado', admissions.detail,
        'admissions.read', record=m.Admission, field='id', module='inscricoes')
    add('admissions.reopen', 'Reabrir inscrição online encerrada para correção', admissions.reopen_admission,
        ('admissions.read', 'admissions.write'), model=online_schemas.FinalizeAdmission,
        record=m.Admission, field='id', risk='high', module='inscricoes',
        effects=('reopen_admission', 'preserve_existing_enrollment_and_history'))
    add('admissions.contract.reopen', 'Reabrir contrato da inscrição online para corrigir o preenchimento',
        admissions.reopen_admission_contract, ('admissions.read', 'admissions.write', 'documents.read', 'documents.generate'),
        model=online_schemas.FinalizeAdmission, record=m.Admission, field='id', risk='high', module='contratos',
        effects=('new_contract_issue_revision', 'preserve_previous_documents_and_signatures'))
    add('contracts.list', 'Consultar contratos emitidos e histórico da matrícula', contract_reopening.enrollment_contracts,
        'documents.read', record=m.Enrollment, field='enrollment_id', module='contratos')
    add('contracts.reopen', 'Reabrir contrato emitido para corrigir o preenchimento', contract_reopening.reopen_contract,
        ('documents.read', 'documents.generate'), model=contract_reopening.ContractReopenInput,
        record=m.IssuedDocument, field='document_id', risk='high', module='contratos',
        effects=('new_contract_issue_revision', 'preserve_previous_documents_and_signatures'))
    add('contracts.templates.list', 'Consultar modelos disponíveis para o contrato', contract_templates.list_templates,
        'documents.read', inputs=schema({'enrollment_id': {'type': 'string', 'format': 'uuid'},
            'include_inactive': {'type': 'boolean', 'default': False}}), module='contratos')
    add('contracts.preparation.detail', 'Consultar preenchimento salvo do contrato', contract_templates.get_preparation,
        'documents.read', record=m.DocumentTemplate, field='template_id', inputs=schema({
            'template_id': {'type': 'string', 'format': 'uuid'},
            'enrollment_id': {'type': 'string', 'format': 'uuid'},
            'template_version': {'type': 'integer', 'minimum': 1}}, ('template_id', 'enrollment_id')), module='contratos')
    add('contracts.preparation.save', 'Salvar correções dos campos do contrato em rascunho', contract_templates.save_preparation,
        ('documents.read', 'documents.generate'), model=contract_templates.PreparationInput,
        record=m.DocumentTemplate, field='template_id', record_version=False, module='contratos',
        effects=('save_contract_preparation_only',))
    add('contracts.preview', 'Conferir texto, campos e pendências antes de emitir o contrato', contract_templates.preview_template,
        'documents.read', model=contract_templates.RenderInput, record=m.DocumentTemplate, field='template_id',
        read_only=True, record_version=False, module='contratos')
    add('contracts.issue', 'Emitir nova via do contrato com os preenchimentos conferidos', contract_templates.issue_template,
        ('documents.read', 'documents.generate'), model=contract_templates.IssueInput,
        record=m.DocumentTemplate, field='template_id', record_version=False, risk='high', module='contratos',
        effects=('issue_contract_document', 'preserve_previous_documents_and_native_signature_rules',
                 'notify_family_only_when_explicitly_requested'))
    add('family.context', 'Consultar meus alunos e pendências', family_portal.context, 'profile.self', roles=('student', 'guardian'), module='portal')
    add('teacher.schedule', 'Consultar minha programação', teacher_portal.schedule, 'teacher.classes.read', roles=('teacher',),
        inputs=schema({'week': {'type': 'string', 'format': 'date', 'title': 'Semana'}}, ('week',)), module='portal')
    add('reports.students.export', 'Gerar relação de alunos em CSV', reports.export_students, 'reports.read', module='relatorios')
    add('reports.class.export', 'Gerar relação de alunos da turma em PDF', reports.class_pdf, 'reports.read',
        record=m.ClassGroup, field='class_id', module='relatorios')
    add('reports.protocol.export', 'Gerar comprovante de protocolo em PDF', reports.protocol_pdf, 'reports.read',
        record=m.Protocol, field='protocol_id', module='relatorios')
    add('reports.enrollment-form.issue', 'Emitir ficha completa de matrícula em PDF', documents.issue,
        ('students.read', 'documents.write', 'documents.read'), model=EnrollmentFormInput,
        record=m.Student, field='student_id', record_version=False, risk='medium', module='relatorios',
        effects=('issue_native_enrollment_form', 'store_private_downloadable_pdf'))
    return result


class Runtime:
    def __init__(self):
        self.lock = threading.Lock()
        self._store = None
        self.bindings = bindings()
        self.native_revision = fingerprint({p.name: sha256(p.read_bytes()).hexdigest() for p in sorted(Path(__file__).parent.glob('*.py'))})
    def state(self):
        with self.lock:
            if self._store is None:
                from ._assistant_vendor.argws_assistant.integrity import verify
                self.artifact = verify()
                store = Store(settings().storage_path.parent/'assistant', 'pige')
                self.cipher = local_cipher(store.root)
                self.vault = Vault(store, self.cipher)
                from ._assistant_vendor.argws_assistant.gateway_client import configured_ai
                self.ai = configured_ai(store)
                self._store = store
        return self._store
    def resolve(self, binding): return Host(self, binding)
    def worker_state(self): return self.state(), self.resolve


class Host:
    def __init__(self, runtime, binding):
        self.runtime, self._binding = runtime, binding
        self.store = runtime.state()
        self.ai = runtime.ai
        self.native_request = self.request()
        self.manifest = Manifest('pige', settings().app_version, '2.0.0', tuple(b.operation for b in runtime.bindings.values()),
            sources=({'title': 'Serviços nativos do pacote PIGE360', 'path': 'backend/app', 'version': runtime.native_revision},))

    def binding(self): return self._binding

    def can_configure_ai(self, context):
        self.authorize(context, None)
        with SessionLocal() as db:
            _, user, school = self.identity(db)
            return user.role == 'admin' and 'integrations.manage' in permissions_for(user, db, school.id)

    def knowledge(self, context, query):
        self.authorize(context, None)
        from .assistant_knowledge import DOCUMENTS
        from ._assistant_vendor.argws_assistant.chat import search_documents
        portal = context.business['portal']
        return search_documents([item for item in DOCUMENTS if portal in item['portals'] or 'all' in item['portals']], query)

    def request(self):
        raw = json.loads(self.runtime.cipher.decrypt(self._binding['sealed'].encode()))
        self.claim = raw
        headers = [(b'authorization', ('Bearer '+raw['token']).encode()), (b'x-school-id', raw['school'].encode())]
        request = Request({'type': 'http', 'method': 'POST', 'scheme': 'http', 'path': PREFIX.replace('{school_id}', raw['school']),
            'root_path': '', 'query_string': b'', 'headers': headers, 'client': ('127.0.0.1', 0), 'server': ('internal', 80),
            'path_params': {'school_id': raw['school']}})
        return request

    def identity(self, db):
        user = current_user(self.native_request, db, HTTPAuthorizationCredentials(scheme='Bearer', credentials=self.claim['token']))
        school = db.get(m.School, self.claim['school'])
        if not school or not school.active: raise Fault('school_unavailable', 'Instituição indisponível.', 403)
        from .access_security import bind_access
        access = bind_access(db, user, school.id)
        portal = 'teacher' if user.role in {'teacher', 'instructor'} else 'family' if user.role in {'student', 'guardian'} else 'manager'
        business = {'school': school.id, 'unit': self.claim['unit'], 'period': self.claim['period'], 'portal': portal}
        if business['unit'] != 'all': scoped(db, m.Unit, business['unit'], school.id)
        if business['period'] != 'all': scoped(db, m.AcademicYear, business['period'], school.id)
        permissions = sorted(permissions_for(user, db, school.id))
        context = Context('pige', self.store.installation, user.id, business,
            fingerprint([user.role, permissions, self.native_request.state.auth_session_id, access.version, access.teacher_routines]))
        return context, user, school

    def authorize(self, context, operation, arguments=None, db=None):
        try:
            if db is None:
                with SessionLocal() as session: return self.authorize(context, operation, arguments, session)
            live, user, school = self.identity(db)
            if live.data() != context.data(): raise Fault('stale_context', 'A sessão, permissão ou contexto mudou.', 403)
            if operation:
                binding = self.runtime.bindings[operation.id]
                if binding.roles:
                    if user.role not in binding.roles: raise Fault('forbidden', 'Operação indisponível neste portal.', 403)
                    if operation.id == 'family.context': family_portal.students(db, user)
                else:
                    school_scope(school.id, db, user)
                    for permission in operation.permissions: require(user, permission)
                if binding.record_field and arguments:
                    record = scoped(db, binding.record, arguments[binding.record_field], school.id)
                    if operation.id == 'reports.protocol.export' and record.requester_user_id:
                        require(user, 'protocols.read')
                    if operation.id == 'reports.enrollment-form.issue':
                        enrollment = scoped(db, m.Enrollment, arguments['data']['enrollment_id'], school.id)
                        if enrollment.student_id != record.id:
                            raise Fault('invalid_arguments', 'A matrícula pertence a outro aluno.', 422)
                    admission = None
                    if operation.id in {'admissions.reopen', 'admissions.contract.reopen'}:
                        admission = record
                        if operation.id == 'admissions.reopen' and admission.status == 'enrolled':
                            require(user, 'enrollments.write')
                    elif operation.id == 'contracts.reopen':
                        admission = db.scalar(select(m.Admission).where(m.Admission.school_id == school.id,
                            m.Admission.enrollment_id == record.enrollment_id)) if record.enrollment_id else None
                        if admission: require(user, 'admissions.write')
                    if admission and (operation.id != 'admissions.reopen' or admission.status == 'enrolled'):
                        if user.role not in {'admin', 'direction'}:
                            raise Fault('forbidden', 'A reabertura do contrato exige direção ou administração.', 403)
                if operation.id == 'admissions.contract.reopen' and user.role not in {'admin', 'direction'}:
                    raise Fault('forbidden', 'A reabertura do contrato exige direção ou administração.', 403)
                if operation.id == 'teacher.schedule':
                    teacher_portal.teacher_only(user, self.native_request)
                    from .access_security import require_teacher_routine
                    require_teacher_routine(db, user, school.id, 'agenda')
                    require(user, 'teacher.classes.read')
                if arguments is not None:
                    self._check_business_scope(self.destination(context, arguments, db, school), binding, arguments, db, school)
            return live
        except HTTPException as exc: raise Fault('native_authorization', str(exc.detail), exc.status_code) from None

    def destination(self, context, arguments, db, school):
        """Resolve native labels; Core decides precedence. This never changes ownership."""
        selected = ScopePolicy(('unit', 'period')).select(context, arguments.get('scope'))
        values = dict(selected)
        for field, model in (('unit', m.Unit), ('period', m.AcademicYear)):
            query = values[field]
            if query == 'all': continue
            # Resolve only within the authenticated institution; neither a label nor
            # an ID may confer access to another school's record.
            candidates = db.scalars(select(model).where(model.school_id == school.id)).all()
            matches = [row for row in candidates if query in {row.id, row.name} or query.casefold() == row.name.casefold()]
            if len(matches) != 1:
                raise Fault('destination_unavailable', 'Informe o nome completo ou identificador de uma unidade/ano letivo desta instituição.', 422)
            values[field] = matches[0].id
        return replace(context, business=dict(context.business) | values)

    def _check_business_scope(self, context, binding, arguments, db, school):
        if binding.operation.id in {'family.context', 'teacher.schedule', 'reports.students.export', 'reports.protocol.export'} and any(context.business[key] != 'all' for key in ('unit', 'period')):
            raise Fault('unsupported_scope', 'Esta consulta nativa abrange a instituição. Selecione Todos para unidade e ano; nenhum arquivo parcial foi gerado.', 422)
        values = arguments.get('data', {})
        if binding.edit_model: values = values.get('data', {})
        records = [arguments, values]
        if binding.record_field:
            record = scoped(db, binding.record, arguments[binding.record_field], school.id)
            if binding.record is m.Student and any(context.business[key] != 'all' for key in ('unit', 'period')):
                query = select(m.Enrollment.id).join(m.ClassGroup, m.ClassGroup.id == m.Enrollment.class_group_id).where(
                    m.Enrollment.school_id == school.id, m.ClassGroup.school_id == school.id,
                    m.Enrollment.student_id == record.id)
                if context.business['unit'] != 'all':
                    query = query.where(m.ClassGroup.unit_id == context.business['unit'])
                if context.business['period'] != 'all':
                    query = query.where(m.Enrollment.academic_year_id == context.business['period'])
                if db.scalar(query.limit(1)) is None:
                    raise Fault('stale_context', 'O aluno não possui matrícula na unidade e ano letivo selecionados.', 403)
            for model, scope in ((m.Unit, 'unit'), (m.AcademicYear, 'period')):
                if binding.record is model and context.business[scope] != 'all' and record.id != context.business[scope]:
                    raise Fault('stale_context', 'O cadastro pertence a outra unidade ou ano letivo.', 403)
            records.append(output(record))
        for values in records:
            if not isinstance(values, dict): continue
            enrollment_id = values.get('enrollment_id')
            if enrollment_id:
                records.append(output(scoped(db, m.Enrollment, enrollment_id, school.id)))
            group_id = values.get('class_group_id')
            if group_id: records.append(output(scoped(db, m.ClassGroup, group_id, school.id)))
            for field, scope in (('unit_id', 'unit'), ('academic_year_id', 'period')):
                if values.get(field) and context.business[scope] != 'all' and values[field] != context.business[scope]:
                    raise Fault('stale_context', 'A operação pertence a outra unidade ou ano letivo.', 403)

    def can_view(self, context, operation_id):
        try:
            self.authorize(context, self.manifest.operation(operation_id) if operation_id else None)
            return True
        except Fault: return False

    def _snapshot(self, db, school, operation=None, user=None):
        # Conservative guard: any change to these native dependencies invalidates a
        # pending school operation. Native optimistic versions still apply on write.
        snapshot = [school.id, school.version]
        models = (m.Person, m.Student, m.TeacherProfile, m.EmployeeProfile, m.Unit, m.AcademicYear,
                  m.Grade, m.Shift, m.ClassGroup, m.DocumentType, m.Enrollment)
        if operation and operation.id.startswith(('admissions.', 'contracts.')):
            from .contract_signatures import IssuedDocumentSignature, SchoolSigningCertificate
            models += (m.Admission, m.AdmissionCampaign, m.DocumentTemplate, m.DocumentTemplateRevision,
                       m.ContractPreparationDraft, m.IssuedDocument, IssuedDocumentSignature, SchoolSigningCertificate)
        if operation and operation.id == 'reports.enrollment-form.issue':
            from .institution import identity_data, InstitutionAsset
            from .student_reports import today as report_today
            models += (m.GuardianLink, m.StudentDocument, m.FileRecord)
            identity = identity_data(db)
            company = db.get(m.Company, school.company_id)
            snapshot.append(['enrollment_form', report_today().isoformat(), school.report_preferences,
                sha256(school.report_logo or b'').hexdigest(), identity,
                [company.id, company.version, str(company.updated_at)] if company else None,
                [user.id, user.version, user.name] if user else None])
            for field in ('logo_asset_id', 'font_asset_id'):
                asset = db.get(InstitutionAsset, identity[field]) if identity[field] else None
                snapshot.append([field, asset.id, sha256(asset.content).hexdigest()] if asset else [field, None])
        for model in models:
            rows = db.execute(select(model.id, model.version, model.updated_at).where(model.school_id == school.id).order_by(model.id)).all()
            if len(rows) > 100_000: raise Fault('preview_limit', 'Selecione um recorte menor no módulo nativo.', 413)
            snapshot.append([model.__tablename__, [[str(value) for value in row] for row in rows]])
        return fingerprint(snapshot)

    def _preview(self, context, operation, args, db):
        self.authorize(context, operation, args, db)
        _, user, school = self.identity(db)
        target = self.destination(context, args, db, school)
        binding = self.runtime.bindings[operation.id]
        before = None
        if binding.record_field:
            record = scoped(db, binding.record, args[binding.record_field], school.id)
            before = output(record)
        values = args
        if binding.model:
            try:
                values = binding.model.model_validate(args['data']).model_dump(mode='json')
                if binding.edit_model:
                    if operation.id == 'students.correct':
                        incoming = values['data']
                        saved_details = before.get('enrollment_details') or {}
                        values['data'] = {'enrollment_details': saved_details, **incoming}
                        if isinstance(incoming.get('enrollment_details'), dict):
                            values['data']['enrollment_details'] = {**saved_details, **incoming['enrollment_details']}
                    elif operation.id == 'shifts.correct':
                        values['data'] = {'entry_time': before['entry_time'], 'exit_time': before['exit_time'], **values['data']}
                    values['data'] = binding.edit_model.model_validate(values['data']).model_dump(mode='json')
                if before and binding.record_version and 'version' in binding.model.model_fields and values.get('version') != before['version']:
                    raise Fault('native_conflict', 'O cadastro foi alterado. Confira sua versão.')
            except ValidationError:
                raise Fault('invalid_arguments', 'Revise os campos conforme o cadastro nativo.', 422) from None
        if args.get('source_attachment'):
            self.store.get(context, 'attachment', args['source_attachment'])
        destination = {'school': school.name,
            'unit': 'Todas as unidades' if target.business['unit'] == 'all' else scoped(db, m.Unit, target.business['unit'], school.id).name,
            'period': 'Todos os anos letivos' if target.business['period'] == 'all' else scoped(db, m.AcademicYear, target.business['period'], school.id).name}
        report = None
        if operation.id == 'reports.enrollment-form.issue':
            from .student_reports import compose_student_document
            person = scoped(db, m.Person, record.person_id, school.id)
            # Compose the exact native content for review without storing a file or
            # issuing a document. The approved execution still uses documents.issue.
            _, report = compose_student_document(db, school, record, person, values['enrollment_id'],
                'enrollment_form', user.name, documents.PDF_TITLES['enrollment_form'], values['orientation'])
        return {'state': self._snapshot(db, school, operation, user) if operation.mode == 'write' else fingerprint(target.business),
            'summary': {'destination': destination, 'context': target.business, 'conversation_context': context.business,
                'before': before, 'after': values, 'effects': operation.effects,
                **({'report': report} if report is not None else {})}}

    def prepare(self, context, operation, arguments):
        try:
            with SessionLocal() as db: return self._preview(context, operation, arguments, db)
        except HTTPException as exc: raise Fault('native_validation', str(exc.detail), exc.status_code) from None

    def _receipt(self, db, context, ident):
        row = db.get(Receipt, ident)
        if not row or row.user_id != context.principal or row.school_id != context.business['school'] or row.preview.get('scope') != context.scope:
            return None
        return json.loads(self.runtime.cipher.decrypt(row.result['sealed'].encode())) if row.status == 'completed' else None

    def receipt(self, context, execution_id):
        self.authorize(context, None)
        with SessionLocal() as db: return self._receipt(db, context, execution_id)

    def _invoke(self, binding, args, db, user, school, context, owner_context):
        params = {'db': db, 'user': user, 'school': school, 'request': self.native_request, 'school_id': school.id}
        params.update({k: v for k, v in args.items() if k not in {'source_attachment', 'scope'}})
        if binding.model: params['data'] = binding.model.model_validate(args['data'])
        if binding.operation.id == 'teacher.schedule': params['week'] = date.fromisoformat(args['week'])
        if binding.operation.id == 'enrollments.draft': params['activate'] = False
        if binding.operation.id in {'students.list', 'students.detail', 'admissions.list'}:
            params.update(academic_year_id='' if context.business['period'] == 'all' else context.business['period'],
                          unit_id='' if context.business['unit'] == 'all' else context.business['unit'])
        selected = {}
        for name, parameter in inspect.signature(binding.function).parameters.items():
            if name in params: selected[name] = params[name]
            elif isinstance(parameter.default, Param): selected[name] = parameter.default.default
            elif parameter.default is inspect.Parameter.empty:
                raise Fault('binding_incompatible', 'Serviço nativo incompatível com este adaptador.', 503)
        value = binding.function(**selected)
        issued_document = None
        if binding.operation.id == 'reports.enrollment-form.issue':
            issued_document = {key: value[key] for key in ('id', 'student_id', 'enrollment_id', 'file_id', 'kind')}
            value = documents.download(value['file_id'], db, user, school, self.native_request)
        if isinstance(value, Response):
            exports = {
                'reports.students.export': ('csv', 'alunos.csv'),
                'reports.class.export': ('pdf', 'alunos-da-turma.pdf'),
                'reports.protocol.export': ('pdf', 'protocolo.pdf'),
                'reports.enrollment-form.issue': ('pdf', 'ficha-de-matricula.pdf'),
            }
            if binding.operation.id not in exports or value.status_code != 200 or not value.body:
                raise Fault('native_export_unavailable', 'O serviço nativo não gerou um arquivo disponível.', 502)
            kind, name = exports[binding.operation.id]
            artifact = self.runtime.vault.put(owner_context, value.body, name=name, kind=kind,
                conversation=Engine(self.store, self).conversation(owner_context)['id'], object_kind='artifact',
                operation=binding.operation.id, metadata={'title': binding.operation.title, 'arguments': args})
            return {'message': artifact['name']+' está disponível para baixar.',
                    'artifact': artifact, 'download': PREFIX.replace('{school_id}', school.id)+'/artifacts/'+artifact['id']+'/download',
                    **({'document': issued_document} if issued_document else {})}
        if isinstance(value, list) and binding.record in (m.ClassGroup, m.Unit, m.AcademicYear):
            for scope, field, own_model in (('unit', 'unit_id', m.Unit), ('period', 'academic_year_id', m.AcademicYear)):
                chosen = context.business[scope]
                if chosen != 'all':
                    if binding.record is own_model: value = [row for row in value if row['id'] == chosen]
                    elif binding.record is m.ClassGroup: value = [row for row in value if row[field] == chosen]
        value = jsonable_encoder(value)
        if binding.operation.id == 'contracts.templates.list' and context.business['period'] != 'all':
            value['items'] = [row for row in value['items'] if row['academic_year_id'] in (None, context.business['period'])]
        if isinstance(value, list):
            return {'count': len(value), 'items': value}
        return value if isinstance(value, dict) else {'items': value}

    def execute_atomically(self, context, operation, args, execution_id, preview, approval):
        try:
            with SessionLocal() as db:
                # Match the host's per-school serialization and preserve its native
                # handler guards; SQLite needs an UPDATE to acquire the write lock.
                if db.bind.dialect.name == 'sqlite':
                    db.execute(update(m.School).where(m.School.id == context.business['school'])
                        .values(version=m.School.version, updated_at=m.School.updated_at))
                else: lock_school(db, context.business['school'])
                self.authorize(context, operation, args, db)
                prior = self._receipt(db, context, execution_id)
                if prior is not None: return prior
                if fingerprint(self._preview(context, operation, args, db)) != fingerprint(preview):
                    raise Fault('native_conflict', 'Um cadastro mudou após a aprovação. Prepare outra prévia.')
                _, user, school = self.identity(db)
                client_key = 'embedded:'+fingerprint([context.scope, args.get('source_attachment') or execution_id, operation.id])
                source_receipt = db.scalar(select(Receipt).where(Receipt.school_id == school.id,
                    Receipt.user_id == user.id, Receipt.client_key == client_key))
                if source_receipt:
                    if source_receipt.request_hash != fingerprint(args):
                        raise Fault('source_already_used', 'Este anexo já originou um cadastro. Use a correção nativa.')
                    result = json.loads(self.runtime.cipher.decrypt(source_receipt.result['sealed'].encode()))
                else:
                    target = self.destination(context, args, db, school)
                    result = self._invoke(self.runtime.bindings[operation.id], args, db, user, school, target, context)
                db.add(Receipt(id=execution_id, school_id=school.id, user_id=user.id,
                    session_id=self.native_request.state.auth_session_id, action=operation.id,
                    client_key=client_key if not source_receipt else 'embedded:'+fingerprint(execution_id),
                    request_hash=fingerprint(args), preview_hash=fingerprint(preview), payload={}, preview={'scope': context.scope},
                    result={'sealed': self.runtime.cipher.encrypt(json.dumps(result, default=str).encode()).decode()},
                    status='completed', expires_at=0))
                audit(db, self.native_request, user, 'assistant.native_executed', school, school.id,
                    {'operation': operation.id, 'execution_id': execution_id, 'scope_hash': context.scope,
                     'approved_by': context.principal if approval else None, 'core_version': CORE_VERSION})
                db.commit()
                return result
        except HTTPException as exc: raise Fault('native_validation', str(exc.detail), exc.status_code) from None

    def attach(self, context, item):
        from . import ocr
        self.authorize(context, None)
        with SessionLocal() as db:
            _, user, school = self.identity(db)
            school_scope(school.id, db, user)
            ocr.access(user)
            try: ocr.validate(item.content, item.name)
            except HTTPException as exc: raise Fault('invalid_attachment', str(exc.detail), exc.status_code) from None
        return self.runtime.vault.put(context, item.content, name=item.name, kind=item.kind,
            conversation=Engine(self.store, self).conversation(context)['id'])

    def authorize_attachments(self, context):
        from . import ocr
        self.authorize(context, None)
        try:
            with SessionLocal() as db:
                _, user, school = self.identity(db)
                school_scope(school.id, db, user)
                ocr.access(user)
        except HTTPException as exc:
            raise Fault('native_authorization', str(exc.detail), exc.status_code) from None

    def analyze(self, context, ids):
        from . import ocr
        results, drafts = [], []
        self.authorize(context, None)
        for ident in ids:
            raw, _, filename = self.runtime.vault.read(context, ident)
            try:
                with SessionLocal() as db:
                    _, user, school = self.identity(db)
                    school_scope(school.id, db, user)
                    ocr.access(user)
                    job = ocr.submit(db, school.id, 'user', user.id, 'identity', raw, filename, self.native_request)
                    db.commit()
                    results.append({'attachment_id': ident, 'ocr': job, 'executed': False})
                    if job['status'] == 'succeeded':
                        values = {row['field']: row['value'] for row in job['result'].get('suggestions', [])
                                  if row['field'] in s.PersonInput.model_fields}
                        drafts.append({'operation': 'students.create', 'title': 'Revisar cadastro de aluno extraído',
                            'arguments': {'source_attachment': ident, 'data': {'person': values}}})
            except HTTPException as exc:
                results.append({'attachment_id': ident, 'error': {'code': 'native_ocr', 'detail': str(exc.detail)}})
        return {'items': results, 'executed': False, 'drafts': drafts}

    def download(self, context, ident, kind):
        Engine(self.store, self).get(context, kind, ident)
        return self.runtime.vault.read(context, ident, kind)

    def delete_conversation(self, context, ident, revision):
        self.authorize(context, None)
        self.runtime.vault.delete_conversation(context, ident, revision)


def register(app):
    from ._assistant_vendor.argws_assistant.http import install
    runtime = Runtime()
    app.state.assistant_operator = runtime
    def resolve(request):
        if request.method not in {'GET', 'HEAD'}:
            request_csrf(request)
        authorization = request.headers.get('authorization', '')
        if not authorization.startswith('Bearer '): raise Fault('unauthenticated', 'Entre novamente.', 401)
        school = request.path_params['school_id']
        if request.headers.get('X-School-Id') != school:
            raise Fault('stale_context', 'Selecione a instituição ativa.', 409)
        period, unit = request.headers.get('X-Assistant-Period'), request.headers.get('X-Assistant-Unit')
        if not period or not unit: raise Fault('context_missing', 'Informe ano letivo e unidade ativos.', 409)
        runtime.state()
        binding = {'sealed': runtime.cipher.encrypt(json.dumps({'token': authorization[7:], 'school': school,
            'period': period, 'unit': unit}).encode()).decode()}
        host = Host(runtime, binding)
        with SessionLocal() as db: context, _, _ = host.identity(db)
        return Engine(runtime.state(), host), context
    app.state.assistant_operator_worker = install(app, PREFIX, resolve, runtime.worker_state)
