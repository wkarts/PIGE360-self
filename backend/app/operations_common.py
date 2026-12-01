import hashlib
import json
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, text
from . import models as m
from .common import audit
from .operations_models import Command, Document
from .security import fail, lock_school, scoped


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Action(Input):
    key: str = Field(min_length=1, max_length=100)


def lock(db, school_id):
    if db.get_bind().dialect.name == "sqlite":
        db.execute(text("UPDATE school_operation_commands SET version=version WHERE 0"))
    lock_school(db, school_id)


def digest(value):
    return hashlib.sha256(
        json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()
    ).hexdigest()


def execute(db, school, user, request, operation, data, handler):
    lock(db, school.id)
    value = data.model_dump(mode="json")
    signature = digest(value)
    previous = db.scalar(
        select(Command).where(
            Command.school_id == school.id, Command.operation == operation, Command.key == data.key
        )
    )
    if previous:
        if previous.digest != signature or previous.author_id != user.id:
            fail(409, "Chave já utilizada em outra operação.")
        return previous.result
    result = jsonable_encoder(handler())
    row = Command(
        school_id=school.id,
        operation=operation,
        key=data.key,
        digest=signature,
        result=result,
        author_id=user.id,
    )
    db.add(row)
    db.flush()
    audit(
        db,
        request,
        user,
        "operations." + operation,
        row,
        school.id,
        {"reason": value.get("reason", ""), "result_id": result.get("id")},
    )
    return result


def document(db, sid, kind, ident):
    row = scoped(db, Document, ident, sid)
    if row.kind != kind:
        fail(422, "Tipo de registro incompatível.")
    return row


def docs(db, sid, kind):
    return list(
        db.scalars(
            select(Document)
            .where(Document.school_id == sid, Document.kind == kind)
            .order_by(Document.created_at.desc())
        )
    )


def add_doc(db, sid, kind, name, data, *, state="active", origin=None):
    if origin and len(origin) > 160:
        origin = "sha256:" + digest(origin)
    if origin and db.scalar(
        select(Document.id).where(Document.school_id == sid, Document.kind == kind, Document.origin == origin)
    ):
        fail(409, "Origem já registrada. Consulte o lançamento existente.")
    row = Document(school_id=sid, kind=kind, name=name, state=state, origin=origin, data=data)
    db.add(row)
    db.flush()
    return row


def refs(db, sid, **fields):
    models = {
        "student_id": m.Student,
        "person_id": m.Person,
        "unit_id": m.Unit,
        "class_id": m.ClassGroup,
        "grade_id": m.Grade,
        "year_id": m.AcademicYear,
        "file_id": m.FileRecord,
    }
    for field, value in fields.items():
        if value:
            scoped(db, models[field], value, sid)


def attachment_scope(db, sid, ident, purpose, user=None):
    if not ident:
        return
    file = scoped(db, m.FileRecord, ident, sid)
    if file.file_kind != "ops_" + purpose or user and file.created_by != user.id:
        fail(403, "Anexo não disponível para esta operação.")
