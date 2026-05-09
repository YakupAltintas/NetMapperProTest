"""add target_ip column to snmp_credentials

Revision ID: add_target_ip_to_snmp_credentials
Revises: 715aab83389f
Create Date: 2025-12-16
"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "add_target_ip_to_snmp_credentials"
down_revision: str | None = "715aab83389f"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Add target_ip column to snmp_credentials table."""
    op.add_column(
        "snmp_credentials",
        sa.Column("target_ip", sa.String(), nullable=True),
    )


def downgrade() -> None:
    """Remove target_ip column from snmp_credentials table."""
    op.drop_column("snmp_credentials", "target_ip")


