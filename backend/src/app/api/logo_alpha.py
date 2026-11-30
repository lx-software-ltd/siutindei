"""A logo a person saves must be a PNG or WebP with a transparent pixel."""

from __future__ import annotations

from collections.abc import Callable
from io import BytesIO
from typing import Any

from app.api.admin_validators import _validate_logo_media_url
from app.exceptions import ValidationError
from app.services.hosted_media import (
    has_transparent_pixel as _has_alpha,
)
from app.services.hosted_media import read_hosted_bytes, read_limited

_read_limited = read_limited

_LOGO_MESSAGE = "logo must be a PNG or WebP with a transparent background"
_FORMATS = frozenset({"PNG", "WEBP"})


def assign_logo(
    entity: Any,
    raw: Any,
    media_urls: list[str],
    *,
    check_alpha: bool,
) -> None:
    """Store a logo. Only a person's new logo is read and marked transparent."""
    previous = entity.logo_media_url
    logo = store_logo(previous, raw, media_urls, check_alpha=check_alpha)
    entity.logo_media_url = logo
    if logo != previous:
        entity.logo_transparent = bool(logo) and check_alpha


def store_logo(
    previous: str | None,
    raw: Any,
    media_urls: list[str],
    *,
    check_alpha: bool = False,
) -> str | None:
    """Keep a logo that did not change. A person's new one must be transparent."""
    if raw is not None and not isinstance(raw, str):
        raise ValidationError(
            "logo_media_url must be a string",
            field="logo_media_url",
        )
    logo = _validate_logo_media_url(raw, media_urls)
    if check_alpha and logo and logo != previous:
        require_transparent_logo(logo)
    return logo


def require_transparent_logo(
    url: str,
    *,
    read_bytes: Callable[[str], bytes] | None = None,
) -> None:
    """Refuse a new logo that is not a hosted PNG or WebP with alpha."""
    loader = read_bytes or _read_hosted_logo
    try:
        data = loader(url)
    except ValidationError:
        raise
    except Exception as exc:
        raise ValidationError(
            "logo could not be read",
            field="logo_media_url",
        ) from exc
    _require_alpha(data)


def _require_alpha(data: bytes) -> None:
    from PIL import Image, UnidentifiedImageError

    try:
        with Image.open(BytesIO(data)) as image:
            image.load()
            format_name = (image.format or "").upper()
            transparent = _has_alpha(image)
    except UnidentifiedImageError as exc:
        raise ValidationError(_LOGO_MESSAGE, field="logo_media_url") from exc
    if format_name not in _FORMATS or not transparent:
        raise ValidationError(_LOGO_MESSAGE, field="logo_media_url")


def _read_hosted_logo(url: str) -> bytes:
    """Read a hosted logo. A URL outside the bucket uses the logo message."""
    try:
        return read_hosted_bytes(url)
    except ValidationError as exc:
        if exc.field == "logo_media_url":
            raise
        raise ValidationError(_LOGO_MESSAGE, field="logo_media_url") from exc
