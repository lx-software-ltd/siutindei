"""Turn JSON fetched for a script shell into catalog text."""

from __future__ import annotations

import re
from html import unescape
from typing import Any
from urllib.parse import urljoin

from app.services.enrichment.constants import MAX_PAGE_TEXT
from app.services.enrichment.parse import url_key

_MIN_PAGE_TEXT = 40
_IMAGE_CAP = 6

_SKIP_KEYS = frozenset(
    {
        "formdefinition",
        "paymentmethods",
        "permissions",
        "receiverid",
        "receiverids",
        "settings",
    }
)
_CONTENT_KEYS = frozenset(
    {
        "address",
        "address1",
        "address2",
        "answer",
        "body",
        "city",
        "content",
        "country",
        "desc",
        "description",
        "email",
        "eyebrow",
        "filename",
        "heading",
        "html",
        "label",
        "name",
        "phone",
        "question",
        "subheading",
        "text",
        "title",
    }
)
_IMAGE_KEYS = frozenset({"favicon", "image", "logo", "src"})
_SECRET_KEY = re.compile(
    r"secret|token|password|api[_-]?key|private|stripe|credential|"
    r"signature|authorization|cookie|vendor",
    re.I,
)
_TAG_RE = re.compile(r"<[^>]+>")
_WS_RE = re.compile(r"\s+")


def _pages_from_payload(
    payload: Any,
    seed: str,
    lang: str,
) -> list[dict[str, object]]:
    entries = _page_entries(payload)
    pages: list[dict[str, object]] = []
    if entries:
        for entry in entries:
            text, images = _collect(entry)
            if len(text) < _MIN_PAGE_TEXT:
                continue
            title = str(entry.get("title") or entry.get("name") or "")
            url = _public_url(seed, entry)
            pages.append(_page(url, title, text, images, lang))
    else:
        text, images = _collect(payload)
        if len(text) >= 80:
            pages.append(_page(seed, "", text, images, lang))
    return _with_contact(pages, payload, seed, lang)


def _page_entries(payload: Any) -> list[dict[str, Any]]:
    found = _find_pages(payload, 0)
    return found or []


def _find_pages(node: Any, depth: int) -> list[dict[str, Any]] | None:
    if depth > 6 or not isinstance(node, dict):
        return None
    for key in ("newPages", "pages"):
        entries = _as_pages(node.get(key))
        if entries:
            return entries
    for key, value in node.items():
        if (
            key in {"newPages", "pages"}
            or _skip_key(key)
            or not isinstance(value, dict)
        ):
            continue
        found = _find_pages(value, depth + 1)
        if found:
            return found
    return None


def _as_pages(value: Any) -> list[dict[str, Any]] | None:
    if not isinstance(value, list):
        return None
    entries = [
        item for item in value if isinstance(item, dict) and _looks_like_page(item)
    ]
    if not entries:
        return None
    blocked = any(
        isinstance(item.get("blocks") or item.get("sections"), list) for item in entries
    )
    return entries if blocked else None


def _looks_like_page(item: dict[str, Any]) -> bool:
    path = item.get("relativeUrl") or item.get("path") or item.get("slug")
    title = item.get("title") or item.get("name")
    return isinstance(path, str) or isinstance(title, str)


def _public_url(seed: str, entry: dict[str, Any]) -> str:
    raw = entry.get("relativeUrl") or entry.get("path") or entry.get("slug") or ""
    if not isinstance(raw, str) or not raw:
        return seed
    if raw.startswith(("http://", "https://")):
        return raw.split("#", 1)[0]
    return urljoin(seed, raw)


def _with_contact(
    pages: list[dict[str, object]],
    payload: Any,
    seed: str,
    lang: str,
) -> list[dict[str, object]]:
    contact = _contact_text(payload)
    if not contact:
        return pages
    home = next(
        (
            page
            for page in pages
            if url_key(str(page.get("final_url") or "")) == url_key(seed)
        ),
        None,
    )
    if home is None:
        pages.append(_page(seed, "Contact", contact, [], lang))
        return pages
    home["text"] = f"{home.get('text') or ''}\n{contact}"[:MAX_PAGE_TEXT]
    return pages


def _contact_text(payload: Any) -> str:
    data = _find_contact(payload, 0)
    if data is None:
        return ""
    parts = [
        _plain(data.get(key))
        for key in ("title", "body", "address", "city", "country", "phone", "email")
    ]
    return "\n".join(part for part in parts if part)


def _find_contact(node: Any, depth: int) -> dict[str, Any] | None:
    if depth > 6 or not isinstance(node, dict):
        return None
    for key, value in node.items():
        if _skip_key(key):
            continue
        if key == "contact" and isinstance(value, dict):
            data = value.get("data") if isinstance(value.get("data"), dict) else value
            if _contact_dict(data):
                return data
        if isinstance(value, dict):
            found = _find_contact(value, depth + 1)
            if found is not None:
                return found
    return None


def _contact_dict(data: Any) -> bool:
    if not isinstance(data, dict):
        return False
    return any(
        isinstance(data.get(key), str) and str(data.get(key)).strip()
        for key in ("body", "address", "email", "phone")
    )


def _collect(node: Any) -> tuple[str, list[dict[str, object]]]:
    parts: list[str] = []
    images: list[dict[str, object]] = []
    budget = [MAX_PAGE_TEXT]
    _walk(node, parts, images, budget, 0)
    return "\n".join(parts)[:MAX_PAGE_TEXT], images


def _walk(
    node: Any,
    parts: list[str],
    images: list[dict[str, object]],
    budget: list[int],
    depth: int,
) -> None:
    if budget[0] <= 0 or depth > 12:
        return
    if isinstance(node, list):
        for item in node:
            _walk(item, parts, images, budget, depth + 1)
        return
    if not isinstance(node, dict):
        return
    rows = node.get("dataSource")
    if isinstance(rows, list):
        _table(rows, parts, budget)
    for key, value in node.items():
        if key == "dataSource" or _skip_key(key):
            continue
        if key in _IMAGE_KEYS and isinstance(value, str):
            _keep_image(value, images)
            continue
        if key in _CONTENT_KEYS and isinstance(value, str):
            _add_text(parts, _plain(value), budget)
            continue
        if isinstance(value, (dict, list)):
            _walk(value, parts, images, budget, depth + 1)


def _table(rows: list[Any], parts: list[str], budget: list[int]) -> None:
    for row in rows:
        if not isinstance(row, dict):
            continue
        cells = [
            _plain(value)
            for key, value in row.items()
            if key not in {"key", "header"} and isinstance(value, str)
        ]
        _add_text(parts, " | ".join(cell for cell in cells if cell), budget)


def _add_text(parts: list[str], text: str, budget: list[int]) -> None:
    if budget[0] <= 0 or len(text) < 2:
        return
    parts.append(text[: budget[0]])
    budget[0] -= len(text)


def _keep_image(value: str, images: list[dict[str, object]]) -> None:
    if len(images) >= _IMAGE_CAP or not value.startswith("https://"):
        return
    if "policy=" in value or "signature=" in value:
        return
    src = value[:500]
    if any(str(item.get("src") or "") == src for item in images):
        return
    images.append({"src": src, "alt": "", "class": "", "width": None, "height": None})


def _plain(value: object) -> str:
    if not isinstance(value, str):
        return ""
    text = _TAG_RE.sub(" ", unescape(value))
    return _WS_RE.sub(" ", text).strip()


def _skip_key(key: object) -> bool:
    if not isinstance(key, str):
        return False
    folded = key.casefold()
    return folded in _SKIP_KEYS or _SECRET_KEY.search(folded) is not None


def _page(
    url: str,
    title: str,
    text: str,
    images: list[dict[str, object]],
    lang: str,
) -> dict[str, object]:
    return {
        "url": url,
        "final_url": url,
        "status": 200,
        "title": title[:300],
        "lang": lang,
        "text": text[:MAX_PAGE_TEXT],
        "jsonld": [],
        "jsonld_raw": [],
        "og": {},
        "images": images[:_IMAGE_CAP],
        "icons": [],
        "links": [],
        "social": [],
        "mailtos": [],
        "tels": [],
        "meta_refresh": "",
    }


pages_from_payload = _pages_from_payload
