"""Ticket decision mail through the mail kit."""

from __future__ import annotations

import os

from app.db.models import Ticket
from app.services.email import submit
from app.templates.request_decision import request_decision_mail
from app.utils.logging import get_logger

logger = get_logger(__name__)


def _send_ticket_decision_email(
    ticket: Ticket,
    action: str,
    admin_notes: str,
) -> None:
    """Send email notification to submitter about their ticket decision."""
    sender_email = os.getenv("SES_SENDER_EMAIL")
    if not sender_email:
        logger.warning("Email notification skipped: SES_SENDER_EMAIL not configured")
        return

    if not ticket.submitter_email or ticket.submitter_email == "unknown":
        logger.warning(
            f"Email notification skipped: No valid email for ticket {ticket.ticket_id}"
        )
        return

    reply_to = os.getenv("SUPPORT_EMAIL", "").strip() or None
    if not reply_to:
        logger.warning("Email notification skipped: SUPPORT_EMAIL not configured")
        return

    reviewed_at = ticket.reviewed_at.isoformat() if ticket.reviewed_at else "Unknown"
    try:
        message, delivery = request_decision_mail(
            ticket_id=ticket.ticket_id,
            organization_name=ticket.organization_name,
            reviewed_at=reviewed_at,
            action=action,
            admin_message=admin_notes or None,
            from_address=sender_email,
            to_address=ticket.submitter_email,
            reply_to=reply_to,
            ticket_type=ticket.ticket_type,
        )
        submit(message, delivery)
    except Exception:
        logger.error(
            '{"tag": "lx_mail_failed",'
            ' "id": "std.ticket.decision", "error": "Exception"}'
        )
