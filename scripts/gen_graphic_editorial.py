#!/usr/bin/env python3
"""Isolated Graphic Editorial generator (Vertex AI gemini-nano-banana-2.1 + /api/tryon).

Strict Isolation & Guardrails (AGENT.md Law 5):
- Zero touch on Video assets, configs, or STATE.json milestones.
- Zero negative mole tokens in any prompt, scenario, or style_guidelines.
- Zero Base64 or raw JSON/SSE printed to stdout/stderr.
- All reference images resized to <= 1024px via scripts/lib/guardrails.py.
- Beat B Try-On routed to http://localhost:8080/api/tryon (output=gcs, check_images=true, 2K, 3:4),
  with optional --tryon-mode hydrogen fallback for pixel-locked 2-ref composition.
"""

from __future__ import annotations

import argparse
import io
import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.lib.guardrails import log_result, resize_ref_image, retry_with_breaker

PROJECT_ID = os.environ.get("GCP_PROJECT_ID", "")
VERTEX_LOCATION = os.environ.get("VERTEX_IMAGE_LOCATION", "global")
IMAGE_MODEL_DEFAULT = "gemini-nano-banana-2.1"
TRYON_BASE_URL = os.environ.get("GENMEDIA_STUDIO_URL", "http://localhost:8080").rstrip("/")
CLOUD_RUN_URL = os.environ.get("CLOUD_RUN_URL", "").rstrip("/")
MAX_INPUT_DIM = 1024
MAX_RETRIES = 3

EMMA_PORTRAIT = "public/raw_ai/female_tryon/Emma portrait.png"
EMMA_FULLBODY = "public/raw_ai/female_tryon/Emma full body.png"
CONTACT_SHEET_EDITORIAL = ROOT / "out/graphics/contact_sheet_editorial_6.png"

TRYON_SCENARIO = (
    "Strictly preserve 100% of the exact facial identity from Emma portrait.png, smooth, clear, "
    "even-toned complexion, exact hairstyle, natural curvy US 8-10 proportions, camera distance, "
    "pose, lighting, and festive background from the person image. Zero zoom change, zero cropping, zero text."
)

JOBS: dict[str, dict[str, Any]] = {
    "selfie_base": {
        "key": "selfie_base",
        "kind": "scene",
        "aspect_ratio": "3:4",
        "refs": [EMMA_PORTRAIT, EMMA_FULLBODY],
        "output": "public/raw_ai/graphic_editorial/selfie_base.png",
        "prompt": (
            "Vertical 3:4 candid mirror selfie of the exact 23-year-old curvy mid-size woman from "
            "Emma portrait.png and Emma full body.png (US size 8-10, messy brunette bun, exact facial "
            "identity from Emma portrait.png, smooth, clear, even-toned complexion). She wears an "
            "oversized grey fleece hoodie and dark leggings in a cozy minimalist bedroom with warm "
            "fairy lights, holding a smartphone near chest height with a soft, relaxed, hopeful smile. "
            "Natural indoor lighting, photorealistic editorial photography, zero text, zero UI."
        ),
    },
    "base_01": {
        "key": "base_01",
        "kind": "scene",
        "aspect_ratio": "3:4",
        "refs": [EMMA_PORTRAIT, EMMA_FULLBODY],
        "output": "out/graphics/tmp_base/base_01_deep_red.png",
        "prompt": (
            "Vertical 3:4 luxury holiday editorial portrait of the exact 23-year-old curvy woman from "
            "Emma portrait.png and Emma full body.png (US size 8-10, exact facial identity from "
            "Emma portrait.png, smooth, clear, even-toned complexion, messy brunette updo with soft "
            "face-framing strands). She wears a simple fitted neutral beige tank top, fitted dark "
            "leggings, and simple neutral flats. Upscale Christmas gala cocktail bar at night with "
            "warm golden chandelier bokeh and glowing evergreen tree lights. Three-quarter full-length "
            "stance, shoulders slightly turned, one hand near hip, radiant poised confidence, generous "
            "empty headroom above head. 50mm lens, warm editorial lighting, photorealistic, zero text."
        ),
    },
    "base_02": {
        "key": "base_02",
        "kind": "scene",
        "aspect_ratio": "3:4",
        "refs": [EMMA_PORTRAIT, EMMA_FULLBODY],
        "output": "out/graphics/tmp_base/base_02_crimson_tweed.png",
        "prompt": (
            "Vertical 3:4 editorial lifestyle photo of the exact 23-year-old curvy woman from "
            "Emma portrait.png and Emma full body.png (US size 8-10, exact facial identity from "
            "Emma portrait.png, smooth, clear, even-toned complexion, messy brunette bun, warm "
            "confident smile). She wears a simple fitted neutral top, fitted dark leggings, and simple "
            "flats. Sleek high-rise office holiday lounge at night with floor-to-ceiling windows "
            "overlooking blurred city lights. Full-length head-to-toe standing pose near a glass "
            "railing, relaxed upright posture. Warm ambient lighting, photorealistic, zero text."
        ),
    },
    "base_03": {
        "key": "base_03",
        "kind": "scene",
        "aspect_ratio": "3:4",
        "refs": [EMMA_PORTRAIT, EMMA_FULLBODY],
        "output": "out/graphics/tmp_base/base_03_polka_dot.png",
        "prompt": (
            "Vertical 3:4 high-fashion holiday editorial portrait of the exact 23-year-old curvy woman "
            "from Emma portrait.png and Emma full body.png (US size 8-10, exact facial identity from "
            "Emma portrait.png, smooth, clear, even-toned luminous complexion, messy brunette updo with "
            "soft face-framing strands). She wears a simple fitted neutral top, fitted dark leggings, "
            "and simple flats. Setting: a chic, softly lit winter glass-walled penthouse terrace at "
            "night with warm golden fairy lights bokeh and soft festive accents in deep background "
            "(clean neutral tones that flatter her skin, NO brick walls). Pose & Framing: full-length "
            "head-to-toe editorial stance facing almost straight toward the camera with a gentle, "
            "flattering 15-degree angle, one leg stepped lightly forward to elongate the silhouette, "
            "arms relaxed gracefully at her sides (no hand-on-hip hunching), looking straight into the "
            "lens with bright wide-open eyes and a poised, radiant, flattering soft smile. Shot on "
            "50mm f/2.0 portrait lens with soft, clean, beauty-editorial key light illuminating her "
            "face evenly, photorealistic, zero text."
        ),
    },
    "base_04": {
        "key": "base_04",
        "kind": "scene",
        "aspect_ratio": "3:4",
        "refs": [EMMA_PORTRAIT, EMMA_FULLBODY],
        "output": "out/graphics/tmp_base/base_04_g7x_flash.png",
        "prompt": (
            "Vertical 3:4 authentic direct-flash nightlife editorial photo (Canon G7X compact camera "
            "xenon flash aesthetic) of the exact 23-year-old curvy woman from Emma portrait.png and "
            "Emma full body.png (US size 8-10, exact facial identity from Emma portrait.png, smooth, "
            "clear, even-toned complexion, sleek brunette updo). She wears a simple fitted neutral "
            "sleeveless top. Setting: seated gracefully on a plush velvet dining chair at a dimly lit "
            "festive candlelit dinner table with crystal glassware and dark shadowed background so "
            "direct flash pops cleanly. Pose & Expression: clearly SEATED upright with poised luxury "
            "posture, one elbow resting lightly near the table edge and a champagne glass nearby, "
            "shoulders relaxed, looking straight toward the camera with bright wide-open eyes and a "
            "poised, confident closed-mouth smile (soft glamorous expression). Photorealistic, zero text."
        ),
    },
    "outfit_01": {
        "key": "outfit_01",
        "kind": "tryon",
        "aspect_ratio": "3:4",
        "person": "out/graphics/tmp_base/base_01_deep_red.png",
        "garment": "public/raw_ai/outfit-images/outfit_1_burgundy_satin_dress.png",
        "output": "public/raw_ai/graphic_editorial/outfit_01_deep_red.png",
        "style": (
            "Strictly preserve 100% of the woman's exact facial identity, smooth clear even-toned "
            "complexion, messy brunette updo, curvy proportions, three-quarter full-length pose, "
            "generous empty headroom, and upscale Christmas gala cocktail bar background. Replace the "
            "simple neutral outfit completely with the exact burgundy red satin halter neck evening "
            "dress with neck scarf and matching glossy burgundy knee-high boots from the garment image. "
            "Zero cropping, zero text."
        ),
    },
    "outfit_02": {
        "key": "outfit_02",
        "kind": "tryon",
        "aspect_ratio": "3:4",
        "person": "out/graphics/tmp_base/base_02_crimson_tweed.png",
        "garment": "public/raw_ai/outfit-images/outfit_2_crimson_tweed_blazer.png",
        "output": "public/raw_ai/graphic_editorial/outfit_02_crimson_tweed.png",
        "style": (
            "Strictly preserve 100% of the woman's exact facial identity, smooth clear even-toned "
            "complexion, messy brunette bun, curvy proportions, full-length standing pose, and "
            "high-rise office holiday lounge background. Replace the simple neutral outfit completely "
            "with the exact longline tailored cream-and-crimson plaid tweed blazer coat extending past "
            "the hips, opaque crimson-red tights, and glossy red pointed-toe heels from the garment "
            "image. Zero cropping, zero text."
        ),
    },
    "outfit_03": {
        "key": "outfit_03",
        "kind": "tryon",
        "aspect_ratio": "3:4",
        "person": "out/graphics/tmp_base/base_03_polka_dot.png",
        "garment": "public/raw_ai/outfit-images/outfit_3_lime_polka_dot_overcoat.png",
        "output": "public/raw_ai/graphic_editorial/outfit_03_polka_dot.png",
        "style": (
            "Strictly preserve 100% of the woman's exact facial identity, smooth clear luminous "
            "complexion, messy brunette updo with soft face-framing strands, flattering 50mm portrait "
            "proportions, elongated full-length standing pose with arms relaxed at her sides, bright "
            "open eyes, radiant poised smile, and softly lit winter glass-walled penthouse terrace "
            "background. Replace the simple neutral outfit completely with the exact tailored "
            "lime-green black-polka-dot long overcoat worn neatly open, crisp white shirt with "
            "polka-dot tie, black waist-bow shorts, and black heels from the garment image. Zero "
            "cropping, zero text."
        ),
    },
    "outfit_04": {
        "key": "outfit_04",
        "kind": "tryon",
        "aspect_ratio": "3:4",
        "person": "out/graphics/tmp_base/base_04_g7x_flash.png",
        "garment": "public/raw_ai/outfit-images/emma_swap_04_sequin.png",
        "output": "public/raw_ai/graphic_editorial/outfit_04_g7x_flash.png",
        "style": (
            "Strictly preserve 100% of the woman's exact facial identity, smooth clear even-toned "
            "complexion, sleek brunette updo, bright open eyes, poised gentle smile, and graceful "
            "seated posture on the velvet chair at the candlelit dinner table, crystal glassware, and "
            "Canon G7X direct xenon flash lighting. Replace the "
            "simple neutral top completely with the exact shimmering midnight-black sequin "
            "sweetheart-neckline spaghetti-strap party mini dress from the garment image. Zero cropping, zero text."
        ),
    },
    "hair_salon": {
        "key": "hair_salon",
        "kind": "scene",
        "aspect_ratio": "3:4",
        "refs": [
            "public/raw_ai/graphic_editorial/outfit_02_crimson_tweed.png",
            EMMA_PORTRAIT,
        ],
        "output": "public/raw_ai/graphic_editorial/outfit_02_hair_salon.png",
        "prompt": (
            "Vertical 3:4 high-fashion beauty portrait preserving the exact woman, exact facial "
            "identity from Emma portrait.png, smooth, clear, even-toned complexion, upscale evening "
            "lounge background, and exact cream-and-crimson plaid tweed blazer from "
            "outfit_02_crimson_tweed.png. Transform ONLY her hairstyle into voluminous, glossy "
            "chestnut-brown Hollywood waves cascading past her shoulders catching warm studio "
            "highlights. Confident editorial gaze straight at the camera, crisp hair texture, "
            "photorealistic, zero text."
        ),
    },
}

ALIAS_MAP: dict[str, list[str]] = {
    "selfie_base": ["selfie_base"],
    "base_01": ["base_01"],
    "base_02": ["base_02"],
    "base_03": ["base_03"],
    "base_04": ["base_04"],
    "bases": ["base_01", "base_02", "base_03", "base_04"],
    "outfit_01": ["outfit_01"],
    "outfit_02": ["outfit_02"],
    "outfit_03": ["outfit_03"],
    "outfit_04": ["outfit_04"],
    "tryons": ["outfit_01", "outfit_02", "outfit_03", "outfit_04"],
    "hair_salon": ["hair_salon"],
    "contact_sheet": ["contact_sheet"],
    "all": [
        "selfie_base",
        "base_01",
        "base_02",
        "base_03",
        "base_04",
        "outfit_01",
        "outfit_02",
        "outfit_03",
        "outfit_04",
        "hair_salon",
    ],
}


def fmt_mb(size_bytes: int) -> str:
    return f"{size_bytes / (1024 * 1024):.1f}MB"


def run_scene_job(job: dict[str, Any], model_name: str) -> None:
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
        im.save(out_path, format="PNG")
        log_result(
            job["key"],
            "OK",
            f"{model_name} | {im.width}x{im.height} | {fmt_mb(out_path.stat().st_size)} | {job['output']}",
        )

    retry_with_breaker(
        _call,
        max_retries=MAX_RETRIES,
        shot_id=job["key"],
        state_path=None,
    )


def _get_identity_token() -> str:
    """Fetch a fresh Google Cloud identity token without printing or logging it."""
    return subprocess.check_output(["gcloud", "auth", "print-identity-token"], text=True).strip()


def run_tryon_job(job: dict[str, Any], num_variations: int) -> None:
    import httpx
    from PIL import Image

    person_path = ROOT / job["person"]
    garment_path = ROOT / job["garment"]
    out_path = ROOT / job["output"]
    person_jpg = (person_path.stem + ".jpg", resize_ref_image(person_path, MAX_INPUT_DIM), "image/jpeg")
    garment_jpg = (garment_path.stem + ".jpg", resize_ref_image(garment_path, MAX_INPUT_DIM), "image/jpeg")

    def _stream_tryon(client: httpx.Client, base_url: str, headers: dict[str, str]) -> tuple[dict[int, dict[str, Any]], int | None]:
        variations: dict[int, dict[str, Any]] = {}
        best_index: int | None = None
        with client.stream(
            "POST",
            f"{base_url}/api/tryon",
            headers=headers,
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
        return variations, best_index

    def _call_tryon() -> None:
        base_url = TRYON_BASE_URL
        headers: dict[str, str] = {}
        if base_url.startswith("https://"):
            headers["Authorization"] = f"Bearer {_get_identity_token()}"

        with httpx.Client(timeout=httpx.Timeout(300.0, connect=30.0)) as client:
            try:
                variations, best_index = _stream_tryon(client, base_url, headers)
            except httpx.HTTPStatusError as exc:
                if exc.response.status_code == 401 and base_url.startswith("http://localhost"):
                    base_url = CLOUD_RUN_URL
                    headers = {"Authorization": f"Bearer {_get_identity_token()}"}
                    variations, best_index = _stream_tryon(client, base_url, headers)
                else:
                    raise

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
                dl = client.get(f"{base_url}{url}", headers=headers, follow_redirects=True)
            else:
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
        state_path=None,
    )


def run_tryon_hydrogen(job: dict[str, Any], model_name: str) -> None:
    """Pixel-locked fallback using gemini-nano-banana-2.1 (Ref 1 = Beat A base, Ref 2 = garment)."""
    scene_job = {
        "key": job["key"],
        "aspect_ratio": job["aspect_ratio"],
        "refs": [job["person"], job["garment"]],
        "output": job["output"],
        "prompt": (
            "PIXEL-LOCKED VIRTUAL TRY-ON EDIT. "
            f"Reference 1 ({Path(job['person']).name}) is the BASE PHOTO to preserve 100% in camera "
            "distance, framing, background, lighting, pose, exact facial identity, smooth clear "
            "even-toned complexion, hairstyle, and curvy US 8-10 proportions. "
            f"Reference 2 ({Path(job['garment']).name}) is the COMPLETE TARGET OUTFIT. "
            f"{job['style']}"
        ),
    }
    run_scene_job(scene_job, model_name)


def build_editorial_contact_sheet() -> None:
    from PIL import Image, ImageDraw, ImageFont

    panels = [
        ("1. selfie_base", ROOT / "public/raw_ai/graphic_editorial/selfie_base.png"),
        ("2. outfit_01_deep_red", ROOT / "public/raw_ai/graphic_editorial/outfit_01_deep_red.png"),
        ("3. outfit_02_crimson_tweed", ROOT / "public/raw_ai/graphic_editorial/outfit_02_crimson_tweed.png"),
        ("4. outfit_03_polka_dot", ROOT / "public/raw_ai/graphic_editorial/outfit_03_polka_dot.png"),
        ("5. outfit_04_g7x_flash", ROOT / "public/raw_ai/graphic_editorial/outfit_04_g7x_flash.png"),
        ("6. outfit_02_hair_salon", ROOT / "public/raw_ai/graphic_editorial/outfit_02_hair_salon.png"),
    ]

    # Width <= 1024px: 3 * 316 + 4 * 18 = 1020px
    cell_w = 316
    cell_h = 421  # 3:4
    pad = 18
    label_h = 28
    header_h = 42
    canvas_w = pad + 3 * (cell_w + pad)
    canvas_h = header_h + pad + 2 * (cell_h + label_h + pad)

    canvas = Image.new("RGB", (canvas_w, canvas_h), (11, 13, 19))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()
    draw.text(
        (pad, 14),
        "Graphic Editorial Contact Sheet (6x 3:4 | Vertex AI + /api/tryon | Zero Negative Mole Tokens)",
        fill=(243, 183, 85),
        font=font,
    )

    for idx, (lbl, path) in enumerate(panels):
        row = idx // 3
        col = idx % 3
        x = pad + col * (cell_w + pad)
        y = header_h + pad + row * (cell_h + label_h + pad)
        if path.exists():
            im = Image.open(path).convert("RGB").resize((cell_w, cell_h), Image.Resampling.LANCZOS)
            canvas.paste(im, (x, y))
        else:
            draw.rectangle([x, y, x + cell_w, y + cell_h], fill=(45, 20, 24))
        draw.rectangle([x, y + cell_h, x + cell_w, y + cell_h + label_h], fill=(21, 24, 33))
        draw.text((x + 8, y + cell_h + 8), lbl, fill=(235, 238, 255), font=font)

    CONTACT_SHEET_EDITORIAL.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(CONTACT_SHEET_EDITORIAL, format="PNG", optimize=True)
    log_result(
        "contact_sheet_editorial_6",
        "OK",
        f"{canvas.width}x{canvas.height} | {fmt_mb(CONTACT_SHEET_EDITORIAL.stat().st_size)} | {CONTACT_SHEET_EDITORIAL.relative_to(ROOT)}",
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
    parser = argparse.ArgumentParser(description="Isolated Graphic Editorial generator (Vertex AI + /api/tryon)")
    parser.add_argument("--only", default="all", help="Comma-separated targets")
    parser.add_argument("--image-model", default=IMAGE_MODEL_DEFAULT, help="Vertex image model")
    parser.add_argument("--num-variations", type=int, default=2, help="Variations per /api/tryon call")
    parser.add_argument("--tryon-mode", choices=["api", "hydrogen"], default="api", help="Try-on backend")
    parser.add_argument("--dry-run", action="store_true", help="Print plan without calling APIs")
    args = parser.parse_args()

    selected = parse_only(args.only)

    if args.dry_run:
        print(f"[DRY-RUN] gen_graphic_editorial | project={PROJECT_ID} | model={args.image_model} | tryon={TRYON_BASE_URL}/api/tryon")
        for key in selected:
            if key == "contact_sheet":
                print(f"[DRY-RUN] [contact_sheet] -> {CONTACT_SHEET_EDITORIAL.relative_to(ROOT)}")
                continue
            j = JOBS[key]
            if j["kind"] == "scene":
                missing = [r for r in j["refs"] if not (ROOT / r).exists()]
                print(f"[DRY-RUN] [{key}] Vertex:{args.image_model} ({j['aspect_ratio']}) refs={len(j['refs'])} missing={missing} -> {j['output']}")
            else:
                g_ok = (ROOT / j["garment"]).exists()
                print(f"[DRY-RUN] [{key}] mode={args.tryon_mode} person={j['person']} garment={j['garment']}[{'OK' if g_ok else 'MISSING'}] -> {j['output']}")
        return 0

    for key in selected:
        if key == "contact_sheet":
            continue
        j = JOBS[key]
        if j["kind"] == "scene":
            run_scene_job(j, args.image_model)
        elif args.tryon_mode == "hydrogen":
            run_tryon_hydrogen(j, args.image_model)
        else:
            run_tryon_job(j, args.num_variations)

    build_editorial_contact_sheet()
    return 0


if __name__ == "__main__":
    sys.exit(main())
