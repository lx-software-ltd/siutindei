# Plan: Collapse single-activity organisations

**Status**: Done
**Zone**: yellow

## Goal

On the search page, an organisation with one activity uses the same collapsed
card as an organisation with two or more: name, place, activity count, and a
chevron. The activity opens inside that card.

In admin, show a warning under the organisation name when that name is wider
than the name column on the narrowest side-by-side search map card. "Hong Kong
Aqua Bound Centre" is cut off there ("Hong Kong Aqua Bound Ce…"). The warning
does not block save.

## Non-goals

- Changing the map summary card that floats over the map
- Shortening or rejecting long names
- A different card width per locale

## Files

- `docs/plans/search-card-single-activity.md`
- `apps/public_www/src/components/sections/search/search-map-split-layout.tsx`
- `apps/public_www/src/components/sections/search/search-venue-results.tsx`
- `apps/public_www/src/components/sections/search/search-venue-group.tsx`
- `apps/public_www/src/components/pages/search-results-page.tsx`
- `apps/public_www/src/content/en.json`
- `apps/public_www/src/content/zh-HK.json`
- `apps/public_www/tests/components/search-map-split-layout.test.tsx`
- `apps/public_www/tests/components/search-venue-results.test.tsx`
- `apps/public_www/tests/components/search-results-page.test.tsx`
- `apps/admin_web/src/lib/search-card-org-name.ts`
- `apps/admin_web/src/components/shared/organizations-panel.tsx`
- `apps/admin_web/tests/lib/search-card-org-name.test.ts`
- `apps/admin_web/e2e/organizations.spec.ts`

## Invariants this change preserves

- A venue with several activities still opens and closes in place
- Choosing a pin still scrolls that row to the top of the list
- The name warning is not a validation error and does not block Create or Update
- English and Chinese search copy stay in step

## Done when

- `npm test`, `npm run lint`, and `npm run typecheck` pass in `apps/public_www`
  for the search components
- `npm test`, `npm run lint`, and `npm run typecheck` pass in `apps/admin_web`
  for the name warning
- A one-activity organisation renders collapsed, and expanding it shows the activity
- "Hong Kong Aqua Bound Centre" shows the warning; a short name does not

## Rollback

Revert the branch. No data migration.

## Open questions

None. The name column used for the warning is the side-by-side map list at the
`lg` breakpoint (1024px), where the column is narrowest.
