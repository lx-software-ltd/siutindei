# Plan: Remove unused helpers

**Status**: Done
**Zone**: yellow

## Goal

Delete functions, constants, one compatibility module, and one unused
admin hook that nothing in the repository calls. Live routes keep
their current behaviour.

## Non-goals

- Red-zone paths: auth, the AWS proxy, the OpenRouter client, `backend/db/**`, workflows, hooks.
- The Flutter `SearchScreen` and its login screen. Login is red zone. The search screen stays.
- Admin API client methods that mirror live OpenAPI operations (`getApiKey`, `getAuditLog`, `listCategoryScanRuns`, `getCategoryScanRun`).
- LIKE escapers. There are about seven copies (named helpers and two inline copies). Folding them is a separate refactor.
- `backend/lambda/migrations/secrets.py`. Board policy refuses any path with a directory named `migrations`. The unused `_get_secret` wrapper is restored.
- Auth, the AWS proxy, the OpenRouter client, and `backend/db/**`.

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
- `tests/conftest.py`

## Follow-up

Same goal, after review.

- Restore `backend/lambda/migrations/secrets.py`.
- Remove `neighbourhoodById` after `knownNeighbourhood` left it with no callers.
- Drop `categoryTypeIdForListing()` from `docs/plans/family-guide-kinds-and-topics.md`.
- Remove unused `pytest` imports in `tests/test_admin_auth.py` and `tests/test_exceptions.py`.
- Remove repository methods with zero references: `delete_by_id`, `count_by_table`, `proposal_json`, `resolve_country_and_district`, `get_ancestors` (only caller of the last is `resolve_country_and_district`), and exact-match `find_by_org_and_address`.
- Remove unused Flutter scaffolding: `ServiceLocator`, `Command`, and `GetActivityUseCase` plus `getActivityUseCaseProvider`. Keep `GetOrganizationUseCase` in the same file.
- Remove the unwired 12-column page grid, its tests, CSS, and the empty `pages.home.body` content. Keep `FeaturesSection`, which the home page mounts. `RichTextSection` goes with the grid: only `page-body-grid.tsx` imported it.
- Remove the unused `hero` block from both locale files, the `HeroContent` type, and the `hero.subtitle` row in `honest-copy.test.ts`.
- Rename `get_activity_use_case.dart` to `organization_use_cases.dart`. It now holds only the organization use cases.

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
