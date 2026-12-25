"""Make lessons.youtube_video_id nullable so lessons can be notes-only.

Revision ID: 0004_nullable_lesson_video_id
Revises: 0003_portfolio_image_columns
Create Date: 2026-12-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0004_nullable_lesson_video_id"
down_revision: Union[str, None] = "0003_portfolio_image_columns"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column(
        "lessons",
        "youtube_video_id",
        existing_type=sa.String(length=20),
        nullable=True,
    )


def downgrade() -> None:
    op.alter_column(
        "lessons",
        "youtube_video_id",
        existing_type=sa.String(length=20),
        nullable=False,
    )
