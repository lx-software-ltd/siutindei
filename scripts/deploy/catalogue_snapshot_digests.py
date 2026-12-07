#!/usr/bin/env python3
"""Write one digest per activity in a public catalogue snapshot.

The snapshot is rewritten every hour with a new ``generated_at``, so the
file hash changes even when no activity did. The digests cover the rows
only. The daily production refresh compares them with the digests of the
live build to skip unchanged days, and IndexNow pings only the activity
pages whose digest changed.

The promote workflow downloads the live digest just after this script
writes the new one, and compares the two files. So this script also copies
the previous path table into the new file. It reads
``CATALOGUE_DIGEST_PREVIOUS_PATH`` when that is set (tests), and otherwise
downloads ``s3://$STAGING_BUCKET/releases/production-catalogue-digests.json``.
That repeats the workflow's download. Without the copy, a day with no
catalogue change would still look different and the refresh would rebuild.

Usage:
    catalogue_snapshot_digests.py SNAPSHOT_JSON OUTPUT_JSON
    catalogue_snapshot_digests.py --embed-activity-pages DIGESTS_JSON PAGES_JSON
"""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import tempfile
import time
from collections import defaultdict
from pathlib import Path
from typing import Any

import indexnow


def _canonical(value: Any) -> str:
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def activity_digests(snapshot: dict[str, Any]) -> dict[str, str]:
    """Map each activity id to a sha256 over its rows, in a stable order."""
    rows: dict[str, list[str]] = defaultdict(list)
    for item in snapshot.get("items") or []:
        rows[str(item["activity"]["id"])].append(_canonical(item))
    return {
        activity_id: hashlib.sha256(
            "\n".join(sorted(encoded)).encode("utf-8")
        ).hexdigest()
        for activity_id, encoded in sorted(rows.items())
    }


def activity_pages_from(payload: object) -> dict[str, Any] | None:
    """Path table carried inside a digest file. None when this build is the first."""
    if not isinstance(payload, dict):
        return None
    pages = payload.get("activityPages")
    return pages if isinstance(pages, dict) and pages.get("paths") else None


def digest_document(
    digests: dict[str, str], activity_pages: dict[str, Any] | None = None
) -> str:
    """Canonical digest file. Pages ride along so the next build can keep slugs."""
    payload: dict[str, Any] = dict(digests)
    if activity_pages:
        payload["activityPages"] = activity_pages
    return _canonical(payload) + "\n"


def _org_slugs(pages: dict[str, Any] | None) -> dict[str, str]:
    if not isinstance(pages, dict):
        return {}
    orgs = pages.get("orgs") if isinstance(pages.get("orgs"), list) else []
    slugs: dict[str, str] = {}
    raw = pages.get("orgIds")
    if isinstance(raw, dict):
        for org_id, index in raw.items():
            if (
                isinstance(org_id, str)
                and isinstance(index, int)
                and 0 <= index < len(orgs)
                and isinstance(orgs[index], str)
            ):
                slugs[org_id] = orgs[index]
    retained = pages.get("retainedOrgIds")
    if isinstance(retained, dict):
        for org_id, slug in retained.items():
            if (
                isinstance(org_id, str)
                and isinstance(slug, str)
                and slug
                and org_id not in slugs
            ):
                slugs[org_id] = slug
    return slugs


def _remembered_paths(pages: dict[str, Any] | None) -> dict[str, str]:
    """Live paths plus pathnames kept for activities that had already left."""
    paths = indexnow.activity_paths(pages)
    if not isinstance(pages, dict):
        return paths
    retained = pages.get("retained")
    if isinstance(retained, dict):
        for activity_id, pathname in retained.items():
            if (
                isinstance(activity_id, str)
                and isinstance(pathname, str)
                and pathname.startswith("/")
                and activity_id not in paths
            ):
                paths[activity_id] = pathname
    return paths


def merge_retained_pages(
    previous_pages: dict[str, Any] | None, pages: dict[str, Any]
) -> dict[str, Any]:
    """Keep departed slugs in the digest. The public file does not list them."""
    if pages.get("retained") or pages.get("retainedOrgIds") or not previous_pages:
        return pages
    current = indexnow.activity_paths(pages)
    retained = {
        activity_id: pathname
        for activity_id, pathname in sorted(_remembered_paths(previous_pages).items())
        if activity_id not in current
    }
    current_orgs = set(_org_slugs(pages))
    retained_orgs = {
        org_id: slug
        for org_id, slug in sorted(_org_slugs(previous_pages).items())
        if org_id not in current_orgs
    }
    merged = dict(pages)
    if retained:
        merged["retained"] = retained
    if retained_orgs:
        merged["retainedOrgIds"] = retained_orgs
    return merged


def embed_activity_pages(digests_path: Path, pages_path: Path) -> int:
    """Fold the built path table into the digest file the promote job already uploads."""
    if not digests_path.is_file() or not pages_path.is_file():
        print("No catalogue digest to attach activity paths to.")
        return 0
    stored = json.loads(digests_path.read_text(encoding="utf-8"))
    if not isinstance(stored, dict):
        return 0
    digests = {
        activity_id: digest
        for activity_id, digest in stored.items()
        if isinstance(activity_id, str) and isinstance(digest, str)
    }
    pages = json.loads(pages_path.read_text(encoding="utf-8"))
    if not isinstance(pages, dict):
        return 0
    pages = merge_retained_pages(activity_pages_from(stored), pages)
    digests_path.write_text(digest_document(digests, pages), encoding="utf-8")
    print(f"Attached activity paths for {len(digests)} activities.")
    return 0


def _pages_in(path: Path) -> dict[str, Any] | None:
    if not path.is_file() or path.stat().st_size == 0:
        return None
    try:
        return activity_pages_from(json.loads(path.read_text(encoding="utf-8")))
    except json.JSONDecodeError:
        return None


def _runner_previous() -> dict[str, Any] | None:
    """The file the promote step downloads, when this script runs after it."""
    root = os.environ.get("RUNNER_TEMP", "").strip()
    if not root:
        return None
    for relative in (
        "previous-catalogue-digests.json",
        "promote-inputs/previous-catalogue-digests.json",
    ):
        pages = _pages_in(Path(root) / relative)
        if pages:
            return pages
    return None


def _download_previous(bucket: str) -> dict[str, Any] | None:
    """Retry the download. One short attempt can fail while the workflow's copy works."""
    delay = float(os.environ.get("CATALOGUE_DIGEST_RETRY_SECONDS", "2"))
    with tempfile.TemporaryDirectory() as temp:
        destination = Path(temp) / "previous.json"
        for attempt in range(3):
            try:
                result = subprocess.run(
                    [
                        "aws",
                        "s3",
                        "cp",
                        "--only-show-errors",
                        f"s3://{bucket}/releases/production-catalogue-digests.json",
                        str(destination),
                    ],
                    check=False,
                    timeout=180,
                    capture_output=True,
                    text=True,
                )
            except (OSError, subprocess.TimeoutExpired):
                result = None
            if result is not None and result.returncode == 0:
                return _pages_in(destination)
            if attempt < 2:
                time.sleep(delay)
    print(
        "::warning::Could not read the previous catalogue digest. "
        "The refresh will rebuild."
    )
    return None


def _previous_activity_pages() -> dict[str, Any] | None:
    local = os.environ.get("CATALOGUE_DIGEST_PREVIOUS_PATH", "").strip()
    if local:
        return _pages_in(Path(local))
    cached = _runner_previous()
    if cached:
        return cached
    bucket = os.environ.get("STAGING_BUCKET", "").strip()
    if not bucket:
        return None
    return _download_previous(bucket)


def main(argv: list[str]) -> int:
    if len(argv) == 3 and argv[0] == "--embed-activity-pages":
        return embed_activity_pages(Path(argv[1]), Path(argv[2]))
    if len(argv) != 2:
        print(
            "Usage: catalogue_snapshot_digests.py SNAPSHOT_JSON OUTPUT_JSON\n"
            "       catalogue_snapshot_digests.py --embed-activity-pages "
            "DIGESTS_JSON PAGES_JSON",
            file=sys.stderr,
        )
        return 2
    snapshot = json.loads(Path(argv[0]).read_text(encoding="utf-8"))
    digests = activity_digests(snapshot)
    Path(argv[1]).write_text(
        digest_document(digests, _previous_activity_pages()), encoding="utf-8"
    )
    print(f"Wrote digests for {len(digests)} activities.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
