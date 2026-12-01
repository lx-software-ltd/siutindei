# Plan: Merge schedule location and activity columns

**Status**: Done
**Zone**: yellow

## Goal

The admin Schedules table shows location and activity in one column. The venue stays the row name. The activity sits on the next line in that same cell, at every width. Day/Time and Languages stay their own columns.

## Non-goals

- The pricing table keeps separate Location and Activity columns.
- The schedule editor still has separate Location and Activity fields.
- No API or schema change.

## Files

- `apps/admin_web/src/components/shared/schedules-panel.tsx`
- `apps/admin_web/e2e/schedules.spec.ts`
- `docs/plans/README.md`

## Invariants this change preserves

- One fact in the cell: the place the schedule belongs to, with the activity as the second line of that same name cell. Location stays `AdminTableName`. Activity is plain text.
- Day/Time stays secondary and Languages stays tertiary, so a tertiary column does not sit before a later secondary column.
- Hidden Day/Time and Languages values still repeat under the name. Activity is no longer a hidden column, so it has no caption.
- Draft cells still follow the header priority. The draft label stays in the first cell.
- The historical version mark stays beside the location name.
- Manager and admin both use this panel.

## Done when

- The Schedules table headers are Expand, Location/Activity, Day/Time, Languages, Operations.
- The Harbour Hall row shows Swimming Class in that same cell, and not inside the phone caption.
- `npm run lint` and `npm run typecheck` pass in `apps/admin_web`.
- `npx playwright test e2e/schedules.spec.ts` passes.

## Rollback

Restore the Activity header, cell, and phone caption, and set `middleColumnCount` back to 4.

## Open questions

None.
