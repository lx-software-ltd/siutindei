"""Record when a person saved a transparent organisation logo.

Revision ID: 0071_logo_transparent
Revises: 0070_activity_tile_url

Tiles draw the logo over a photo only when this flag is true. Existing
logos stay false, so they do not cover the catalogue on deploy. The
catalog version triggers snapshot the whole row.

Seed assessment: no seed change. The column is NOT NULL with a false
default, and seed inserts name their columns, so existing rows and
seed inserts stay valid. No column is renamed or dropped, no enum
changes, and no table is added.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Union

import sqlalchemy as sa
from alembic import op

revision: str = "0071_logo_transparent"
down_revision: Union[str, None] = "0070_activity_tile_url"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add the transparent-logo flag."""
    op.add_column(
        "organizations",
        sa.Column(
            "logo_transparent",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
            comment="True after a person saves a PNG or WebP with a transparent pixel.",
        ),
    )


def downgrade() -> None:
    """Drop the flag. Logos already stored stay."""
    op.drop_column("organizations", "logo_transparent")
