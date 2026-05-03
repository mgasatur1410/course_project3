"""add source_result_ids to analysis_results

Revision ID: 0002
Revises: 0001
Create Date: 2026-03-20
"""
from alembic import op
import sqlalchemy as sa

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "analysis_results",
        sa.Column("source_result_ids", sa.JSON(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("analysis_results", "source_result_ids")
