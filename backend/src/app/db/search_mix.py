"""Stable activity order for the default public search sort."""

from __future__ import annotations

import hashlib
from typing import Any
from uuid import UUID

import sqlalchemy as sa
from sqlalchemy import func


def activity_mix_key(activity_id: UUID) -> str:
    """Lowercase SHA-256 hex of the canonical activity id.

    PostgreSQL ``encode(digest(id::text, 'sha256'), 'hex')`` returns
    this same string, so a cursor built in Python continues a page
    ordered in SQL. The digest only orders rows.
    """

    return hashlib.sha256(str(activity_id).encode("ascii")).hexdigest()


def activity_mix_key_column(activity_id_column: object) -> Any:
    """SQL twin of ``activity_mix_key`` for an activity id column.

    The complete-row query uses this expression in the keyset
    comparison and in ``ORDER BY``. The incomplete query labels it
    once. There is no index; the digest is a UUID hash.
    """

    return func.encode(
        func.digest(sa.cast(activity_id_column, sa.Text), "sha256"),
        "hex",
    )
