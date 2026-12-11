"""submit does not raise, logs catalogue id and SES code, and honours staging."""

from __future__ import annotations

import importlib.util
import json
import logging
from email import message_from_bytes
from pathlib import Path
from typing import Any

import pytest
from app.services import email as email_service
from app.templates.access_request import new_access_request_mail
from app.templates.request_decision import request_decision_mail
from botocore.exceptions import ClientError

SENDER = "no-reply@example.com"
CUSTOMER = "customer@example.com"
SUPPORT = "support@example.com"
OPS = "ops@example.com"
STAGING = "inbox@example.com"
WHEN = "2026-12-11T00:00:00+00:00"


class _FakeSes:
    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []

    def send_email(self, **kwargs: Any) -> dict[str, str]:
        self.calls.append(kwargs)
        return {"MessageId": "ses-ok-1"}


class _BoomSes:
    def send_email(self, **kwargs: Any) -> dict[str, str]:
        del kwargs
        raise ClientError(
            {
                "Error": {
                    "Code": "MessageRejected",
                    "Message": "sandbox cannot send",
                }
            },
            "SendEmail",
        )


class _AddressBoomSes:
    def send_email(self, **kwargs: Any) -> dict[str, str]:
        del kwargs
        raise ClientError(
            {
                "Error": {
                    "Code": "InvalidParameterValue",
                    "Message": "rejected customer@example.com",
                }
            },
            "SendEmail",
        )


def _decision():
    return request_decision_mail(
        ticket_id="T00001",
        organization_name="Example Org",
        reviewed_at=WHEN,
        action="approve",
        from_address=SENDER,
        to_address=CUSTOMER,
        reply_to=SUPPORT,
    )


def _notice():
    return new_access_request_mail(
        ticket_id="R00001",
        requester_email="someone@example.com",
        organization_name="Example Org",
        request_message="Please add us.",
        submitted_at=WHEN,
        from_address=SENDER,
        to_address=OPS,
    )


@pytest.fixture(autouse=True)
def _clear_mail_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("MAIL_ENVIRONMENT", raising=False)
    monkeypatch.delenv("MAIL_STAGING_TO", raising=False)


def test_submit_does_not_raise_on_ses_refusal(caplog: pytest.LogCaptureFixture) -> None:
    message, delivery = _decision()
    with caplog.at_level(logging.ERROR):
        result = email_service.submit(message, delivery, client=_BoomSes())

    assert result.ok is False
    assert result.error == "MessageRejected"
    assert result.catalogue_id == "std.ticket.access-request.decided"
    payload = json.loads(caplog.records[-1].message)
    assert payload["id"] == "std.ticket.access-request.decided"
    assert payload["error"] == "MessageRejected"
    assert "example.com" not in caplog.text


def test_submit_log_never_includes_an_address(
    caplog: pytest.LogCaptureFixture,
) -> None:
    message, delivery = _decision()
    with caplog.at_level(logging.ERROR):
        result = email_service.submit(message, delivery, client=_AddressBoomSes())

    assert result.ok is False
    assert result.error == "InvalidParameterValue"
    assert "customer@example.com" not in caplog.text
    assert "@" not in json.loads(caplog.records[-1].message).get("error", "")


def test_submit_does_not_raise_on_invalid_message() -> None:
    message, delivery = _decision()
    delivery = delivery.__class__(
        from_address="not-an-address",
        from_name=delivery.from_name,
        to=delivery.to,
        reply_to=delivery.reply_to,
        questions=delivery.questions,
        environment=delivery.environment,
    )
    result = email_service.submit(message, delivery, client=_FakeSes())
    assert result.ok is False
    assert result.error == "invalid"


def test_success_log_is_catalogue_ses_and_count(
    caplog: pytest.LogCaptureFixture,
) -> None:
    message, delivery = _decision()
    client = _FakeSes()
    with caplog.at_level(logging.INFO):
        result = email_service.submit(message, delivery, client=client)

    assert result.ok
    assert result.ses_message_id == "ses-ok-1"
    payload = json.loads(caplog.records[-1].message)
    assert payload["tag"] == "lx_mail_sent"
    assert payload["id"] == "std.ticket.access-request.decided"
    assert payload["ses"] == "ses-ok-1"
    assert payload["to"] == 1
    assert "example.com" not in caplog.text


def test_customer_staging_uses_mail_staging_to(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("MAIL_ENVIRONMENT", "staging")
    monkeypatch.setenv("MAIL_STAGING_TO", STAGING)
    message, delivery = _decision()
    client = _FakeSes()
    result = email_service.submit(message, delivery, client=client)

    assert result.ok
    assert client.calls[0]["Destination"]["ToAddresses"] == [STAGING]
    assert client.calls[0]["FromEmailAddress"] == SENDER


def test_customer_staging_skips_without_staging_to(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("MAIL_ENVIRONMENT", "staging")
    message, delivery = _decision()
    client = _FakeSes()
    result = email_service.submit(message, delivery, client=client)

    assert result.ok is False
    assert result.skipped == "no staging address"
    assert client.calls == []


def test_internal_notice_keeps_recipient_in_staging(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("MAIL_ENVIRONMENT", "staging")
    monkeypatch.setenv("MAIL_STAGING_TO", STAGING)
    message, delivery = _notice()
    client = _FakeSes()
    result = email_service.submit(message, delivery, client=client)

    assert result.ok
    assert client.calls[0]["Destination"]["ToAddresses"] == [OPS]


def test_stack_is_production_unless_mail_environment_is_staging() -> None:
    assert email_service.mail_is_production() is True
    assert email_service.mail_environment() == "production"


def test_raw_ses_client_uses_bare_source(monkeypatch: pytest.MonkeyPatch) -> None:
    recorded: list[dict[str, Any]] = []

    class _V1:
        def send_raw_email(self, **kwargs: Any) -> dict[str, str]:
            recorded.append(kwargs)
            return {"MessageId": "raw-1"}

    monkeypatch.setattr(email_service, "get_ses_client", lambda: _V1())
    message, delivery = _decision()
    result = email_service.submit(message, delivery)

    assert result.ok
    assert recorded[0]["Source"] == SENDER
    assert "<" not in recorded[0]["Source"]
    assert CUSTOMER in recorded[0]["Destinations"]


def test_notice_raw_ses_uses_bare_source_and_the_notices_name(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    recorded: list[dict[str, Any]] = []

    class _V1:
        def send_raw_email(self, **kwargs: Any) -> dict[str, str]:
            recorded.append(kwargs)
            return {"MessageId": "raw-notice"}

    monkeypatch.setattr(email_service, "get_ses_client", lambda: _V1())
    message, delivery = _notice()
    result = email_service.submit(message, delivery)

    assert result.ok
    assert recorded[0]["Source"] == SENDER
    parsed = message_from_bytes(recorded[0]["RawMessage"]["Data"])
    assert "Siu Tin Dei Notices" in str(parsed["From"])
    assert parsed["Reply-To"] is None


def test_submit_does_not_raise_when_the_ses_client_cannot_be_built(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def boom() -> Any:
        raise RuntimeError("no creds customer@example.com")

    monkeypatch.setattr(email_service, "get_ses_client", boom)
    message, delivery = _decision()
    result = email_service.submit(message, delivery)

    assert result.ok is False
    assert result.error == "RuntimeError"
    assert result.catalogue_id == "std.ticket.access-request.decided"


def test_app_package_does_not_insert_mail_kit_on_the_path() -> None:
    source = (
        Path(__file__).resolve().parents[1] / "backend" / "src" / "app" / "__init__.py"
    ).read_text()
    assert "sys.path" not in source


def _processor_handler():
    path = (
        Path(__file__).resolve().parents[1]
        / "backend"
        / "lambda"
        / "manager_request_processor"
        / "handler.py"
    )
    spec = importlib.util.spec_from_file_location(
        "manager_request_processor_handler", path
    )
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_new_ticket_fallback_logs_the_catalogue_id(
    capsys: pytest.CaptureFixture[str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    processor = _processor_handler()
    _send_notification_email = processor._send_notification_email

    ticket = type(
        "Ticket",
        (),
        {
            "ticket_type": type("T", (), {"value": "access_request"})(),
            "ticket_id": "R00001",
            "submitter_email": "someone@example.com",
            "organization_name": "Example Org",
            "message": "Please add us.",
            "created_at": None,
        },
    )()
    ticket.ticket_type = __import__(
        "app.db.models", fromlist=["TicketType"]
    ).TicketType.ACCESS_REQUEST
    monkeypatch.setenv("SUPPORT_EMAIL", SUPPORT)
    monkeypatch.setenv("SES_SENDER_EMAIL", SENDER)

    def explode(*_args: object, **_kwargs: object) -> None:
        raise RuntimeError("mailbox someone@example.com")

    monkeypatch.setattr(processor, "submit", explode)
    _send_notification_email(ticket)

    logged = capsys.readouterr().out
    payload = json.loads(json.loads(logged)["message"])
    assert payload["id"] == "std.ticket.access-request.new"
    assert payload["error"] == "RuntimeError"
    assert "someone@example.com" not in logged


def test_decision_fallback_logs_the_catalogue_id(
    caplog: pytest.LogCaptureFixture,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.api.admin_ticket_notifications import _send_ticket_decision_email

    ticket = type(
        "Ticket",
        (),
        {
            "ticket_id": "R00001",
            "submitter_email": "customer@example.com",
            "organization_name": "Example Org",
            "reviewed_at": None,
            "ticket_type": __import__(
                "app.db.models", fromlist=["TicketType"]
            ).TicketType.ACCESS_REQUEST,
        },
    )()
    monkeypatch.setenv("SES_SENDER_EMAIL", SENDER)
    monkeypatch.setenv("SUPPORT_EMAIL", SUPPORT)

    def explode(*_args: object, **_kwargs: object) -> None:
        raise RuntimeError("mailbox customer@example.com")

    monkeypatch.setattr("app.api.admin_ticket_notifications.submit", explode)
    with caplog.at_level(logging.ERROR):
        _send_ticket_decision_email(ticket, "approve", "")

    payload = json.loads(caplog.records[-1].message)
    assert payload["id"] == "std.ticket.access-request.decided"
    assert payload["error"] == "RuntimeError"
    assert "customer@example.com" not in caplog.text
