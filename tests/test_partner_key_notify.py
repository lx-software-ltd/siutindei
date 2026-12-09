"""A partner route reports the key id and stays quiet without one."""

from __future__ import annotations

from typing import Any

import pytest
from app.api.partner_routes import handle_partner_routes


def _event(method: str, *, key_id: str | None, scope: str = "read") -> dict[str, Any]:
    authorizer: dict[str, str] = {}
    if key_id is not None:
        authorizer = {"apiKeyId": key_id, "scope": scope}
    return {
        "httpMethod": method,
        "path": "/v1/partner/missing",
        "requestContext": {
            "requestId": "req-1",
            "identity": {"sourceIp": "203.0.113.9", "userAgent": "monitor"},
            "authorizer": authorizer,
        },
    }


def test_allowed_read_reports_the_key(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[dict[str, Any]] = []
    monkeypatch.setenv("PARTNER_KEY_NOTIFY_FUNCTION", "notify-fn")
    monkeypatch.setattr(
        "app.api.partner_key_notify._invoke",
        lambda name, payload: calls.append(payload),
    )
    response = handle_partner_routes(
        _event("GET", key_id="key-1"), "GET", "missing", None
    )
    assert response["statusCode"] == 404
    assert calls[0]["product"] == "siutindei"
    assert calls[0]["keyId"] == "key-1"
    assert calls[0]["kind"] == "allowed"
    assert calls[0]["sourceIp"] == "203.0.113.9"
    assert "stk_" not in str(calls[0])


def test_read_only_write_reports_denied(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[dict[str, Any]] = []
    monkeypatch.setenv("PARTNER_KEY_NOTIFY_FUNCTION", "notify-fn")
    monkeypatch.setattr(
        "app.api.partner_key_notify._invoke",
        lambda name, payload: calls.append(payload),
    )
    response = handle_partner_routes(
        _event("POST", key_id="key-1"), "POST", "missing", None
    )
    assert response["statusCode"] == 403
    assert calls[0]["kind"] == "denied"
    assert calls[0]["reason"] == "read_only"


def test_missing_key_does_not_report(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[dict[str, Any]] = []
    monkeypatch.setenv("PARTNER_KEY_NOTIFY_FUNCTION", "notify-fn")
    monkeypatch.setattr(
        "app.api.partner_key_notify._invoke",
        lambda name, payload: calls.append(payload),
    )
    response = handle_partner_routes(_event("GET", key_id=None), "GET", "missing", None)
    assert response["statusCode"] == 403
    assert calls == []
