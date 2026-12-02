"""Adesão da escola separado da configuração do serviço na instalação."""
from sqlalchemy import Boolean, ForeignKey, Integer, String, Text, Float, JSON, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from .db import Base, Record


class AssistantCoreInstallation(Base):
    __tablename__ = 'assistant_core_installation'
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    origin: Mapped[str] = mapped_column(String(255))
    mode: Mapped[str] = mapped_column(String(12))
    encrypted_credentials: Mapped[str] = mapped_column(Text)
    version: Mapped[int] = mapped_column(Integer, default=1)


class AssistantCoreSchool(Base):
    __tablename__ = 'assistant_core_schools'
    school_id: Mapped[str] = mapped_column(String(36), ForeignKey('schools.id'), primary_key=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    version: Mapped[int] = mapped_column(Integer, default=1)


class AssistantCoreOperation(Record, Base):
    __tablename__ = 'assistant_core_operations'
    school_id: Mapped[str] = mapped_column(String(36), ForeignKey('schools.id'), index=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey('users.id'))
    session_id: Mapped[str] = mapped_column(String(36))
    action: Mapped[str] = mapped_column(String(40))
    client_key: Mapped[str] = mapped_column(String(80))
    request_hash: Mapped[str] = mapped_column(String(64))
    preview_hash: Mapped[str] = mapped_column(String(64))
    payload: Mapped[dict] = mapped_column(JSON)
    preview: Mapped[dict] = mapped_column(JSON)
    result: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    status: Mapped[str] = mapped_column(String(16), default='pending')
    expires_at: Mapped[float] = mapped_column(Float)
    __table_args__ = (UniqueConstraint('school_id', 'user_id', 'client_key', name='uq_assistant_operation_key'),)
