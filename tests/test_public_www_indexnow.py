"""Catalogue digests and IndexNow pings for the daily public website refresh."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts" / "deploy"))

import catalogue_snapshot_digests
import indexnow

ORIGIN = "https://example.com"
FAKE_KEY = "abcdef1234567890"
FIXTURE = (
    ROOT / "apps" / "public_www" / "tests" / "fixtures" / "catalogue-snapshot.json"
)
SITEMAP = f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
<url><loc>{ORIGIN}/en/</loc></url>
<url><loc>{ORIGIN}/zh-HK/</loc></url>
<url><loc>{ORIGIN}/en/about/</loc></url>
<url><loc>{ORIGIN}/en/activities/</loc></url>
<url><loc>{ORIGIN}/en/activities/arts/</loc></url>
<url><loc>{ORIGIN}/en/activities/stanley/</loc></url>
<url><loc>{ORIGIN}/en/activities/stanley/art/</loc></url>
<url><loc>{ORIGIN}/en/classes/</loc></url>
<url><loc>{ORIGIN}/en/classes/stanley/</loc></url>
<url><loc>{ORIGIN}/en/classes/stanley/sailing/</loc></url>
</urlset>
"""


def _snapshot() -> dict:
    return json.loads(FIXTURE.read_text(encoding="utf-8"))


def test_digests_ignore_generated_at_and_row_order() -> None:
    snapshot = _snapshot()
    later = {
        **snapshot,
        "generated_at": "2099-01-01T00:00:00+00:00",
        "items": list(reversed(snapshot["items"])),
    }

    digests = catalogue_snapshot_digests.activity_digests(snapshot)

    assert digests == catalogue_snapshot_digests.activity_digests(later)
    assert len(digests) == len({item["activity"]["id"] for item in snapshot["items"]})


def test_digests_change_only_for_the_edited_activity() -> None:
    snapshot = _snapshot()
    edited = json.loads(json.dumps(snapshot))
    edited["items"][0]["activity"]["name"] = "Renamed class"
    edited_id = edited["items"][0]["activity"]["id"]

    before = catalogue_snapshot_digests.activity_digests(snapshot)
    after = catalogue_snapshot_digests.activity_digests(edited)

    assert indexnow.changed_activity_ids(before, after) == [edited_id]
    assert (
        indexnow.changed_activity_ids(
            {"a1": "hash", "activityPages": {"paths": {}}},
            {"a1": "hash", "activityPages": {"paths": {"a1": [0, 0, "sailing"]}}},
        )
        == []
    )


def test_digest_file_keeps_the_previous_path_table(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    pages = {
        "kinds": ["classes"],
        "areas": ["stanley"],
        "paths": {"a1": [0, 0, "sailing"]},
    }
    previous = tmp_path / "previous.json"
    previous.write_text(
        catalogue_snapshot_digests.digest_document({"a1": "hash"}, pages),
        encoding="utf-8",
    )
    monkeypatch.setenv("CATALOGUE_DIGEST_PREVIOUS_PATH", str(previous))
    written = tmp_path / "current.json"
    embedded = tmp_path / "embedded.json"

    assert catalogue_snapshot_digests.main([str(FIXTURE), str(written)]) == 0
    catalogue_snapshot_digests.main([str(FIXTURE), str(embedded)])
    assert (
        catalogue_snapshot_digests.embed_activity_pages(
            embedded, _write_pages(tmp_path, pages)
        )
        == 0
    )
    assert json.loads(written.read_text(encoding="utf-8"))["activityPages"] == pages
    assert written.read_bytes() == embedded.read_bytes()


def _write_pages(tmp_path: Path, pages: dict) -> Path:
    path = tmp_path / "activity-pages.json"
    path.write_text(json.dumps(pages), encoding="utf-8")
    return path


def test_embed_keeps_departed_slugs_out_of_the_public_table(tmp_path: Path) -> None:
    previous_pages = {
        "orgs": ["harbour-club", "gone-club"],
        "areas": ["stanley"],
        "orgIds": {"org-1": 0, "org-gone": 1},
        "paths": {
            "a1": [0, 0, "sailing"],
            "a2": [0, 0, "kayak"],
        },
        "retained": {"a0": "/harbour-club/stanley/old"},
        "retainedOrgIds": {"org-older": "older-club"},
    }
    digest = tmp_path / "digests.json"
    digest.write_text(
        catalogue_snapshot_digests.digest_document({"a1": "hash"}, previous_pages),
        encoding="utf-8",
    )
    public = {
        "orgs": ["harbour-club"],
        "areas": ["stanley"],
        "orgIds": {"org-1": 0},
        "paths": {"a1": [0, 0, "sailing"]},
    }

    assert (
        catalogue_snapshot_digests.embed_activity_pages(
            digest, _write_pages(tmp_path, public)
        )
        == 0
    )

    stored = json.loads(digest.read_text(encoding="utf-8"))["activityPages"]
    assert stored["paths"] == public["paths"]
    assert stored["retained"]["a2"] == "/harbour-club/stanley/kayak"
    assert stored["retained"]["a0"] == "/harbour-club/stanley/old"
    assert stored["retainedOrgIds"]["org-gone"] == "gone-club"
    assert stored["retainedOrgIds"]["org-older"] == "older-club"
    assert "org-1" not in stored["retainedOrgIds"]


def test_previous_pages_come_from_the_workflow_download(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    pages = {
        "orgs": ["harbour-club"],
        "areas": ["stanley"],
        "paths": {"a1": [0, 0, "sailing"]},
    }
    runner = tmp_path / "runner"
    (runner / "promote-inputs").mkdir(parents=True)
    previous = runner / "promote-inputs" / "previous-catalogue-digests.json"
    previous.write_text(
        catalogue_snapshot_digests.digest_document({"a1": "hash"}, pages),
        encoding="utf-8",
    )
    monkeypatch.delenv("CATALOGUE_DIGEST_PREVIOUS_PATH", raising=False)
    monkeypatch.setenv("RUNNER_TEMP", str(runner))
    written = tmp_path / "current.json"

    assert catalogue_snapshot_digests.main([str(FIXTURE), str(written)]) == 0

    assert json.loads(written.read_text(encoding="utf-8"))["activityPages"] == pages


def test_previous_download_retries_after_a_failure(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    pages = {"orgs": ["harbour-club"], "areas": ["stanley"], "paths": {"a1": [0, 0]}}
    downloaded = tmp_path / "downloaded.json"
    downloaded.write_text(
        catalogue_snapshot_digests.digest_document({"a1": "hash"}, pages),
        encoding="utf-8",
    )
    calls = {"count": 0}

    def flaky(command, **kwargs):
        calls["count"] += 1
        destination = Path(command[-1])
        if calls["count"] == 1:
            return subprocess.CompletedProcess(command, 1, "", "slow")
        destination.write_bytes(downloaded.read_bytes())
        return subprocess.CompletedProcess(command, 0, "", "")

    monkeypatch.delenv("CATALOGUE_DIGEST_PREVIOUS_PATH", raising=False)
    monkeypatch.delenv("RUNNER_TEMP", raising=False)
    monkeypatch.setenv("STAGING_BUCKET", "example-bucket")
    monkeypatch.setenv("CATALOGUE_DIGEST_RETRY_SECONDS", "0")
    monkeypatch.setattr(catalogue_snapshot_digests.subprocess, "run", flaky)
    written = tmp_path / "current.json"

    assert catalogue_snapshot_digests.main([str(FIXTURE), str(written)]) == 0

    assert calls["count"] == 2
    assert json.loads(written.read_text(encoding="utf-8"))["activityPages"][
        "paths"
    ] == {"a1": [0, 0]}


def test_digest_file_is_byte_stable(tmp_path: Path) -> None:
    first, second = tmp_path / "first.json", tmp_path / "second.json"
    assert catalogue_snapshot_digests.main([str(FIXTURE), str(first)]) == 0
    assert catalogue_snapshot_digests.main([str(FIXTURE), str(second)]) == 0
    assert first.read_bytes() == second.read_bytes()


def test_legacy_pages_announce_the_sitemap_and_the_old_urls() -> None:
    sitemap = indexnow.sitemap_urls(SITEMAP)

    urls = indexnow.urls_to_submit(
        ORIGIN, sitemap, {"a1": "same"}, {"a1": "same"}, None, ["a1"]
    )

    assert f"{ORIGIN}/en/" in urls
    assert f"{ORIGIN}/en/activity/a1/" in urls
    assert f"{ORIGIN}/zh-HK/activity/a1/" in urls
    assert indexnow.legacy_activity_ids({"ids": ["a1"]}) == ["a1"]
    assert indexnow.legacy_activity_ids({"a1": "hash"}) == ["a1"]
    assert (
        indexnow.legacy_activity_ids({"paths": {"a1": "/classes/stanley/sailing"}})
        is None
    )
    assert (
        indexnow.legacy_activity_ids(
            {"a1": "hash", "activityPages": {"paths": {"a1": [0, 0, "sailing"]}}}
        )
        is None
    )
    assert indexnow.activity_paths(
        {"kinds": ["classes"], "areas": ["stanley"], "paths": {"a1": [0, 0, "sailing"]}}
    ) == {"a1": "/classes/stanley/sailing"}


def test_without_previous_digests_every_sitemap_url_is_sent() -> None:
    sitemap = indexnow.sitemap_urls(SITEMAP)

    assert indexnow.urls_to_submit(ORIGIN, sitemap, None, {"a1": "x"}) == sitemap
    assert len(sitemap) == 10


def test_moving_to_organiser_paths_sends_the_sitemap_and_the_old_urls() -> None:
    sitemap = indexnow.sitemap_urls(SITEMAP)
    previous = {
        "kinds": ["classes"],
        "areas": ["stanley"],
        "paths": {"a1": [0, 0, "sailing"]},
    }
    current = {
        "orgs": ["harbour-club"],
        "areas": ["stanley"],
        "orgIds": {"org-1": 0},
        "paths": {"a1": [0, 0, "sailing"]},
    }

    urls = indexnow.urls_to_submit(
        ORIGIN,
        sitemap,
        {"a1": "same"},
        {"a1": "same"},
        indexnow.activity_paths(current),
        None,
        previous,
        current,
    )

    assert f"{ORIGIN}/en/about/" in urls
    assert f"{ORIGIN}/en/classes/stanley/sailing/" in urls
    assert f"{ORIGIN}/zh-HK/classes/stanley/sailing/" in urls
    assert indexnow.activity_paths(current) == {"a1": "/harbour-club/stanley/sailing"}
    assert indexnow.activity_paths(
        {"orgs": ["beach"], "areas": ["stanley"], "paths": {"a1": [0, 0]}}
    ) == {"a1": "/beach/stanley"}


def test_a_path_move_is_sent_when_the_content_did_not_change() -> None:
    sitemap = [
        *indexnow.sitemap_urls(SITEMAP),
        f"{ORIGIN}/en/other-club/",
        f"{ORIGIN}/en/harbour-club/",
        f"{ORIGIN}/en/harbour-club/stanley/",
    ]
    previous = {
        "orgs": ["harbour-club", "other-club"],
        "areas": ["stanley"],
        "paths": {"a1": [0, 0], "a2": [1, 0, "painting"]},
    }
    current = {
        "orgs": ["harbour-club", "other-club"],
        "areas": ["stanley"],
        "paths": {"a1": [0, 0, "sailing"], "a2": [1, 0, "painting"]},
    }

    urls = indexnow.urls_to_submit(
        ORIGIN,
        sitemap,
        {"a1": "same", "a2": "same"},
        {"a1": "same", "a2": "same"},
        indexnow.activity_paths(current),
        None,
        previous,
        current,
    )

    assert f"{ORIGIN}/en/harbour-club/stanley/" in urls
    assert f"{ORIGIN}/en/harbour-club/stanley/sailing/" in urls
    assert f"{ORIGIN}/en/harbour-club/" in urls
    assert f"{ORIGIN}/en/other-club/" not in urls
    assert f"{ORIGIN}/en/about/" not in urls


def test_changed_activities_send_their_pages_and_the_catalogue_pages() -> None:
    sitemap = indexnow.sitemap_urls(SITEMAP)

    paths = {"a1": "/classes/stanley/sailing", "a2": "/camps/stanley/art-week"}
    urls = indexnow.urls_to_submit(
        ORIGIN,
        sitemap,
        {"a1": "old", "gone": "x"},
        {"a1": "new", "a2": "y"},
        paths,
    )

    assert urls == sorted(
        [
            f"{ORIGIN}/en/",
            f"{ORIGIN}/zh-HK/",
            f"{ORIGIN}/en/activities/",
            f"{ORIGIN}/en/activities/arts/",
            f"{ORIGIN}/en/activities/stanley/",
            f"{ORIGIN}/en/activities/stanley/art/",
            f"{ORIGIN}/en/classes/",
            f"{ORIGIN}/en/classes/stanley/",
            f"{ORIGIN}/en/classes/stanley/sailing/",
            f"{ORIGIN}/zh-HK/classes/stanley/sailing/",
            f"{ORIGIN}/en/camps/stanley/art-week/",
            f"{ORIGIN}/zh-HK/camps/stanley/art-week/",
        ]
    )
    assert indexnow.urls_to_submit(ORIGIN, sitemap, {"a1": "x"}, {"a1": "x"}) == []


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("abcdef12", "abcdef12"),
        (" abcd-ef12 ", "abcd-ef12"),
        ("short", None),
        ("bad key!", None),
        ("", None),
    ],
)
def test_valid_key(raw: str, expected: str | None) -> None:
    assert indexnow.valid_key(raw) == expected


def test_write_key_file(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("INDEXNOW_KEY", FAKE_KEY)

    assert indexnow.main(["write-key", str(tmp_path)]) == 0
    assert (tmp_path / f"{FAKE_KEY}.txt").read_text(encoding="utf-8") == FAKE_KEY

    monkeypatch.setenv("INDEXNOW_KEY", "not a key")
    assert indexnow.main(["write-key", str(tmp_path)]) == 1

    monkeypatch.delenv("INDEXNOW_KEY")
    assert indexnow.main(["write-key", str(tmp_path / "missing")]) == 0


def test_ping_posts_changed_urls_and_never_fails_the_deploy(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    (tmp_path / "sitemap.xml").write_text(SITEMAP, encoding="utf-8")
    previous, current = tmp_path / "previous.json", tmp_path / "current.json"
    previous.write_text(
        json.dumps(
            {
                "a1": "old",
                "activityPages": {
                    "kinds": ["classes"],
                    "areas": ["stanley"],
                    "paths": {"a1": [0, 0, "sailing"]},
                },
            }
        ),
        encoding="utf-8",
    )
    current.write_text(json.dumps({"a1": "new"}), encoding="utf-8")
    (tmp_path / "activity-pages.json").write_text(
        json.dumps({"paths": {"a1": "/classes/stanley/sailing"}}),
        encoding="utf-8",
    )
    monkeypatch.setenv("INDEXNOW_KEY", FAKE_KEY)
    monkeypatch.setenv("NEXT_PUBLIC_SITE_ORIGIN", f"{ORIGIN}/")
    sent: list[dict] = []

    def fake_submit(origin: str, key: str, urls: list[str]) -> bool:
        sent.append({"origin": origin, "key": key, "urls": urls})
        return False

    monkeypatch.setattr(indexnow, "submit", fake_submit)

    code = indexnow.main(
        ["ping", str(tmp_path), "--previous", str(previous), "--current", str(current)]
    )

    assert code == 0
    assert sent[0]["origin"] == ORIGIN
    assert f"{ORIGIN}/en/classes/stanley/sailing/" in sent[0]["urls"]
    assert f"{ORIGIN}/en/about/" not in sent[0]["urls"]


def test_submit_reports_http_errors_without_raising(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    requests = []

    def fake_urlopen(request, timeout):
        requests.append(json.loads(request.data))
        raise indexnow.urllib.error.HTTPError(
            request.full_url, 422, "Unprocessable", {}, None
        )

    monkeypatch.setattr(indexnow.urllib.request, "urlopen", fake_urlopen)

    assert indexnow.submit(ORIGIN, FAKE_KEY, [f"{ORIGIN}/en/"]) is False
    assert requests == [
        {
            "host": "example.com",
            "key": FAKE_KEY,
            "keyLocation": f"{ORIGIN}/{FAKE_KEY}.txt",
            "urlList": [f"{ORIGIN}/en/"],
        }
    ]
