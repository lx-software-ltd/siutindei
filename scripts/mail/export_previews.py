#!/usr/bin/env python3
"""Write the customer mail previews. This file is the capability probe."""

from __future__ import annotations

import os
import sys
from pathlib import Path

_SRC = Path(__file__).resolve().parents[2] / "backend" / "src"
sys.path.insert(0, str(_SRC))
sys.path.insert(0, str(_SRC / "app"))

from app.mail_previews import previews
from mail_kit.preview import export


def main() -> None:
    out = os.environ.get("MAIL_PREVIEW_OUT", "").strip()
    if not out:
        raise SystemExit("MAIL_PREVIEW_OUT is missing.")
    export(previews(), Path(out), product="Siu Tin Dei")


if __name__ == "__main__":
    main()
