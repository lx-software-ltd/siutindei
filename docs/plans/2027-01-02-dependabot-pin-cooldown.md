# Plan: Add a cooldown to the actions-pin Dependabot entries

**Status**: Done
**Zone**: yellow

## Goal

Clear code scanning alerts 250 and 251 (`dependabot-missing-cooldown`).
Both `actions-pin` entries in `.github/dependabot.yml` get
`cooldown.default-days: 7` and exclude `lx-software-ltd/actions`.

Dependabot applies that cooldown unevenly to an untagged commit SHA.
The `github-actions` updater holds the workflow pins while the newest
release of `lx-software-ltd/actions` is inside the cooldown. The
`pre-commit` updater skips the cooldown for that SHA. A plain 7-day
cooldown, and the 3-day default that applies when the key is omitted,
can therefore move only the pre-commit `rev`.

## Non-goals

No change to the `actions-pin` group, its schedule, the other
ecosystems, or the pinned commit. No change to the Semgrep job.

## Files

- `.github/dependabot.yml`
- `tests/test_dependabot_batch_workflow.py`
- `docs/architecture/decisions.md`
- `docs/architecture/security.md`
- `docs/plans/README.md`

## Invariants this change preserves

Every Dependabot entry sets a cooldown of at least 7 days. Only the
`actions-pin` entries exclude a dependency, and each excludes only the
dependency it updates. Dependabot still proposes updates for
`lx-software-ltd/actions`.

## Done when

`python3 -m unittest tests/test_dependabot_batch_workflow.py -v` passes,
and Semgrep reports no `dependabot-missing-cooldown` finding in
`.github/dependabot.yml`.

## Rollback

Remove the two `cooldown` blocks and the tests that require them. The
alerts reopen and the 3-day default applies again.

## Open questions

None.
