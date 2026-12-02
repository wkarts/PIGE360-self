"""Prévias e recibos persistentes das operações assistidas."""
from alembic import op
import sqlalchemy as sa

revision = '0078_assistant_operations'
down_revision = '0077_assistant_core'
branch_labels = depends_on = None


def upgrade():
    op.create_table('assistant_core_operations',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('version', sa.Integer(), nullable=False),
        sa.Column('school_id', sa.String(36), sa.ForeignKey('schools.id'), nullable=False),
        sa.Column('user_id', sa.String(36), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('session_id', sa.String(36), nullable=False),
        sa.Column('action', sa.String(40), nullable=False),
        sa.Column('client_key', sa.String(80), nullable=False),
        sa.Column('request_hash', sa.String(64), nullable=False),
        sa.Column('preview_hash', sa.String(64), nullable=False),
        sa.Column('payload', sa.JSON(), nullable=False),
        sa.Column('preview', sa.JSON(), nullable=False),
        sa.Column('result', sa.JSON(), nullable=True),
        sa.Column('status', sa.String(16), nullable=False),
        sa.Column('expires_at', sa.Float(), nullable=False),
        sa.UniqueConstraint('school_id', 'user_id', 'client_key', name='uq_assistant_operation_key'))
    op.create_index('ix_assistant_core_operations_school_id', 'assistant_core_operations', ['school_id'])


def downgrade():
    if op.get_bind().execute(sa.text('SELECT 1 FROM assistant_core_operations LIMIT 1')).first():
        raise RuntimeError('Preserve o histórico de operações antes de reverter esta migration.')
    op.drop_table('assistant_core_operations')
