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
KIND_SLUGS = ("classes", "camps", "places", "nurseries", "eat")


def valid_key(raw: str | None) -> str | None:
    key = (raw or "").strip()
    return key if KEY_PATTERN.fullmatch(key) else None


def sitemap_urls(xml: str) -> list[str]:
    """``<loc>`` values from the sitemap this build wrote; no XML parser, so no entity expansion."""
    return SITEMAP_LOC.findall(xml)


def _digest(value: object) -> str | None:
    """A digest is a hash string. The embedded path table is not one."""
    return value if isinstance(value, str) else None


def changed_activity_ids(
    previous: dict[str, str], current: dict[str, str]
) -> list[str]:
    ids = set(previous) | set(current)
    return sorted(
        activity_id
        for activity_id in ids
        if _digest(previous.get(activity_id)) != _digest(current.get(activity_id))
    )


def activity_page_table(payload: object) -> dict | None:
    """The path table, whether it is the file itself or embedded in a digest."""
    if not isinstance(payload, dict):
        return None
    pages = payload.get("activityPages")
    if isinstance(pages, dict) and isinstance(pages.get("paths"), dict):
        return pages
    if isinstance(payload.get("paths"), dict):
        return payload
    return None


def table_shape(table: dict | None) -> str:
    """``org`` is the current table. ``kind`` and ``path`` are the previous ones."""
    if not isinstance(table, dict):
        return "none"
    if isinstance(table.get("orgs"), list):
        return "org"
    if isinstance(table.get("kinds"), list):
        return "kind"
    return "path"


def _indexed(items: object, index: object) -> str | None:
    if (
        isinstance(items, list)
        and isinstance(index, int)
        and 0 <= index < len(items)
        and isinstance(items[index], str)
    ):
        return items[index]
    return None


def activity_paths(payload: object) -> dict[str, str]:
    """Id to pathname (`/harbour-club/stanley/sailing`) from ``activity-pages.json``.

    Also reads the previous kind table (`/classes/stanley/sailing`) and the
    older `{ id: "/classes/..." }` form.
    """
    table = activity_page_table(payload) if isinstance(payload, dict) else None
    if not isinstance(payload, dict):
        return {}
    source = table if table is not None else payload
    raw = source.get("paths") if isinstance(source, dict) else None
    if not isinstance(raw, dict):
        return {}
    orgs = source.get("orgs") if isinstance(source.get("orgs"), list) else []
    kinds = source.get("kinds") if isinstance(source.get("kinds"), list) else []
    areas = source.get("areas") if isinstance(source.get("areas"), list) else []
    paths: dict[str, str] = {}
    for activity_id, value in raw.items():
        if not isinstance(activity_id, str):
            continue
        pathname = ""
        if isinstance(value, str) and value.startswith("/"):
            pathname = value
        elif isinstance(value, list) and orgs and len(value) in (2, 3):
            org = _indexed(orgs, value[0])
            area = _indexed(areas, value[1]) if len(value) >= 2 else None
            slug = value[2] if len(value) == 3 and isinstance(value[2], str) else ""
            if org and area:
                pathname = f"/{org}/{area}/{slug}" if slug else f"/{org}/{area}"
        elif isinstance(value, list) and len(value) == 3 and isinstance(value[2], str):
            kind = _indexed(kinds, value[0])
            area = _indexed(areas, value[1])
            if kind and area:
                pathname = f"/{kind}/{area}/{value[2]}"
        if pathname.startswith("/"):
            paths[activity_id] = pathname
    return paths


def is_catalogue_path(path: str) -> bool:
    """Home, the activities hub, or a kind directory. Organiser pages are separate."""
    parts = [part for part in path.split("/") if part]
    if not parts or parts[0] not in LOCALES:
        return False
    rest = parts[1:]
    if not rest:
        return True
    if rest[0] == "activities" and len(rest) <= 3:
        return True
    return rest[0] in KIND_SLUGS and len(rest) <= 2


def moved_pathnames(
    previous_pages: dict | None, current_pages: dict | None
) -> list[str]:
    """Old and new paths when an activity moved without a content change."""
    if table_shape(previous_pages) != "org" or table_shape(current_pages) != "org":
        return []
    previous = activity_paths(previous_pages)
    current = activity_paths(current_pages)
    names: list[str] = []
    for activity_id in set(previous) & set(current):
        old = previous[activity_id]
        new = current[activity_id]
        if old != new:
            names.extend((old, new))
    return names


def _by_organiser(paths: dict[str, str]) -> dict[str, set[str]]:
    grouped: dict[str, set[str]] = {}
    for pathname in paths.values():
        parts = [part for part in pathname.split("/") if part]
        if not parts:
            continue
        grouped.setdefault(parts[0], set()).add(pathname)
    return grouped


def changed_organiser_directories(
    previous_pages: dict | None, current_pages: dict | None
) -> list[str]:
    """Organiser and area-list URLs whose activities changed. A collapsed venue is an activity."""
    if table_shape(current_pages) != "org":
        return []
    previous = (
        activity_paths(previous_pages) if table_shape(previous_pages) == "org" else {}
    )
    current = activity_paths(current_pages)
    before = _by_organiser(previous)
    after = _by_organiser(current)
    directories: list[str] = []
    for org in sorted(set(before) | set(after)):
        if before.get(org, set()) == after.get(org, set()):
            continue
        directories.append(f"/{org}")
        areas: dict[str, set[str]] = {}
        previous_areas: dict[str, set[str]] = {}
        for pathname in after.get(org, set()):
            parts = [part for part in pathname.split("/") if part]
            if len(parts) >= 2:
                areas.setdefault(parts[1], set()).add(pathname)
        for pathname in before.get(org, set()):
            parts = [part for part in pathname.split("/") if part]
            if len(parts) >= 2:
                previous_areas.setdefault(parts[1], set()).add(pathname)
        for area, paths in sorted(areas.items()):
            if paths == previous_areas.get(area, set()):
                continue
            # The bare area path is an activity when one listing owns it.
            if any(pathname.strip("/").count("/") == 1 for pathname in paths):
                continue
            directories.append(f"/{org}/{area}")
    return directories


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


def _localized(origin: str, pathnames: list[str]) -> list[str]:
    return [
        f"{origin}/{locale}{pathname.rstrip('/')}/"
        for pathname in pathnames
        for locale in LOCALES
    ]


def urls_to_submit(
    origin: str,
    sitemap: list[str],
    previous: dict[str, str] | None,
    current: dict[str, str] | None,
    paths: dict[str, str] | None = None,
    legacy_ids: list[str] | None = None,
    previous_pages: dict | None = None,
    current_pages: dict | None = None,
) -> list[str]:
    if legacy_ids is not None:
        retired = [
            f"{origin}/{locale}/activity/{activity_id}/"
            for activity_id in legacy_ids
            for locale in LOCALES
        ]
        return sorted(set(sitemap) | set(retired))
    # The three-part paths are already live. The first build in the
    # organiser shape asks engines to recrawl the sitemap and those old URLs.
    if (
        table_shape(previous_pages) in {"kind", "path"}
        and table_shape(current_pages) == "org"
    ):
        retired = _localized(origin, list(activity_paths(previous_pages).values()))
        return sorted(set(sitemap) | set(retired))
    if previous is None or current is None:
        return sitemap
    changed = changed_activity_ids(previous, current)
    moved = moved_pathnames(previous_pages, current_pages)
    if not changed and not moved:
        return []
    known = paths or activity_paths(current_pages)
    previous_known = (
        activity_paths(previous_pages) if table_shape(previous_pages) == "org" else {}
    )
    activity_urls = _localized(
        origin,
        [
            *[
                pathname
                for activity_id in changed
                for pathname in (
                    known.get(activity_id),
                    previous_known.get(activity_id),
                )
                if pathname
            ],
            *moved,
        ],
    )
    activity_set = set(activity_urls)
    directories = _localized(
        origin, changed_organiser_directories(previous_pages, current_pages)
    )
    catalogue_urls = [
        url
        for url in sitemap
        if url not in activity_set and is_catalogue_path(urlsplit(url).path)
    ]
    return sorted(set(activity_urls) | set(catalogue_urls) | set(directories))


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
    previous_pages = _read_json(previous_path)
    if previous_pages is None:
        previous_pages = _stored_previous_digest()
    previous_table = activity_page_table(previous_pages)
    current_table = activity_page_table(pages)
    urls = urls_to_submit(
        origin,
        sitemap,
        _read_digests(previous_path),
        _read_digests(current_path),
        activity_paths(current_table if current_table is not None else pages),
        legacy_activity_ids(previous_pages) if previous_pages is not None else None,
        previous_table,
        current_table,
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
    args = parser.parse_args(argv)
    if args.command == "write-key":
        return write_key(args.out_dir)
    return ping(args.out_dir, args.previous, args.current)


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
