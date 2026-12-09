"""Complementos tipados da ficha de matrícula e horários dos turnos."""
from alembic import op
import sqlalchemy as sa

revision = '0081_enrollment_form_details'
down_revision = '0080_contract_reopening'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('students', sa.Column('enrollment_details', sa.JSON(), nullable=False, server_default='{}'))
    op.add_column('shifts', sa.Column('entry_time', sa.String(5), nullable=False, server_default=''))
    op.add_column('shifts', sa.Column('exit_time', sa.String(5), nullable=False, server_default=''))


def downgrade():
    connection = op.get_bind()
    students = sa.table('students', sa.column('enrollment_details', sa.JSON()))
    for details in connection.execute(sa.select(students.c.enrollment_details)).scalars():
        if any(value is not None and value != '' and value != [] for value in (details or {}).values()):
            raise RuntimeError('A ficha contém dados complementares. Preserve-os antes de reverter esta migração.')
    if connection.execute(sa.text("SELECT 1 FROM shifts WHERE entry_time <> '' OR exit_time <> '' LIMIT 1")).first():
        raise RuntimeError('Há horários de turno cadastrados. Preserve-os antes de reverter esta migração.')
    with op.batch_alter_table('students') as batch:
        batch.drop_column('enrollment_details')
    with op.batch_alter_table('shifts') as batch:
        batch.drop_column('entry_time')
        batch.drop_column('exit_time')
