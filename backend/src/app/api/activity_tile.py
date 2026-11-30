"""The photo pinned on an activity, chosen from the organisation's media."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.api.admin_validators import _validate_url
from app.db.models import Activity, Organization
from app.exceptions import ValidationError


def validate_tile_media_url(
    session: Session,
    org_id: UUID | str,
    raw: object,
) -> str | None:
    """A pin is empty, or one media URL that is not the logo."""
    if raw is None:
        return None
    if not isinstance(raw, str):
        raise ValidationError(
            "tile_media_url must be a string",
            field="tile_media_url",
        )
    if not raw.strip():
        return None
    url = _validate_url(raw, "tile_media_url")
    organization = session.get(Organization, org_id)
    if organization is None:
        raise ValidationError("org_id not found", field="org_id")
    media = list(organization.media_urls or [])
    if url not in media:
        raise ValidationError(
            "tile_media_url must match one of the organization's media",
            field="tile_media_url",
        )
    if organization.logo_media_url and url == organization.logo_media_url:
        raise ValidationError(
            "tile_media_url cannot be the logo",
            field="tile_media_url",
        )
    return url


def clear_stale_activity_tiles(session: Session, organization: Organization) -> None:
    """Drop pins that are gone from media or that now point at the logo."""
    allowed = [
        url
        for url in (organization.media_urls or [])
        if url and url != organization.logo_media_url
    ]
    statement = update(Activity).where(
        Activity.org_id == organization.id,
        Activity.tile_media_url.is_not(None),
    )
    if allowed:
        statement = statement.where(Activity.tile_media_url.not_in(allowed))
    session.execute(statement.values(tile_media_url=None))
