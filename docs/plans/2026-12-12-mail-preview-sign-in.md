# Plan: sign-in mail on the mail kit

**Status**: In progress
**Zone**: red

The owner approved this on 12 Dec 2026, including the subject change from "Your Siu Tin Dei sign-in link" to "Your sign-in code". The kit forbids the brand in a customer subject. This reworks the plain-text builder on pull request 1094. It edits `backend/src/app/auth/passwordless.py`.

## Goal

The passwordless sign-in mail is a customer message on the mail kit, catalogue id `std.auth.sign-in`, so a later mail-preview registry can render it like the other customer mail.

`sign_in_mail` in `backend/src/app/templates/sign_in.py` returns a `Message` and a `Delivery`. Template `account`, brand `siutindei`, display name "Siu Tin Dei". The why clause is "because someone asked to sign in to Siu Tin Dei with this address". Blocks are a headline, one paragraph, the code, and an action only when a link exists. The paragraph is "Use the code below to finish signing in. If you did not request this, you can ignore this email." The kit lays out paragraphs before the code, so that sentence reads before the code. Reply-To is the sender address. Customer mail on this template requires one, and the auth function's sender is `hello@siutindei.com`.

`preview_sign_in_mail` takes the sender from the caller. The code is `000000`, the recipient is `parent@example.com`, and the link is built with `_build_login_link` on `https://example.com/sign-in`, so it carries the email and code query. The footer keeps the brand support address `hello@siutindei.com`, matching production. The mail-preview workflow lists that address in `allowed-addresses`.

`send_sign_in_email(email, code)` keeps its signature. It still skips the send when `SES_FROM_ADDRESS` is empty. It builds through `sign_in_mail` and sends with `app.services.email.submit`. `submit` does not raise. A result that is not `ok` raises `RuntimeError` with no address in the message, so the Cognito trigger fails.

## Customer-visible changes

- Subject: "Your sign-in code".
- HTML with the brand layout and footer, plus the plain-text part.
- The sender shows the display name "Siu Tin Dei". The bare address is what SES authorises.

## No infrastructure change

`AuthCreateChallengeFunction` already allows `ses:SendEmail` and `ses:SendRawEmail` on the sender address identity and the domain identity. `MAIL_ENVIRONMENT` is unset on that function, so `mail_environment()` stays production.

Do not set `MAIL_ENVIRONMENT=staging` on that function. Customer mail outside production is sent to `MAIL_STAGING_TO`. When that address is unset, `submit` returns not `ok` and sign-in fails. When it is set, the code goes to the staging inbox and the person who asked to sign in does not receive it.

The admin function that sends a ticket decision uses the same identity-ARN grant. A decision mail sets the display name "Siu Tin Dei" and `submit` sends raw MIME. A delivered decision in this account is the proof that this grant shape allows a raw send with a display name. This environment has no AWS credentials, so that `lx_mail_sent` id is not in this note. The owner directed the merge on 12 Dec 2026.

## Non-goals

- The preview registry, `scripts/mail/customer-ids.txt`, and `mail-preview.yml`.
- CDK, IAM, and `.github/**`.

## Files

- `backend/src/app/templates/sign_in.py`
- `backend/src/app/auth/passwordless.py`
- `tests/test_passwordless_mail.py`
- `docs/plans/2026-12-11-mail-kit-siutindei.md` (sign-in leaves the non-goals and gains a catalogue row)
- `docs/plans/2026-12-12-mail-preview-sign-in.md` (this note)

## Invariants this change preserves

`send_sign_in_email(email, code)` still skips the send when `SES_FROM_ADDRESS` is empty. `build_challenge` still returns `{"code": code}`. The builder does not call SES. The error on a refused send contains no address and no code. Fixture addresses stay on `example.com`.

## Done when

`pytest tests/test_passwordless_mail.py` passes. The subject passes the kit rules. The code and the link are in the text and the HTML. An empty link has no action. A refused send makes `send_sign_in_email` raise, and `create_auth_challenge` raises too. The preview takes its sender from the caller.

## Rollback

Revert the commit. The plain-text send comes back. No infrastructure is affected.

## After this

1. Siu Tin Dei phase 3: copy `preview.py` into the kit, add the registry (the three `std.ticket.*.decided` mails plus `std.auth.sign-in`), the export script and `customer-ids.txt`. The registry change also adds `mail-preview.yml`. It installs `backend/requirements.txt`. `allowed-addresses` includes `hello@siutindei.com` and `support@siutindei.com`.
2. Phase 4 (red): send-only role with a `Null` condition on `ses:Recipients`. Then the `mail-preview` environment, the `CDK_PARAM_MAIL_PREVIEW_TO` secret, and the `MAIL_PREVIEW_ROLE_NAME` variable.
3. Phase 5: first send with one id, then with all ids.
