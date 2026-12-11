"""Escaping helpers for email templates."""

from __future__ import annotations

import html
import re

_LINE_BREAKS = re.compile(r"[\r\n]+")


def escape_html(value: object | None) -> str:
    """Escape a value for HTML text or a quoted attribute."""
    if value is None:
        return ""
    return html.escape(str(value), quote=True)


def single_line(value: str) -> str:
    """Replace line breaks so a value cannot add a mail header."""
    return _LINE_BREAKS.sub(" ", value)
