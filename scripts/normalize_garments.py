#!/usr/bin/env python3
"""Auto-trim and normalize RGBA outfit PNGs to 700x1100 (matching PlaneGeometry(1.4, 2.2)).

Enforces AGENT.md:
- Deterministic image processing (Zero Base64, fail-fast exit 1).
- Preserves exact garment aspect ratio (never stretches).
- 1-line summary log per asset.
"""

from __future__ import annotations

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

TARGET_W = 700
TARGET_H = 1100
MAX_W = int(TARGET_W * 0.90)  # 630
MAX_H = int(TARGET_H * 0.90)  # 990


def normalize_garment(path: Path) -> str:
    if not path.exists():
        print(f"[{path.name}] FAIL | Missing file", file=sys.stderr)
        sys.exit(1)

    im = Image.open(path).convert("RGBA")
    mask = im.getchannel("A").point(lambda v: 255 if v > 15 else 0)
    bbox = mask.getbbox()
    if not bbox:
        print(f"[{path.name}] FAIL | Empty alpha bounding box", file=sys.stderr)
        sys.exit(1)

    cropped = im.crop(bbox)
    bw, bh = cropped.size
    scale = min(MAX_W / bw, MAX_H / bh)
    sw = max(1, int(round(bw * scale)))
    sh = max(1, int(round(bh * scale)))

    resized = cropped.resize((sw, sh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (TARGET_W, TARGET_H), (0, 0, 0, 0))
    ox = (TARGET_W - sw) // 2
    oy = (TARGET_H - sh) // 2
    canvas.paste(resized, (ox, oy), resized)
    canvas.save(path, format="PNG", optimize=True)

    fill_h = (sh / TARGET_H) * 100.0
    return f"[{path.stem}] OK | RGBA | {TARGET_W}x{TARGET_H} | tight={bw}x{bh} -> scaled={sw}x{sh} | fill_h={fill_h:.1f}%"


def main() -> int:
    for p in OUTFIT_FILES:
        print(normalize_garment(p), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
