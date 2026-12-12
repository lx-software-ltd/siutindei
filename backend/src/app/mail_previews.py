"""Customer mail previews. Each entry calls the builder production uses.

The ticket text and the sign-in code are fictional. The role addresses
are the production ones the preview workflow allowlists.
"""

# ruff: noqa: E402
# isort: skip_file

from __future__ import annotations

import sys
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
_REVIEWED = "1 Dec 2026"


def previews() -> list[Preview]:
    """One file per variant. The catalogue ids are the customer list."""
    return [
        *_decisions("access_request"),
        *_decisions("organization_suggestion"),
        *_decisions("organization_feedback"),
        _sign_in(),
    ]


def _decisions(ticket_type: str) -> list[Preview]:
    from app.templates.request_decision import request_decision_mail

    rows: list[Preview] = []
    for action, variant in (("approve", "approved"), ("decline", "declined")):
        message, delivery = request_decision_mail(
            ticket_id=_TICKET,
            organization_name=_ORGANISATION,
            reviewed_at=_REVIEWED,
            action=action,
            from_address=_TICKET_FROM,
            to_address=_RECIPIENT,
            reply_to=_TICKET_REPLY,
            ticket_type=ticket_type,
        )
        rows.append(Preview(variant, message, delivery))
    return rows


def _sign_in() -> Preview:
    from app.templates.sign_in import preview_sign_in_mail

    message, delivery = preview_sign_in_mail(from_address=_SIGN_IN_FROM)
    return Preview("en", message, delivery)
