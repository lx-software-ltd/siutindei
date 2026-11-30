# Plan: Make stored organisation logos transparent

**Status**: Done
**Zone**: red

The matte runs inside the migration Lambda, which is `backend/db/**`
plus the migration function in `backend/infrastructure/**`.

## Goal

Every organisation logo already stored becomes a transparent mark, and
`logo_transparent` is set so a listing tile draws it on the photo.

A file that already has a transparent pixel is left as it is and only
the flag changes. A file whose edges share one flat colour is saved as
a new PNG with that colour removed, the logo URL is swapped, and the
flag is set. A file whose edges do not share a colour stays as it is
and stays off the photo.

## Non-goals

- Rewriting a logo a person saves later. That save still requires a
  PNG or WebP that already has a transparent pixel.
- Deleting the previous object. Older catalog snapshots keep that URL.
- Guessing a background when the corners disagree.

## Files

- `backend/src/app/services/logo_matte.py` — the matte and the backfill.
- `backend/db/alembic/versions/0072_logo_matte.py` — runs the backfill
  when the media bucket is configured.
- `backend/infrastructure/lib/api-stack.ts` — the migration function
  can read and write organisation images, and has 15 minutes to finish.
- `tests/test_logo_matte.py`

## Invariants this change preserves

- A logo URL stays one of `media_urls`.
- A pin that pointed at the old logo is cleared.
- Seed SQL is unchanged. No column is added.
- With no media bucket, the revision changes nothing.

## Done when

- `pytest tests/test_logo_matte.py tests/test_alembic_revision_contract.py`
- `pre-commit run ruff-format --all-files` for the Python edit.

## Rollback

Revert the clients and the migration function. Logos already replaced
stay at the new PNG URL. The flag stays true. The previous object is
still in the bucket.
