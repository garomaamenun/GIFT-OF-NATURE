"""Add profile_image_data and profile_image_mime columns to portfolio table.

Revision ID: 0003_portfolio_image_columns
Revises: 0002_admin_must_change_creds
Create Date: 2026-12-24
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003_portfolio_image_columns"
down_revision: Union[str, None] = "0002_admin_must_change_creds"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "portfolio",
        sa.Column("profile_image_data", sa.LargeBinary(), nullable=True),
    )
    op.add_column(
        "portfolio",
        sa.Column("profile_image_mime", sa.String(length=64), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("portfolio", "profile_image_mime")
    op.drop_column("portfolio", "profile_image_data")
