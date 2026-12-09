"""Permite corrigir contratos emitidos sem apagar documentos ou assinaturas."""
from alembic import op
import sqlalchemy as sa

revision = '0080_contract_reopening'
down_revision = '0079_merge_assistant_operations'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('contract_preparation_drafts', sa.Column('issue_revision', sa.Integer(), nullable=False, server_default='1'))
    op.add_column('issued_documents', sa.Column('issue_revision', sa.Integer(), nullable=False, server_default='1'))
    op.add_column('admissions', sa.Column('contract_correction_open', sa.Boolean(), nullable=False, server_default=sa.false()))
    with op.batch_alter_table('issued_documents') as batch:
        batch.drop_constraint('uq_issued_document_template_enrollment_version', type_='unique')
        batch.create_unique_constraint('uq_issued_document_template_enrollment_issue',
            ['school_id', 'enrollment_id', 'template_id', 'template_version', 'issue_revision'])


def downgrade():
    connection = op.get_bind()
    # Verificar tudo antes de qualquer DDL, inclusive em SQLite sem DDL transacional.
    for table, condition in (
        ('issued_documents', 'issue_revision > 1'),
        ('contract_preparation_drafts', 'issue_revision > 1'),
        ('admissions', 'contract_correction_open = true'),
    ):
        if connection.execute(sa.text(f'SELECT 1 FROM {table} WHERE {condition} LIMIT 1')).first():
            raise RuntimeError('Há correções de contrato registradas. O downgrade apagaria o histórico; mantenha esta migração.')
    with op.batch_alter_table('issued_documents') as batch:
        batch.drop_constraint('uq_issued_document_template_enrollment_issue', type_='unique')
        batch.create_unique_constraint('uq_issued_document_template_enrollment_version',
            ['school_id', 'enrollment_id', 'template_id', 'template_version'])
        batch.drop_column('issue_revision')
    with op.batch_alter_table('contract_preparation_drafts') as batch:
        batch.drop_column('issue_revision')
    with op.batch_alter_table('admissions') as batch:
        batch.drop_column('contract_correction_open')
