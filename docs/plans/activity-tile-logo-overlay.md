# Plan: Activity tile photo, logo overlay, and a pinned photo

**Status**: Done
**Zone**: red

Approved and implemented. The pin is a nullable column on
`activities`.

## Decisions

1. A listing card and a map thumbnail show one photo, with the
   organisation logo drawn on top in the bottom-right quarter of the
   frame. The photo still covers the frame. The logo is contained in
   that quarter and has no white plate behind it, so a transparent
   file lets the photo show through. The parent-verified badge stays
   in the top left.
2. The activity gallery is unchanged. It stays a set of photos. A
   tile with no photo keeps today's contained logo, or the category
   icon when there is no logo either. The logo is not drawn twice.
3. The photo is `activities.tile_media_url` when that URL is still in
   the organisation's media and is not the logo. Otherwise it is the
   first media URL that is not the logo. Card search returns that one
   URL in `media_urls` and still returns `logo_media_url`.
4. On the activity form, a person pins a photo that is already in the
   organisation's media. The logo cannot be the pin. An empty pin
   means the first non-logo photo. Removing a media URL clears every
   pin that pointed at it, in the same save as the media change.
5. A person can mark a logo only when the file is a PNG or WebP that
   has an alpha channel. JPEG and GIF are refused on that save.
   Enrichment may still store a crawled logo. Existing logos are not
   rewritten, and nothing strips a background out of a file.
6. The column is nullable. Seed rows do not change. Catalog versions
   already snapshot the row with `to_jsonb`, so the column is recorded
   and a change bumps the activity version. No trigger edit.
7. The Flutter activity card stays an organisation avatar. It does not
   gain this overlay.

## Goal

Each activity tile shows one chosen photo and the organisation logo
on top of it. The logo file can be transparent, so the overlay sits
on the photo. A person can choose that photo from media the
organisation already has.

## Non-goals

- Background removal, re-encoding, or a second stored logo file.
- Blocking enrichment from saving an opaque crawled logo.
- A logo on the activity gallery, the detail page, or the Flutter card.
- Uploading a new file from the activity form. The pin chooses an
  existing media URL.
- A focal point other than the centre of the photo.

## What is true today

Media belongs to the organisation: `media_urls` plus `logo_media_url`,
and the logo must be one of those URLs. An activity has no image of
its own. Card search sends every activity the organisation's first
media URL, and sends the logo separately. The public tile shows that
first URL, or the logo when there is no photo. When the shown image
is the logo, the tile letterboxes it on white. A photo covers the
frame. The gallery uses the same letterbox for a frame whose URL is
the logo.

The media panel marks one URL as the logo with a radio. Uploads
accept any `image/*`. Nothing checks for an alpha channel. Pillow is
already on the admin Lambda. Enrichment copies a crawled image and,
when the proposal says it is a logo, sets `logo_media_url`.

## Files

- `backend/db/alembic/versions/0070_activity_tile_url.py` — nullable
  `activities.tile_media_url`. Revision id stays within 32 characters.
- `backend/src/app/db/models/activity.py` — the column.
- `docs/architecture/database-schema.md` — the column on `activities`.
- `backend/src/app/api/admin_resource_activity.py` and
  `backend/src/app/api/admin_validators.py` — read and write the pin.
  It must be one of the organisation's `media_urls` and must not be
  the logo. Null clears it.
- `backend/src/app/api/admin_resource_organization.py` — when media
  changes, clear pins whose URL is gone. The logo check on that save
  refuses a JPEG, a GIF, or a PNG or WebP with no alpha channel.
  Read the hosted object and use Pillow. A logo that is already
  stored is left alone when the save does not change it.
- `backend/src/app/api/admin_imports_allowed.py` — allow
  `tile_media_url` on an activity. Omitting it does not clear a pin.
- `backend/src/app/api/search_page.py` and
  `backend/src/app/api/schemas.py` — card view sends the chosen photo
  as the single `media_urls` entry, and still sends `logo_media_url`.
  Detail view keeps the full media list in its current order.
- `docs/api/admin.yaml` and `docs/api/public.yaml` — the pin on
  activity write and read, and the card-view photo rule. Partner
  routes already use the admin activity schemas.
- `apps/admin_web` — generated types, the activity form's pin radios,
  and the media panel's logo rule. Admin and manager share the
  activity form.
- `apps/public_www` — `listing-utils`, the listing card, and the map
  thumbnail. The overlay is a positioned image, not an inline style.

## Invariants this change preserves

- A logo URL is still one of `media_urls`.
- Card search still sends one photo URL. It sends the pinned photo,
  or the first non-logo photo, instead of always the first URL.
- A tile with only a logo still contains that logo. It does not
  overlay the logo on itself.
- The gallery's frame, cover, and logo letterbox stay as they are.
- Enrichment apply still sets `logo_media_url` from a crawled image.
- Seed SQL still runs. The new column is nullable, so no seed row
  changes.
- A pin change is an activity version change. Removing media that a
  pin used is an activity version change for each cleared row.

## Done when

- `pytest` covers: a pin must be in the organisation's media and
  cannot be the logo; null clears it; dropping a media URL clears
  pins that used it; a new logo save accepts a PNG or WebP with alpha
  and refuses JPEG, GIF, and a PNG with no alpha; enrichment apply
  can still store a JPEG logo; card search returns the pin as the
  only media URL and still returns the logo.
- Public listing tests cover a photo with a logo overlay, a logo-only
  tile, and a tile with a photo and no logo. The overlay has no white
  background class.
- Admin activity e2e can pin an existing media URL and save it.
- `pytest tests/test_alembic_revision_contract.py` passes.
- Admin `npm run generate:api` output is committed with the OpenAPI
  edit. The pull request says the seed is unchanged because the
  column is nullable.

## Rollback

Revert the clients and the API, then drop `tile_media_url`. Pins are
lost. Logos already stored stay, including ones saved under the alpha
rule.

## Corrections before merge

- An activity save treats a pin that is no longer a photo in that
  organisation's media as cleared. Create still rejects a pin that is
  not a photo. The picker drops a stored URL that is not in the
  current photo list, including when the organisation on the form
  changes. Merge and enrichment clear pins in the same save as the
  media change. A historical version stays read-only.
- The alpha check runs only when a person saves the organisation in
  the admin or manager API. Imports, review actions, and import
  proposals keep the previous logo check and do not read the file.
- A PNG or WebP counts only when a pixel is actually transparent.
  An RGBA file that is fully opaque is refused.
- `organizations.logo_transparent` is false until a person saves a
  logo that passes that check. Tiles draw the logo over a photo only
  then. Existing logos and enrichment logos stay beside the photo
  instead of covering a quarter of it. A logo-only tile still
  contains the logo.
- Full search includes `tile_media_url`. Static catalogue cards use
  that pin. The staging fixture has no pins and no transparency
  flags; the store reads the keys and leaves them empty.
- Pin clearing runs only when the save changes media or the logo.
  The overlay hides itself when the logo URL fails. A logo read stops
  at the same 5 MB cap as other images. Automatic means the first URL
  in the media list, and that list is stored in alphabetical order.

## Open questions

- The detail gallery does not get the overlay. Say if the main
  gallery frame should.
- Enrichment is not held to the alpha rule. Say if a crawled JPEG
  should stop being stored as the logo.
