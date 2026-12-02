# Plan: Search cards by organisation

**Status**: Done
**Zone**: green

## Goal

Every card on the search page is an organisation at one place.

- One activity in the results names that activity and opens its page. It
  does not say "1 activity". The results grid also shows age and price.
- Two or more activities say "{count} activities" and open in place.
- A card pinned over the map opens upward, with the first activities against
  the header. A card in a list opens downward.
- On the list beside the map, a row selects the pin and the chevron opens
  the page. A card over the map is the link.
- One activity fills a cell of the results grid. Several activities span it.

## Decisions

- The one-activity card names the activity. The results grid also shows
  its age and price, in one cell of the grid. Map cards stay a short row.
- A venue with several activities spans the full width of the results grid.
  In the two-column list beside the map it spans both columns only while open.
- From 1024px up, resting the pointer on a list card highlights that
  organisation's pin. Touch layouts do not. The row selects the pin, and
  the chevron opens the activity.

## Non-goals

- Changing how results are grouped, or how pins are placed
- Changing the activity picture card used inside list view
- Changing the search API, filters, sorting, or the page URL

## Files

- `apps/public_www/src/components/sections/search/search-venue-group.tsx`
- `apps/public_www/src/components/sections/search/search-venue-results.tsx`
- `apps/public_www/src/components/sections/search/search-map-split-layout.tsx`
- `apps/public_www/src/components/sections/search/search-map-list-item.tsx`
- `apps/public_www/src/components/pages/search-results-page.tsx`
- `apps/public_www/src/components/shared/maps/activity-google-map.tsx`
- `apps/public_www/src/lib/google-maps/organization-pin.ts`
- `apps/public_www/src/app/globals.css`
- `apps/public_www/src/content/en.json`
- `apps/public_www/src/content/zh-HK.json`
- `docs/architecture/public-www.md`

## Invariants this change preserves

- A pin tap moves that row to the top of the list when the list is its own
  scroll box, and leaves the page still when it is not
- On phones a swipe selects the pin of the card it settles on, and a tapped
  pin brings its card to the centre
- A closed panel stays mounted, `inert`, and `aria-hidden`
- One open accordion per surface
- English and Chinese copy keep the same keys
- The admin name-width warning still matches the public card

## Done when

- `npm run lint`, `npm run typecheck`, and `npm test` pass in `apps/public_www`
- `npm test -- search-card-org-name` passes in `apps/admin_web`
- A one-activity card links to the activity and shows its title
- A map card opens above its header, and the list opens below
- At 1024px and wider, a pointer over a list card highlights the pin and
  does not move the map

## Rollback

Revert the branch. No data, API, or infrastructure change.
