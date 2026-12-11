"""Access request notice on the mail kit."""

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


def new_access_request_mail(
    *,
    ticket_id: str,
    requester_email: str,
    organization_name: str,
    request_message: str | None,
    submitted_at: str,
    from_address: str,
    to_address: str,
) -> tuple[Message, Delivery]:
    ticket = subject_value(ticket_id)
    organisation = subject_value(organization_name)
    message_text = request_message or "No message provided"
    message = Message(
        catalogue_id="std.ticket.access-request.new",
        template=Template.NOTICE,
        brand=BRAND,
        severity=Severity.INFO,
        area="Access request",
        subject=internal_subject("Siu Tin Dei", "Access request", organisation, ticket),
        job_id=ticket,
        blocks=(
            Headline(f"New access request from {organization_name}."),
            Paragraph(
                "A new organization access request has been submitted and requires your review."
            ),
            Facts(
                rows=(
                    ("Ticket ID", ticket_id),
                    ("Requester Email", requester_email),
                    ("Organization Name", organization_name),
                    ("Request Message", message_text),
                    ("Submitted At", submitted_at),
                )
            ),
            Paragraph(
                "Please review this request in the admin dashboard and take appropriate action."
            ),
        ),
    )
    delivery = kit_delivery(
        from_address=from_address,
        from_name=NOTICE_FROM_NAME,
        to_address=to_address,
    )
    return message, delivery


def render_new_request_email(
    ticket_id: str,
    requester_email: str,
    organization_name: str,
    request_message: str | None,
    submitted_at: str,
    from_address: str = _DUMMY_FROM,
    to_address: str = _DUMMY_TO,
) -> EmailContent:
    message, delivery = new_access_request_mail(
        ticket_id=ticket_id,
        requester_email=requester_email,
        organization_name=organization_name,
        request_message=request_message,
        submitted_at=submitted_at,
        from_address=from_address,
        to_address=to_address,
    )
    return render_content(message, delivery)
