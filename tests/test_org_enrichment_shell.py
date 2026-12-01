"""A script shell is read from the JSON its own script fetches."""

from __future__ import annotations

import json
from urllib.parse import urlparse

from app.services.enrichment.fetch import FetchResult, crawl_site
from app.services.enrichment.guard import CrawlError
from app.services.enrichment.shell_urls import data_urls_from_script

_HTML = """
<html><head><title>North Club</title>
<script src="https://cdn.example.test/tracker.js"></script>
<script src="/app.js"></script>
</head><body><div id="root"></div></body></html>
"""

_SCRIPT = """
const API=`${"data.test".includes("localhost")?"http":"https"}://data.test`;
function mount(){const id="team123";
fetch("http://127.0.0.1/secret");
fetch(API+"/website-data?teamId="+id).then(function(){});
fetch(API+"/website-more?teamId="+id);
fetch(API+"/commit-message",{method:"post",body:"{}"});
}
"""

_PAYLOAD = {
    "settings": {"googleapikey": "secret-key-value"},
    "websiteConfig": {
        "contact": {
            "data": {
                "body": "Write to the club desk.",
                "address": "1 Harbour Road",
                "email": "",
                "phone": "",
            }
        },
        "newPages": [
            {
                "title": "Squads",
                "relativeUrl": "/squads",
                "blocks": [
                    {
                        "data": {
                            "title": "Squads",
                            "html": (
                                "<p>Twelve squads train at the harbour pool. "
                                "Swimmers move from first strokes to club racing, "
                                "and a coach places each child.</p>"
                            ),
                            "image": "https://cdn.example.test/logo.png",
                            "logo": (
                                "https://cdn.example.test/logo.png"
                                "?policy=abc&signature=def"
                            ),
                        }
                    }
                ],
            },
            {
                "title": "Fees",
                "relativeUrl": "/fees",
                "blocks": [
                    {
                        "data": {
                            "title": "Fees",
                            "html": (
                                "<p>Squad fees for the coming term "
                                "are listed below.</p>"
                            ),
                            "dataSource": [
                                {
                                    "s": "<strong>Stingers</strong>",
                                    "f": "<p>HKD 6250</p>",
                                },
                                {"s": "<strong>Club</strong>", "f": "<p>HKD 13000</p>"},
                            ],
                        }
                    }
                ],
            },
        ],
    },
}


def _allow_public(url: str, resolve=None) -> None:
    del resolve
    host = (urlparse(url).hostname or "").lower()
    if host in {"127.0.0.1", "localhost", "0.0.0.0"}:
        raise CrawlError("refusing private or disallowed host")


def _crawl(fetch_one, monkeypatch):
    monkeypatch.setattr(
        "app.services.enrichment.fetch.check_fetch_url",
        _allow_public,
    )
    return crawl_site(
        "https://ok.test/",
        fetch_one=fetch_one,
        sleep=lambda _seconds: None,
        now=lambda: 0,
    )


def test_fetch_targets_skip_post_and_keep_a_nearby_id() -> None:
    urls = data_urls_from_script(_SCRIPT)
    assert "https://data.test/website-data?teamId=team123" in urls
    assert "https://data.test/website-more?teamId=team123" in urls
    assert not any("commit-message" in url for url in urls)


def test_script_shell_reads_json_the_page_fetches(monkeypatch) -> None:
    requested: list[str] = []

    def fetch_one(url: str, max_bytes: int) -> FetchResult:
        del max_bytes
        requested.append(url)
        if "127.0.0.1" in url:
            raise AssertionError(url)
        if url.endswith("/robots.txt"):
            return FetchResult(404, url, "text/plain", b"", "")
        if url.endswith("/app.js"):
            return FetchResult(200, url, "application/javascript", _SCRIPT.encode(), "")
        if url.endswith("/website-data?teamId=team123"):
            body = json.dumps(_PAYLOAD).encode()
            return FetchResult(200, url, "application/json", body, "")
        if url.rstrip("/") == "https://ok.test":
            return FetchResult(200, url, "text/html", _HTML.encode(), "")
        raise AssertionError(url)

    crawled = _crawl(fetch_one, monkeypatch)
    assert crawled["status"] == "ok"
    pages = crawled["pages"]
    assert isinstance(pages, list)
    blob = "\n".join(str(page.get("text") or "") for page in pages)
    assert "Twelve squads train at the harbour pool." in blob
    assert "HKD 6250" in blob
    assert "1 Harbour Road" in blob
    assert "secret-key-value" not in blob
    assert all("_html" not in page for page in pages)
    fees = next(page for page in pages if str(page.get("final_url")).endswith("/fees"))
    assert "HKD 6250" in str(fees.get("text"))
    squads = next(
        page for page in pages if str(page.get("final_url")).endswith("/squads")
    )
    images = squads.get("images")
    assert isinstance(images, list)
    srcs = [str(item.get("src")) for item in images]
    assert "https://cdn.example.test/logo.png" in srcs
    assert not any("signature=" in src for src in srcs)
    assert not any("cdn.example.test/tracker.js" in url for url in requested)
    assert not any("website-more" in url for url in requested)
    assert not any("commit-message" in url for url in requested)


def test_spaced_script_end_tag_is_still_read(monkeypatch) -> None:
    html = (
        b"<html><head><title>North Club</title><script>"
        + _SCRIPT.encode()
        + b"</script ><body><div id='root'></div></body></html>"
    )

    def fetch_one(url: str, max_bytes: int) -> FetchResult:
        del max_bytes
        if "127.0.0.1" in url:
            raise AssertionError(url)
        if url.endswith("/robots.txt"):
            return FetchResult(404, url, "text/plain", b"", "")
        if url.endswith("/website-data?teamId=team123"):
            body = json.dumps(_PAYLOAD).encode()
            return FetchResult(200, url, "application/json", body, "")
        if url.rstrip("/") == "https://ok.test":
            return FetchResult(200, url, "text/html", html, "")
        raise AssertionError(url)

    crawled = _crawl(fetch_one, monkeypatch)
    assert crawled["status"] == "ok"
    blob = "\n".join(str(page.get("text") or "") for page in crawled["pages"])
    assert "Twelve squads train at the harbour pool." in blob


def test_rich_html_does_not_download_scripts(monkeypatch) -> None:
    html = (
        "<html><head><script src='/app.js'></script></head><body><p>"
        + ("Saturday classes " * 30)
        + "</p></body></html>"
    ).encode()

    def fetch_one(url: str, max_bytes: int) -> FetchResult:
        del max_bytes
        if url.endswith("/app.js"):
            raise AssertionError(url)
        if url.endswith("/robots.txt"):
            return FetchResult(404, url, "text/plain", b"", "")
        return FetchResult(200, url, "text/html", html, "")

    crawled = _crawl(fetch_one, monkeypatch)
    assert crawled["status"] == "ok"
    assert crawled["pages_fetched"] == 1


def test_shell_without_a_data_url_stays_unreadable(monkeypatch) -> None:
    html = (
        b"<html><head><title>North Club</title>"
        b"<script src='/app.js'></script></head>"
        b"<body><div id='root'></div></body></html>"
    )

    def fetch_one(url: str, max_bytes: int) -> FetchResult:
        del max_bytes
        if url.endswith("/robots.txt"):
            return FetchResult(404, url, "text/plain", b"", "")
        if url.endswith("/app.js"):
            return FetchResult(
                200, url, "application/javascript", b"var ready = true;", ""
            )
        return FetchResult(200, url, "text/html", html, "")

    crawled = _crawl(fetch_one, monkeypatch)
    assert crawled["status"] == "render_required"
    assert crawled["pages_fetched"] == 1


def test_data_host_robots_txt_is_honoured(monkeypatch) -> None:
    requested: list[str] = []

    def fetch_one(url: str, max_bytes: int) -> FetchResult:
        del max_bytes
        requested.append(url)
        if url.endswith("/robots.txt") and "data.test" in url:
            body = b"User-agent: *\nDisallow: /\n"
            return FetchResult(200, url, "text/plain", body, "")
        if url.endswith("/robots.txt"):
            return FetchResult(404, url, "text/plain", b"", "")
        if url.endswith("/app.js"):
            return FetchResult(200, url, "application/javascript", _SCRIPT.encode(), "")
        if "website-data" in url:
            raise AssertionError(url)
        return FetchResult(200, url, "text/html", _HTML.encode(), "")

    crawled = _crawl(fetch_one, monkeypatch)
    assert crawled["status"] == "render_required"
    assert not any("website-data" in url for url in requested)
