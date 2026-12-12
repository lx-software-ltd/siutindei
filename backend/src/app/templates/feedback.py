"""Feedback notice on the mail kit."""

# ruff: noqa: E402
# isort: skip_file

from __future__ import annotations

import sys
from pathlib import Path

_APP_DIR = str(Path(__file__).resolve().parents[1])
if _APP_DIR not in sys.path:
    sys.path.insert(0, _APP_DIR)

from collections.abc import Iterable

from mail_kit.model import (
    Delivery,
    Facts,
    Headline,
    Message,
    Paragraph,
    Severity,
    Template,
)
from mail_kit.subjects import internal_subject

from app.templates.kit_mail import (
    BRAND,
    NOTICE_FROM_NAME,
    kit_delivery,
    render_content,
    subject_value,
)
from app.templates.types import EmailContent

_DUMMY_FROM = "no-reply@example.com"
_DUMMY_TO = "ops@example.com"


def new_feedback_mail(
    *,
    ticket_id: str,
    submitter_email: str,
    organization_name: str,
    stars: int | None,
    labels: Iterable[str] | None,
    description: str | None,
    submitted_at: str,
    from_address: str,
    to_address: str,
) -> tuple[Message, Delivery]:
    ticket = subject_value(ticket_id)
    organisation = subject_value(organization_name)
    message = Message(
        catalogue_id="std.ticket.feedback.new",
        template=Template.NOTICE,
        brand=BRAND,
        severity=Severity.INFO,
        area="Feedback",
        subject=internal_subject("Siu Tin Dei", "Feedback", organisation, ticket),
        job_id=ticket,
        blocks=(
            Headline(f"New feedback from {organization_name}."),
            Paragraph("A user has submitted feedback for an organization."),
            Facts(
                rows=(
                    ("Ticket ID", ticket_id),
                    ("Submitter Email", submitter_email),
                    ("Organization", organization_name),
                    ("Stars", str(stars) if stars is not None else "Not provided"),
                    ("Labels", _format_labels(labels)),
                    ("Description", description or "Not provided"),
                    ("Submitted At", submitted_at),
                )
            ),
            Paragraph(
                "Please review this feedback in the admin dashboard and approve or reject it."
            ),
        ),
    )
    delivery = kit_delivery(
        from_address=from_address,
        from_name=NOTICE_FROM_NAME,
        to_address=to_address,
    )
    return message, delivery


def render_new_feedback_email(
    ticket_id: str,
    submitter_email: str,
    organization_name: str,
    stars: int | None,
    labels: Iterable[str] | None,
    description: str | None,
    submitted_at: str,
    from_address: str = _DUMMY_FROM,
    to_address: str = _DUMMY_TO,
) -> EmailContent:
    message, delivery = new_feedback_mail(
        ticket_id=ticket_id,
        submitter_email=submitter_email,
        organization_name=organization_name,
        stars=stars,
        labels=labels,
        description=description,
        submitted_at=submitted_at,
        from_address=from_address,
        to_address=to_address,
    )
    return render_content(message, delivery)


def _format_labels(labels: Iterable[str] | None) -> str:
    if not labels:
        return "None"
    cleaned = [label for label in labels if label]
    return ", ".join(cleaned) if cleaned else "None"
