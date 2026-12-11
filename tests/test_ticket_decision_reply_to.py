"""Decision emails to customers set Reply-To to the support mailbox."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

import pytest
from app.api import admin_ticket_notifications
from app.db.models import Ticket, TicketType
from app.services import email as email_service

SUPPORT = "support@example.com"
SENDER = "no-reply@example.com"
CUSTOMER = "customer@example.com"
TEMPLATE_ENVS = (
    "SES_TEMPLATE_REQUEST_DECISION",
    "SES_TEMPLATE_SUGGESTION_DECISION",
    "SES_TEMPLATE_FEEDBACK_DECISION",
)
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


@pytest.fixture
def sent(monkeypatch: pytest.MonkeyPatch) -> list[tuple[str, dict[str, Any]]]:
    calls: list[tuple[str, dict[str, Any]]] = []
    monkeypatch.setattr(
        admin_ticket_notifications,
        "send_email",
        lambda **kwargs: calls.append(("send_email", kwargs)),
    )
    monkeypatch.setattr(
        admin_ticket_notifications,
        "send_templated_email",
        lambda **kwargs: calls.append(("send_templated_email", kwargs)),
    )
    monkeypatch.setenv("SES_SENDER_EMAIL", SENDER)
    for name in TEMPLATE_ENVS:
        monkeypatch.delenv(name, raising=False)
    return calls


@pytest.mark.parametrize("ticket_type", TICKET_TYPES)
@pytest.mark.parametrize("action", ["approve", "reject"])
def test_decision_email_sets_reply_to_when_support_configured(
    sent: list[tuple[str, dict[str, Any]]],
    monkeypatch: pytest.MonkeyPatch,
    ticket_type: TicketType,
    action: str,
) -> None:
    monkeypatch.setenv("SUPPORT_EMAIL", SUPPORT)

    admin_ticket_notifications._send_ticket_decision_email(
        _ticket(ticket_type), action, "Thanks"
    )

    assert len(sent) == 1
    name, kwargs = sent[0]
    assert name == "send_email"
    assert kwargs["reply_to"] == SUPPORT
    assert kwargs["source"] == SENDER
    assert kwargs["to_addresses"] == [CUSTOMER]


@pytest.mark.parametrize("ticket_type", TICKET_TYPES)
@pytest.mark.parametrize("support", [None, "", "   "])
def test_decision_email_omits_reply_to_without_support(
    sent: list[tuple[str, dict[str, Any]]],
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

    assert len(sent) == 1
    assert sent[0][1]["reply_to"] is None


@pytest.mark.parametrize(
    ("ticket_type", "template_env"),
    list(zip(TICKET_TYPES, TEMPLATE_ENVS, strict=True)),
)
def test_templated_decision_email_sets_reply_to(
    sent: list[tuple[str, dict[str, Any]]],
    monkeypatch: pytest.MonkeyPatch,
    ticket_type: TicketType,
    template_env: str,
) -> None:
    monkeypatch.setenv("SUPPORT_EMAIL", SUPPORT)
    monkeypatch.setenv(template_env, "DecisionTemplate")

    admin_ticket_notifications._send_ticket_decision_email(
        _ticket(ticket_type), "approve", ""
    )

    assert len(sent) == 1
    name, kwargs = sent[0]
    assert name == "send_templated_email"
    assert kwargs["reply_to"] == SUPPORT


class _FakeSes:
    def __init__(self) -> None:
        self.calls: list[tuple[str, dict[str, Any]]] = []

    def send_email(self, **kwargs: Any) -> None:
        self.calls.append(("send_email", kwargs))

    def send_templated_email(self, **kwargs: Any) -> None:
        self.calls.append(("send_templated_email", kwargs))


@pytest.fixture
def fake_ses(monkeypatch: pytest.MonkeyPatch) -> _FakeSes:
    client = _FakeSes()
    monkeypatch.setattr(email_service, "get_ses_client", lambda: client)
    return client


def test_send_email_passes_reply_to_addresses(fake_ses: _FakeSes) -> None:
    email_service.send_email(
        source=SENDER,
        to_addresses=[CUSTOMER],
        subject="Hello",
        body_text="Body",
        reply_to=SUPPORT,
    )

    assert fake_ses.calls[0][1]["ReplyToAddresses"] == [SUPPORT]


def test_send_email_without_reply_to_keeps_request(fake_ses: _FakeSes) -> None:
    email_service.send_email(
        source=SENDER,
        to_addresses=[CUSTOMER],
        subject="Hello",
        body_text="Body",
        body_html="<p>Body</p>",
    )

    assert set(fake_ses.calls[0][1]) == {"Source", "Destination", "Message"}


def test_send_templated_email_reply_to(fake_ses: _FakeSes) -> None:
    email_service.send_templated_email(
        source=SENDER,
        to_addresses=[CUSTOMER],
        template_name="DecisionTemplate",
        template_data={"ticket_id": "T00001"},
        reply_to=SUPPORT,
    )
    email_service.send_templated_email(
        source=SENDER,
        to_addresses=[CUSTOMER],
        template_name="DecisionTemplate",
        template_data={"ticket_id": "T00001"},
    )

    assert fake_ses.calls[0][1]["ReplyToAddresses"] == [SUPPORT]
    assert "ReplyToAddresses" not in fake_ses.calls[1][1]
