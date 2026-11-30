"""Organisation images stored in the media bucket.

The upload route and the logo matte share the key format and the read
path. A cleanup that trusts ``build_media_key`` then sees both.
"""

from __future__ import annotations

import os
import re
from typing import Any
from urllib.parse import urlparse
from uuid import uuid4

from app.exceptions import ValidationError
from app.services.enrichment.constants import MAX_IMAGE_BYTES


def has_transparent_pixel(image: Any) -> bool:
    """True when a pixel is transparent, not merely when an alpha band exists."""
    if "A" in image.getbands():
        low, _high = image.getchannel("A").getextrema()
        return int(low) < 255
    info = getattr(image, "info", {})
    return bool(isinstance(info, dict) and "transparency" in info)


def build_media_key(organization_id: str, file_name: str) -> str:
    """Build an S3 object key for a media file."""
    cleaned = _sanitize_media_filename(file_name)
    base, extension = os.path.splitext(cleaned)
    trimmed_base = base[:40].strip("_") or "image"
    suffix = extension.lower() if extension else ""
    unique = uuid4().hex
    return f"organizations/{organization_id}/{unique}-{trimmed_base}{suffix}"


def media_base_url() -> str:
    """Return the base URL for organisation media."""
    value = os.getenv("ORGANIZATION_MEDIA_BASE_URL", "").rstrip("/")
    if not value:
        raise RuntimeError("ORGANIZATION_MEDIA_BASE_URL is required")
    return value


def extract_media_key(media_url: str) -> str:
    """Extract an object key from a media URL."""
    base_url = media_base_url()
    parsed_url = urlparse(media_url)
    base_parsed = urlparse(base_url)
    if parsed_url.netloc != base_parsed.netloc:
        raise ValidationError(
            "media_url is not hosted in the images bucket",
            field="media_url",
        )
    key = parsed_url.path.lstrip("/")
    if not key:
        raise ValidationError(
            "media_url must include an object key",
            field="media_url",
        )
    return key


def read_hosted_bytes(url: str) -> bytes:
    """Read one hosted image, stopping at the byte cap."""
    from app.services.aws_clients import get_s3_client

    key = extract_media_key(url)
    bucket = os.getenv("ORGANIZATION_MEDIA_BUCKET", "")
    if not bucket:
        raise RuntimeError("ORGANIZATION_MEDIA_BUCKET is required")
    response = get_s3_client().get_object(Bucket=bucket, Key=key)
    length = int(response.get("ContentLength") or 0)
    return read_limited(response["Body"], length)


def read_limited(body: Any, length: int) -> bytes:
    """Stop at the image cap. Presigned uploads themselves have no size limit."""
    if length > MAX_IMAGE_BYTES:
        raise ValidationError("logo could not be read", field="logo_media_url")
    data = body.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise ValidationError("logo could not be read", field="logo_media_url")
    return bytes(data)


def _sanitize_media_filename(file_name: str) -> str:
    """Normalize user-supplied filenames."""
    trimmed = file_name.strip() or "image"
    return re.sub(r"[^A-Za-z0-9._-]", "_", trimmed)
