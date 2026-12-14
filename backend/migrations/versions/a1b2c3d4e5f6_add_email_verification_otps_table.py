"""Add email_verification_otps table and grandfather seed accounts

Revision ID: a1b2c3d4e5f6
Revises: f1e2d3c4b5a6
Create Date: 2026-12-14 20:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from backend.app.models.registry import Base

# revision identifiers, used by Alembic.
revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, Sequence[str], None] = 'f1e2d3c4b5a6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    table = Base.metadata.tables.get('email_verification_otps')
    if table is not None:
        table.create(bind=bind, checkfirst=True)

    # Grandfather all existing seed and test accounts so they are fully verified
    op.execute(
        sa.text(
            "UPDATE users SET is_verified = 1 WHERE email IN ("
            "'admin@wardwise.gov.np', 'ward4@dhulikhel.gov.np', 'ramesh@example.com', 'anjali@example.com'"
            ")"
        )
    )


def downgrade() -> None:
    bind = op.get_bind()
    table = Base.metadata.tables.get('email_verification_otps')
    if table is not None:
        table.drop(bind=bind, checkfirst=True)
