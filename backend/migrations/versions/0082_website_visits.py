"""Horários e solicitações de visita por escola, sem alteração das publicações existentes."""
from alembic import op
import sqlalchemy as sa

revision = '0082_website_visits'
down_revision = '0081_enrollment_form_details'
branch_labels = depends_on = None


def upgrade():
    op.create_table(
        'website_visits',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('version', sa.Integer(), nullable=False),
        sa.Column('school_id', sa.String(36), sa.ForeignKey('schools.id'), nullable=False),
        sa.Column('starts_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('status', sa.String(16), nullable=False),
        sa.Column('name', sa.String(120), nullable=False),
        sa.Column('email', sa.String(254), nullable=False),
        sa.Column('phone', sa.String(13), nullable=False),
        sa.Column('stage', sa.String(100), nullable=False),
        sa.Column('consent_at', sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("status IN ('available','pending','confirmed','cancelled')", name='visit_status'),
    )
    op.create_index('ix_website_visits_school_date', 'website_visits', ['school_id', 'starts_at'])
    op.create_index('uq_website_visits_active', 'website_visits', ['school_id', 'starts_at'], unique=True,
                    postgresql_where=sa.text("status <> 'cancelled'"), sqlite_where=sa.text("status <> 'cancelled'"))


def downgrade():
    if op.get_bind().execute(sa.text('SELECT 1 FROM website_visits LIMIT 1')).first():
        raise RuntimeError('Há horários ou solicitações de visita. Preserve-os antes de reverter a migração.')
    op.drop_table('website_visits')
