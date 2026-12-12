# Plan: Siu Tin Dei mail preview send-only role

**Status**: In progress
**Zone**: red

The owner said "do it" on 12 Dec 2026. That approves this red phase from `docs/plans/2026-12-12-mail-preview-sign-in.md`: a send-only role with a `Null` condition on `ses:Recipients`, then the `mail-preview` environment, the `CDK_PARAM_MAIL_PREVIEW_TO` secret, and the `MAIL_PREVIEW_ROLE_NAME` variable.

## Goal

`SiutindeiMailPreviewRole` can send the customer preview only to `MailPreviewTo`. The trust is the immutable subject for the `mail-preview` environment. The policy is `ses:SendEmail` and `ses:SendRawEmail` on `Resource: *`, because an identity ARN denies a raw send whose MIME From carries a display name. Conditions:

- `ses:FromAddress` is `SesSenderEmail` or `AuthEmailFromAddress` (`no-reply@siutindei.com` and `hello@siutindei.com` in production).
- `ForAllValues:StringEquals` on `ses:Recipients` is `MailPreviewTo`.
- `Null` on `ses:Recipients` is `false`, so a request that omits the recipient key does not pass.

An empty `MailPreviewTo` matches no recipient. `noEcho` hides the parameter in CloudFormation events. The address remains in the deployed IAM policy.

## Non-goals

- `mail-preview.yml`. A person adds it. Its `senders` must be the same two addresses. Its `allowed-addresses` must include `hello@siutindei.com` and `support@siutindei.com`.
- The first preview send.
- Changing the auth or ticket send grants.

## Files

- `backend/infrastructure/lib/mail-preview-role.ts`
- `backend/infrastructure/lib/api-stack.ts`
- `backend/infrastructure/test/mail-preview-role.test.ts`
- `backend/infrastructure/params/production.json`
- `backend/infrastructure/params/README.md`
- `docs/architecture/setup.md`
- `.github/workflows/deploy-backend.yml`
- `.github/workflows/cdk-diff.yml`
- `docs/plans/2026-12-12-mail-preview-role.md` (this note)

## Invariants this change preserves

The role cannot send to any address except `MailPreviewTo`. It cannot assume from a pull request. Deleting the secret does not clear a deployed address: the deploy script drops an empty value, and CloudFormation keeps an omitted parameter. Unset `MAIL_PREVIEW_ROLE_NAME` to stop sends. The two sender lists, this policy and the workflow a person adds, fail closed if they diverge.

## Done when

`npm run build` and `npm run test:infra` pass in `backend/infrastructure`. The synthesized policy has the `Null` condition and the exact trust subject.

## Rollback

Revert the commit and deploy the backend. The role goes away. No mail path changes until that deploy.

## Open questions

The test inbox is the owner's secret `CDK_PARAM_MAIL_PREVIEW_TO`. This change does not choose that address.
