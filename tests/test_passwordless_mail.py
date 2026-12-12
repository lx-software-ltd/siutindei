"""The sign-in builder does not send, and the preview uses fictional values."""

from __future__ import annotations

import pytest
from app.auth.passwordless import (
    build_sign_in_email,
    preview_sign_in_email,
    send_sign_in_email,
)


def test_build_does_not_call_ses(monkeypatch: pytest.MonkeyPatch) -> None:
    def explode() -> None:
        raise AssertionError("ses")

    monkeypatch.setattr("app.auth.passwordless.get_ses_client", explode)
    message = build_sign_in_email(
        to_address="parent@example.com",
        code="000000",
        from_address="hello@example.com",
        login_link="https://example.com/sign-in",
    )
    assert message.text.splitlines()[2] == "000000"
    assert "https://example.com/sign-in" in message.text


def test_preview_is_fictional_and_does_not_send(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SES_FROM_ADDRESS", "real-sender@example.com")
    monkeypatch.setenv("LOGIN_LINK_BASE_URL", "https://example.com/live")

    def explode() -> None:
        raise AssertionError("ses")

    monkeypatch.setattr("app.auth.passwordless.get_ses_client", explode)
    message = preview_sign_in_email()
    assert message.from_address == "hello@example.com"
    assert message.to_address == "parent@example.com"
    assert "000000" in message.text
    assert "parent%40example.com" in message.text
    assert "https://example.com/sign-in" in message.text
    assert "real-sender@example.com" not in message.text
    assert "https://example.com/live" not in message.text


def test_send_uses_the_builder(monkeypatch: pytest.MonkeyPatch) -> None:
    sent: dict = {}

    class Client:
        def send_email(self, **kwargs: object) -> None:
            sent.update(kwargs)

    monkeypatch.setenv("SES_FROM_ADDRESS", "hello@example.com")
    monkeypatch.setenv("LOGIN_LINK_BASE_URL", "https://example.com/sign-in")
    monkeypatch.setattr("app.auth.passwordless.get_ses_client", lambda: Client())
    send_sign_in_email("parent@example.com", "000000")
    body = sent["Message"]["Body"]["Text"]["Data"]
    assert sent["Source"] == "hello@example.com"
    assert sent["Destination"] == {"ToAddresses": ["parent@example.com"]}
    assert "000000" in body
    assert "https://example.com/sign-in" in body


def test_send_skips_when_from_is_unset(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("SES_FROM_ADDRESS", raising=False)

    def explode() -> None:
        raise AssertionError("ses")

    monkeypatch.setattr("app.auth.passwordless.get_ses_client", explode)
    send_sign_in_email("parent@example.com", "000000")
