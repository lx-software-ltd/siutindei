"""Sign-in mail is a kit customer message and a refused send fails the trigger."""

from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest
from app.auth.passwordless import send_sign_in_email
from app.templates.sign_in import preview_sign_in_mail, sign_in_mail
from mail_kit.build import build_mail, mime_bytes
from mail_kit.model import Action, Paragraph
from mail_kit.send import SendResult


def _built(message, delivery):
    return build_mail(message, delivery)


def test_sign_in_mail_does_not_call_ses_and_passes_subject_rules(monkeypatch):
    def explode():
        raise AssertionError("SES client")

    monkeypatch.setattr("app.services.aws_clients.get_ses_client", explode)
    message, delivery = sign_in_mail(
        to_address="parent@example.com",
        code="000000",
        from_address="hello@example.com",
        login_link="https://example.com/sign-in",
    )
    built = _built(message, delivery)
    assert message.catalogue_id == "std.auth.sign-in"
    assert message.subject == "Your sign-in code"
    assert "Siu Tin Dei" not in message.subject
    assert built.subject == "Your sign-in code"
    assert delivery.from_name == "Siu Tin Dei"
    raw = mime_bytes(built)
    assert b"Siu Tin Dei <hello@example.com>" in raw


def test_code_and_link_are_in_text_and_html():
    message, delivery = sign_in_mail(
        to_address="parent@example.com",
        code="000000",
        from_address="hello@example.com",
        login_link="https://example.com/sign-in",
    )
    built = _built(message, delivery)
    assert built.html is not None
    for part in (built.text, built.html):
        assert "000000" in part
        assert "https://example.com/sign-in" in part
    paragraphs = [block for block in message.blocks if isinstance(block, Paragraph)]
    assert len(paragraphs) == 1
    assert paragraphs[0].text == (
        "Use the code below to finish signing in. "
        "If you did not request this, you can ignore this email."
    )
    assert built.text.index(paragraphs[0].text) < built.text.index("000000")
    assert any(isinstance(block, Action) for block in message.blocks)


def test_empty_link_omits_the_action():
    message, delivery = sign_in_mail(
        to_address="parent@example.com",
        code="000000",
        from_address="hello@example.com",
        login_link="",
    )
    built = _built(message, delivery)
    assert not any(isinstance(block, Action) for block in message.blocks)
    assert "000000" in built.text
    assert built.html is not None
    assert "000000" in built.html
    assert "https://" not in built.text
    assert 'href="http' not in built.html


def test_skips_send_when_from_address_is_empty(monkeypatch):
    monkeypatch.delenv("SES_FROM_ADDRESS", raising=False)
    calls: list[object] = []
    monkeypatch.setattr(
        "app.auth.passwordless.submit",
        lambda *args, **kwargs: calls.append(args),
    )
    send_sign_in_email("parent@example.com", "000000")
    assert calls == []


def test_refused_send_raises_without_the_address(monkeypatch):
    monkeypatch.setenv("SES_FROM_ADDRESS", "hello@example.com")
    monkeypatch.setenv("LOGIN_LINK_BASE_URL", "https://example.com/sign-in")
    monkeypatch.setattr(
        "app.auth.passwordless.submit",
        lambda *_args, **_kwargs: SendResult(
            ok=False,
            skipped="",
            ses_message_id="",
            catalogue_id="std.auth.sign-in",
            recipients=1,
        ),
    )
    with pytest.raises(RuntimeError, match="refused") as caught:
        send_sign_in_email("parent@example.com", "000000")
    message = str(caught.value)
    assert "parent@example.com" not in message
    assert "000000" not in message


def _load_handler():
    path = (
        Path(__file__).resolve().parents[1]
        / "backend/lambda/auth/create_auth_challenge/handler.py"
    )
    spec = importlib.util.spec_from_file_location("create_auth_challenge_handler", path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_create_auth_challenge_raises_when_the_send_is_refused(monkeypatch):
    monkeypatch.setenv("SES_FROM_ADDRESS", "hello@example.com")
    monkeypatch.setenv("LOGIN_LINK_BASE_URL", "https://example.com/sign-in")
    monkeypatch.setattr(
        "app.auth.passwordless.submit",
        lambda *_args, **_kwargs: SendResult(
            ok=False,
            skipped="",
            ses_message_id="",
            catalogue_id="std.auth.sign-in",
            recipients=1,
        ),
    )
    handler = _load_handler()
    event = {
        "request": {
            "challengeName": "CUSTOM_CHALLENGE",
            "userAttributes": {"email": "parent@example.com"},
        },
        "response": {},
    }
    with pytest.raises(RuntimeError, match="refused"):
        handler.lambda_handler(event, None)


def test_preview_uses_example_com_and_the_caller_sender():
    sender = "notices@example.com"
    message, delivery = preview_sign_in_mail(from_address=sender)
    built = _built(message, delivery)
    assert delivery.from_address == sender
    assert delivery.to == ("parent@example.com",)
    link = "https://example.com/sign-in?email=parent%40example.com&code=000000"
    assert link in built.text
    assert built.html is not None
    assert link.replace("&", "&amp;") in built.html
    assert "hello@siutindei.com" in built.text
    raw = mime_bytes(built)
    assert sender.encode() in raw
    assert b"hello@siutindei.com" in raw
