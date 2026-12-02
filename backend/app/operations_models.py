"""Registros operacionais por escola. Valores financeiros em centavos, quantidades em milésimos."""

from datetime import date
from sqlalchemy import Boolean, Date, ForeignKey, BigInteger, JSON, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from .models import Base, Record, Scoped


class Product(Record, Scoped, Base):
    __tablename__ = "material_products"
    description: Mapped[str] = mapped_column(String(240))
    normalized: Mapped[str] = mapped_column(String(480))
    code: Mapped[str | None] = mapped_column(String(80))
    active: Mapped[bool] = mapped_column(Boolean)
    for_sale: Mapped[bool] = mapped_column(Boolean)
    specs: Mapped[dict] = mapped_column(JSON)
    __table_args__ = (
        UniqueConstraint("school_id", "normalized", name="uq_product_name"),
        UniqueConstraint("school_id", "code", name="uq_product_code"),
    )


class Barcode(Record, Scoped, Base):
    __tablename__ = "material_barcodes"
    product_id: Mapped[str] = mapped_column(ForeignKey("material_products.id"), index=True)
    code: Mapped[str] = mapped_column(String(80))
    __table_args__ = (UniqueConstraint("school_id", "code"),)


class Document(Record, Scoped, Base):
    """Cabeçalhos e configurações versionados; linhas e condições aceitas em snapshot."""

    __tablename__ = "school_operation_documents"
    kind: Mapped[str] = mapped_column(String(32), index=True)
    name: Mapped[str] = mapped_column(String(240))
    state: Mapped[str] = mapped_column(String(24))
    origin: Mapped[str | None] = mapped_column(String(160))
    data: Mapped[dict] = mapped_column(JSON)
    __table_args__ = (UniqueConstraint("school_id", "kind", "origin"),)


class Command(Record, Scoped, Base):
    __tablename__ = "school_operation_commands"
    operation: Mapped[str] = mapped_column(String(64))
    key: Mapped[str] = mapped_column(String(100))
    digest: Mapped[str] = mapped_column(String(64))
    result: Mapped[dict] = mapped_column(JSON)
    author_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    __table_args__ = (UniqueConstraint("school_id", "operation", "key"),)


class Title(Record, Scoped, Base):
    """Metadados complementares do recebível canônico ou obrigação a pagar."""

    __tablename__ = "school_finance_titles"
    charge_id: Mapped[str | None] = mapped_column(ForeignKey("bank_charges.id"), unique=True)
    document_id: Mapped[str | None] = mapped_column(ForeignKey("school_operation_documents.id"), index=True)
    person_id: Mapped[str | None] = mapped_column(ForeignKey("persons.id"))
    student_id: Mapped[str | None] = mapped_column(ForeignKey("students.id"), index=True)
    side: Mapped[str] = mapped_column(String(12))
    label: Mapped[str] = mapped_column(String(240))
    due: Mapped[date] = mapped_column(Date, index=True)
    amount: Mapped[int] = mapped_column(BigInteger)
    state: Mapped[str] = mapped_column(String(24))
    data: Mapped[dict] = mapped_column(JSON)


class Entry(Record, Scoped, Base):
    """Contrapartida imutável de caixa. Negativo para saída, positivo para entrada."""

    __tablename__ = "school_cash_entries"
    account_id: Mapped[str] = mapped_column(ForeignKey("school_operation_documents.id"), index=True)
    title_id: Mapped[str | None] = mapped_column(ForeignKey("school_finance_titles.id"), index=True)
    reversal_id: Mapped[str | None] = mapped_column(ForeignKey("school_cash_entries.id"), unique=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    amount: Mapped[int] = mapped_column(BigInteger)
    kind: Mapped[str] = mapped_column(String(24))
    reference: Mapped[str] = mapped_column(String(200))
    author_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    data: Mapped[dict] = mapped_column(JSON)


class StatementLine(Record, Scoped, Base):
    __tablename__ = "school_statement_lines"
    account_id: Mapped[str] = mapped_column(ForeignKey("school_operation_documents.id"), index=True)
    batch_id: Mapped[str] = mapped_column(ForeignKey("school_operation_documents.id"))
    identity: Mapped[str] = mapped_column(String(100))
    day: Mapped[date] = mapped_column(Date)
    amount: Mapped[int] = mapped_column(BigInteger)
    memo: Mapped[str] = mapped_column(String(500))
    state: Mapped[str] = mapped_column(String(20))
    data: Mapped[dict] = mapped_column(JSON)
    __table_args__ = (UniqueConstraint("account_id", "identity"),)


class StockMove(Record, Scoped, Base):
    __tablename__ = "school_stock_moves"
    product_id: Mapped[str] = mapped_column(ForeignKey("material_products.id"), index=True)
    location_id: Mapped[str] = mapped_column(ForeignKey("school_operation_documents.id"), index=True)
    request_id: Mapped[str | None] = mapped_column(ForeignKey("school_operation_documents.id"), index=True)
    lot: Mapped[str] = mapped_column(String(100))
    delta: Mapped[int] = mapped_column(BigInteger)
    reserved: Mapped[int] = mapped_column(BigInteger)
    before: Mapped[int] = mapped_column(BigInteger)
    after: Mapped[int] = mapped_column(BigInteger)
    kind: Mapped[str] = mapped_column(String(24))
    origin: Mapped[str] = mapped_column(String(100), index=True)
    reversal_id: Mapped[str | None] = mapped_column(ForeignKey("school_stock_moves.id"), unique=True)
    author_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    data: Mapped[dict] = mapped_column(JSON)


class Delivery(Record, Scoped, Base):
    __tablename__ = "school_material_deliveries"
    list_id: Mapped[str] = mapped_column(ForeignKey("school_operation_documents.id"), index=True)
    student_id: Mapped[str] = mapped_column(ForeignKey("students.id"), index=True)
    product_id: Mapped[str] = mapped_column(ForeignKey("material_products.id"))
    day: Mapped[date] = mapped_column(Date)
    received: Mapped[int] = mapped_column(BigInteger)
    waived: Mapped[int] = mapped_column(BigInteger)
    author_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    data: Mapped[dict] = mapped_column(JSON)


class SupplierCode(Record, Scoped, Base):
    __tablename__ = "material_supplier_codes"
    product_id: Mapped[str] = mapped_column(ForeignKey("material_products.id"), index=True)
    person_id: Mapped[str] = mapped_column(ForeignKey("persons.id"))
    code: Mapped[str] = mapped_column(String(160))
    __table_args__ = (UniqueConstraint("school_id", "person_id", "code"),)
