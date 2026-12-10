#!/usr/bin/env python3
"""Remove outer pure-white studio backgrounds from isolated outfit PNGs via border-seeded BFS.

Enforces AGENT.md:
- Deterministic image processing (Zero Base64).
- Preserves interior light fabrics (e.g. cream tweed, white shirt) by flooding only from image borders.
- Produces clean RGBA PNGs with 1-line summary logs.
"""

from __future__ import annotations

from collections import deque
from pathlib import Path
import sys
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUTFIT_FILES = [
    ROOT / "public/raw_ai/outfit-images/outfit_1_burgundy_satin_dress.png",
    ROOT / "public/raw_ai/outfit-images/outfit_2_crimson_tweed_blazer.png",
    ROOT / "public/raw_ai/outfit-images/outfit_3_lime_polka_dot_overcoat.png",
    ROOT / "public/raw_ai/outfit-images/outfit_4_midnight_sequin_dress.png",
]


def is_bg_pixel(r: int, g: int, b: int) -> bool:
    return r >= 236 and g >= 236 and b >= 236 and (max(r, g, b) - min(r, g, b)) <= 24


def remove_white_bg(path: Path) -> str:
    if not path.exists():
        raise FileNotFoundError(f"Missing outfit file: {path}")

    im = Image.open(path).convert("RGBA")
    w, h = im.size
    px = im.load()

    bg = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def try_seed(x: int, y: int) -> None:
        idx = y * w + x
        if bg[idx]:
            return
        r, g, b, _ = px[x, y]
        if is_bg_pixel(r, g, b):
            bg[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    while q:
        cx, cy = q.popleft()
        if cx > 0:
            try_seed(cx - 1, cy)
        if cx + 1 < w:
            try_seed(cx + 1, cy)
        if cy > 0:
            try_seed(cx, cy - 1)
        if cy + 1 < h:
            try_seed(cx, cy + 1)

    # Clear flood-filled outer background to alpha=0
    transparent_count = 0
    for y in range(h):
        row_off = y * w
        for x in range(w):
            if bg[row_off + x]:
                r, g, b, _ = px[x, y]
                px[x, y] = (r, g, b, 0)
                transparent_count += 1

    # Gentle 1-2px anti-aliased edge feathering + halo decontamination
    border_ring: list[tuple[int, int]] = []
    for y in range(1, h - 1):
        row_off = y * w
        for x in range(1, w - 1):
            if bg[row_off + x]:
                continue
            if (
                bg[row_off + x - 1]
                or bg[row_off + x + 1]
                or bg[(y - 1) * w + x]
                or bg[(y + 1) * w + x]
            ):
                border_ring.append((x, y))

    for x, y in border_ring:
        r, g, b, a = px[x, y]
        lum = (r + g + b) / 3.0
        sat = max(r, g, b) - min(r, g, b)
        if lum >= 205 and sat <= 28:
            # Smoothly feather bright edge fringe toward transparent
            t = max(0.0, min(1.0, (242.0 - lum) / 42.0))
            new_a = int(round(a * t))
            # Slight white-halo decontamination on semi-transparent boundary pixels
            if new_a > 0 and t < 1.0:
                dr = max(0, int((r - 255 * (1.0 - t)) / max(0.25, t)))
                dg = max(0, int((g - 255 * (1.0 - t)) / max(0.25, t)))
                db = max(0, int((b - 255 * (1.0 - t)) / max(0.25, t)))
                px[x, y] = (min(255, dr), min(255, dg), min(255, db), new_a)
            else:
                px[x, y] = (r, g, b, new_a)

    im.save(path, format="PNG", optimize=True)

    # Verify saved image
    check = Image.open(path)
    c_px = check.load()
    corners_ok = all(
        c_px[cx, cy][3] == 0
        for cx, cy in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
    )
    pct = (transparent_count / (w * h)) * 100.0
    if check.mode != "RGBA" or not corners_ok:
        raise RuntimeError(f"Alpha check failed on {path.name}: mode={check.mode}, corners_ok={corners_ok}")

    return f"[{path.stem}] OK | {check.mode} | {w}x{h} | transparent={pct:.1f}% | corner_alpha=0"


def main() -> int:
    for p in OUTFIT_FILES:
        print(remove_white_bg(p), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
