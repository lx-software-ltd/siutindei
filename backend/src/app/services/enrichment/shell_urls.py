"""Recover fetch() URLs from a provider site's own script."""

from __future__ import annotations

import re
from urllib.parse import urlparse

_MAX_DATA_URLS = 4
_LOCAL_WINDOW = 2000

_SKIP_HOSTS = frozenset(
    {
        "cloudflare.com",
        "emailjs.com",
        "facebook.com",
        "filestackapi.com",
        "filestackcontent.com",
        "github.com",
        "google.com",
        "googleapis.com",
        "gstatic.com",
        "jsdelivr.net",
        "momentjs.com",
        "mui.com",
        "schema.org",
        "sentry.io",
        "unpkg.com",
        "w3.org",
    }
)

_BASE_RE = re.compile(
    r"(?:const|let|var)?\s*([A-Za-z_$][\w$]*)\s*=\s*"
    r"`\$\{(?P<q>[\"'])(?P<host>[^\"'`]+)(?P=q)\.includes\((?P=q)localhost"
    r"(?P=q)\)\?\"http\":\"https\"\}://(?P=host)`"
)
_URL_ASSIGN_RE = re.compile(
    r"(?:const|let|var)?\s*([A-Za-z_$][\w$]*)\s*=\s*"
    r"(['\"])(https?://[^'\"\\]{8,200})\2"
)
_POST_RE = re.compile(
    r"method\s*:\s*['\"](?:post|put|patch|delete)['\"]",
    re.I,
)
_IDENT_RE = re.compile(r"[A-Za-z_$][\w$]*")


def data_urls_from_script(source: str) -> list[str]:
    """Absolute GET URLs a script passes to fetch, in source order."""
    return data_urls_from_sources([source])


def data_urls_from_sources(sources: list[str]) -> list[str]:
    found: list[str] = []
    seen: set[str] = set()
    for source in sources:
        for url in _urls_in_source(source):
            if url in seen or not _public_data_url(url):
                continue
            seen.add(url)
            found.append(url)
            if len(found) >= _MAX_DATA_URLS:
                return found
    return found


def _urls_in_source(source: str) -> list[str]:
    bases = _url_bases(source)
    found: list[str] = []
    for match in re.finditer(r"fetch\s*\(", source):
        read = _read_fetch_arg(source, match.end() - 1)
        if read is None:
            continue
        argument, trailer = read
        # The trailer is a short slice and can run into the next call.
        head = trailer.split(";", 1)[0].split("fetch", 1)[0]
        if _POST_RE.search(head):
            continue
        parts = _expression_parts(argument)
        if parts is None:
            continue
        url = _resolve(parts, bases, source, match.start())
        if url:
            found.append(url)
    return found


def _url_bases(source: str) -> dict[str, str]:
    bases: dict[str, str] = {}
    for match in _BASE_RE.finditer(source):
        host = match.group("host").strip()
        if host and " " not in host:
            bases[match.group(1)] = f"https://{host}"
    counts: dict[str, int] = {}
    values: dict[str, str] = {}
    for match in _URL_ASSIGN_RE.finditer(source):
        name = match.group(1)
        if len(name) < 2:
            continue
        counts[name] = counts.get(name, 0) + 1
        values[name] = match.group(3)
    for name, count in counts.items():
        if count == 1:
            bases.setdefault(name, values[name])
    return bases


def _read_fetch_arg(source: str, open_paren: int) -> tuple[str, str] | None:
    start = open_paren + 1
    depth = 1
    quote = ""
    index = start
    limit = min(len(source), open_paren + 600)
    while index < limit:
        char = source[index]
        if quote:
            if char == "\\":
                index += 2
                continue
            if char == quote:
                quote = ""
            index += 1
            continue
        if char in "\"'`":
            quote = char
            index += 1
            continue
        if char == "(":
            depth += 1
        elif char == ")":
            depth -= 1
            if depth == 0:
                return source[start:index], source[index + 1 : index + 80]
        elif char == "," and depth == 1:
            return source[start:index], source[index + 1 : index + 80]
        index += 1
    return None


def _expression_parts(expr: str) -> list[tuple[str, str]] | None:
    parts: list[tuple[str, str]] = []
    index = 0
    expect_term = True
    length = len(expr)
    while index < length:
        while index < length and expr[index] in " \t\r\n":
            index += 1
        if index >= length:
            break
        if not expect_term:
            if expr[index] != "+":
                return None
            index += 1
            expect_term = True
            continue
        part, index = _one_part(expr, index)
        if part is None:
            return None
        parts.extend(part)
        expect_term = False
    if expect_term or not parts:
        return None
    return parts


def _one_part(expr: str, index: int) -> tuple[list[tuple[str, str]] | None, int]:
    char = expr[index]
    if char in "\"'":
        end = expr.find(char, index + 1)
        if end < 0 or "\\" in expr[index + 1 : end]:
            return None, index
        return [("str", expr[index + 1 : end])], end + 1
    if char == "`":
        end = expr.find("`", index + 1)
        if end < 0 or "\\" in expr[index + 1 : end]:
            return None, index
        return _template_parts(expr[index + 1 : end]), end + 1
    match = _IDENT_RE.match(expr, index)
    if match is None:
        return None, index
    return [("ident", match.group(0))], match.end()


def _template_parts(body: str) -> list[tuple[str, str]] | None:
    parts: list[tuple[str, str]] = []
    cursor = 0
    while True:
        marker = body.find("${", cursor)
        if marker < 0:
            parts.append(("str", body[cursor:]))
            return parts
        parts.append(("str", body[cursor:marker]))
        end = body.find("}", marker + 2)
        name = body[marker + 2 : end] if end >= 0 else ""
        if end < 0 or _IDENT_RE.fullmatch(name) is None:
            return None
        parts.append(("ident", name))
        cursor = end + 1


def _resolve(
    parts: list[tuple[str, str]],
    bases: dict[str, str],
    source: str,
    fetch_at: int,
) -> str | None:
    window = source[max(0, fetch_at - _LOCAL_WINDOW) : fetch_at]
    chunks: list[str] = []
    for kind, value in parts:
        if kind == "str":
            chunks.append(value)
            continue
        resolved = _local_value(window, value)
        if resolved is None and len(value) >= 2:
            resolved = bases.get(value)
        if resolved is None or not _url_piece(resolved):
            return None
        chunks.append(resolved)
    url = "".join(chunks).strip()
    return url if _public_data_url(url) else None


def _local_value(window: str, name: str) -> str | None:
    pattern = re.compile(
        rf"(?:const|let|var)\s+{re.escape(name)}\s*=\s*"
        rf"(['\"])([^'\"\\]{{1,200}})\1"
    )
    found = list(pattern.finditer(window))
    if not found:
        return None
    return found[-1].group(2)


def _url_piece(value: str) -> bool:
    return 1 <= len(value) <= 200 and " " not in value


def _public_data_url(url: str) -> bool:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        return False
    if parsed.username or parsed.password:
        return False
    host = parsed.hostname.lower().removeprefix("www.")
    registrable = ".".join(host.split(".")[-2:])
    if host in _SKIP_HOSTS or registrable in _SKIP_HOSTS:
        return False
    path = parsed.path or ""
    if path.lower().endswith(
        (".js", ".css", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg")
    ):
        return False
    if path in {"", "/"} and not parsed.query:
        return False
    return len(url) <= 500
