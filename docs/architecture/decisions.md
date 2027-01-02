# Architecture Decisions

This document captures the agreed architecture decisions for the
Flutter mobile app, Next.js admin console, and AWS serverless backend.

## 1) Admin Web Router

**Decision:** Use Next.js App Router (React Server Components).

**Why:**
- Modern Next.js architecture (RSC, streaming, Suspense).
- Better performance and SSR defaults.
- Improved DX (layouts, loading, error boundaries).
- Best TypeScript support and forward compatibility.

**Canonical structure:**
- `apps/admin_web/src/app/...` with route groups and nested layouts.

## 2) Infrastructure as Code

**Decision:** AWS CDK (TypeScript), deployed by GitHub Actions workflows.

**Why:**
- TypeScript-first IaC aligned with the frontend stack.
- Full AWS construct coverage and strong integration.
- Programmatic abstractions (loops, conditions, helpers).
- GitHub environments provide approval gates; CloudFormation rolls back failed deploys.

**Canonical structure:**
- `backend/infrastructure/` contains the CDK app and stacks. There is no
  CDK Pipelines stack; `deploy-backend.yml` runs the CDK deploy.
- Deploy workflows detect and reuse existing database resources and VPCs
  to avoid replacements.
- Imports use environment variables for existing resource identifiers,
  including security groups and Secrets Manager references.

## 3) Public Website (Marketing)

**Decision:** Next.js static export hosted on CloudFront + S3 with two
parallel environments (production + staging) inside a single CDK stack
(`lxsoftware-siutindei-public-www`).

**Why:**
- A purely static site keeps marketing pages cheap, fast, and free of
  attack surface tied to runtime servers.
- Promotion rebuilds the static export with production settings, because
  build-time values (API base URL, analytics ids, indexing) differ per
  environment. Staging smoke checks gate which release id is eligible.
- Two CloudFront distributions in one stack (instead of two stacks) keep
  the response-headers policy, CloudFront Functions, and WAF wiring in a
  single place and let CDK deduplicate IAM and parameter logic.
- The CloudFront response headers policy is the source of truth for HSTS,
  CSP, Permissions-Policy, X-Frame-Options, Referrer-Policy, and the
  staging-only `X-Robots-Tag: noindex`. The build also injects a CSP
  `<meta http-equiv>` tag for defense in depth.
- The deploy script enforces a deny-all `robots.txt` on the staging bucket
  on every run so the staging URL never gets indexed even if a build
  accidentally ships an index-allow `robots.txt`.

**Canonical structure:**
- App: `apps/public_www/` (Next.js App Router, `output: 'export'`).
- Stack: `backend/infrastructure/lib/public-www-stack.ts`.
- Deploy: `scripts/deploy/deploy-public-www.sh`.
- Workflows: `.github/workflows/deploy-public-www-staging.yml`,
  `.github/workflows/promote-public-www.yml`,
  `.github/workflows/smoke-public-www-staging.yml`,
  `.github/workflows/lighthouse-public-www.yml`.
- Design: [`docs/architecture/public-www.md`](public-www.md).

**Promotion modes (workflow_dispatch):**

| Mode | Effect |
|---|---|
| `latest_staging` (default) | Read `releases/latest-release-id.txt` from the staging bucket, rebuild with **production** env vars, upload to the production bucket, invalidate. |
| `release_id` | Operator supplies the SHA. The workflow rebuilds with **production** env vars and uploads the local build to production (the release id only gates eligibility). |
| `maintenance_on` | Upload the branded coming-soon holding page from `apps/public_www/maintenance/` (plus copied logo and bubble assets) to the production bucket with `Cache-Control: no-store`, invalidate. |

## Database schema (Aurora PostgreSQL)

**Decisions:**
- Area filter uses `locations.area_id` (a `geographic_areas` row).
- Pricing is per location with `per_class`, `per_sessions`, `per_hour`,
  `per_day`, `free`, `per_month`, or `per_year`.
- A price may be a range. `amount` is the lower bound and `amount_max`
  is the optional upper bound. Search `price_min` and `price_max` match
  a range that overlaps them. Sort, the per-class cap, and the
  class-price outlier check use the lower bound.
- Languages are stored on `activity_schedule.languages`; the same
  activity and location can have one schedule per language set.
- Times are stored in UTC.
- DB changes are versioned with Alembic.
- Lambda connections use RDS Proxy for connection pooling.
- RDS Proxy uses IAM authentication; Lambda generates IAM tokens.
- IAM DB roles `siutindei_app` (read) and `siutindei_admin` (write)
  are created via migrations and granted `rds_iam`.
- DB connections enforce TLS and use small pools tuned for Lambda.
- Migrations Lambda uses password auth directly against the cluster endpoint.
- The CDK-managed Aurora cluster sets `enableDataApi: true` so the
  lx-software Executive Board stack can query product views over the
  RDS HTTP Data API. Product Lambdas still use RDS Proxy. Imported
  `EXISTING_DB_*` clusters cannot take this CDK property; enable the
  HTTP endpoint out-of-band (see
  [`docs/deployment/launch-checklist.md`](../deployment/launch-checklist.md)).
  The admin stack's 15-minute ensure schedule remains the drift guard.
- First-party `listing_events` (public www ingest) plus a nightly
  rollup fill `listing_events_daily` so `v_funnel_daily` has rows.
  The board already reads GA4 via `web` tools; Aurora stores only
  location-grained counts, not a GA4 replica. `bookings_confirmed`
  stays 0 until a booking product exists.

**Core tables:**
- `organizations`
- `locations`
- `activities`
- `activity_locations`
- `activity_pricing`
- `activity_schedule`

**Migrations:**
- Alembic config and migrations live in `backend/db/`.
- Seed data lives in `backend/db/seed/seed_data.sql`.

## API Contracts

**Decisions:**
- OpenAPI contracts live under `docs/api/` and are the single source
  of truth for all API endpoint details (paths, methods, parameters,
  request/response schemas, authentication requirements).
- Activities search contract: [`docs/api/public.yaml`](../api/public.yaml).
- Admin, manager, user, and health contracts: [`docs/api/admin.yaml`](../api/admin.yaml).
- Partner API contract: [`docs/api/partner.yaml`](../api/partner.yaml).
- Search responses are cursor-paginated (schedule time + type ordering).
- Admin and manager list endpoints return `next_cursor` for pagination.
- API client generation is handled via generalized scripts in
  `scripts/codegen/`.
- **Do not duplicate endpoint details in architecture docs.** Always
  link to the OpenAPI specs instead.

## Lambda Implementation

**Decisions:**
- Lambda entrypoint lives at `backend/lambda/search/handler.py`.
- Shared application code lives under `backend/src/app`.
- Python dependencies are split into profiles: `requirements-core.txt`
  (search and the partner API-key authorizer) is a subset of
  `requirements-admin.txt` (admin), which is a subset of
  `requirements.txt` (every other function).
- Database migrations and seed are executed during CDK deploy
  via a custom resource Lambda.
- Lambda packaging is deterministic (no bytecode) to reduce no-op deploys.
- Local CDK synth caches Lambda pip dependencies under
  `backend/.lambda-build/deps-cache` (keyed by requirements hash) so
  repeated synth runs avoid reinstalling unchanged Python packages.

## Authentication

**Decisions:**
- Public activity search uses an API key + device attestation; admin
  routes require Cognito `admin` group; manager routes require `admin`
  or `manager` group; user routes require any valid JWT.
- Admin and manager groups are created via CDK.
- Admin bootstrap user can be created with CDK parameters.
- Authentication is passwordless: email custom challenge (OTP + optional magic
  link) and federated sign-in via Google and Apple.
- Device attestation validates JWTs against a JWKS URL configured in CDK
  parameters. The public website sends a separate static token. The
  authorizer accepts that token only when the request also carries the
  CloudFront-injected `X-Origin-Verify` secret. Mobile App Check tokens do
  not need that header, and the header is not an API Gateway identity source.
  Both secrets default to empty, which leaves the website path closed, so a
  backend deploy can land before the secrets exist. During rotation the
  authorizer also accepts `PublicWwwAttestationTokenPrevious` and
  `PublicWwwOriginVerifySecretPrevious`.
- Hosted UI uses OAuth code flow with callback/logout URLs supplied via CDK
  parameters.
- API keys are rotated every 90 days by a scheduled Lambda.
- Partner routes (`/v1/partner/*`) use custom DB-backed API keys sent in the
  `Authorization: Bearer` header. Keys are SHA-256
  hashed at rest, carry a scope
  (`read` = GET only, `crud` = full CRUD) and an optional single-organization
  scope, and are validated by a dedicated in-VPC Lambda authorizer
  (5-minute result cache). Scope and organization filtering are re-enforced
  in the handlers. A full-access `crud` key can post a catalog import
  file at `POST /v1/partner/imports`. The import is stored as an
  import job with source `partner`. Admins generate and revoke keys
  via `/v1/admin/api-keys` (revocation is a soft delete to preserve
  the audit trail).
- Public search responses are cached at the CloudFront edge (5-minute TTL) via
  the public-website distribution's behavior for
  `GET /v1/public/activities/search`; the API
  Gateway stage cache cluster is disabled. CloudFront caching is usage-based
  (within the free tier at current volumes), whereas the API Gateway cache
  cluster was a fixed hourly charge that dominated the API Gateway bill.
  Because the stage cache is intentionally off, Checkov rule CKV_AWS_120
  ("Ensure API Gateway caching is enabled") is suppressed via `skip-check` in
  [`.checkov.yaml`](../../backend/infrastructure/.checkov.yaml). The skip lives
  in the config file (not inline CDK metadata) so the finding is excluded from
  SARIF output entirely rather than merely marked skipped — inline suppressions
  still surface as GitHub Code Scanning alerts. Re-enabling the stage cache
  requires removing that skip and setting `cachingEnabled: true` on each
  cacheable method.
- See the OpenAPI specs for per-endpoint authentication requirements:
  [`docs/api/admin.yaml`](../api/admin.yaml).

## AWS / HTTP Proxy

**Decision:** Use a generic proxy Lambda outside the VPC instead of per-service
Lambdas or NAT Gateway.

**Why:**
- Cognito disables PrivateLink when ManagedLogin is configured on the User Pool,
  so a `cognito-idp` VPC endpoint cannot be used.
- A NAT Gateway is expensive (~$45/month per AZ) for occasional API calls.
- A per-service Lambda (e.g. dedicated Cognito Lambda) duplicates routing,
  auth, and business logic.

**How:**
- `AwsApiProxyFunction` runs outside the VPC and accepts three request types:
  - `type: "aws"` – executes a boto3 call (e.g. `cognito-idp:list_users`)
  - `type: "http"` – makes an outbound HTTP request to an external API
  - `type: "crawl"` – fetches one provider website, or copies one image,
    after SSRF, robots, and same-site checks
- Requests are validated against environment-variable allow-lists:
  - `ALLOWED_ACTIONS` for AWS API calls (`service:action` pairs)
  - `ALLOWED_HTTP_URLS` for HTTP requests (URL prefixes)
- In-VPC Lambdas invoke the proxy via Lambda-to-Lambda (requires a Lambda VPC
  endpoint).
- Client helpers in `backend/src/app/services/aws_proxy.py`:
  - `invoke(service, action, params)` for AWS calls
  - `http_invoke(method, url, headers, body, timeout)` for HTTP calls
  - `crawl_invoke(payload)` for a website crawl or an image copy

**Security:**
- IAM role scoped to specific AWS actions on specific resources.
- Allow-lists prevent the proxy from being used for unintended operations.
- Only Lambdas explicitly granted `lambda:InvokeFunction` can call the proxy.

## Flutter Amplify Configuration

**Decisions:**
- Amplify config is passed via `--dart-define=AMPLIFY_CONFIG=...`.
- Release builds generate it from the API stack outputs with
  `scripts/deploy/build_amplify_config.py` and pass it with
  `--dart-define-from-file`. The Android manifest registers the
  `com.lxsoftware.siutindei` redirect scheme for the Cognito hosted UI.
- API name is set with `--dart-define=AMPLIFY_API_NAME=...`.

## 3) CI/CD Authentication

**Decision:** GitHub Actions OIDC + IAM role assumption.

**Why:**
- No long-lived AWS keys stored in GitHub.
- Short-lived credentials with automatic rotation.
- Fine-grained IAM permissions and auditability.

## 4) Mobile Distribution

**Decision:** Android AAB + iOS App Store Connect/TestFlight.

**Why:**
- Google Play requires AAB for production.
- App Store Connect + TestFlight for production and beta.

**Notes:**
- CI uploads AAB to Play Console when service account secrets are set.
- Android signing uses a keystore injected at build time in CI.
- Android signing templates live in `apps/siutindei_app/android/`.
- CI uploads IPA to TestFlight when App Store API keys are set.
- iOS signing uses Fastlane match with a private certificates repo.
- Fastlane config lives in `apps/siutindei_app/ios/fastlane`.
- iOS export settings are templated at
  `apps/siutindei_app/ios/ExportOptions.plist.template`
  and generated in CI.

## 5) Amplify Usage

**Decision:** Use Amplify client SDKs in the Flutter app. Host the admin console on S3 and CloudFront.

**Notes:**
- Amplify SDKs (`amplify_flutter`, `amplify_auth_cognito`, `amplify_api`) handle auth and API calls in `apps/siutindei_app`.
- Infrastructure is provisioned via CDK.
- The admin console is a static export. [`deploy-admin-web.yml`](../../.github/workflows/deploy-admin-web.yml) publishes it with `s3-cloudfront-deploy` to the `lxsoftware-siutindei-admin-web` stack.
- There is no Amplify hosting workflow.

## 6) Lockfile Enforcement

**Decision:** Lockfiles are required and validated in CI.

**Notes:**
- Flutter: `pubspec.lock`
- Node.js: `package-lock.json`
- iOS: `Podfile.lock`
- Python: exact `==` pins in the backend requirements files
- CI jobs: `node-lockfiles`, `python-requirements`, and `flutter-lockfiles` in `.github/workflows/lint.yml`. The `lint` gate needs them.

## 7) Dependency Updates

**Decision:** Use Dependabot for automated dependency updates.

**Why:**
- Automatic security vulnerability alerts and patches.
- Small, frequent updates are easier to review than large version jumps.
- PR-based workflow integrates with existing CI checks.
- Low maintenance overhead once configured.

**Configuration (`.github/dependabot.yml`):**
- GitHub Actions, pre-commit, npm, pip, and pub ecosystems covered.
- npm directories: `/backend/infrastructure`, `/apps/public_www`,
  `/apps/admin_web`.
- Weekly schedule (Mondays) to reduce PR noise.
- Dependencies grouped by category (AWS CDK, Firebase, database, etc.).
- Major version updates ignored to require manual review.
- `aws-cdk-lib` 2.265.0+ bundles patched `brace-expansion` 5.0.9
  (GHSA-rgw5-rvv9-x895).
- `aws-cdk-lib` 2.278.0 bundles `minimatch` 11.0.9 (`inBundle`).
  GHSA-g3hv-75wg-m249 is fixed in 11.0.1+, and GHSA-3924-r96c-gp9w
  still covers `>=11.0.6 <=11.0.9`. npm overrides do not replace the
  inBundle copy. `postinstall` copies the direct `minimatch` dependency
  over the bundle only when the bundled copy is below 11.0.10, and it
  does not rewrite `package-lock.json`. A lockfile write during `npm ci`
  fails `node-lockfiles`. The committed `inBundle` version stays at least
  11.0.10, which is what `npm audit` reads. The infrastructure test
  requires both the installed copy and that lockfile entry to stay at
  least 11.0.10.
  `minimatch` is not ignored: a dependency-name ignore expands to
  `>= 0`, applies to security updates, and fails the job with
  `all_versions_ignored` (update 1692171577).
- `extract-zip` is ignored in `/apps/public_www` Dependabot config
  (dev-only LHCI transitive). GHSA-jmr9-qjv8-65gv is mitigated via
  `npm overrides` to `@electron-internal/extract-zip` 1.0.5 until
  upstream publishes 2.0.2+ or LHCI ships Lighthouse 13+.
- PRs labeled by ecosystem (`dependencies`, `ci`, `backend`, `mobile`, `infrastructure`).

**How updates land:**

Routine Dependabot updates land as one batch pull request.
`.github/workflows/dependabot-batch.yml` opens it. The owner merges it
with a merge commit. A workflow change and a major update stay single
pull requests. The `actions-pin` multi-ecosystem group updates
`lx-software-ltd/actions` in the workflows and the matching `rev` in
`.pre-commit-config.yaml` in one pull request, because workflow
conformance requires those SHAs to match. This repository does not ask
Dependabot to merge.

Every Dependabot entry sets `cooldown.default-days: 7`. The two
`actions-pin` entries exclude `lx-software-ltd/actions`. For an untagged
SHA, the `github-actions` updater holds the workflow pins while the
newest release of that repository is inside the cooldown, including the
3-day default that applies when `cooldown` is omitted. The `pre-commit`
updater skips the cooldown for that SHA, so the exclude keeps both pins
on the same commit.

**Dependabot commands:**
- `@dependabot ignore this major version` - Stop updates for this major version.
- `@dependabot ignore this dependency` - Stop all updates for this dependency.

## 8) GitHub Rulesets

**Decision:** Protect `main` branch and release tags with GitHub rulesets.

**Why:**
- Prevents accidental direct pushes to production branch.
- Enforces code review before merging.
- Ensures CI checks pass before deployment.
- Protects release tags from modification or deletion.

**Branch protection for `main`:**
- Require pull request with at least 1 approval.
- Require `lint` and `test` status checks to pass.
- Require branches to be up to date before merging.
- Block force pushes and deletions.

**Tag protection:**
- Protect `v*` tags from deletion and modification.

**Verification:**
- Weekly CI workflow (`.github/workflows/verify-rulesets.yml`) validates configuration.
- See `docs/architecture/github-rulesets.md` for setup instructions.

## CI/CD Variables and Secrets

**GitHub Variables**
- `AWS_REGION`
- `CDK_STACKS` (optional; comma/space-separated list, e.g. `lxsoftware-siutindei`)
- `CDK_BOOTSTRAP_QUALIFIER` (optional)
- `CDK_PARAM_FILE` (optional path to CDK parameter JSON)
- `AMPLIFY_APP_ID`
- `AMPLIFY_BRANCH`
- `PLAY_STORE_UPLOAD_ENABLED` (optional; set to "true" to enable uploads)
- `ANDROID_PACKAGE_NAME`
- `ANDROID_RELEASE_TRACK`
- `IOS_BUNDLE_ID`
- `APPLE_TEAM_ID`
- `IOS_PROVISIONING_PROFILE` (optional)
- `FIREBASE_API_KEY`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_MESSAGING_SENDER_ID`
- `FIREBASE_ANDROID_APP_ID`
- `FIREBASE_IOS_APP_ID`
- `FIREBASE_IOS_BUNDLE_ID`
- `FIREBASE_STORAGE_BUCKET` (optional)
- `FIREBASE_APP_CHECK_DEBUG` (optional; "true" for debug providers)

**GitHub Secrets**
- `AWS_ACCOUNT_ID` (workflows read `secrets.AWS_ACCOUNT_ID`; a variable of the same name is not read)
- `AMPLIFY_API_KEY` (mobile API key injected at build time)
- `CDK_PARAM_GOOGLE_CLIENT_SECRET`
- `CDK_PARAM_GOOGLE_PLACES_API_KEY` (optional; empty disables pin lookup)
- `CDK_PARAM_APPLE_PRIVATE_KEY`
- `CDK_PARAM_PUBLIC_API_KEY_VALUE`
- `CDK_PARAM_PUBLIC_WWW_ATTESTATION_TOKEN`
- `CDK_PARAM_PUBLIC_WWW_ORIGIN_VERIFY`
- `CDK_PARAM_PUBLIC_WWW_ATTESTATION_TOKEN_PREVIOUS` (optional, rotation)
- `CDK_PARAM_PUBLIC_WWW_ORIGIN_VERIFY_PREVIOUS` (optional, rotation)
- `CDK_PARAM_ADMIN_BOOTSTRAP_TEMP_PASSWORD` (optional)
- `APPSTORE_API_KEY_JSON` (recommended single JSON secret with issuer_id,
  key_id, private_key)
- `GOOGLE_PLAY_SERVICE_ACCOUNT`
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `APPSTORE_API_KEY_JSON`
- `APPSTORE_ISSUER_ID`
- `APPSTORE_API_KEY_ID`
- `APPSTORE_API_PRIVATE_KEY`
- `MATCH_GIT_URL`
- `MATCH_PASSWORD`
- `FASTLANE_USER`
- `FASTLANE_APPLE_APPLICATION_SPECIFIC_PASSWORD`

**CDK Parameters (via `CDK_PARAM_FILE`)**
- `PublicApiKeyValue` (API key required for public search)
- `DeviceAttestationJwksUrl`, `DeviceAttestationIssuer`, `DeviceAttestationAudience`

## Organization review gate

**Decision:** Catalog imports create organizations as `pending_review`.
Listing `status` stays the business state (`operational`,
`closed_temporarily`, `closed_permanently`, `hidden`). A separate
`review_status` (`pending_review`, `approved`, `rejected`) decides
whether an admin has released the organization. Re-importing an
approved organization does not send it back to the queue; it stamps
`last_imported_at` and leaves `import_job_id` pointing at the job
that created the row. Catalog `?job=` still lists that later import:
an organization catalog version the job wrote, or an organization
result with status `created` or `updated`. Owner creates, access-request creates, and
suggestion creates also start as `pending_review`. A blank `manager_id`
on an owner create defaults to the caller's Cognito sub. A live import
commits its job as `running`
before writing organizations and marks that job `failed` if the
import raises, so the same object key can be retried.

Every organization already in the database is backfilled to
`pending_review`. Public search keeps returning those rows until the
CDK parameter `OrgReviewGateEnabled` (`ORG_REVIEW_GATE_ENABLED`) is
`true`. Production params set that to `true`. `v_catalog_health`
counts approved organizations only, because
a SQL view cannot read the Lambda flag. CloudFront caches public
search for up to 5 minutes, so a release can lag by that long.

Catalog is the admin release tool. A full-access `crud` partner
key can release one organization at
`POST /v1/partner/organizations/{id}/approve`. The same blockers
apply, and `force` is accepted on that route as on an admin
approve decision. Public search can
take up to 5 minutes to show that release. Catalog lists every
organization with stage,
source, missing detail, and import job, and bulk actions approve,
reject, reopen, or set a whitelist of organization fields. Opening a
row sets `?org=` and shows the same readiness checklist on the
Organization screen. Imports keeps upload, export, and history; history
"View orgs" opens Catalog with `?job=` for the organizations that
import created or updated. Approve refuses while
blockers remain unless `force` is set. Public search still requires a
schedule, an entry, and a price unless the caller sends
`include_incomplete=true`. That flag also returns activities of an
approved organization that are missing a price, a schedule, or both.
The venue is one that matches the request's area and price filters,
preferring a schedule venue, then a priced venue, then a linked
venue. Those rows follow the complete rows and are ordered by
organization name, then activity name. Callers that omit the flag
keep the previous results, including when they send an
incomplete-page cursor. Blockers are a missing
description, no location, no activity, a location without coordinates,
an activity without pricing or a schedule, and an activity still on
Pending categorisation.

Reject stores `review_reason` (`not_relevant`, `duplicate`,
`poor_data`, or `other`). The API requires a reason. Approve and
reopen clear it. A reason cannot be stored on any other review state.
Imports never write `review_reason`. A new activity on an organization
that already has a reason adds the warning
`activity_added_since_rejected` and a line on the import result. The
import does not reopen the organization. Rejecting again moves
`reviewed_at` forward and clears that warning when every activity is
older than the new decision. Catalog filters by reason and shows the
warning as "Added since rejected".

Endpoint shapes live in `docs/api/admin.yaml` under `/v1/admin/org-review`.

## Keeping Documentation Up to Date

**Decision:** Architecture documentation in `docs/architecture/` describes
high-level design, patterns, and decisions. API endpoint details (paths,
methods, parameters, schemas) are documented exclusively in the OpenAPI
specs under `docs/api/`. Architecture docs must link to the OpenAPI specs
rather than duplicating endpoint information.

When making changes:
1. Update the relevant OpenAPI spec if adding/changing endpoints.
2. Update `docs/architecture/lambdas.md` if adding/changing Lambda functions.
3. Update `docs/architecture/database-schema.md` if adding/changing tables.
4. Update other architecture docs if design decisions or patterns change.

## 9) Admin table-first console

**Decision:** The admin console (`apps/admin_web`) lists records in an
untitled table and edits them in place under the selected row. Server
state is TanStack Query (`usePaginatedList`, 25 rows per page). The
section switcher stays on `/admin/dashboard?section=`. Open rows sync to
`?<entity>=<id>`. Organizations, locations, activities, pricing, and
schedules still honor the older `?edit=` link. An id that is not on a
loaded page is fetched by id. Switching sections drops record params
that belong to other sections. A non-empty table search keeps loading
pages (capped at 40) so matches are not limited to the first page.
Activity categories load every page, because the parent tree needs the
full list.

**Why:**
- Operators were editing in a form card stacked above a second table
  card, so the record and the list were easy to lose on a phone.
- One expansion hook, one filter bar, and one operations column keep
  every section on the same interaction.

**Shape:**
- Filters, then the table, inside one white card. Create is a labelled
  button in the filter bar and inserts a draft row.
- The open record is framed on all four sides. The editor has one
  primary action and no Cancel. Unsaved edits are confirmed before the
  row changes.
- Operations controls are icon buttons. Read-only records expand in
  place rather than opening a dialog.
- Organization media stays a drag-reorder grid. That is the documented
  exception.

The standard lives in `.cursor/rules/admin-web.mdc` and the
`admin-crud-screen` skill.
Endpoint shapes stay in `docs/api/admin.yaml`. This change does not add
routes or columns.

## Category suggestions

**Decision:** Unknown imported category names are captured on a system
category and enriched asynchronously. Admins decide in the console.
In-VPC Lambdas reach OpenRouter only through
`app.services.openrouter_client`, which calls the existing HTTP proxy.
The worker reads the named key from Secrets Manager and sends
`Authorization` itself. The proxy does not hold the key.

Capture defaults on (`on_import_enabled`). Public search always
excludes Pending categorisation and matches a chosen category plus
its descendants. A completed import can retry the organizations that
failed without rewriting the ones that succeeded.

A category check still verifies activities on organizations that are
`pending_review`. Discover, the primary button, groups imported labels
on activities that are still Pending categorisation. An existing
category match is assigned immediately. The model only sees labels
that are not in the taxonomy, and it may auto-map one of those onto
an existing category when `maps_to_existing.confidence` is at or above
`auto_assign_threshold` (default 0.90). Creating a category still
waits for an admin. Rejected labels stay rejected until a new import
reopens them. Home wizard activity types are the categories flagged
`show_in_wizard`. `generate_home_wizard_choices.py --write` reads
those rows and regenerates the static choices file. `--from-json`
does the same from an admin category export.

The home wizard groups are Early years and schools, Learning and
tutoring, Arts and performance, Sports and movement, Play and
outdoors, Culture, and Community and support. Activities are assigned
to the leaves under those groups. Until a group has an activity on a
leaf, public search for that group still returns activities on the
legacy roots and marks the response `category_match: legacy_fallback`.
A verify run with `ignore_current_category` rechecks activities
without trusting the current category, a template description, or a
description whose source was never recorded, and it always includes
activities checked in the last 30 days. The monthly category-check
budget defaults to 50 USD.
Design notes:
`docs/architecture/category-suggestions.md`. Endpoint shapes:
`docs/api/admin.yaml` under `/v1/admin/category-suggestions`.

## Data quality

**Decision:** Duplicate organizations and display-name cleanup live on
a Data quality nav item. Its tabs are Duplicates, Names, Locations,
Translations, Categories (category checks), Runs, and Deleted. Merge fills
blank fields on the survivor and lets the admin override a field that
conflicts. The removed organization's `source_id` and `place_id` are
stored on `organization_merges` so a later import updates the survivor.
An admin delete stores the same identity with no survivor and
`kind` `delete`, so a later import does not create it again. A
manager delete does not. An admin can forget one remembered identity.
Name rules are deterministic (no model call). Imports apply them to
every organization name and keep the original spelling in
`source_note`. Activity names are cleaned only while the organization
is `pending_review`. Duplicate scoring uses exact identity fields,
`difflib`, and `pg_trgm` when the extension is present.

Design notes: `docs/architecture/data-quality.md`. Endpoint shapes:
`docs/api/admin.yaml` under `/v1/admin/org-duplicates`,
`/v1/admin/name-fixes`, `/v1/admin/location-fixes`,
`/v1/admin/translation-fixes`, `/v1/admin/data-quality/runs`, and
`/v1/admin/deleted-organizations`.

## 10) Agent harness

**Decision:** Agent instructions are a short always-on checklist plus
path-scoped rules and skills. `.cursorrules` is a pointer. Autonomy
follows `docs/architecture/zones.md`: red work waits for a human, yellow
work starts from a plan file and a research memo, green work implements
and verifies. Board brief kind is `feature`, `fix`, or `content`.
Content-kind briefs stay exempt and may only change `content/**`.

Repeated constraints are checks (`scripts/validate_agent_rules.py`,
file length, focused tests, OpenAPI routes, Lambda catalog, CDK
invariants), not extra prose. Hooks block destructive shell commands.
The board runner attaches git credentials only in the commit step and
uploads the agent transcript.

Design notes: `docs/plans/agent-harness.md` and `docs/architecture/security.md`.

## 11) Catalog versioning

**Decision:** Organizations, locations, activities, pricing, and
schedules carry an integer `version` that starts at 1. PostgreSQL
triggers write `catalog_versions` and bump the parent organization.
Pricing, schedules, schedule entries, and venue joins also bump the
parent activity. Review fields bump. Bookkeeping columns do not.
Imports compare version 1, including removed rows, and report
`unchanged` when the file still matches. A file that differs overwrites
admin edits only when `allow_updates` is true and `existing_rows` is
`apply`, and records a warning.

Design notes: `docs/plans/catalog-versioning.md`.

## 12) Import three-way merge

**Decision:** A catalog import compares each field the file sends with
what the source last said and with the live row. The source value is
`import_baselines`, falling back to catalog version 1 until a baseline
exists. A genuine source change is applied. A field an admin edited
since that base is kept, and the source value waits in
`import_change_proposals`. Accept writes that field through the admin
update path, so history shows the admin. Dismiss writes nothing. The
public listing keeps the live value until then.

`existing_rows` defaults to `merge`. `apply` restores the row-level
overwrite. `propose` queues every change to an existing row. An
approved organization uses `approved_organizations`, which defaults to
`propose`. A new child under an approved organization is created.
`allow_updates` false remains the hard off switch and writes no
proposal.

**Why:** Admins correct a few fields. The source later changes
different fields. A row-level overwrite either throws away the
correction or drops the genuine source change.

Design notes: `docs/plans/import-three-way-merge.md`.

## 13) Leaflet enrichment

**Decision:** A leaflet is one to four pictures or PDFs, uploaded or
given as a public URL. The file is stored under
`organizations/{id}/enrichment/leaflets/` before the model sees it.
Catalog media stays empty until an admin applies the picture
proposal. Text PDFs use the existing page parser. A scan sends the
largest image on each of up to four pages to the vision model, then
the existing text extract, so quotes exist in the page text. The
default vision model is `qwen/qwen3-vl-30b-a3b-instruct`, overridable
by `org_enrichment_settings.leaflet_model`. Full-access partner keys
use the same start and presign bodies. An importer may not start or
presign a leaflet. Pending files are tagged and are not a public read
until a picture proposal is applied.

Design notes: `docs/plans/leaflet-enrichment.md`.

## 14) Public search area scope

**Decision:** Public activity search can be limited to selected Hong
Kong neighbourhoods with the GitHub variable `SEARCH_AREA_SCOPE`.
Unset or blank means every organisation and activity is eligible, which
is the behaviour before this variable existed. A set value is a
comma-separated list of wizard region ids, district slugs, and
neighbourhood slugs. It expands to neighbourhood ids, and public search
keeps a schedule only when its location is one of those ids. An
`area_id` query is the intersection of that area and the scope.

Partner search is exempt. A request that passes `activity_id` is
exempt, so a shared activity link still opens. The response field
`area_scope` reports the configured neighbourhood ids on the first
page (null when unrestricted, empty when every slug is unknown),
including exempt requests. A cursor page omits the field.

Admin Catalog reads the same variable when the admin web is built.
When the value names one region, one district, or one neighbourhood,
Catalog opens on that area, and the organisation list includes
locations under it. Several areas that do not sit inside one of those
tokens leave the filter on all neighbourhoods. Clearing the variable
takes effect on the next admin web deploy.

The public website reads the same variable at build time. Regions with
no selected neighbourhood stay focusable and are labelled coming soon.
Neighbourhoods outside the list are omitted. When the list sits in one
region, "All areas" is greyed out, because it would mean that region,
and the neighbourhood list is shown even for a single neighbourhood.
Submitting that starting choice leaves the area out of the URL and the
saved search, so a later wider scope still applies. A neighbourhood
chosen among several is kept. The bars name the open place, and the
map link uses it. When the scope names no neighbourhood, the wizard
can still continue. A deep link to a closed area is rewritten
to that one open region, or to every open area when more than one
region is open, and the page says so until the query changes. Staging
fixture search applies the same rule in the browser. The mobile app
hides area chips that sit outside `area_scope`.

Unknown slugs fail the deploy. At runtime an unknown slug is ignored,
and a value whose every slug is unknown returns no public results.
`islands` is both the Islands region id and the Islands district slug;
both name the same neighbourhoods. CloudFront may serve a search
response for up to 5 minutes after a deploy. Clearing the variable
requires a backend deploy because an omitted CloudFormation parameter
would keep the previous list.

## 15) Mission, public copy, and paid placement

**Decision:** Siu Tin Dei is the complete, parent-checked guide to
everything a family can do near home, one neighbourhood at a time. It
lists every class, camp, and place to play it can find, the free and
the tiny included, for children aged 0 to 18. It is not a booking
site, a school finder, a restaurant directory, or a review site.

Public copy says only what the data supports:

- Only listings whose organisation carries `parent_verified` are
  called checked. No copy says that every listing is checked.
- Copy that names Hong Kong also names the open area while
  `SEARCH_AREA_SCOPE` limits search, for example "starting in
  Stanley".
- On money, the site says it is free to use and free to be listed on,
  and nothing more. No public copy mentions paid placement,
  sponsorship, or paying for a position, now or as a future plan.
  `apps/public_www/tests/lib/honest-copy.test.ts` enforces the three
  rules above in both locale files.

**Rule for builders, not public copy:** if paid listings or bumping
are ever added, a paid placement is labelled, sits in its own slot,
and never changes the Parent-Verified badge, a listing's kind or
topic, or the default order of results.

Design notes: `docs/plans/family-guide-kinds-and-topics.md`.
