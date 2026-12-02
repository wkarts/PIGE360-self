"""Só processa regras habilitadas explicitamente e revalida o autorizador na escola."""

from datetime import date
from fastapi import Request, HTTPException
from sqlalchemy import select, or_
from sqlalchemy.orm import Session
from . import models as m
from .access_security import bind_access
from .common import audit
from .operations_common import lock
from .operations_models import Document
from .operations import Instrument, issue
from .school_finance import Cycle, cycle


def run_due(engine, day=None):
    from .portal_access import today

    day = day or today()
    req = Request({"type": "http", "method": "POST", "path": "/worker/recorrencias", "headers": []})
    with Session(engine) as db:
        eligible = or_(
            (Document.kind == "recurrence")
            & (Document.state == "active")
            & (Document.data["automatic"].as_boolean().is_(True))
            & (Document.data["next"].as_string() <= day.isoformat()),
            (Document.kind == "cycle_instrument") & (Document.state == "pending"),
        )
        ids = list(
            db.execute(
                select(Document.school_id, Document.id)
                .where(eligible)
                .order_by(Document.updated_at)
                .limit(100)
            )
        )
    for sid, ident in ids:
        with Session(engine) as db:
            lock(db, sid)
            row = db.scalar(select(Document).where(Document.id == ident, eligible))
            if not row:
                continue
            cfg = row.data
            school = db.get(m.School, sid)
            user = db.get(m.User, cfg["author_id"])
            try:
                with db.begin_nested():
                    if not school.active or not user.active:
                        raise HTTPException(403, "Revise o autorizador da regra.")
                    bind_access(db, user, sid)
                    if row.kind == "recurrence":
                        if cfg["end"] and cfg["next"] > cfg["end"]:
                            row.state = "closed"
                        else:
                            cycle(
                                "gerar",
                                Cycle(
                                    id=row.id,
                                    key=row.id + ":" + cfg["next"],
                                    due=date.fromisoformat(cfg["next"]),
                                    reason="Recorrência habilitada pela entidade",
                                ),
                                db,
                                school,
                                user,
                                req,
                            )
                    else:
                        issue(
                            Instrument(**{k: cfg[k] for k in ("title_id", "channel", "billing_type")}),
                            db,
                            user,
                            school,
                            req,
                        )
                        row.state = "queued"
                        row.version += 1
            except HTTPException as error:
                row.state = "review"
                row.data = dict(row.data, error=str(error.detail)[:240])
                audit(db, req, user, "operations.cycle_review", row, sid, {"reason": str(error.detail)[:240]})
            db.commit()
