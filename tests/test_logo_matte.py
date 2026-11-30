"""Stored logos gain a transparent background, or stay off the tile."""

from __future__ import annotations

from io import BytesIO

from app.exceptions import ValidationError
from app.services.logo_matte import backfill_logo_mattes, matte_logo
from PIL import Image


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
