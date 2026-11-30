#!/usr/bin/env python3
"""Draw the search map pins from the category icons.

Google Maps markers take one image. Each category gets a pin with a
white backing (and a brand-yellow selected twin). A light-grey circle
sits in the pin head, and the icon is drawn inside it at 80% of the
circle (20% smaller), the way a Google pin holds its glyph. Run from
anywhere; output lands in public/images/markers/.
"""

from __future__ import annotations

import math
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
# Small enough that the pin head keeps a wide rim, yellow when selected.
PLATE_RADIUS = 14
# The icon is 20% smaller than the circle around it.
ICON_DIAMETER = PLATE_RADIUS * 2 * 0.8
NUMBER = r"[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?"
TOKEN = re.compile(rf"[MmLlHhVvCcSsQqTtAaZz]|{NUMBER}")
TRANSFORM = re.compile(r"([A-Za-z]+)\s*\(([^)]*)\)")
# Opening tags, including self-closing ones, and closing tags.
MARKUP = re.compile(r"</([A-Za-z][\w:-]*)\s*>|<([A-Za-z][\w:-]*)\b([^<>]*?)(/?)\s*>")
Matrix = tuple[float, float, float, float, float, float]
IDENTITY: Matrix = (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)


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


def multiply(left: Matrix, right: Matrix) -> Matrix:
    """Compose two SVG matrices. `left` is applied after `right`."""
    a1, b1, c1, d1, e1, f1 = left
    a2, b2, c2, d2, e2, f2 = right
    return (
        a1 * a2 + c1 * b2,
        b1 * a2 + d1 * b2,
        a1 * c2 + c1 * d2,
        b1 * c2 + d1 * d2,
        a1 * e2 + c1 * f2 + e1,
        b1 * e2 + d1 * f2 + f1,
    )


def apply(matrix: Matrix, x: float, y: float) -> tuple[float, float]:
    a, b, c, d, e, f = matrix
    return (a * x + c * y + e, b * x + d * y + f)


def function_matrix(name: str, numbers: list[float]) -> Matrix:
    name = name.lower()
    if name == "matrix" and len(numbers) >= 6:
        return (
            numbers[0],
            numbers[1],
            numbers[2],
            numbers[3],
            numbers[4],
            numbers[5],
        )
    if name == "translate":
        tx = numbers[0] if numbers else 0.0
        ty = numbers[1] if len(numbers) > 1 else 0.0
        return (1.0, 0.0, 0.0, 1.0, tx, ty)
    if name == "scale":
        sx = numbers[0] if numbers else 1.0
        sy = numbers[1] if len(numbers) > 1 else sx
        return (sx, 0.0, 0.0, sy, 0.0, 0.0)
    if name == "rotate":
        angle = math.radians(numbers[0]) if numbers else 0.0
        cos_a, sin_a = math.cos(angle), math.sin(angle)
        rotation: Matrix = (cos_a, sin_a, -sin_a, cos_a, 0.0, 0.0)
        if len(numbers) >= 3:
            cx, cy = numbers[1], numbers[2]
            return multiply(
                multiply((1.0, 0.0, 0.0, 1.0, cx, cy), rotation),
                (1.0, 0.0, 0.0, 1.0, -cx, -cy),
            )
        return rotation
    if name == "skewx" and numbers:
        return (1.0, 0.0, math.tan(math.radians(numbers[0])), 1.0, 0.0, 0.0)
    if name == "skewy" and numbers:
        return (1.0, math.tan(math.radians(numbers[0])), 0.0, 1.0, 0.0, 0.0)
    return IDENTITY


def parse_transform(value: str) -> Matrix:
    """SVG applies the rightmost transform function to the point first."""
    result = IDENTITY
    for match in reversed(list(TRANSFORM.finditer(value))):
        numbers = [float(item) for item in re.findall(NUMBER, match.group(2))]
        result = multiply(function_matrix(match.group(1), numbers), result)
    return result


def arc_points(
    x1: float,
    y1: float,
    rx: float,
    ry: float,
    phi_deg: float,
    large: float,
    sweep: float,
    x2: float,
    y2: float,
) -> list[tuple[float, float]]:
    """Points on one elliptical arc, including its sweep extrema."""
    if rx == 0 or ry == 0 or (x1 == x2 and y1 == y2):
        return [(x2, y2)]
    phi = math.radians(phi_deg)
    cos_p, sin_p = math.cos(phi), math.sin(phi)
    rx, ry = abs(rx), abs(ry)
    dx, dy = (x1 - x2) / 2, (y1 - y2) / 2
    x1p = cos_p * dx + sin_p * dy
    y1p = -sin_p * dx + cos_p * dy
    radii_scale = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
    if radii_scale > 1:
        factor = math.sqrt(radii_scale)
        rx *= factor
        ry *= factor
    sign = -1.0 if bool(large) == bool(sweep) else 1.0
    numerator = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
    denominator = rx * rx * y1p * y1p + ry * ry * x1p * x1p
    coefficient = (
        sign * math.sqrt(max(0.0, numerator / denominator)) if denominator else 0.0
    )
    cxp = coefficient * rx * y1p / ry
    cyp = coefficient * -ry * x1p / rx
    cx = cos_p * cxp - sin_p * cyp + (x1 + x2) / 2
    cy = sin_p * cxp + cos_p * cyp + (y1 + y2) / 2

    def between(ux: float, uy: float, vx: float, vy: float) -> float:
        return math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)

    theta1 = between(1.0, 0.0, (x1p - cxp) / rx, (y1p - cyp) / ry)
    delta = between(
        (x1p - cxp) / rx,
        (y1p - cyp) / ry,
        (-x1p - cxp) / rx,
        (-y1p - cyp) / ry,
    )
    if not sweep and delta > 0:
        delta -= 2 * math.pi
    elif sweep and delta < 0:
        delta += 2 * math.pi

    def point_at(theta: float) -> tuple[float, float]:
        cos_t, sin_t = math.cos(theta), math.sin(theta)
        return (
            cx + rx * cos_t * cos_p - ry * sin_t * sin_p,
            cy + rx * cos_t * sin_p + ry * sin_t * cos_p,
        )

    points = [point_at(theta1), point_at(theta1 + delta)]
    span = abs(delta)
    for base in (
        math.atan2(-ry * sin_p, rx * cos_p),
        math.atan2(ry * cos_p, rx * sin_p),
    ):
        for extra in (0.0, math.pi):
            theta = base + extra
            along = (theta - theta1) % (2 * math.pi)
            if not sweep:
                along = (theta1 - theta) % (2 * math.pi)
            if along <= span + 1e-8:
                points.append(point_at(theta))
    return points


def path_bounds(path_data: str, add) -> None:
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
            add(x, y)
            command = "L" if absolute else "l"
            last_cx = last_cy = None
        elif kind == "L":
            dx, dy = take(), take()
            x, y = (dx, dy) if absolute else (x + dx, y + dy)
            add(x, y)
            last_cx = last_cy = None
        elif kind == "H":
            dx = take()
            x = dx if absolute else x + dx
            add(x, y)
            last_cx = last_cy = None
        elif kind == "V":
            dy = take()
            y = dy if absolute else y + dy
            add(x, y)
            last_cx = last_cy = None
        elif kind == "C":
            points = [(take(), take()) for _ in range(3)]
            if not absolute:
                points = [(x + px, y + py) for px, py in points]
            for px, py in points:
                add(px, py)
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
                add(px, py)
            last_cx, last_cy = p1
            x, y = p2
        elif kind == "Q":
            points = [(take(), take()) for _ in range(2)]
            if not absolute:
                points = [(x + px, y + py) for px, py in points]
            for px, py in points:
                add(px, py)
            last_cx, last_cy = points[0]
            x, y = points[1]
        elif kind == "T":
            control = reflect()
            dx, dy = take(), take()
            end = (dx, dy) if absolute else (x + dx, y + dy)
            add(control[0], control[1])
            add(end[0], end[1])
            last_cx, last_cy = control
            x, y = end
        elif kind == "A":
            rx, ry, phi, large, sweep = (take() for _ in range(5))
            dx, dy = take(), take()
            end_x, end_y = (dx, dy) if absolute else (x + dx, y + dy)
            for px, py in arc_points(x, y, rx, ry, phi, large, sweep, end_x, end_y):
                add(px, py)
            x, y = end_x, end_y
            last_cx = last_cy = None
        else:
            last_cx = last_cy = None


TAG_ATTR = re.compile(r"""([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')""")


def tag_attrs(raw: str) -> dict[str, str]:
    return {
        match.group(1): match.group(2) if match.group(2) is not None else match.group(3)
        for match in TAG_ATTR.finditer(raw)
    }


def artwork_bounds(svg_path: Path) -> Bounds:
    """Measure shapes in a category SVG, including ancestor transforms.

    The files are our own artwork. Attributes are read as text, so the
    parser does not resolve XML entities.
    """
    bounds = Bounds()
    stack = [IDENTITY]
    for match in MARKUP.finditer(svg_path.read_text(encoding="utf-8")):
        if match.group(1):
            if len(stack) > 1:
                stack.pop()
            continue
        tag = match.group(2).rsplit(":", 1)[-1]
        attrib = tag_attrs(match.group(3) or "")
        local = parse_transform(attrib.get("transform", ""))
        matrix = multiply(stack[-1], local)
        if match.group(4) != "/":
            stack.append(matrix)
        if attrib.get("opacity") == "0.12":
            continue

        def place(px: float, py: float, matrix: Matrix = matrix) -> None:
            bounds.add(*apply(matrix, px, py))

        if tag == "circle":
            cx = float(attrib["cx"])
            cy = float(attrib["cy"])
            radius = float(attrib["r"])
            span_x = radius * math.hypot(matrix[0], matrix[2])
            span_y = radius * math.hypot(matrix[1], matrix[3])
            center = apply(matrix, cx, cy)
            bounds.add(center[0] - span_x, center[1] - span_y)
            bounds.add(center[0] + span_x, center[1] + span_y)
        elif tag == "ellipse":
            cx = float(attrib["cx"])
            cy = float(attrib["cy"])
            rx = float(attrib["rx"])
            ry = float(attrib["ry"])
            span_x = math.hypot(matrix[0] * rx, matrix[2] * ry)
            span_y = math.hypot(matrix[1] * rx, matrix[3] * ry)
            center = apply(matrix, cx, cy)
            bounds.add(center[0] - span_x, center[1] - span_y)
            bounds.add(center[0] + span_x, center[1] + span_y)
        elif tag == "rect":
            x = float(attrib.get("x", "0"))
            y = float(attrib.get("y", "0"))
            width = float(attrib["width"])
            height = float(attrib["height"])
            for px, py in (
                (x, y),
                (x + width, y),
                (x, y + height),
                (x + width, y + height),
            ):
                place(px, py)
        elif tag in {"polygon", "polyline"}:
            numbers = [float(value) for value in re.findall(NUMBER, attrib["points"])]
            for px, py in zip(numbers[0::2], numbers[1::2]):
                place(px, py)
        elif tag == "path":
            path_bounds(attrib.get("d", ""), place)
        elif tag == "line":
            place(float(attrib["x1"]), float(attrib["y1"]))
            place(float(attrib["x2"]), float(attrib["y2"]))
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


if __name__ == "__main__":
    main()
