from .enrollment_details import EnrollmentDetails
from uuid import UUID
import re
from datetime import date
from typing import Literal
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

class Input(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)

class PersonInput(Input):
    entity_kind: Literal['individual', 'organization'] = 'individual'
    cnpj: str | None = Field(default=None, max_length=24)
    trade_name: str = Field(default='', max_length=180)
    state_registration: str = Field(default='', max_length=40)
    municipal_registration: str = Field(default='', max_length=40)
    registration_status: str = Field(default='', max_length=60)
    opened_on: str = Field(default='', max_length=30)
    legal_nature: str = Field(default='', max_length=180)
    main_activity: str = Field(default='', max_length=180)

    @field_validator('cnpj', mode='before')
    @classmethod
    def cnpj_valid(cls, value):
        value = re.sub(r'[.\s/\-]', '', str(value or '')).upper()
        if not value:
            return None
        if not re.fullmatch(r'[A-Z0-9]{12}[0-9]{2}', value) or len(set(value)) == 1:
            raise ValueError('CNPJ inválido.')
        # Receita Federal: ASCII - 48, pesos módulo 11 (numérico e alfanumérico).
        for size in (12, 13):
            weights = list(range(size - 7, 1, -1)) + list(range(9, 1, -1))
            remainder = sum((ord(c) - 48) * w for c, w in zip(value[:size], weights)) % 11
            if str(0 if remainder < 2 else 11 - remainder) != value[size]:
                raise ValueError('CNPJ inválido.')
        return value

    @model_validator(mode='after')
    def entity_identity(self):
        if self.entity_kind == 'organization':
            if self.cpf or self.birth_date or self.is_guardian:
                raise ValueError('Pessoa jurídica não utiliza CPF, nascimento ou vínculo de responsável.')
            physical = {'student', 'teacher', 'employee', 'collaborator', 'parent', 'mother', 'father', 'guardian', 'financial_responsible', 'legal_responsible', 'staff'}
            if physical.intersection(self.person_types or []):
                raise ValueError('Vínculos escolares pessoais exigem pessoa física.')
        elif self.cnpj:
            raise ValueError('Informe o CNPJ no cadastro de pessoa jurídica, não no CPF da pessoa física.')
        return self

    name: str = Field(min_length=2, max_length=180)
    social_name: str = Field(default='', max_length=180)
    cpf: str | None = Field(default=None, max_length=20)
    birth_date: date | None = None
    email: str = Field(default='', max_length=254)
    phone: str = Field(default='', max_length=32)
    address: str = Field(default='', max_length=400)
    notes: str = Field(default='', max_length=4000)
    is_guardian: bool | None = None
    rg: str = Field(default='', max_length=40)
    rg_issuer: str = Field(default='', max_length=80)
    rg_state: str = Field(default='', max_length=2)
    rg_issued_on: date | None = None
    birth_certificate: str = Field(default='', max_length=80)
    birth_city: str = Field(default='', max_length=120)
    birth_state: str = Field(default='', max_length=2)
    nationality: str = Field(default='', max_length=80)
    sex: str = Field(default='', max_length=32)
    gender: str = Field(default='', max_length=80)
    race_color: str = Field(default='', max_length=80)
    marital_status: str = Field(default='', max_length=40)
    mother_name: str = Field(default='', max_length=180)
    father_name: str = Field(default='', max_length=180)
    phone_secondary: str = Field(default='', max_length=32)
    postal_code: str = Field(default='', max_length=16)
    street: str = Field(default='', max_length=180)
    address_number: str = Field(default='', max_length=24)
    address_complement: str = Field(default='', max_length=120)
    district: str = Field(default='', max_length=120)
    city: str = Field(default='', max_length=120)
    state: str = Field(default='', max_length=2)
    country: str = Field(default='Brasil', max_length=80)
    occupation: str = Field(default='', max_length=120)
    employer: str = Field(default='', max_length=180)
    education: str = Field(default='', max_length=100)
    emergency_contact_name: str = Field(default='', max_length=180)
    emergency_contact_phone: str = Field(default='', max_length=32)
    active: bool = True
    # Uma pessoa pode acumular funções; None preserva os tipos existentes em PATCH.
    person_types: list[str] | None = Field(default=None, max_length=20)


    @field_validator('person_types')
    @classmethod
    def person_types_valid(cls, value):
        if value is None:
            return None
        result = []
        for item in value:
            code = item.strip().lower()
            if not re.fullmatch(r'[a-z][a-z0-9_]{1,39}', code):
                raise ValueError('Tipo de pessoa inválido; use letras, números e underscore.')
            if code not in result:
                result.append(code)
        return result


    @field_validator('cpf', mode='before')
    @classmethod
    def cpf_valid(cls, value):
        digits = re.sub(r'\D', '', value or '')
        if not digits:
            return None
        if len(digits) != 11 or len(set(digits)) == 1:
            raise ValueError('CPF inválido.')
        for size in (9, 10):
            check = (sum(int(digits[i]) * (size + 1 - i) for i in range(size)) * 10) % 11
            if (0 if check == 10 else check) != int(digits[size]):
                raise ValueError('CPF inválido.')
        return digits

    @field_validator('email')
    @classmethod
    def email_valid(cls, value):
        if value:
            from pydantic import TypeAdapter
            return str(TypeAdapter(EmailStr).validate_python(value)).lower()
        return value

    @field_validator('birth_date', 'rg_issued_on', mode='before')
    @classmethod
    def blank_date(cls, value):
        return None if value in ('', None) else value

    @field_validator('birth_date', 'rg_issued_on')
    @classmethod
    def not_future(cls, value):
        if value and value > date.today():
            raise ValueError('A data informada não pode ser futura.')
        return value

class StudentData(Input):
    enrollment_details: EnrollmentDetails = Field(default_factory=EnrollmentDetails)
    previous_school: str = Field(default='', max_length=180)
    nis: str = Field(default='', max_length=32)
    sus_card: str = Field(default='', max_length=32)
    inep_code: str = Field(default='', max_length=32)
    health_plan: str = Field(default='', max_length=120)
    allergies: str = Field(default='', max_length=4000)
    medications: str = Field(default='', max_length=4000)
    health_notes: str = Field(default='', max_length=4000)
    special_needs: str = Field(default='', max_length=4000)
    authorized_transport: str = Field(default='', max_length=120)
    student_notes: str = Field(default='', max_length=4000)


class StudentInput(Input):
    enrollment_details: EnrollmentDetails = Field(default_factory=EnrollmentDetails)
    person: PersonInput | None = None
    person_id: str | None = None
    previous_school: str = Field(default='', max_length=180)
    nis: str = Field(default='', max_length=32)
    sus_card: str = Field(default='', max_length=32)
    inep_code: str = Field(default='', max_length=32)
    health_plan: str = Field(default='', max_length=120)
    allergies: str = Field(default='', max_length=4000)
    medications: str = Field(default='', max_length=4000)
    health_notes: str = Field(default='', max_length=4000)
    special_needs: str = Field(default='', max_length=4000)
    authorized_transport: str = Field(default='', max_length=120)
    student_notes: str = Field(default='', max_length=4000)
    @model_validator(mode='after')
    def one_person(self):
        if bool(self.person) == bool(self.person_id):
            raise ValueError('Informe uma pessoa existente ou os dados pessoais.')
        return self


class EmploymentData(Input):
    employment_type: Literal['clt', 'public', 'temporary', 'substitute', 'intern', 'outsourced', 'other'] = 'other'
    employment_status: Literal['active', 'leave', 'inactive'] = 'active'
    admission_date: date | None = None
    termination_date: date | None = None

    @field_validator('admission_date', 'termination_date', mode='before')
    @classmethod
    def blank_employment_date(cls, value):
        return None if value in ('', None) else value

    @model_validator(mode='after')
    def employment_dates_are_ordered(self):
        if self.admission_date and self.termination_date and self.termination_date < self.admission_date:
            raise ValueError('A data de desligamento não pode ser anterior à admissão.')
        return self


class TeacherData(EmploymentData):
    registration_number: str = Field(default='', max_length=40)
    professional_registration: str = Field(default='', max_length=80)
    inep_code: str = Field(default='', max_length=32)
    education_institution: str = Field(default='', max_length=180)
    degree_course: str = Field(default='', max_length=180)
    specialization: str = Field(default='', max_length=4000)
    teaching_areas: str = Field(default='', max_length=4000)
    workload_hours: int = Field(default=0, ge=0, le=80)
    profile_notes: str = Field(default='', max_length=4000)


class TeacherInput(TeacherData):
    person: PersonInput | None = None
    person_id: str | None = None

    @model_validator(mode='after')
    def one_person(self):
        if bool(self.person) == bool(self.person_id):
            raise ValueError('Informe uma pessoa existente ou os dados pessoais.')
        return self


class EmployeeData(EmploymentData):
    employee_number: str = Field(default='', max_length=40)
    department: str = Field(default='', max_length=120)
    job_title: str = Field(default='', max_length=160)
    work_schedule: str = Field(default='', max_length=160)
    supervisor_name: str = Field(default='', max_length=180)
    profile_notes: str = Field(default='', max_length=4000)


class EmployeeInput(EmployeeData):
    person: PersonInput | None = None
    person_id: str | None = None

    @model_validator(mode='after')
    def one_person(self):
        if bool(self.person) == bool(self.person_id):
            raise ValueError('Informe uma pessoa existente ou os dados pessoais.')
        return self


class GuardianInput(Input):
    person_id: str
    relationship: str = Field(default='Responsável', min_length=2, max_length=60)
    legal: bool = False
    financial: bool = False
    pickup: bool = False
    primary_contact: bool = False
    active: bool = True

class Edit(Input):
    version: int = Field(ge=1)
    data: dict

class UnitInput(Input):
    name: str = Field(min_length=2, max_length=160)
    active: bool = True

class YearInput(Input):
    name: str = Field(min_length=2, max_length=40)
    starts_on: date
    ends_on: date
    status: Literal['active', 'closed'] = 'active'
    @model_validator(mode='after')
    def order(self):
        if self.ends_on < self.starts_on:
            raise ValueError('Data final anterior à inicial.')
        return self

class GradeInput(Input):
    name: str = Field(min_length=2, max_length=100)
    level: str = Field(default='Educação básica', min_length=2, max_length=100)
    active: bool = True

class ShiftInput(Input):
    name: str = Field(min_length=2, max_length=80)
    entry_time: str = Field(default='', pattern=r'^(?:[01]\d|2[0-3]):[0-5]\d$|^$')
    exit_time: str = Field(default='', pattern=r'^(?:[01]\d|2[0-3]):[0-5]\d$|^$')
    active: bool = True

class ClassInput(Input):
    name: str = Field(min_length=2, max_length=120)
    unit_id: str
    academic_year_id: str
    grade_id: str
    shift_id: str
    capacity: int = Field(default=30, ge=1, le=2000)
    active: bool = True

class DocumentTypeInput(Input):
    name: str = Field(min_length=2, max_length=120)
    required: bool = False
    active: bool = True
    grade_id: str | None = None

class EnrollmentInput(Input):
    student_id: str
    class_group_id: str
    enrolled_on: date
    financial_person_id: str | None = None
    enrollment_type: Literal['new','renewal','transfer_in','returning'] = 'new'
    origin_school: str = Field(default='', max_length=180)
    origin_city: str = Field(default='', max_length=120)
    entry_reason: str = Field(default='', max_length=1000)
    external_reference: str = Field(default='', max_length=120)
    notes: str = Field(default='', max_length=4000)

class MovementInput(Input):
    version: int = Field(ge=1)
    action: Literal['activate','change_class','suspend','reactivate','transfer','cancel','complete']
    reason: str = Field(min_length=3, max_length=1000)
    class_group_id: str | None = None

class ReenrollmentInput(Input):
    class_group_id: str
    enrolled_on: date
    notes: str = Field(default='', max_length=4000)

class DocumentReview(Input):
    version: int = Field(ge=1)
    status: Literal['validated', 'rejected', 'archived']
    notes: str = Field(min_length=3, max_length=2000)

class WaiverInput(Input):
    document_type_id: str
    reason: str = Field(min_length=5, max_length=2000)

class IssueInput(Input):
    orientation: Literal["portrait", "landscape"] | None = None
    kind: Literal['student_record','enrollment_receipt','enrollment_declaration','enrollment_form']
    enrollment_id: str | None = None

class ProtocolInput(Input):
    kind: str = Field(min_length=2, max_length=120)
    student_id: str | None = None
    description: str = Field(default='', max_length=4000)
    status: Literal['open','in_progress','waiting','completed','cancelled'] = 'open'
    due_on: date | None = None

class ProtocolCreateInput(ProtocolInput):
    requester_user_id: str | None = Field(default=None, max_length=36)
    category: Literal['secretaria','pedagogico','financeiro','tecnico'] | None = None
    client_key: UUID | None = None


class SchoolInput(Input):
    educacenso_training: bool | None = None
    company_id: str
    name: str = Field(min_length=2, max_length=160)
    address: str = Field(default='', max_length=400)
    phone: str = Field(default='', max_length=32)
    email: str = Field(default='', max_length=254)
    diary_catalog: bool | None = None
    document_policy: Literal['warn','block'] = 'warn'
    active: bool = True

class CompanyInput(Input):
    name: str = Field(min_length=2, max_length=160)
    document: str | None = Field(default=None, max_length=24)
    trade_name: str = Field(default='', max_length=180)
    address: str = Field(default='', max_length=400)
    phone: str = Field(default='', max_length=32)
    email: str = Field(default='', max_length=254)
    postal_code: str = Field(default='', max_length=16)
    street: str = Field(default='', max_length=180)
    address_number: str = Field(default='', max_length=24)
    address_complement: str = Field(default='', max_length=120)
    district: str = Field(default='', max_length=120)
    city: str = Field(default='', max_length=120)
    state: str = Field(default='', max_length=2)
    country: str = Field(default='Brasil', max_length=80)
    registration_status: str = Field(default='', max_length=60)
    opened_on: str = Field(default='', max_length=30)
    legal_nature: str = Field(default='', max_length=180)
    main_activity: str = Field(default='', max_length=180)

SupportArea = Literal['online_enrollment', 'student_portal', 'teacher_portal', 'guardian_portal', 'internal', 'login', 'news']


class SupportHubInput(Input):
    enabled_areas: list[SupportArea] = Field(default_factory=lambda: ['online_enrollment'], max_length=7)
    version: int | None = Field(default=None, ge=1)
    enabled: bool = False
    base_url: str = Field(default='', max_length=500)
    position: Literal['left', 'right'] = 'left'
    widget_type: Literal['expanded_bubble', 'standard'] = 'expanded_bubble'
    launcher_title: str = Field(default='Suporte', min_length=1, max_length=80)
    launcher_tooltip: str = Field(default='Abrir Conversa', max_length=120)
    token: str = Field(default='', max_length=512)


class Login(Input):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

class Setup(Input):
    admin_name: str = Field(min_length=2, max_length=160)
    admin_email: EmailStr
    admin_password: str = Field(min_length=12, max_length=128)
    company_name: str = Field(min_length=2, max_length=160)
    company_document: str | None = Field(default=None, max_length=24)
    company_details: CompanyInput | None = None
    school_name: str = Field(min_length=2, max_length=160)
    unit_name: str = Field(default='Unidade principal', min_length=2, max_length=160)
    academic_year: int = Field(ge=2000, le=2200)

TeacherRoutine = Literal['agenda', 'diary', 'materials', 'news', 'mail']


class PortalRoutineInput(Input):
    teacher_routines: list[TeacherRoutine] | None = Field(default=None, max_length=5)

    @model_validator(mode='after')
    def valid_teacher_routines(self):
        if self.teacher_routines is not None:
            if self.role != 'teacher':
                raise ValueError('As rotinas do Portal do Professor só se aplicam a docentes.')
            if 'materials' in self.teacher_routines and 'diary' not in self.teacher_routines:
                raise ValueError('Atividades e trabalhos requer acesso ao Diário de classe.')
            self.teacher_routines = sorted(set(self.teacher_routines))
        return self


class UserInput(PortalRoutineInput):
    name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(default='', max_length=128)
    @field_validator('password')
    @classmethod
    def optional_initial_password(cls,value):
        if value and len(value)<12:raise ValueError('A senha deve ter pelo menos 12 caracteres.')
        return value
    role: Literal['admin','direction','coordination','secretary','finance','instructor','teacher','student','guardian','viewer'] = 'secretary'
    school_ids: list[str] = Field(default_factory=list, max_length=100)
    person_id: str | None = None
    reuse_person_access: bool = False
    create_mailbox: bool = False
    mailbox_school_id: str | None = None
    mailbox_local_part: str = Field(default='', max_length=64)
    mailbox_quota_mb: int | None = Field(default=None, ge=1, le=1048576)
    access_profile_id: str | None = None

class UserEdit(PortalRoutineInput):
    name: str = Field(min_length=2, max_length=160)
    role: Literal['admin','direction','coordination','secretary','finance','instructor','teacher','student','guardian','viewer']
    active: bool
    school_ids: list[str] = Field(default_factory=list, max_length=100)
    person_id: str | None = None
    version: int = Field(ge=1)
    access_profile_id: str | None = None
    reason: str = Field(default='', max_length=1000)

class PasswordChange(Input):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=12, max_length=128)


class TeacherAssignmentInput(Input):
    teacher_user_id: str | None = None
    teacher_person_id: str | None = None
    class_group_id: str
    subject_name: str = Field(default='', max_length=120)
    active: bool = True

    @model_validator(mode='after')
    def one_teacher_reference(self):
        if not self.teacher_user_id and not self.teacher_person_id:
            raise ValueError('Informe o usuário de acesso ou a pessoa docente.')
        return self


class DraftEnrollmentEdit(Input):
    version: int = Field(ge=1)
    class_group_id: str
    enrolled_on: date
    notes: str = Field(default='', max_length=4000)
    reason: str = Field(min_length=3, max_length=1000)


class ProtocolNote(Input):
    version: int = Field(ge=1)
    message: str = Field(min_length=3, max_length=2000)
