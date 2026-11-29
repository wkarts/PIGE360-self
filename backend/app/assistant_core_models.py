"""Adesão da escola separado da configuração do serviço na instalação."""
from sqlalchemy import Boolean, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from .db import Base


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
