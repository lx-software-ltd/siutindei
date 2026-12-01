"""Attach one accepted enrichment image to the organization."""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.api.admin_validators import MAX_MEDIA_URLS_COUNT, _validate_url
from app.db.models.organization import Organization
from app.exceptions import ValidationError
from app.services.aws_proxy import AwsProxyError
from app.utils.logging import get_logger

logger = get_logger(__name__)

CopyImage = Any


def gallery_url(proposed: dict[str, Any]) -> str:
    """The address this picture uses on the organization."""
    stored = str(proposed.get("stored_url") or "").strip()
    if stored:
        return stored
    return str(proposed.get("source_url") or "").strip()


def detach_media(session: Session, org: Organization, url: str) -> None:
    """Take one applied picture off the organization."""
    if not url:
        return
    current = [str(item) for item in (org.media_urls or []) if item]
    urls = [item for item in current if item != url]
    changed = len(urls) != len(current)
    if changed:
        org.media_urls = urls
    if org.logo_media_url == url:
        org.logo_media_url = None
        org.logo_transparent = False
        changed = True
    if changed:
        from app.api.activity_tile import clear_stale_activity_tiles

        clear_stale_activity_tiles(session, org)


def apply_media(
    session: Session,
    org: Organization,
    proposed: dict[str, Any],
    *,
    copy_image: CopyImage | None,
) -> str:
    """Copy a website image, or attach a leaflet already in the bucket."""
    source = str(proposed.get("source_url") or "")
    if not source:
        raise ValidationError("image URL is missing", field="source_url")
    stored_leaflet = _stored_leaflet_url(str(org.id), proposed)
    if stored_leaflet:
        _append_media(org, stored_leaflet, logo=bool(proposed.get("logo")))
        return stored_leaflet
    from app.services.enrichment.store import load_settings

    settings = load_settings(session)
    if settings.copy_media:
        if copy_image is None:
            from app.services.aws_proxy import crawl_invoke

            def copy_image(image_url: str, org_id: str) -> str:
                copied = crawl_invoke(
                    {"op": "image", "url": image_url, "org_id": org_id}
                )
                return str(copied.get("url") or "")

        try:
            stored = copy_image(source, str(org.id))
        except AwsProxyError as exc:
            if exc.code != "CrawlRefused":
                logger.exception(
                    "Enrichment image was not copied",
                    extra={"code": exc.code},
                )
                raise
            raise ValidationError(
                exc.message or "image could not be copied",
                field="source_url",
            ) from exc
    else:
        stored = _validate_url(source, "media_urls")
    _append_media(org, stored, logo=bool(proposed.get("logo")))
    from app.api.activity_tile import clear_stale_activity_tiles

    clear_stale_activity_tiles(session, org)
    return stored


def _stored_leaflet_url(org_id: str, proposed: dict[str, Any]) -> str | None:
    """A leaflet file already in this organization's bucket."""
    from app.services.enrichment.leaflet_objects import publish_leaflet

    return publish_leaflet(org_id, str(proposed.get("object_key") or ""))


def _append_media(org: Organization, stored: str, *, logo: bool) -> None:
    urls = list(org.media_urls or [])
    if stored not in urls:
        if len(urls) >= MAX_MEDIA_URLS_COUNT:
            raise ValidationError("media_urls is full", field="media_urls")
        urls.append(stored)
        org.media_urls = urls
    if logo:
        org.logo_media_url = stored
