# Plan: Make stored organisation logos transparent

**Status**: Done
**Zone**: red

The matte runs inside the migration Lambda, which is `backend/db/**`
plus the migration function in `backend/infrastructure/**`. The
follow-up that keeps the backfill on Alembic's connection was requested
in chat on 30 November 2026.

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
- Clearing a background colour that is enclosed by the mark, such as
  the inside of a letter. The flood fill only removes colour connected
  to the edge.
- Softening the edge. A JPEG can keep a faint fringe where the colour
  sits past the threshold of 48. A spot check of real logos was not
  available from this environment.

## Files

- `backend/src/app/services/logo_matte.py` — the matte and the backfill.
- `backend/src/app/services/hosted_media.py` — the shared media key
  and the hosted read.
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
- The backfill reads and writes through Alembic's connection. A second
  connection would wait on the lock from revision 0071.
- A truncated file or one over 16 million pixels is left unchanged.
  That cap is about 64 MB of RGBA, so the 1024 MB function can hold
  the copies. The deploy log records how many logos were considered.
  The catalogue size was not available from this environment. The run
  stays inside the 15-minute Lambda limit and is not split into batches.
- A per-organisation commit stays inside the migration transaction, so
  a failure leaves no partial database rows. A PNG already written to
  the bucket can remain.

## Done when

- `pytest tests/test_logo_matte.py tests/test_alembic_revision_contract.py`
- `pre-commit run ruff-format --all-files` for the Python edit.

## Rollback

Revert the revision and the migration function. Logos already replaced
stay at the new PNG URL. The flag stays true. The previous object is
still in the bucket.
