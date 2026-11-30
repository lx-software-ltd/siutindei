# Plan: One-line Choose files, and a shorter media hint

**Status**: Done
**Zone**: yellow

## Goal

On the organisation Media screen, "Choose files" stays on one line inside the button. The note beside it reads only "A logo must be a PNG or WebP with a transparent pixel."

## Non-goals

- The activity form hint.
- The empty-state sentence.
- Upload behaviour.

## Files

- `apps/admin_web/src/components/admin/media-panel.tsx`
- `apps/admin_web/tests/components/admin/media-choose-files.test.tsx`
- `apps/admin_web/e2e/media.spec.ts`
- `docs/plans/README.md`

## Invariants this change preserves

- The file input stays visually hidden and is still opened by the button.
- The URL field and Add control stay beside each other.

## Done when

- The rendered button has `whitespace-nowrap` and does not shrink.
- The old upload and sort sentences are gone.
- Admin lint, typecheck, and the media Playwright spec pass.

## Rollback

Restore the previous button classes and the longer hint.

## Open questions

None.
