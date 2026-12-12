"""Decision emails to customers set Reply-To to the support mailbox."""

from __future__ import annotations

from datetime import UTC, datetime
from email import message_from_bytes, policy
from typing import Any

import pytest
from app.api import admin_ticket_notifications
from app.db.models import Ticket, TicketType
from app.services import email as email_service

SUPPORT = "support@example.com"
SENDER = "no-reply@example.com"
CUSTOMER = "customer@example.com"
TICKET_TYPES = [
    TicketType.ACCESS_REQUEST,
    TicketType.ORGANIZATION_SUGGESTION,
    TicketType.ORGANIZATION_FEEDBACK,
]


def _ticket(ticket_type: TicketType) -> Ticket:
    return Ticket(
        ticket_id="T00001",
        ticket_type=ticket_type,
        submitter_id="user-1",
        submitter_email=CUSTOMER,
        organization_name="Example Org",
        reviewed_at=datetime(2026, 12, 11, tzinfo=UTC),
    )


class _FakeSes:
    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []

    def send_email(self, **kwargs: Any) -> dict[str, str]:
        self.calls.append(kwargs)
        return {"MessageId": "ses-test-1"}


@pytest.fixture
def fake_ses(monkeypatch: pytest.MonkeyPatch) -> _FakeSes:
    client = _FakeSes()
    monkeypatch.setattr(email_service, "_mail_ses_client", lambda: client)
    monkeypatch.setenv("SES_SENDER_EMAIL", SENDER)
    monkeypatch.delenv("MAIL_ENVIRONMENT", raising=False)
    monkeypatch.delenv("MAIL_STAGING_TO", raising=False)
    return client


def _mime(call: dict[str, Any]) -> Any:
    return message_from_bytes(call["Content"]["Raw"]["Data"], policy=policy.default)


@pytest.mark.parametrize("ticket_type", TICKET_TYPES)
@pytest.mark.parametrize("action", ["approve", "reject"])
def test_decision_email_sets_reply_to_when_support_configured(
    fake_ses: _FakeSes,
    monkeypatch: pytest.MonkeyPatch,
    ticket_type: TicketType,
    action: str,
) -> None:
    monkeypatch.setenv("SUPPORT_EMAIL", SUPPORT)

    admin_ticket_notifications._send_ticket_decision_email(
        _ticket(ticket_type), action, "Thanks"
    )

    assert len(fake_ses.calls) == 1
    call = fake_ses.calls[0]
    assert call["FromEmailAddress"] == SENDER
    assert call["Destination"]["ToAddresses"] == [CUSTOMER]
    assert call["ReplyToAddresses"] == [SUPPORT]
    mime = _mime(call)
    assert mime["Reply-To"] == SUPPORT
    assert "Siu Tin Dei" in mime["From"]
    assert SENDER in mime["From"]
    assert (
        "Questions: support@example.com"
        in mime.get_body(preferencelist=("plain",)).get_content()
    )


@pytest.mark.parametrize("ticket_type", TICKET_TYPES)
@pytest.mark.parametrize("support", [None, "", "   "])
def test_decision_email_skips_without_support_mailbox(
    fake_ses: _FakeSes,
    monkeypatch: pytest.MonkeyPatch,
    ticket_type: TicketType,
    support: str | None,
) -> None:
    if support is None:
        monkeypatch.delenv("SUPPORT_EMAIL", raising=False)
    else:
        monkeypatch.setenv("SUPPORT_EMAIL", support)

    admin_ticket_notifications._send_ticket_decision_email(
        _ticket(ticket_type), "approve", ""
    )

    assert fake_ses.calls == []


def test_ses_source_is_the_bare_from_address(fake_ses: _FakeSes) -> None:
    from app.templates.request_decision import request_decision_mail

    message, delivery = request_decision_mail(
        ticket_id="T00001",
        organization_name="Example Org",
        reviewed_at="2026-12-11T00:00:00+00:00",
        action="approve",
        from_address=SENDER,
        to_address=CUSTOMER,
        reply_to=SUPPORT,
    )
    result = email_service.submit(message, delivery, client=fake_ses)

    assert result.ok
    assert fake_ses.calls[0]["FromEmailAddress"] == SENDER
    assert "<" not in fake_ses.calls[0]["FromEmailAddress"]
    mime = _mime(fake_ses.calls[0])
    assert mime["From"].startswith("Siu Tin Dei")
    assert SENDER in mime["From"]
