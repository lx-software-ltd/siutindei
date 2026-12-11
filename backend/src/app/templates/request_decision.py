"""Ticket decision mail on the mail kit."""

# ruff: noqa: E402
# isort: skip_file

from __future__ import annotations

import sys
from pathlib import Path

_APP_DIR = str(Path(__file__).resolve().parents[1])
if _APP_DIR not in sys.path:
    sys.path.insert(0, _APP_DIR)

from mail_kit.model import (
    Delivery,
    Facts,
    Headline,
    Message,
    Paragraph,
    Template,
)
from mail_kit.subjects import customer_subject

from app.templates.kit_mail import (
    BRAND,
    CUSTOMER_FROM_NAME,
    DECISION_WHY,
    kit_delivery,
    render_content,
    subject_value,
)
from app.templates.types import EmailContent

_DUMMY_FROM = "no-reply@example.com"
_DUMMY_TO = "customer@example.com"
_DUMMY_REPLY = "support@example.com"

_ACCESS = "access_request"
_SUGGESTION = "organization_suggestion"
_FEEDBACK = "organization_feedback"


def request_decision_mail(
    *,
    ticket_id: str,
    organization_name: str,
    reviewed_at: str,
    action: str,
    from_address: str,
    to_address: str,
    reply_to: str,
    admin_message: str | None = None,
    ticket_type: str = _ACCESS,
) -> tuple[Message, Delivery]:
    kind = getattr(ticket_type, "value", ticket_type)
    ticket = subject_value(ticket_id)
    approved = action == "approve"
    catalogue_id, subject, headline, paragraphs = _copy(
        kind, approved, ticket, organization_name
    )
    blocks: list[Headline | Paragraph | Facts] = [
        Headline(headline),
        *paragraphs[:1],
        Facts(
            rows=(
                ("Ticket ID", ticket_id),
                ("Organization Name", organization_name),
                ("Reviewed At", reviewed_at),
            )
        ),
        *paragraphs[1:],
    ]
    if admin_message:
        blocks.append(Paragraph(f"Note from admin: {admin_message}"))
    message = Message(
        catalogue_id=catalogue_id,
        template=Template.TRANSACTIONAL,
        brand=BRAND,
        subject=subject,
        why=DECISION_WHY,
        blocks=tuple(blocks),
    )
    delivery = kit_delivery(
        from_address=from_address,
        from_name=CUSTOMER_FROM_NAME,
        to_address=to_address,
        reply_to=reply_to,
        questions=reply_to,
    )
    return message, delivery


def render_request_decision_email(
    ticket_id: str,
    organization_name: str,
    reviewed_at: str,
    action: str,
    admin_message: str | None = None,
    from_address: str = _DUMMY_FROM,
    to_address: str = _DUMMY_TO,
    reply_to: str = _DUMMY_REPLY,
    ticket_type: str = _ACCESS,
) -> EmailContent:
    message, delivery = request_decision_mail(
        ticket_id=ticket_id,
        organization_name=organization_name,
        reviewed_at=reviewed_at,
        action=action,
        admin_message=admin_message,
        from_address=from_address,
        to_address=to_address,
        reply_to=reply_to,
        ticket_type=ticket_type,
    )
    return render_content(message, delivery)


def _copy(
    kind: str,
    approved: bool,
    ticket: str,
    organization_name: str,
) -> tuple[str, str, str, tuple[Paragraph, ...]]:
    if kind == _SUGGESTION:
        return _suggestion_copy(approved, ticket, organization_name)
    if kind == _FEEDBACK:
        return _feedback_copy(approved, ticket, organization_name)
    return _access_copy(approved, ticket)


def _access_copy(
    approved: bool, ticket: str
) -> tuple[str, str, str, tuple[Paragraph, ...]]:
    if approved:
        text = "Your access request was approved"
        status = (
            "Congratulations! Your organization access request has been approved. "
            "You can now log in to the admin system and manage your organization."
        )
    else:
        text = "Your access request was declined"
        status = (
            "We regret to inform you that your organization access request has been declined. "
            "If you believe this was a mistake, please contact support for more information."
        )
    subject = customer_subject(text, ticket)
    return (
        "std.ticket.access-request.decided",
        subject,
        f"{text} ({ticket})",
        (
            Paragraph("Your organization access request has been reviewed."),
            Paragraph(status),
        ),
    )


def _suggestion_copy(
    approved: bool, ticket: str, organization_name: str
) -> tuple[str, str, str, tuple[Paragraph, ...]]:
    if approved:
        text = "Your place suggestion was approved"
        status = (
            "Great news! Your suggestion for "
            f"'{organization_name}' has been approved "
            "and added to our platform."
        )
    else:
        text = "An update on your place suggestion"
        status = (
            f"Thank you for suggesting '{organization_name}'. "
            "Unfortunately, we were unable to add this place "
            "to our platform at this time."
        )
    subject = customer_subject(text, ticket)
    return (
        "std.ticket.suggestion.decided",
        subject,
        f"{text} ({ticket})",
        (
            Paragraph(status),
            Paragraph(
                "We appreciate your contribution and encourage "
                "you to submit other suggestions in the future!"
            ),
        ),
    )


def _feedback_copy(
    approved: bool, ticket: str, organization_name: str
) -> tuple[str, str, str, tuple[Paragraph, ...]]:
    if approved:
        text = "Your feedback was approved"
        status = (
            f"Thanks for your feedback about '{organization_name}'. "
            "It has been approved by our team."
        )
    else:
        text = "An update on your feedback"
        status = (
            "Thank you for your feedback. "
            "Unfortunately, we were unable to approve it at this time."
        )
    subject = customer_subject(text, ticket)
    return (
        "std.ticket.feedback.decided",
        subject,
        f"{text} ({ticket})",
        (
            Paragraph(status),
            Paragraph(
                "You can submit another feedback entry now that this "
                "one has been reviewed."
            ),
        ),
    )
