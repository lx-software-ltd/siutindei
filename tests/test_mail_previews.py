"""The preview registry writes fictional customer mail and calls no service."""

from __future__ import annotations

import json
import logging
from email import message_from_bytes
from pathlib import Path

_INTERNAL = frozenset(
    {
        "std.ticket.access-request.new",
        "std.ticket.suggestion.new",
        "std.ticket.feedback.new",
    }
)


def _repo() -> Path:
    return Path(__file__).resolve().parents[1]


def _customer_ids() -> list[str]:
    path = _repo() / "scripts" / "mail" / "customer-ids.txt"
    return [
        line.strip()
        for line in path.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.strip().startswith("pending ")
    ]


def test_export_writes_the_customer_ids_without_ses(monkeypatch, tmp_path):
    def explode(*_args, **_kwargs):
        raise AssertionError("aws")

    monkeypatch.setattr("boto3.client", explode)
    monkeypatch.delenv("AWS_ACCESS_KEY_ID", raising=False)
    monkeypatch.delenv("AWS_SECRET_ACCESS_KEY", raising=False)
    from app.mail_previews import previews
    from mail_kit.preview import export

    rows = previews()
    export(rows, tmp_path, product="Siu Tin Dei")
    manifest = json.loads((tmp_path / "manifest.json").read_text(encoding="utf-8"))
    names = sorted(path.name for path in tmp_path.glob("*.eml"))
    expected = sorted(f"{row.message.catalogue_id}--{row.variant}.eml" for row in rows)
    assert names == expected
    assert {item["catalogue_id"] for item in manifest["messages"]} == set(
        _customer_ids()
    )
    assert manifest["product"] == "Siu Tin Dei"


def test_each_decision_has_both_outcomes():
    from app.mail_previews import previews

    by_id: dict[str, set[str]] = {}
    for row in previews():
        by_id.setdefault(row.message.catalogue_id, set()).add(row.variant)
    for catalogue_id in _customer_ids():
        if catalogue_id == "std.auth.sign-in":
            assert by_id[catalogue_id] == {"en"}
        else:
            assert by_id[catalogue_id] == {"approved", "declined"}


def test_sign_in_preview_uses_the_production_sender_and_a_fictional_link():
    from app.mail_previews import previews
    from mail_kit.build import build_mail

    row = next(
        item for item in previews() if item.message.catalogue_id == "std.auth.sign-in"
    )
    built = build_mail(row.message, row.delivery)
    assert row.delivery.from_address == "hello@siutindei.com"
    assert (
        "https://example.com/sign-in?email=parent%40example.com&code=000000"
        in built.text
    )
    assert "000000" in built.text
    assert "hello@siutindei.com" in built.text


def test_export_does_not_log_a_send(tmp_path):
    from app.mail_previews import previews
    from mail_kit.preview import export

    records: list[str] = []

    class _Capture(logging.Handler):
        def emit(self, record: logging.LogRecord) -> None:
            records.append(record.getMessage())

    handler = _Capture()
    logger = logging.getLogger("mail_kit")
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    try:
        export(previews(), tmp_path, product="Siu Tin Dei")
    finally:
        logger.removeHandler(handler)
    assert not any("lx_mail_sent" in line for line in records)
    payload = next(tmp_path.glob("*.eml")).read_bytes()
    message = message_from_bytes(payload)
    assert message["To"] == "preview@example.com"


def test_internal_notices_are_not_customer_ids():
    assert _INTERNAL.isdisjoint(set(_customer_ids()))
