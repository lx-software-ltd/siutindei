"""Organization resource handlers for admin APIs."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from app.api.activity_tile import clear_stale_activity_tiles
from app.api.admin_imports_catalog import (
    MAX_SOURCE_ID_LENGTH,
    MAX_VETTING_NOTE_LENGTH,
    MAX_WEBSITE_LENGTH,
    apply_listing_status,
    parse_description_source,
    parse_org_source,
    parse_org_status,
    parse_place_id,
    parse_status_source,
)
from app.api.admin_validators import (
    MAX_DESCRIPTION_LENGTH,
    MAX_NAME_LENGTH,
    SOCIAL_FIELDS,
    _parse_media_urls,
    _validate_email,
    _validate_manager_id,
    _validate_media_urls,
    _validate_phone_fields,
    _validate_social_value,
    _validate_string_length,
    _validate_translations_map,
)
from app.api.logo_alpha import assign_logo, store_logo
from app.db.models import Organization
from app.db.repositories import OrganizationRepository
from app.exceptions import ValidationError
from app.utils import parse_datetime
from app.utils.translations import build_translation_map


def _parse_organization_contact_fields(body: dict[str, Any]) -> dict[str, Any]:
    """Parse organization contact fields."""
    phone_country_code, phone_number = _validate_phone_fields(
        body.get("phone_country_code"),
        body.get("phone_number"),
    )
    return {
        "phone_country_code": phone_country_code,
        "phone_number": phone_number,
        "email": _validate_email(body.get("email")),
        "whatsapp": _validate_social_value(body.get("whatsapp"), "whatsapp"),
        "facebook": _validate_social_value(body.get("facebook"), "facebook"),
        "instagram": _validate_social_value(body.get("instagram"), "instagram"),
        "tiktok": _validate_social_value(body.get("tiktok"), "tiktok"),
        "twitter": _validate_social_value(body.get("twitter"), "twitter"),
        "xiaohongshu": _validate_social_value(
            body.get("xiaohongshu"),
            "xiaohongshu",
        ),
        "wechat": _validate_social_value(body.get("wechat"), "wechat"),
        "website": _parse_website(body.get("website")),
    }


def _apply_organization_contact_fields(
    entity: Organization,
    body: dict[str, Any],
) -> None:
    """Apply organization contact updates."""
    if "phone_country_code" in body or "phone_number" in body:
        country_code = body.get("phone_country_code", entity.phone_country_code)
        number = body.get("phone_number", entity.phone_number)
        country_code, number = _validate_phone_fields(country_code, number)
        entity.phone_country_code = country_code
        entity.phone_number = number
    if "email" in body:
        entity.email = _validate_email(body["email"])
    for field in SOCIAL_FIELDS:
        if field in body:
            setattr(
                entity,
                field,
                _validate_social_value(body[field], field),
            )
    if "website" in body:
        entity.website = _parse_website(body.get("website"))


def _parse_website(value: Any) -> str | None:
    """Parse an optional organization website."""
    return _validate_string_length(value, "website", MAX_WEBSITE_LENGTH)


def _parse_parent_verified(value: Any) -> bool:
    """Parse the admin-only parent-verified flag."""
    if isinstance(value, bool):
        return value
    raise ValidationError("parent_verified must be a boolean", field="parent_verified")


def _parse_parent_verified_at(value: Any) -> datetime | None:
    """Parse the admin-only checked date. It may not be in the future."""
    if value is None:
        return None
    parsed: datetime | None = None
    if isinstance(value, str):
        try:
            parsed = parse_datetime(value.strip())
        except ValueError:
            parsed = None
    if parsed is None:
        raise ValidationError(
            "parent_verified_at must be an ISO 8601 date-time",
            field="parent_verified_at",
        )
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    if parsed > datetime.now(UTC):
        raise ValidationError(
            "parent_verified_at cannot be in the future",
            field="parent_verified_at",
        )
    return parsed


def _apply_parent_verified(entity: Organization, body: dict[str, Any]) -> None:
    """Set the flag and its checked date.

    Turning the flag on stamps the server time unless a date is sent.
    Sending a date while verified records a re-check. Turning the flag
    off clears the date.
    """
    was_verified = bool(entity.parent_verified)
    verified = (
        _parse_parent_verified(body["parent_verified"])
        if "parent_verified" in body
        else was_verified
    )
    checked_at = _parse_parent_verified_at(body.get("parent_verified_at"))
    if not verified:
        if checked_at is not None:
            raise ValidationError(
                "parent_verified_at needs parent_verified",
                field="parent_verified_at",
            )
        entity.parent_verified = False
        entity.parent_verified_at = None
        return
    entity.parent_verified = True
    if checked_at is not None:
        entity.parent_verified_at = checked_at
    elif not was_verified:
        entity.parent_verified_at = datetime.now(UTC)


def apply_parent_verified(entity: Organization, body: dict[str, Any]) -> None:
    """Set the parent-verified flag the way the organisation form does."""
    _apply_parent_verified(entity, body)


def _ensure_unique_organization_name(
    repo: OrganizationRepository,
    name: str,
    current_id: str | None = None,
) -> None:
    """Ensure organization name is unique (case-insensitive)."""
    existing = repo.find_by_name_case_insensitive(name)
    if existing is None:
        return
    if current_id is not None and str(existing.id) == str(current_id):
        return
    raise ValidationError("Organization name already exists", field="name")


def _update_organization_for_manager(
    repo: OrganizationRepository,
    entity: Organization,
    body: dict[str, Any],
    *,
    check_logo: bool = True,
) -> Organization:
    """Update an organization for a manager (limited fields)."""
    body.pop("parent_verified", None)
    body.pop("parent_verified_at", None)
    body.pop("source_url", None)
    body.pop("source_note", None)
    if "name" in body:
        name = _validate_string_length(
            body["name"], "name", MAX_NAME_LENGTH, required=True
        )
        if name is None:
            raise ValidationError("name is required", field="name")
        _ensure_unique_organization_name(repo, name, current_id=str(entity.id))
        entity.name = name  # type: ignore[assignment]
    if "description" in body:
        entity.description = _validate_string_length(
            body["description"], "description", MAX_DESCRIPTION_LENGTH
        )
    if "name_translations" in body:
        entity.name_translations = _validate_translations_map(
            body["name_translations"],
            "name_translations",
            MAX_NAME_LENGTH,
        )
    if "description_translations" in body:
        entity.description_translations = _validate_translations_map(
            body["description_translations"],
            "description_translations",
            MAX_DESCRIPTION_LENGTH,
        )
    _apply_organization_media(repo, entity, body, check_logo=check_logo)
    _apply_organization_contact_fields(entity, body)
    _apply_organization_listing_fields(repo, entity, body)
    return entity


def _create_organization(
    repo: OrganizationRepository,
    body: dict[str, Any],
    default_manager_id: str | None = None,
    *,
    check_logo: bool = False,
) -> Organization:
    """Create an organization."""
    name = _validate_string_length(
        body.get("name"), "name", MAX_NAME_LENGTH, required=True
    )
    if name is None:
        raise ValidationError("name is required", field="name")
    _ensure_unique_organization_name(repo, name)
    description = _validate_string_length(
        body.get("description"), "description", MAX_DESCRIPTION_LENGTH
    )
    name_translations = _validate_translations_map(
        body.get("name_translations"),
        "name_translations",
        MAX_NAME_LENGTH,
    )
    description_translations = _validate_translations_map(
        body.get("description_translations"),
        "description_translations",
        MAX_DESCRIPTION_LENGTH,
    )
    supplied_manager = body.get("manager_id")
    if supplied_manager is None or not str(supplied_manager).strip():
        manager_id = _validate_manager_id(default_manager_id, required=True)
    else:
        manager_id = _validate_manager_id(supplied_manager, required=True)
    media_urls = _parse_media_urls(body.get("media_urls"))
    if media_urls:
        media_urls = _validate_media_urls(media_urls)
    logo_media_url = store_logo(
        None,
        body.get("logo_media_url"),
        media_urls,
        check_alpha=check_logo,
    )
    contact_fields = _parse_organization_contact_fields(body)
    place_id = parse_place_id(body.get("place_id"))
    if place_id and repo.find_by_place_id(place_id) is not None:
        raise ValidationError("place_id already exists", field="place_id")
    status = parse_org_status(body.get("status")) or "operational"
    status_source = parse_status_source(body.get("status_source"))
    if status != "operational" and not status_source:
        status_source = "owner"
    status_changed_at = None
    if status != "operational":
        status_changed_at = datetime.now(UTC)

    entity = Organization(
        name=name,
        description=description,
        name_translations=name_translations,
        description_translations=description_translations,
        manager_id=manager_id,
        media_urls=media_urls,
        logo_media_url=logo_media_url,
        logo_transparent=bool(logo_media_url) and check_logo,
        place_id=place_id,
        status=status,
        status_source=status_source,
        status_changed_at=status_changed_at,
        source=parse_org_source(body.get("source")),
        source_id=_validate_string_length(
            body.get("source_id"),
            "source_id",
            MAX_SOURCE_ID_LENGTH,
        ),
        source_url=_validate_string_length(
            body.get("source_url"),
            "source_url",
            MAX_WEBSITE_LENGTH,
        ),
        source_note=_validate_string_length(
            body.get("source_note"),
            "source_note",
            MAX_VETTING_NOTE_LENGTH,
        ),
        description_source=parse_description_source(body.get("description_source")),
        review_status="pending_review",
        parent_verified=False,
        **contact_fields,
    )
    _apply_parent_verified(entity, body)
    from app.services.data_quality.names import record_imported_name

    record_imported_name(repo.session, entity, body, "organization")
    return entity


def _update_organization(
    repo: OrganizationRepository,
    entity: Organization,
    body: dict[str, Any],
    *,
    check_logo: bool = False,
) -> Organization:
    """Update an organization."""
    if "name" in body:
        name = _validate_string_length(
            body["name"], "name", MAX_NAME_LENGTH, required=True
        )
        if name is None:
            raise ValidationError("name is required", field="name")
        _ensure_unique_organization_name(repo, name, current_id=str(entity.id))
        entity.name = name  # type: ignore[assignment]
    if "description" in body:
        entity.description = _validate_string_length(
            body["description"], "description", MAX_DESCRIPTION_LENGTH
        )
    if "name_translations" in body:
        entity.name_translations = _validate_translations_map(
            body["name_translations"],
            "name_translations",
            MAX_NAME_LENGTH,
        )
    if "description_translations" in body:
        entity.description_translations = _validate_translations_map(
            body["description_translations"],
            "description_translations",
            MAX_DESCRIPTION_LENGTH,
        )
    if "manager_id" in body:
        entity.manager_id = _validate_manager_id(body["manager_id"], required=True)  # type: ignore[assignment]
    if "parent_verified" in body or "parent_verified_at" in body:
        _apply_parent_verified(entity, body)
    _apply_organization_media(repo, entity, body, check_logo=check_logo)
    _apply_organization_contact_fields(entity, body)
    _apply_organization_listing_fields(repo, entity, body)
    from app.services.data_quality.names import record_imported_name

    record_imported_name(repo.session, entity, body, "organization")
    return entity


def _apply_organization_media(
    repo: OrganizationRepository,
    entity: Organization,
    body: dict[str, Any],
    *,
    check_logo: bool,
) -> None:
    """Save media and a logo, and drop pins that those changes invalidate."""
    updated_media_urls: list[str] | None = None
    removed_media: list[str] = []
    if "media_urls" in body:
        previous_media = [str(url) for url in (entity.media_urls or []) if url]
        updated_media_urls = _parse_media_urls(body["media_urls"])
        if updated_media_urls:
            updated_media_urls = _validate_media_urls(updated_media_urls)
        entity.media_urls = updated_media_urls
        kept_media = {str(url) for url in (entity.media_urls or []) if url}
        removed_media = [url for url in previous_media if url not in kept_media]
    media_urls_for_logo = (
        updated_media_urls
        if updated_media_urls is not None
        else list(entity.media_urls or [])
    )
    if "logo_media_url" in body:
        assign_logo(
            entity,
            body.get("logo_media_url"),
            media_urls_for_logo,
            check_alpha=check_logo,
        )
    elif (
        updated_media_urls is not None
        and entity.logo_media_url
        and entity.logo_media_url not in media_urls_for_logo
    ):
        entity.logo_media_url = None
        entity.logo_transparent = False
    if "media_urls" in body or "logo_media_url" in body:
        clear_stale_activity_tiles(repo.session, entity)
    if removed_media:
        from app.services.enrichment.apply import dismiss_removed_media

        dismiss_removed_media(repo.session, entity, removed_media)


def _apply_organization_listing_fields(
    repo: OrganizationRepository,
    entity: Organization,
    body: dict[str, Any],
) -> None:
    """Apply place_id, status, and catalog source fields."""
    body.pop("reason", None)
    if "place_id" in body:
        place_id = parse_place_id(body.get("place_id"))
        if place_id:
            existing = repo.find_by_place_id(place_id)
            if existing is not None and str(existing.id) != str(entity.id):
                raise ValidationError(
                    "place_id already exists",
                    field="place_id",
                )
        entity.place_id = place_id
    if "status" in body:
        status = parse_org_status(body.get("status")) or "operational"
        source = parse_status_source(body.get("status_source")) or "owner"
        apply_listing_status(entity, status, source)
    if "source" in body:
        entity.source = parse_org_source(body.get("source"))
    if "source_id" in body:
        entity.source_id = _validate_string_length(
            body.get("source_id"),
            "source_id",
            MAX_SOURCE_ID_LENGTH,
        )
    if "source_url" in body:
        entity.source_url = _validate_string_length(
            body.get("source_url"),
            "source_url",
            MAX_WEBSITE_LENGTH,
        )
    if "source_note" in body:
        entity.source_note = _validate_string_length(
            body.get("source_note"),
            "source_note",
            MAX_VETTING_NOTE_LENGTH,
        )
    if "description_source" in body:
        entity.description_source = parse_description_source(
            body.get("description_source")
        )


def _serialize_organization(entity: Organization) -> dict[str, Any]:
    """Serialize an organization."""
    return {
        "id": str(entity.id),
        "name": entity.name,
        "description": entity.description,
        "name_translations": build_translation_map(
            entity.name, entity.name_translations
        ),
        "description_translations": build_translation_map(
            entity.description, entity.description_translations
        ),
        "manager_id": entity.manager_id,
        "phone_country_code": entity.phone_country_code,
        "phone_number": entity.phone_number,
        "email": entity.email,
        "whatsapp": entity.whatsapp,
        "facebook": entity.facebook,
        "instagram": entity.instagram,
        "tiktok": entity.tiktok,
        "twitter": entity.twitter,
        "xiaohongshu": entity.xiaohongshu,
        "wechat": entity.wechat,
        "website": entity.website,
        "media_urls": entity.media_urls or [],
        "logo_media_url": entity.logo_media_url,
        "place_id": entity.place_id,
        "status": entity.status,
        "status_changed_at": entity.status_changed_at,
        "status_source": entity.status_source,
        "source": entity.source,
        "source_id": entity.source_id,
        "source_url": entity.source_url,
        "source_note": entity.source_note,
        "description_source": entity.description_source,
        "parent_verified": bool(entity.parent_verified),
        "parent_verified_at": entity.parent_verified_at,
        "review_status": entity.review_status,
        "reviewed_at": entity.reviewed_at,
        "reviewed_by": entity.reviewed_by,
        "review_notes": entity.review_notes,
        "review_reason": entity.review_reason,
        "import_job_id": (str(entity.import_job_id) if entity.import_job_id else None),
        "last_imported_at": entity.last_imported_at,
        "created_at": entity.created_at,
        "updated_at": entity.updated_at,
        "version": entity.version,
        "media_version": entity.media_version,
    }
