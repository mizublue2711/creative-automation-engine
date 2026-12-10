#!/usr/bin/env python3
"""Strictly isolated stills & pixel-locked Hydrogen Try-On worker for Variant 1 (Male — Lucas).

Follows AGENT.md & strict isolation rules:
- Zero edits to any Master (Emma) files, STATE.json, or shared scripts.
- Imports shared guardrails from scripts/lib/guardrails.py.
- Zero Base64 or raw JSON/SSE payloads to stdout/stderr.
- All input reference images resized to <= 1024px before upload.
- Image creation/editing locked to Hydrogen (gemini-nano-banana-2.1).
- Circuit breaker max 3 attempts; isolated state at out/variant1_male/state.json.
- Auto-generates out/variant1_male/contact_sheet_stills.png (width <= 1024px).
"""

from __future__ import annotations

import argparse
from collections import deque
import io
import json
import math
import os
import sys
import time
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.lib.guardrails import log_result, resize_ref_image, retry_with_breaker

STORYBOARD_PATH = ROOT / "configs/videos/storyboard_variant1_male.json"
STATE_PATH = ROOT / "out/variant1_male/state.json"
CONTACT_SHEET_PATH = ROOT / "out/variant1_male/contact_sheet_stills.png"

PROJECT_ID = os.environ.get("GCP_PROJECT_ID", "")
VERTEX_LOCATION = os.environ.get("VERTEX_IMAGE_LOCATION", "global")
IMAGE_MODEL = "hydrogen"
IMAGE_MODEL_DEFAULT = "gemini-nano-banana-2.1"
MAX_INPUT_DIM = 1024
MAX_RETRIES = 3
BACKOFF_SEC = 15.0

GARMENT_W = 700
GARMENT_H = 1100
GARMENT_MAX_W = int(GARMENT_W * 0.90)  # 630
GARMENT_MAX_H = int(GARMENT_H * 0.90)  # 990
MAX_HALO_RIM_PCT = 8.0

SAFE_ZONE_RULE = (
    "CRITICAL FRAMING RULE: Vertical 9:16 frame where ALL faces, hands, and key action "
    "sit cleanly inside the center 1:1 square safe zone. Photorealistic, zero text, zero UI graphics."
)

GARMENT_BASE_PROMPT = (
    "Clean vertical ghost-mannequin studio product flat-lay of a complete menswear outfit on a "
    "PURE SOLID #FFFFFF WHITE seamless studio background. Top/jacket/sweater neatly aligned above "
    "full-length tailored trousers and a matching pair of men's shoes arranged directly below with "
    "clean slight vertical spacing so every outer garment contour connects cleanly to the pure white "
    "background. Generous pure white margins on all four sides. ZERO human model, ZERO visible "
    "mannequin head/neck/hands, ZERO hangers, ZERO props, ZERO cast shadows on the white floor/backdrop, "
    "photorealistic luxury e-commerce studio lighting and fabric detail, zero text."
)

GARMENT_JOBS: dict[str, dict[str, str]] = {
    "outfit_1": {
        "key": "outfit_1",
        "output": "public/raw_ai/variant1_male/outfits/outfit_1_velvet_tuxedo.png",
        "label": "1. outfit_1_tuxedo",
        "prompt": (
            f"{GARMENT_BASE_PROMPT} Outfit: Midnight black-navy velvet tuxedo jacket with sleek black satin "
            "peak lapels layered over a crisp white formal dress shirt and a neat black satin bow tie, paired "
            "with tailored black tuxedo trousers and polished glossy black leather Oxford dress shoes."
        ),
    },
    "outfit_2": {
        "key": "outfit_2",
        "output": "public/raw_ai/variant1_male/outfits/outfit_2_camel_overcoat.png",
        "label": "2. outfit_2_overcoat",
        "prompt": (
            f"{GARMENT_BASE_PROMPT} Outfit: Tailored warm camel cashmere wool overcoat worn cleanly open over "
            "a fine cream ribbed knit turtleneck sweater, paired with tailored dark charcoal wool trousers and "
            "rich dark brown leather Chelsea boots."
        ),
    },
    "outfit_3": {
        "key": "outfit_3",
        "output": "public/raw_ai/variant1_male/outfits/outfit_3_emerald_blazer.png",
        "label": "3. outfit_3_emerald",
        "prompt": (
            f"{GARMENT_BASE_PROMPT} Outfit: Rich deep emerald-green satin statement blazer with sleek lapels "
            "layered over a minimalist matte black crewneck inner top, paired with slim tailored black trousers "
            "and sleek black leather penny loafers."
        ),
    },
    "outfit_4": {
        "key": "outfit_4",
        "output": "public/raw_ai/variant1_male/outfits/outfit_4_festive_knit.png",
        "label": "4. outfit_4_knit",
        "prompt": (
            f"{GARMENT_BASE_PROMPT} Outfit: Smart casual holiday chunky-gauge festive knit crewneck sweater in "
            "rich deep burgundy-wine with subtle winter cable-knit texture, paired with tailored dark navy "
            "chinos and clean casual dark brown leather lace-up boots."
        ),
    },
}

TRYON_STYLES: dict[str, str] = {
    "swap_01": (
        "Full-body head-to-toe bedroom snapshot matching EXACT camera framing, character scale, head height, "
        "short neat dark brown hair, light stubble, and foot position on the clean hardwood floor of Reference 1. "
        "Replace the grey crewneck sweatshirt, dark jeans, and white sneakers completely with the Midnight Velvet "
        "Tuxedo jacket, crisp white formal dress shirt, neat black satin bow tie, tailored black tuxedo trousers, "
        "and glossy black leather Oxford dress shoes from Reference 2. Keep arms-at-sides pose and facial "
        "expression identical."
    ),
    "swap_02": (
        "Full-body head-to-toe bedroom snapshot matching EXACT camera framing, character scale, head height, "
        "short neat dark brown hair, light stubble, and foot position on the clean hardwood floor of Reference 1. "
        "Replace the grey crewneck sweatshirt, dark jeans, and white sneakers completely with the tailored warm "
        "camel cashmere overcoat worn open over the fine cream turtleneck sweater, tailored dark charcoal trousers, "
        "and brown leather Chelsea boots from Reference 2. Keep arms-at-sides pose and facial expression identical."
    ),
    "swap_03": (
        "Full-body head-to-toe bedroom snapshot matching EXACT camera framing, character scale, head height, "
        "short neat dark brown hair, light stubble, and foot position on the clean hardwood floor of Reference 1. "
        "Replace the grey crewneck sweatshirt, dark jeans, and white sneakers completely with the rich deep "
        "emerald-green satin statement blazer over the matte black crewneck top, slim black tailored trousers, "
        "and sleek black leather penny loafers from Reference 2. Keep arms-at-sides pose and facial expression identical."
    ),
    "swap_04": (
        "Full-body head-to-toe bedroom snapshot matching EXACT camera framing, character scale, head height, "
        "short neat dark brown hair, light stubble, and foot position on the clean hardwood floor of Reference 1. "
        "Replace the grey crewneck sweatshirt, dark jeans, and white sneakers completely with the smart casual "
        "festive burgundy cable-knit crewneck sweater, dark navy tailored chinos, and dark brown leather casual "
        "boots from Reference 2. Keep arms-at-sides pose and facial expression identical."
    ),
}

ALIAS_MAP: dict[str, list[str]] = {
    "garments": ["outfit_1", "outfit_2", "outfit_3", "outfit_4"],
    "outfit_1": ["outfit_1"],
    "outfit_2": ["outfit_2"],
    "outfit_3": ["outfit_3"],
    "outfit_4": ["outfit_4"],
    "snapshot": ["snapshot"],
    "tryon": ["swap_01", "swap_02", "swap_03", "swap_04"],
    "swap_01": ["swap_01"],
    "swap_02": ["swap_02"],
    "swap_03": ["swap_03"],
    "swap_04": ["swap_04"],
    "start_frames": ["v1_01", "v1_02", "v1_05"],
    "v1_01": ["v1_01"],
    "v1_02": ["v1_02"],
    "v1_05": ["v1_05"],
    "contact_sheet": ["contact_sheet"],
    "all": [
        "outfit_1",
        "outfit_2",
        "outfit_3",
        "outfit_4",
        "snapshot",
        "swap_01",
        "swap_02",
        "swap_03",
        "swap_04",
        "v1_01",
        "v1_02",
        "v1_05",
    ],
}


def fmt_mb(size_bytes: int) -> str:
    return f"{size_bytes / (1024 * 1024):.1f}MB"


def init_isolated_state() -> None:
    """Create isolated out/variant1_male/state.json if missing (never touches root STATE.json)."""
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    if STATE_PATH.exists():
        return
    initial = {
        "project": "creative-automation-engine",
        "track": "variant1_male",
        "isolated": True,
        "phases": {
            "phase_2_asset_ingestion": {
                "milestones": {
                    "task_3_2_stills_generation": {
                        "status": "PENDING",
                    }
                }
            }
        },
        "assets": {},
    }
    STATE_PATH.write_text(json.dumps(initial, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def record_asset_done(key: str, rel_output: str, width: int, height: int, **extra: Any) -> None:
    """Record a completed isolated asset into out/variant1_male/state.json."""
    init_isolated_state()
    state = json.loads(STATE_PATH.read_text(encoding="utf-8"))
    assets = state.setdefault("assets", {})
    entry: dict[str, Any] = {
        "status": "DONE",
        "path": rel_output,
        "resolution": f"{width}x{height}",
    }
    entry.update(extra)
    assets[key] = entry
    ms = (
        state.setdefault("phases", {})
        .setdefault("phase_2_asset_ingestion", {})
        .setdefault("milestones", {})
        .setdefault("task_3_2_stills_generation", {})
    )
    ms["status"] = "DONE"
    ms["last_shot"] = key
    ms.pop("last_error", None)
    STATE_PATH.write_text(json.dumps(state, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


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
    l_val, a_val, b_val = srgb_to_lab(r, g, b)
    dl = 100.0 - l_val
    return math.sqrt(dl * dl + a_val * a_val + b_val * b_val)


def is_outer_studio_bg(r: int, g: int, b: int, a: int) -> bool:
    if a <= 15:
        return True
    rgb_dist = math.sqrt((255 - r) ** 2 + (255 - g) ** 2 + (255 - b) ** 2)
    sat = max(r, g, b) - min(r, g, b)
    if rgb_dist <= 30.0 and sat <= 24:
        return True
    return lab_dist_to_white(r, g, b) <= 9.5 and sat <= 24


def cleanup_normalize_and_audit_garment(img_bytes: bytes, out_path: Path) -> tuple[float, int, int]:
    """Border-seeded Lab+RGB alpha cleanup, 700x1100 normalization (white-RGB transparent), and audit."""
    from PIL import Image

    im = Image.open(io.BytesIO(img_bytes)).convert("RGBA")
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

    # 4-corner + outer perimeter flood-fill ONLY (preserves interior white shirt / cream turtleneck)
    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    # Clear pure-white enclosed gaps in the lower 35% (between trouser legs / shoes; no white footwear)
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

    for y in range(h):
        row_off = y * w
        for x in range(w):
            if bg[row_off + x]:
                px[x, y] = (255, 255, 255, 0)

    # 2-pass 1-2px edge alpha de-fringe + color decontamination against white studio fringe
    for radius in (1, 2):
        ring: list[tuple[int, int]] = []
        for y in range(1, h - 1):
            row_off = y * w
            for x in range(1, w - 1):
                if bg[row_off + x] or px[x, y][3] == 0:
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
                    px[x, y] = (255, 255, 255, 0) if new_a == 0 else (r, g, b, new_a)

    # Auto-trim & normalize onto 700x1100 RGBA canvas with white-RGB transparent pixels
    # so guardrails.resize_ref_image().convert("RGB") produces a crisp white studio background
    mask = im.getchannel("A").point(lambda v: 255 if v > 15 else 0)
    bbox = mask.getbbox()
    if not bbox:
        raise RuntimeError(f"{out_path.name}: empty alpha bounding box")

    cropped = im.crop(bbox)
    bw, bh = cropped.size
    scale = min(GARMENT_MAX_W / bw, GARMENT_MAX_H / bh)
    sw = max(1, int(round(bw * scale)))
    sh = max(1, int(round(bh * scale)))

    resized = cropped.resize((sw, sh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (GARMENT_W, GARMENT_H), (255, 255, 255, 0))
    canvas.paste(resized, ((GARMENT_W - sw) // 2, (GARMENT_H - sh) // 2), resized)

    cpx = canvas.load()
    for yy in range(GARMENT_H):
        for xx in range(GARMENT_W):
            if cpx[xx, yy][3] == 0:
                cpx[xx, yy] = (255, 255, 255, 0)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_path, format="PNG", optimize=True)

    # Strict alpha audit on saved PNG
    chk = Image.open(out_path)
    if chk.mode != "RGBA" or chk.size != (GARMENT_W, GARMENT_H):
        raise RuntimeError(f"{out_path.name}: expected RGBA {GARMENT_W}x{GARMENT_H}, got {chk.mode} {chk.size}")

    apx = chk.load()
    border_non_zero = 0
    for xx in range(GARMENT_W):
        if apx[xx, 0][3] != 0:
            border_non_zero += 1
        if apx[xx, GARMENT_H - 1][3] != 0:
            border_non_zero += 1
    for yy in range(GARMENT_H):
        if apx[0, yy][3] != 0:
            border_non_zero += 1
        if apx[GARMENT_W - 1, yy][3] != 0:
            border_non_zero += 1
    if border_non_zero > 0:
        raise RuntimeError(f"{out_path.name}: {border_non_zero} non-transparent outer border pixel(s)")

    rim_total = 0
    rim_halo = 0
    for yy in range(3, GARMENT_H - 3):
        for xx in range(3, GARMENT_W - 3):
            r, g, b, a = apx[xx, yy]
            if a < 180:
                continue
            near_trans = False
            for dy in (-3, -1, 1, 3):
                for dx in (-3, -1, 1, 3):
                    if apx[xx + dx, yy + dy][3] <= 15:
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
        raise RuntimeError(f"{out_path.name}: empty garment rim")
    halo_pct = (rim_halo / rim_total) * 100.0
    if halo_pct > MAX_HALO_RIM_PCT:
        raise RuntimeError(f"{out_path.name}: white halo rim ratio {halo_pct:.1f}% > {MAX_HALO_RIM_PCT:.1f}%")

    return halo_pct, GARMENT_W, GARMENT_H


def build_jobs(sb: dict[str, Any]) -> dict[str, dict[str, Any]]:
    jobs: dict[str, dict[str, Any]] = {}

    for gkey, ginfo in GARMENT_JOBS.items():
        jobs[gkey] = {
            "key": gkey,
            "kind": "garment",
            "aspect_ratio": "3:4",
            "refs": [],
            "output": ginfo["output"],
            "prompt": ginfo["prompt"],
        }

    avery_wardrobe = sb.get("characters", {}).get("avery", {}).get("wardrobeRule", "")
    if not avery_wardrobe:
        raise ValueError("Missing characters.avery.wardrobeRule in storyboard_variant1_male.json")

    id_to_key = {
        "v1_01_lucas_hook": "v1_01",
        "v1_02_avery_enter": "v1_02",
        "v1_05_observing_canvas": "v1_05",
    }

    for act in sb.get("acts", []):
        for shot in act.get("shots", []):
            if shot.get("startFrameStatus") == "TO_GENERATE":
                key = id_to_key[shot["shotId"]]
                jobs[key] = {
                    "key": key,
                    "kind": "scene",
                    "aspect_ratio": "9:16",
                    "refs": shot["refs"],
                    "output": shot["startFramePath"],
                    "prompt": f"{shot['imagePrompt']} {SAFE_ZONE_RULE}",
                }
        for bg in act.get("backgroundPlates", []):
            if bg.get("startFrameStatus") == "TO_GENERATE":
                key = id_to_key[bg["shotId"]]
                jobs[key] = {
                    "key": key,
                    "kind": "scene",
                    "aspect_ratio": "9:16",
                    "refs": bg["refs"],
                    "output": bg["startFramePath"],
                    "prompt": f"{bg['imagePrompt']} {SAFE_ZONE_RULE}",
                }
        sp = act.get("stillsPipeline")
        if sp:
            bs = sp["baseSnapshot"]
            jobs["snapshot"] = {
                "key": "snapshot",
                "kind": "scene",
                "aspect_ratio": "3:4",
                "refs": bs["refs"],
                "output": bs["outputPath"],
                "prompt": bs["imagePrompt"],
            }
            for swap in sp.get("swaps", []):
                skey = f"swap_0{swap['cycleIndex'] + 1}"
                jobs[skey] = {
                    "key": skey,
                    "kind": "tryon",
                    "aspect_ratio": "3:4",
                    "person": bs["outputPath"],
                    "garment": swap["garmentRef"],
                    "output": swap["outputPath"],
                    "style": TRYON_STYLES[skey],
                }
    return jobs


def _generate_hydrogen_image_bytes(
    *,
    model_name: str,
    aspect_ratio: str,
    refs: list[str],
    prompt: str,
) -> bytes:
    from google import genai
    from google.genai import types

    client = genai.Client(vertexai=True, project=PROJECT_ID, location=VERTEX_LOCATION)
    parts: list[Any] = []
    for ref in refs:
        ref_path = ROOT / ref
        parts.append(f"Reference ({ref_path.name}):")
        parts.append(types.Part.from_bytes(data=resize_ref_image(ref_path, MAX_INPUT_DIM), mime_type="image/jpeg"))
    parts.append(prompt)

    resp = client.models.generate_content(
        model=model_name,
        contents=parts,
        config=types.GenerateContentConfig(
            response_modalities=["IMAGE"],
            image_config=types.ImageConfig(
                aspect_ratio=aspect_ratio,
                image_size="2K",
                output_mime_type="image/png",
            ),
            temperature=0.35,
        ),
    )
    img_bytes = None
    for cand in resp.candidates or []:
        for part in cand.content.parts or []:
            if part.inline_data and part.inline_data.data:
                img_bytes = part.inline_data.data
                break
        if img_bytes:
            break
    if not img_bytes:
        raise RuntimeError("empty image response")
    return img_bytes


def run_garment_job(job: dict[str, Any], model_name: str) -> None:
    out_path = ROOT / job["output"]

    def _call() -> None:
        img_bytes = _generate_hydrogen_image_bytes(
            model_name=model_name,
            aspect_ratio=job["aspect_ratio"],
            refs=[],
            prompt=job["prompt"],
        )
        halo_pct, w, h = cleanup_normalize_and_audit_garment(img_bytes, out_path)
        record_asset_done(job["key"], job["output"], w, h, rim_halo_pct=round(halo_pct, 2))
        log_result(
            job["key"],
            "OK",
            f"{IMAGE_MODEL}({model_name}) | RGBA {w}x{h} | rim_halo={halo_pct:.1f}% | {fmt_mb(out_path.stat().st_size)} | {job['output']}",
        )

    retry_with_breaker(
        _call,
        max_retries=MAX_RETRIES,
        shot_id=job["key"],
        milestone_key="task_3_2_stills_generation",
        state_path=STATE_PATH,
        backoff_sec=BACKOFF_SEC,
    )


def run_scene_job(job: dict[str, Any], model_name: str) -> None:
    from PIL import Image

    out_path = ROOT / job["output"]

    def _call() -> None:
        img_bytes = _generate_hydrogen_image_bytes(
            model_name=model_name,
            aspect_ratio=job["aspect_ratio"],
            refs=job["refs"],
            prompt=job["prompt"],
        )
        out_path.parent.mkdir(parents=True, exist_ok=True)
        im = Image.open(io.BytesIO(img_bytes))
        if out_path.suffix.lower() in (".jpg", ".jpeg"):
            im.convert("RGB").save(out_path, format="JPEG", quality=92, optimize=True)
        else:
            im.save(out_path, format="PNG")
        record_asset_done(job["key"], job["output"], im.width, im.height)
        log_result(
            job["key"],
            "OK",
            f"{IMAGE_MODEL}({model_name}) | {im.width}x{im.height} | {fmt_mb(out_path.stat().st_size)} | {job['output']}",
        )

    retry_with_breaker(
        _call,
        max_retries=MAX_RETRIES,
        shot_id=job["key"],
        milestone_key="task_3_2_stills_generation",
        state_path=STATE_PATH,
        backoff_sec=BACKOFF_SEC,
    )


def run_tryon_hydrogen(job: dict[str, Any], model_name: str) -> None:
    """Emma's exact pixel-locked full-body virtual try-on edit via Hydrogen."""
    person_name = Path(job["person"]).name
    garment_name = Path(job["garment"]).name
    scene_job = {
        "key": job["key"],
        "aspect_ratio": job["aspect_ratio"],
        "refs": [job["person"], job["garment"]],
        "output": job["output"],
        "prompt": (
            f"PIXEL-LOCKED FULL-BODY VIRTUAL TRY-ON EDIT. "
            f"Reference 1 ({person_name}) is the BASE PHOTO to preserve 100% pixel-for-pixel "
            f"in camera distance, room zoom, clean bedroom background (room_wide.jpg: white door on left, "
            f"snowy window center-back, cream bed and Christmas tree on right, open hardwood floor), "
            f"head height, short neat dark brown hair, light stubble beard, exact face, lean athletic build, "
            f"natural arms-at-sides pose, foot position on the hardwood floor, and slightly frustrated/confused "
            f"facial expression. "
            f"Reference 2 ({garment_name}) is the COMPLETE TARGET MENSWEAR OUTFIT. "
            f"{job['style']} "
            f"CRITICAL: Keep BOTH FEET wearing the new matching footwear from Reference 2 completely visible "
            f"standing flat on the exact same spot on the clean hardwood floor as Reference 1. "
            f"Zero zoom change, zero cropping of head or feet, zero text."
        ),
    }
    run_scene_job(scene_job, model_name)


def build_contact_sheet() -> None:
    from PIL import Image, ImageDraw, ImageFont

    row1 = [
        ("1. v1_01_hook", ROOT / "public/flow_plates/variant1_male/v1_01_lucas_hook.png", True),
        ("2. v1_02_avery", ROOT / "public/flow_plates/variant1_male/v1_02_avery_enter.png", True),
        ("3. 04_tap (MASTER)", ROOT / "public/raw_ai/Ep-images/flow_ep1_04_tap_logo.png", True),
        ("4. v1_05_observing", ROOT / "public/flow_plates/variant1_male/v1_05_observing_canvas.png", True),
    ]
    row2 = [
        ("5. lucas_base", ROOT / "public/flow_plates/variant1_male/lucas_bedroom_snapshot.png", False),
        ("6. swap_01_tux", ROOT / "public/flow_plates/variant1_male/lucas_swap_01_velvet_tuxedo.png", False),
        ("7. swap_02_coat", ROOT / "public/flow_plates/variant1_male/lucas_swap_02_camel_overcoat.png", False),
        ("8. swap_03_emerald", ROOT / "public/flow_plates/variant1_male/lucas_swap_03_emerald_blazer.png", False),
        ("9. swap_04_knit", ROOT / "public/flow_plates/variant1_male/lucas_swap_04_festive_knit.png", False),
    ]
    row3 = [
        (g["label"], ROOT / g["output"], False)
        for g in GARMENT_JOBS.values()
    ]

    # Canvas width strictly <= 1024px: 5 * 190 + 6 * 12 = 1022px
    cell_w = 190
    pad = 12
    r1_h = 338   # 9:16
    r2_h = 254   # 3:4
    r3_h = 298   # 700:1100
    label_h = 22
    header_h = 34
    canvas_w = pad + 5 * (cell_w + pad)
    canvas_h = (
        header_h
        + pad + r1_h + label_h
        + pad + r2_h + label_h
        + pad + r3_h + label_h
        + pad
    )

    canvas = Image.new("RGB", (canvas_w, canvas_h), (14, 16, 24))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()
    draw.text(
        (pad, 10),
        "Variant 1 (Lucas) Stills QA (<=1024px) | Row 1: 9:16 w/ 1:1 Safe Zone | Row 2: 3:4 Pixel-Lock | Row 3: 700x1100 Alpha",
        fill=(235, 238, 255),
        font=font,
    )

    def paste_row(items: list[tuple[str, Path, bool]], y_top: int, target_h: int, alpha_dark: bool = False) -> None:
        for i, (lbl, p, show_safe) in enumerate(items):
            x = pad + i * (cell_w + pad)
            if p.exists():
                if alpha_dark:
                    bg_box = Image.new("RGB", (cell_w, target_h), (11, 13, 19))
                    im = Image.open(p).convert("RGBA").resize((cell_w, target_h), Image.Resampling.LANCZOS)
                    bg_box.paste(im, (0, 0), im)
                    canvas.paste(bg_box, (x, y_top))
                    draw.rectangle([x, y_top, x + cell_w - 1, y_top + target_h - 1], outline=(83, 34, 255), width=1)
                else:
                    im = Image.open(p).convert("RGB").resize((cell_w, target_h), Image.Resampling.LANCZOS)
                    canvas.paste(im, (x, y_top))
            else:
                draw.rectangle([x, y_top, x + cell_w, y_top + target_h], fill=(40, 20, 24))
            if show_safe:
                sq_top = y_top + (target_h - cell_w) // 2
                draw.rectangle([x + 1, sq_top, x + cell_w - 1, sq_top + cell_w], outline=(116, 224, 255), width=1)
            draw.rectangle([x, y_top + target_h, x + cell_w, y_top + target_h + label_h], fill=(24, 27, 40))
            draw.text((x + 6, y_top + target_h + 5), lbl, fill=(235, 238, 255), font=font)

    r1_top = header_h + pad
    r2_top = r1_top + r1_h + label_h + pad
    r3_top = r2_top + r2_h + label_h + pad
    paste_row(row1, r1_top, r1_h, alpha_dark=False)
    paste_row(row2, r2_top, r2_h, alpha_dark=False)
    paste_row(row3, r3_top, r3_h, alpha_dark=True)

    CONTACT_SHEET_PATH.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(CONTACT_SHEET_PATH, format="PNG", optimize=True)
    log_result(
        "contact_sheet",
        "OK",
        f"{canvas.width}x{canvas.height} | {fmt_mb(CONTACT_SHEET_PATH.stat().st_size)} | {CONTACT_SHEET_PATH.relative_to(ROOT)}",
    )


def parse_only(raw: str) -> list[str]:
    selected: list[str] = []
    for token in (t.strip() for t in raw.split(",") if t.strip()):
        if token not in ALIAS_MAP:
            raise ValueError(f"Unknown --only target '{token}'. Valid: {', '.join(ALIAS_MAP.keys())}")
        for item in ALIAS_MAP[token]:
            if item not in selected:
                selected.append(item)
    return selected


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Isolated Variant 1 (Lucas) stills & Hydrogen Try-On worker (Zero Base64, <=1024px inputs)"
    )
    parser.add_argument("--only", default="all", help="Comma-separated targets (e.g. garments,snapshot,tryon,start_frames)")
    parser.add_argument("--image-model", default=IMAGE_MODEL_DEFAULT, help="Vertex image model (Hydrogen default)")
    parser.add_argument("--cooldown-sec", type=float, default=15.0, help="Seconds to wait between sequential Hydrogen API calls")
    parser.add_argument("--dry-run", action="store_true", help="Print plan without calling any API or writing state")
    args = parser.parse_args()

    sb = json.loads(STORYBOARD_PATH.read_text(encoding="utf-8"))
    jobs = build_jobs(sb)
    selected = parse_only(args.only)

    if args.dry_run:
        print(
            f"[DRY-RUN] variant1_male/gen_lucas_stills | project={PROJECT_ID} | "
            f"image_model={args.image_model} | max_retries={MAX_RETRIES} | isolated_state={STATE_PATH.relative_to(ROOT)}"
        )
        for key in selected:
            if key == "contact_sheet":
                print(f"[DRY-RUN] [contact_sheet] -> {CONTACT_SHEET_PATH.relative_to(ROOT)} (width<=1024px)")
                continue
            j = jobs[key]
            if j["kind"] == "garment":
                print(
                    f"[DRY-RUN] [{key}] Vertex:{args.image_model} ({j['aspect_ratio']}) -> "
                    f"AlphaBFS+700x1100 -> WRITE {j['output']}"
                )
            elif j["kind"] == "scene":
                missing = [
                    r for r in j["refs"]
                    if not (ROOT / r).exists() and r != "public/flow_plates/variant1_male/v1_01_lucas_hook.png"
                ]
                pending = [
                    r for r in j["refs"]
                    if not (ROOT / r).exists() and r == "public/flow_plates/variant1_male/v1_01_lucas_hook.png"
                ]
                status = "OK" if not missing and not pending else (f"PENDING:{pending}" if pending else f"MISSING:{missing}")
                print(
                    f"[DRY-RUN] [{key}] READ({len(j['refs'])} refs, <=1024px, {status}) -> "
                    f"Vertex:{args.image_model} ({j['aspect_ratio']}) -> WRITE {j['output']}"
                )
            else:
                p_ok = (ROOT / j["person"]).exists()
                g_ok = (ROOT / j["garment"]).exists()
                print(
                    f"[DRY-RUN] [{key}] READ(person={j['person']}[{'OK' if p_ok else 'PENDING'}], "
                    f"garment={j['garment']}[{'OK' if g_ok else 'PENDING'}], <=1024px) -> "
                    f"Vertex:{args.image_model} (Hydrogen pixel-locked 3:4) -> WRITE {j['output']}"
                )
        print(f"[DRY-RUN] [contact_sheet] AUTO -> WRITE {CONTACT_SHEET_PATH.relative_to(ROOT)} (13 panels, width<=1024px)")
        return 0

    init_isolated_state()

    api_call_idx = 0
    for key in selected:
        if key == "contact_sheet":
            continue
        if api_call_idx > 0 and args.cooldown_sec > 0:
            time.sleep(args.cooldown_sec)
        j = jobs[key]
        if j["kind"] == "garment":
            run_garment_job(j, args.image_model)
        elif j["kind"] == "scene":
            run_scene_job(j, args.image_model)
        else:
            run_tryon_hydrogen(j, args.image_model)
        api_call_idx += 1

    build_contact_sheet()
    return 0


if __name__ == "__main__":
    sys.exit(main())
