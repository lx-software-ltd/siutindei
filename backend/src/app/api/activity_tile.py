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
    *,
    drop_missing: bool = False,
) -> str | None:
    """A pin is empty, or one media URL that is not the logo.

    An update drops a pin that is no longer a photo in this organisation,
    so a stale value cannot block the rest of the save. Create still
    rejects that value.
    """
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
    logo = organization.logo_media_url
    if url not in media or (logo and url == logo):
        if drop_missing:
            return None
        if logo and url == logo:
            raise ValidationError(
                "tile_media_url cannot be the logo",
                field="tile_media_url",
            )
        raise ValidationError(
            "tile_media_url must match one of the organization's media",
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
    for obj in list(session.identity_map.values()):
        if isinstance(obj, Activity) and obj.org_id == organization.id:
            session.expire(obj, ["tile_media_url"])
