"""Add thumbnail_data and thumbnail_mime columns to courses table.

Revision ID: 0005_course_thumbnail_columns
Revises: 0004_nullable_lesson_video_id
Create Date: 2026-12-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0005_course_thumbnail_columns"
down_revision: Union[str, None] = "0004_nullable_lesson_video_id"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "courses",
        sa.Column("thumbnail_data", sa.LargeBinary(), nullable=True),
    )
    op.add_column(
        "courses",
        sa.Column("thumbnail_mime", sa.String(length=64), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("courses", "thumbnail_mime")
    op.drop_column("courses", "thumbnail_data")
