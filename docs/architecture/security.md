# Security Guidelines

This document outlines security best practices and requirements for the Siu Tin Dei project. All contributors must follow these guidelines.

## Table of Contents

- [Secrets Management](#secrets-management)
- [Logging Security](#logging-security)
- [Authentication Security](#authentication-security)
- [API Security](#api-security)
- [Infrastructure Security](#infrastructure-security)
- [Code Review Checklist](#code-review-checklist)
- [Agent harness](#agent-harness)
- [Reporting Security Issues](#reporting-security-issues)

---

## Secrets Management

### DO NOT

- **Never** hardcode secrets, API keys, passwords, or tokens in source code
- **Never** commit `.env` files, keystores, or credential files
- **Never** log secrets or tokens (even partially)
- **Never** include secrets in error messages returned to clients

### DO

- Use AWS Secrets Manager for database credentials and the OpenRouter API key (`OpenRouterApiKey`, noEcho, secret `openrouter-api-key`). The parameter default is `pending`, and an empty value stores that same placeholder so the stack can deploy before the key exists.
- The Google Places API key (`GooglePlacesApiKey`, noEcho) is a CloudFormation parameter passed through as the admin Lambda environment variable `GOOGLE_PLACES_API_KEY`. It is not stored in Secrets Manager. Pin lookup sends it as the `X-Goog-Api-Key` header, never in the URL, because the HTTP proxy logs URLs. An empty value disables Google lookup. Restrict the key to Places API (New). `lambda:GetFunctionConfiguration` can read the variable, so the key stays limited to that API.
- Category suggestion and category-check prompts redact emails and phone numbers before they leave the VPC. `provider.data_collection` stays `deny` unless an admin turns that setting off.
- Use GitHub Secrets for CI/CD sensitive values
- Use CDK parameters with `noEcho: true` for secrets
- Use environment variables at runtime

### Example - CDK Parameter for Secrets

```typescript
const secretParam = new cdk.CfnParameter(this, "MySecret", {
  type: "String",
  noEcho: true,  // REQUIRED for secrets
  description: "Description without revealing the secret type",
});
```

---

## Logging Security

### PII Protection

Email addresses and other personally identifiable information (PII) must be masked in logs to comply with privacy regulations (GDPR, etc.).

### DO NOT

```python
# BAD - exposes email in logs
logger.info(f"User signed up: {email}")
logger.warning(f"Failed login for {user_email}")
```

### DO

```python
from app.utils.logging import mask_email, mask_pii, hash_for_correlation

# GOOD - masks PII
logger.info(f"User signed up: {mask_email(email)}")  # Output: jo***@***.com

# GOOD - use hash for correlation
correlation_id = hash_for_correlation(email)
logger.info(f"Processing request", extra={"correlation_id": correlation_id})

# GOOD - mask other PII
logger.info(f"User ID: {mask_pii(user_id)}")  # Output: abc1***
```

### Available Utilities

| Function | Purpose | Example Output |
|----------|---------|----------------|
| `mask_email(email)` | Mask email addresses | `jo***@***.com` |
| `mask_pii(value)` | Mask any PII | `abc1***` |
| `hash_for_correlation(value)` | Hash for log correlation | `a1b2c3d4e5f6` |

### Print Statements

**Never use `print()` in production code.** Always use structured logging:

```python
# BAD
print(f"Processing user {user_id}")

# GOOD
from app.utils.logging import configure_logging, get_logger
configure_logging()
logger = get_logger(__name__)
logger.info("Processing user", extra={"user_id_masked": mask_pii(user_id)})
```

---

## Authentication Security

### OTP/Code Generation

**Always use cryptographically secure random for security tokens.**

```python
# BAD - predictable, not secure
import random
code = "".join(random.choice(string.digits) for _ in range(6))

# GOOD - cryptographically secure
import secrets
code = "".join(secrets.choice(string.digits) for _ in range(6))
```

### Device Attestation

The device attestation authorizer has two modes:

| Mode | `ATTESTATION_FAIL_CLOSED` | Behavior |
|------|---------------------------|----------|
| **Production** | `true` (default) | Denies requests when attestation is not configured |
| **Development** | `false` | Allows requests without attestation |

**WARNING:** Always use `ATTESTATION_FAIL_CLOSED=true` in production environments.

The public website does not mint App Check JWTs. It sends
`NEXT_PUBLIC_DEVICE_ATTESTATION_TOKEN` (the `PublicWwwAttestationToken` CDK
parameter) as `x-device-attestation`. The authorizer accepts that value only
when the request also includes `X-Origin-Verify` equal to
`PublicWwwOriginVerifySecret`. CloudFront sets that header on the search and
listing-events origins when the secret is non-empty, and omits it otherwise.
It is not in the viewer header allow-list, so a browser cannot supply it, and
it is not an API Gateway identity source, because mobile clients do not send
it. A missing identity source would be rejected with 401 before the authorizer
runs. Rotation keeps the previous token and origin secret accepted until the
CloudFront distribution and the website bundle have both moved to the new
values.

### CDK Configuration

```typescript
const deviceAttestationFailClosed = new cdk.CfnParameter(
  this,
  "DeviceAttestationFailClosed",
  {
    type: "String",
    default: "true",  // Secure default
    allowedValues: ["true", "false"],
    description: "SECURITY: Must be 'true' in production.",
  }
);
```

### Partner API keys

The `/v1/partner/*` endpoints are authenticated with custom API keys sent
in the `Authorization: Bearer` header:

- Keys are generated with the `secrets` module
  (`stk_<43 urlsafe characters>`) and only a **SHA-256 hash** is stored in
  the `api_keys` table. The plaintext is returned once at creation and
  never logged.
- A dedicated in-VPC Lambda request authorizer
  (`PartnerApiKeyAuthorizerFunction`) validates the hash against the
  database and rejects revoked or expired keys. Authorizer results are
  cached for 5 minutes, which bounds how long a revoked key keeps working.
  The construct id stays `PartnerApiKeyAuthorizerReplaced`, so this
  updates the authorizer created for the legacy header instead of
  replacing it again.
- Keys carry a scope (`read` = GET only, `crud` = full CRUD) and an
  optional organization scope. Because the cached Allow policy covers all
  partner routes, **scope is re-checked before dispatch, and a route
  marked full-access rejects an organization-scoped key in the route
  table and again in the handler** (defense in depth, same pattern as
  the Cognito group checks). A full-access key lists every organization
  review status and can read pending name-cleanup proposals and
  category-check reviews. A full-access `crud` key is the partner
  equivalent of an admin: it can decide category-check reviews, merge
  organizations, approve or reject an organization (approve accepts
  `force`, which releases the organization while blockers remain), read and run website enrichment (including apply,
  dismiss, and enrichment settings), manage activity categories, and
  post a catalog import file at `POST /v1/partner/imports`. The file
  cannot set parent verification or review status. Query flags can
  verify and approve only organisations that request created, and
  approval still stops on release blockers. A repeat of the same
  request returns the stored import job and does not change an
  organisation an admin already rejected. The route records an
  import job (source `partner`), queues the same data-quality run as
  the Imports page, and enqueues category enrichment. It bundles
  steps this key can already do one organisation at a time. Public
  search hides an eat listing until the organisation is
  parent-verified. The approval gate applies only when
  `ORG_REVIEW_GATE_ENABLED` is true.
  A full-access `read` key can list and fetch categories. A `read` key
  is rejected on organization approval, organization rejection, category writes, and those
  enrichment routes, including GET.
  Merge moves API keys onto the survivor and cannot be undone.
  Org-scoped keys only see that organization's proposals and reviews,
  and those write, approval, rejection, enrichment, and category routes return `403`.
- Writes performed with a key are attributed to `api-key:<id>` in the
  audit log. Organization merge, organization approval, organization rejection, and website
  enrichment use the authorizer `userSub` when it is present, and
  `api-key:<id>` when `userSub` is omitted.
- Admins manage keys via `/v1/admin/api-keys` (generate, list, revoke);
  revocation is a soft delete so the audit trail is preserved.

### JWT validation

Authorizers may decode a JWT payload **without** verifying the signature
so they can read the `iss` claim and select the correct JWKS URL. Those
unverified claims are **not** trusted. `decode_and_verify_token()` in
`backend/src/app/auth/jwt_validator.py` then verifies the signature
(RS256), issuer, and expiry against that JWKS before any claim is used.

JWT authorizers (device attestation, admin, manager, user) run **outside
the VPC** so they can fetch public JWKS. The VPC has no NAT Gateway.
In-VPC Lambdas call Cognito through the AWS/HTTP proxy instead — see
[`decisions.md`](./decisions.md#aws--http-proxy) and
[`lambdas.md`](./lambdas.md).

The `importer` Cognito group can call catalog import and owner-UI
listing routes: `POST /v1/admin/imports`,
`POST /v1/admin/imports/presign`, `GET /v1/admin/imports/{job_id}`,
`GET /v1/admin/organizations` (lookup by `place_id` or `source_id`
only; a full list is 403), `GET` and `PATCH /v1/admin/organizations/{id}`,
and `GET`/`POST /v1/admin/organizations/{id}/enrichment`.
Those routes reuse `AdminGroupAuthorizer` with `IMPORTER_GROUP` so a
second authorizer Lambda is not required (CloudFormation 500-resource
cap). An importer Allow policy lists those method ARNs only — it does
not use the cached ``/*`` wildcard, so a 5-minute authorizer cache
after presign cannot authorize other admin routes. The handler still
re-checks `_is_importer` / `_is_admin`.
Importer-only tokens upsert catalog rows by `place_id` then
manager+name. A match owned by another manager is skipped with
`managed by provider`. `BOARD_CATALOG_MANAGER_ID`, when set, rejects
payload `manager_id` values that are not the catalog manager.
`closed_permanently` updates an existing match and does not create.
Activity-to-venue links use the single venue from this import payload,
not other venues already on the org. Import never writes `manager_id`
on update. The importer app
client enables `ALLOW_ADMIN_USER_PASSWORD_AUTH` for
`AdminInitiateAuth`, is not the public OAuth client, sets
`preventUserExistenceErrors=ENABLED`, enables token revocation, and uses
60-minute access/ID tokens with a 1-day refresh token.

### Edge caching of the public search endpoint

`GET /v1/public/activities/search` is cached at the CloudFront edge via the
public-website distribution (see
[`public-www.md`](./public-www.md#search-api-edge-caching)). On a cache **hit**,
CloudFront serves the response without re-invoking the origin, so the
per-request `x-api-key` and `x-device-attestation` checks are **not** enforced
for cached entries. This is acceptable because:

- These controls are **anti-abuse / rate-limiting**, not data protection — the
  search results are public.
- The website proxies `/v1/public/activities/search` (viewer paths rewrite
  to it); admin endpoints
  (`/v1/admin/*`) are never reachable through the website domain.
- Edge abuse protection for this cached path is Cloudflare's rate limit
  and custom rules. The CloudFront WAF WebACL is detached from the
  public website distributions while the origin lock is on. The regional
  API WAF still covers direct calls to the API host.
- On a cache **miss**, the request is forwarded to the API Gateway origin with
  the auth headers intact, where the device-attestation authorizer and API key
  are enforced as normal. CloudFront also sends `X-Origin-Verify`. Direct
  calls to the API host that present only the public website token are denied.

The cache key includes all query strings but **no** request headers, so a
single cached response is shared across callers (no per-token cache
fragmentation, no leakage of caller-specific data).

Successful public searches send `Cache-Control: public, max-age=60,
s-maxage=300`. Error responses and partner search
(`/v1/partner/activities/search`, which can be organization-scoped)
keep `no-store`. Search responses do not include `manager_id`.

---

## API Security

### CORS Configuration

**Never use `Cors.ALL_ORIGINS` in production.** Always restrict to specific allowed origins.

```typescript
// BAD - allows any website to make requests
defaultCorsPreflightOptions: {
  allowOrigins: apigateway.Cors.ALL_ORIGINS,
}

// GOOD - restrict to specific origins, concrete at synth time
const corsAllowedOrigins = resolveCorsAllowedOrigins(this);

defaultCorsPreflightOptions: {
  allowOrigins: corsAllowedOrigins,
}
```

### Default Allowed Origins

`resolveCorsAllowedOrigins()` in `api-stack.ts` reads the
`corsAllowedOrigins` CDK context first, then `CORS_ALLOWED_ORIGINS`. When
neither is set, it uses:
- `capacitor://localhost`
- `ionic://localhost`
- `http://localhost` and `http://localhost:3000` (for development)
- `https://admin.siutindei.com`
- `https://api.siutindei.com`

### API WAF

A regional WAF web ACL (`lxsoftware-siutindei-api-waf`) on the `prod`
stage evaluates three rules.

`AWSManagedRulesKnownBadInputsRuleSet` (priority 0) blocks known
malicious inputs on every request, including Log4j2 JNDI message lookups
(CVE-2021-44228). The group keeps its own block actions.

The session rule (priority 1) limits each signed-in session to 300
requests per 60 seconds on `/v1/admin/*`, `/v1/manager/*`, and
`/v1/user/*`. All three are served by the admin Lambda, so one looping
browser tab cannot exhaust its concurrency. The key is the
`Authorization` header, the same key the JWT authorizers cache on.
Requests without that header are not counted.

The partner rule (priority 2) applies the same limit on
`/v1/partner/*`. Its key is the `authorization` header. WAF logs
redact that header along with `authorization` and `cookie`.

- A rate-limited request gets HTTP 429, `Retry-After: 60`, the admin web
  CORS origin, and `{"error": "Too many requests. Wait a minute and try again."}`.
- The rate rule needs roughly 30 to 60 seconds to start blocking. Short
  bursts still reach the Lambda.
- Rate-limit blocks alarm on the ops-alerts topic
  (`lxsoftware-siutindei-api-session-rate-limit-alarm`).
- Known-bad-inputs blocks use that rule group's own block response.
  They are counted on `lxsoftware-siutindei-api-known-bad-inputs` and do
  not raise the rate-limit alarm.

### Input Validation

Always validate and sanitize user input:

```python
from app.utils.validators import validate_uuid, validate_email, sanitize_string

# Validate UUIDs
entity_id = validate_uuid(request_id, field_name="id")

# Validate emails
email = validate_email(user_email)

# Sanitize strings with length limits
description = sanitize_string(user_input, max_length=1000)
```

### Error Responses

**Never expose internal error details to clients.**

```python
# BAD - exposes internal details
return {"error": str(exception), "traceback": traceback.format_exc()}

# GOOD - generic error message
logger.exception("Internal error")  # Log details internally
return {"error": "Internal server error"}  # Generic response to client
```

---

## Infrastructure Security

### IAM Permissions

- Use least-privilege IAM roles
- Use OIDC for GitHub Actions (no long-lived AWS keys)
- Scope permissions to specific resources

### Public asset buckets

`OrganizationImagesBucket` (`lxsoftware-siutindei-org-media-{account}-{region}`)
is **intentionally public** so organization logos and photos can be
served directly. This is a product decision, not an accidental exposure.

Mitigations already in place:

- `BLOCK_ACLS` — public read is bucket-policy only, not object ACLs
- `enforceSSL` and versioning
- Access logging to `OrganizationImagesLogBucket`

Public-www and admin-web static assets use CloudFront (OAI), not this
bucket. Serving org media through CloudFront + OAC is an optional later
enhancement (private bucket, edge cache), not a current security
regression. See [`aws-assets-map.md`](./aws-assets-map.md) and
`backend/infrastructure/.checkov.yaml`.

### Database Security

- Always use SSL: `sslmode=require`
- Prefer IAM authentication for RDS Proxy
- Use separate database users for different access levels:
  - `siutindei_app` - read-only for search
  - `siutindei_admin` - read-write for admin
- The CDK-managed Aurora cluster enables the RDS HTTP Data API
  (`enableDataApi: true`). That is an AWS HTTPS API (`rds-data`)
  authenticated with IAM plus Secrets Manager, not a public SQL
  port. Product Lambdas must keep using RDS Proxy; do not grant
  `rds-data:*` to those functions. The lx-software Executive Board
  `AdminApiFn` is the intended Data API caller.
- `POST /v1/listing-events` is public telemetry (API key + device
  attestation, same anti-abuse model as search). Accept only
  enumerated event types; do not persist search terms, names, or
  other PII. CloudFront caches this path never. The board already
  has GA4; do not copy GA4 into Aurora.
- If importing an existing Secrets Manager credential secret encrypted
  with a customer-managed KMS key, ensure Lambda roles can decrypt it
  (set `EXISTING_DB_CREDENTIALS_SECRET_KMS_KEY_ARN` or use auto-detect).

### Dependency vulnerability handling

- Dependabot version updates cover GitHub Actions, pre-commit, pip
  (`/backend`), pub (`/apps/siutindei_app`), and npm
  (`/backend/infrastructure`, `/apps/public_www`, `/apps/admin_web`).
  The `actions-pin` group updates `lx-software-ltd/actions` workflow
  SHAs and the `.pre-commit-config.yaml` rev together. Every entry sets
  a 7-day cooldown. Only `lx-software-ltd/actions` is excluded, because
  the two updaters apply the cooldown differently to its SHA (see
  `decisions.md`).
- Public-www production Highs are gated by `npm run audit:deps:prod`
  (`npm audit --omit=dev --audit-level=high`).
- `extract-zip` (GHSA-jmr9-qjv8-65gv) stays overridden in
  `/apps/public_www` to `@electron-internal/extract-zip` 1.0.5.
  Upstream npm has no release past 2.0.1. `@lhci/cli` 0.16 /
  Lighthouse 13 no longer depends on it. Do not run
  `npm audit fix --force` (it downgrades `@lhci/cli` to 0.6.1).
- `js-yaml` 3.x and 4.x are pinned to 3.15.2 and 4.3.2
  (CVE-2026-84375). `@lhci/cli` 0.16 nests js-yaml 5, where merge
  keys are off unless `YAML11_SCHEMA` is selected. That line is
  pinned to 5.5.0, which includes the 5.4.1 empty-merge budget.
- `aws-cdk-lib` 2.278.0 bundles `minimatch` 11.0.9. That release is past
  GHSA-g3hv-75wg-m249 and still inside GHSA-3924-r96c-gp9w
  (`<=11.0.9`). `postinstall` copies the direct `minimatch` dependency
  over the bundle only when that copy is below 11.0.10, and it does not
  rewrite `package-lock.json`. The committed lockfile entry stays at
  least 11.0.10, and `test:infra` fails if either the installed copy or
  that entry falls below 11.0.10. Do not ignore
  `minimatch` in Dependabot: an ignore of every version fails the
  security job with `all_versions_ignored`. Keep `aws-cdk-lib` at
  2.265.0+ so the bundled `brace-expansion` is 5.0.9
  (GHSA-rgw5-rvv9-x895).

### Semgrep OSS

SAST is the `semgrep` job in `.github/workflows/security.yml`, named
`semgrep/ci`. `security-summary` needs it, so a failure blocks the merge.
Packs: `p/python`, `p/javascript`, `p/security-audit`, `p/secrets`,
`p/owasp-top-ten`. SARIF category stays `semgrep`. The action also uploads
the previous category `.github/workflows/security.yml:semgrep`.
`--exclude-rule` skips `dynamic-urllib-use-detected` (`cfn_response.py`
HTTPS/.amazonaws.com URL check) and `gha-curl-pipe-shell` (false-positive
Bash parse of GitHub `${{ }}` in workflow `run:` blocks; those SARIF
warnings were surfacing on the Code Scanning tool-status page).

### Personal data in source

Personal names, phone numbers, personal inboxes, street addresses, bank
account numbers, and business-registration numbers stay out of source and
docs. The `pii-denylist` action and the `check-pii` pre-commit hook
compare normalized text to the SHA-256 organisation list in
`lx-software-ltd/actions` (digests only; a hit is a path and line).
Extra digests, if any, go in `scripts/pii-denylist.sha256`.
Role mailboxes (`hello@`, `support@`, `no-reply@`) remain. Pre-commit
runs the hook. The Test workflow and Security Scanning run the action. Git author
trailers are outside the check. The scanned suffixes are `.py`, `.ts`, `.tsx`,
`.js`, `.mjs`, `.dart`, `.sql`, `.md`, `.mdc`, `.yml`, `.yaml`, `.sh`,
`.html`, and `.css`. Parameter JSON is outside that list; do not commit
personal inboxes there either. `FallbackManagerEmail` in
`backend/infrastructure/params/production.json` is empty and matches the
CDK default.

### Gitleaks Secret Scanning

Secret Scanning in `.github/workflows/security.yml` runs the shared
`lx-software-ltd/actions/gitleaks` action. That action downloads the
MIT-licensed `gitleaks` CLI at a pinned version and checks its SHA-256.
It does not read `GITLEAKS_LICENSE`. The secret has been removed from
this repository. The licensed `gitleaks/gitleaks-action` is not used,
because Dependabot `pull_request` runs cannot read Actions secrets.

### GitHub Workflow Permissions

Always use minimal permissions:

```yaml
permissions:
  contents: read  # Minimum required
  id-token: write  # Only if using OIDC
```

---

## Code Review Checklist

Before approving any PR, verify:

### Secrets
- [ ] No hardcoded secrets, API keys, or passwords
- [ ] New secrets use appropriate storage (Secrets Manager, GitHub Secrets)
- [ ] CDK parameters for secrets have `noEcho: true`

### Logging
- [ ] No PII (emails, names, etc.) logged without masking
- [ ] No denylisted personal data in source (the `pii-denylist` action)
- [ ] No `print()` statements in production code
- [ ] Error messages don't expose internal details

### Authentication
- [ ] Security tokens use `secrets` module, not `random`
- [ ] Device attestation uses fail-closed mode in production

### API
- [ ] CORS restricted to specific origins (not `ALL_ORIGINS`)
- [ ] Input is validated before processing
- [ ] Error responses don't leak internal details

### Infrastructure
- [ ] IAM permissions follow least-privilege
- [ ] Database connections use SSL
- [ ] Workflow permissions are minimal

---

## Agent harness

The board runner and interactive agents share one red-zone map,
`docs/architecture/zones.md`, enforced by `scripts/ci/board_policy.py`.
Admin auth, mobile auth, authorizers, the AWS proxy, database
migrations, CDK, deploy scripts, `shared/` fixtures, and PII tooling
are red. Content-kind briefs are exempt and confined to `content/**`.

`.cursor/hooks/guard_shell.py` denies force-push, pushes to `main` or
`staging`, hard reset, recursive delete outside `/tmp`, destructive
SQL, `cdk deploy`/`destroy`, and `aws delete-*` before the command
runs. The checkout step in `board-agent.yml` does not persist
credentials; the commit step sends the token only on `git fetch` and
`git push`.

Rule bullets cite a commit or `convention`. `scripts/validate_agent_rules.py`
rejects a `[why:]` tag whose commit does not exist.

## Reporting Security Issues

If you discover a security vulnerability, please:

1. **Do not** create a public GitHub issue
2. Contact the maintainers privately
3. Provide details about the vulnerability and steps to reproduce

---

## References

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [AWS Security Best Practices](https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/welcome.html)
- [GDPR Logging Requirements](https://gdpr.eu/article-32-security-of-processing/)
