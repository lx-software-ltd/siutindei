"""A logo a person saves must be a PNG or WebP with a transparent pixel."""

from __future__ import annotations

from collections.abc import Callable
from io import BytesIO
from typing import Any

from app.api.admin_validators import _validate_logo_media_url
from app.exceptions import ValidationError
from app.services.enrichment.constants import MAX_IMAGE_BYTES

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


def _has_alpha(image: Any) -> bool:
    """True when a pixel is transparent, not merely when an alpha band exists."""
    if "A" in image.getbands():
        low, _high = image.getchannel("A").getextrema()
        return int(low) < 255
    info = getattr(image, "info", {})
    return bool(isinstance(info, dict) and "transparency" in info)


def _read_hosted_logo(url: str) -> bytes:
    from app.api.admin_media import _extract_media_key
    from app.api.admin_request import _require_env
    from app.services.aws_clients import get_s3_client

    try:
        key = _extract_media_key(url)
    except ValidationError as exc:
        raise ValidationError(_LOGO_MESSAGE, field="logo_media_url") from exc
    bucket = _require_env("ORGANIZATION_MEDIA_BUCKET")
    response = get_s3_client().get_object(Bucket=bucket, Key=key)
    length = int(response.get("ContentLength") or 0)
    return _read_limited(response["Body"], length)


def _read_limited(body: Any, length: int) -> bytes:
    """Stop at the image cap. Presigned uploads themselves have no size limit."""
    if length > MAX_IMAGE_BYTES:
        raise ValidationError("logo could not be read", field="logo_media_url")
    data = body.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise ValidationError("logo could not be read", field="logo_media_url")
    return bytes(data)
