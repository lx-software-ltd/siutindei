# Plan: Collapse single-activity organisations

**Status**: Done. The search half is replaced by
[`search-cards-by-organisation.md`](search-cards-by-organisation.md): one
activity opens its page. The admin name warning in this plan still applies.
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

- Changing the summary card that floats over the map from tablet width up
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
- `apps/admin_web/src/components/shared/organization-name-field.tsx`
- `apps/admin_web/src/components/shared/organizations-panel.tsx`
- `apps/admin_web/src/components/ui/language-toggle-input.tsx`
- `apps/admin_web/tests/lib/search-card-org-name.test.ts`
- `apps/admin_web/e2e/organizations.spec.ts`

## Invariants this change preserves

- A venue with several activities still opens and closes in place
- Choosing a pin still scrolls that row to the top of the list
- The name warning is not a validation error and does not block Create or Update
- English and Chinese search copy stay in step. Both locale files share one type, so Chinese keeps the count key; the row uses it only when the singular text differs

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

None. The warning uses the narrower of the desktop split at 1024px (157px) and
a 640px-wide landscape phone (87px). It starts 4px early because the editor's
font is not the parent's, and the sentence follows the language tab. A phone
map card with one activity opens that activity in one tap. The list grid keeps
one-activity organisations as picture cards.
