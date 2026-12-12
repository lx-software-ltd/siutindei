# Plan: Siu Tin Dei customer mail previews

**Status**: In progress
**Zone**: yellow

## Goal

Copy `preview.py` into the kit and register the customer mails the preview workflow can render: the three `std.ticket.*.decided` messages and `std.auth.sign-in`. Each entry calls the builder production uses. The export script writes the `.eml` files. `scripts/mail/customer-ids.txt` lists the four catalogue ids.

## Non-goals

- `mail-preview.yml`. A person adds it. `allowed-addresses` must include `hello@siutindei.com` and `support@siutindei.com`. `senders` must include `hello@siutindei.com` and `no-reply@siutindei.com`.
- The send-only role, the GitHub environment, and the first send. Those are the next phase, and the role is red.
- CDK, IAM, and `.github/**`.

## Files

- `backend/src/app/mail_kit/preview.py` (copied)
- `backend/src/app/mail_kit.sha256` and `tests/test_mail_kit_checksum.py`
- `backend/src/app/mail_previews.py`
- `scripts/mail/export_previews.py`
- `scripts/mail/customer-ids.txt`
- `tests/test_mail_previews.py`
- `docs/plans/2026-12-12-mail-preview-registry.md` (this note)

## Invariants this change preserves

The nine existing kit files keep their checksums. The registry does not call SES. Ticket text, the sign-in code, and the sign-in link stay fictional. The role addresses are the production ones already in `production.json`: `no-reply@siutindei.com`, `support@siutindei.com`, and `hello@siutindei.com`.

## Done when

`pytest tests/test_mail_previews.py tests/test_mail_kit_checksum.py tests/test_passwordless_mail.py` passes. The export writes one file per preview and the catalogue ids match `customer-ids.txt`.

## Rollback

Revert the commit. The kit returns to nine files. Nothing is sent.

## Open questions

None. A person still adds the workflow.
