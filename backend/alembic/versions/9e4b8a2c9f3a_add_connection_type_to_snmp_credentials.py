"""add connection_type to snmp_credentials

Revision ID: 9e4b8a2c9f3a
Revises: add_target_ip_to_snmp_credentials
Create Date: 2025-12-23 00:00:00.000000
"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "9e4b8a2c9f3a"
down_revision = "add_target_ip_to_snmp_credentials"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "snmp_credentials",
        sa.Column("connection_type", sa.String(), nullable=True),
    )

    # Mevcut kayıtlar için varsayılanı SNMP kabul et
    op.execute(
        "UPDATE snmp_credentials SET connection_type = 'SNMP' "
        "WHERE connection_type IS NULL"
    )


def downgrade() -> None:
    op.drop_column("snmp_credentials", "connection_type")


