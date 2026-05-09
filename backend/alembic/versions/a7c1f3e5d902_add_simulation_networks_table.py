"""add simulation_networks table

Revision ID: a7c1f3e5d902
Revises: 9e4b8a2c9f3a
Create Date: 2026-03-14

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a7c1f3e5d902"
down_revision: Union[str, Sequence[str], None] = "9e4b8a2c9f3a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "simulation_networks",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("project_id", sa.Integer(), nullable=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("network_data", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_simulation_networks_id"),
        "simulation_networks",
        ["id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_simulation_networks_user_id"),
        "simulation_networks",
        ["user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_simulation_networks_user_id"), table_name="simulation_networks")
    op.drop_index(op.f("ix_simulation_networks_id"), table_name="simulation_networks")
    op.drop_table("simulation_networks")
