# Plan: Remove unused helpers

**Status**: Done
**Zone**: yellow

## Goal

Delete functions, constants, one compatibility module, and one unused
admin hook that nothing in the repository calls. Live routes keep
their current behaviour.

## Non-goals

- Red-zone paths: auth, the AWS proxy, the OpenRouter client, `backend/db/**`, workflows, hooks.
- Unwired product surfaces: the public 12-column page body grid, and the Flutter `SearchScreen` (the only caller of the red-zone login screen).
- Repository methods that tests still call.
- Admin API client methods that mirror live OpenAPI operations.
- Folding the four identical LIKE escapers into one helper.

## Files

- `apps/public_www/src/lib/activities/area-pages.ts`
- `apps/public_www/src/lib/activities/detail-view.ts`
- `apps/public_www/src/lib/activities/listing-facts.ts`
- `apps/public_www/src/lib/activities/listing-utils.ts`
- `apps/public_www/src/lib/activities/static-activity-ids.ts`
- `apps/admin_web/src/lib/date-utils.ts` and its test
- `apps/admin_web/src/lib/neighbourhood-options.ts`
- `apps/admin_web/src/components/shared/organizations/organization-form-utils.tsx`
- `apps/admin_web/src/components/shared/schedules/schedule-form-utils.ts`
- `apps/admin_web/src/components/ui/admin-data-table.tsx`
- `apps/admin_web/src/components/ui/admin-skeleton.tsx`
- `apps/admin_web/src/components/icons/action-icons.tsx`
- `apps/admin_web/src/hooks/use-exhaust-pages.ts` and the paginated-list test
- `backend/src/app/api/admin_imports_catalog.py`
- `backend/src/app/api/admin_imports_fields.py`
- `backend/src/app/api/admin_imports_lookups.py`
- `backend/src/app/api/admin_validators.py`
- `backend/src/app/api/partner_location_fixes.py`
- `backend/src/app/services/area_assignment.py`
- `backend/src/app/services/category_suggestions/resolve.py`
- `backend/src/app/services/data_quality/proposal_lifecycle.py`
- `backend/src/app/services/enrichment/constants.py`
- `backend/src/app/services/import_names.py`
- `backend/src/app/services/openrouter_json_parse.py`
- `backend/src/app/services/org_review.py`
- `backend/src/app/services/schedule_dates.py`
- `backend/src/app/services/staging_search_store.py`
- `backend/src/app/templates/email_templates.py`
- `backend/src/app/utils/logging.py`
- `backend/src/app/utils/responses.py`
- `backend/lambda/api_key_rotation/handler.py`
- `backend/lambda/migrations/secrets.py`
- `tests/conftest.py`

## Invariants this change preserves

- Public search, admin CRUD, catalog import, and partner routes return the same responses.
- Social handle length stays enforced by `SOCIAL_HANDLE_RE` (`{0,63}` after the first character).
- Public listings stay limited to `operational` and `closed_temporarily` in `queries.py` and `incomplete_search.py`.
- Staging fixture search stays gated by `search._staging_search_enabled`.
- `formatDateTime` and `usePaginatedList` stay.

## Done when

- `pytest` covers the touched backend modules and still passes.
- Public website tests for area pages and listing helpers pass, plus lint and typecheck.
- Admin date-utils and paginated-list tests pass, plus lint and typecheck.
- `pre-commit run ruff-format --all-files` passes.

## Rollback

Revert the commit. No schema, seed, or API contract change.

## Open questions

None. Callers were confirmed with a repository-wide search before each deletion.
