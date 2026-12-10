#!/usr/bin/env python3
"""Isolated Graphic Option 2 generator ("Free Emma: Unapologetically Curvy" — Patricia Faure Attitude).

Strict Isolation & Guardrails:
- Zero touch on Video track or Graphic Option 1 assets, configs, scripts, or out/graphics/.
- Positive skin lock only ("exact facial identity from Emma portrait.png, smooth, clear, even-toned natural skin texture with authentic warm skin glow").
- Zero Base64 or raw JSON/SSE printed to stdout/stderr.
- All reference images resized to <= 1024px via scripts/lib/guardrails.py.
- Beat B Try-On routed to http://localhost:8080/api/tryon (output=gcs, check_images=true, 2K, 3:4),
  with --tryon-mode hydrogen pixel-locked fallback (Ref 1 = Beat A base, Ref 2 = garment).
"""

from __future__ import annotations

import argparse
import io
import json
import os
import subprocess
import sys
import time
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
MAX_RETRIES = 6
SCENE_PACE_SEC = 18
RETRY_BACKOFF_SEC = 25.0

EMMA_PORTRAIT = "public/raw_ai/female_tryon/Emma portrait.png"
EMMA_FULLBODY = "public/raw_ai/female_tryon/Emma full body.png"
CONTACT_SHEET_RAW = ROOT / "out/graphics_option2/contact_sheet_raw_option2.png"
CONTACT_SHEET_DELIVERABLES = ROOT / "out/graphics_option2/contact_sheet_7_deliverables.png"

SKIN_LOCK = (
    "exact facial identity from Emma portrait.png, smooth, clear, even-toned natural skin texture"
)

TRYON_SCENARIO = (
    f"Strictly preserve 100% of the {SKIN_LOCK}, exact hairstyle, natural curvy US 8-10 "
    "proportions, dramatic low-angle upward camera perspective, softly parted lips, commanding "
    "sultry downward gaze into the low-angle lens, exact sensual hand placements, flash lighting, "
    "and background from the person image. Zero zoom change, zero cropping, zero text."
)

JOBS: dict[str, dict[str, Any]] = {
    "selfie_base_opt2": {
        "key": "selfie_base_opt2",
        "kind": "scene",
        "aspect_ratio": "3:4",
        "refs": [EMMA_PORTRAIT, EMMA_FULLBODY],
        "output": "public/raw_ai/graphic_option2/selfie_base_opt2.png",
        "prompt": (
            "Vertical 3:4 moody mirror selfie of the exact 23-year-old curvy mid-size woman from "
            f"Emma portrait.png and Emma full body.png (US size 8-10, {SKIN_LOCK}, tousled brunette "
            "hair with loose face-framing strands). Wearing an oversized grey fleece hoodie slipped "
            "slightly off one shoulder and fitted dark leggings in a dimly lit bedroom. Low-angle "
            "mirror perspective tilted slightly upward; one hand holds the smartphone low near waist "
            "level while her other hand rests lightly near her collarbone, chin slightly raised, "
            "softly parted lips, sultry commanding eyes looking down at the phone screen/mirror "
            "reflection. Direct flash aesthetic, subtle 35mm grain, zero text."
        ),
    },
    "base_opt2_01": {
        "key": "base_opt2_01",
        "kind": "scene",
        "aspect_ratio": "3:4",
        "refs": [EMMA_PORTRAIT, EMMA_FULLBODY],
        "output": "out/graphics_option2/tmp_base/base_opt2_01_deep_red_staircase.png",
        "prompt": (
            "Vertical 3:4 high-fashion provocative editorial photograph (50mm lens, dramatic "
            "low-angle shot positioned low on the steps looking upward, direct flash with sharp "
            "shadows) of the exact 23-year-old curvy woman from Emma portrait.png and Emma full "
            f"body.png (US size 8-10, {SKIN_LOCK}, voluminous tousled brunette updo with loose "
            "strands). Wearing a simple neutral halter top and leggings. Setting: grand dark marble "
            "staircase at night. Pose & Attitude: lounging powerfully across the marble steps, "
            "leaning back on one arm while her other hand trails sensually along her thigh/hip, one "
            "knee bent upward showcasing commanding posture, chin slightly up, glamorous editorial "
            "evening makeup with sleek black winged eyeliner, defined curled lashes, sculpted "
            "cheekbones, and rich satin-berry lips; sharp, awake, smoldering siren eyes (lifted "
            "outer corners, crisp upper eyelids—alert and magnetic, never sleepy) looking down with "
            "commanding confidence into the low-angle lens, softly parted lips. Leave generous dark "
            "headroom at the top for cover typography. Photorealistic, zero text."
        ),
    },
    "base_opt2_02": {
        "key": "base_opt2_02",
        "kind": "scene",
        "aspect_ratio": "3:4",
        "refs": [EMMA_PORTRAIT, EMMA_FULLBODY],
        "output": "out/graphics_option2/tmp_base/base_opt2_02_crimson_tweed_chair.png",
        "prompt": (
            "Vertical 3:4 power-editorial photograph (50mm lens, strong low-angle shot looking upward "
            "from knee height) of the exact 23-year-old curvy woman from Emma portrait.png and Emma "
            f"full body.png (US size 8-10, {SKIN_LOCK}, glossy wavy brunette hair swept to one side). "
            "Wearing a simple neutral top and leggings. Setting: dark moody executive lounge at "
            "night with warm amber highlights and crisp flash. Pose & Attitude: seated boldly in a "
            "black leather armchair, legs crossed high toward the camera, leaning slightly back with "
            "one hand resting sensually on her upper thigh and the other touching her neck/collarbone, "
            "softly parted lips, intense dominant downward gaze straight into the low-angle lens. "
            "Photorealistic, zero text."
        ),
    },
    "base_opt2_03": {
        "key": "base_opt2_03",
        "kind": "scene",
        "aspect_ratio": "3:4",
        "refs": [EMMA_PORTRAIT, EMMA_FULLBODY],
        "output": "out/graphics_option2/tmp_base/base_opt2_03_deep_red_car.png",
        "prompt": (
            "Vertical 3:4 cinematic nightlife paparazzi-flash portrait (50mm lens, camera positioned "
            "INSIDE the luxury car from the front passenger perspective looking back at a slight "
            "low upward angle toward the rear seat) of the exact 23-year-old curvy woman from Emma "
            f"portrait.png and Emma full body.png (US size 8-10, {SKIN_LOCK}, glamorous "
            "winged-eyeliner evening makeup, tousled brunette waves). Wearing a simple neutral "
            "halter top. Setting: physically seated deep INSIDE the plush black leather backseat of "
            "a luxury sedan at night; all car doors and rear side windows are cleanly CLOSED behind "
            "her (showing blurred city night lights strictly through the rear side window behind "
            "her shoulder—zero open doors, zero floating glass planes between her and the camera). "
            "Pose & Attitude: seated comfortably back against the leather seat cushion, leaning "
            "slightly forward toward the camera inside the cabin, one hand gliding slowly through "
            "her hair near her neck while the other rests naturally on her lap/thigh, softly parted "
            "lips, sharp awake smoldering siren eyes looking down at the camera. Crisp direct flash "
            "illuminating the car interior, photorealistic, zero text."
        ),
    },
    "base_opt2_04": {
        "key": "base_opt2_04",
        "kind": "scene",
        "aspect_ratio": "3:4",
        "refs": [EMMA_PORTRAIT, EMMA_FULLBODY],
        "output": "out/graphics_option2/tmp_base/base_opt2_04_polka_dot_street.png",
        "prompt": (
            "Vertical 3:4 bold street-editorial shot (50mm portrait lens, pronounced low-angle shot "
            "looking upward from street level to elongate her silhouette, crisp late-afternoon "
            "sunlight and sharp shadows) of the exact 23-year-old curvy woman from Emma portrait.png "
            f"and Emma full body.png (US size 8-10, {SKIN_LOCK}, messy brunette updo with loose "
            "strands). Wearing a simple neutral top and dark shorts. Setting: sun-lit European stone "
            "steps outdoors. Pose & Attitude: standing/striding dynamically on an upper step looking "
            "down at the low camera, one hand resting provocatively on the curve of her hip/waist "
            "and the other holding sleek black narrow sunglasses lightly near her jawline, softly "
            "parted lips, dominant confident downward gaze. Full-length head-to-toe framing, "
            "photorealistic, zero text."
        ),
    },
    "base_opt2_05": {
        "key": "base_opt2_05",
        "kind": "scene",
        "aspect_ratio": "3:4",
        "refs": [EMMA_PORTRAIT, EMMA_FULLBODY],
        "output": "out/graphics_option2/tmp_base/base_opt2_05_g7x_afterparty.png",
        "prompt": (
            "Vertical 3:4 raw nightlife direct-flash photo (Canon G7X xenon flash, 50mm slightly "
            "low-angle shot from waist height—above the table surface so her torso and both arms are "
            "clearly visible) of the exact 23-year-old curvy woman from Emma portrait.png and Emma "
            f"full body.png (US size 8-10, {SKIN_LOCK}, sleek messy brunette updo with loose wisps, "
            "glamorous winged-eyeliner evening makeup). Wearing a simple neutral strapless top. "
            "Setting: dimly lit luxury after-party dinner table with crystal champagne glasses and "
            "deep dark shadows behind her. Pose & Anatomy: seated gracefully at the dinner table with "
            "clean natural two-arm anatomy; her right arm rests naturally with her hand holding the "
            "stem of a champagne coupe beside her on the table (never blocking her chest), and her "
            "left arm rests relaxed down along the table edge/her lap. Both shoulders and both arms "
            "are cleanly separated and anatomically natural. Softly parted lips, sharp awake "
            "smoldering siren eyes looking down toward the camera flash. Photorealistic, zero text."
        ),
    },
    "opt2_01": {
        "key": "opt2_01",
        "kind": "tryon",
        "aspect_ratio": "3:4",
        "person": "out/graphics_option2/tmp_base/base_opt2_01_deep_red_staircase.png",
        "garment": "public/raw_ai/outfit-images/outfit_1_burgundy_satin_dress.png",
        "output": "public/raw_ai/graphic_option2/opt2_01_deep_red_staircase.png",
        "style": (
            f"Strictly preserve 100% of the woman's {SKIN_LOCK}, voluminous tousled brunette updo, "
            "curvy US 8-10 proportions, dramatic low-angle upward perspective on the grand dark "
            "marble staircase, lounging posture with one knee bent upward, hand trailing sensually "
            "along her thigh/hip, glamorous winged-eyeliner evening makeup, sharp awake smoldering "
            "siren eyes looking down into the low-angle lens, softly parted lips, direct flash "
            "lighting, and generous dark headroom at the top. Replace the simple neutral outfit "
            "completely with the exact burgundy red satin halter neck evening dress with neck scarf "
            "and matching glossy burgundy knee-high boots from the garment image. Zero cropping, "
            "zero text."
        ),
    },
    "opt2_02": {
        "key": "opt2_02",
        "kind": "tryon",
        "aspect_ratio": "3:4",
        "person": "out/graphics_option2/tmp_base/base_opt2_02_crimson_tweed_chair.png",
        "garment": "public/raw_ai/outfit-images/outfit_2_crimson_tweed_blazer.png",
        "output": "public/raw_ai/graphic_option2/opt2_02_crimson_tweed_chair.png",
        "style": (
            f"Strictly preserve 100% of the woman's {SKIN_LOCK}, glossy wavy brunette hair swept to "
            "one side, curvy US 8-10 proportions, strong low-angle upward shot from knee height in "
            "the black leather armchair, legs crossed high toward the camera, one hand resting "
            "sensually on her upper thigh and the other touching her neck/collarbone, softly parted "
            "lips, intense dominant downward gaze, and dark moody executive lounge lighting. Replace "
            "the simple neutral outfit completely with the exact longline tailored cream-and-crimson "
            "plaid tweed blazer coat extending past the hips, opaque crimson-red tights, and glossy "
            "red pointed-toe heels from the garment image. Zero cropping, zero text."
        ),
    },
    "opt2_03": {
        "key": "opt2_03",
        "kind": "tryon",
        "aspect_ratio": "3:4",
        "person": "out/graphics_option2/tmp_base/base_opt2_03_deep_red_car.png",
        "garment": "public/raw_ai/outfit-images/outfit_1_burgundy_satin_dress.png",
        "output": "public/raw_ai/graphic_option2/opt2_03_deep_red_car.png",
        "style": (
            f"Strictly preserve 100% of the woman's {SKIN_LOCK}, glamorous winged-eyeliner evening "
            "makeup, tousled brunette waves, curvy US 8-10 proportions, camera perspective strictly "
            "INSIDE the luxury car cabin looking toward the closed leather backseat, her seated "
            "posture leaning slightly forward with one hand in her hair and the other on her lap, "
            "softly parted lips, sharp awake smoldering siren eyes, and crisp direct flash. Replace "
            "the simple neutral halter top completely with the exact burgundy red satin halter neck "
            "evening dress with neck scarf from the garment image. Zero cropping, zero text."
        ),
    },
    "opt2_04": {
        "key": "opt2_04",
        "kind": "tryon",
        "aspect_ratio": "3:4",
        "person": "out/graphics_option2/tmp_base/base_opt2_04_polka_dot_street.png",
        "garment": "public/raw_ai/outfit-images/outfit_3_lime_polka_dot_overcoat.png",
        "output": "public/raw_ai/graphic_option2/opt2_04_polka_dot_street.png",
        "style": (
            f"Strictly preserve 100% of the woman's {SKIN_LOCK}, messy brunette updo, curvy US 8-10 "
            "proportions, pronounced street-level low-angle upward shot on sun-lit European stone "
            "steps, full-length head-to-toe framing, one hand resting provocatively on the curve of "
            "her hip/waist and the other holding sleek black narrow sunglasses lightly near her "
            "jawline, softly parted lips, dominant confident downward gaze, and crisp late-afternoon "
            "sunlight. Replace the simple neutral outfit completely with the exact tailored "
            "lime-green black-polka-dot long overcoat flowing lightly open, crisp white shirt with "
            "polka-dot tie, black waist-bow shorts, and black heels from the garment image. Zero "
            "cropping, zero text."
        ),
    },
    "opt2_05": {
        "key": "opt2_05",
        "kind": "tryon",
        "aspect_ratio": "3:4",
        "person": "out/graphics_option2/tmp_base/base_opt2_05_g7x_afterparty.png",
        "garment": "public/raw_ai/outfit-images/emma_swap_04_sequin.png",
        "output": "public/raw_ai/graphic_option2/opt2_05_g7x_afterparty.png",
        "style": (
            "Strictly preserve 100% of the woman's exact facial identity, smooth clear even-toned "
            "natural skin texture, glamorous winged-eyeliner evening makeup, sleek messy brunette "
            "updo, curvy US 8-10 proportions, Canon G7X xenon flash 50mm slightly low-angle shot "
            "above the table surface, clean natural two-arm anatomy (right hand holding the champagne "
            "coupe stem beside her, left arm relaxed on the table/lap—never extra arms or hands), "
            "softly parted lips, and sharp awake smoldering siren eyes. Replace the simple neutral "
            "strapless top completely with the exact shimmering midnight-black sequin "
            "sweetheart-neckline spaghetti-strap party mini dress from the garment image. Zero "
            "cropping, zero text."
        ),
    },
    "opt2_06": {
        "key": "opt2_06",
        "kind": "scene",
        "aspect_ratio": "3:4",
        "refs": [
            "public/raw_ai/graphic_option2/opt2_02_crimson_tweed_chair.png",
            EMMA_PORTRAIT,
        ],
        "output": "public/raw_ai/graphic_option2/opt2_06_hair_salon.png",
        "prompt": (
            "Vertical 3:4 high-fashion rebellious beauty portrait preserving the exact woman, "
            f"{SKIN_LOCK}, low-angle black leather armchair lounge setting, sensual hand placement, "
            "softly parted lips, sultry commanding downward gaze, and exact cream-and-crimson plaid "
            "tweed blazer from opt2_02_crimson_tweed_chair.png. Transform ONLY her hairstyle into "
            "dramatic, voluminous, wind-tousled French-editorial brunette curls cascading past her "
            "shoulders catching warm spotlight highlights. Photorealistic, zero text."
        ),
    },
}

ALIAS_MAP: dict[str, list[str]] = {
    "selfie_base_opt2": ["selfie_base_opt2"],
    "base_opt2_01": ["base_opt2_01"],
    "base_opt2_02": ["base_opt2_02"],
    "base_opt2_03": ["base_opt2_03"],
    "base_opt2_04": ["base_opt2_04"],
    "base_opt2_05": ["base_opt2_05"],
    "bases": ["base_opt2_01", "base_opt2_02", "base_opt2_03", "base_opt2_04", "base_opt2_05"],
    "opt2_01": ["opt2_01"],
    "opt2_02": ["opt2_02"],
    "opt2_03": ["opt2_03"],
    "opt2_04": ["opt2_04"],
    "opt2_05": ["opt2_05"],
    "tryons": ["opt2_01", "opt2_02", "opt2_03", "opt2_04", "opt2_05"],
    "opt2_06": ["opt2_06"],
    "contact_sheet": ["contact_sheet"],
    "deliverables_contact_sheet": ["deliverables_contact_sheet"],
    "all": [
        "selfie_base_opt2",
        "base_opt2_01",
        "base_opt2_02",
        "base_opt2_03",
        "base_opt2_04",
        "base_opt2_05",
        "opt2_01",
        "opt2_02",
        "opt2_03",
        "opt2_04",
        "opt2_05",
        "opt2_06",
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
        backoff_sec=RETRY_BACKOFF_SEC,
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
            f"distance, framing, background, lighting, rebellious editorial pose, {SKIN_LOCK}, "
            "hairstyle, and curvy US 8-10 proportions. "
            f"Reference 2 ({Path(job['garment']).name}) is the COMPLETE TARGET OUTFIT. "
            f"{job['style']}"
        ),
    }
    run_scene_job(scene_job, model_name)


def build_raw_contact_sheet() -> None:
    from PIL import Image, ImageDraw, ImageFont

    panels = [
        ("1. selfie_base_opt2", ROOT / "public/raw_ai/graphic_option2/selfie_base_opt2.png"),
        ("2. opt2_01_staircase", ROOT / "public/raw_ai/graphic_option2/opt2_01_deep_red_staircase.png"),
        ("3. opt2_02_tweed_chair", ROOT / "public/raw_ai/graphic_option2/opt2_02_crimson_tweed_chair.png"),
        ("4. opt2_03_red_car", ROOT / "public/raw_ai/graphic_option2/opt2_03_deep_red_car.png"),
        ("5. opt2_04_polka_street", ROOT / "public/raw_ai/graphic_option2/opt2_04_polka_dot_street.png"),
        ("6. opt2_05_g7x_party", ROOT / "public/raw_ai/graphic_option2/opt2_05_g7x_afterparty.png"),
        ("7. opt2_06_hair_salon", ROOT / "public/raw_ai/graphic_option2/opt2_06_hair_salon.png"),
    ]

    # Width <= 1024px: 4 * 232 + 5 * 16 = 1008px
    cell_w = 232
    cell_h = 309  # 3:4
    pad = 16
    label_h = 26
    header_h = 42
    cols = 4
    rows = 2
    canvas_w = pad + cols * (cell_w + pad)
    canvas_h = header_h + pad + rows * (cell_h + label_h + pad)

    canvas = Image.new("RGB", (canvas_w, canvas_h), (8, 9, 12))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()
    draw.text(
        (pad, 14),
        "Option 2 Raw AI Contact Sheet (7x 3:4 | Patricia Faure Attitude | Clean Skin Lock)",
        fill=(225, 29, 72),
        font=font,
    )

    for idx, (lbl, path) in enumerate(panels):
        row = idx // cols
        col = idx % cols
        x = pad + col * (cell_w + pad)
        y = header_h + pad + row * (cell_h + label_h + pad)
        if path.exists():
            im = Image.open(path).convert("RGB").resize((cell_w, cell_h), Image.Resampling.LANCZOS)
            canvas.paste(im, (x, y))
        else:
            draw.rectangle([x, y, x + cell_w, y + cell_h], fill=(45, 20, 24))
        draw.rectangle([x, y + cell_h, x + cell_w, y + cell_h + label_h], fill=(20, 22, 28))
        draw.text((x + 8, y + cell_h + 7), lbl, fill=(245, 246, 250), font=font)

    CONTACT_SHEET_RAW.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(CONTACT_SHEET_RAW, format="PNG", optimize=True)
    log_result(
        "contact_sheet_raw_option2",
        "OK",
        f"{canvas.width}x{canvas.height} | {fmt_mb(CONTACT_SHEET_RAW.stat().st_size)} | {CONTACT_SHEET_RAW.relative_to(ROOT)}",
    )


def build_deliverables_contact_sheet() -> None:
    from PIL import Image, ImageDraw, ImageFont

    aso_path = ROOT / "out/graphics_option2/aso_product_page_header_3840x1646.png"
    slides = [
        (f"Slide {i}", ROOT / f"out/graphics_option2/ig_carousel_slide_0{i}.png")
        for i in range(1, 7)
    ]

    pad = 18
    header_h = 44
    label_h = 26
    cols = 3
    cell_w = 316
    cell_h = 395  # 4:5 (1080x1350)
    canvas_w = pad + cols * (cell_w + pad)  # 1020px <= 1024px
    aso_w = canvas_w - 2 * pad
    aso_h = int(round(aso_w * (1646 / 3840)))

    canvas_h = header_h + pad + aso_h + label_h + pad + 2 * (cell_h + label_h + pad)
    canvas = Image.new("RGB", (canvas_w, canvas_h), (8, 9, 12))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()
    draw.text(
        (pad, 15),
        "Option 2 Deliverables Contact Sheet (1 ASO Banner + 6 IG Carousel Slides | Patricia Faure)",
        fill=(225, 29, 72),
        font=font,
    )

    y_aso = header_h + pad
    if aso_path.exists():
        im = Image.open(aso_path).convert("RGB").resize((aso_w, aso_h), Image.Resampling.LANCZOS)
        canvas.paste(im, (pad, y_aso))
    else:
        draw.rectangle([pad, y_aso, pad + aso_w, y_aso + aso_h], fill=(45, 20, 24))
    draw.rectangle([pad, y_aso + aso_h, pad + aso_w, y_aso + aso_h + label_h], fill=(20, 22, 28))
    draw.text((pad + 10, y_aso + aso_h + 7), "ASO Header (3840x1646) — Option 2", fill=(245, 246, 250), font=font)

    y_grid = y_aso + aso_h + label_h + pad
    for idx, (lbl, path) in enumerate(slides):
        row = idx // cols
        col = idx % cols
        x = pad + col * (cell_w + pad)
        y = y_grid + row * (cell_h + label_h + pad)
        if path.exists():
            im = Image.open(path).convert("RGB").resize((cell_w, cell_h), Image.Resampling.LANCZOS)
            canvas.paste(im, (x, y))
        else:
            draw.rectangle([x, y, x + cell_w, y + cell_h], fill=(45, 20, 24))
        draw.rectangle([x, y + cell_h, x + cell_w, y + cell_h + label_h], fill=(20, 22, 28))
        draw.text((x + 8, y + cell_h + 7), lbl, fill=(245, 246, 250), font=font)

    CONTACT_SHEET_DELIVERABLES.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(CONTACT_SHEET_DELIVERABLES, format="PNG", optimize=True)
    log_result(
        "contact_sheet_7_deliverables",
        "OK",
        f"{canvas.width}x{canvas.height} | {fmt_mb(CONTACT_SHEET_DELIVERABLES.stat().st_size)} | {CONTACT_SHEET_DELIVERABLES.relative_to(ROOT)}",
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
    parser = argparse.ArgumentParser(description="Isolated Graphic Option 2 generator (Vertex AI + /api/tryon)")
    parser.add_argument("--only", default="all", help="Comma-separated targets")
    parser.add_argument("--image-model", default=IMAGE_MODEL_DEFAULT, help="Vertex image model")
    parser.add_argument("--num-variations", type=int, default=2, help="Variations per /api/tryon call")
    parser.add_argument("--tryon-mode", choices=["api", "hydrogen"], default="api", help="Try-on backend")
    parser.add_argument("--dry-run", action="store_true", help="Print plan without calling APIs")
    args = parser.parse_args()

    selected = parse_only(args.only)

    if args.dry_run:
        print(f"[DRY-RUN] gen_graphic_option2 | project={PROJECT_ID} | model={args.image_model} | tryon={TRYON_BASE_URL}/api/tryon")
        for key in selected:
            if key == "contact_sheet":
                print(f"[DRY-RUN] [contact_sheet] -> {CONTACT_SHEET_RAW.relative_to(ROOT)}")
                continue
            if key == "deliverables_contact_sheet":
                print(f"[DRY-RUN] [deliverables_contact_sheet] -> {CONTACT_SHEET_DELIVERABLES.relative_to(ROOT)}")
                continue
            j = JOBS[key]
            if j["kind"] == "scene":
                missing = [r for r in j["refs"] if not (ROOT / r).exists()]
                print(f"[DRY-RUN] [{key}] Vertex:{args.image_model} ({j['aspect_ratio']}) refs={len(j['refs'])} missing={missing} -> {j['output']}")
            else:
                g_ok = (ROOT / j["garment"]).exists()
                print(f"[DRY-RUN] [{key}] mode={args.tryon_mode} person={j['person']} garment={j['garment']}[{'OK' if g_ok else 'MISSING'}] -> {j['output']}")
        return 0

    ran_deliverables_only = selected == ["deliverables_contact_sheet"]
    for key in selected:
        if key == "contact_sheet":
            build_raw_contact_sheet()
            continue
        if key == "deliverables_contact_sheet":
            build_deliverables_contact_sheet()
            continue
        j = JOBS[key]
        if j["kind"] == "scene":
            run_scene_job(j, args.image_model)
            time.sleep(SCENE_PACE_SEC)
        elif args.tryon_mode == "hydrogen":
            run_tryon_hydrogen(j, args.image_model)
        else:
            run_tryon_job(j, args.num_variations)

    if not ran_deliverables_only and "contact_sheet" not in selected:
        build_raw_contact_sheet()
    return 0


if __name__ == "__main__":
    sys.exit(main())
