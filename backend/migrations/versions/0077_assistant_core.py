"""Configuração do Assistant Core e adesão por escola, desativado por padrão."""
from alembic import op
import sqlalchemy as sa

revision = '0077_assistant_core'
down_revision = '0076_educacenso_revisions'
branch_labels = depends_on = None


def upgrade():
    op.create_table('assistant_core_installation',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('origin', sa.String(255), nullable=False),
        sa.Column('mode', sa.String(12), nullable=False),
        sa.Column('encrypted_credentials', sa.Text(), nullable=False),
        sa.Column('version', sa.Integer(), nullable=False))
    op.create_table('assistant_core_schools',
        sa.Column('school_id', sa.String(36), sa.ForeignKey('schools.id'), primary_key=True),
        sa.Column('enabled', sa.Boolean(), nullable=False),
        sa.Column('version', sa.Integer(), nullable=False))


def downgrade():
    if op.get_bind().execute(sa.text('SELECT 1 FROM assistant_core_installation LIMIT 1')).first():
        raise RuntimeError('Desative o Assistant Core e preserve a configuração antes de voltar. Consulte o procedimento de rollback.')
    op.drop_table('assistant_core_schools')
    op.drop_table('assistant_core_installation')
