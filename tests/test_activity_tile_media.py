"""Pinned activity photos and transparent logos."""

from __future__ import annotations

from io import BytesIO

import pytest
from app.api.activity_tile import validate_tile_media_url
from app.api.admin_resource_activity import _create_activity, _update_activity
from app.api.admin_resource_organization import _update_organization
from app.api.logo_alpha import _read_limited, require_transparent_logo
from app.api.schemas import (
    ActivitySearchResponseSchema,
    choose_card_media_urls,
    dump_search_response,
)
from app.api.search import map_row_to_result
from app.db.queries import ActivitySearchFilters, build_search_query
from app.db.repositories import ActivityRepository, OrganizationRepository
from app.exceptions import ValidationError
from app.services.enrichment.apply_media import apply_media
from app.services.enrichment.store import load_settings
from PIL import Image

PHOTO = "https://cdn.example/pool.jpg"
OTHER = "https://cdn.example/other.jpg"
LOGO = "https://cdn.example/logo.png"
NEW_LOGO = "https://cdn.example/mark.webp"


def _image(fmt: str, mode: str) -> bytes:
    if mode == "P":
        image = Image.new("P", (8, 8), 1)
    elif mode == "solid":
        image = Image.new("RGBA", (8, 8), (255, 255, 255, 255))
    elif "A" in mode:
        image = Image.new(mode, (8, 8), (255, 255, 255, 0))
    else:
        image = Image.new(mode, (8, 8), "white")
    buffer = BytesIO()
    image.save(buffer, format=fmt)
    return buffer.getvalue()


def _activity_body(org, category, **extra: object) -> dict:
    body = {
        "org_id": str(org.id),
        "category_id": str(category.id),
        "name": "Pinned class",
        "age_min": 4,
        "age_max": 8,
    }
    body.update(extra)
    return body


def test_pin_must_be_a_photo_in_the_organisations_media(
    db_session,
    sample_organization,
    sample_activity_category,
) -> None:
    sample_organization.media_urls = [LOGO, PHOTO]
    sample_organization.logo_media_url = LOGO
    db_session.flush()
    repo = ActivityRepository(db_session)

    created = _create_activity(
        repo,
        _activity_body(
            sample_organization, sample_activity_category, tile_media_url=PHOTO
        ),
    )
    assert created.tile_media_url == PHOTO

    with pytest.raises(ValidationError, match="cannot be the logo"):
        _create_activity(
            repo,
            _activity_body(
                sample_organization,
                sample_activity_category,
                name="Logo pin",
                tile_media_url=LOGO,
            ),
        )
    with pytest.raises(ValidationError, match="must match"):
        validate_tile_media_url(
            db_session,
            sample_organization.id,
            "https://cdn.example/missing.jpg",
        )


def test_null_clears_a_pin_and_omitting_it_keeps_it(
    db_session,
    sample_activity,
    sample_organization,
) -> None:
    sample_organization.media_urls = [PHOTO, LOGO]
    sample_organization.logo_media_url = LOGO
    sample_activity.tile_media_url = PHOTO
    db_session.flush()
    repo = ActivityRepository(db_session)

    _update_activity(repo, sample_activity, {"description": "Still pinned"})
    assert sample_activity.tile_media_url == PHOTO

    _update_activity(repo, sample_activity, {"tile_media_url": None})
    assert sample_activity.tile_media_url is None


def test_an_outdated_pin_is_cleared_instead_of_blocking_the_save(
    db_session,
    sample_activity,
    sample_organization,
) -> None:
    sample_organization.media_urls = [LOGO]
    sample_organization.logo_media_url = LOGO
    sample_activity.tile_media_url = PHOTO
    db_session.flush()

    _update_activity(
        ActivityRepository(db_session),
        sample_activity,
        {"description": "Still editable", "tile_media_url": PHOTO},
    )
    assert sample_activity.description == "Still editable"
    assert sample_activity.tile_media_url is None


def test_saving_a_name_leaves_pins_alone(
    db_session,
    sample_activity,
    sample_organization,
) -> None:
    sample_organization.media_urls = [PHOTO, LOGO]
    sample_organization.logo_media_url = LOGO
    sample_activity.tile_media_url = PHOTO
    db_session.flush()
    _update_organization(
        OrganizationRepository(db_session),
        sample_organization,
        {"name": "Renamed Harbour Studio"},
    )
    db_session.refresh(sample_activity)
    assert sample_activity.tile_media_url == PHOTO


def test_dropping_a_media_url_clears_pins_that_used_it(
    db_session,
    sample_activity,
    sample_organization,
) -> None:
    sample_organization.media_urls = [PHOTO, LOGO]
    sample_organization.logo_media_url = LOGO
    sample_activity.tile_media_url = PHOTO
    db_session.flush()

    _update_organization(
        OrganizationRepository(db_session),
        sample_organization,
        {"media_urls": [LOGO]},
    )
    db_session.flush()
    db_session.refresh(sample_activity)
    assert sample_activity.tile_media_url is None


def test_a_new_logo_must_be_transparent_and_an_unchanged_logo_is_kept(
    db_session,
    sample_organization,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    sample_organization.media_urls = [PHOTO, LOGO]
    sample_organization.logo_media_url = LOGO
    db_session.flush()
    seen: list[str] = []

    def record(url: str) -> None:
        seen.append(url)

    monkeypatch.setattr(
        "app.api.logo_alpha.require_transparent_logo",
        record,
    )
    repo = OrganizationRepository(db_session)
    _update_organization(
        repo,
        sample_organization,
        {"media_urls": [PHOTO, LOGO], "logo_media_url": LOGO},
        check_logo=True,
    )
    assert seen == []
    assert sample_organization.logo_transparent is False

    _update_organization(
        repo,
        sample_organization,
        {"media_urls": [PHOTO, NEW_LOGO], "logo_media_url": NEW_LOGO},
        check_logo=True,
    )
    assert seen == [NEW_LOGO]
    assert sample_organization.logo_transparent is True


def test_an_import_stores_a_jpeg_logo_without_reading_it(
    db_session,
    sample_organization,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def refuse(url: str) -> None:
        raise AssertionError(url)

    monkeypatch.setattr("app.api.logo_alpha.require_transparent_logo", refuse)
    sample_organization.media_urls = [PHOTO]
    db_session.flush()
    _update_organization(
        OrganizationRepository(db_session),
        sample_organization,
        {
            "media_urls": [PHOTO, "https://cdn.example/logo.jpg"],
            "logo_media_url": "https://cdn.example/logo.jpg",
        },
    )
    assert sample_organization.logo_media_url == "https://cdn.example/logo.jpg"
    assert sample_organization.logo_transparent is False


@pytest.mark.parametrize(
    ("fmt", "mode", "ok"),
    [
        ("PNG", "RGBA", True),
        ("PNG", "solid", False),
        ("PNG", "RGB", False),
        ("WEBP", "RGBA", True),
        ("JPEG", "RGB", False),
        ("GIF", "P", False),
    ],
)
def test_logo_bytes_need_a_transparent_png_or_webp(
    fmt: str, mode: str, ok: bool
) -> None:
    data = _image(fmt, mode)

    def read_bytes(_url: str) -> bytes:
        return data

    if ok:
        require_transparent_logo("https://cdn.example/logo", read_bytes=read_bytes)
        return
    with pytest.raises(ValidationError, match="transparent"):
        require_transparent_logo("https://cdn.example/logo", read_bytes=read_bytes)


def test_enrichment_can_still_store_a_jpeg_logo(
    db_session,
    sample_organization,
) -> None:
    settings = load_settings(db_session)
    settings.copy_media = False
    db_session.flush()
    apply_media(
        db_session,
        sample_organization,
        {"source_url": "https://cdn.example/logo.jpg", "logo": True},
        copy_image=None,
    )
    assert sample_organization.logo_media_url == "https://cdn.example/logo.jpg"


def test_enrichment_clears_a_pin_that_becomes_the_logo(
    db_session,
    sample_activity,
    sample_organization,
) -> None:
    settings = load_settings(db_session)
    settings.copy_media = False
    sample_organization.media_urls = [PHOTO]
    sample_activity.tile_media_url = PHOTO
    db_session.flush()
    apply_media(
        db_session,
        sample_organization,
        {"source_url": PHOTO, "logo": True},
        copy_image=None,
    )
    db_session.refresh(sample_activity)
    assert sample_organization.logo_media_url == PHOTO
    assert sample_activity.tile_media_url is None


def test_a_logo_read_stops_at_the_image_cap() -> None:
    class Body:
        def read(self, count: int) -> bytes:
            return b"x" * count

    with pytest.raises(ValidationError, match="could not be read"):
        _read_limited(Body(), 5_000_001)


def test_card_search_returns_the_pin_and_keeps_the_logo(
    db_session,
    sample_activity,
    sample_organization,
    sample_pricing,
    sample_schedule,
) -> None:
    sample_organization.media_urls = [LOGO, OTHER, PHOTO]
    sample_organization.logo_media_url = LOGO
    sample_activity.tile_media_url = PHOTO
    db_session.flush()

    def item(view: str) -> dict:
        row = db_session.execute(
            build_search_query(ActivitySearchFilters(limit=10))
        ).one()
        mapped = map_row_to_result(row, {}, view=view)
        dumped = dump_search_response(
            ActivitySearchResponseSchema(items=[mapped]),
            view=view,
        )
        return dumped["items"][0]

    card = item("card")
    assert card["organization"]["media_urls"] == [PHOTO]
    assert card["organization"]["logo_media_url"] == LOGO
    assert "tile_media_url" not in card["activity"]
    assert "logo_transparent" not in card["organization"]
    full = item("full")
    assert full["organization"]["media_urls"] == [LOGO, OTHER, PHOTO]
    assert full["activity"]["tile_media_url"] == PHOTO

    sample_activity.tile_media_url = None
    db_session.flush()
    assert item("card")["organization"]["media_urls"] == [OTHER]
    assert choose_card_media_urls([LOGO], LOGO, None) == []
