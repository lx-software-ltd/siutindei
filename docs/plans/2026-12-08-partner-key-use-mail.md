# Plan: Partner key use mail

**Status**: Landed in this change
**Zone**: yellow for the partner route handler. The invoke permission is infrastructure, approved for this report.

## Goal

A request handled by the partner routes reports that key use to the LX Software mailer. The mail is the existing `Partner key used` message. This repository does not send it.

## Non-goals

- Editing `backend/src/app/auth/**`, the authorizers, or `backend/lambda/aws_proxy/**`.
- Sending the mail from this account.
- Reporting a request that has no partner key id.

## Files

- `backend/src/app/api/partner_key_notify.py`
- `backend/src/app/api/partner_routes.py`
- `tests/test_partner_key_notify.py`
- `backend/infrastructure/lib/api-stack.ts`
- `docs/architecture/database-schema.md`

## Invariants this change preserves

- A partner request still returns its current status when the report cannot be delivered.
- The report names the key id. It does not contain the bearer token.
- An empty `PARTNER_KEY_NOTIFY_FUNCTION` reports nothing.
- Read keys still cannot write. Organization scope is unchanged.

## Done when

`python3 -m pytest tests/test_partner_key_notify.py -q` shows an allowed report, a denied write report, and no report without a key. The admin function's role may invoke `/lxsoftware/partner-key-notify-function-arn`.

## Rollback

Revert the commit. This API stops reporting. The mailer stays.

## Open questions

Deploy the LX Software stack first. This stack's deploy stops when that parameter does not exist yet.
