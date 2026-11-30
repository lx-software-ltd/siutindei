# Plan: Space organisations on the popular carousel

**Status**: Implemented
**Zone**: green

## Goal

The home popular carousel never places the same organisation inside
any four consecutive tiles. A wide screen shows about four tiles, so
that window is four different organisations. The same organisation may
return on the fifth tile.

## Non-goals

- Reordering search results, region rows, recently viewed, or the
  catalogue link list.
- Fetching extra search pages when the first page has too few
  organisations. The row ends early instead.
- Changing the Cloudflare search-limit allowlist.

## Files

- `apps/public_www/src/lib/activities/listing-utils.ts` —
  `spreadListingsByOrganization`, after the discovery sort.
- `apps/public_www/src/components/sections/discovery/discovery-home-section.tsx` —
  the popular row only. The pool is the fetched page (24), not the
  first 12 of that page.
- `docs/architecture/public-www.md` — one sentence on the row.

## Rule

Rank stays the discovery order: a picture, then a free trial, then a
lower price. Walk that list and take the next listing whose
organisation is not among the previous three. Listings of one
organisation keep their relative order. Stop before `12` when every
remaining listing would repeat an organisation inside the window.
A page with one organisation shows one tile.

## Invariants this change preserves

- Discovery sort itself is unchanged for other rows.
- The popular row still has at most 12 tiles.
- No search request, cursor, or limit changes.

## Done when

`npm test -- tests/lib/spread-listings-by-organization.test.ts tests/components/discovery-home-section.test.tsx`
then `npm run lint` and `npm run typecheck` in `apps/public_www`.

## Rollback

Revert the spread call so the popular row is `listings.slice(0, 12)` again.

## Open questions

None. A later change can page further when the first page cannot fill
12 tiles under this gap.
