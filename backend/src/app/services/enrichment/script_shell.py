"""Read a JavaScript shell from the JSON its own script fetches.

The crawl proxy has no browser. A page that is only a root div still
names its content URLs in a same-site script. Those URLs are fetched
with the same SSRF and robots checks as the page itself.
"""

from __future__ import annotations

import json
import re
from collections.abc import Callable
from typing import TYPE_CHECKING, Any, Protocol
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

from app.services.enrichment.guard import CrawlError, same_site
from app.services.enrichment.parse import link_score
from app.services.enrichment.shell_text import pages_from_payload
from app.services.enrichment.shell_urls import data_urls_from_sources

_MAX_SCRIPTS = 2
_MAX_SCRIPT_BYTES = 3_000_000
_MAX_DATA_BYTES = 2_000_000
_MAX_PAGES = 40
_SCRIPT_SRC_RE = re.compile(
    r"<script\b[^>]*\bsrc\s*=\s*['\"]([^'\"]+)['\"][^>]*>",
    re.I,
)
_INLINE_SCRIPT_RE = re.compile(
    r"<script\b(?![^>]*\bsrc\s*=)(?![^>]*ld\+json)[^>]*>(.*?)</script[^>]*>",
    re.I | re.S,
)


class _Fetched(Protocol):
    status: int
    body: bytes
    truncated: bool


Follow = Callable[[str, int], _Fetched]
Check = Callable[..., None]
Allow = Callable[[str], bool]
Sleep = Callable[[float], None]
Clock = Callable[[], float]

if TYPE_CHECKING:
    from app.services.enrichment.fetch import FetchOne


def recover_shell_pages(
    page: dict[str, object],
    html: str,
    *,
    follow: Follow,
    check: Check,
    allowed: Allow,
    sleep: Sleep,
    now: Clock,
    deadline: float,
    room: int,
) -> tuple[list[dict[str, object]], int]:
    """Return readable pages found behind a script shell, and bytes read."""
    if room < 1 or not html.strip():
        return [], 0
    seed = str(page.get("final_url") or page.get("url") or "")
    lang = str(page.get("lang") or "")
    sources, script_bytes = _script_sources(
        seed,
        html,
        follow=follow,
        check=check,
        allowed=allowed,
        sleep=sleep,
        now=now,
        deadline=deadline,
    )
    urls = data_urls_from_sources(sources)
    pages, data_bytes = _read_data_urls(
        urls,
        seed=seed,
        lang=lang,
        follow=follow,
        check=check,
        allowed=allowed,
        sleep=sleep,
        now=now,
        deadline=deadline,
    )
    if not pages:
        return [], script_bytes + data_bytes
    ranked = sorted(
        enumerate(pages),
        key=lambda item: (
            -link_score(
                str(item[1].get("final_url") or ""), str(item[1].get("title") or "")
            ),
            item[0],
        ),
    )
    kept = [item[1] for item in ranked[:room]]
    return kept, script_bytes + data_bytes


def _script_sources(
    seed: str,
    html: str,
    *,
    follow: Follow,
    check: Check,
    allowed: Allow,
    sleep: Sleep,
    now: Clock,
    deadline: float,
) -> tuple[list[str], int]:
    sources = _inline_scripts(html)
    host = urlparse(seed).hostname or ""
    total = 0
    last = [0.0]
    fetched = 0
    for src in _SCRIPT_SRC_RE.findall(html):
        if fetched >= _MAX_SCRIPTS:
            break
        url = urljoin(seed, src.strip())
        script_host = urlparse(url).hostname or ""
        if urlparse(url).scheme not in {"http", "https"} or not same_site(
            host, script_host
        ):
            continue
        result = _paced(
            url,
            _MAX_SCRIPT_BYTES,
            follow=follow,
            check=check,
            allowed=allowed,
            sleep=sleep,
            now=now,
            deadline=deadline,
            last=last,
        )
        if result is None or result.status >= 400 or not result.body:
            continue
        fetched += 1
        total += len(result.body)
        sources.append(result.body.decode("utf-8", errors="replace"))
    return sources, total


def _inline_scripts(html: str) -> list[str]:
    found: list[str] = []
    budget = 20_000
    for body in _INLINE_SCRIPT_RE.findall(html):
        text = body.strip()
        if not text or budget <= 0:
            continue
        chunk = text[:budget]
        found.append(chunk)
        budget -= len(chunk)
    return found


def _read_data_urls(
    urls: list[str],
    *,
    seed: str,
    lang: str,
    follow: Follow,
    check: Check,
    allowed: Allow,
    sleep: Sleep,
    now: Clock,
    deadline: float,
) -> tuple[list[dict[str, object]], int]:
    pages: list[dict[str, object]] = []
    total = 0
    last = [0.0]
    for url in urls:
        if _enough(pages):
            break
        result = _paced(
            url,
            _MAX_DATA_BYTES,
            follow=follow,
            check=check,
            allowed=allowed,
            sleep=sleep,
            now=now,
            deadline=deadline,
            last=last,
        )
        if (
            result is None
            or result.status >= 400
            or result.truncated
            or not result.body
        ):
            continue
        total += len(result.body)
        payload = _json_payload(result.body)
        if payload is None:
            continue
        pages.extend(pages_from_payload(payload, seed, lang))
    return pages[:_MAX_PAGES], total


def _enough(pages: list[dict[str, object]]) -> bool:
    text = sum(len(str(page.get("text") or "")) for page in pages)
    return bool(pages) and text >= 200


def _json_payload(body: bytes) -> Any | None:
    raw = body.lstrip()
    if not raw.startswith((b"{", b"[")):
        return None
    try:
        return json.loads(body.decode("utf-8", errors="replace"))
    except json.JSONDecodeError:
        return None


def _paced(
    url: str,
    max_bytes: int,
    *,
    follow: Follow,
    check: Check,
    allowed: Allow,
    sleep: Sleep,
    now: Clock,
    deadline: float,
    last: list[float],
) -> _Fetched | None:
    if now() >= deadline:
        return None
    try:
        check(url)
    except CrawlError:
        return None
    if not allowed(url):
        return None
    if last[0]:
        wait = 1.0 - (now() - last[0])
        if wait > 0:
            if now() + wait >= deadline:
                return None
            sleep(wait)
    try:
        result = follow(url, max_bytes)
    except (CrawlError, TimeoutError, OSError, UnicodeError, ValueError):
        return None
    last[0] = now()
    return result


def read_shell_pages(
    page: dict[str, object],
    *,
    fetch_one: FetchOne,
    robots_for: Callable[[str], RobotFileParser | None],
    sleep: Sleep,
    now: Clock,
    deadline: float,
    room: int,
) -> tuple[list[dict[str, object]], int]:
    """Read JSON named by a script shell. The raw HTML is not returned."""
    from app.services.enrichment.fetch import _allowed, _follow, check_fetch_url

    def allowed(url: str) -> bool:
        parser = robots_for(url)
        return parser is None or _allowed(parser, url)

    html = str(page.pop("_html", "") or "")
    return recover_shell_pages(
        page,
        html,
        follow=lambda url, max_bytes: _follow(
            url, fetch_one=fetch_one, max_bytes=max_bytes
        ),
        check=check_fetch_url,
        allowed=allowed,
        sleep=sleep,
        now=now,
        deadline=deadline,
        room=room,
    )
