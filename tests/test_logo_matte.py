"""Stored logos gain a transparent background, or stay off the tile."""

from __future__ import annotations

import importlib.util
from io import BytesIO
from pathlib import Path

from app.exceptions import ValidationError
from app.services.logo_matte import (
    MatteCounts,
    backfill_logo_mattes,
    matte_logo,
    write_png,
)
from PIL import Image
from sqlalchemy import text


def _jpeg(image: Image.Image) -> bytes:
    out = BytesIO()
    image.convert("RGB").save(out, format="JPEG")
    return out.getvalue()


def _png(image: Image.Image) -> bytes:
    out = BytesIO()
    image.save(out, format="PNG")
    return out.getvalue()


def _open(data: bytes) -> Image.Image:
    image = Image.open(BytesIO(data))
    image.load()
    return image


def test_a_transparent_png_is_left_unchanged() -> None:
    image = Image.new("RGBA", (8, 8), (10, 20, 30, 0))
    image.putpixel((3, 3), (10, 20, 30, 255))

    result = matte_logo(_png(image))

    assert result.kind == "already"
    assert result.png is None


def test_a_white_background_becomes_transparent_around_the_mark() -> None:
    image = Image.new("RGB", (24, 24), (255, 255, 255))
    for x in range(10, 14):
        for y in range(10, 14):
            image.putpixel((x, y), (180, 0, 0))

    result = matte_logo(_jpeg(image))

    assert result.kind == "cleared"
    assert result.png is not None
    cleared = _open(result.png)
    assert cleared.getpixel((0, 0))[3] == 0
    red, green, _blue, alpha = cleared.getpixel((12, 12))
    assert red > 150
    assert green < 40
    assert alpha == 255


def test_a_flat_edge_is_removed_when_the_mark_touches_one_corner() -> None:
    image = Image.new("RGB", (16, 16), (255, 255, 255))
    image.putpixel((0, 0), (0, 0, 0))

    result = matte_logo(_jpeg(image))

    assert result.kind == "cleared"
    assert result.png is not None
    cleared = _open(result.png)
    assert cleared.getpixel((0, 0))[3] == 255
    assert cleared.getpixel((15, 15))[3] == 0


def test_a_photograph_and_a_solid_colour_stay_as_they_are() -> None:
    photo = Image.new("RGB", (8, 8), (20, 40, 60))
    photo.putpixel((0, 0), (255, 0, 0))
    photo.putpixel((7, 0), (0, 255, 0))
    photo.putpixel((0, 7), (0, 0, 255))
    photo.putpixel((7, 7), (255, 255, 0))
    solid = Image.new("RGB", (8, 8), (255, 255, 255))

    assert matte_logo(_jpeg(photo)).kind == "kept"
    assert matte_logo(_jpeg(solid)).kind == "kept"
    assert matte_logo(b"not an image").kind == "kept"


def test_backfill_flags_a_transparent_logo_and_replaces_a_flat_one(
    db_session,
    sample_organization,
    sample_activity,
) -> None:
    transparent = Image.new("RGBA", (8, 8), (0, 0, 0, 0))
    transparent.putpixel((1, 1), (1, 2, 3, 255))
    flat = Image.new("RGB", (12, 12), (255, 255, 255))
    flat.putpixel((6, 6), (0, 0, 0))
    files = {
        "https://media.example/logo.png": _png(transparent),
        "https://media.example/logo.jpg": _jpeg(flat),
    }
    written: list[bytes] = []

    def read_logo(url: str) -> bytes:
        if url == "https://cdn.example/remote.jpg":
            raise ValidationError("not hosted", field="logo_media_url")
        return files[url]

    def write_logo(_org_id, png: bytes) -> str:
        written.append(png)
        return "https://media.example/logo-clear.png"

    sample_organization.media_urls = [
        "https://media.example/photo.jpg",
        "https://media.example/logo.png",
    ]
    sample_organization.logo_media_url = "https://media.example/logo.png"
    sample_organization.logo_transparent = False
    db_session.flush()

    counts = backfill_logo_mattes(
        db_session,
        read_logo=read_logo,
        write_logo=write_logo,
    )

    assert counts.marked == 1
    assert written == []
    assert sample_organization.logo_transparent is True
    assert sample_organization.logo_media_url == "https://media.example/logo.png"

    sample_organization.logo_transparent = False
    sample_organization.logo_media_url = "https://media.example/logo.jpg"
    sample_organization.media_urls = [
        "https://media.example/photo.jpg",
        "https://media.example/logo.jpg",
    ]
    sample_activity.tile_media_url = "https://media.example/logo.jpg"
    db_session.flush()

    counts = backfill_logo_mattes(
        db_session,
        read_logo=read_logo,
        write_logo=write_logo,
    )

    assert counts.cleared == 1
    assert sample_organization.logo_transparent is True
    assert sample_organization.logo_media_url == "https://media.example/logo-clear.png"
    assert sample_organization.media_urls == [
        "https://media.example/photo.jpg",
        "https://media.example/logo-clear.png",
    ]
    db_session.refresh(sample_activity)
    assert sample_activity.tile_media_url is None

    sample_organization.logo_transparent = False
    sample_organization.logo_media_url = "https://cdn.example/remote.jpg"
    sample_organization.media_urls = ["https://cdn.example/remote.jpg"]
    db_session.flush()
    counts = backfill_logo_mattes(
        db_session,
        read_logo=read_logo,
        write_logo=write_logo,
    )
    assert counts.kept == 1
    assert sample_organization.logo_transparent is False
    assert sample_organization.logo_media_url == "https://cdn.example/remote.jpg"


def test_a_broken_or_huge_image_is_kept(monkeypatch) -> None:
    assert matte_logo(b"\xff\xd8\xff").kind == "kept"
    monkeypatch.setattr("app.services.logo_matte._MAX_PIXELS", 4)
    image = Image.new("RGB", (8, 8), (255, 255, 255))
    image.putpixel((4, 4), (0, 0, 0))
    assert matte_logo(_jpeg(image)).kind == "kept"
    monkeypatch.setattr("app.services.logo_matte._MAX_PIXELS", 16_000_000)
    assert matte_logo(_jpeg(image)).kind == "cleared"


def test_a_cleared_logo_uses_the_shared_media_key(monkeypatch) -> None:
    monkeypatch.setenv("ORGANIZATION_MEDIA_BUCKET", "media")
    monkeypatch.setenv("ORGANIZATION_MEDIA_BASE_URL", "https://media.example")
    stored: dict[str, object] = {}

    class Client:
        def put_object(self, **kwargs: object) -> None:
            stored.update(kwargs)

    monkeypatch.setattr(
        "app.services.hosted_media.build_media_key",
        lambda org_id, name: f"organizations/{org_id}/fixed-{name}",
    )
    monkeypatch.setattr(
        "app.services.aws_clients.get_s3_client",
        lambda: Client(),
    )

    url = write_png("org-1", b"png")

    assert stored["Key"] == "organizations/org-1/fixed-logo.png"
    assert url == "https://media.example/organizations/org-1/fixed-logo.png"


def test_the_revision_skips_without_a_media_bucket(monkeypatch) -> None:
    monkeypatch.delenv("ORGANIZATION_MEDIA_BUCKET", raising=False)
    monkeypatch.delenv("ORGANIZATION_MEDIA_BASE_URL", raising=False)

    def refuse(*_args: object, **_kwargs: object) -> MatteCounts:
        raise AssertionError("backfill")

    monkeypatch.setattr("app.services.logo_matte.backfill_logo_mattes", refuse)
    _revision().upgrade()


def test_the_revision_uses_the_open_migration_connection(
    db_session,
    monkeypatch,
) -> None:
    monkeypatch.setenv("ORGANIZATION_MEDIA_BUCKET", "media")
    monkeypatch.setenv("ORGANIZATION_MEDIA_BASE_URL", "https://media.example")
    bind = db_session.connection()
    seen: dict[str, object] = {}

    def backfill(session, *, read_logo, write_logo) -> MatteCounts:
        seen["bind"] = session.get_bind()
        seen["read"] = read_logo.__name__
        seen["write"] = write_logo.__name__
        return MatteCounts()

    monkeypatch.setattr("app.services.logo_matte.backfill_logo_mattes", backfill)
    from alembic import op

    monkeypatch.setattr(op, "get_bind", lambda: bind)
    _revision().upgrade()
    assert seen == {
        "bind": bind,
        "read": "read_hosted_logo",
        "write": "write_png",
    }
    db_session.execute(text("SELECT 1"))


def _revision():
    path = (
        Path(__file__).resolve().parents[1]
        / "backend/db/alembic/versions/0072_logo_matte.py"
    )
    spec = importlib.util.spec_from_file_location("revision_0072_logo_matte", path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module
