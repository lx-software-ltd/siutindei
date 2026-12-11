# Plan: Siu Tin Dei mail kit review fixes

**Status**: Ready
**Zone**: yellow

## Goal

A failure while building the SES client is a send result. Fallback logs name the real catalogue id and the exception type. Importing the app package does not put `mail_kit` on `sys.path`. Admin notes say "Note from admin:".

## Non-goals

- Sign-in mail, auth lambdas, and infrastructure.
- A mailto link in the access-request notice. The kit escapes HTML, so the requester address stays in the facts row.
- Changing the nine kit modules except the package docstring.

## Files

- `backend/src/app/services/email.py`
- `backend/src/app/__init__.py`
- `backend/src/app/templates/__init__.py`
- `backend/src/app/templates/request_decision.py`
- `backend/src/app/templates/escaping.py` (remove)
- `backend/src/app/mail_kit/__init__.py` and `mail_kit.sha256`
- `backend/lambda/manager_request_processor/handler.py`
- `backend/src/app/api/admin_ticket_notifications.py`
- `tests/test_mail_kit_send.py`
- `tests/test_ticket_email_escaping.py`

## Invariants this change preserves

- `submit` does not raise.
- Success logs stay catalogue id, SES id, and recipient count.
- The SES v1 adapter sends a bare Source.
- Sign-in mail is unchanged.

## Done when

`PYTHONPATH=backend/src:backend pytest tests/test_mail_kit_send.py tests/test_ticket_email_escaping.py tests/test_mail_kit_checksum.py` passes.

## Rollback

Revert this commit. Ticket mail returns to the previous kit wiring.

## Open questions

None.
