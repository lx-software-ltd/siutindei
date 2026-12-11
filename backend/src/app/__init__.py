"""Application package for backend services."""

from __future__ import annotations

import sys
from pathlib import Path

# The copied mail kit imports itself as mail_kit.
_APP_DIR = str(Path(__file__).resolve().parent)
if _APP_DIR not in sys.path:
    sys.path.insert(0, _APP_DIR)
