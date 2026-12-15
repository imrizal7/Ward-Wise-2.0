"""Add notices, grievances, and job_records tables

Revision ID: f1e2d3c4b5a6
Revises: 32b1403d23cd
Create Date: 2026-12-14 01:20:00.000000

"""
from typing import Sequence, Union

from alembic import op
from backend.app.models.registry import Base

# revision identifiers, used by Alembic.
revision: str = 'f1e2d3c4b5a6'
down_revision: Union[str, Sequence[str], None] = '32b1403d23cd'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TARGET_TABLES = [
    'job_records',
    'notice_documents',
    'extraction_results',
    'notice_drafts',
    'notice_review_decisions',
    'government_notices',
    'notice_publication_records',
    'notice_audit_events',
    'hello_sarkar_grievances',
    'grievances',
    'grievance_events',
]


def upgrade() -> None:
    bind = op.get_bind()
    for table_name in TARGET_TABLES:
        table = Base.metadata.tables.get(table_name)
        if table is not None:
            table.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    for table_name in reversed(TARGET_TABLES):
        table = Base.metadata.tables.get(table_name)
        if table is not None:
            table.drop(bind=bind, checkfirst=True)
