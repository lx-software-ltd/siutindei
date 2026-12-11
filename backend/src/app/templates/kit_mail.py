"""Shared helpers for ticket messages on the mail kit."""

from __future__ import annotations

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
