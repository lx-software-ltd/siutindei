"""Place suggestion notice on the mail kit."""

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


def new_suggestion_mail(
    *,
    ticket_id: str,
    suggester_email: str,
    organization_name: str,
    description: str | None,
    district: str | None,
    address: str | None,
    additional_notes: str | None,
    submitted_at: str,
    from_address: str,
    to_address: str,
) -> tuple[Message, Delivery]:
    ticket = subject_value(ticket_id)
    organisation = subject_value(organization_name)
    message = Message(
        catalogue_id="std.ticket.suggestion.new",
        template=Template.NOTICE,
        brand=BRAND,
        severity=Severity.INFO,
        area="Place suggestion",
        subject=internal_subject(
            "Siu Tin Dei", "Place suggestion", organisation, ticket
        ),
        job_id=ticket,
        blocks=(
            Headline(f"New place suggestion from {organization_name}."),
            Paragraph(
                "A user has suggested a new organization/place for the platform."
            ),
            Facts(
                rows=(
                    ("Ticket ID", ticket_id),
                    ("Suggester Email", suggester_email),
                    ("Organization Name", organization_name),
                    ("Description", description or "Not provided"),
                    ("District", district or "Not provided"),
                    ("Address", address or "Not provided"),
                    ("Additional Notes", additional_notes or "No additional notes"),
                    ("Submitted At", submitted_at),
                )
            ),
            Paragraph(
                "Please review this suggestion in the admin dashboard and approve or reject it."
            ),
        ),
    )
    delivery = kit_delivery(
        from_address=from_address,
        from_name=NOTICE_FROM_NAME,
        to_address=to_address,
    )
    return message, delivery


def render_new_suggestion_email(
    ticket_id: str,
    suggester_email: str,
    organization_name: str,
    description: str | None,
    district: str | None,
    address: str | None,
    additional_notes: str | None,
    submitted_at: str,
    from_address: str = _DUMMY_FROM,
    to_address: str = _DUMMY_TO,
) -> EmailContent:
    message, delivery = new_suggestion_mail(
        ticket_id=ticket_id,
        suggester_email=suggester_email,
        organization_name=organization_name,
        description=description,
        district=district,
        address=address,
        additional_notes=additional_notes,
        submitted_at=submitted_at,
        from_address=from_address,
        to_address=to_address,
    )
    return render_content(message, delivery)
