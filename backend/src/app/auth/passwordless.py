"""Passwordless Cognito custom auth helpers."""

from __future__ import annotations

import os
import secrets
import string
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from app.services.email import submit
from app.templates.sign_in import sign_in_mail
from app.utils.logging import get_logger

logger = get_logger(__name__)


def _build_login_link(base_url: str, email: str, code: str) -> str | None:
    if not base_url:
        return None
    parsed = urlparse(base_url)
    query = dict(parse_qsl(parsed.query))
    query.update({"email": email, "code": code})
    return urlunparse(parsed._replace(query=urlencode(query)))


def _generate_code(length: int = 6) -> str:
    # Use cryptographically secure random for OTP generation
    digits = string.digits
    return "".join(secrets.choice(digits) for _ in range(length))


def send_sign_in_email(email: str, code: str) -> None:
    """Send the passwordless sign-in mail through the mail kit.

    Skipped when SES_FROM_ADDRESS is empty. submit never raises; a refused
    send does, so the Cognito trigger fails. The error carries no address.
    """
    from_address = os.getenv("SES_FROM_ADDRESS", "")
    if not from_address:
        logger.warning("SES_FROM_ADDRESS not set; skipping email send.")
        return

    message, delivery = sign_in_mail(
        to_address=email,
        code=code,
        from_address=from_address,
        login_link=_build_login_link(os.getenv("LOGIN_LINK_BASE_URL", ""), email, code),
    )
    result = submit(message, delivery)
    if not result.ok:
        raise RuntimeError("The sign-in mail was refused")


def build_challenge(code_length: int = 6) -> dict:
    code = _generate_code(length=code_length)
    return {"code": code}
