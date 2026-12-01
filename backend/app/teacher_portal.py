"""Agenda semanal do docente a partir das atribuições e dos registros do Diário."""
from datetime import date, timedelta

from fastapi import APIRouter, Depends, Request
from pydantic import Field
from .portal_access import today
from .operations_common import Action, add_doc, docs, execute
from .material_catalog import Qty
from fastapi.responses import Response
from sqlalchemy import and_, or_, select

from . import diary, models as m
from .access_models import SchoolAccessProfile
from .access_security import require_teacher_routine
from .profiles import allowed_school
from .security import Actor, DB, fail


def teacher_only(user: Actor, request: Request):
    if user.role == "instructor" and request.url.path == "/api/v1/teacher/schools":
        return
    if user.role != "teacher":
        fail(403, "O Portal do Professor requer uma conta docente.")


router = APIRouter(prefix="/api/v1/teacher", dependencies=[Depends(teacher_only)])
# Mesmos serviços, transações, escopo de atribuição e auditoria do gestor.
router.include_router(diary.router, include_in_schema=False)


@router.get("/schools")
def schools(db: DB, user: Actor):
    access = m.SchoolAccess
    profile = SchoolAccessProfile
    records = db.execute(select(m.School.id, m.School.name).join(access)
        .outerjoin(profile, access.access_profile_id == profile.id)
        .where(access.user_id == user.id, access.active.is_(True), access.archived_at.is_(None),
               m.School.active.is_(True),
               or_(access.access_profile_id.is_(None), and_(profile.active.is_(True),
                   profile.school_id == access.school_id, profile.base_role == user.role)))
        .order_by(m.School.name))
    return [dict(row._mapping) for row in records]


@router.get("/schools/{school_id}/programacao")
def schedule(school_id: str, week: date, db: DB, user: Actor):
    school = allowed_school(db, user, school_id)
    require_teacher_routine(db, user, school.id, 'agenda')
    return teaching_week(db, user, school, week, include_events=True)


@router.get("/schools/{school_id}/atribuicoes")
def assignments(school_id: str, week: date, db: DB, user: Actor):
    school = allowed_school(db, user, school_id)
    require_teacher_routine(db, user, school.id, 'diary')
    return teaching_week(db, user, school, week, include_events=False)


def teaching_week(db, user, school, week, *, include_events):
    assignment = m.TeacherAssignment
    owners = [assignment.teacher_user_id == user.id]
    if user.person_id:
        owners.append(assignment.teacher_person_id == user.person_id)
    rows = db.execute(select(
        assignment.id, assignment.class_group_id, assignment.subject_name, m.ClassGroup.name.label("class_name"),
        m.Shift.name.label("shift_name"), m.AcademicYear.name.label("year_name"),
    ).join(m.ClassGroup, m.ClassGroup.id == assignment.class_group_id)
      .join(m.AcademicYear, m.AcademicYear.id == assignment.academic_year_id)
      .outerjoin(m.Shift, m.Shift.id == m.ClassGroup.shift_id)
      .where(assignment.school_id == school.id, assignment.active.is_(True), or_(*owners))
      .order_by(m.ClassGroup.name, assignment.subject_name)).mappings().all()
    start = week - timedelta(days=week.weekday())
    end = start + timedelta(days=min(6, (date.max-start).days))
    diaries = db.execute(select(m.SchoolDiary.id, m.SchoolDiary.teacher_assignment_id,
                                m.CurriculumComponent.name.label("component"))
                         .join(m.CurriculumComponent, m.CurriculumComponent.id == m.SchoolDiary.component_id)
                         .where(m.SchoolDiary.school_id == school.id, m.SchoolDiary.teacher_assignment_id.in_(
                             [row.id for row in rows]))).all()
    result = {"starts_on": start, "ends_on": end, "assignments": [dict(row) for row in rows],
              "diaries": [dict(row._mapping) for row in diaries], "events": []}
    if not include_events:
        return result
    ids = [row.id for row in diaries]
    events = []
    for table, day, title, kind in (
        (m.DiaryLesson, m.DiaryLesson.lesson_date, m.DiaryLesson.content, "Aula registrada"),
        (m.AssessmentInstrument, m.AssessmentInstrument.assessment_date, m.AssessmentInstrument.title, "Avaliação"),
    ):
        events.extend(dict(row, kind=kind) for row in db.execute(
            select(table.id, table.diary_id, day.label("date"), title.label("title"))
            .where(table.diary_id.in_(ids), day.between(start, end))).mappings())
    result["events"] = sorted(events, key=lambda item: (item["date"], item["kind"], item["title"], item["id"]))
    return result


@router.get("/schools/{school_id}/diaries/{diary_id}/bulletin/{enrollment_id}")
def published_bulletin(diary_id: str, enrollment_id: str, db: DB, user: Actor, school: diary.DiaryScope, pdf: bool = False):
    from .learning_portal import learning_data
    from .report_bulletins import render_bulletin

    record = diary._scoped(db, m.SchoolDiary, diary_id, school.id)
    diary._require_diary(db, user, record, "diary.reports")
    enrollment = diary._scoped(db, m.Enrollment, enrollment_id, school.id)
    if (enrollment.class_group_id != record.class_group_id or enrollment.academic_year_id != record.academic_year_id
            or enrollment.status not in {"active", "suspended"}):
        fail(404, "Matrícula não encontrada neste diário.")
    student = diary._scoped(db, m.Student, enrollment.student_id, school.id)
    info = learning_data(db, [student], enrollment_id=enrollment.id, diary_id=record.id)["students"][0]
    subjects = next((row["subjects"] for row in info["enrollments"]), [])
    if pdf:
        if not subjects:
            fail(409, "O componente ainda não tem resultados publicados.")
        content = render_bulletin(db, student, info, info["enrollments"], user.name, teacher_copy=True)
        return Response(
            content,
            media_type="application/pdf",
            headers={
                "Content-Disposition": 'attachment; filename="boletim-do-componente.pdf"',
                "Cache-Control": "no-store",
            },
        )
    return {"student_name": info["student_name"], "subjects": subjects}


class SupplyRequest(Action):
    location_id: str
    class_id: str
    description: str = Field(min_length=1, max_length=240)
    quantity: Qty
    reason: str = Field(min_length=1, max_length=500)


@router.get("/schools/{school_id}/supply-requests")
def supply_request_places(school_id: str, db: DB, user: Actor):
    from .access_security import permissions_for

    school = allowed_school(db, user, school_id)
    if "teacher.classes.read" not in permissions_for(user, db, school.id):
        return []
    return [
        dict(id=v.id, name=v.name)
        for v in docs(db, school.id, "location")
        if user.id in v.data.get("requesters", [])
    ]


@router.post("/schools/{school_id}/supply-requests", status_code=201)
def submit_supply_request(school_id: str, data: SupplyRequest, db: DB, user: Actor, request: Request):
    from .operations_models import Product
    from .text_normalization import normalized_name

    school = allowed_school(db, user, school_id)

    def apply():
        if data.location_id not in {v["id"] for v in supply_request_places(school_id, db, user)}:
            fail(403, "Solicitação não autorizada neste local.")
        assignments = teaching_week(db, user, school, today(), include_events=False)["assignments"]
        if data.class_id not in {a["class_group_id"] for a in assignments}:
            fail(403, "Turma fora da atribuição docente.")
        product = db.scalar(
            select(Product).where(
                Product.school_id == school_id,
                Product.active.is_(True),
                Product.normalized == normalized_name(data.description),
            )
        )
        if not product:
            fail(422, "Confira a descrição do material com o almoxarifado.")
        cfg = dict(data.model_dump(mode="json"), product_id=product.id, author=user.id)
        row = add_doc(db, school.id, "teacher_requisition", product.description, cfg, state="requested")
        return {"id": row.id, "state": row.state}

    return execute(db, school, user, request, "teacher-requisition", data, apply)
