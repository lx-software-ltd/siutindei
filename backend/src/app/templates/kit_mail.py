"""Shared helpers for ticket messages on the mail kit."""

# ruff: noqa: E402
# isort: skip_file

from __future__ import annotations

import sys
from pathlib import Path

_APP_DIR = str(Path(__file__).resolve().parents[1])
if _APP_DIR not in sys.path:
    sys.path.insert(0, _APP_DIR)

from mail_kit.build import build_mail
from mail_kit.model import Delivery, Message
from mail_kit.textutil import single_line

from app.services.email import mail_environment
from app.templates.types import EmailContent

BRAND = "siutindei"
NOTICE_FROM_NAME = "Siu Tin Dei Notices"
CUSTOMER_FROM_NAME = "Siu Tin Dei"
DECISION_WHY = "because you sent us a ticket"


def subject_value(value: str) -> str:
    """A subject fragment cannot carry square brackets or line breaks."""
    return single_line(value).replace("[", "(").replace("]", ")")


def kit_delivery(
    *,
    from_address: str,
    from_name: str,
    to_address: str,
    reply_to: str | None = None,
    questions: str | None = None,
) -> Delivery:
    return Delivery(
        from_address=from_address,
        from_name=from_name,
        to=(to_address,),
        environment=mail_environment(),
        reply_to=reply_to,
        questions=questions,
    )


def render_content(message: Message, delivery: Delivery) -> EmailContent:
    built = build_mail(message, delivery)
    return EmailContent(
        subject=built.subject,
        body_text=built.text,
        body_html=built.html or "",
    )
