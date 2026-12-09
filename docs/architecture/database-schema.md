# Database Schema

This document describes the PostgreSQL schema for the activities
backend. It is based on the SQLAlchemy models and Alembic migrations.

Alembic migrations live in `backend/db/alembic/versions/`.
Seed data lives in `backend/db/seed/seed_data.sql`.

## Extensions and enums

- Extension: `pgcrypto` (used by `gen_random_uuid()` defaults).
- Extension: `pg_trgm` (created by `0041_data_quality`; trigram indexes
  and duplicate scoring).
- Enum `pricing_type`: `per_class`, `per_sessions`, `per_hour`, `per_day`,
  `free`, `per_month`, `per_year`.
- Enum `schedule_type`: `weekly`.
- Enum `ticket_type`: `access_request`, `organization_suggestion`,
  `organization_feedback`.
- Enum `ticket_status`: `pending`, `approved`, `rejected`.

## Table: organizations

Purpose: Organizations that provide activities.

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `name` (text, required)
- `name_key` (text, optional) — folded name maintained by
  `organizations_name_key_trg` before insert or update of `name`
- `description` (text, optional)
- `name_translations` (jsonb, default `{}`) — non-English name translations
- `description_translations` (jsonb, default `{}`) — non-English description translations
- `manager_id` (text, required) — Cognito user sub of the organization manager
- `phone_country_code` (text, optional) — ISO 3166-1 alpha-2 country code
- `phone_number` (text, optional) — national phone number digits
- `email` (text, optional)
- `whatsapp` (text, optional)
- `facebook` (text, optional)
- `instagram` (text, optional)
- `tiktok` (text, optional)
- `twitter` (text, optional)
- `xiaohongshu` (text, optional)
- `wechat` (text, optional)
- `website` (text, optional) — the organization's own site, at most
  400 characters in the API. `source_url` stays the catalog page the
  listing was taken from.
- `media_urls` (text[], default empty array)
- `logo_media_url` (text, optional)
- `logo_transparent` (boolean, default false) — true after a person
  saves a PNG or WebP that has a transparent pixel, or after the
  stored-logo matte flags a file that already has one or replaces a
  flat edge colour with a transparent PNG. Public tiles draw the logo
  over a photo only then.
- `place_id` (text, optional) — Google Places id
- `status` (text, default `operational`) — `operational`,
  `closed_temporarily`, `closed_permanently`, or `hidden`
- `status_changed_at` (timestamptz, optional)
- `status_source` (text, optional) — `owner`, `provider`, `places`,
  or `importer`
- `source` (text, optional) — catalog source (`lcsd`, `edb`, `swd`,
  `places`, `competitor`, `recommendation`, `manual`). Unset and
  blank values are Manual. The column stays nullable; readers treat
  empty the same as `manual`.
- `source_id` (text, optional) — explicit import field, or parsed from
  `sourceId=` in `vetting_note`
- `source_url` (text, optional) — page the listing was taken from.
  Admin-write only; manager routes ignore this field.
- `source_note` (text, optional) — free-text vetting note after catalog
  `key=value` pairs are removed. Admin-write only; manager routes
  ignore this field.
- `description_source` (text, optional) — `template`, `official`,
  `places`, or `enrich`
- `parent_verified` (boolean, default `false`) — set only by an admin
  in the organization editor. Public search sends it so the website can
  show a Parent-Verified badge. Manager writes and imports ignore it.
- `parent_verified_at` (timestamptz, optional) — when a parent last
  checked the organization. Turning `parent_verified` on stamps the
  server time unless the admin sends an earlier date; sending a date
  again records a re-check; turning the flag off clears it. Null for
  organizations verified before migration `0065_activity_kind_facts`,
  because the real date is not known. Admin-write only, like
  `parent_verified`.
- `review_status` (text, default `pending_review`) — `pending_review`,
  `approved`, or `rejected`. Public search applies this only when
  `ORG_REVIEW_GATE_ENABLED=true`. `v_catalog_health` always counts
  `approved` rows.
- `reviewed_at` (timestamptz, optional)
- `reviewed_by` (text, optional) — actor who last set review status.
  An admin decision stores a Cognito sub. A partner rejection stores
  the authorizer subject, or `api-key:<id>` when that subject is omitted.
- `review_notes` (text, optional)
- `review_reason` (text, optional) — `not_relevant`, `duplicate`,
  `poor_data`, or `other`. Null unless `review_status` is `rejected`.
- `import_job_id` (uuid, optional, FK → `import_jobs.id`, ON DELETE
  SET NULL) — the job that created the organization. Later imports
  do not replace it. A null value is filled when history records a
  create.
- `last_imported_at` (timestamptz, optional) — set on every live import,
  including updates. A null value is filled from the latest import
  history time: a catalog version written by an import, or a completed
  live job result of created, updated, skipped, or unchanged. A stored
  time is left in place.
- `created_at` (timestamptz, default `now()`)
- `updated_at` (timestamptz, default `now()`)
- `version` (integer, default 1) — catalog version; triggers bump it
- `media_version` (integer, default 1) — version of `media_urls` and
  `logo_media_url`

Relationships:
- One organization has many locations.
- One organization has many activities.

Constraints:
- UNIQUE (case-insensitive) on `lower(trim(name))`
- Partial UNIQUE on `place_id` where `place_id IS NOT NULL`
- CHECK `organizations_parent_verified_at_check`: `parent_verified_at`
  is null unless `parent_verified` is true
- B-tree index on `name_key`
- GIN index `organizations_name_trgm_idx` on `lower(name)` using
  `gin_trgm_ops` (`pg_trgm`)

Public search excludes `closed_permanently` and `hidden` (it
counts only `operational` and `closed_temporarily` rows). When
`ORG_REVIEW_GATE_ENABLED=true` it also requires
`review_status = approved`. `v_catalog_health` always requires both.
The public sitemap is a static route list and does not enumerate
listings.

`import_jobs.status` is `running`, `completed`, or `failed`. A live
import commits `running` before it writes organizations. If that work
raises, the job is marked `failed` and the same object key can be
retried. Dry runs stay `completed` and do not block a later live import.

Seed assessment: migration `0033_org_review_status` backfills every
existing organization to `pending_review`. `seed_data.sql` sets
`review_status = approved` on the two local organizations so a
gated local search still returns them. No new seed table.
Migration `0041_data_quality` adds `name_key` as nullable and fills it
with a trigger, so existing seed inserts that omit the column stay
valid. It also inserts the `name_fix_settings` singleton. No
`seed_data.sql` change.
Migration `0047_org_website` adds nullable `website`. Seed inserts
omit the column and still run. No seed rows change.
Migration `0054_org_review_reason` adds nullable `review_reason`.
Seed inserts omit it. The two local organizations are `approved`, so
the check that a reason exists only on a rejected row holds. No seed
rows change.
Migration `0065_activity_kind_facts` adds nullable
`parent_verified_at`. The seed organizations are not verified, so its
check holds. No seed rows change.

## Table: organization_merges

Purpose: Remember a removed organization's `source_id`, `place_id`,
and name. A merge resolves a later import to the survivor. An admin
delete sets `kind` to `delete` and leaves `survivor_org_id` null so
a later import does not create that identity again. A manager delete
does not write a row.

Columns:
- `id` (UUID, PK)
- `merged_org_id` (UUID, required) — id of the removed organization
- `survivor_org_id` (UUID, nullable, FK → `organizations.id`,
  ON DELETE CASCADE) — organization that kept the record. Null only
  when `kind` is `delete`.
- `kind` (text, required, default `merge`) — `merge` or `delete`
- `source` (text, optional)
- `source_id` (text, optional)
- `place_id` (text, optional)
- `snapshot` (jsonb, required) — a merge stores the removed contact
  fields. A delete stores `name` and `names` only.
- `moved_counts` (jsonb, default `{}`)
- `merged_by` (text, optional) — actor for a merge or a delete
- `merged_at` (timestamptz, default `now()`) — time of a merge or a delete

Indexes: `source_id`, `place_id`, `survivor_org_id`.

## Table: organization_duplicate_dismissals

Purpose: Pairs an admin marked as not the same organization. Those
pairs are not grouped again.

Columns:
- `id` (UUID, PK)
- `org_id_low` (UUID, FK → `organizations.id`, ON DELETE CASCADE)
- `org_id_high` (UUID, FK → `organizations.id`, ON DELETE CASCADE)
- `dismissed_by` (text, optional)
- `dismissed_at` (timestamptz, default `now()`)

Constraints: unique pair, and `org_id_low` <> `org_id_high`.

## Table: name_fix_proposals

Purpose: Pending, applied, or dismissed name cleanups for organizations
and for activities whose organization is still `pending_review`.

Columns:
- `id` (UUID, PK)
- `entity_type` (text) — `organization` or `activity`
- `entity_id` (UUID, required)
- `field` (text) — `name`
- `current_value` (text, required)
- `proposed_value` (text, required)
- `rules` (jsonb, default `[]`)
- `translation_patch` (jsonb, optional)
- `status` (text) — `pending`, `applied`, or `dismissed`
- `scan_run_id` (UUID, optional) — the data-quality run that proposed it
- `input_hash` (text, optional) — hash of the scanned input, so an
  unchanged row is not re-proposed
- `decided_by` (text, optional)
- `decided_at` (timestamptz, optional)
- `created_at` / `updated_at` (timestamptz)

Constraints: partial unique index on pending `(entity_type, entity_id, field)`.

## Table: import_baselines

Purpose: The normalised file shape from the last import that saw an
entity. Empty until an import writes it. `seed_data.sql` is unchanged.
No foreign key, so a row outlives a deleted catalog record.

Columns:
- `entity_type` (text) — `organization`, `location`, `activity`,
  `pricing`, or `schedule`
- `entity_id` (UUID)
- `org_id` (UUID, optional)
- `source` (text, optional)
- `payload` (jsonb)
- `import_job_id` (UUID, optional)
- `created_at` / `updated_at` (timestamptz)

Primary key: `(entity_type, entity_id)`. Expression indexes on
`(org_id, lower(trim(payload->>'name')))` and
`(org_id, lower(trim(payload->>'address')))`.

## Table: import_change_proposals

Purpose: One field where the source and the catalog both moved since
the source last reported it. Empty until an import queues a conflict.
`seed_data.sql` is unchanged. No foreign key.

Columns:
- `id` (UUID, primary key)
- `entity_type` (text) — same set as `import_baselines`
- `entity_id` (UUID)
- `org_id` (UUID, optional)
- `field` (text)
- `base_value` / `current_value` / `proposed_value` (jsonb, optional)
- `import_job_id` (UUID, optional)
- `status` (text) — `pending`, `applied`, or `dismissed`
- `decided_by` (text, optional)
- `decided_at` (timestamptz, optional)
- `created_at` / `updated_at` (timestamptz)

Constraints: partial unique index on pending
`(entity_type, entity_id, field)`. Index on `(org_id, status)`.

## Table: import_settings

Purpose: Singleton (`id = 1`) for what an import does. The migration
inserts the row. `seed_data.sql` is unchanged.

Columns:
- `skip_deleted_organizations` (boolean, default true)
- `name_cleanup` (text) — `off`, `propose`, or `apply`
- `unknown_categories` (text) — `capture` or `fail`
- `duplicates` (text) — `off` or `report`
- `locations` (text) — `off` or `check`
- `categories` (text) — `off` or `check`
- `existing_rows` (text, default `merge`) — `apply`, `merge`, or `propose`
- `approved_organizations` (text, default `propose`) — `merge` or `propose`
- `updated_by` (text, optional)
- `updated_at` (timestamptz)

The row is audited.

## Table: data_quality_runs

Purpose: One queued check pass, from an import, an enrichment apply,
or Run checks. `trigger` is `import`, `enrichment`, or `manual`.
`model_answers` and `lookup_answers` store the first reply for an
input hash. Proposal and review rows store `input_hash`. Scan runs
store `data_quality_run_id`.

## Table: name_fix_settings

Purpose: Singleton (`id = 1`) of enabled name rules, capital-letter
exceptions, and bracket suffixes.

Columns:
- `id` (integer, PK)
- `enabled_rules` (jsonb, required)
- `exception_words` (jsonb, required)
- `bracket_suffixes` (jsonb, required)
- `updated_at` (timestamptz)

Seed assessment: the migration inserts the default row. No
`seed_data.sql` change.

## Table: location_scan_runs

Purpose: One venue sweep. Rules run in the request. Model batches
continue on the category-suggestion queue.

Columns:
- `id` (UUID, PK)
- `status` (text) — `queued`, `running`, `done`, or `failed`
- `requested_by` (text, optional)
- `org_id` (UUID, optional, FK → `organizations.id`, ON DELETE SET NULL)
- `review_scope` (text) — `pending_review` or `all`
- `entity_type` (text, optional) — `organization`, `activity`, or `location`
- `total_entities`, `batches_total`, `batches_done` (integer)
- `created_count`, `updated_count`, `skipped_count`, `cleared_count`, `auto_applied_count`, `queued_count`, `failed_count` (integer)
- `cost_usd` (numeric)
- `truncated` (boolean)
- `error` (text, optional)
- `processed_message_ids` (jsonb, default `[]`)
- `created_at` / `updated_at` / `finished_at` (timestamptz)

Constraints: partial unique index so only one `queued` or `running` row exists.

## Table: location_fix_proposals

Purpose: A suggested venue link, a new location, or a fix for an
existing location.

Columns:
- `id` (UUID, PK)
- `entity_type` (text) — `organization`, `activity`, or `location`
- `entity_id` (UUID, required)
- `org_id` (UUID, required, FK → `organizations.id`, ON DELETE CASCADE)
- `kind` (text) — `link_existing`, `create_location`, `unresolved`, or `update_location`
- `target_location_id` (UUID, optional, FK → `locations.id`, ON DELETE SET NULL)
- `proposed_location` (jsonb, optional)
- `source` (text) — `rule:single_location`, `rule:pricing_schedule`,
  `rule:name_area`, `rule:no_venue`, `model`, `rule:missing_coordinates`,
  `rule:empty_address`, `rule:pin_outside_area`, `rule:open_data`,
  `lookup:nominatim`, or `lookup:google`
- `confidence` (numeric, optional)
- `rationale` (text, optional)
- `status` (text) — `pending`, `applied`, or `dismissed`
- `scan_run_id` (UUID, optional, FK → `location_scan_runs.id`, ON DELETE SET NULL)
- `decided_by` (text, optional)
- `decided_at` (timestamptz, optional)
- `created_at` / `updated_at` (timestamptz)

Constraints: partial unique index on pending `(entity_type, entity_id)`.

## Table: location_fix_settings

Purpose: Singleton (`id = 1`) monthly budget for location-model sweeps.
Category-check spend is not included.

Columns:
- `id` (integer, PK)
- `monthly_cost_limit_usd` (numeric, required, greater than 0 and at most 1000)
- `updated_at` (timestamptz)

Seed assessment: migration `0042_location_fixes` inserts the default
row. `location_scan_runs` and `location_fix_proposals` stay empty. No
`seed_data.sql` change.

## Table: translation_scan_runs

Purpose: One sweep that queues names and descriptions missing English,
Chinese, or Hong Kong Chinese.

Columns:
- `id` (UUID, PK)
- `status` (text) — `queued`, `running`, `done`, or `failed`
- `requested_by` (text, optional)
- `org_id` (UUID, optional, FK → `organizations.id`, ON DELETE SET NULL)
- `review_scope` (text) — `pending_review` or `all`
- `entity_type` (text, optional) — `organization` or `activity`
- `total_entities`, `batches_total`, `batches_done` (integer)
- `created_count`, `updated_count`, `skipped_count`, `cleared_count`, `queued_count`, `failed_count` (integer)
- `cost_usd` (numeric)
- `truncated` (boolean)
- `error` (text, optional)
- `processed_message_ids` (jsonb, default `[]`)
- `created_at` / `updated_at` / `finished_at` (timestamptz)

Constraints: partial unique index so only one `queued` or `running` row exists.

## Table: translation_fix_proposals

Purpose: A suggested translation for a missing name or description language.

Columns:
- `id` (UUID, PK)
- `entity_type` (text) — `organization` or `activity`
- `entity_id` (UUID, required)
- `org_id` (UUID, required, FK → `organizations.id`, ON DELETE CASCADE)
- `field` (text) — `name` or `description`
- `source_text` (jsonb) — languages that were already present
- `proposed_text` (jsonb) — languages the model filled
- `missing_languages` (jsonb) — `en`, `zh`, and/or `zh-HK`
- `source` (text) — `model`
- `confidence` (numeric, optional)
- `rationale` (text, optional)
- `status` (text) — `pending`, `applied`, or `dismissed`
- `scan_run_id` (UUID, optional, FK → `translation_scan_runs.id`, ON DELETE SET NULL)
- `input_hash` (text, optional)
- `decided_by` (text, optional)
- `decided_at` (timestamptz, optional)
- `created_at` / `updated_at` (timestamptz)

Constraints: partial unique index on pending `(entity_type, entity_id, field)`.

## Table: translation_fix_settings

Purpose: Singleton (`id = 1`) monthly budget for translation sweeps.
Category-check and location-sweep spend are not included.

Columns:
- `id` (integer, PK)
- `monthly_cost_limit_usd` (numeric, required, greater than 0 and at most 1000)
- `updated_at` (timestamptz)

Seed assessment: migration `0053_translation_fixes` inserts the default
row. `translation_scan_runs` and `translation_fix_proposals` stay empty.
No `seed_data.sql` change.

## Table: org_enrichment_runs

Purpose: One crawl-and-extract pass for a single organization. The admin
function crawls on the proxy, then extracts on a second queue delivery.

Columns:
- `id` (UUID, PK)
- `org_id` (UUID, FK → `organizations.id`, ON DELETE CASCADE)
- `status` (text) — `queued`, `running`, `extracting`, `ready`, `failed`, or `render_required`
- `requested_by` (text, optional)
- `seed_url` (text, required) — website seed, or the first leaflet URL
- `source` (text, required, default `website`) — `website` or `leaflet`
- `leaflet_items` (jsonb, optional) — the one to four URLs or object keys for a leaflet run
- `pages` (jsonb, default `[]`) — fetched page text kept for the extract stage
- `pages_fetched` / `bytes_fetched` (integer)
- `model` (text, optional)
- `cost_usd` (numeric)
- `input_hash` (text, optional)
- `error` (text, optional)
- `processed_message_ids` (jsonb, default `[]`)
- `created_at` / `finished_at` (timestamptz)

Constraints: partial unique index `org_enrichment_runs_active_org_idx` on
`org_id` where status is `queued`, `running`, or `extracting`. Check
`org_enrichment_runs_source_check` limits `source` to `website` or
`leaflet`.

## Table: org_enrichment_proposals

Purpose: One suggested catalog change. An admin applies or dismisses it.
Nothing is written to the organization until apply.

Columns:
- `id` (UUID, PK)
- `run_id` (UUID, FK → `org_enrichment_runs.id`, ON DELETE CASCADE)
- `org_id` (UUID, FK → `organizations.id`, ON DELETE CASCADE)
- `section` / `kind` / `label` (text)
- `entity_type` (text, optional), `entity_id` (UUID, optional), `field` (text, optional)
- `current_value` (jsonb, optional), `proposed_value` (jsonb)
- `confidence` (numeric), `unverified` (boolean)
- `evidence` (jsonb)
- `status` (text) — `pending`, `applied`, `dismissed`, or `superseded`
- `proposed_hash` (text) — identity of the suggestion; a dismissed hash is not proposed again. Applying that picture clears every dismissed copy of the hash. An applied picture also stores `stored_url` in `proposed_value`. That address is not part of the hash. Dismissing the picture, or removing that address from the organization's media, sets the proposal back to `dismissed`.
- `decided_by` / `decided_at` (optional)
- `created_at` (timestamptz)

Copied images store `copyright_notice` inside `proposed_value` and on the
S3 object metadata. The notice is not shown on the public site.

## Table: org_enrichment_settings

Purpose: Singleton (`id = 1`) monthly budget and crawl limits for website
enrichment. Category-check, location-sweep, and translation spend are
not included.

Columns:
- `id` (integer, PK)
- `monthly_cost_limit_usd` (numeric, required, greater than 0 and at most 1000, default 25)
- `max_pages` (integer, 1 to 20, default 12)
- `max_page_bytes` (integer, default 1000000)
- `copy_media` (boolean, default true)
- `min_confidence_shown` (numeric, 0 to 1, default 0.5)
- `leaflet_model` (text, optional) — OpenRouter vision slug for leaflet transcription
- `updated_at` (timestamptz)

Seed assessment: migration `0055_org_enrichment` inserts the settings
row and grants `siutindei_admin` select, insert, update, and delete on
these three tables. `org_enrichment_runs` and `org_enrichment_proposals`
stay empty. No `seed_data.sql` change. `0056_org_enrichment_pages`
widens `max_pages` from 1 to 8 to 1 to 20, and moves the default and a
row still on 6 to 12. `0063_leaflet_enrich` adds `source`,
`leaflet_items`, and `leaflet_model`. Existing runs stay `website`.
No `seed_data.sql` change.

## Table: geographic_areas

Purpose: Hierarchical lookup of valid geographic areas
(country > region > city > district > neighbourhood).

Hong Kong uses four `level=region` nodes (Hong Kong Island, Kowloon, New Territories,
Islands) between the `HK` country row and the 18 district rows. Each district has
`level=neighbourhood` children. A Hong Kong location stores a neighbourhood.
Search still matches an area and any descendant. Home wizard region choices
reference the region UUIDs; neighbourhood choices reference the neighbourhood UUIDs.

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `parent_id` (UUID, FK -> geographic_areas.id, cascade delete, nullable for countries)
- `name` (text, required)
- `name_translations` (jsonb, default `{}`) — non-English name translations
- `level` (text, required — `country`, `region`, `city`, `district`, or `neighbourhood`)
- `code` (text, optional — ISO 3166-1 alpha-2 for countries)
- `active` (boolean, default true — controls country visibility)
- `display_order` (integer, default 0)
- `lat` (numeric(9,6), optional) — neighbourhood centroid
- `lng` (numeric(9,6), optional) — neighbourhood centroid

Constraints:
- UNIQUE(`parent_id`, `name`)
- `locations_area_leaf` rejects a location whose `area_id` still has children
- `geographic_area_parent_unused` rejects a new child under an area a location already uses

Indexes:
- `geo_areas_parent_idx` on `parent_id`
- `geo_areas_level_idx` on `level`
- `geo_areas_code_idx` on `code`

## Table: activity_categories

Purpose: Hierarchical lookup of activity categories.

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `parent_id` (UUID, FK -> activity_categories.id, nullable for roots)
- `name` (text, required)
- `name_translations` (jsonb, default `{}`) — non-English name translations
- `display_order` (integer, default 0)
- `show_in_wizard` (boolean, default false) — home wizard activity type.
  Pending categorisation and the fixed roots cannot set this. Delete is
  refused while it is true. Migration `0066_family_guide_taxonomy`
  flags the nine topics (`…1301` to `…1309`) and deletes the seven
  `0040` groups. Workshop, Class, Outdoor activity, Indoor fun, and
  Sport stay as legacy roots. `scripts/codegen/generate_home_wizard_choices.py --write`
  copies flagged rows into the static wizard JSON. `--from-json` reads
  an admin category export when the database is not reachable.
- `hidden_from_public` (boolean, not null, default false) — public and
  partner search skip activities in this category or any category
  under it. Added by `0066_family_guide_taxonomy`, true on Schools and
  Members-only clubs. Pending categorisation cannot set it.

Constraints:
- UNIQUE(`parent_id`, `name`)
- UNIQUE(`name`) WHERE `parent_id` IS NULL
  (`uq_activity_category_root_name`). Postgres treats NULL as distinct
  in the pair above, so this partial index stops two roots sharing a name.

Indexes:
- `activity_categories_parent_idx` on `parent_id`
- `activity_categories_name_idx` on `name`
- `uq_activity_category_root_name` on `name` where `parent_id` is null

The system row Pending categorisation
(`c1111111-1111-1111-1111-111111111199`, Chinese name 待分類,
`display_order` 9999) holds activities whose imported category name
is not resolved yet. It cannot be renamed, re-parented, deleted, or
used as a parent. Public search excludes it.

The five fixed roots from `0066_family_guide_taxonomy` are Places to
play (`c1111111-1111-1111-1111-111111111401`), Nurseries and
kindergartens (`…1402`), Eat with kids (`…1403`), Schools (`…1404`),
and Members-only clubs (`…1405`). They cannot be renamed, re-parented,
deleted, or put in the home wizard. Their children are ordinary rows.
The first three decide the `kind` of an activity under them. Schools
holds Primary school (`…1213`), Secondary school (`…1214`), and
International and prep schools (`…1215`).

## Table: category_suggestion_settings

Purpose: Singleton admin settings for category capture and OpenRouter.
The row id is `c2222222-2222-2222-2222-222222222201`.

Columns:
- `id` (UUID, PK)
- `on_import_enabled` (boolean, default true)
- `auto_enrich_enabled` (boolean, default true)
- `openrouter_model` (text, nullable)
- `fallback_models` (text[], default empty)
- `max_evidence_items` (integer, default 25, check 5–50)
- `deny_data_collection` (boolean, default true)
- `auto_assign_threshold` (numeric(4,3), nullable, default 0.900;
  null turns auto-assign off; check 0.5–1)
- `monthly_cost_limit_usd` (numeric(12,2), default 50, check greater
  than 0 and at most 1000). A new category check is refused once this
  month's category-check spend reaches the limit.
- `updated_by` (text, nullable)
- `updated_at` (timestamptz)

## Table: category_suggestions

Purpose: One proposed category per normalised requested name.

Columns include `fingerprint` (unique), `requested_name`, `source`,
`status` (`pending`, `approved`, `merged`, `rejected`),
`enrichment_status` (`none`, `queued`, `running`, `done`, `failed`),
model output (`suggested_name`, `name_translations`,
`suggested_parent_id`, `maps_to_category_id`, `confidence`,
`rationale`, `alternatives`, `usage`), decision fields
(`created_category_id`, `merged_into_category_id`, `decided_by`,
`decided_at`, `decision_notes`), `activity_count`, and timestamps.
Category foreign keys use `ON DELETE SET NULL`.

Indexes: status, enrichment status, created_at, unique fingerprint.

## Table: category_suggestion_activities

Purpose: Evidence link from a suggestion to an imported activity.

Primary key: (`suggestion_id`, `activity_id`). `org_id` cascades with
the organization. `import_job_id` is set null when the job is removed.
`suggestion_id` and `activity_id` cascade.

## Table: category_scan_runs

Purpose: One admin category-check run over activities in
pending-review organizations.

Columns: `id`, `status` (`queued`, `running`, `done`, `failed`),
`requested_by`, optional `org_id` (set null when the organization is
removed), `mode` (`verify` or `discover`, default `verify`),
`ignore_current_category` (boolean, default false) for a verify run
that must not trust the current assignment,
`labels_total` for a discover run, batch and result counters,
`cost_usd`, `error`,
`processed_message_ids` (JSON array of SQS message ids), and
timestamps. `org_id` uses `ON DELETE SET NULL`.

## Table: activity_category_reviews

Purpose: One model verdict for an activity in a category-check run.

Columns: `scan_run_id`, `activity_id`, `org_id`, the category at scan
time, `verdict` (`confirm`, `reassign`, `propose`), optional
`proposed_category_id` and `suggestion_id`, `confidence`, `rationale`,
`status` (`confirmed`, `pending`, `auto_applied`, `applied`,
`dismissed`, `reverted`), `previous_category_id`, and decision fields.
Unique on (`scan_run_id`, `activity_id`). Partial unique index
`activity_cat_reviews_one_pending` allows one `pending` row per
activity. Category foreign keys use
`ON DELETE SET NULL`. Activity, organization, run, and suggestion
foreign keys cascade or set null with the parent row.

## Table: locations

Purpose: Physical or logical locations for an organization.

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `org_id` (UUID, FK -> organizations.id, cascade delete)
- `area_id` (UUID, FK -> geographic_areas.id, required, must be a leaf)
- `name` (text, optional) — venue label. Blank is stored as null.
  Not unique. The admin API limits it to 200 characters. Pricing and
  Schedules show it, and the address when it is null. Imports do not
  write it; import `name` is still the address.
- `status` (text, required, default `open`) — `open`,
  `temporarily_closed`, or `permanently_closed`. The admin editor
  shows Open, Temporarily Closed, or Permanently Closed. Admins and
  managers may set it. While it is closed, address, area, latitude,
  longitude, and `place_id` stay as stored. A new import may set it.
  A later import does not change it and does not rewrite those
  fields. Public search omits `permanently_closed` and returns the
  status for venues that stay listed.
- `address` (text, optional)
- `lat` (numeric(9,6), optional)
- `lng` (numeric(9,6), optional)
- `place_id` (text, optional) — copied from the organization when the
  importer creates a venue from the org address
- `created_at` (timestamptz, default `now()`)
- `updated_at` (timestamptz, default `now()`)
- `version` (integer, default 1)

Indexes:
- `locations_org_idx` on `org_id`
- `locations_area_idx` on `area_id`
- Partial UNIQUE on `place_id` where `place_id IS NOT NULL`

Constraints:
- UNIQUE (case-insensitive) on (`org_id`, `lower(trim(address))`)
- `locations_status_check` — `status` is `open`, `temporarily_closed`,
  or `permanently_closed`

## Table: activities

Purpose: Activities offered by organizations.

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `org_id` (UUID, FK -> organizations.id, cascade delete)
- `category_id` (UUID, FK -> activity_categories.id, restrict delete)
- `name` (text, required)
- `description` (text, optional)
- `name_translations` (jsonb, default `{}`) — non-English name translations
- `description_translations` (jsonb, default `{}`) — non-English description translations
- `source_url` (text, optional) — page the activity was taken from.
  Admin-write only; manager routes ignore this field.
- `source_note` (text, optional) — free-text vetting note after catalog
  `key=value` pairs are removed. Admin-write only; manager routes
  ignore this field.
- `source_category_name` (text, optional) — category label from the
  import file. Kept when the activity is assigned to an existing
  category. Manager routes ignore this field.
- `age_range` (int4range, required) — inclusive ages from 0 to 18.
  A higher age is stored as 18 by the write paths. Postgres keeps an
  exclusive upper bound, so 18 is `upper = 19`.
- `kind` (text, default `class`) — listing kind: `class`, `camp`,
  `place`, `preschool`, or `eat`. It decides what the card and page
  show. Admin-write only; manager routes ignore it. An import that
  sends no kind for a new activity gets `camp` when the name reads like
  a camp or workshop, else `class`.
- `facts` (jsonb, default `{}`) — parent-checked facts as booleans:
  `true` means a parent saw it, `false` that a parent saw it is
  missing, and an absent key that nobody checked. The allowed keys
  depend on `kind` (`app.services.listing_kinds.FACT_KEYS`); changing
  the kind drops keys the new kind does not allow. Admin-write only.
- `tile_media_url` (text, optional) — photo pinned on the public tile.
  It must be one of the organisation's `media_urls` and must not be
  the logo. Null uses the first media URL that is not the logo.
  Removing that URL, or marking it as the logo, clears the pin.
- `created_at` (timestamptz, default `now()`)
- `updated_at` (timestamptz, default `now()`)
- `version` (integer, default 1)

Indexes:
- `activities_age_gist` on `age_range` (GiST)
- `activities_org_idx` on `org_id`
- `activities_category_idx` on `category_id`
- `activities_kind_idx` on `kind`

Constraints:
- UNIQUE (case-insensitive) on (`org_id`, `lower(trim(name))`)
- CHECK `activities_kind_check`: `kind` is one of the five kinds
- CHECK `activities_facts_object_check`: `jsonb_typeof(facts) = 'object'`
- CHECK `activities_age_range_check`: `lower(age_range)` is 0 to 18
  and `upper(age_range)` is at most 19 (inclusive maximum 18)

Migration `0065_activity_kind_facts` backfills `kind` from the `0040`
leaves: `place` for the Play and outdoors and Culture groups, the three
sports venue leaves, and their play and culture leaves; `preschool` for
Kindergarten and nursery and Day crèche and childcare. Of the rest, a
name matching `camp`, `workshop`, or `holiday course`, or containing
夏令營, 冬令營, 日營, 工作坊, or 暑期班, becomes `camp`. The backfill
writes no catalog version. Seed assessment: both columns have defaults
the checks accept, and seed inserts omit them. No seed rows change.

## Table: activity_locations

Purpose: Join table for activities and locations.

Columns:
- `activity_id` (UUID, PK, FK -> activities.id, cascade delete)
- `location_id` (UUID, PK, FK -> locations.id, cascade delete)

Indexes:
- `activity_locations_location_idx` on `location_id`

Admin import attaches each activity to the single venue from this
import's `locations[]` (or expanded flat location). It does not
look up other venues already on the org. Alembic
`0031_link_orphan_activities` backfills activities that have no join
when the org has exactly one location. The upgrade is irreversible
(downgrade is a no-op) and the INSERT fires the
`activity_locations` audit trigger with no app session user
(`source='trigger'`). Seed assessment: insert-only backfill;
`seed_data.sql` already inserts joins with `NOT EXISTS`, so seed
stays compatible.

## Table: activity_pricing

Purpose: Pricing for an activity at a location.

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `activity_id` (UUID, FK -> activities.id, cascade delete)
- `location_id` (UUID, FK -> locations.id, cascade delete)
- `pricing_type` (enum `pricing_type`, required)
- `amount` (numeric(10,2), required). The price, or the lower bound of a range.
- `amount_max` (numeric(10,2), optional). The upper bound of a range. Null is one price.
- `currency` (text, default `HKD`)
- `sessions_count` (integer, optional)
- `free_trial_class_offered` (boolean, default `false`).
  The API and website enrichment store `true` for `per_class`,
  `per_sessions`, and `per_month`. Every other pricing type
  stores `false`. No check constraint enforces this.
- `version` (integer, default 1)

Constraints:
- `pricing_sessions_count_check`:
  `sessions_count` is required and > 0 when
  `pricing_type = 'per_sessions'`.
- `pricing_amount_max_check`: `amount_max` is null, or greater than
  `amount`. A `free` row has no `amount_max`.

Indexes:
- `activity_pricing_type_amount_idx` on `pricing_type`, `amount`
- `activity_pricing_location_idx` on `location_id`

## Table: activity_schedule

Purpose: Weekly schedule definitions for an activity at a location. A
schedule with dates is one session of a camp or workshop: its entries
give the daily hours on the weekdays it runs between the two dates.

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `activity_id` (UUID, FK -> activities.id, cascade delete)
- `location_id` (UUID, FK -> locations.id, cascade delete)
- `schedule_type` (enum `schedule_type`, required)
- `languages` (text[], default empty array)
- `version` (integer, default 1)
- `starts_on` (date, nullable) — first day of a dated session, Hong Kong
  calendar
- `ends_on` (date, nullable) — last day of a dated session, Hong Kong
  calendar

Constraints:
- `schedule_type_weekly_only`: schedule_type must be `weekly`
- `schedule_dates_check`: both dates null, or both set with
  `ends_on >= starts_on`

Indexes:
- `schedule_unique_activity_location_languages_start`: unique on
  (`activity_id`, `location_id`, `languages`, `starts_on`) with
  `NULLS NOT DISTINCT`, so an undated schedule stays one per activity,
  venue, and language set, and a camp has one session per start date
- `activity_schedule_ends_on_idx` on `ends_on` where it is set
- `activity_schedule_languages_gin` on `languages` (GIN)

## Table: activity_schedule_entries

Purpose: Weekly schedule entries associated with a schedule definition.

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `schedule_id` (UUID, FK -> activity_schedule.id, cascade delete)
- `day_of_week_utc` (smallint, required, 0=Sunday)
- `start_minutes_utc` (integer, required, minutes after midnight)
- `end_minutes_utc` (integer, required, minutes after midnight)

Constraints:
- `schedule_entry_day_range`: 0 to 6
- `schedule_entry_start_minutes_range`: 0 to 1439
- `schedule_entry_end_minutes_range`: 0 to 1439
- `schedule_entry_minutes_order`: start and end must differ
- `schedule_entry_unique`: unique on (`schedule_id`, `day_of_week_utc`,
  `start_minutes_utc`, `end_minutes_utc`)

Indexes:
- `activity_schedule_entries_schedule_idx` on `schedule_id`
- `activity_schedule_entries_day_idx` on
  `day_of_week_utc`, `start_minutes_utc`, `end_minutes_utc`
- `activity_schedule_entries_order_idx` on
  `schedule_id`, `day_of_week_utc`, `start_minutes_utc`, `id`
  (first entry per schedule for public search)

## Table: organizations (migration notes)

The following columns were added/renamed after the initial schema:

- `media_urls` was originally named `picture_urls` (renamed in migration 0006)
- `manager_id` was originally named `owner_id` (renamed in migration 0009)

## Table: tickets

Purpose: User-submitted tickets for admin review. The `ticket_type`
column determines the workflow; optional columns are populated as
needed by each type.

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `ticket_id` (text, unique, required) — progressive ID (prefix + 5 digits)
- `ticket_type` (enum `ticket_type`, required) — workflow discriminator
  (`access_request`, `organization_suggestion`, `organization_feedback`)
- `submitter_id` (text, required) — Cognito user sub
- `submitter_email` (text, required)
- `organization_name` (text, required)
- `message` (text, optional) — free-text from submitter
- `status` (enum `ticket_status`, default `pending`)
- `created_at` (timestamptz, default `now()`)
- `updated_at` (timestamptz, default `now()`)
- `reviewed_at` (timestamptz, optional)
- `reviewed_by` (text, optional) — Cognito user sub of reviewer
- `admin_notes` (text, optional)
- `description` (text, optional)
- `suggested_district` (text, optional)
- `suggested_address` (text, optional)
- `suggested_lat` (numeric, optional)
- `suggested_lng` (numeric, optional)
- `media_urls` (text[], default empty array)
- `organization_id` (UUID, FK -> organizations.id, optional)
- `feedback_stars` (smallint, optional, 0-5)
- `feedback_label_ids` (UUID[], default empty array)
- `feedback_text` (text, optional)
- `created_organization_id` (UUID, FK -> organizations.id, optional)

Indexes:
- Unique on `ticket_id`
- Index on `ticket_type`
- Index on `status`
- Index on `submitter_id`
- Index on `created_at`
- Composite index on (`ticket_type`, `status`)

## Table: feedback_labels

Purpose: Managed list of labels that users can apply to feedback.

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `name` (text, required)
- `name_translations` (jsonb, default empty object)
- `display_order` (integer, default 0)
- `created_at` (timestamptz, default `now()`)
- `updated_at` (timestamptz, default `now()`)

Indexes:
- Unique index on `lower(trim(name))`
- Index on `display_order`

## Table: organization_feedback

Purpose: Approved feedback entries for organizations.

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `organization_id` (UUID, FK -> organizations.id, required)
- `submitter_id` (text, optional) — Cognito user sub
- `submitter_email` (text, optional)
- `stars` (smallint, required, 0-5)
- `label_ids` (UUID[], default empty array)
- `description` (text, optional)
- `source_ticket_id` (text, optional)
- `created_at` (timestamptz, default `now()`)
- `updated_at` (timestamptz, default `now()`)

Indexes:
- Index on `organization_id`
- Index on `submitter_id`
- Index on `created_at`
- GIN index on `label_ids`

## Table: api_keys

Purpose: Partner API keys for the `/v1/partner/*` endpoints. Only SHA-256
hashes are stored; plaintext keys are shown once at creation.

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `name` (text, required) — human-readable label
- `key_prefix` (text, required) — first characters of the plaintext key, for display
- `key_hash` (text, required, unique) — SHA-256 hex digest of the plaintext key
- `scope` (text, required, CHECK in `read`, `crud`)
- `org_id` (UUID, FK -> organizations.id ON DELETE CASCADE, optional) —
  restricts the key to one organization; NULL = full access
- `created_by` (text, optional) — Cognito sub of the creating admin
- `created_at` (timestamptz, default `now()`)
- `expires_at` (timestamptz, optional) — NULL = does not expire
- `revoked_at` (timestamptz, optional) — set on revoke; NULL = active
- `last_used_at` (timestamptz, optional)

Indexes:
- Unique index on `key_hash`
- Index on `org_id`

Grants:
- `siutindei_app`: SELECT plus column-scoped UPDATE on `last_used_at`
  (used by the partner API-key authorizer)
- `siutindei_admin`: SELECT, INSERT, UPDATE, DELETE

Audited via `api_keys_audit_trigger` (the `key_hash` field is redacted in
admin audit-log responses). A partner request reports that use to the
shared partner-key mail after the response status is known. The mail names
the key id, not the secret. One key sends at most one mail per kind
(`allowed`, `write`, `denied`) in ten minutes. A key the authorizer rejects
never reaches this report.

## Table: listing_events

Purpose: First-party listing funnel events from public www (and later
Flutter). The Executive Board already reads GA4 via its `web` tools;
this table is the location-grained product source for
`listing_events_daily` / `v_funnel_daily`.

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `occurred_on` (date, required) — UTC day used by the nightly rollup
- `occurred_at` (timestamptz, default `now()`)
- `event_type` (text, required — `search`, `listing_view`, `cta_tap`,
  `lead_relayed`)
- `location_id` (UUID, required, default nil UUID) — venue; nil UUID
  for unattributed searches and site-wide CTAs
- `activity_id` (UUID, optional)
- `source` (text, required — `public_www`, `flutter`, `partner`)
- `client_event_id` (text, required) — client idempotency key
- `created_at` (timestamptz, default `now()`)

Indexes:
- `listing_events_day_type_idx` on (`occurred_on`, `event_type`,
  `location_id`)
- Unique `listing_events_client_id_uniq` on (`source`,
  `client_event_id`)

Grants:
- `siutindei_admin`: SELECT, INSERT

Not audited: high-volume telemetry. Do not store search terms, names,
or other PII.

## Table: listing_events_daily

Purpose: Daily listing funnel counts by location. The lx-software
`v_funnel_daily` view aggregates this table by district. The admin
stack may create the table first (`CREATE TABLE IF NOT EXISTS`); the
product migration adopts the same shape and owns the writer.

Columns:
- `day` (date, PK)
- `location_id` (UUID, PK, default nil UUID)
- `searches` (integer, default 0)
- `listing_views` (integer, default 0)
- `cta_taps` (integer, default 0)
- `leads_relayed` (integer, default 0)
- `bookings_confirmed` (integer, default 0) — stays 0 until a booking
  product exists

Grants:
- `siutindei_admin`: SELECT, INSERT, UPDATE, DELETE

A nightly EventBridge job rebuilds one UTC day from `listing_events`.

## Table: import_jobs

Purpose: Idempotent catalog import results keyed by S3 `object_key`.
A retry of `POST /v1/admin/imports` with the same key returns the
stored summary and results instead of re-running the batch.

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `object_key` (text, required, unique)
- `dry_run` (boolean, default false)
- `status` (text, default `completed`) — `running`, `completed`, or
  `failed`
- `summary` (jsonb)
- `results` (jsonb)
- `file_warnings` (jsonb)
- `created_at` (timestamptz, default `now()`)
- `updated_at` (timestamptz, default `now()`)

Grants:
- `siutindei_admin`: SELECT, INSERT, UPDATE

Not audited.

`summary.source` is `ui` or `board`. `0050_import_job_source` sets
`board` when that key is missing or any other value, and does not
change `updated_at`. A job that already stores `ui` or `board` is
left as recorded.

## View: v_catalog_health

District × category catalog KPI read by the Executive Board Data API.
Counts only `operational` and `closed_temporarily` organizations.

Columns: `district`, `category`, `activities`, `providers`, `stores`,
`completeness`, `has_photo`, `has_price`, `has_schedule`, `has_geo`.

## Table: catalog_versions

Purpose: One row per catalog entity per version. No foreign key, so a
tombstone survives delete and merge. Import compares version 1.
`audit_log` stays the forensic log and does not list these rows.

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `entity_type` (text) — `organization`, `media`, `location`,
  `activity`, `pricing`, or `schedule`
- `entity_id` (UUID) — the catalog row id; media uses the organization id
- `org_id` (UUID, optional)
- `version` (integer, > 0)
- `action` (text) — `created`, `updated`, or `deleted`
- `snapshot` (jsonb)
- `changed_fields` (text[], optional)
- `txid` (bigint, required)
- `user_id` (text, optional)
- `request_id` (text, optional)
- `import_job_id` (UUID, optional, no FK)
- `reason` (text, optional) — `children`, `merged`, or `forgotten`
- `related_id` (UUID, optional) — survivor when `reason` is `merged`
- `created_at` (timestamptz, default `now()`)

Indexes:
- UNIQUE (`entity_type`, `entity_id`, `version`)
- `catalog_versions_org_created_idx` on (`org_id`, `created_at`)
- `catalog_versions_txid_idx` on (`txid`, `entity_type`, `org_id`)
- Partial version-1 indexes on name, place id, source id, and address

A committed row is immutable. The open transaction may finish its
snapshot. A later transaction may change `reason` and `related_id`,
or strip contact fields when an admin forgets the record. `merged`
cannot be overwritten. Deletes are allowed only for rows written by
the current transaction.

Grants: `siutindei_app` and `siutindei_admin` get `SELECT`, `INSERT`,
and `DELETE`, plus `UPDATE` on `reason` and `related_id` only.
Snapshot writes run as security-definer functions. `DELETE` of a
committed row is rejected by `catalog_versions_delete_guard`.

Backfill runs in revision `0049_catalog_version_fixes`, 200 rows at a
time, and commits each batch. It does not disable triggers and does
not set `session_replication_role`. Catalog triggers no-op while
`app.catalog_backfill` is on. Audit triggers keep running. A child
roll-up bumps `version` and does not move the parent's `updated_at`.

Seed: `seed_data.sql` does not change. `version` defaults to 1.
Triggers write the version-1 rows when the seed inserts catalog rows.
Each seed statement is its own transaction, so later child inserts
bump the organization past version 1.
`catalog_versions` is left empty by the seed file itself. Backfill may
insert `organization_merges` rows with `kind = delete` only when
historical deletes exist; a fresh database has none.

## Table: audit_log

Purpose: Automatic change tracking for all audited tables.
Populated via database triggers (see [`audit-logging.md`](audit-logging.md)).

Columns:
- `id` (UUID, PK, default `gen_random_uuid()`)
- `timestamp` (timestamptz, default `now()`)
- `table_name` (text, required)
- `record_id` (text, required) — primary key of the modified record
- `action` (text, required) — INSERT, UPDATE, or DELETE
- `user_id` (text, optional) — Cognito user sub from session context
- `request_id` (text, optional) — Lambda request ID
- `old_values` (jsonb, optional)
- `new_values` (jsonb, optional)
- `changed_fields` (text[], optional)
- `source` (text, optional) — 'trigger' or 'application'
- `ip_address` (text, optional)
- `user_agent` (text, optional)

Indexes:
- `audit_log_table_record_idx` on `table_name`, `record_id`
- `audit_log_timestamp_idx` on `timestamp`
- `audit_log_user_id_idx` on `user_id`
- `audit_log_action_idx` on `action`
