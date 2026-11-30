"""A logo a person saves must be a PNG or WebP with an alpha channel."""

from __future__ import annotations

from collections.abc import Callable
from io import BytesIO
from typing import Any

from app.api.admin_validators import _validate_logo_media_url
from app.exceptions import ValidationError

_LOGO_MESSAGE = "logo must be a PNG or WebP with a transparent background"
_FORMATS = frozenset({"PNG", "WEBP"})


def store_logo(
    previous: str | None,
    raw: Any,
    media_urls: list[str],
) -> str | None:
    """Keep a logo that did not change. A new one must be transparent."""
    if raw is not None and not isinstance(raw, str):
        raise ValidationError(
            "logo_media_url must be a string",
            field="logo_media_url",
        )
    logo = _validate_logo_media_url(raw, media_urls)
    if logo and logo != previous:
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


def _has_alpha(image: object) -> bool:
    bands = image.getbands()  # type: ignore[attr-defined]
    if "A" in bands:
        return True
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
    body = get_s3_client().get_object(Bucket=bucket, Key=key)["Body"]
    return bytes(body.read())
