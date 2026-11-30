"""Give logos already stored a transparent background.

Revision ID: 0072_logo_matte
Revises: 0071_logo_transparent

A file that already has a transparent pixel is flagged. A file with one
flat edge colour is stored again as a PNG and flagged. The migration
Lambda sets the media bucket; a database without that bucket is unchanged.

Seed assessment: no schema change and no seed change. Existing seed SQL
still runs. No new column, no renamed or dropped column, no new table,
and no enum or foreign key used by seed rows changes.
"""

from __future__ import annotations

import os
from collections.abc import Sequence
from typing import Union

revision: str = "0072_logo_matte"
down_revision: Union[str, None] = "0071_logo_transparent"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Matte stored logos when this process can reach the media bucket."""
    if not os.getenv("ORGANIZATION_MEDIA_BUCKET", "").strip():
        return
    if not os.getenv("ORGANIZATION_MEDIA_BASE_URL", "").strip():
        return
    from app.services.logo_matte import backfill_hosted_logos

    backfill_hosted_logos()


def downgrade() -> None:
    """Leave replaced files and flags. The previous objects stay in the bucket."""
