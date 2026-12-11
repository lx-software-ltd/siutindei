"""Ticket emails escape user values in HTML and keep subjects on one line."""

from __future__ import annotations

import pytest
from app.templates.access_request import render_new_request_email
from app.templates.feedback import render_new_feedback_email
from app.templates.request_decision import render_request_decision_email
from app.templates.suggestion import render_new_suggestion_email

SCRIPT = "<script>alert(1)</script>"
ATTR_BREAK = '"><img src=x onerror=1>'
AMP = "Tom & Jerry"
PAYLOAD = f"{SCRIPT} {ATTR_BREAK} {AMP}"
ESCAPED_PAYLOAD = (
    "&lt;script&gt;alert(1)&lt;/script&gt; "
    "&quot;&gt;&lt;img src=x onerror=1&gt; "
    "Tom &amp; Jerry"
)
EVIL_EMAIL = 'user"><img src=x onerror=1>@example.com'
ESCAPED_EVIL_EMAIL = "user&quot;&gt;&lt;img src=x onerror=1&gt;@example.com"
SENDER = "no-reply@example.com"
SUPPORT = "support@example.com"
OPS = "ops@example.com"
WHEN = "2026-12-11T00:00:00+00:00"
NEWLINE_NAME = "Example Org\r\nBcc: victim@example.com\nX: y"


def _assert_escaped(body_html: str, body_text: str) -> None:
    assert SCRIPT not in body_html
    assert ATTR_BREAK not in body_html
    assert "<img" not in body_html
    assert " & " not in body_html
    assert ESCAPED_PAYLOAD in body_html
    assert PAYLOAD in body_text


def test_new_request_html_escapes_user_values() -> None:
    content = render_new_request_email(
        ticket_id="R00001",
        requester_email=EVIL_EMAIL,
        organization_name=PAYLOAD,
        request_message=PAYLOAD,
        submitted_at=WHEN,
        from_address=SENDER,
        to_address=OPS,
    )

    _assert_escaped(content.body_html, content.body_text)
    assert ESCAPED_EVIL_EMAIL in content.body_html
    assert EVIL_EMAIL not in content.body_html
    assert EVIL_EMAIL in content.body_text
    assert SCRIPT not in content.body_html


def test_new_suggestion_html_escapes_user_values() -> None:
    content = render_new_suggestion_email(
        ticket_id="S00001",
        suggester_email=EVIL_EMAIL,
        organization_name=PAYLOAD,
        description=PAYLOAD,
        district=PAYLOAD,
        address=PAYLOAD,
        additional_notes=PAYLOAD,
        submitted_at=WHEN,
        from_address=SENDER,
        to_address=OPS,
    )

    _assert_escaped(content.body_html, content.body_text)
    assert ESCAPED_EVIL_EMAIL in content.body_html


def test_new_feedback_html_escapes_user_values() -> None:
    content = render_new_feedback_email(
        ticket_id="F00001",
        submitter_email=EVIL_EMAIL,
        organization_name=PAYLOAD,
        stars=4,
        labels=[PAYLOAD],
        description=PAYLOAD,
        submitted_at=WHEN,
        from_address=SENDER,
        to_address=OPS,
    )

    _assert_escaped(content.body_html, content.body_text)
    assert ESCAPED_EVIL_EMAIL in content.body_html


@pytest.mark.parametrize("action", ["approve", "reject"])
def test_request_decision_html_escapes_user_values(action: str) -> None:
    content = render_request_decision_email(
        ticket_id="R00002",
        organization_name=PAYLOAD,
        reviewed_at=WHEN,
        action=action,
        admin_message=PAYLOAD,
        from_address=SENDER,
        to_address="customer@example.com",
        reply_to=SUPPORT,
    )

    _assert_escaped(content.body_html, content.body_text)
    assert "Note from admin:" in content.body_text
    assert "lx-card" in content.body_html
    assert "Questions: support@example.com" in content.body_text


def test_missing_optional_values_render_defaults() -> None:
    content = render_new_suggestion_email(
        ticket_id="S00002",
        suggester_email="someone@example.com",
        organization_name="Example Org",
        description=None,
        district=None,
        address=None,
        additional_notes=None,
        submitted_at=WHEN,
        from_address=SENDER,
        to_address=OPS,
    )

    assert "Not provided" in content.body_html
    assert "No additional notes" in content.body_html


def test_new_suggestion_subject_drops_newlines() -> None:
    content = render_new_suggestion_email(
        ticket_id="S00003",
        suggester_email="someone@example.com",
        organization_name=NEWLINE_NAME,
        description=None,
        district=None,
        address=None,
        additional_notes=None,
        submitted_at=WHEN,
        from_address=SENDER,
        to_address=OPS,
    )

    assert "\r" not in content.subject
    assert "\n" not in content.subject


def test_new_feedback_subject_drops_newlines() -> None:
    content = render_new_feedback_email(
        ticket_id="F00002",
        submitter_email="someone@example.com",
        organization_name=NEWLINE_NAME,
        stars=None,
        labels=None,
        description=None,
        submitted_at=WHEN,
        from_address=SENDER,
        to_address=OPS,
    )

    assert "\r" not in content.subject
    assert "\n" not in content.subject


def test_request_decision_subject_drops_newlines() -> None:
    content = render_request_decision_email(
        ticket_id="R00005\r\nBcc: victim@example.com",
        organization_name="Example Org",
        reviewed_at=WHEN,
        action="approve",
        from_address=SENDER,
        to_address="customer@example.com",
        reply_to=SUPPORT,
    )

    assert "\r" not in content.subject
    assert "\n" not in content.subject
