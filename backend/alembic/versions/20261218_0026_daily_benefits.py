"""Optional employee rates and benefit distribution supplements."""
from alembic import op
import sqlalchemy as sa

revision = "20261218_0026"
down_revision = "20261014_0025"
branch_labels = None
depends_on = None


def upgrade():
    for name in ("transport_daily", "meal_daily"):
        op.add_column("employments", sa.Column(name, sa.Numeric(14, 2), nullable=True))
    for name in ("daily_extra", "total_extra"):
        op.add_column("benefit_distributions", sa.Column(name, sa.Numeric(14, 2), nullable=False, server_default="0"))


def downgrade():
    for name in ("daily_extra", "total_extra"):
        op.drop_column("benefit_distributions", name)
    for name in ("transport_daily", "meal_daily"):
        op.drop_column("employments", name)
