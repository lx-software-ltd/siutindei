#!/usr/bin/env python3
"""Draw the search map pins from the category icons.

Google Maps markers take one image. Each category gets a pin with a
white backing (and a brand-yellow selected twin). A light-grey circle
sits in the pin head, and the icon is drawn inside it at 80% of the
circle (20% smaller), the way a Google pin holds its glyph. Run from
anywhere; output lands in public/images/markers/.
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATEGORIES = ROOT / "public" / "images" / "categories"
OUT = ROOT / "public" / "images" / "markers"

INK = "#2E1D12"
# Light grey, distinct from the white pin and from the yellow selected pin.
PLATE = "#D9DDE3"
BACKINGS = {"": "#FFFFFF", "-selected": "#F5C51B"}
PIN_PATH = "M32 76 C32 76 8 50 8 30 A24 24 0 0 1 56 30 C56 50 32 76 32 76 Z"
HEAD_CX = 32
HEAD_CY = 30
PLATE_RADIUS = 20
# The icon is 20% smaller than the circle around it.
ICON_DIAMETER = PLATE_RADIUS * 2 * 0.8
NUMBER = r"[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?"
TOKEN = re.compile(rf"[MmLlHhVvCcSsQqTtAaZz]|{NUMBER}")


def icon_body(svg: str) -> str:
    body = re.sub(r"^.*?<svg[^>]*>", "", svg, flags=re.DOTALL)
    body = re.sub(r"</svg>\s*$", "", body, flags=re.DOTALL)
    # The category art draws its own ground shadow; the pin has one already.
    return re.sub(r"<ellipse[^>]*opacity=\"0\.12\"[^>]*/>", "", body).strip()


class Bounds:
    def __init__(self) -> None:
        self.min_x = 10**9
        self.min_y = 10**9
        self.max_x = -(10**9)
        self.max_y = -(10**9)

    def add(self, x: float, y: float) -> None:
        self.min_x = min(self.min_x, x)
        self.min_y = min(self.min_y, y)
        self.max_x = max(self.max_x, x)
        self.max_y = max(self.max_y, y)

    def pad(self, amount: float) -> None:
        if amount <= 0 or self.max_x < self.min_x:
            return
        self.min_x -= amount
        self.min_y -= amount
        self.max_x += amount
        self.max_y += amount

    @property
    def width(self) -> float:
        return self.max_x - self.min_x

    @property
    def height(self) -> float:
        return self.max_y - self.min_y


def path_bounds(path_data: str, bounds: Bounds) -> None:
    tokens = TOKEN.findall(path_data)
    index = 0
    command = ""
    x = y = 0.0
    start_x = start_y = 0.0
    last_cx: float | None = None
    last_cy: float | None = None

    def take() -> float:
        nonlocal index
        value = float(tokens[index])
        index += 1
        return value

    def reflect() -> tuple[float, float]:
        if last_cx is None or last_cy is None:
            return x, y
        return 2 * x - last_cx, 2 * y - last_cy

    while index < len(tokens):
        if re.fullmatch(r"[A-Za-z]", tokens[index]):
            command = tokens[index]
            index += 1
        if command in {"Z", "z"}:
            x, y = start_x, start_y
            last_cx = last_cy = None
            continue
        absolute = command.isupper()
        kind = command.upper()
        if kind == "M":
            dx, dy = take(), take()
            x, y = (dx, dy) if absolute else (x + dx, y + dy)
            start_x, start_y = x, y
            bounds.add(x, y)
            command = "L" if absolute else "l"
            last_cx = last_cy = None
        elif kind == "L":
            dx, dy = take(), take()
            x, y = (dx, dy) if absolute else (x + dx, y + dy)
            bounds.add(x, y)
            last_cx = last_cy = None
        elif kind == "H":
            dx = take()
            x = dx if absolute else x + dx
            bounds.add(x, y)
            last_cx = last_cy = None
        elif kind == "V":
            dy = take()
            y = dy if absolute else y + dy
            bounds.add(x, y)
            last_cx = last_cy = None
        elif kind == "C":
            points = [(take(), take()) for _ in range(3)]
            if not absolute:
                points = [(x + px, y + py) for px, py in points]
            for px, py in points:
                bounds.add(px, py)
            last_cx, last_cy = points[1]
            x, y = points[2]
        elif kind == "S":
            control = reflect()
            p1 = (take(), take())
            p2 = (take(), take())
            if not absolute:
                p1 = (x + p1[0], y + p1[1])
                p2 = (x + p2[0], y + p2[1])
            for px, py in (control, p1, p2):
                bounds.add(px, py)
            last_cx, last_cy = p1
            x, y = p2
        elif kind == "Q":
            points = [(take(), take()) for _ in range(2)]
            if not absolute:
                points = [(x + px, y + py) for px, py in points]
            for px, py in points:
                bounds.add(px, py)
            last_cx, last_cy = points[0]
            x, y = points[1]
        else:
            numbers = []
            while index < len(tokens) and not re.fullmatch(r"[A-Za-z]", tokens[index]):
                numbers.append(take())
            if len(numbers) >= 2:
                end_x, end_y = numbers[-2], numbers[-1]
                if not absolute:
                    end_x, end_y = x + end_x, y + end_y
                bounds.add(end_x, end_y)
                if kind == "A" and len(numbers) >= 7:
                    radius = max(abs(numbers[0]), abs(numbers[1]))
                    bounds.add(x - radius, y - radius)
                    bounds.add(end_x + radius, end_y + radius)
                x, y = end_x, end_y
            last_cx = last_cy = None


TAG = re.compile(r"<([A-Za-z][\w:-]*)\b([^<>]*)/?>")
ATTR = re.compile(r"""([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')""")


def tag_attrs(raw: str) -> dict[str, str]:
    return {
        match.group(1): match.group(2) if match.group(2) is not None else match.group(3)
        for match in ATTR.finditer(raw)
    }


def artwork_bounds(svg_path: Path) -> Bounds:
    """Measure shapes in a category SVG.

    The files are our own artwork. Attributes are read as text, so the
    parser does not resolve XML entities.
    """
    bounds = Bounds()
    for match in TAG.finditer(svg_path.read_text(encoding="utf-8")):
        tag = match.group(1).rsplit(":", 1)[-1]
        attrib = tag_attrs(match.group(2))
        if attrib.get("opacity") == "0.12":
            continue
        if tag == "circle":
            cx = float(attrib["cx"])
            cy = float(attrib["cy"])
            radius = float(attrib["r"])
            bounds.add(cx - radius, cy - radius)
            bounds.add(cx + radius, cy + radius)
        elif tag == "ellipse":
            cx = float(attrib["cx"])
            cy = float(attrib["cy"])
            rx = float(attrib["rx"])
            ry = float(attrib["ry"])
            bounds.add(cx - rx, cy - ry)
            bounds.add(cx + rx, cy + ry)
        elif tag == "rect":
            x = float(attrib.get("x", "0"))
            y = float(attrib.get("y", "0"))
            bounds.add(x, y)
            bounds.add(x + float(attrib["width"]), y + float(attrib["height"]))
        elif tag in {"polygon", "polyline"}:
            numbers = [float(value) for value in re.findall(NUMBER, attrib["points"])]
            for px, py in zip(numbers[0::2], numbers[1::2]):
                bounds.add(px, py)
        elif tag == "path":
            path_bounds(attrib.get("d", ""), bounds)
        elif tag == "line":
            bounds.add(float(attrib["x1"]), float(attrib["y1"]))
            bounds.add(float(attrib["x2"]), float(attrib["y2"]))
    # Strokes sit outside the fill. A couple of units keeps them inside the plate.
    bounds.pad(2)
    return bounds


def icon_transform(bounds: Bounds) -> str:
    scale = ICON_DIAMETER / max(bounds.width, bounds.height)
    center_x = (bounds.min_x + bounds.max_x) / 2
    center_y = (bounds.min_y + bounds.max_y) / 2
    offset_x = HEAD_CX - center_x * scale
    offset_y = HEAD_CY - center_y * scale
    return f"translate({offset_x:.2f} {offset_y:.2f}) scale({scale:.3f})"


def pin(fill: str, inner: str) -> str:
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 80" fill="none">\n'
        '  <ellipse cx="32" cy="76" rx="10" ry="3" fill="#2E1D12" opacity="0.2"/>\n'
        f'  <path d="{PIN_PATH}" fill="{fill}" stroke="{INK}" stroke-width="2.5"/>\n'
        f'  <circle cx="{HEAD_CX}" cy="{HEAD_CY}" r="{PLATE_RADIUS}" fill="{PLATE}"/>\n'
        f"  {inner}\n"
        "</svg>\n"
    )
    lines = (line.rstrip() for line in svg.splitlines())
    return "\n".join(line for line in lines if line) + "\n"


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for source in sorted(CATEGORIES.glob("*.svg")):
        body = icon_body(source.read_text(encoding="utf-8"))
        inner = f'<g transform="{icon_transform(artwork_bounds(source))}">{body}</g>'
        for suffix, fill in BACKINGS.items():
            (OUT / f"{source.stem}{suffix}.svg").write_text(
                pin(fill, inner), encoding="utf-8"
            )
    for suffix, fill in BACKINGS.items():
        (OUT / f"group{suffix}.svg").write_text(pin(fill, ""), encoding="utf-8")


if __name__ == "__main__":
    main()
