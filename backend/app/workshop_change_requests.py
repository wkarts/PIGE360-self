"""Pedidos da família: o protocolo é o ID do evento original, inclusive no histórico legado."""

from sqlalchemy import select
from .models import AuditEvent
from .workshop_models import Registration
from .security import fail

REQUEST = "workshop.change_requested"
ANSWER = "workshop.change_answered"


def requests_by_registration(db, school_id, ids):
    if not ids:
        return {}
    events = list(db.scalars(select(AuditEvent).where(
        AuditEvent.school_id == school_id,
        AuditEvent.entity_type == Registration.__tablename__,
        AuditEvent.entity_id.in_(ids),
        AuditEvent.action.in_([REQUEST, ANSWER]),
    ).order_by(AuditEvent.created_at, AuditEvent.id)))
    answers = {(e.entity_id, e.details.get("request_id")): e for e in events if e.action == ANSWER}
    result = {}
    for event in events:
        if event.action != REQUEST:
            continue
        answer = answers.get((event.entity_id, event.id))
        result.setdefault(event.entity_id, []).append(dict(
            id=event.id, action=event.details["action"], reason=event.details.get("reason", ""),
            at=event.created_at, status=answer.details["status"] if answer else "pendente",
            decided_at=answer.created_at if answer else None,
        ))
    return result


def pending(db, reg, request_id, action=None):
    # Chamado sob lock da escola, dentro da transação que aplica a decisão e grava a resposta.
    requests = requests_by_registration(db, reg.school_id, [reg.id]).get(reg.id, [])
    row = next((r for r in requests if r["id"] == request_id), None)
    if not row:
        fail(404, "Solicitação não encontrada nesta inscrição.")
    if row["status"] != "pendente":
        fail(409, "Esta solicitação já foi respondida.")
    if action and row["action"] != action:
        fail(422, "A operação não corresponde ao pedido da família.")


def public_movements(db, school_id, ids):
    """Preserva a cronologia anterior sem supor vínculo entre eventos nem expor parecer interno."""
    result = {}
    if ids:
        for e in db.scalars(select(AuditEvent).where(
            AuditEvent.school_id == school_id, AuditEvent.entity_type == Registration.__tablename__,
            AuditEvent.entity_id.in_(ids), AuditEvent.action.in_(["workshop.decision", "workshop.transferred"]),
        ).order_by(AuditEvent.created_at, AuditEvent.id)):
            status = "Troca de turma" if e.action == "workshop.transferred" else e.details.get("status")
            result.setdefault(e.entity_id, []).append(dict(at=e.created_at, status=status))
    return result
