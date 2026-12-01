"""Catálogo e operação de oficinas. Instalação sem dados de exemplo."""

from alembic import op
import sqlalchemy as sa

revision = "0077_workshops"
down_revision = "0076_educacenso_revisions"
branch_labels = depends_on = None


ROLES = "'admin','direction','coordination','secretary','finance','teacher','student','guardian','viewer'"


def roles(values):
    name = op.f("ck_users_valid_role")
    with op.batch_alter_table("users") as batch:
        batch.drop_constraint(name, type_="check")
        batch.create_check_constraint(name, f"role IN ({values})")


def upgrade():
    roles(ROLES + ",'instructor'")
    op.create_table(
        "workshop_catalog",
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("config", sa.JSON(), nullable=False),
        sa.Column("state", sa.String(length=20), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_workshop_catalog_school_id_schools")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_workshop_catalog")),
        sa.UniqueConstraint("school_id", "kind", "name", name=op.f("uq_workshop_catalog_school_id")),
    )
    op.create_index(op.f("ix_workshop_catalog_kind"), "workshop_catalog", ["kind"], unique=False)
    op.create_index(op.f("ix_workshop_catalog_school_id"), "workshop_catalog", ["school_id"], unique=False)
    op.create_table(
        "workshop_lessons",
        sa.Column("group_id", sa.String(length=36), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["group_id"], ["workshop_catalog.id"], name=op.f("fk_workshop_lessons_group_id_workshop_catalog")
        ),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_workshop_lessons_school_id_schools")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_workshop_lessons")),
        sa.UniqueConstraint("group_id", "day", name=op.f("uq_workshop_lessons_group_id")),
    )
    op.create_index(op.f("ix_workshop_lessons_day"), "workshop_lessons", ["day"], unique=False)
    op.create_index(op.f("ix_workshop_lessons_group_id"), "workshop_lessons", ["group_id"], unique=False)
    op.create_index(op.f("ix_workshop_lessons_school_id"), "workshop_lessons", ["school_id"], unique=False)
    op.create_table(
        "workshop_instructors",
        sa.Column("group_id", sa.String(length=36), nullable=False),
        sa.Column("person_id", sa.String(length=36), nullable=False),
        sa.Column("role", sa.String(length=16), nullable=False),
        sa.Column("starts", sa.Date(), nullable=False),
        sa.Column("ends", sa.Date(), nullable=True),
        sa.Column("author_id", sa.String(length=36), nullable=False),
        sa.Column("reason", sa.String(length=500), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["author_id"], ["users.id"], name=op.f("fk_workshop_instructors_author_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["group_id"],
            ["workshop_catalog.id"],
            name=op.f("fk_workshop_instructors_group_id_workshop_catalog"),
        ),
        sa.ForeignKeyConstraint(
            ["person_id"], ["persons.id"], name=op.f("fk_workshop_instructors_person_id_persons")
        ),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_workshop_instructors_school_id_schools")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_workshop_instructors")),
    )
    op.create_index(
        op.f("ix_workshop_instructors_group_id"), "workshop_instructors", ["group_id"], unique=False
    )
    op.create_index(
        op.f("ix_workshop_instructors_person_id"), "workshop_instructors", ["person_id"], unique=False
    )
    op.create_index(
        op.f("ix_workshop_instructors_school_id"), "workshop_instructors", ["school_id"], unique=False
    )
    op.create_table(
        "workshop_registrations",
        sa.Column("offer_id", sa.String(length=36), nullable=False),
        sa.Column("campaign_id", sa.String(length=36), nullable=True),
        sa.Column("student_id", sa.String(length=36), nullable=True),
        sa.Column("guardian_id", sa.String(length=36), nullable=True),
        sa.Column("external", sa.JSON(), nullable=True),
        sa.Column("protocol", sa.String(length=40), nullable=False),
        sa.Column("source", sa.String(length=16), nullable=False),
        sa.Column("actor_key", sa.String(length=80), nullable=False),
        sa.Column("client_key", sa.String(length=36), nullable=False),
        sa.Column("fingerprint", sa.String(length=64), nullable=False),
        sa.Column("snapshot", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("expires", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["campaign_id"],
            ["workshop_catalog.id"],
            name=op.f("fk_workshop_registrations_campaign_id_workshop_catalog"),
        ),
        sa.ForeignKeyConstraint(
            ["guardian_id"], ["persons.id"], name=op.f("fk_workshop_registrations_guardian_id_persons")
        ),
        sa.ForeignKeyConstraint(
            ["offer_id"],
            ["workshop_catalog.id"],
            name=op.f("fk_workshop_registrations_offer_id_workshop_catalog"),
        ),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_workshop_registrations_school_id_schools")
        ),
        sa.ForeignKeyConstraint(
            ["student_id"], ["students.id"], name=op.f("fk_workshop_registrations_student_id_students")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_workshop_registrations")),
        sa.UniqueConstraint(
            "school_id", "actor_key", "client_key", name=op.f("uq_workshop_registrations_school_id")
        ),
    )
    op.create_index(
        op.f("ix_workshop_registrations_school_id"), "workshop_registrations", ["school_id"], unique=False
    )
    op.create_index(
        op.f("ix_workshop_registrations_status"), "workshop_registrations", ["status"], unique=False
    )
    op.create_index(
        op.f("ix_workshop_registrations_student_id"), "workshop_registrations", ["student_id"], unique=False
    )
    op.create_table(
        "workshop_seats",
        sa.Column("registration_id", sa.String(length=36), nullable=False),
        sa.Column("lesson_id", sa.String(length=36), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["lesson_id"], ["workshop_lessons.id"], name=op.f("fk_workshop_seats_lesson_id_workshop_lessons")
        ),
        sa.ForeignKeyConstraint(
            ["registration_id"],
            ["workshop_registrations.id"],
            name=op.f("fk_workshop_seats_registration_id_workshop_registrations"),
        ),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_workshop_seats_school_id_schools")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_workshop_seats")),
        sa.UniqueConstraint("registration_id", "lesson_id", name=op.f("uq_workshop_seats_registration_id")),
    )
    op.create_index(op.f("ix_workshop_seats_lesson_id"), "workshop_seats", ["lesson_id"], unique=False)
    op.create_index(
        op.f("ix_workshop_seats_registration_id"), "workshop_seats", ["registration_id"], unique=False
    )
    op.create_index(op.f("ix_workshop_seats_school_id"), "workshop_seats", ["school_id"], unique=False)
    op.create_table(
        "workshop_attendance",
        sa.Column("lesson_id", sa.String(length=36), nullable=False),
        sa.Column("registration_id", sa.String(length=36), nullable=False),
        sa.Column("author_id", sa.String(length=36), nullable=False),
        sa.Column("mark", sa.String(length=20), nullable=False),
        sa.Column("note", sa.String(length=1000), nullable=False),
        sa.Column("arrived", sa.String(length=5), nullable=False),
        sa.Column("departed", sa.String(length=5), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["author_id"], ["users.id"], name=op.f("fk_workshop_attendance_author_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["lesson_id"],
            ["workshop_lessons.id"],
            name=op.f("fk_workshop_attendance_lesson_id_workshop_lessons"),
        ),
        sa.ForeignKeyConstraint(
            ["registration_id"],
            ["workshop_registrations.id"],
            name=op.f("fk_workshop_attendance_registration_id_workshop_registrations"),
        ),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_workshop_attendance_school_id_schools")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_workshop_attendance")),
        sa.UniqueConstraint("lesson_id", "registration_id", name=op.f("uq_workshop_attendance_lesson_id")),
    )
    op.create_index(
        op.f("ix_workshop_attendance_lesson_id"), "workshop_attendance", ["lesson_id"], unique=False
    )
    op.create_index(
        op.f("ix_workshop_attendance_school_id"), "workshop_attendance", ["school_id"], unique=False
    )
    op.create_table(
        "workshop_bills",
        sa.Column("registration_id", sa.String(length=36), nullable=False),
        sa.Column("period", sa.String(length=10), nullable=False),
        sa.Column("charge_id", sa.String(length=36), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["charge_id"], ["bank_charges.id"], name=op.f("fk_workshop_bills_charge_id_bank_charges")
        ),
        sa.ForeignKeyConstraint(
            ["registration_id"],
            ["workshop_registrations.id"],
            name=op.f("fk_workshop_bills_registration_id_workshop_registrations"),
        ),
        sa.ForeignKeyConstraint(
            ["school_id"], ["schools.id"], name=op.f("fk_workshop_bills_school_id_schools")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_workshop_bills")),
        sa.UniqueConstraint("charge_id", name=op.f("uq_workshop_bills_charge_id")),
        sa.UniqueConstraint("registration_id", "period", name=op.f("uq_workshop_bills_registration_id")),
    )
    op.create_index(
        op.f("ix_workshop_bills_registration_id"), "workshop_bills", ["registration_id"], unique=False
    )
    op.create_index(op.f("ix_workshop_bills_school_id"), "workshop_bills", ["school_id"], unique=False)


def downgrade():
    tables = (
        "workshop_bills",
        "workshop_attendance",
        "workshop_seats",
        "workshop_registrations",
        "workshop_instructors",
        "workshop_lessons",
        "workshop_catalog",
    )
    for table in tables:
        if op.get_bind().execute(sa.text(f"SELECT 1 FROM {table} LIMIT 1")).first():
            raise RuntimeError("Preserve os dados de oficinas antes de reverter.")
    for table, field in [("users", "role"), ("school_access_profiles", "base_role")]:
        if (
            op.get_bind()
            .execute(sa.text(f"SELECT 1 FROM {table} WHERE {field}='instructor' LIMIT 1"))
            .first()
        ):
            raise RuntimeError("Reatribua as contas e perfis de instrutor antes de reverter.")
    roles(ROLES)
    for table in tables:
        op.drop_table(table)
