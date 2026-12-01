# Plan: Flip enrichment media decisions

**Status**: Done
**Zone**: yellow

## Decisions

1. A picture row (`kind` `add_media`, including a logo or a leaflet) can
   be selected while it is `pending`, `applied`, or `dismissed`. Apply
   still accepts a pending row or a dismissed website picture. Dismiss
   accepts a pending row or an applied picture. A dismissed leaflet
   stays refused, because its file is removed on dismiss. Other
   sections stay final once decided.
2. Apply stores the address that landed on the organization as
   `stored_url` inside `proposed_value`. `proposed_hash` stays the hash
   of the suggestion and does not include `stored_url`.
3. Dismissing an applied picture removes `stored_url` from
   `media_urls`, clears the logo when it is that address, and sets the
   proposal to `dismissed`. Another applied picture with the same
   address is dismissed too. The hash blocks the next crawl again.
   Re-applying a website picture copies it once more.
4. Saving organization media that drops an applied picture's address
   marks that proposal `dismissed`. The organization Details form keeps
   the new media list, including when other Details edits are unsaved,
   so a later Details save does not put the picture back. The Media
   screen's Remove control takes effect on Save media.
5. The apply bar still appears for pending rows, or once a decidable
   picture is selected. Apply is enabled only for ids it can apply.
   Dismiss is enabled only for ids it can dismiss.

## Goal

On the organization Details enrichment card, the Media section lets an
admin tick any picture and apply or dismiss it again. Dismissing a
picture that was applied takes it off the organization's media.
Removing that picture on the Media screen and saving marks the
proposal dismissed.

## Non-goals

- A new route, a schema change, or a seed change.
- Re-opening a dismissed description, venue, activity, price, or
  schedule.
- Keeping a dismissed leaflet file. Re-applying that leaflet stays
  refused.
- Deleting the copied website object when the card dismisses it. The
  gallery entry is removed. Save media on the Media screen still
  deletes a hosted file the admin removed there.
- Pictures applied before `stored_url` existed. Those rows can be
  dismissed, and a matching `source_url` is removed when it is the
  gallery address. A copied address that was never recorded cannot be
  matched from the Media screen.

## Files

- `backend/src/app/services/enrichment/apply.py`
- `backend/src/app/services/enrichment/apply_media.py`
- `backend/src/app/services/enrichment/apply_rows.py`
- `backend/src/app/api/admin_resource_organization.py`
- `docs/api/admin.yaml`
- `docs/architecture/database-schema.md`
- `apps/admin_web/src/components/admin/organization-enrichment.tsx`
- `apps/admin_web/src/components/admin/organization-enrichment-proposals.tsx`
- `apps/admin_web/src/components/admin/media-panel.tsx`
- `apps/admin_web/src/components/shared/organizations-panel.tsx`
- `apps/admin_web/src/hooks/use-resource-editor.tsx`
- Tests in `tests/test_enrichment_media_decisions.py`, the enrichment
  component test, and `apps/admin_web/e2e/organizations.spec.ts`.

## Invariants this change preserves

- Nothing is written until apply or dismiss.
- A hash that is still dismissed is not proposed again. Applying the
  picture clears the other dismissed copies of that hash.
- One logo per apply. Media still goes through `apply_media`.
- A failed picture does not undo other ids in the same apply request.
- Partner and admin media saves share `_apply_organization_media`, so
  both stay in step with the proposal.

## Done when

- `pytest tests/test_enrichment_media_decisions.py tests/test_org_enrichment.py`
  covers: dismiss of an applied picture removes it from media and
  blocks the hash; dismiss of an applied non-picture is refused;
  apply, dismiss, and apply again puts a new copy back; removing the
  stored address through the organization update marks the proposal
  dismissed and a later read shows that; a different address does not;
  an applied leaflet is removed and cannot be applied again.
- `npm run lint` and `npm run typecheck` in `apps/admin_web`, plus the
  enrichment component tests. Playwright
  `e2e/organizations.spec.ts` selects an applied picture and posts it
  to dismiss, and still applies a dismissed picture.
- `pre-commit run ruff-format --all-files` before the Python commit.
- No seed change. No new route, so the route and lambda catalog checks
  are unchanged.

## Rollback

Revert the commit. Pictures already dismissed stay dismissed and off
the gallery. `stored_url` left on a proposal is ignored by older code.

## Open questions

None.
