"""Optional photo pinned on an activity tile.

Revision ID: 0070_activity_tile_url
Revises: 0069_pricing_amount_max

``tile_media_url`` is one of the organisation's media URLs, and not
the logo. Null means the public tile uses the first other photo.
The catalog version triggers snapshot the whole row, so the column
reaches version history without a trigger change.

Seed assessment: no seed change. The column is nullable, so existing
seed activities omit it. No column is renamed or dropped, no enum
changes, and no table is added.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Union

import sqlalchemy as sa
from alembic import op

revision: str = "0070_activity_tile_url"
down_revision: Union[str, None] = "0069_pricing_amount_max"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add the optional tile photo."""
    op.add_column(
        "activities",
        sa.Column(
            "tile_media_url",
            sa.Text(),
            nullable=True,
            comment="Pinned tile photo. One of the organisation media URLs, not the logo.",
        ),
    )


def downgrade() -> None:
    """Drop the tile photo. Activities keep their other columns."""
    op.drop_column("activities", "tile_media_url")
