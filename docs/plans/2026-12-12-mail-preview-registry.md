# Plan: Siu Tin Dei customer mail previews

**Status**: In progress
**Zone**: yellow

## Goal

Copy `preview.py` into the kit and register the customer mails the preview workflow can render: the three `std.ticket.*.decided` messages and `std.auth.sign-in`. Each entry calls the builder production uses. The export script writes the `.eml` files. `scripts/mail/customer-ids.txt` lists the four catalogue ids.

The workflow is `.github/workflows/mail-preview.yml`. On 13 Dec 2026 the owner approved adding it in this change. It installs `backend/requirements.txt` before the export. `requirements-core.txt` does not include boto3, and the ticket templates import it through `app.services.email`. `requirements.txt` includes `requirements-admin.txt`, which pins boto3.

`senders` are `no-reply@siutindei.com` and `hello@siutindei.com`. `allowed-addresses` are `hello@siutindei.com` and `support@siutindei.com`. `link-hosts` is empty because the sign-in link is on `example.com`.

A pull request or a push to `main` runs the workflow when one of these paths changes:

- `backend/src/app/templates/**`
- `backend/src/app/mail_kit/**`
- `backend/src/app/auth/passwordless.py`
- `backend/src/app/mail_previews.py`
- `scripts/mail/**`
- `backend/requirements.txt`
- `backend/requirements-admin.txt`
- `backend/requirements-core.txt`
- `.github/workflows/mail-preview.yml`

Every `lx-software-ltd/actions` pin moves to `9d9c8edff267f7386e01f311b9f6fb4fa987a708` (`main` 2026-12-12). Conformance allows one actions commit, and the previous pin does not contain the mail-preview action. The workflow templates other than `mail-preview.yml` are unchanged. In that revision, `setup-node` uses actions/setup-node v7.2.0 and `aws-oidc` uses aws-actions/configure-aws-credentials v6.3.2. On 13 Dec 2026 the owner approved agent edits under `.github/`, which covers this pin move, including the deploy workflows.

## Non-goals

- The send-only role, the GitHub environment, and the first send. Those are the next phase, and the role is red.
- Making `reviewed_at` readable in the production mail. The preview uses `isoformat()`, which is what `admin_ticket_notifications.py` passes today.
- The older kit drift in `__init__.py`, `build.py`, and `send.py`. Those files already differ from lx-software main, and this change does not touch them.

## Files

- `backend/src/app/mail_kit/preview.py` (copied)
- `backend/src/app/mail_kit.sha256` and `tests/test_mail_kit_checksum.py`
- `backend/src/app/mail_previews.py`
- `scripts/mail/export_previews.py`
- `scripts/mail/customer-ids.txt`
- `tests/test_mail_previews.py`
- `.github/workflows/mail-preview.yml`
- Every other workflow under `.github/workflows/`, `.pre-commit-config.yaml`, and `tests/test_dependabot_batch_workflow.py` (the actions pin)
- `docs/plans/2026-12-12-mail-preview-registry.md` (this note)

## Invariants this change preserves

The nine existing kit files keep their checksums. The registry does not call SES. Ticket text, the sign-in code, and the sign-in link stay fictional. The role addresses are the production ones already in `production.json`: `SesSenderEmail`, `SupportEmail`, and `AuthEmailFromAddress`. A test reads those three keys and compares them with the registry.

`reviewed_at` is `2026-12-01T08:15:30.123456+00:00`, the value `datetime.isoformat()` produces. One declined access-request preview includes a two-sentence admin note. One suggestion preview uses a long organisation name.

## Done when

`pytest tests/test_mail_previews.py tests/test_mail_kit_checksum.py tests/test_passwordless_mail.py` passes. The export writes one file per preview and the catalogue ids match `customer-ids.txt`. Workflow conformance accepts `mail-preview.yml`.

## Rollback

Revert the commit. The kit returns to nine files. Nothing is sent.

## Open questions

None.
