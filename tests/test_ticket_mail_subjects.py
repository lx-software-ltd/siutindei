"""Ticket mail subjects follow the catalogue, with no customer exclamation marks."""

from __future__ import annotations

import pytest
from app.templates.access_request import (
    new_access_request_mail,
    render_new_request_email,
)
from app.templates.feedback import new_feedback_mail, render_new_feedback_email
from app.templates.request_decision import (
    render_request_decision_email,
    request_decision_mail,
)
from app.templates.suggestion import (
    new_suggestion_mail,
    render_new_suggestion_email,
)

ORG = "Example Org"
TICKET_REQUEST = "R00001"
TICKET_SUGGESTION = "S00001"
TICKET_FEEDBACK = "F00001"
NEWLINE_NAME = "Example Org\r\nBcc: victim@example.com\nX: y"
WHEN = "2026-12-11T00:00:00+00:00"
SENDER = "no-reply@example.com"
SUPPORT = "support@example.com"
OPS = "ops@example.com"


def test_new_access_request_subject_and_catalogue() -> None:
    message, delivery = new_access_request_mail(
        ticket_id=TICKET_REQUEST,
        requester_email="someone@example.com",
        organization_name=ORG,
        request_message=None,
        submitted_at=WHEN,
        from_address=SENDER,
        to_address=OPS,
    )
    assert message.catalogue_id == "std.ticket.access-request.new"
    assert message.subject == f"[Siu Tin Dei] Access request: {ORG} ({TICKET_REQUEST})"
    assert delivery.from_name == "Siu Tin Dei Notices"
    assert delivery.reply_to is None


def test_new_suggestion_subject_and_catalogue() -> None:
    message, delivery = new_suggestion_mail(
        ticket_id=TICKET_SUGGESTION,
        suggester_email="someone@example.com",
        organization_name=ORG,
        description=None,
        district=None,
        address=None,
        additional_notes=None,
        submitted_at=WHEN,
        from_address=SENDER,
        to_address=OPS,
    )
    assert message.catalogue_id == "std.ticket.suggestion.new"
    assert (
        message.subject
        == f"[Siu Tin Dei] Place suggestion: {ORG} ({TICKET_SUGGESTION})"
    )
    assert delivery.from_name == "Siu Tin Dei Notices"
    assert delivery.reply_to is None


def test_new_feedback_subject_and_catalogue() -> None:
    message, delivery = new_feedback_mail(
        ticket_id=TICKET_FEEDBACK,
        submitter_email="someone@example.com",
        organization_name=ORG,
        stars=None,
        labels=None,
        description=None,
        submitted_at=WHEN,
        from_address=SENDER,
        to_address=OPS,
    )
    assert message.catalogue_id == "std.ticket.feedback.new"
    assert message.subject == f"[Siu Tin Dei] Feedback: {ORG} ({TICKET_FEEDBACK})"
    assert delivery.from_name == "Siu Tin Dei Notices"
    assert delivery.reply_to is None


@pytest.mark.parametrize(
    ("action", "expected"),
    [
        ("approve", f"Your access request was approved ({TICKET_REQUEST})"),
        ("reject", f"Your access request was declined ({TICKET_REQUEST})"),
    ],
)
def test_access_request_decision_subject(action: str, expected: str) -> None:
    message, delivery = request_decision_mail(
        ticket_id=TICKET_REQUEST,
        organization_name=ORG,
        reviewed_at=WHEN,
        action=action,
        from_address=SENDER,
        to_address="customer@example.com",
        reply_to=SUPPORT,
    )
    assert message.catalogue_id == "std.ticket.access-request.decided"
    assert message.subject == expected
    assert "!" not in message.subject
    assert "[" not in message.subject
    assert delivery.from_name == "Siu Tin Dei"
    assert delivery.reply_to == SUPPORT
    assert delivery.questions == SUPPORT


@pytest.mark.parametrize(
    ("action", "expected"),
    [
        ("approve", f"Your place suggestion was approved ({TICKET_SUGGESTION})"),
        ("reject", f"An update on your place suggestion ({TICKET_SUGGESTION})"),
    ],
)
def test_suggestion_decision_subject(action: str, expected: str) -> None:
    message, _delivery = request_decision_mail(
        ticket_id=TICKET_SUGGESTION,
        organization_name=ORG,
        reviewed_at=WHEN,
        action=action,
        ticket_type="organization_suggestion",
        from_address=SENDER,
        to_address="customer@example.com",
        reply_to=SUPPORT,
    )
    assert message.catalogue_id == "std.ticket.suggestion.decided"
    assert message.subject == expected
    assert "!" not in message.subject


@pytest.mark.parametrize(
    ("action", "expected"),
    [
        ("approve", f"Your feedback was approved ({TICKET_FEEDBACK})"),
        ("reject", f"An update on your feedback ({TICKET_FEEDBACK})"),
    ],
)
def test_feedback_decision_subject(action: str, expected: str) -> None:
    message, _delivery = request_decision_mail(
        ticket_id=TICKET_FEEDBACK,
        organization_name=ORG,
        reviewed_at=WHEN,
        action=action,
        ticket_type="organization_feedback",
        from_address=SENDER,
        to_address="customer@example.com",
        reply_to=SUPPORT,
    )
    assert message.catalogue_id == "std.ticket.feedback.decided"
    assert message.subject == expected
    assert "!" not in message.subject


def test_render_helpers_use_the_same_subjects() -> None:
    request = render_new_request_email(
        ticket_id=TICKET_REQUEST,
        requester_email="someone@example.com",
        organization_name=ORG,
        request_message=None,
        submitted_at=WHEN,
        from_address=SENDER,
        to_address=OPS,
    )
    suggestion = render_new_suggestion_email(
        ticket_id=TICKET_SUGGESTION,
        suggester_email="someone@example.com",
        organization_name=ORG,
        description=None,
        district=None,
        address=None,
        additional_notes=None,
        submitted_at=WHEN,
        from_address=SENDER,
        to_address=OPS,
    )
    feedback = render_new_feedback_email(
        ticket_id=TICKET_FEEDBACK,
        submitter_email="someone@example.com",
        organization_name=ORG,
        stars=None,
        labels=None,
        description=None,
        submitted_at=WHEN,
        from_address=SENDER,
        to_address=OPS,
    )
    approved = render_request_decision_email(
        ticket_id=TICKET_REQUEST,
        organization_name=ORG,
        reviewed_at=WHEN,
        action="approve",
        from_address=SENDER,
        to_address="customer@example.com",
        reply_to=SUPPORT,
    )
    assert request.subject == f"[Siu Tin Dei] Access request: {ORG} ({TICKET_REQUEST})"
    assert suggestion.subject == (
        f"[Siu Tin Dei] Place suggestion: {ORG} ({TICKET_SUGGESTION})"
    )
    assert feedback.subject == f"[Siu Tin Dei] Feedback: {ORG} ({TICKET_FEEDBACK})"
    assert approved.subject == f"Your access request was approved ({TICKET_REQUEST})"


def test_new_request_subject_drops_newlines() -> None:
    content = render_new_request_email(
        ticket_id=TICKET_REQUEST,
        requester_email="someone@example.com",
        organization_name=NEWLINE_NAME,
        request_message=None,
        submitted_at=WHEN,
        from_address=SENDER,
        to_address=OPS,
    )
    assert "\r" not in content.subject
    assert "\n" not in content.subject
    assert "Bcc: victim@example.com" in content.subject
