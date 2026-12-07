#!/usr/bin/env python3
"""Tell IndexNow search engines (Bing, Yandex, Naver, Seznam) which public
website pages changed after a production deploy.

Subcommands:

  write-key OUT_DIR
      Write OUT_DIR/<key>.txt so engines can verify the key. Does nothing
      when INDEXNOW_KEY is unset.

  ping OUT_DIR [--previous DIGESTS --current DIGESTS]
      Submit URLs from OUT_DIR/sitemap.xml. With both digest files (from
      catalogue_snapshot_digests.py) only the pages of activities that were
      added, changed, or removed are sent, plus the home and activities
      pages. Without them every sitemap URL is sent.

Env: INDEXNOW_KEY, and NEXT_PUBLIC_SITE_ORIGIN for ``ping``.

The key is public by design: engines fetch it from the site. Pinging never
fails a deploy; problems are reported as warnings.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

ENDPOINT = "https://api.indexnow.org/indexnow"
KEY_PATTERN = re.compile(r"^[A-Za-z0-9-]{8,128}$")
LOCALES = ("en", "zh-HK")
MAX_URLS_PER_REQUEST = 10_000
SITEMAP_LOC = re.compile(r"<loc>\s*([^<\s]+)\s*</loc>")
# Home, the activities hub, a topic or area under it, a kind, and a kind in
# an area. Activity pages are three segments under a kind and are not here:
# those are built from activity-pages.json for the ids that changed.
CATALOGUE_PATH = re.compile(
    r"^/(en|zh-HK)/("
    r"activities(/[^/]+){0,2}/"
    r"|(classes|camps|places|nurseries|eat)(/[^/]+)?/"
    r")?$"
)


def valid_key(raw: str | None) -> str | None:
    key = (raw or "").strip()
    return key if KEY_PATTERN.fullmatch(key) else None


def sitemap_urls(xml: str) -> list[str]:
    """``<loc>`` values from the sitemap this build wrote; no XML parser, so no entity expansion."""
    return SITEMAP_LOC.findall(xml)


def changed_activity_ids(
    previous: dict[str, str], current: dict[str, str]
) -> list[str]:
    ids = set(previous) | set(current)
    return sorted(
        activity_id
        for activity_id in ids
        if isinstance(previous.get(activity_id), str)
        or isinstance(current.get(activity_id), str)
        if previous.get(activity_id) != current.get(activity_id)
        and isinstance(previous.get(activity_id), (str, type(None)))
        and isinstance(current.get(activity_id), (str, type(None)))
    )


def activity_paths(payload: object) -> dict[str, str]:
    """Id to pathname (`/classes/stanley/sailing`) from ``activity-pages.json``."""
    if not isinstance(payload, dict):
        return {}
    raw = payload.get("paths")
    if not isinstance(raw, dict):
        return {}
    kinds = payload.get("kinds") if isinstance(payload.get("kinds"), list) else []
    areas = payload.get("areas") if isinstance(payload.get("areas"), list) else []
    paths: dict[str, str] = {}
    for activity_id, value in raw.items():
        if not isinstance(activity_id, str):
            continue
        pathname = ""
        if isinstance(value, str) and value.startswith("/"):
            pathname = value
        elif (
            isinstance(value, list)
            and len(value) == 3
            and isinstance(value[0], int)
            and isinstance(value[1], int)
            and isinstance(value[2], str)
            and 0 <= value[0] < len(kinds)
            and 0 <= value[1] < len(areas)
            and isinstance(kinds[value[0]], str)
            and isinstance(areas[value[1]], str)
        ):
            pathname = f"/{kinds[value[0]]}/{areas[value[1]]}/{value[2]}"
        if pathname.startswith("/"):
            paths[activity_id] = pathname
    return paths


def legacy_activity_ids(payload: object) -> list[str] | None:
    """Ids from the pre-slug catalogue. None once a path table is stored."""
    if not isinstance(payload, dict):
        return None
    pages = payload.get("activityPages")
    if isinstance(pages, dict):
        nested = pages.get("paths")
        if isinstance(nested, dict) and nested:
            return None
    paths = payload.get("paths")
    if isinstance(paths, dict) and paths:
        return None
    raw = payload.get("ids")
    if isinstance(raw, list):
        return [activity_id for activity_id in raw if isinstance(activity_id, str)]
    flat = [
        activity_id
        for activity_id, digest in payload.items()
        if isinstance(activity_id, str) and isinstance(digest, str)
    ]
    if flat and len(flat) == len(payload):
        return sorted(flat)
    return None


def urls_to_submit(
    origin: str,
    sitemap: list[str],
    previous: dict[str, str] | None,
    current: dict[str, str] | None,
    paths: dict[str, str] | None = None,
    legacy_ids: list[str] | None = None,
) -> list[str]:
    if legacy_ids is not None:
        retired = [
            f"{origin}/{locale}/activity/{activity_id}/"
            for activity_id in legacy_ids
            for locale in LOCALES
        ]
        return sorted(set(sitemap) | set(retired))
    if previous is None or current is None:
        return sitemap
    changed = changed_activity_ids(previous, current)
    if not changed:
        return []
    known = paths or {}
    activity_urls = [
        f"{origin}/{locale}{known[activity_id].rstrip('/')}/"
        for activity_id in changed
        if activity_id in known
        for locale in LOCALES
    ]
    catalogue_urls = [
        url for url in sitemap if CATALOGUE_PATH.fullmatch(urlsplit(url).path)
    ]
    return sorted(set(activity_urls) | set(catalogue_urls))


def submit(
    origin: str,
    key: str,
    urls: list[str],
    *,
    endpoint: str = ENDPOINT,
    timeout: float = 20.0,
) -> bool:
    host = urlsplit(origin).hostname or ""
    expected = urlsplit(ENDPOINT)
    actual = urlsplit(endpoint)
    if (actual.scheme, actual.hostname) != (expected.scheme, expected.hostname):
        print(
            "::warning::IndexNow endpoint must be "
            f"{expected.scheme}://{expected.hostname}."
        )
        return False
    ok = True
    for start in range(0, len(urls), MAX_URLS_PER_REQUEST):
        batch = urls[start : start + MAX_URLS_PER_REQUEST]
        body = json.dumps(
            {
                "host": host,
                "key": key,
                "keyLocation": f"{origin}/{key}.txt",
                "urlList": batch,
            }
        ).encode("utf-8")
        request = urllib.request.Request(
            endpoint,
            data=body,
            method="POST",
            headers={"Content-Type": "application/json; charset=utf-8"},
        )
        try:
            # nosemgrep: python.lang.security.audit.dynamic-urllib-use-detected.dynamic-urllib-use-detected
            with urllib.request.urlopen(request, timeout=timeout) as response:  # nosec B310
                print(
                    f"IndexNow accepted {len(batch)} URL(s) with HTTP {response.status}."
                )
        except urllib.error.HTTPError as error:
            print(
                f"::warning::IndexNow returned HTTP {error.code} for {len(batch)} URL(s)."
            )
            ok = False
        except (urllib.error.URLError, TimeoutError) as error:
            print(f"::warning::IndexNow request failed: {error}.")
            ok = False
    return ok


def _read_json(path: str | None) -> object | None:
    if not path:
        return None
    file = Path(path)
    if not file.is_file() or file.stat().st_size == 0:
        return None
    return json.loads(file.read_text(encoding="utf-8"))


def _read_digests(path: str | None) -> dict[str, str] | None:
    payload = _read_json(path)
    return payload if isinstance(payload, dict) else None


def _stored_previous_digest() -> object | None:
    """Digest file the promote template already downloads. It is not a CLI arg."""
    root = os.environ.get("RUNNER_TEMP", "").strip()
    if not root:
        return None
    return _read_json(
        str(Path(root) / "promote-inputs" / "previous-catalogue-digests.json")
    )


def write_key(out_dir: Path) -> int:
    raw = os.environ.get("INDEXNOW_KEY", "")
    if not raw.strip():
        print("INDEXNOW_KEY is unset. No IndexNow key file written.")
        return 0
    key = valid_key(raw)
    if key is None:
        print(
            "INDEXNOW_KEY must be 8 to 128 letters, digits, or hyphens.",
            file=sys.stderr,
        )
        return 1
    (out_dir / f"{key}.txt").write_text(key, encoding="utf-8")
    print(f"Wrote IndexNow key file {key}.txt.")
    return 0


def ping(
    out_dir: Path,
    previous_path: str | None,
    current_path: str | None,
    previous_pages_path: str | None = None,
) -> int:
    key = valid_key(os.environ.get("INDEXNOW_KEY"))
    origin = os.environ.get("NEXT_PUBLIC_SITE_ORIGIN", "").strip().rstrip("/")
    if key is None or not origin:
        print("INDEXNOW_KEY or NEXT_PUBLIC_SITE_ORIGIN is unset. Skipping IndexNow.")
        return 0
    sitemap_file = out_dir / "sitemap.xml"
    if not sitemap_file.is_file():
        print(f"::warning::{sitemap_file} is missing. Skipping IndexNow.")
        return 0
    sitemap = sitemap_urls(sitemap_file.read_text(encoding="utf-8"))
    pages_file = out_dir / "activity-pages.json"
    pages = None
    if pages_file.is_file() and pages_file.stat().st_size > 0:
        pages = json.loads(pages_file.read_text(encoding="utf-8"))
    previous_pages = _read_json(previous_pages_path)
    if previous_pages is None:
        previous_pages = _read_json(previous_path)
    if previous_pages is None:
        previous_pages = _stored_previous_digest()
    urls = urls_to_submit(
        origin,
        sitemap,
        _read_digests(previous_path),
        _read_digests(current_path),
        activity_paths(pages),
        legacy_activity_ids(previous_pages) if previous_pages is not None else None,
    )
    if not urls:
        print("No catalogue changes to submit to IndexNow.")
        return 0
    submit(origin, key, urls)
    return 0


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(
        description="IndexNow key file and ping for the public website."
    )
    commands = parser.add_subparsers(dest="command", required=True)
    write = commands.add_parser("write-key")
    write.add_argument("out_dir", type=Path)
    send = commands.add_parser("ping")
    send.add_argument("out_dir", type=Path)
    send.add_argument("--previous")
    send.add_argument("--current")
    send.add_argument("--previous-pages")
    args = parser.parse_args(argv)
    if args.command == "write-key":
        return write_key(args.out_dir)
    return ping(args.out_dir, args.previous, args.current, args.previous_pages)


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
