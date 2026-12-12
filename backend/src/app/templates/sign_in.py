"""Passwordless sign-in mail on the mail kit."""

# ruff: noqa: E402
# isort: skip_file

from __future__ import annotations

import sys
from pathlib import Path

_APP_DIR = str(Path(__file__).resolve().parents[1])
if _APP_DIR not in sys.path:
    sys.path.insert(0, _APP_DIR)

from mail_kit.model import (
    Action,
    Code,
    Delivery,
    Headline,
    Message,
    Paragraph,
    Template,
)
from mail_kit.subjects import customer_subject

from app.templates.kit_mail import BRAND, CUSTOMER_FROM_NAME, kit_delivery

CATALOGUE_ID = "std.auth.sign-in"
SUBJECT = "Your sign-in code"
WHY = "because someone asked to sign in to Siu Tin Dei with this address"
_BODY = (
    "Use the code below to finish signing in. "
    "If you did not request this, you can ignore this email."
)
_ACTION_LABEL = "Sign in"
_PREVIEW_CODE = "000000"
_PREVIEW_RECIPIENT = "parent@example.com"
_PREVIEW_LINK = "https://example.com/sign-in"


def sign_in_mail(
    *,
    to_address: str,
    code: str,
    from_address: str,
    login_link: str | None,
) -> tuple[Message, Delivery]:
    """A customer sign-in message. An empty link omits the action."""
    blocks: list[Headline | Paragraph | Code | Action] = [
        Headline(SUBJECT),
        Paragraph(_BODY),
        Code(code),
    ]
    if login_link:
        blocks.append(Action(_ACTION_LABEL, login_link))
    message = Message(
        catalogue_id=CATALOGUE_ID,
        template=Template.ACCOUNT,
        brand=BRAND,
        subject=customer_subject(SUBJECT),
        why=WHY,
        blocks=tuple(blocks),
    )
    delivery = kit_delivery(
        from_address=from_address,
        from_name=CUSTOMER_FROM_NAME,
        to_address=to_address,
        reply_to=from_address,
    )
    return message, delivery


def preview_sign_in_mail(*, from_address: str) -> tuple[Message, Delivery]:
    """A fixture the registry can render. The caller supplies the sender.

    The link uses the same query as a real sign-in. The footer keeps the
    brand support address, so the preview matches production. The
    mail-preview workflow lists that address in allowed-addresses.
    """
    from app.auth.passwordless import _build_login_link

    return sign_in_mail(
        to_address=_PREVIEW_RECIPIENT,
        code=_PREVIEW_CODE,
        from_address=from_address,
        login_link=_build_login_link(_PREVIEW_LINK, _PREVIEW_RECIPIENT, _PREVIEW_CODE),
    )
