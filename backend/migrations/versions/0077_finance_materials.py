"""Financeiro escolar e materiais. Sem geração de dados operacionais."""

from alembic import op
import sqlalchemy as sa

revision = "0077_finance_materials"
down_revision = "0076_educacenso_revisions"
branch_labels = depends_on = None


def upgrade():

    op.create_table(
        "material_products",
        sa.Column("description", sa.String(length=240), nullable=False),
        sa.Column("normalized", sa.String(length=480), nullable=False),
        sa.Column("code", sa.String(length=80), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("for_sale", sa.Boolean(), nullable=False),
        sa.Column("specs", sa.JSON(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_material_products_school_id_schools")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_material_products")),
        sa.UniqueConstraint("school_id", "code", name="uq_product_code"),
        sa.UniqueConstraint("school_id", "normalized", name="uq_product_name"),
    )
    op.create_index(op.f("ix_material_products_school_id"), "material_products", ["school_id"], unique=False)
    op.create_table(
        "material_barcodes",
        sa.Column("product_id", sa.String(length=36), nullable=False),
        sa.Column("code", sa.String(length=80), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["material_products.id"],
            name=op.f("fk_material_barcodes_product_id_material_products"),
        ),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_material_barcodes_school_id_schools")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_material_barcodes")),
        sa.UniqueConstraint("school_id", "code", name=op.f("uq_material_barcodes_school_id")),
    )
    op.create_index(
        op.f("ix_material_barcodes_product_id"), "material_barcodes", ["product_id"], unique=False
    )
    op.create_index(op.f("ix_material_barcodes_school_id"), "material_barcodes", ["school_id"], unique=False)
    op.create_table(
        "school_operation_documents",
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.Column("name", sa.String(length=240), nullable=False),
        sa.Column("state", sa.String(length=24), nullable=False),
        sa.Column("origin", sa.String(length=160), nullable=True),
        sa.Column("data", sa.JSON(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_school_operation_documents_school_id_schools")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_school_operation_documents")),
        sa.UniqueConstraint(
            "school_id", "kind", "origin", name=op.f("uq_school_operation_documents_school_id")
        ),
    )
    op.create_index(
        op.f("ix_school_operation_documents_kind"), "school_operation_documents", ["kind"], unique=False
    )
    op.create_index(
        op.f("ix_school_operation_documents_school_id"),
        "school_operation_documents",
        ["school_id"],
        unique=False,
    )
    op.create_table(
        "school_operation_commands",
        sa.Column("operation", sa.String(length=64), nullable=False),
        sa.Column("key", sa.String(length=100), nullable=False),
        sa.Column("digest", sa.String(length=64), nullable=False),
        sa.Column("result", sa.JSON(), nullable=False),
        sa.Column("author_id", sa.String(length=36), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["author_id"], ["users.id"], name=op.f("fk_school_operation_commands_author_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_school_operation_commands_school_id_schools")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_school_operation_commands")),
        sa.UniqueConstraint(
            "school_id", "operation", "key", name=op.f("uq_school_operation_commands_school_id")
        ),
    )
    op.create_index(
        op.f("ix_school_operation_commands_school_id"),
        "school_operation_commands",
        ["school_id"],
        unique=False,
    )
    op.create_table(
        "school_finance_titles",
        sa.Column("charge_id", sa.String(length=36), nullable=True),
        sa.Column("document_id", sa.String(length=36), nullable=True),
        sa.Column("person_id", sa.String(length=36), nullable=True),
        sa.Column("student_id", sa.String(length=36), nullable=True),
        sa.Column("side", sa.String(length=12), nullable=False),
        sa.Column("label", sa.String(length=240), nullable=False),
        sa.Column("due", sa.Date(), nullable=False),
        sa.Column("amount", sa.BigInteger(), nullable=False),
        sa.Column("state", sa.String(length=24), nullable=False),
        sa.Column("data", sa.JSON(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["charge_id"], ["bank_charges.id"], name=op.f("fk_school_finance_titles_charge_id_bank_charges")
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["school_operation_documents.id"],
            name=op.f("fk_school_finance_titles_document_id_school_operation_documents"),
        ),
        sa.ForeignKeyConstraint(
            ["person_id"], ["persons.id"], name=op.f("fk_school_finance_titles_person_id_persons")
        ),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_school_finance_titles_school_id_schools")
        ),
        sa.ForeignKeyConstraint(
            ["student_id"], ["students.id"], name=op.f("fk_school_finance_titles_student_id_students")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_school_finance_titles")),
        sa.UniqueConstraint("charge_id", name=op.f("uq_school_finance_titles_charge_id")),
    )
    op.create_index(
        op.f("ix_school_finance_titles_document_id"), "school_finance_titles", ["document_id"], unique=False
    )
    op.create_index(op.f("ix_school_finance_titles_due"), "school_finance_titles", ["due"], unique=False)
    op.create_index(
        op.f("ix_school_finance_titles_school_id"), "school_finance_titles", ["school_id"], unique=False
    )
    op.create_index(
        op.f("ix_school_finance_titles_student_id"), "school_finance_titles", ["student_id"], unique=False
    )
    op.create_table(
        "school_cash_entries",
        sa.Column("account_id", sa.String(length=36), nullable=False),
        sa.Column("title_id", sa.String(length=36), nullable=True),
        sa.Column("reversal_id", sa.String(length=36), nullable=True),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("amount", sa.BigInteger(), nullable=False),
        sa.Column("kind", sa.String(length=24), nullable=False),
        sa.Column("reference", sa.String(length=200), nullable=False),
        sa.Column("author_id", sa.String(length=36), nullable=False),
        sa.Column("data", sa.JSON(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["account_id"],
            ["school_operation_documents.id"],
            name=op.f("fk_school_cash_entries_account_id_school_operation_documents"),
        ),
        sa.ForeignKeyConstraint(
            ["author_id"], ["users.id"], name=op.f("fk_school_cash_entries_author_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["reversal_id"],
            ["school_cash_entries.id"],
            name=op.f("fk_school_cash_entries_reversal_id_school_cash_entries"),
        ),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_school_cash_entries_school_id_schools")
        ),
        sa.ForeignKeyConstraint(
            ["title_id"],
            ["school_finance_titles.id"],
            name=op.f("fk_school_cash_entries_title_id_school_finance_titles"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_school_cash_entries")),
        sa.UniqueConstraint("reversal_id", name=op.f("uq_school_cash_entries_reversal_id")),
    )
    op.create_index(
        op.f("ix_school_cash_entries_account_id"), "school_cash_entries", ["account_id"], unique=False
    )
    op.create_index(op.f("ix_school_cash_entries_day"), "school_cash_entries", ["day"], unique=False)
    op.create_index(
        op.f("ix_school_cash_entries_school_id"), "school_cash_entries", ["school_id"], unique=False
    )
    op.create_index(
        op.f("ix_school_cash_entries_title_id"), "school_cash_entries", ["title_id"], unique=False
    )
    op.create_table(
        "school_statement_lines",
        sa.Column("account_id", sa.String(length=36), nullable=False),
        sa.Column("batch_id", sa.String(length=36), nullable=False),
        sa.Column("identity", sa.String(length=100), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("amount", sa.BigInteger(), nullable=False),
        sa.Column("memo", sa.String(length=500), nullable=False),
        sa.Column("state", sa.String(length=20), nullable=False),
        sa.Column("data", sa.JSON(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["account_id"],
            ["school_operation_documents.id"],
            name=op.f("fk_school_statement_lines_account_id_school_operation_documents"),
        ),
        sa.ForeignKeyConstraint(
            ["batch_id"],
            ["school_operation_documents.id"],
            name=op.f("fk_school_statement_lines_batch_id_school_operation_documents"),
        ),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_school_statement_lines_school_id_schools")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_school_statement_lines")),
        sa.UniqueConstraint("account_id", "identity", name=op.f("uq_school_statement_lines_account_id")),
    )
    op.create_index(
        op.f("ix_school_statement_lines_account_id"), "school_statement_lines", ["account_id"], unique=False
    )
    op.create_index(
        op.f("ix_school_statement_lines_school_id"), "school_statement_lines", ["school_id"], unique=False
    )
    op.create_table(
        "school_stock_moves",
        sa.Column("product_id", sa.String(length=36), nullable=False),
        sa.Column("location_id", sa.String(length=36), nullable=False),
        sa.Column("request_id", sa.String(length=36), nullable=True),
        sa.Column("lot", sa.String(length=100), nullable=False),
        sa.Column("delta", sa.BigInteger(), nullable=False),
        sa.Column("reserved", sa.BigInteger(), nullable=False),
        sa.Column("before", sa.BigInteger(), nullable=False),
        sa.Column("after", sa.BigInteger(), nullable=False),
        sa.Column("kind", sa.String(length=24), nullable=False),
        sa.Column("origin", sa.String(length=100), nullable=False),
        sa.Column("reversal_id", sa.String(length=36), nullable=True),
        sa.Column("author_id", sa.String(length=36), nullable=False),
        sa.Column("data", sa.JSON(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["author_id"], ["users.id"], name=op.f("fk_school_stock_moves_author_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["location_id"],
            ["school_operation_documents.id"],
            name=op.f("fk_school_stock_moves_location_id_school_operation_documents"),
        ),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["material_products.id"],
            name=op.f("fk_school_stock_moves_product_id_material_products"),
        ),
        sa.ForeignKeyConstraint(
            ["request_id"],
            ["school_operation_documents.id"],
            name=op.f("fk_school_stock_moves_request_id_school_operation_documents"),
        ),
        sa.ForeignKeyConstraint(
            ["reversal_id"],
            ["school_stock_moves.id"],
            name=op.f("fk_school_stock_moves_reversal_id_school_stock_moves"),
        ),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_school_stock_moves_school_id_schools")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_school_stock_moves")),
        sa.UniqueConstraint("reversal_id", name=op.f("uq_school_stock_moves_reversal_id")),
    )
    op.create_index(
        op.f("ix_school_stock_moves_location_id"), "school_stock_moves", ["location_id"], unique=False
    )
    op.create_index(op.f("ix_school_stock_moves_origin"), "school_stock_moves", ["origin"], unique=False)
    op.create_index(
        op.f("ix_school_stock_moves_product_id"), "school_stock_moves", ["product_id"], unique=False
    )
    op.create_index(
        op.f("ix_school_stock_moves_request_id"), "school_stock_moves", ["request_id"], unique=False
    )
    op.create_index(
        op.f("ix_school_stock_moves_school_id"), "school_stock_moves", ["school_id"], unique=False
    )
    op.create_table(
        "school_material_deliveries",
        sa.Column("list_id", sa.String(length=36), nullable=False),
        sa.Column("student_id", sa.String(length=36), nullable=False),
        sa.Column("product_id", sa.String(length=36), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("received", sa.BigInteger(), nullable=False),
        sa.Column("waived", sa.BigInteger(), nullable=False),
        sa.Column("author_id", sa.String(length=36), nullable=False),
        sa.Column("data", sa.JSON(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["author_id"], ["users.id"], name=op.f("fk_school_material_deliveries_author_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["list_id"],
            ["school_operation_documents.id"],
            name=op.f("fk_school_material_deliveries_list_id_school_operation_documents"),
        ),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["material_products.id"],
            name=op.f("fk_school_material_deliveries_product_id_material_products"),
        ),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_school_material_deliveries_school_id_schools")
        ),
        sa.ForeignKeyConstraint(
            ["student_id"], ["students.id"], name=op.f("fk_school_material_deliveries_student_id_students")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_school_material_deliveries")),
    )
    op.create_index(
        op.f("ix_school_material_deliveries_list_id"), "school_material_deliveries", ["list_id"], unique=False
    )
    op.create_index(
        op.f("ix_school_material_deliveries_school_id"),
        "school_material_deliveries",
        ["school_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_school_material_deliveries_student_id"),
        "school_material_deliveries",
        ["student_id"],
        unique=False,
    )
    op.create_table(
        "material_supplier_codes",
        sa.Column("product_id", sa.String(length=36), nullable=False),
        sa.Column("person_id", sa.String(length=36), nullable=False),
        sa.Column("code", sa.String(length=160), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["person_id"], ["persons.id"], name=op.f("fk_material_supplier_codes_person_id_persons")
        ),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["material_products.id"],
            name=op.f("fk_material_supplier_codes_product_id_material_products"),
        ),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_material_supplier_codes_school_id_schools")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_material_supplier_codes")),
        sa.UniqueConstraint(
            "school_id", "person_id", "code", name=op.f("uq_material_supplier_codes_school_id")
        ),
    )
    op.create_index(
        op.f("ix_material_supplier_codes_product_id"), "material_supplier_codes", ["product_id"], unique=False
    )
    op.create_index(
        op.f("ix_material_supplier_codes_school_id"), "material_supplier_codes", ["school_id"], unique=False
    )


def downgrade():
    tables = [
        "material_supplier_codes",
        "school_material_deliveries",
        "school_stock_moves",
        "school_statement_lines",
        "school_cash_entries",
        "school_finance_titles",
        "school_operation_commands",
        "school_operation_documents",
        "material_barcodes",
        "material_products",
    ]
    for table in tables:
        if op.get_bind().execute(sa.text(f"SELECT 1 FROM {table} LIMIT 1")).first():
            raise RuntimeError("Preserve os registros operacionais antes de reverter a migração.")
    for table in tables:
        op.drop_table(table)
