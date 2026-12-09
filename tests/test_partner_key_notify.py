"""A partner route reports the key id from the finished response."""

from __future__ import annotations

import json
from typing import Any

import pytest
from app.api.partner_key_notify import _reported_at, report_partner_key_use
from app.api.partner_routes import handle_partner_routes


@pytest.fixture(autouse=True)
def _clear_reports() -> None:
    _reported_at.clear()


def _event(
    method: str,
    *,
    key_id: str | None,
    scope: str = "read",
    org_id: str | None = None,
) -> dict[str, Any]:
    authorizer: dict[str, str] = {}
    if key_id is not None:
        authorizer = {"apiKeyId": key_id, "scope": scope}
        if org_id is not None:
            authorizer["orgId"] = org_id
    return {
        "httpMethod": method,
        "path": "/v1/partner/missing",
        "requestContext": {
            "requestId": "req-1",
            "identity": {"sourceIp": "203.0.113.9", "userAgent": "monitor"},
            "authorizer": authorizer,
        },
    }


def test_missing_resource_reports_denied(monkeypatch: pytest.MonkeyPatch) -> None:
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
    assert calls[0]["kind"] == "denied"
    assert calls[0]["reason"] == "Not found"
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
    assert calls[0]["reason"] == "This API key does not allow write access"


def test_org_scoped_create_reports_denied(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[dict[str, Any]] = []
    monkeypatch.setenv("PARTNER_KEY_NOTIFY_FUNCTION", "notify-fn")
    monkeypatch.setattr(
        "app.api.partner_key_notify._invoke",
        lambda name, payload: calls.append(payload),
    )
    response = handle_partner_routes(
        _event("POST", key_id="key-1", scope="crud", org_id="org-1"),
        "POST",
        "organizations",
        None,
    )
    assert response["statusCode"] == 403
    assert calls[0]["kind"] == "denied"
    assert "cannot create" in calls[0]["reason"]


def test_write_status_is_a_write_and_a_repeat_waits(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[str] = []
    monkeypatch.setenv("PARTNER_KEY_NOTIFY_FUNCTION", "notify-fn")
    monkeypatch.setattr(
        "app.api.partner_key_notify._invoke",
        lambda name, payload: calls.append(payload["kind"]),
    )
    event = _event("POST", key_id="key-1", scope="crud")
    report_partner_key_use(
        event, "key-1", {"statusCode": 200, "body": json.dumps({"ok": True})}, now=0
    )
    report_partner_key_use(
        event, "key-1", {"statusCode": 200, "body": json.dumps({"ok": True})}, now=30
    )
    report_partner_key_use(
        event, "key-1", {"statusCode": 200, "body": json.dumps({"ok": True})}, now=61
    )
    assert calls == ["write", "write"]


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
