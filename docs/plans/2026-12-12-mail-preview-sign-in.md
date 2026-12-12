# Plan: sign-in mail builder

**Status**: In progress
**Zone**: red

The owner said to move ahead with the remaining mail-preview phases on 12 Dec 2026. This is phase 6. It edits `backend/src/app/auth/**`.

## Goal

`send_sign_in_email` calls a pure builder. A preview helper fills that builder with a fictional code and link and does not send.

## Non-goals

The preview registry, `scripts/mail/customer-ids.txt`, and the workflow. Those are not in this repository yet, so there is no `pending std.auth.sign-in` line to clear. `.github/**` stays untouched.

## Files

- `backend/src/app/auth/passwordless.py`
- `tests/test_passwordless_mail.py`

## Invariants this change preserves

`send_sign_in_email(email, code)` still sends the same subject and text, and still skips the send when `SES_FROM_ADDRESS` is empty. The builder does not read the environment and does not call SES. The preview uses `parent@example.com`, `hello@example.com`, and code `000000`.

## Done when

`pytest tests/test_passwordless_mail.py` passes.

## Rollback

Revert the commit. Sign-in keeps sending through `send_sign_in_email`.
