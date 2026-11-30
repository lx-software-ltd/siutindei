# Plan: Fit admin media pictures inside the tile

**Status**: Done
**Zone**: yellow

## Goal

Each picture on the organisation Media screen is shown whole inside its tile. A wide or tall file, including a logo, keeps its shape. The top and bottom stay visible.

## Non-goals

- Public listing tiles. Those still cover the photo.
- Changing which file is the logo, or the media save path.
- Cropping, focal point, or a second stored image.

## Files

- `apps/admin_web/src/components/admin/media/media-grid.tsx`
- `apps/admin_web/src/components/admin/media-panel.tsx` (the version-history pictures use the same fit)
- `apps/admin_web/tests/components/admin/media-grid.test.tsx`
- `apps/admin_web/e2e/media.spec.ts`
- `docs/plans/README.md`

## Invariants this change preserves

- The tile stays a fixed height (`h-32`, `sm:h-28`) and the full column width.
- Drag, logo, reorder, remove, and save stay as they are.
- The enrichment proposal pictures already use `object-contain` and `bg-brand-50`. This screen matches that.

## Done when

- A rendered media tile uses `object-contain` and not `object-cover`.
- Admin lint and typecheck pass.
- The media Playwright spec still adds, reorders, and saves, and the picture's class is `object-contain`.
- A wide picture in the browser shows its top and bottom inside the tile.

## Rollback

Restore `object-cover` on the two media images.

## Open questions

None. The whole picture fits the tile.
