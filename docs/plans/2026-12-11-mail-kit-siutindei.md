# Plan: Move Siu Tin Dei ticket mail onto the mail kit

**Status**: Done. A later cleanup removed `email_templates.py`. Ticket mail lives in the template modules and `kit_mail.py`.
**Zone**: yellow

## Goal

Copy the nine mail-kit modules from lx-software `backend/lambda/admin/mail_kit`
(main at `14e1e132`) into `backend/src/app/mail_kit/`. Send the six Siu Tin Dei
ticket messages through that kit, with catalogue ids, standard subjects, and
the kit renderer (every value HTML-escaped in one place).

| Id | Today subject | New subject | Template | From name | Reply-To |
| --- | --- | --- | --- | --- | --- |
| `std.ticket.access-request.new` | `[Siu Tin Dei] [{ticket}] New Access Request: {organisation}` | `[Siu Tin Dei] Access request: {organisation} ({ticket})` | Notice | Siu Tin Dei Notices | none |
| `std.ticket.suggestion.new` | `[Siu Tin Dei] [{ticket}] New Place Suggestion: {organisation}` | `[Siu Tin Dei] Place suggestion: {organisation} ({ticket})` | Notice | Siu Tin Dei Notices | none |
| `std.ticket.feedback.new` | `[Siu Tin Dei] [{ticket}] New Feedback: {organisation}` | `[Siu Tin Dei] Feedback: {organisation} ({ticket})` | Notice | Siu Tin Dei Notices | none |
| `std.ticket.access-request.decided` | `[Siu Tin Dei] [{ticket}] Your Access Request Has Been Approved` or Declined | `Your access request was approved ({ticket})` or `was declined ({ticket})` | Transactional | Siu Tin Dei | `SUPPORT_EMAIL` |
| `std.ticket.suggestion.decided` | `Your place suggestion {ticket} has been approved!` or `Update on your place suggestion {ticket}` | `Your place suggestion was approved ({ticket})` or `An update on your place suggestion ({ticket})` | Transactional | Siu Tin Dei | `SUPPORT_EMAIL` |
| `std.ticket.feedback.decided` | `Your feedback has been approved! [{ticket}]` or `Update on your feedback [{ticket}]` | `Your feedback was approved ({ticket})` or `An update on your feedback ({ticket})` | Transactional | Siu Tin Dei | `SUPPORT_EMAIL` |
| `std.auth.sign-in` | `Your Siu Tin Dei sign-in link` | `Your sign-in code` | Account | Siu Tin Dei | the sender address |

`std.auth.sign-in` is sent by `docs/plans/2026-12-12-mail-preview-sign-in.md`. The owner approved that send, including the subject change, on 12 Dec 2026.

Customer staging uses `MAIL_STAGING_TO` when `MAIL_ENVIRONMENT=staging`. This
stack is production unless that env is set. No CDK change.

## Non-goals

- Evolve Sprouts messages
- CDK, IAM, deploy workflows, hooks, the PII denylist
- Gallery, samples, snapshots, or `ci_fixture` from the kit
- Copy edits to the body (except HTML-escaping in the kit renderer)

## Files

- `docs/plans/2026-12-11-mail-kit-siutindei.md` (this plan)
- `docs/plans/README.md` (index row)
- `backend/src/app/mail_kit/` (nine copied modules, byte-for-byte)
- `backend/src/app/mail_kit.sha256` (SHA256 of those nine files)
- `backend/src/app/services/email.py` (wrap `submit` / `send`, staging, SES raw)
- `backend/src/app/templates/access_request.py`
- `backend/src/app/templates/suggestion.py`
- `backend/src/app/templates/feedback.py`
- `backend/src/app/templates/request_decision.py`
- `backend/src/app/templates/__init__.py`
- `backend/src/app/templates/email_templates.py`
- `backend/src/app/api/admin_ticket_notifications.py`
- `backend/lambda/manager_request_processor/handler.py`
- `backend/pyproject.toml` (exclude the copied kit from ruff and mypy)
- `tests/conftest.py` (put `backend/src/app` on `sys.path` so `mail_kit` imports)
- `tests/test_mail_kit_checksum.py`
- `tests/test_ticket_email_escaping.py`
- `tests/test_ticket_decision_reply_to.py`
- `tests/test_ticket_mail_subjects.py`
- `tests/test_mail_kit_send.py`
- `docs/architecture/lambdas.md`
- `docs/architecture/aws-messaging.md`
- `docs/architecture/organization-suggestions.md`

The kit imports itself as `mail_kit`. Callers insert `backend/src/app` on
`sys.path` and import `mail_kit`, never `app.mail_kit`. Lambda
`PYTHONPATH` stays `/var/task/src`; `email.py` adds the `app` directory at
import time. No infrastructure edit.

IAM already grants `ses:SendEmail` and `ses:SendRawEmail`. The kit's SES
payload is the v2 `send_email` shape (`FromEmailAddress`, `Content.Raw`).
The wrapper presents that shape and calls SES v1 `send_raw_email` with the
bare From address, so the MIME display name never becomes the SES Source.

## Invariants this change preserves

- Body wording stays. Form input is never markup: the kit renderer is the
  only HTML escape.
- Customer subjects have no exclamation mark and no square brackets.
- `send` / `submit` do not raise. A failed customer send is a result, logged
  with catalogue id and SES error code, never an address.
- SES gets the bare From address. Display name only in MIME From.
- One success log line: catalogue id, SES id, recipient count.
- Unused `SES_TEMPLATE_*` branches are removed. No stack sets them.
- Decisions have Reply-To when `SUPPORT_EMAIL` is set.
  `tests/test_ticket_decision_reply_to.py` keeps that assertion.
- Internal new-ticket notices are English. Decisions stay English.
- The Questions line on decisions names the support mailbox.
- Sign-in is untouched. No red path is written.
- Tests use `example.com`. No real PII.
- Production attestation, SSL, and secrets handling are untouched.

## Done when

- `PYTHONPATH=backend/src:backend pytest tests/test_mail_kit_checksum.py tests/test_ticket_mail_subjects.py tests/test_ticket_email_escaping.py tests/test_ticket_decision_reply_to.py tests/test_mail_kit_send.py` passes
- `python3 -m pre-commit run ruff-format --all-files` (kit files excluded)
- `pre-commit run check-pii --all-files`, `check-file-length --all-files`,
  `check-test-focus --all-files`
- Pull request open against main, not merged, not deployed

## Rollback

Revert the branch. Subjects and senders return to the previous templates.
No schema, API, or infrastructure change.

## Open questions

- None. `MAIL_ENVIRONMENT` / `MAIL_STAGING_TO` are read at send time; this
  stack stays production until those env vars are set by hand.
