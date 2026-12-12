"""Identificação da via individual. O código identifica a atribuição, nunca autoriza acesso."""

import re
from base64 import b32decode, b32encode
from uuid import UUID

from sqlalchemy import select

from . import models as m
from .operations_common import document
from .operations_models import Document
from .portal_access import today
from .security import fail, scoped


def list_code(assignment_id):
    # O UUID aleatório já existe nas listas publicadas antes da adoção do QR Code.
    return "LM" + b32encode(UUID(assignment_id).bytes).decode("ascii").rstrip("=")


def resolve_code(db, school_id, code):
    value = code.replace("-", "").replace(" ", "").upper()
    if not re.fullmatch(r"LM[A-Z2-7]{26}", value):
        fail(422, "Confira o código da lista de materiais.")
    ident = str(UUID(bytes=b32decode(value[2:] + "======")))
    # Não aceitar aliases com bits de preenchimento diferentes.
    if value != list_code(ident):
        fail(422, "Confira o código da lista de materiais.")
    assignment = db.scalar(select(Document).where(
        Document.school_id == school_id, Document.id == ident, Document.kind == "list_assignment"
    ))
    if not assignment:
        fail(404, "Lista individual não encontrada nesta escola.")
    row = document(db, school_id, "list", assignment.data["list_id"])
    student = scoped(db, m.Student, assignment.data["student_id"], school_id)
    if row.state not in ("published", "superseded") or assignment.origin != pin_key(row, student.id):
        fail(409, "Esta via não corresponde à versão atribuída ao aluno.")
    return row, student, assignment


def pin_key(row, student_id):
    return (row.data.get("root") or row.id) + ":" + student_id


def guardians(db, student):
    link = m.GuardianLink
    person = m.Person
    query = (
        select(person.id, person.name, link.relationship)
        .join(link, link.person_id == person.id)
        .where(
            link.school_id == student.school_id, person.school_id == student.school_id,
            link.student_id == student.id, person.id != student.person_id,
            link.active.is_(True), person.active.is_(True),
        )
        .order_by(link.primary_contact.desc(), person.name, person.id)
    )
    result = [dict(id=ident, name=name, relationship=relation) for ident, name, relation in db.execute(query)]
    own = scoped(db, person, student.person_id, student.school_id)
    born, now = own.birth_date, today()
    if own.active and born and now.year - born.year - ((now.month, now.day) < (born.month, born.day)) >= 18:
        result.append(dict(id=own.id, name=own.name, relationship="Próprio aluno"))
    return result


def identified_name(db, student, guardian_id, name):
    if bool(guardian_id) == bool(name):
        fail(422, "Selecione o responsável ou informe o nome de quem compareceu.")
    if guardian_id:
        for guardian in guardians(db, student):
            if guardian["id"] == guardian_id:
                return guardian["name"]
        fail(422, "Responsável sem vínculo ativo com este aluno.")
    if len(name) < 2 or not name.isprintable():
        fail(422, "Informe o nome de quem compareceu.")
    return name


def student_info(db, row, student, audience):
    # A turma explicitamente publicada prevalece sobre transferências posteriores.
    group = audience["name"] if row.data.get("class_id") else None
    if not group:
        query = (
            select(m.ClassGroup.name)
            .join(m.Enrollment, m.Enrollment.class_group_id == m.ClassGroup.id)
            .where(
                m.ClassGroup.school_id == student.school_id, m.Enrollment.school_id == student.school_id,
                m.Enrollment.academic_year_id == row.data["year_id"], m.Enrollment.student_id == student.id,
                m.Enrollment.status == "active",
            )
            .order_by(m.ClassGroup.name)
        )
        if row.data.get("grade_id"):
            query = query.where(m.ClassGroup.grade_id == row.data["grade_id"])
        group = db.scalar(query)
    return dict(
        student_name=scoped(db, m.Person, student.person_id, student.school_id).name,
        student_number=student.number, class_name=group or "",
    )
