"""Ticket emails escape user values in HTML and keep subjects on one line."""

from __future__ import annotations

import pytest
from app.templates import (
    build_new_feedback_template_data,
    build_new_request_template_data,
    build_new_suggestion_template_data,
    build_request_decision_template_data,
    render_new_feedback_email,
    render_new_request_email,
    render_new_suggestion_email,
    render_request_decision_email,
)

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


def _assert_escaped(body_html: str, body_text: str, count: int) -> None:
    assert SCRIPT not in body_html
    assert ATTR_BREAK not in body_html
    assert "<img" not in body_html
    assert " & " not in body_html
    assert body_html.count(ESCAPED_PAYLOAD) == count
    assert body_text.count(PAYLOAD) == count


def test_new_request_html_escapes_user_values() -> None:
    content = render_new_request_email(
        ticket_id="R00001",
        requester_email=EVIL_EMAIL,
        organization_name=PAYLOAD,
        request_message=PAYLOAD,
        submitted_at="2026-12-11T00:00:00+00:00",
    )

    _assert_escaped(content.body_html, content.body_text, count=2)
    assert f'href="mailto:{ESCAPED_EVIL_EMAIL}"' in content.body_html
    assert EVIL_EMAIL not in content.body_html
    assert EVIL_EMAIL in content.body_text


def test_new_suggestion_html_escapes_user_values() -> None:
    content = render_new_suggestion_email(
        ticket_id="S00001",
        suggester_email=EVIL_EMAIL,
        organization_name=PAYLOAD,
        description=PAYLOAD,
        district=PAYLOAD,
        address=PAYLOAD,
        additional_notes=PAYLOAD,
        submitted_at="2026-12-11T00:00:00+00:00",
    )

    _assert_escaped(content.body_html, content.body_text, count=5)
    assert f'href="mailto:{ESCAPED_EVIL_EMAIL}"' in content.body_html


def test_new_feedback_html_escapes_user_values() -> None:
    content = render_new_feedback_email(
        ticket_id="F00001",
        submitter_email=EVIL_EMAIL,
        organization_name=PAYLOAD,
        stars=4,
        labels=[PAYLOAD],
        description=PAYLOAD,
        submitted_at="2026-12-11T00:00:00+00:00",
    )

    _assert_escaped(content.body_html, content.body_text, count=3)
    assert f'href="mailto:{ESCAPED_EVIL_EMAIL}"' in content.body_html


@pytest.mark.parametrize("action", ["approve", "reject"])
def test_request_decision_html_escapes_user_values(action: str) -> None:
    content = render_request_decision_email(
        ticket_id="R00002",
        organization_name=PAYLOAD,
        reviewed_at="2026-12-11T00:00:00+00:00",
        action=action,
        admin_message=PAYLOAD,
    )

    _assert_escaped(content.body_html, content.body_text, count=2)
    assert "<tr>" in content.body_html


def test_request_decision_template_row_escapes_admin_message() -> None:
    data = build_request_decision_template_data(
        ticket_id="R00003",
        organization_name="Example Org",
        reviewed_at="2026-12-11T00:00:00+00:00",
        action="reject",
        admin_message=PAYLOAD,
    )

    assert ESCAPED_PAYLOAD in data["admin_message_row"]
    assert SCRIPT not in data["admin_message_row"]
    assert data["admin_message_section"] == f"\nAdmin Message: {PAYLOAD}"


def test_missing_optional_values_render_defaults() -> None:
    content = render_new_suggestion_email(
        ticket_id="S00002",
        suggester_email="someone@example.com",
        organization_name="Example Org",
        description=None,
        district=None,
        address=None,
        additional_notes=None,
        submitted_at="2026-12-11T00:00:00+00:00",
    )

    assert "Not provided" in content.body_html
    assert "No additional notes" in content.body_html


NEWLINE_NAME = "Example Org\r\nBcc: victim@example.com\nX: y"


def test_new_request_subject_drops_newlines() -> None:
    content = render_new_request_email(
        ticket_id="R00004",
        requester_email="someone@example.com",
        organization_name=NEWLINE_NAME,
        request_message=None,
        submitted_at="2026-12-11T00:00:00+00:00",
    )

    assert "\r" not in content.subject
    assert "\n" not in content.subject
    assert "Example Org Bcc: victim@example.com X: y" in content.subject


def test_new_suggestion_subject_drops_newlines() -> None:
    content = render_new_suggestion_email(
        ticket_id="S00003",
        suggester_email="someone@example.com",
        organization_name=NEWLINE_NAME,
        description=None,
        district=None,
        address=None,
        additional_notes=None,
        submitted_at="2026-12-11T00:00:00+00:00",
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
        submitted_at="2026-12-11T00:00:00+00:00",
    )

    assert "\r" not in content.subject
    assert "\n" not in content.subject


def test_request_decision_subject_drops_newlines() -> None:
    content = render_request_decision_email(
        ticket_id="R00005\r\nBcc: victim@example.com",
        organization_name="Example Org",
        reviewed_at="2026-12-11T00:00:00+00:00",
        action="approve",
    )

    assert "\r" not in content.subject
    assert "\n" not in content.subject


def test_template_data_subject_values_drop_newlines() -> None:
    request = build_new_request_template_data(
        ticket_id="R00006",
        requester_email="someone@example.com",
        organization_name=NEWLINE_NAME,
        request_message=None,
        submitted_at="2026-12-11T00:00:00+00:00",
    )
    suggestion = build_new_suggestion_template_data(
        ticket_id="S00004",
        suggester_email="someone@example.com",
        organization_name=NEWLINE_NAME,
        description=None,
        district=None,
        address=None,
        additional_notes=None,
        submitted_at="2026-12-11T00:00:00+00:00",
    )
    feedback = build_new_feedback_template_data(
        ticket_id="F00003",
        submitter_email="someone@example.com",
        organization_name=NEWLINE_NAME,
        stars=None,
        labels=None,
        description=None,
        submitted_at="2026-12-11T00:00:00+00:00",
    )

    for data in (request, suggestion, feedback):
        assert "\r" not in data["organization_name"]
        assert "\n" not in data["organization_name"]
