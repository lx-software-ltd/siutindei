# Plan: Read a script shell during website enrichment

**Status**: Done
**Zone**: yellow

## Goal

When a provider site returns a JavaScript shell (almost no visible
text and no links), read the JSON documents that the page's own
script requests and keep that text for extraction. A shell that still
has nothing readable stays `render_required`.

## Non-goals

- A headless browser. The crawl proxy has 256 MB and no browser.
- Fetching POST, PUT, or other writes named in the script.
- Following every URL string in a bundle. Only `fetch` targets.
- Downloading PDFs linked from that JSON.
- Changing the crawl proxy, its memory, or its timeout.

## Files

- `backend/src/app/services/enrichment/script_shell.py`
- `backend/src/app/services/enrichment/shell_urls.py`
- `backend/src/app/services/enrichment/shell_text.py`
- `backend/src/app/services/enrichment/fetch.py`
- `tests/test_org_enrichment_shell.py`
- `docs/architecture/lambdas.md`
- `docs/plans/README.md`

## Invariants this change preserves

- Script and data URLs still go through the SSRF check and robots.txt.
- A normal HTML page does not cause its scripts to be downloaded.
- Secret-like JSON keys (`settings`, tokens, API keys, signatures)
  are not stored on the run and are not sent to the model.
- Same-site link crawling, the page cap, and `render_required` for a
  shell with no readable JSON stay as they are.

## Done when

- `PYTHONPATH=backend/src:backend pytest tests/test_org_enrichment_shell.py`
- A crawl of a script-only club site keeps squad, fee, and pool text
  and does not keep API-key material.
- `pre-commit run ruff-format --all-files` before the Python commit.

## Rollback

Revert the branch. No migration and no seed change.

## Open questions

None.
