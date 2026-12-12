"""Passwordless sign-in mail on the mail kit."""

# ruff: noqa: E402
# isort: skip_file

from __future__ import annotations

import sys
from dataclasses import replace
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
IGNORE = "If you did not request this, you can ignore this email."
_ACTION_LABEL = "Sign in"
_PREVIEW_CODE = "000000"
_PREVIEW_RECIPIENT = "parent@example.com"
_PREVIEW_LINK = "https://example.com/sign-in"
_PREVIEW_QUESTIONS = "hello@example.com"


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
        Paragraph("Use the code below to finish signing in."),
        Code(code),
    ]
    if login_link:
        blocks.append(Action(_ACTION_LABEL, login_link))
    blocks.append(Paragraph(IGNORE))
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

    Questions is an example.com mailbox so the customer footer does not
    pull in the brand's real support address.
    """
    message, delivery = sign_in_mail(
        to_address=_PREVIEW_RECIPIENT,
        code=_PREVIEW_CODE,
        from_address=from_address,
        login_link=_PREVIEW_LINK,
    )
    return message, replace(delivery, questions=_PREVIEW_QUESTIONS)
