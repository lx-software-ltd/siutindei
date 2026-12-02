"""Stable activity order for the default public search sort."""

from __future__ import annotations

import hashlib
from typing import Any
from uuid import UUID

import sqlalchemy as sa
from sqlalchemy import func


def activity_mix_key(activity_id: UUID) -> str:
    """Lowercase MD5 hex of the canonical activity id.

    PostgreSQL ``md5(id::text)`` returns this same string, so a cursor
    built in Python continues a page ordered in SQL.
    """

    return hashlib.md5(str(activity_id).encode("ascii")).hexdigest()


def activity_mix_key_column(activity_id_column: object) -> Any:
    """SQL twin of ``activity_mix_key`` for an activity id column."""

    return func.md5(sa.cast(activity_id_column, sa.Text))
