"""Passwordless Cognito custom auth helpers."""

from __future__ import annotations

import os
import secrets
import string
from dataclasses import dataclass
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from app.services.aws_clients import get_ses_client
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


@dataclass(frozen=True)
class SignInMail:
    from_address: str
    to_address: str
    subject: str
    text: str


def build_sign_in_email(
    *,
    to_address: str,
    code: str,
    from_address: str,
    login_link: str | None,
) -> SignInMail:
    """The sign-in message. This function does not read the environment or call SES."""
    lines = [
        "Use the code below to finish signing in:",
        "",
        code,
    ]
    if login_link:
        lines.extend(["", "Or tap this link to continue:", login_link])
    lines.extend(["", "If you did not request this, you can ignore this email."])
    return SignInMail(
        from_address=from_address,
        to_address=to_address,
        subject="Your Siu Tin Dei sign-in link",
        text="\n".join(lines),
    )


def preview_sign_in_email() -> SignInMail:
    """A fictional sign-in message. No code is issued and nothing is sent."""
    code = "000000"
    to_address = "parent@example.com"
    return build_sign_in_email(
        to_address=to_address,
        code=code,
        from_address="hello@example.com",
        login_link=_build_login_link("https://example.com/sign-in", to_address, code),
    )


def send_sign_in_email(email: str, code: str) -> None:
    from_address = os.getenv("SES_FROM_ADDRESS", "")
    if not from_address:
        logger.warning("SES_FROM_ADDRESS not set; skipping email send.")
        return

    message = build_sign_in_email(
        to_address=email,
        code=code,
        from_address=from_address,
        login_link=_build_login_link(os.getenv("LOGIN_LINK_BASE_URL", ""), email, code),
    )
    get_ses_client().send_email(
        Source=message.from_address,
        Destination={"ToAddresses": [message.to_address]},
        Message={
            "Subject": {"Data": message.subject, "Charset": "UTF-8"},
            "Body": {"Text": {"Data": message.text, "Charset": "UTF-8"}},
        },
    )


def build_challenge(code_length: int = 6) -> dict:
    code = _generate_code(length=code_length)
    return {"code": code}
