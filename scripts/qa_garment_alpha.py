#!/usr/bin/env python3
"""Garment RGBA background cleanup, Lab/RGB edge de-fringe, and strict alpha edge audit.

Enforces AGENT.md:
- Deterministic image processing (Zero Base64, fail-fast exit 1).
- 4-corner seeded flood-fill with CIE Lab + RGB distance (never naive global thresholding).
- Supports --track (master, variant1_male, all) with strictly isolated output proof sheets.
- Supports --audit-only for Gate 1 CI validation and --allow-missing for partial runs.
"""

from __future__ import annotations

import argparse
from collections import deque
import math
from pathlib import Path
import sys
from typing import Any
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent

TRACK_CONFIG: dict[str, dict[str, Any]] = {
    "master": {
        "files": [
            ROOT / "public/raw_ai/outfit-images/outfit_1_burgundy_satin_dress.png",
            ROOT / "public/raw_ai/outfit-images/outfit_2_crimson_tweed_blazer.png",
            ROOT / "public/raw_ai/outfit-images/outfit_3_lime_polka_dot_overcoat.png",
            ROOT / "public/raw_ai/outfit-images/outfit_4_midnight_sequin_dress.png",
        ],
        "proof_path": ROOT / "out/qa_garment_alpha_check.png",
    },
    "variant1_male": {
        "files": [
            ROOT / "public/raw_ai/variant1_male/outfits/outfit_1_velvet_tuxedo.png",
            ROOT / "public/raw_ai/variant1_male/outfits/outfit_2_camel_overcoat.png",
            ROOT / "public/raw_ai/variant1_male/outfits/outfit_3_emerald_blazer.png",
            ROOT / "public/raw_ai/variant1_male/outfits/outfit_4_festive_knit.png",
        ],
        "proof_path": ROOT / "out/variant1_male/qa_garment_alpha_check.png",
    },
}

OUTFIT_FILES: list[Path] = TRACK_CONFIG["master"]["files"]
PROOF_PATH: Path = TRACK_CONFIG["master"]["proof_path"]

TARGET_W = 700
TARGET_H = 1100
MAX_W = int(TARGET_W * 0.90)
MAX_H = int(TARGET_H * 0.90)
MAX_HALO_RIM_PCT = 8.0


def srgb_to_lab(r: int, g: int, b: int) -> tuple[float, float, float]:
    def lin(c: int) -> float:
        x = c / 255.0
        return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4

    rl, gl, bl = lin(r), lin(g), lin(b)
    x = (rl * 0.4124 + gl * 0.3576 + bl * 0.1805) / 0.95047
    y = (rl * 0.2126 + gl * 0.7152 + bl * 0.0722) / 1.00000
    z = (rl * 0.0193 + gl * 0.1192 + bl * 0.9505) / 1.08883

    def f(t: float) -> float:
        return t ** (1.0 / 3.0) if t > 0.008856 else 7.787 * t + 16.0 / 116.0

    fx, fy, fz = f(x), f(y), f(z)
    return 116.0 * fy - 16.0, 500.0 * (fx - fy), 200.0 * (fy - fz)


def lab_dist_to_white(r: int, g: int, b: int) -> float:
    l, a, bb = srgb_to_lab(r, g, b)
    dl = 100.0 - l
    return math.sqrt(dl * dl + a * a + bb * bb)


def is_outer_studio_bg(r: int, g: int, b: int, a: int) -> bool:
    if a <= 15:
        return True
    rgb_dist = math.sqrt((255 - r) ** 2 + (255 - g) ** 2 + (255 - b) ** 2)
    sat = max(r, g, b) - min(r, g, b)
    if rgb_dist <= 30.0 and sat <= 24:
        return True
    return lab_dist_to_white(r, g, b) <= 9.5 and sat <= 24


def cleanup_and_normalize(path: Path, track: str = "master") -> None:
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    px = im.load()

    bg = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def try_seed(x: int, y: int) -> None:
        idx = y * w + x
        if bg[idx]:
            return
        r, g, b, a = px[x, y]
        if is_outer_studio_bg(r, g, b, a):
            bg[idx] = 1
            q.append((x, y))

    # 4-corner + border flood-fill
    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    # Extra enclosed studio-hole seeds scoped strictly by track
    if track == "master":
        if "outfit_1_" in path.name:
            for y in range(h):
                for x in range(w):
                    r, g, b, a = px[x, y]
                    if a > 15 and r >= 235 and g >= 235 and b >= 235 and (max(r, g, b) - min(r, g, b)) <= 18:
                        try_seed(x, y)
        elif "outfit_2_" in path.name:
            for y in range(int(h * 0.72), h):
                for x in range(w):
                    r, g, b, a = px[x, y]
                    if a > 15 and r >= 235 and g >= 235 and b >= 235 and (max(r, g, b) - min(r, g, b)) <= 18:
                        try_seed(x, y)
    elif track == "variant1_male":
        # Preserve torso white dress shirt & cream turtleneck; clear only lower-35% trouser/shoe gaps
        for y in range(int(h * 0.65), h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a > 15 and r >= 245 and g >= 245 and b >= 245 and (max(r, g, b) - min(r, g, b)) <= 10:
                    try_seed(x, y)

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

    transparent_rgb = (255, 255, 255, 0) if track == "variant1_male" else None
    for y in range(h):
        row_off = y * w
        for x in range(w):
            if bg[row_off + x]:
                if transparent_rgb is not None:
                    px[x, y] = transparent_rgb
                else:
                    r, g, b, _ = px[x, y]
                    px[x, y] = (r, g, b, 0)

    # 1-2px edge alpha de-fringe + color decontamination against white studio fringe
    for radius in (1, 2):
        ring: list[tuple[int, int]] = []
        for y in range(1, h - 1):
            row_off = y * w
            for x in range(1, w - 1):
                if bg[row_off + x]:
                    continue
                if px[x, y][3] == 0:
                    continue
                if (
                    px[x - 1, y][3] <= 15
                    or px[x + 1, y][3] <= 15
                    or px[x, y - 1][3] <= 15
                    or px[x, y + 1][3] <= 15
                ):
                    ring.append((x, y))

        for x, y in ring:
            r, g, b, a = px[x, y]
            lum = (r + g + b) / 3.0
            sat = max(r, g, b) - min(r, g, b)
            threshold = 212.0 if radius == 1 else 228.0
            if lum >= threshold and sat <= 24:
                t = max(0.0, min(1.0, (244.0 - lum) / 40.0))
                new_a = int(round(a * t))
                if new_a > 0 and t < 1.0:
                    dr = max(0, int((r - 255.0 * (1.0 - t)) / max(0.28, t)))
                    dg = max(0, int((g - 255.0 * (1.0 - t)) / max(0.28, t)))
                    db = max(0, int((b - 255.0 * (1.0 - t)) / max(0.28, t)))
                    px[x, y] = (min(255, dr), min(255, dg), min(255, db), new_a)
                else:
                    if new_a == 0 and transparent_rgb is not None:
                        px[x, y] = transparent_rgb
                    else:
                        px[x, y] = (r, g, b, new_a)

    # Auto-trim & normalize onto 700x1100 RGBA canvas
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
    canvas_bg = (255, 255, 255, 0) if track == "variant1_male" else (0, 0, 0, 0)
    canvas = Image.new("RGBA", (TARGET_W, TARGET_H), canvas_bg)
    canvas.paste(resized, ((TARGET_W - sw) // 2, (TARGET_H - sh) // 2), resized)

    if track == "variant1_male":
        cpx = canvas.load()
        for yy in range(TARGET_H):
            for xx in range(TARGET_W):
                if cpx[xx, yy][3] == 0:
                    cpx[xx, yy] = (255, 255, 255, 0)

    canvas.save(path, format="PNG", optimize=True)


def audit_garment(path: Path, allow_missing: bool = False) -> tuple[str, float | None, str]:
    if not path.exists():
        if allow_missing:
            return "PENDING", None, f"[{path.stem}] PENDING | missing | {path.relative_to(ROOT)}"
        raise FileNotFoundError(f"Missing garment asset: {path}")

    im = Image.open(path)
    if im.mode != "RGBA" or im.size != (TARGET_W, TARGET_H):
        raise AssertionError(
            f"{path.name}: expected RGBA {TARGET_W}x{TARGET_H}, got {im.mode} {im.size}"
        )

    w, h = im.size
    px = im.load()

    # 1. Verify full outer 1px border transparency
    border_non_zero = 0
    for x in range(w):
        if px[x, 0][3] != 0:
            border_non_zero += 1
        if px[x, h - 1][3] != 0:
            border_non_zero += 1
    for y in range(h):
        if px[0, y][3] != 0:
            border_non_zero += 1
        if px[w - 1, y][3] != 0:
            border_non_zero += 1
    if border_non_zero > 0:
        raise AssertionError(f"{path.name}: {border_non_zero} non-transparent outer border pixel(s)")

    # 2. Scan 3px rim around garment for bright low-saturation white halo pixels
    rim_total = 0
    rim_halo = 0
    for y in range(3, h - 3):
        for x in range(3, w - 3):
            r, g, b, a = px[x, y]
            if a < 180:
                continue
            near_trans = False
            for dy in (-3, -1, 1, 3):
                for dx in (-3, -1, 1, 3):
                    if px[x + dx, y + dy][3] <= 15:
                        near_trans = True
                        break
                if near_trans:
                    break
            if not near_trans:
                continue
            rim_total += 1
            sat = max(r, g, b) - min(r, g, b)
            if r >= 242 and g >= 242 and b >= 242 and sat <= 14:
                rim_halo += 1

    if rim_total == 0:
        raise AssertionError(f"{path.name}: empty garment rim")

    halo_pct = (rim_halo / rim_total) * 100.0
    if halo_pct > MAX_HALO_RIM_PCT:
        raise AssertionError(
            f"{path.name}: white halo rim ratio {halo_pct:.1f}% > {MAX_HALO_RIM_PCT:.1f}%"
        )

    return "PASS", halo_pct, f"[{path.stem}] PASS | {im.mode} | {w}x{h} | rim_halo={halo_pct:.1f}% | border_alpha=0"


def build_proof_sheet(files: list[Path], proof_path: Path, track: str = "master") -> None:
    cols = len(files)
    tw, th = 224, 352
    pad = 16
    header_h = 34
    cw = cols * tw + (cols + 1) * pad
    ch = header_h + th + pad * 2

    canvas = Image.new("RGB", (cw, ch), (11, 13, 19))
    draw = ImageDraw.Draw(canvas)

    for idx, p in enumerate(files):
        x = pad + idx * (tw + pad)
        y = header_h + pad
        if p.exists():
            im = Image.open(p).convert("RGBA").resize((tw, th), Image.Resampling.LANCZOS)
            draw.rectangle([x - 1, y - 1, x + tw + 1, y + th + 1], outline=(83, 34, 255))
            canvas.paste(im, (x, y), im)
            draw.text((x + 6, 12), f"outfit_{idx + 1} (#0B0D13)", fill=(255, 230, 0))
        else:
            draw.rectangle([x - 1, y - 1, x + tw + 1, y + th + 1], outline=(90, 96, 120))
            draw.text((x + 6, 12), f"outfit_{idx + 1} (PENDING)", fill=(160, 170, 195))
            draw.text((x + tw // 2 - 24, y + th // 2 - 6), "PENDING", fill=(160, 170, 195))

    proof_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(proof_path, format="PNG", optimize=True)
    print(f"[{proof_path.stem}] OK | {track} | {canvas.width}x{canvas.height} | {proof_path.relative_to(ROOT)}", flush=True)


def run_files(
    files: list[Path],
    proof_path: Path,
    label: str,
    *,
    audit_only: bool,
    allow_missing: bool,
) -> None:
    if not audit_only:
        for p in files:
            if not p.exists():
                if allow_missing:
                    continue
                raise FileNotFoundError(f"Missing garment asset: {p}")
            cleanup_and_normalize(p, track=label)

    for p in files:
        _, _, line = audit_garment(p, allow_missing=allow_missing)
        print(line, flush=True)

    if label != "master" or not audit_only:
        build_proof_sheet(files, proof_path, track=label)


def run_track(track: str, *, audit_only: bool, allow_missing: bool) -> None:
    cfg = TRACK_CONFIG[track]
    run_files(
        cfg["files"],
        cfg["proof_path"],
        track,
        audit_only=audit_only,
        allow_missing=allow_missing,
    )


def resolve_dynamic_files(input_dir: Path) -> list[Path]:
    if not input_dir.exists():
        raise FileNotFoundError(f"Input directory not found: {input_dir}")
    files = sorted(input_dir.glob("*.png"))
    if not files:
        raise FileNotFoundError(f"No PNG garment files found in {input_dir}")
    return files


def main() -> int:
    parser = argparse.ArgumentParser(description="Garment RGBA background cleanup and alpha edge audit")
    parser.add_argument(
        "--track",
        choices=["master", "variant1_male", "all"],
        default="master",
        help="Preset asset track to clean/audit (default: master)",
    )
    parser.add_argument("--brand", default="", help="Target brand ID under brands/<brand_id>/assets/")
    parser.add_argument("--input-dir", default="", help="Custom directory of PNG garment files to clean/audit")
    parser.add_argument("--proof-out", default="", help="Custom output path for proof sheet PNG")
    parser.add_argument("--audit-only", action="store_true", help="Run alpha audit without modifying PNGs")
    parser.add_argument(
        "--allow-missing",
        action="store_true",
        help="Mark missing garment files as PENDING instead of failing fast",
    )
    args = parser.parse_args()

    try:
        if args.input_dir:
            in_dir = Path(args.input_dir).expanduser()
            if not in_dir.is_absolute():
                in_dir = ROOT / in_dir
            files = resolve_dynamic_files(in_dir)
            proof_out = Path(args.proof_out) if args.proof_out else ROOT / "out/qa_garment_alpha_check.png"
            if not proof_out.is_absolute():
                proof_out = ROOT / proof_out
            run_files(files, proof_out, args.brand or "custom", audit_only=args.audit_only, allow_missing=args.allow_missing)
        elif args.brand:
            garments_dir = ROOT / "brands" / args.brand / "assets/garments"
            if not garments_dir.exists():
                garments_dir = ROOT / "brands" / args.brand / "assets"
            files = resolve_dynamic_files(garments_dir)
            proof_out = (
                Path(args.proof_out)
                if args.proof_out
                else ROOT / "out" / args.brand / "qa_garment_alpha_check.png"
            )
            if not proof_out.is_absolute():
                proof_out = ROOT / proof_out
            run_files(files, proof_out, args.brand, audit_only=args.audit_only, allow_missing=args.allow_missing)
        else:
            tracks = ["master", "variant1_male"] if args.track == "all" else [args.track]
            for track in tracks:
                run_track(track, audit_only=args.audit_only, allow_missing=args.allow_missing)
    except Exception as exc:
        print(f"❌ [QA GARMENT ALPHA FAIL] {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
