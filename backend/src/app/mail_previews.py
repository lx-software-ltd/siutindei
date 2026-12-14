"""Customer mail previews. Each entry calls the builder production uses.

The ticket text and the sign-in code are fictional. The role addresses
are the production ones the preview workflow allowlists.
"""

# ruff: noqa: E402
# isort: skip_file

from __future__ import annotations

import sys
from datetime import UTC, datetime
from pathlib import Path

_APP_DIR = Path(__file__).resolve().parent
_SRC_DIR = _APP_DIR.parent
for _path in (str(_SRC_DIR), str(_APP_DIR)):
    if _path not in sys.path:
        sys.path.insert(0, _path)

from mail_kit.preview import Preview

_TICKET_FROM = "no-reply@siutindei.com"
_TICKET_REPLY = "support@siutindei.com"
_SIGN_IN_FROM = "hello@siutindei.com"
_RECIPIENT = "parent@example.com"
_TICKET = "STD-1042"
_ORGANISATION = "Example Harbour"
_ORGANISATION_LONG = (
    "Example Harbour Saturday Clay Studio and the Northwind Tutors of the Outer Islands"
)
# Production passes ticket.reviewed_at.isoformat().
_REVIEWED = datetime(2026, 12, 1, 8, 15, 30, 123456, tzinfo=UTC).isoformat()
_ADMIN_NOTE = (
    "The name does not match a place we list. "
    "Please send the public name parents would recognise."
)


def previews() -> list[Preview]:
    """One file per variant. The catalogue ids are the customer list."""
    return [
        *_decisions("access_request"),
        _decision(
            "access_request",
            "decline",
            "note",
            admin_message=_ADMIN_NOTE,
        ),
        *_decisions("organization_suggestion"),
        _decision(
            "organization_suggestion",
            "approve",
            "long",
            organization_name=_ORGANISATION_LONG,
        ),
        *_decisions("organization_feedback"),
        _sign_in(),
    ]


def _decisions(ticket_type: str) -> list[Preview]:
    return [
        _decision(ticket_type, action, variant)
        for action, variant in (("approve", "approved"), ("decline", "declined"))
    ]


def _decision(
    ticket_type: str,
    action: str,
    variant: str,
    *,
    organization_name: str = _ORGANISATION,
    admin_message: str | None = None,
) -> Preview:
    from app.templates.request_decision import request_decision_mail

    message, delivery = request_decision_mail(
        ticket_id=_TICKET,
        organization_name=organization_name,
        reviewed_at=_REVIEWED,
        action=action,
        from_address=_TICKET_FROM,
        to_address=_RECIPIENT,
        reply_to=_TICKET_REPLY,
        admin_message=admin_message,
        ticket_type=ticket_type,
    )
    return Preview(variant, message, delivery)


def _sign_in() -> Preview:
    from app.templates.sign_in import preview_sign_in_mail

    message, delivery = preview_sign_in_mail(from_address=_SIGN_IN_FROM)
    return Preview("en", message, delivery)
