"""Dados operacionais das atividades, independentes da escrituração escolar."""

from datetime import date, datetime
from sqlalchemy import Date, DateTime, ForeignKey, JSON, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from .models import Base, Record, Scoped


class Catalog(Record, Scoped, Base):
    __tablename__ = "workshop_catalog"
    kind: Mapped[str] = mapped_column(String(20), index=True)
    name: Mapped[str] = mapped_column(String(160))
    config: Mapped[dict] = mapped_column(JSON)
    state: Mapped[str] = mapped_column(String(20), default="draft")
    __table_args__ = (UniqueConstraint("school_id", "kind", "name"),)


class Lesson(Record, Scoped, Base):
    __tablename__ = "workshop_lessons"
    group_id: Mapped[str] = mapped_column(ForeignKey("workshop_catalog.id"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    __table_args__ = (UniqueConstraint("group_id", "day"),)


class Instructor(Record, Scoped, Base):
    __tablename__ = "workshop_instructors"
    group_id: Mapped[str] = mapped_column(ForeignKey("workshop_catalog.id"), index=True)
    person_id: Mapped[str] = mapped_column(ForeignKey("persons.id"), index=True)
    role: Mapped[str] = mapped_column(String(16))
    starts: Mapped[date] = mapped_column(Date)
    ends: Mapped[date | None] = mapped_column(Date)
    author_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    reason: Mapped[str] = mapped_column(String(500))


class Registration(Record, Scoped, Base):
    __tablename__ = "workshop_registrations"
    offer_id: Mapped[str] = mapped_column(ForeignKey("workshop_catalog.id"))
    campaign_id: Mapped[str | None] = mapped_column(ForeignKey("workshop_catalog.id"))
    student_id: Mapped[str | None] = mapped_column(ForeignKey("students.id"), index=True)
    guardian_id: Mapped[str | None] = mapped_column(ForeignKey("persons.id"))
    external: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    protocol: Mapped[str] = mapped_column(String(40))
    source: Mapped[str] = mapped_column(String(16))
    actor_key: Mapped[str] = mapped_column(String(80))
    client_key: Mapped[str] = mapped_column(String(36))
    fingerprint: Mapped[str] = mapped_column(String(64))
    snapshot: Mapped[dict] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(24), index=True)
    expires: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    __table_args__ = (UniqueConstraint("school_id", "actor_key", "client_key"),)


class Seat(Record, Scoped, Base):
    __tablename__ = "workshop_seats"
    registration_id: Mapped[str] = mapped_column(ForeignKey("workshop_registrations.id"), index=True)
    lesson_id: Mapped[str] = mapped_column(ForeignKey("workshop_lessons.id"), index=True)
    __table_args__ = (UniqueConstraint("registration_id", "lesson_id"),)


class Attendance(Record, Scoped, Base):
    __tablename__ = "workshop_attendance"
    lesson_id: Mapped[str] = mapped_column(ForeignKey("workshop_lessons.id"), index=True)
    registration_id: Mapped[str] = mapped_column(ForeignKey("workshop_registrations.id"))
    author_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    mark: Mapped[str] = mapped_column(String(20))
    note: Mapped[str] = mapped_column(String(1000))
    arrived: Mapped[str] = mapped_column(String(5))
    departed: Mapped[str] = mapped_column(String(5))
    __table_args__ = (UniqueConstraint("lesson_id", "registration_id"),)


class ActivityBill(Record, Scoped, Base):
    __tablename__ = "workshop_bills"
    registration_id: Mapped[str] = mapped_column(ForeignKey("workshop_registrations.id"), index=True)
    period: Mapped[str] = mapped_column(String(10))
    charge_id: Mapped[str] = mapped_column(ForeignKey("bank_charges.id"), unique=True)
    __table_args__ = (UniqueConstraint("registration_id", "period"),)
