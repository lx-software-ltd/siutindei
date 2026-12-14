# Plan: Siu Tin Dei mail preview send-only role

**Status**: Done. Creating the `mail-preview` GitHub environment stays an owner step.
**Zone**: red

The owner said "do it" on 12 Dec 2026. That approves this red phase from `docs/plans/2026-12-12-mail-preview-sign-in.md`: a send-only role with a `Null` condition on `ses:Recipients`, then the `mail-preview` environment, the `CDK_PARAM_MAIL_PREVIEW_TO` secret, and the `MAIL_PREVIEW_ROLE_NAME` variable.

On 13 Dec 2026 the owner confirmed that this is the approval for this phase, accepted 498 of the API stack's 500 resources, and approved the agent edits under `.github/` in this pull request. Those edits are the `CDK_PARAM_MAIL_PREVIEW_TO` lines in `deploy-backend.yml` and `cdk-diff.yml`.

## Goal

`SiutindeiMailPreviewRole` can send the customer preview only to `MailPreviewTo`. The trust is the immutable subject for the `mail-preview` environment. The policy is `ses:SendEmail` and `ses:SendRawEmail` on `Resource: *`, because an identity ARN denies a raw send whose MIME From carries a display name. Conditions:

- `ses:FromAddress` is `SesSenderEmail` or `AuthEmailFromAddress` (`no-reply@siutindei.com` and `hello@siutindei.com` in production).
- `ForAllValues:StringEquals` on `ses:Recipients` is `MailPreviewTo`.
- `Null` on `ses:Recipients` is `false`, so a request that omits the recipient key does not pass.

An empty `MailPreviewTo` matches no recipient. `noEcho` hides the parameter in CloudFormation events. The address remains in the deployed IAM policy.

The API stack goes from 496 to 498 resources. CloudFormation allows 500. The owner accepted that headroom. The next feature that adds three resources needs a nested stack before it can deploy. This change does not split the stack. A split needs a new stack in `bin/app.ts`, a place in Deploy Backend, and a change to `scripts/deploy/cdk-prepare.sh`, which today sends any unrecognised parameter to the API stack. That script is red. This role stays in the parent stack because it references the parent stack's parameters.

## Non-goals

- Splitting the API stack.
- The first preview send.
- Changing the auth or ticket send grants.
- `mail-preview.yml`. The registry change adds it. Its `senders` are `no-reply@siutindei.com` and `hello@siutindei.com`. Its `allowed-addresses` include `hello@siutindei.com` and `support@siutindei.com`. It installs `backend/requirements.txt`.

## Files

- `backend/infrastructure/lib/mail-preview-role.ts`
- `backend/infrastructure/lib/api-stack.ts`
- `backend/infrastructure/test/mail-preview-role.test.ts`
- `backend/infrastructure/package.json`
- `backend/infrastructure/scripts/assert-existing-db.ts`
- `backend/infrastructure/params/production.json`
- `backend/infrastructure/params/README.md`
- `docs/architecture/setup.md`
- `docs/architecture/aws-assets-map.md`
- `.github/workflows/deploy-backend.yml`
- `.github/workflows/cdk-diff.yml`
- `docs/plans/2026-12-12-mail-preview-sign-in.md` (the workflow is no longer reserved for a person)
- `docs/plans/2026-12-12-mail-preview-role.md` (this note)

## Invariants this change preserves

The role cannot send to any address except `MailPreviewTo`. The trust subject is `environment:mail-preview`, so a pull-request token does not match it. That holds once the environment exists with a deployment branch rule of `main`. Create the environment before setting `MAIL_PREVIEW_ROLE_NAME`. If it is missing, the first job that names it creates one with no branch rule.

The role has one attached policy, the send policy, and no managed or inline policies. Trust `StringEquals` sets `aud` to `sts.amazonaws.com` and `sub` to the environment subject. There is no `StringLike`.

Deleting the secret does not clear a deployed address: the deploy script drops an empty value, and CloudFormation keeps an omitted parameter. Unset `MAIL_PREVIEW_ROLE_NAME` to stop sends. The policy reads its senders from `SesSenderEmail` and `AuthEmailFromAddress`. The registry test compares those parameters with the preview senders.

## Done when

`npm run build` and `npm run test:infra` pass in `backend/infrastructure`. The synthesized policy has the `Null` condition, the `aud` condition, one attached policy, and the exact trust subject.

## Rollback

Revert the commit and deploy the backend. The role goes away. No mail path changes until that deploy.

## Open questions

The test inbox is the owner's secret `CDK_PARAM_MAIL_PREVIEW_TO`. This change does not choose that address. Creating the `mail-preview` environment is also the owner's step: this token cannot create it.
