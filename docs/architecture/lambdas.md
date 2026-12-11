# Lambda Catalog

This document lists the backend Lambda functions, their handlers, and
their primary responsibilities.

## Runtime and packaging

- Runtime: Python 3.12.
- Packaging: deterministic bundling (no bytecode files, repeatable output).
- CDK runs `backend/scripts/run-cdk-app.sh`, which builds the local
  bundle via `backend/scripts/build_lambda_bundle.py` before synth/deploy.
- `build_lambda_bundle.py` caches Python dependencies under
  `backend/.lambda-build/deps-cache/` using a hash of the selected
  requirements file (including `-r` includes) and runtime settings, so
  repeat synth runs do not reinstall pip packages unless requirements
  change. Cache pruning keeps only the most recent keys (default: 3),
  configurable with `LAMBDA_DEPS_CACHE_RETENTION` or `--cache-retention`.
- `--profile search` installs `backend/requirements-core.txt` into
  `backend/.lambda-build/search`. That set is pydantic, psycopg, and
  SQLAlchemy. boto3 comes from the Lambda runtime. It does not ship
  phonenumbers, pycountry, pypdf, alembic, or pyjwt. Search and the
  partner API-key authorizer both use this profile.
- `--profile admin` installs `backend/requirements-admin.txt` into
  `backend/.lambda-build/admin`. Admin adds boto3, alembic, PyJWT,
  pycountry, pypdf, and phonenumberslite (imported as `phonenumbers`).
- `backend/requirements.txt` includes the admin set, so the default
  bundle (`.lambda-build/base`) still has admin dependencies. Search and
  `PartnerApiKeyAuthorizerFunction` set `requirementsFile` to
  `requirements-core.txt` and stage `.lambda-build/search`. Other
  functions keep the default file. `extraCopyPaths` stay under the
  backend root.

## API Gateway Lambdas

### Listing events ingest
- Function: ListingEventsIngestFunction
- Handler: backend/lambda/listing_events_ingest/handler.py
- Trigger: API Gateway `POST /v1/public/listing-events`
- Auth: API key + device attestation authorizer (same as public search)
- Purpose: accept first-party listing funnel events (search, view, CTA,
  lead) from public www. Does not store PII. GA4 remains the board `web`
  tool source.
- DB access: RDS Proxy with IAM auth (`siutindei_admin`), INSERT on
  `listing_events`
- Endpoint contract: [`docs/api/public.yaml`](../api/public.yaml)

### Listing events rollup
- Function: ListingEventsRollupFunction
- Handler: backend/lambda/listing_events_rollup/handler.py
- Trigger: EventBridge cron `15 16 * * ? *` (16:15 UTC / 00:15 HKT)
- Purpose: rebuild yesterday's `listing_events_daily` rows from
  `listing_events` so `v_funnel_daily` has data. `bookings_confirmed`
  stays 0.
- DB access: RDS Proxy with IAM auth (`siutindei_admin`)
- Manual backfill: invoke with `{"day": "YYYY-MM-DD"}`

### Catalogue snapshot
- Function: CatalogueSnapshotFunction (nested stack
  `CatalogueSnapshotStack`, because the API stack is at its resource cap)
- Handler: backend/lambda/catalogue_snapshot/handler.py
- Trigger: EventBridge `rate(1 hour)`; invoke with `{}` to refresh now
- Purpose: write every page of the public search response for
  `SEARCH_AREA_SCOPE` (`view=full`, `include_incomplete=true`) to
  `public-www/catalogue-snapshot.json` in the private
  `PublicWwwCatalogueSnapshotBucketName` bucket. The object is rewritten
  only when its content hash changes. The production public website
  build reads it to pre-render activity and landing pages.
- DB access: RDS Proxy with IAM auth (`siutindei_app`), read only
- Packaging: `requirements-core.txt`, the same profile as search

### Activity search
- Function: SiutindeiSearchFunction
- Handler: backend/lambda/search/handler.py
- Trigger: API Gateway `GET /v1/public/activities/search` and
  `GET /v1/partner/activities/search`
- Auth: API key + device attestation authorizer (mobile route);
  partner API-key authorizer (partner route, org-scoped keys are
  filtered to their organization)
- Purpose: public activity search with cursor pagination. Query `q`
  (minimum 2 characters) matches activity name, organization name, and
  name translation values. Query `view` is `card` or `full` (default
  `full`). Card omits descriptions, description translations, manager
  id, and place id, and keeps the first media URL and first weekly entry.
- Memory: 1024 MB
- DB access: RDS Proxy with IAM auth (`siutindei_app`). Production always
  queries Aurora (`STAGING_SEARCH_DATA_ENABLED=false` on the Lambda).
  The engine for IAM auth is reused for 10 minutes with one connection.
- Environment:
  - `STAGING_SEARCH_DATA_ENABLED` (always `false` in deployed stacks)
  - `STAGING_SEARCH_DATA_PATH` (bundled fixture path; unused when disabled)
  - `ORG_REVIEW_GATE_ENABLED` (CDK `OrgReviewGateEnabled`, default
    `false`; production params set `true`). When `true`, search returns
    only organizations with `review_status=approved` in addition to
    the listing-status filter.
  - `SEARCH_AREA_SCOPE` (CDK `SearchAreaScope`, default empty). A
    comma-separated list of wizard region ids (`hong_kong_island`,
    `kowloon`, `new_territories`, `islands`), district slugs
    (`yau-tsim-mong`), and neighbourhood slugs
    (`central-and-western-kennedy-town`). Empty leaves public search
    unrestricted. A set value returns only schedules whose location is
    one of those neighbourhoods. `GET /v1/partner/activities/search`
    is exempt. A request with `activity_id` is also exempt, so a
    direct activity page still opens. Unknown slugs are ignored; if
    every slug is unknown, public search returns nothing. The response
    field `area_scope` lists the neighbourhood ids on the first page,
    or null when the variable is unset. A cursor page omits the field.
    CloudFront can serve the previous response for
    up to 5 minutes. Clearing the GitHub variable requires a deploy:
    `SearchAreaScope` is passed even when empty so CloudFormation does
    not keep the previous value.

### Admin API
- Function: SiutindeiAdminFunction
- Handler: backend/lambda/admin/handler.py
- Trigger: API Gateway — handles routes under `/v1/admin/*`,
  `/v1/manager/*`, `/v1/user/*`, and `/v1/partner/*` (CRUD resources).
  Also SQS `category-suggestion-enrich` (batch size 1, max concurrency
  2, partial batch failures). The entrypoint dispatches `eventSource=aws:sqs` to
  `backend/lambda/category_suggestions/handler.py`. A separate worker
  function would exceed the CloudFormation 500-resource cap.
  API Gateway invokes the `live` alias, which keeps 2 provisioned
  executions. The SQS source stays on `$LATEST`.
- Auth: Cognito JWT — admin group for `/v1/admin/*`,   admin or importer
  group for catalog import and owner-UI listing routes
  (`POST /v1/admin/imports`, `POST /v1/admin/imports/presign`,
  `GET /v1/admin/imports/{job_id}`,
  `GET /v1/admin/organizations?place_id=` / `?source_id=`,
  `PATCH /v1/admin/organizations/{id}`,
  `GET` and `POST /v1/admin/organizations/{id}/enrichment`),
  admin/manager group for `/v1/manager/*`, any authenticated user for
  `/v1/user/*`; partner API keys (`Authorization: Bearer`) for `/v1/partner/*`
- Purpose: admin CRUD (including activity categories, category
  suggestions, and partner API key
  management), manager CRUD (filtered by ownership), partner CRUD
  (scope- and organization-filtered by API key; full-access keys list
  every organization, `GET /v1/partner/name-fixes`, and
  `GET /v1/partner/category-reviews`; a full-access `crud` key can
  also `POST` review decisions and bulk apply/dismiss,
  `POST /v1/partner/organization-merges`, `POST
  /v1/partner/organizations/{id}/approve`, `POST
  /v1/partner/organizations/{id}/reject`, `POST /v1/partner/imports`
  (import job source `partner`, data-quality run, category enrichment;
  flags apply only to organisations that request created; the same
  request returns the stored job),
  `GET` and `POST`
  `/v1/partner/organizations/{id}/enrichment` (apply, dismiss, and
  leaflet upload included), `GET` and `PUT /v1/partner/enrichment-settings`, and
  `GET`, `POST`, `PUT`, `PATCH`, and `DELETE`
  `/v1/partner/activity-categories` (a full-access `read` key can
  list and fetch; creating, updating, and deleting require `crud`);
  a full-access
  `crud` key is the partner equivalent of an admin), user self-service
  (tickets), Cognito user management, audit logs, catalog versions
  (`GET /v1/admin/versions`, `POST /v1/admin/versions/{id}/forget`), media upload, admin
  import/export (`POST /v1/admin/imports` accepts `dry_run` to validate
  without commit or audit rows; `object_key` is idempotent via
  `import_jobs`; the process handler copies the job payload before
  the session closes so `expire_on_commit` cannot 500 the response;
  matching is `place_id` then manager+name; catalog
  `name_zh` / `description_zh` map to translations.zh;
  a catalog `website` is stored on the organization;
  re-imports update description/hours/price; `closed_permanently`
  updates an existing match only;   `GET /v1/admin/imports/{job_id}`
  returns the stored result;   `GET` and `PUT /v1/admin/import-settings`
  store how an import matches, merges existing rows, writes names and
  unknown categories, and which checks run afterwards;
  `GET /v1/admin/import-changes` lists fields waiting on an admin, and
  `POST` accept, dismiss, and accept-all write or keep one field; `POST /v1/admin/data-quality/runs`
  starts those checks on demand and the category-suggestion queue
  runs them; `GET /v1/admin/imports` includes a
  1-hour presigned download URL for each file under
  `admin/imports/` that is at most 7 days old). Live imports commit once per batch
  after per-row SAVEPOINTs, so a Lambda timeout mid-batch rolls
  back the whole file. `POST /v1/partner/imports` commits a running
  job first, then commits the organisations, verification, approval,
  and completed job together. A repeat while that job is still
  running returns 409; a running job older than 150 seconds is run
  again),
  and address autocomplete (Nominatim via the AWS/HTTP proxy)
- DB access: RDS Proxy with IAM auth (`siutindei_admin`)
- Category suggestions and category checks: admin-only routes under
  `/v1/admin/category-suggestions` (see `docs/api/admin.yaml`),
  including `/scan` and `/reviews`. Full-access partner keys can
  decide reviews, merge organizations, approve or reject an organization, run
  website enrichment, and
  create, update, or delete activity categories. Those routes are
  `/v1/partner/category-reviews`,
  `/v1/partner/organization-merges`,
  `/v1/partner/organizations/{id}/approve`,
  `/v1/partner/organizations/{id}/reject`,
  `/v1/partner/organizations/{id}/enrichment`,
  `/v1/partner/enrichment-settings`, and
  `/v1/partner/activity-categories`; org-scoped keys cannot.
  Discover batches send
  `suggestion_ids` on the same queue; verify batches send
  `activity_ids`. Location sweeps send `location_scan_run_id` on that
  same queue and spend `location_fix_settings.monthly_cost_limit_usd`,
  which is separate from category-check spend. Pin lookups on that
  queue set `entity_type` to `location` and `lookup` to `nominatim` or
  `google`. A successful Google call counts 0.017 USD, and the sweep
  queues only as many calls as the remaining monthly budget can pay.
  The worker handles
  `location_scan_run_id` before `scan_run_id`. Translation sweeps send
  `translation_scan_run_id` and the worker reads that key first. Website
  enrichment sends `enrichment_run_id` and `stage` (`crawl` then
  `extract`, or `leaflet` then `transcribe` then `extract`) on that
  same queue. The worker reads that key before the
  others. A leaflet run stores the picture or PDF under
  `organizations/{id}/enrichment/leaflets/incoming/` with the
  `leaflet-pending` tag. The vision call uses a presigned GET. A
  picture is copied to the public prefix only when its proposal is
  applied. Rasters under `rasters/` and unused uploads are deleted.
  Text PDFs skip transcription. A scanned PDF sends its largest page
  image to the vision model. Transcription is skipped when the monthly
  budget is already spent, and it does not use the text-model
  fallbacks. Facts taken from a transcript stay unverified.
  Transcription cost is kept when extract adds its own cost, including
  a cache hit. A cached run does not reuse an older leaflet picture. Applying enrichment proposals stages a data-quality run from
  import settings and publishes `data_quality_run_id` after commit.
  Locations is included only when a venue or activity was saved, and
  categories only when an activity was saved. A busy check is published
  again up to twice, delayed ten minutes, before it is marked busy. A page whose HTML is only a script shell is read from the JSON URLs that same-site script passes to `fetch`. Secret-like fields are dropped, and a shell with nothing readable still ends as `render_required`. Crawl uses proxy `type: "crawl"` and stops after 20 seconds;
  extract is a second delivery because both stages do not fit in the
  120 second function. Extract reads the category-suggestion model,
  fallbacks, and data-collection flag on the session it already holds
  and passes `model`, `fallback_models`, and `deny_data_collection`
  into the OpenRouter call. The admin function's database pool is one
  connection. A second session opened while that one is checked out
  waits out the pool timeout, about 30 seconds, and the client then
  ignores the saved model. Three such reads cost about 90 seconds and
  leave no time for the reply. Configured fallbacks travel in that
  same request, so a busy provider is routed around without a second
  paid call. A 408, 425, 429, or 5xx on the last queue delivery is
  stored as "The model provider was busy. Try again later." The
  prompt and reply caps assume a 40,960-token window; pick a model
  that fits. Translation sweeps
  spend `translation_fix_settings.monthly_cost_limit_usd`, which is
  separate from category-check and location-sweep spend. The location
  sweep also loads the EDB school register through the HTTP proxy.
  After a live import commits, the function sends SQS messages when
  `CATEGORY_SUGGESTION_QUEUE_URL` is set. OpenRouter calls go through
  `app.services.openrouter_client` and the HTTP proxy. The settings
  test uses one 15 second attempt because API Gateway times out at
  29 seconds.
- Environment additions: `CATEGORY_SUGGESTION_QUEUE_URL`,
  `OPENROUTER_API_KEY_SECRET_ARN`, `OPENROUTER_CHAT_COMPLETIONS_URL`,
  `OPENROUTER_MODEL`, `CATEGORY_SUGGESTION_LAMBDA_TIMEOUT_SECONDS`,
  `CATEGORY_SUGGESTION_OPENROUTER_TIMEOUT_SECONDS`,
  `GOOGLE_PLACES_API_KEY` (CDK parameter `GooglePlacesApiKey`,
  `noEcho`; empty disables Google pin lookup),
  `META_GRAPH_API_KEY` (CDK parameter `MetaGraphApiKey`, `noEcho`;
  empty skips Facebook and Instagram logo lookup),
  `META_INSTAGRAM_USER_ID` (CDK parameter `MetaInstagramUserId`;
  empty skips Instagram logos; Facebook still uses the token)
- Memory: 1024 MB (cold start is import-bound; CPU scales with memory)
- Timeout: 120 seconds so one SQS enrichment can wait on a 90-second
  OpenRouter attempt. API Gateway still limits HTTP to 29 seconds, so
  the settings test stays a single ~15 second attempt.
- Duration alarm: p99 ≥ 90 s for 15 min. Category-check and enrichment
  batches are expected to run 10–90 s on this same function, so a 10 s
  threshold pages on healthy scans. User-facing admin HTTP latency is
  the API Gateway p95 alarm.
- X-Ray: active tracing (function segment with init/invocation split)
- Cognito user listing resolves group membership with one
  `list_users_in_group` call per managed group (`ADMIN_GROUP`,
  `MANAGER_GROUP`) instead of one `admin_list_groups_for_user` call per
  user, so the proxy hop count is constant per page.
  `include=managed_organizations` adds the organizations each user on
  that page manages. Callers that omit `include` do not query the
  database. `POST /v1/admin/cognito-users` ensures a passwordless
  manager account for an email and adds the manager group. It sends
  no invitation; sign-in stays the existing one-time code. Granting
  the role signs an existing session out. `RESET_REQUIRED` accounts
  are left unchanged. The acting admin is written to the audit log
  as `cognito_user`. The API Gateway method is ANY because a separate
  POST method exceeds the CloudFormation 500-resource cap.
- Catalog import routes also honor `IMPORTER_GROUP` (default `importer`)
  via the admin authorizer path gate and `_is_importer` in the handler
- Environment:
  - `SES_SENDER_EMAIL`
  - `SUPPORT_EMAIL` (`Reply-To` on ticket decision emails; empty sends
    without `Reply-To`)
  - `SES_TEMPLATE_REQUEST_DECISION` (optional)
  - `SES_TEMPLATE_SUGGESTION_DECISION` (optional)
  - `SES_TEMPLATE_FEEDBACK_DECISION` (optional)
  - `FEEDBACK_STARS_PER_APPROVAL`
  - `NOMINATIM_USER_AGENT`
  - `NOMINATIM_REFERER`
  - `META_GRAPH_API_KEY` (CDK parameter `MetaGraphApiKey`, `noEcho`; empty skips Facebook and Instagram logos)
  - `META_INSTAGRAM_USER_ID` (CDK parameter `MetaInstagramUserId`; empty skips Instagram logos)
  - `ADMIN_IMPORT_EXPORT_BUCKET`
  - `BOARD_CATALOG_MANAGER_ID` (optional catalog manager sub)
  - `ORG_REVIEW_GATE_ENABLED` (same flag as search; CDK default `false`;
    production params set `true`)
- Hosts the organization review queue (Catalog) and import-job history. Shapes
  are in `docs/api/admin.yaml`.
- Hosts data-quality routes under `/v1/admin/org-duplicates`,
  `/v1/admin/name-fixes`, `/v1/admin/location-fixes`, and
  `/v1/admin/translation-fixes` (admin group only). These families share one `/v1/admin/{proxy+}` method so the
  stack stays within the CloudFormation 500-resource cap. Partner
  venue reads and writes, `POST /v1/partner/organization-merges`,
  `POST /v1/partner/organizations/{id}/approve`,
  `POST /v1/partner/organizations/{id}/reject`,
  website enrichment, and enrichment settings use the existing
  `/v1/partner/{proxy+}`.
  Get-by-id for a duplicate group, a name proposal, or a venue
  proposal uses that same proxy. An unknown extra path segment
  on a CRUD resource returns 404. Shapes are in `docs/api/admin.yaml`.
  Design:
  `docs/architecture/data-quality.md`. Imports clean organization names
  on every write and activity names only while the organization is
  `pending_review`.   Name-fix and category-check scans sweep with
  `review_scope` `pending_review` or `all`. A merged organization's
  `source_id` and `place_id` stay resolvable through
  `organization_merges`. An admin delete is stored there with no
  survivor. List and forget those identities at
  `/v1/admin/deleted-organizations`. A manager delete does not block
  a later import.
- For the full endpoint list, see the OpenAPI spec:
  `docs/api/admin.yaml`

### Health check
- Function: HealthCheckFunction
- Handler: backend/lambda/health/handler.py
- Trigger: API Gateway `GET /health`
- Auth: IAM
- Purpose: service health and configuration checks
- DB access: RDS Proxy with IAM auth (`siutindei_app`)

## Auth and security Lambdas

### Pre sign-up trigger
- Function: AuthPreSignUpFunction
- Handler: backend/lambda/auth/pre_signup/handler.py
- Trigger: Cognito User Pool PRE_SIGN_UP
- Purpose: auto-confirm passwordless sign-up, and link a new Google
  or Apple sign-in to the existing account when that provider has
  verified the email. The Google and Apple identity providers map
  `email_verified`; without that mapping the trigger never receives
  it and leaves the federated user unlinked. Runs outside the VPC
  so it can call Cognito.

### Define auth challenge
- Function: AuthDefineChallengeFunction
- Handler: backend/lambda/auth/define_auth_challenge/handler.py
- Trigger: Cognito User Pool DEFINE_AUTH_CHALLENGE
- Purpose: choose the next passwordless challenge step

### Create auth challenge
- Function: AuthCreateChallengeFunction
- Handler: backend/lambda/auth/create_auth_challenge/handler.py
- Trigger: Cognito User Pool CREATE_AUTH_CHALLENGE
- Purpose: generate OTP/magic link and send email

### Verify auth challenge
- Function: AuthVerifyChallengeFunction
- Handler: backend/lambda/auth/verify_auth_challenge/handler.py
- Trigger: Cognito User Pool VERIFY_AUTH_CHALLENGE_RESPONSE
- Purpose: validate passwordless challenge response

### Post authentication
- Function: AuthPostAuthFunction
- Handler: backend/lambda/auth/post_authentication/handler.py
- Trigger: Cognito User Pool POST_AUTHENTICATION
- Purpose: update `custom:last_auth_time` after successful login

### Device attestation authorizer
- Function: DeviceAttestationAuthorizer
- Handler: backend/lambda/authorizers/device_attestation/handler.py
- Trigger: API Gateway request authorizer
- Purpose: verify device attestation JWTs for public search, and accept the
  static public-website token when `X-Origin-Verify` matches
- VPC: **No** (runs outside VPC to fetch JWKS from Firebase)
- Environment: `ATTESTATION_JWKS_URL`, `ATTESTATION_ISSUER`,
  `ATTESTATION_AUDIENCE`, `ATTESTATION_FAIL_CLOSED`,
  `PUBLIC_WWW_ATTESTATION_TOKEN`, `PUBLIC_WWW_ATTESTATION_TOKEN_PREVIOUS`,
  `PUBLIC_WWW_ORIGIN_VERIFY_SECRET`, `PUBLIC_WWW_ORIGIN_VERIFY_SECRET_PREVIOUS`.
  Empty or short values disable that slot. Previous values are for rotation.

### Admin group authorizer
- Function: AdminGroupAuthorizerFunction
- Handler: backend/lambda/authorizers/cognito_group/handler.py
- Trigger: API Gateway request authorizer
- Purpose: verify JWT and check user belongs to the `admin` Cognito group.
  When `IMPORTER_GROUP` is set, also allow that group on catalog import
  routes, owner-UI organization lookup and PATCH, and
  `GET` or `POST /v1/admin/organizations/{id}/enrichment`. Apply,
  dismiss, leaflet start, and `POST .../enrichment/leaflet-upload` stay
  admin-only. An importer may start a website enrichment on the
  five-segment path. A leaflet body on that path is 403.
  A dedicated importer authorizer Lambda is not used (500-resource cap).
- VPC: **No** (runs outside VPC to fetch JWKS from Cognito)
- Environment: `ALLOWED_GROUPS=admin`, `IMPORTER_GROUP=importer`

### Manager group authorizer
- Function: ManagerGroupAuthorizerFunction
- Handler: backend/lambda/authorizers/cognito_group/handler.py
- Trigger: API Gateway request authorizer
- Purpose: verify JWT and check user belongs to `admin` or `manager` group
- VPC: **No** (runs outside VPC to fetch JWKS from Cognito)
- Environment: `ALLOWED_GROUPS=admin,manager`

### User authorizer (any authenticated user)
- Function: UserAuthorizerFunction
- Handler: backend/lambda/authorizers/cognito_user/handler.py
- Trigger: API Gateway request authorizer
- Purpose: verify JWT for any authenticated Cognito user (no group requirement)
- VPC: **No** (runs outside VPC to fetch JWKS from Cognito)

### Partner API-key authorizer
- Function: PartnerApiKeyAuthorizerFunction
- Handler: backend/lambda/authorizers/api_key/handler.py
- Trigger: API Gateway request authorizer for `/v1/partner/*` routes
- Purpose: validate the `Authorization: Bearer` token against SHA-256 hashed
  keys in the `api_keys` table; passes key id, scope (`read`/`crud`),
  and organization scope to handlers via authorizer context. Scope and
  organization enforcement happens in the handlers because the cached
  Allow policy covers all partner routes.
- DB access: RDS Proxy with IAM auth (`siutindei_app`; column-scoped
  UPDATE grant for `last_used_at`)
- VPC: **Yes** (needs database access, no public JWKS)
- Memory: 1024 MB. The cold path is CPU-bound (imports plus the RDS
  Proxy TLS handshake); 256 MB made one cold call about 7 seconds.
- Dependencies: `requirements-core.txt`, same as search. The handler
  must not import PyJWT, phonenumbers, pycountry, pypdf, or alembic.
- Cache: authorizer results cached 5 minutes, bounding how long a
  revoked key keeps working
- Concurrency: no reserved concurrency (account unreserved pool is at
  the AWS minimum of 100; authorizer caching keeps invocations low)

## Deployment and maintenance Lambdas

### Migrations
- Function: SiutindeiMigrationFunction
- Handler: backend/lambda/migrations/handler.py
- Trigger: CloudFormation custom resource during deploy
- Purpose: run Alembic migrations and optional seed SQL. The logo
  matte reads and writes organisation images when the media bucket is set.
- DB access: direct cluster endpoint with password auth
- Timeout: 15 minutes. Memory: 1024 MB.
- Environment includes `ORGANIZATION_MEDIA_BUCKET` and
  `ORGANIZATION_MEDIA_BASE_URL` so the matte can replace a logo.

### Admin bootstrap
- Function: AdminBootstrapFunction
- Handler: backend/lambda/admin_bootstrap/handler.py
- Trigger: CloudFormation custom resource (optional)
- Purpose: create a bootstrap admin user and add to admin group

### API key rotation
- Function: ApiKeyRotationFunction
- Handler: backend/lambda/api_key_rotation/handler.py
- Trigger: EventBridge scheduled rule (every 90 days)
- Purpose: rotate the API Gateway API key to limit exposure from compromise
- VPC: Yes
- Permissions: API Gateway key management, Secrets Manager read/write
- Environment:
  - `API_GATEWAY_REST_API_ID`: REST API ID
  - `API_GATEWAY_USAGE_PLAN_ID`: usage plan ID
  - `API_KEY_SECRET_ARN`: Secrets Manager ARN for key storage
  - `API_KEY_NAME_PREFIX`: prefix for key names
  - `GRACE_PERIOD_HOURS`: hours to keep old key active (default 24)

### Manager request processor
- Function: ManagerRequestProcessor
- Handler: backend/lambda/manager_request_processor/handler.py
- Trigger: SQS queue (subscribed to SNS manager request topic)
- Purpose: process async ticket submissions from the SNS topic. Stores
  the ticket in the `tickets` table (idempotent via `ticket_id`) and
  sends a notification email to support/admin.
- DB access: RDS Proxy with IAM auth (`siutindei_admin`)
- VPC: Yes
- Permissions: SES send email
- Environment:
  - `DATABASE_SECRET_ARN`, `DATABASE_NAME`, `DATABASE_USERNAME`,
    `DATABASE_PROXY_ENDPOINT`, `DATABASE_IAM_AUTH`
  - `SES_SENDER_EMAIL`, `SUPPORT_EMAIL`
  - `SES_TEMPLATE_NEW_ACCESS_REQUEST` (optional)
  - `SES_TEMPLATE_NEW_SUGGESTION` (optional)
  - `SES_TEMPLATE_NEW_FEEDBACK` (optional)

### AWS / HTTP proxy
- Function: AwsApiProxyFunction
- Handler: backend/lambda/aws_proxy/handler.py
- Trigger: Lambda-to-Lambda invocation (from in-VPC Lambdas)
- Purpose: generic proxy for AWS API calls and outbound HTTP requests
  that cannot be made from inside the VPC
- VPC: **No** (runs outside VPC for internet access)
- X-Ray: active tracing (each proxied call is its own trace; callers do not
  propagate the trace header, so hops are correlated by time, not linked)
- Allow-lists:
  - `ALLOWED_ACTIONS`: comma-separated `service:action` pairs for AWS
    API calls (e.g. `cognito-idp:list_users`)
  - `ALLOWED_HTTP_URLS`: comma-separated URL prefixes for outbound HTTP
    requests (e.g. `https://api.example.com/v1/`)
  - `type: "crawl"` fetches one provider website, copies one image, or
    stores one public leaflet (`op: "leaflet"`). SSRF checks live in
    the crawl handler. Leaflet fetch does not consult robots, matching
    image copy. `ORGANIZATION_MEDIA_BUCKET` and
    `ORGANIZATION_MEDIA_BASE_URL` let it `PutObject` under
    `organizations/*/enrichment/*`.
- Security: only invocable by Lambdas granted `lambda:InvokeFunction`;
  IAM role scoped to specific AWS actions; all requests validated
  against the allow-lists before execution
- Why: Cognito disables PrivateLink when ManagedLogin is configured on
  the User Pool, so a VPC endpoint cannot be used.  This proxy provides
  a reusable channel for any service that is unreachable via PrivateLink.
- Client: in-VPC Lambdas import `app.services.aws_proxy.invoke` (for
  AWS calls) or `app.services.aws_proxy.http_invoke` (for HTTP calls)
- Timeout: 120 seconds. Outbound HTTP is capped at 90 seconds in
  `app.services.aws_proxy`. `ALLOWED_HTTP_URLS` includes Nominatim,
  the EDB school-location CSV, the Places API (New) place prefix,
  `https://graph.facebook.com/`, and the OpenRouter chat completions
  URL. Google calls send the key as `X-Goog-Api-Key`. Facebook logo
  lookup uses the Graph picture edge, and Instagram uses Business
  Discovery. Both send the Meta token as a bearer header, not in the URL.
- OpenRouter: the proxy does not inject the API key. Callers pass
  `Authorization` from Secrets Manager via `app.services.openrouter_client`.

### Category suggestion enrichment
- Function: SiutindeiAdminFunction (same function as the admin API)
- Handler: backend/lambda/category_suggestions/handler.py, loaded by
  backend/lambda/admin/handler.py for SQS events
- Trigger: SQS `category-suggestion-enrich` (batch size 1, max
  concurrency 2, partial batch failures)
- Purpose: ask OpenRouter where an unknown imported category name
  should sit, run category-check batches for activities in
  organizations that are still pending review, and run location-sweep
  batches whose messages carry `location_scan_run_id`, including pin
  lookups whose `lookup` is `nominatim` or `google`, and translation
  batches whose messages carry `translation_scan_run_id`, and website
  enrichment whose messages carry `enrichment_run_id` (`crawl`,
  `leaflet`, `transcribe`, or `extract`)
- DB access: RDS Proxy with IAM auth (`siutindei_admin`)
- VPC: Yes
- Timeout: 120 seconds on the admin function. One OpenRouter attempt
  of up to 90 seconds per receive; SQS retries, and the third failure
  is left for the DLQ.
