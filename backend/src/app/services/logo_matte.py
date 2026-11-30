"""Give logos already in the catalogue a transparent background.

A file that already has a transparent pixel is only flagged. A file
whose edges share one colour is stored again as a PNG with that colour
removed. Anything else is left alone, so a photograph stays off the tile.
"""

from __future__ import annotations

import os
from collections.abc import Callable
from dataclasses import dataclass
from io import BytesIO
from typing import Any, Literal

from botocore.exceptions import ClientError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.activity_tile import clear_stale_activity_tiles
from app.db.models import Organization
from app.exceptions import ValidationError
from app.services.hosted_media import has_transparent_pixel
from app.utils.logging import get_logger

logger = get_logger(__name__)

_THRESH = 48
# RGBA is 4 bytes. The migration Lambda has 1024 MB. A file under the
# 5 MB byte cap can still declare tens of millions of pixels, and the
# transpose plus the converted copy would then exceed that memory.
# 16 million pixels is about 64 MB per buffer.
_MAX_PIXELS = 16_000_000
MatteKind = Literal["already", "cleared", "kept"]
ReadLogo = Callable[[str], bytes]
WriteLogo = Callable[[str, bytes], str]


@dataclass(frozen=True)
class Matte:
    kind: MatteKind
    png: bytes | None = None


@dataclass(frozen=True)
class MatteCounts:
    marked: int = 0
    cleared: int = 0
    kept: int = 0
    failed: int = 0


def matte_logo(data: bytes) -> Matte:
    """Return a transparent PNG, or say the file is already done or unsafe."""
    from PIL import Image

    try:
        return _matte_open(data)
    except (OSError, Image.DecompressionBombError):
        logger.warning("Stored logo could not be decoded")
        return Matte("kept")


def _matte_open(data: bytes) -> Matte:
    from PIL import Image, ImageDraw, ImageOps

    previous = Image.MAX_IMAGE_PIXELS
    Image.MAX_IMAGE_PIXELS = _MAX_PIXELS
    try:
        with Image.open(BytesIO(data)) as image:
            image.load()
            if has_transparent_pixel(image):
                return Matte("already")
            rgba = ImageOps.exif_transpose(image).convert("RGBA")
    finally:
        Image.MAX_IMAGE_PIXELS = previous
    background = _edge_background(rgba)
    if background is None:
        return Matte("kept")
    width, height = rgba.size
    for point in _edge_seeds(width, height):
        pixel = rgba.getpixel(point)
        if not isinstance(pixel, tuple) or len(pixel) != 4:
            continue
        if pixel[3] == 0 or _color_diff(pixel, background) > _THRESH:
            continue
        ImageDraw.floodfill(rgba, point, (*background[:3], 0), thresh=_THRESH)
    if _opaque_pixels(rgba) == 0:
        return Matte("kept")
    out = BytesIO()
    rgba.save(out, format="PNG")
    return Matte("cleared", out.getvalue())


def backfill_logo_mattes(
    session: Session,
    *,
    read_logo: ReadLogo,
    write_logo: WriteLogo,
) -> MatteCounts:
    """Mark or replace each stored logo that is not yet transparent."""
    org_ids = list(
        session.scalars(
            select(Organization.id)
            .where(
                Organization.logo_media_url.is_not(None),
                Organization.logo_media_url != "",
                Organization.logo_transparent.is_(False),
            )
            .order_by(Organization.id)
        )
    )
    logger.info("Matting stored logos", extra={"logos": len(org_ids)})
    marked = cleared = kept = failed = 0
    for org_id in org_ids:
        outcome = _matte_one(session, org_id, read_logo, write_logo)
        if outcome == "marked":
            marked += 1
        elif outcome == "cleared":
            cleared += 1
        elif outcome == "kept":
            kept += 1
        else:
            failed += 1
        session.commit()
    counts = MatteCounts(marked, cleared, kept, failed)
    logger.info(
        "Stored logos matted",
        extra={
            "marked": counts.marked,
            "cleared": counts.cleared,
            "kept": counts.kept,
            "failed": counts.failed,
        },
    )
    return counts


def _matte_one(
    session: Session,
    org_id: str,
    read_logo: ReadLogo,
    write_logo: WriteLogo,
) -> str:
    org = session.get(Organization, org_id)
    if org is None or not org.logo_media_url or org.logo_transparent:
        return "kept"
    try:
        data = read_logo(org.logo_media_url)
    except ValidationError:
        return "kept"
    except ClientError as exc:
        if _denied(exc):
            raise
        logger.warning(
            "Stored logo could not be read",
            extra={"org_id": str(org_id)},
        )
        return "failed"
    result = matte_logo(data)
    if result.kind == "already":
        org.logo_transparent = True
        return "marked"
    if result.kind != "cleared" or not result.png:
        return "kept"
    try:
        stored = write_logo(org.id, result.png)
    except ClientError as exc:
        if _denied(exc):
            raise
        logger.warning(
            "Stored logo could not be replaced",
            extra={"org_id": str(org_id)},
        )
        return "failed"
    previous = org.logo_media_url
    org.media_urls = _swap_logo(list(org.media_urls or []), previous, stored)
    org.logo_media_url = stored
    org.logo_transparent = True
    clear_stale_activity_tiles(session, org)
    return "cleared"


def _swap_logo(urls: list[str], previous: str, stored: str) -> list[str]:
    swapped = [stored if url == previous else url for url in urls]
    if stored not in swapped:
        swapped.append(stored)
    seen: set[str] = set()
    unique: list[str] = []
    for url in swapped:
        if url in seen:
            continue
        seen.add(url)
        unique.append(url)
    return unique


def _edge_background(image: Any) -> tuple[int, int, int, int] | None:
    width, height = image.size
    if width < 1 or height < 1:
        return None
    colours: list[tuple[int, int, int, int]] = []
    for point in _corner_points(width, height):
        pixel = image.getpixel(point)
        if not isinstance(pixel, tuple) or len(pixel) != 4:
            return None
        colours.append((int(pixel[0]), int(pixel[1]), int(pixel[2]), int(pixel[3])))
    best: tuple[int, int, int, int] | None = None
    best_count = 0
    for candidate in colours:
        count = sum(1 for other in colours if _color_diff(candidate, other) <= _THRESH)
        if count > best_count:
            best = candidate
            best_count = count
    if best is None or best_count < 3:
        return None
    return best


def _corner_points(width: int, height: int) -> tuple[tuple[int, int], ...]:
    return (
        (0, 0),
        (width - 1, 0),
        (0, height - 1),
        (width - 1, height - 1),
    )


def _edge_seeds(width: int, height: int) -> tuple[tuple[int, int], ...]:
    mid_x = width // 2
    mid_y = height // 2
    return _corner_points(width, height) + (
        (mid_x, 0),
        (mid_x, height - 1),
        (0, mid_y),
        (width - 1, mid_y),
    )


def _color_diff(
    first: tuple[int, ...],
    second: tuple[int, ...],
) -> int:
    return sum(abs(int(first[index]) - int(second[index])) for index in range(4))


def _opaque_pixels(image: Any) -> int:
    histogram = image.getchannel("A").histogram()
    return sum(histogram[17:])


def _denied(exc: ClientError) -> bool:
    code = str(exc.response.get("Error", {}).get("Code", ""))
    return code in {"AccessDenied", "403", "Unauthorized"}


def read_hosted_logo(url: str) -> bytes:
    """Read one stored logo from the media bucket."""
    from app.services.hosted_media import read_hosted_bytes

    return read_hosted_bytes(url)


def write_png(org_id: str, png: bytes) -> str:
    """Store a cleared logo under the shared media key format."""
    from app.services.aws_clients import get_s3_client
    from app.services.hosted_media import build_media_key, media_base_url

    bucket = os.environ["ORGANIZATION_MEDIA_BUCKET"]
    key = build_media_key(org_id, "logo.png")
    get_s3_client().put_object(
        Bucket=bucket,
        Key=key,
        Body=png,
        ContentType="image/png",
    )
    return f"{media_base_url()}/{key}"
