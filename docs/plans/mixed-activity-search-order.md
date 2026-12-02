# Plan: Mix the default activity search order

**Status**: Implemented
**Zone**: yellow

## Goal

A public activity list no longer runs through one organisation at a
time. When a request omits `sort`, search orders by a stable hash of
the activity id. The same filters always return the same sequence.
Two activities from one organisation may still sit next to each other.

`sort=time` keeps day and time. `sort=price` keeps the lowest price.
Place, age, kind, day, language, price, free, text, and organisation
filters are unchanged.

## Non-goals

- A guaranteed gap between organisations. Chance neighbours stay.
- A new shuffle on every visit. That would break Load more and the
  search cache.
- Reordering the popular carousel's discovery sort. That row keeps
  its four-tile organisation gap.
- Camps on the activities hub. Those stay soonest-first.
- Admin activity lists.
- A database index on the hash. Ordering uses `digest` in the query.

## Files

- `backend/src/app/db/search_mix.py` — SHA-256 of the activity id, the
  same hex string as PostgreSQL
  `encode(digest(id::text, 'sha256'), 'hex')`. `pgcrypto` is already
  enabled. The digest only orders rows.
- `backend/src/app/db/queries.py` — complete rows for `sort=mixed`.
- `backend/src/app/db/incomplete_search.py` — incomplete rows for
  `sort=mixed`. Time and price keep organisation name, then activity
  name.
- `backend/src/app/api/search_validation.py` — omitted `sort` is
  `mixed`. `time` and `price` stay explicit.
- `backend/src/app/api/search_page.py` and `search.py` — cursors.
  A cursor continues only the sort that issued it. Time and price
  share the incomplete name order, so those incomplete cursors still
  continue each other.
- `backend/src/app/services/staging_search_store.py` — the same order
  for the staging fixture.
- `apps/public_www` search sort control, query builder, and staging
  search. Mixed is the chip's resting choice and is omitted from the
  URL. Day and time writes `sort=time`.
- `apps/siutindei_app` staging search. The live app sends no `sort`,
  so the API default applies. The fixture copy uses the same hash.
- `docs/api/public.yaml` and one sentence in
  `docs/architecture/public-www.md`.

## Invariants this change preserves

- Filters still decide which activities match. Only the sequence of
  the default sort changes.
- Incomplete rows still follow complete rows.
- `sort=time` and `sort=price` keep today's complete-row order.
- Venue cards stay: several activities at one location of one
  organisation remain one card.
- Direct `ActivitySearchFilters` callers that omit `sort` keep
  schedule order. `parse_filters` is what sets `mixed`.

## Done when

`pytest tests/test_search_public_details.py tests/test_search_incomplete.py tests/test_staging_search_store.py`

`npm test -- tests/lib/mix-key.test.ts tests/lib/staging-search.test.ts tests/lib/search-client.test.ts tests/lib/activities-search-params.test.ts tests/components/search-results-page.test.tsx`
then `npm run lint` and `npm run typecheck` in `apps/public_www`.

`pre-commit run ruff-format --all-files` before the Python commit.

## Rollback

Stop mapping an omitted `sort` to `mixed`, and make the website omit
`sort=time` again. The hash helper can stay.

## Open questions

None. The approved choices are a stable mix as the default, and
chance neighbours.
