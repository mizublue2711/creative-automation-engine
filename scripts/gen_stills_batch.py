#!/usr/bin/env python3
"""Batch static image & Try-On worker for creative-automation-engine.

Rules enforced (AGENT.md Law 5):
- Zero Base64 or raw binary output to stdout/stderr.
- All input reference images resized to <= 1024px before upload.
- Image creation/editing routed to Hydrogen (fast default) or Neon (fallback);
  NEVER routes scene image creation/editing to Argon.
- Try-On routed to http://localhost:8080/api/tryon with check_images=true & output=gcs.
- Strictly 1 compact log line per asset; errors truncated to <= 300 chars.
- Auto-generates out/contact_sheet_stills.png (width <= 1024px).
"""

from __future__ import annotations

import argparse
import io
import json
import os
import sys
import time
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.lib.guardrails import log_result, resize_ref_image, retry_with_breaker

STORYBOARD_PATH = ROOT / "configs/videos/storyboard_master_ep1.json"
STATE_PATH = ROOT / "STATE.json"
CONTACT_SHEET_PATH = ROOT / "out/contact_sheet_stills.png"

PROJECT_ID = os.environ.get("GCP_PROJECT_ID", "")
VERTEX_LOCATION = os.environ.get("VERTEX_IMAGE_LOCATION", "global")
# Hard-locked to Hydrogen (Argon removed)
IMAGE_MODEL = "hydrogen"
IMAGE_MODEL_DEFAULT = "gemini-nano-banana-2.1"
TRYON_BASE_URL = os.environ.get("GENMEDIA_STUDIO_URL", "http://localhost:8080")
MAX_INPUT_DIM = 1024
MAX_RETRIES = 3

SAFE_ZONE_RULE = (
    "CRITICAL FRAMING RULE: Vertical 9:16 frame where ALL faces, hands, and key action "
    "sit cleanly inside the center 1:1 square safe zone. Photorealistic, zero text, zero UI graphics."
)

ROOM_WIDE_PROMPT = (
    "Vertical 9:16 wide-angle interior photograph (24mm lens, camera pulled far back inside the bedroom) "
    "strictly preserving the exact aesthetic, cozy holiday winter mood, warm lighting, and furnishings "
    "from the reference room image, completely EMPTY with NO people. Keep the exact landmarks arranged "
    "cleanly from left to right in the background: the neatly made bed with cream linens on the mid-left, "
    "the multi-pane window with gentle snowfall in the center-back, and the warm illuminated Christmas "
    "evergreen tree on the mid-right. Expand the open hardwood floor area widely across the entire "
    "lower-center foreground and midground, creating generous standing space for two people inside the "
    "center 1:1 safe zone. Do NOT add any freestanding mirror in the middle of the room. Warm tungsten "
    "light mixed with soft snowy window light, photorealistic, zero people, zero text."
)

FULLBODY_SNAPSHOT_PROMPT = (
    "Direct front-facing FULL-BODY smartphone camera photo of curvy Emma (exact face, natural curvy "
    "proportions from Emma full body.png, hair strictly up in a messy brunette bun—NEVER loose hair) "
    "standing squarely on the clean open hardwood floor in the center of the bedroom from room_wide.jpg "
    "(snowy window center-back, illuminated Christmas tree and cream bed behind her; ZERO freestanding "
    "mirror, ZERO shopping bags, ZERO RETURN box, ZERO rug). CRITICAL FULL-BODY FRAMING (3:4 vertical): "
    "camera positioned far enough back to show Emma COMPLETELY HEAD-TO-TOE — from top of head (10-12% "
    "headroom) ALL THE WAY DOWN to BOTH FEET wearing clean white sneakers flat on the clean hardwood floor "
    "(8-10% visible floor margin below). Wearing oversized grey fleece hoodie tucked/worn over full-length "
    "fitted black/charcoal leggings and clean white sneakers, BOTH HANDS FIRMLY ON HIPS, frowning annoyed "
    "confused face. Natural warm bedroom lighting, photorealistic smartphone texture, zero slimming, zero "
    "filters, zero text."
)

TRYON_SCENARIO = (
    "Strictly preserve 100% of the exact full-body head-to-toe camera distance, room zoom, clean bedroom "
    "background from room_wide.jpg (open hardwood floor, snowy window, Christmas tree), exact hardwood floor "
    "position where her feet stand, headroom above her head, messy brunette bun hairstyle, natural curvy body "
    "proportions, both hands firmly on hips pose, and exact frowning annoyed confused facial expression from "
    "the person image. Zero zoom change, zero cropping of head or feet, zero slimming."
)

TRYON_STYLES = {
    "swap_01": (
        "Full-body head-to-toe bedroom snapshot matching EXACT camera framing, character scale, head height, "
        "messy brunette bun, and foot position on the clean hardwood floor of the person image. Replace hoodie, "
        "leggings, and sneakers completely with the burgundy red satin evening dress and matching dark red heels. "
        "Keep pose & frowning face identical."
    ),
    "swap_02": (
        "Full-body head-to-toe bedroom snapshot matching EXACT camera framing, character scale, head height, "
        "messy brunette bun, and foot position on the clean hardwood floor of the person image. CRITICAL: Replace "
        "hoodie, dark leggings, and sneakers with a LONGLINE tailored cream-and-crimson plaid tweed blazer coat "
        "(extending smoothly past the hips down to upper-mid-thigh to flatteringly drape over and cover the entire "
        "hip and waist area—NOT a short/cropped waist-length jacket), paired with opaque vibrant red "
        "tights/stockings covering the lower legs and glossy red pointed-toe heels. Keep hands-on-hips pose "
        "(hands resting naturally against the sides of the longline blazer) & frowning face identical."
    ),
    "swap_03": (
        "Full-body head-to-toe bedroom snapshot matching EXACT camera framing, character scale, head height, "
        "messy brunette bun, and foot position on the clean hardwood floor of the person image. Replace hoodie, "
        "leggings, and sneakers completely with the lime-green polka dot overcoat ensemble, black bow waist sash, "
        "inner blouse/skirt, and black heels. Keep hands-on-hips pose & frowning face identical."
    ),
    "swap_04": (
        "Full-body head-to-toe bedroom snapshot matching EXACT camera framing, character scale, head height, "
        "messy brunette bun, and foot position on the clean hardwood floor of the person image. Replace hoodie, "
        "leggings, and sneakers completely with the black midnight sequin party mini dress and sleek black party "
        "heels. Keep pose & frowning face identical."
    ),
}

ALIAS_MAP = {
    "room_wide": ["room_wide"],
    "01_emma_hook": ["01_emma_hook"],
    "01_emma": ["01_emma_hook"],
    "02_avery": ["02_avery"],
    "03_snap": ["03_snap"],
    "04_tap": ["04_tap"],
    "05_observing": ["05_observing"],
    "start_frames": [
        "01_emma_hook", "02_avery", "03_snap", "04_tap", "05_observing",
    ],
    "snapshot": ["snapshot"],
    "tryon": ["swap_01", "swap_02", "swap_03", "swap_04"],
    "swap_01": ["swap_01"],
    "swap_02": ["swap_02"],
    "swap_03": ["swap_03"],
    "swap_04": ["swap_04"],
    "contact_sheet": ["contact_sheet"],
    "all": [
        "01_emma_hook", "02_avery", "03_snap", "04_tap", "05_observing",
        "snapshot", "swap_01", "swap_02", "swap_03", "swap_04",
    ],
}


def trunc_err(msg: Any, limit: int = 300) -> str:
    text = " ".join(str(msg).split())
    return text if len(text) <= limit else text[: limit - 3] + "..."


def record_failure_to_state(item_key: str, error_msg: str) -> None:
    """Write FAILED circuit-breaker status to STATE.json (max 3 retries exhausted)."""
    if not STATE_PATH.exists():
        return
    try:
        state = json.loads(STATE_PATH.read_text(encoding="utf-8"))
        ms = (
            state.setdefault("phases", {})
            .setdefault("phase_2_asset_ingestion", {})
            .setdefault("milestones", {})
            .setdefault("task_3_2_image_generation", {})
        )
        ms["status"] = "FAILED"
        ms["failed_item"] = item_key
        ms["attempts"] = MAX_RETRIES
        ms["last_error"] = trunc_err(error_msg, 300)
        STATE_PATH.write_text(json.dumps(state, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    except Exception:
        pass


def fmt_mb(size_bytes: int) -> str:
    return f"{size_bytes / (1024 * 1024):.1f}MB"


def load_resized_jpeg_bytes(path: Path, max_dim: int = MAX_INPUT_DIM) -> bytes:
    from PIL import Image

    im = Image.open(path).convert("RGB")
    if max(im.width, im.height) > max_dim:
        im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, format="JPEG", quality=92, optimize=True)
    return buf.getvalue()


def build_jobs(sb: dict) -> dict[str, dict]:
    jobs: dict[str, dict] = {
        "room_wide": {
            "key": "room_wide",
            "kind": "scene",
            "aspect_ratio": "9:16",
            "refs": ["public/raw_ai/Backgrounds/room.jpg"],
            "output": "public/raw_ai/Backgrounds/room_wide.jpg",
            "prompt": ROOM_WIDE_PROMPT,
        }
    }
    avery_wardrobe = sb.get("characters", {}).get("avery", {}).get("wardrobeRule", "")
    if not avery_wardrobe:
        raise ValueError("Missing characters.avery.wardrobeRule in storyboard")
    id_to_key = {
        "ep1_01_emma_hook": "01_emma_hook",
        "ep1_02_avery_enter": "02_avery",
        "ep1_03_bedroom_snap": "03_snap",
        "ep1_04_tap_logo": "04_tap",
        "ep1_05_observing_canvas": "05_observing",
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
        bg = act.get("backgroundPlate")
        if bg and bg.get("startFrameStatus") == "TO_GENERATE":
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
                "prompt": FULLBODY_SNAPSHOT_PROMPT,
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


def run_scene_job(job: dict, model_name: str) -> None:
    from google import genai
    from google.genai import types
    from PIL import Image

    client = genai.Client(vertexai=True, project=PROJECT_ID, location=VERTEX_LOCATION)
    parts: list[Any] = []
    for ref in job["refs"]:
        ref_path = ROOT / ref
        parts.append(f"Reference ({ref_path.name}):")
        parts.append(types.Part.from_bytes(data=resize_ref_image(ref_path, MAX_INPUT_DIM), mime_type="image/jpeg"))
    parts.append(job["prompt"])

    def _call() -> None:
        resp = client.models.generate_content(
            model=model_name,
            contents=parts,
            config=types.GenerateContentConfig(
                response_modalities=["IMAGE"],
                image_config=types.ImageConfig(
                    aspect_ratio=job["aspect_ratio"],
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

        out_path = ROOT / job["output"]
        out_path.parent.mkdir(parents=True, exist_ok=True)
        im = Image.open(io.BytesIO(img_bytes))
        if out_path.suffix.lower() in (".jpg", ".jpeg"):
            im.convert("RGB").save(out_path, format="JPEG", quality=92, optimize=True)
        else:
            im.save(out_path, format="PNG")
        if job["key"] == "04_tap":
            composite_logo_on_04_tap(out_path, ROOT / "public/brand/magic swap logo.jpeg")
            im = Image.open(out_path)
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
    )


def composite_logo_on_04_tap(img_path: Path, logo_path: Path) -> None:
    """Composite the exact MagicSwap brand logo onto the dark smartphone screen in 04_tap."""
    from collections import deque
    from PIL import Image, ImageChops, ImageDraw, ImageFilter

    base = Image.open(img_path).convert("RGBA")
    w, h = base.size

    # Detect dark phone screen via connected-component clustering inside the center 1:1 safe zone
    small_w = 256
    small_h = max(1, int(h * small_w / w))
    small = base.convert("RGB").resize((small_w, small_h), Image.Resampling.BILINEAR)
    px = small.load()

    x0_s, x1_s = int(small_w * 0.18), int(small_w * 0.82)
    y0_s, y1_s = int(small_h * 0.22), int(small_h * 0.76)

    dark_mask = set()
    for yy in range(y0_s, y1_s):
        for xx in range(x0_s, x1_s):
            r, g, b = px[xx, yy]
            if r < 46 and g < 46 and b < 56:
                dark_mask.add((xx, yy))

    visited = set()
    components: list[dict[str, Any]] = []
    for pt in dark_mask:
        if pt in visited:
            continue
        q = deque([pt])
        visited.add(pt)
        xs: list[int] = []
        ys: list[int] = []
        touches_edge = False
        while q:
            cx_p, cy_p = q.popleft()
            xs.append(cx_p)
            ys.append(cy_p)
            if cx_p <= x0_s + 1 or cx_p >= x1_s - 2 or cy_p >= y1_s - 2:
                touches_edge = True
            for nx, ny in ((cx_p + 1, cy_p), (cx_p - 1, cy_p), (cx_p, cy_p + 1), (cx_p, cy_p - 1)):
                if (nx, ny) in dark_mask and (nx, ny) not in visited:
                    visited.add((nx, ny))
                    q.append((nx, ny))
        area = len(xs)
        if area < 300:
            continue
        xs.sort()
        ys.sort()
        comp_w = max(1, xs[-1] - xs[0])
        comp_h = max(1, ys[-1] - ys[0])
        comp_cx = sum(xs) / area
        comp_cy = sum(ys) / area
        aspect = comp_h / comp_w
        # Prefer interior portrait-shaped dark rectangle closest to horizontal center (0.5 * small_w)
        center_dist = abs(comp_cx - small_w * 0.5) / small_w
        portrait_bonus = 1.4 if 1.15 <= aspect <= 2.8 else 0.7
        score = area * portrait_bonus / (1.0 + 4.0 * center_dist)
        components.append({
            "xs": xs,
            "ys": ys,
            "area": area,
            "touches_edge": touches_edge,
            "score": score,
        })

    interior = [c for c in components if not c["touches_edge"]]
    pool = interior if interior else components

    if pool:
        best = max(pool, key=lambda c: c["score"])
        bxs = best["xs"]
        bys = best["ys"]
        lo = int(len(bxs) * 0.15)
        hi = int(len(bxs) * 0.85)
        sx0 = int(bxs[lo] * w / small_w)
        sx1 = int(bxs[hi] * w / small_w)
        sy0 = int(bys[lo] * h / small_h)
        sy1 = int(bys[hi] * h / small_h)
        # Estimate full screen width from tight component bounds for clean logo scaling
        full_scr_w = max(120, int((bxs[-1] - bxs[0]) * w / small_w))
        scr_h = max(160, sy1 - sy0)
        cx = (sx0 + sx1) // 2
        cy = sy0 + int(scr_h * 0.46)
    else:
        full_scr_w = int(w * 0.36)
        cx = w // 2
        cy = int(h * 0.46)

    logo_size = max(110, min(int(full_scr_w * 0.48), int(w * 0.22)))
    logo_rgb = Image.open(logo_path).convert("RGB").resize((logo_size, logo_size), Image.Resampling.LANCZOS)

    # Convert pure-black logo background to smooth alpha so it blends seamlessly onto the dark glass screen
    logo_rgba = logo_rgb.convert("RGBA")
    lpx = logo_rgba.load()
    for yy in range(logo_size):
        for xx in range(logo_size):
            r, g, b, _ = lpx[xx, yy]
            lum = max(r, g, b)
            if lum <= 14:
                a = 0
            elif lum < 44:
                a = int((lum - 14) / 30.0 * 242)
            else:
                a = 242
            lpx[xx, yy] = (r, g, b, a)

    # Subtle rounded-square mask to guarantee clean edges
    mask = Image.new("L", (logo_size, logo_size), 0)
    mdraw = ImageDraw.Draw(mask)
    radius = max(12, logo_size // 6)
    mdraw.rounded_rectangle([0, 0, logo_size - 1, logo_size - 1], radius=radius, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=1.0))

    # Combine luminance alpha with rounded mask
    r_ch, g_ch, b_ch, a_ch = logo_rgba.split()
    combined_a = ImageChops.multiply(a_ch, mask)
    logo_rgba = Image.merge("RGBA", (r_ch, g_ch, b_ch, combined_a))

    paste_x = max(0, min(w - logo_size, cx - logo_size // 2))
    paste_y = max(0, min(h - logo_size, cy - logo_size // 2))
    base.alpha_composite(logo_rgba, (paste_x, paste_y))
    base.convert("RGB").save(img_path, format="PNG")


def run_tryon_job(job: dict, num_variations: int) -> None:
    import httpx
    from PIL import Image

    person_path = ROOT / job["person"]
    garment_path = ROOT / job["garment"]
    out_path = ROOT / job["output"]
    person_jpg = (person_path.stem + ".jpg", resize_ref_image(person_path, MAX_INPUT_DIM), "image/jpeg")
    garment_jpg = (garment_path.stem + ".jpg", resize_ref_image(garment_path, MAX_INPUT_DIM), "image/jpeg")

    def _call_tryon() -> None:
        variations: dict[int, dict] = {}
        best_index: int | None = None
        with httpx.Client(timeout=httpx.Timeout(300.0, connect=30.0)) as client:
            with client.stream(
                "POST",
                f"{TRYON_BASE_URL}/api/tryon",
                files=[("person_image", person_jpg), ("product_images", garment_jpg)],
                data={
                    "output": "gcs",
                    "check_images": "true",
                    "generate_back": "false",
                    "complete_look": "false",
                    "num_variations": str(num_variations),
                    "aspect_ratio": job["aspect_ratio"],
                    "image_size": "2K",
                    "scenario": TRYON_SCENARIO,
                    "style_guidelines": job["style"],
                },
            ) as resp:
                resp.raise_for_status()
                for line in resp.iter_lines():
                    if not line or not line.startswith("data:"):
                        continue
                    ev = json.loads(line[5:].strip())
                    et = ev.get("type")
                    if et == "variation" and ev.get("media_url"):
                        variations[ev["index"]] = {
                            "status": ev.get("status"),
                            "score": ev.get("score"),
                            "media_url": ev.get("media_url"),
                            "media_uri": ev.get("media_uri"),
                        }
                    elif et == "complete":
                        best_index = ev.get("best_index")
                    elif et == "error":
                        raise RuntimeError(ev.get("message", "tryon error"))

            cands = list(variations.values())
            if not cands:
                raise RuntimeError("no tryon variations returned")
            if best_index is not None and best_index in variations:
                chosen = variations[best_index]
            else:
                cands.sort(key=lambda v: (v.get("status") == "ready", v.get("score") or 0.0), reverse=True)
                chosen = cands[0]
            url = chosen["media_url"]
            if url.startswith("/"):
                url = f"{TRYON_BASE_URL}{url}"
            dl = client.get(url, follow_redirects=True)
            dl.raise_for_status()
            im = Image.open(io.BytesIO(dl.content))
            out_path.parent.mkdir(parents=True, exist_ok=True)
            im.save(out_path, format="PNG")
            log_result(
                job["key"],
                "OK",
                f"tryon(gcs) | score={chosen.get('score')} | {im.width}x{im.height} | {fmt_mb(out_path.stat().st_size)} | {job['output']}",
            )

    retry_with_breaker(
        _call_tryon,
        max_retries=MAX_RETRIES,
        shot_id=job["key"],
        milestone_key="task_3_2_stills_generation",
        state_path=STATE_PATH,
    )


def build_contact_sheet() -> None:
    from PIL import Image, ImageDraw, ImageFont

    row1 = [
        ("1. 01_emma_hook", ROOT / "public/raw_ai/Ep-images/flow_ep1_01_emma_hook.jpg", True),
        ("2. 02_avery", ROOT / "public/raw_ai/Ep-images/flow_ep1_02_avery_enter.png", True),
        ("3. 03_snap", ROOT / "public/raw_ai/Ep-images/flow_ep1_03_bedroom_snap.png", True),
        ("4. 04_tap", ROOT / "public/raw_ai/Ep-images/flow_ep1_04_tap_logo.png", True),
        ("5. 05_observing", ROOT / "public/raw_ai/Ep-images/flow_ep1_05_observing_canvas.png", True),
    ]
    row2 = [
        ("6. base_fullbody", ROOT / "public/flow_plates/emma_bedroom_snapshot.png", False),
        ("7. swap_01", ROOT / "public/flow_plates/emma_swap_01_red_silk.png", False),
        ("8. swap_02", ROOT / "public/flow_plates/emma_swap_02_crimson_tweed.png", False),
        ("9. swap_03", ROOT / "public/flow_plates/emma_swap_03_polka_dot.png", False),
        ("10. swap_04", ROOT / "public/flow_plates/emma_swap_04_sequin.png", False),
    ]

    # Canvas width strictly <= 1024px: 5 * 190 + 6 * 12 = 1022px
    cell_w = 190
    pad = 12
    r1_h = 338   # 9:16
    r2_h = 254   # 3:4
    label_h = 22
    header_h = 34
    canvas_w = pad + 5 * (cell_w + pad)
    canvas_h = header_h + pad + r1_h + label_h + pad + r2_h + label_h + pad

    canvas = Image.new("RGB", (canvas_w, canvas_h), (14, 16, 24))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()
    draw.text((pad, 10), "Stills Contact Sheet (<=1024px) | Row 1: 9:16 w/ 1:1 Safe Zone | Row 2: Full-Body 3:4 (room_wide)", fill=(235, 238, 255), font=font)

    def paste_row(items: list[tuple[str, Path, bool]], y_top: int, target_h: int) -> None:
        for i, (lbl, p, show_safe) in enumerate(items):
            x = pad + i * (cell_w + pad)
            if p.exists():
                im = Image.open(p).convert("RGB").resize((cell_w, target_h), Image.Resampling.LANCZOS)
                canvas.paste(im, (x, y_top))
            else:
                draw.rectangle([x, y_top, x + cell_w, y_top + target_h], fill=(40, 20, 24))
            if show_safe:
                sq_top = y_top + (target_h - cell_w) // 2
                draw.rectangle([x + 1, sq_top, x + cell_w - 1, sq_top + cell_w], outline=(116, 224, 255), width=1)
            draw.rectangle([x, y_top + target_h, x + cell_w, y_top + target_h + label_h], fill=(24, 27, 40))
            draw.text((x + 6, y_top + target_h + 5), lbl, fill=(235, 238, 255), font=font)

    paste_row(row1, header_h + pad, r1_h)
    r2_top = header_h + pad + r1_h + label_h + pad
    paste_row(row2, r2_top, r2_h)

    CONTACT_SHEET_PATH.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(CONTACT_SHEET_PATH, format="PNG", optimize=True)
    print(
        f"[contact_sheet] OK | {canvas.width}x{canvas.height} | "
        f"{fmt_mb(CONTACT_SHEET_PATH.stat().st_size)} | {CONTACT_SHEET_PATH.relative_to(ROOT)}",
        flush=True,
    )


def run_tryon_hydrogen(job: dict, model_name: str) -> None:
    """Direct pixel-locked full-body try-on edit via Hydrogen (avoids /api/tryon blazer-only crop)."""
    scene_job = {
        "key": job["key"],
        "aspect_ratio": job["aspect_ratio"],
        "refs": [job["person"], job["garment"]],
        "output": job["output"],
        "prompt": (
            f"PIXEL-LOCKED FULL-BODY VIRTUAL TRY-ON EDIT. "
            f"Reference 1 ({Path(job['person']).name}) is the BASE PHOTO to preserve 100% pixel-for-pixel "
            f"in camera distance, room zoom, clean bedroom background (room_wide.jpg, open hardwood floor, "
            f"snowy window, Christmas tree), head height, messy brunette bun hairstyle, foot position on the "
            f"hardwood floor, natural curvy body proportions, both hands firmly on hips pose, and exact "
            f"frowning annoyed confused facial expression. "
            f"Reference 2 ({Path(job['garment']).name}) is the COMPLETE TARGET OUTFIT. "
            f"{job['style']} "
            f"CRITICAL: Keep BOTH FEET wearing the new matching heels completely visible standing flat on "
            f"the exact same spot on the clean hardwood floor as Reference 1. Zero zoom change, zero cropping, zero text."
        ),
    }
    run_scene_job(scene_job, model_name)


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
    parser = argparse.ArgumentParser(description="Batch stills & Try-On worker (Zero Base64, <=1024px inputs)")
    parser.add_argument("--only", default="all", help="Comma-separated targets (e.g. 05_observing,snapshot,tryon)")
    parser.add_argument("--image-model", default=IMAGE_MODEL_DEFAULT, help="Vertex image model (Hydrogen default; never auto-switched)")
    parser.add_argument("--num-variations", type=int, default=2, help="Variations per /api/tryon call")
    parser.add_argument("--tryon-mode", choices=["api", "hydrogen"], default="api", help="Try-on backend: api (/api/tryon) or hydrogen (direct pixel-locked edit)")
    parser.add_argument("--dry-run", action="store_true", help="Print plan without calling any API")
    args = parser.parse_args()

    sb = json.loads(STORYBOARD_PATH.read_text(encoding="utf-8"))
    jobs = build_jobs(sb)
    selected = parse_only(args.only)

    if args.dry_run:
        print(f"[DRY-RUN] gen_stills_batch | project={PROJECT_ID} | image_model={args.image_model} | max_retries={MAX_RETRIES} | tryon={TRYON_BASE_URL}/api/tryon")
        for key in selected:
            if key == "contact_sheet":
                print(f"[DRY-RUN] [contact_sheet] -> {CONTACT_SHEET_PATH.relative_to(ROOT)} (width<=1024px)")
                continue
            j = jobs[key]
            if j["kind"] == "scene":
                missing = [r for r in j["refs"] if not (ROOT / r).exists()]
                status = "OK" if not missing else f"MISSING:{missing}"
                print(f"[DRY-RUN] [{key}] READ({len(j['refs'])} refs, <=1024px, {status}) -> Vertex:{args.image_model} ({j['aspect_ratio']}) -> WRITE {j['output']}")
            else:
                p_ok = (ROOT / j["person"]).exists()
                g_ok = (ROOT / j["garment"]).exists()
                print(f"[DRY-RUN] [{key}] READ(person={j['person']}[{'OK' if p_ok else 'PENDING'}], garment={j['garment']}[{'OK' if g_ok else 'MISSING'}], <=1024px) -> POST {TRYON_BASE_URL}/api/tryon (check_images=true, output=gcs) -> WRITE {j['output']}")
        print(f"[DRY-RUN] [contact_sheet] AUTO -> WRITE {CONTACT_SHEET_PATH.relative_to(ROOT)} (10 panels, width<=1024px)")
        return 0

    for key in selected:
        if key == "contact_sheet":
            continue
        j = jobs[key]
        if j["kind"] == "scene":
            run_scene_job(j, args.image_model)
        elif args.tryon_mode == "hydrogen":
            run_tryon_hydrogen(j, args.image_model)
        else:
            run_tryon_job(j, args.num_variations)

    build_contact_sheet()
    return 0


if __name__ == "__main__":
    sys.exit(main())
