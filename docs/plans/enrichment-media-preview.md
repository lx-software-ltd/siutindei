# Plan: Show crawled pictures when the provider blocks the preview

**Status**: Done
**Zone**: yellow

## Goal

The enrichment card shows a crawled picture even when the provider
address answers with a bot page instead of the image. Terracotta's
site does that: an `<img>` receives HTML, so the preview says it is
unavailable. A copy already stored for the catalog is used first.
Otherwise the card tries the provider address, then the same file on
WordPress.com's public image host, which can fetch the file.

## Non-goals

- A new API route, a schema change, or a seed change.
- Solving the provider's bot check, or copying every crawled picture
  into the media bucket before someone applies it.
- Changing which address is saved when a picture is applied.

## Files

- `apps/admin_web/src/components/admin/organization-enrichment-proposals.tsx`
- `apps/admin_web/tests/components/admin/organization-enrichment-proposals.test.tsx`
- `apps/admin_web/e2e/organizations.spec.ts`

## Invariants this change preserves

- A preview never requests `javascript:` or another non-http address.
- The provider address stays out of the visible caption.
- The first address is still the stored copy, or the provider address
  when there is no stored copy. The WordPress.com host is only the
  next try after that address fails.
- Apply and dismiss are unchanged.

## Done when

- `npm test -- tests/components/admin/organization-enrichment-proposals.test.tsx`
  in `apps/admin_web` covers: a failed provider image is requested
  again from `i0.wp.com`; a stored copy is the first address; a
  non-http source is still text; both tries failing says the preview
  is unavailable.
- Playwright `e2e/organizations.spec.ts` still expects the provider
  address first, and one test expects the WordPress.com address after
  the provider image fails.
- `npm run lint` and `npm run typecheck` in `apps/admin_web`.

## Rollback

Revert the commit. Previews go back to the provider address only.

## Open questions

None.
