# Plan: Bring living docs in line with the tree

**Status**: Done
**Zone**: yellow

The public-site and architecture pages are green. The Flutter notes under
`apps/siutindei_app/docs` and the app README are yellow. No red path.

## Goal

Correct living documentation that still describes removed code or an
unfinished plan whose files are already in the tree.

## Non-goals

- Rewriting historical problem text inside closed remediation notes.
- Changing plan bodies that record the files a finished change touched.
- `docs/api/**`, schema, or seed data.
- Marking plans done when their own status already says the work is
  unfinished (`cloudflare-edge-protection`, `siutindei-domain-consolidation`,
  `public-www-seo-and-llm-search`, `family-guide-kinds-and-topics`).

## Files

- `README.md`
- `docs/architecture/overview.md`
- `docs/plans/README.md`
- `docs/plans/2026-12-11-mail-kit-siutindei.md`
- `docs/plans/2026-12-11-mail-kit-siutindei-review.md`
- `docs/plans/2026-12-12-mail-preview-registry.md`
- `docs/plans/2026-12-12-mail-preview-role.md`
- `docs/plans/2026-12-12-mail-preview-sign-in.md`
- `docs/remediation/public-www-and-api-remediation.md`
- `apps/siutindei_app/README.md`
- `apps/siutindei_app/docs/getting-started.md`
- `apps/siutindei_app/docs/domain/use_cases.md`
- `apps/siutindei_app/docs/domain/repositories.md`
- `apps/siutindei_app/docs/core/result.md`
- `apps/siutindei_app/docs/viewmodels/README.md`

## Invariants this change preserves

- Decision 15 stays the product description: a directory, not a booking site.
- `Command`, `ServiceLocator`, and `email_templates.py` stay deleted.
- Closed remediation items keep their original problem text. Only the
  status line gains a current pointer.

## Done when

The plan index names every plan file. The root README does not call the
product a booking app. The Flutter notes no longer list `Command`. The
use-case page matches `organization_use_cases.dart` and
`search_activities_use_case.dart`. Mail-kit plans whose modules are in
the tree say Done.

## Rollback

Revert the commit. No schema or deploy change.

## Open questions

None.
