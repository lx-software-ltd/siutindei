# Plan: Escape ticket mail and add Reply-To to decision mail

**Status**: Done
**Zone**: yellow

## Goal

- Ticket emails escape every value they put into HTML. Organisation
  names, request messages, admin messages, place fields, feedback text,
  labels, and submitter emails reach the HTML part through
  `html.escape(value, quote=True)`. The plain-text part keeps the
  original value.
- A carriage return or line feed in a value that the subject carries is
  replaced with a space, so it cannot reach the `Subject` header.
- Decision emails to customers (access request, place suggestion, and
  feedback) carry `Reply-To` set to the configured support mailbox. The
  admin Lambda already receives `SUPPORT_EMAIL`. When it is unset, the
  mail goes out without `Reply-To`.
- `send_email()` and `send_templated_email()` take an optional
  `reply_to`. Callers that leave it out send the same request as before.

## Non-goals

- Changing subject wording, layout, or copy
- Changing the sign-in mail under `backend/src/app/auth/`
- Changing CDK, SES identities, or deploy workflows
- Adding `Reply-To` to the new-ticket notifications sent to support
- Removing unused template helpers

## Files

- `backend/src/app/templates/escaping.py`
- `backend/src/app/templates/access_request.py`
- `backend/src/app/templates/request_decision.py`
- `backend/src/app/templates/suggestion.py`
- `backend/src/app/templates/feedback.py`
- `backend/src/app/services/email.py`
- `backend/src/app/api/admin_ticket_notifications.py`
- `tests/test_ticket_email_escaping.py`
- `tests/test_ticket_decision_reply_to.py`
- `docs/architecture/lambdas.md`

`backend/lambda/manager_request_processor/handler.py` builds no HTML of
its own. It renders through the templates, so it needs no edit.

## Invariants this change preserves

- Plain-text bodies show what the user typed
- Markup the templates write themselves (tables, styles, status colours)
  is unchanged
- SES template data stays unescaped except the prebuilt
  `admin_message_row` HTML fragment, because SES templates escape
  `{{value}}` themselves
- A failed or skipped decision email does not fail the ticket review
- Production attestation and secrets handling are untouched

## Done when

- `PYTHONPATH=backend/src:backend pytest tests/test_ticket_email_escaping.py tests/test_ticket_decision_reply_to.py` passes
- `PYTHONPATH=backend/src:backend python3 -m pytest tests backend` passes
- `pre-commit run ruff --all-files`, `pre-commit run ruff-format --all-files`,
  `pre-commit run mypy --all-files`, `pre-commit run check-pii --all-files`,
  `pre-commit run check-file-length --all-files`, and
  `pre-commit run check-test-focus --all-files` pass

## Rollback

Revert the branch. No data, API, or infrastructure change.

## Open questions

- None. `SUPPORT_EMAIL` is already set on the admin Lambda.
