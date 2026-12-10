#!/usr/bin/env python3
"""Strictly isolated Shot 01 (Return Bags Hook) generator for Variant 2 (variant2_return_hook).

Enforces AGENT.md & strict isolation rules:
- Zero edits to Master files, STATE.json, or shared scripts.
- Imports shared guardrails (log_result, record_state_status, resize_ref_image, retry_with_breaker, trunc_err)
  from scripts/lib/guardrails.py.
- Zero Base64 or raw JSON/SSE payloads to stdout/stderr.
- All input reference images resized to <= 1024px before upload.
- Start Frame locked to Hydrogen (gemini-nano-banana-2.1, 9:16).
- Veo clip generated sequentially (4s, 9:16, native spoken audio) using isolated GCS paths.
- Circuit breaker max 3 attempts; isolated state at out/variant2_return_hook/state.json.
- Extracts QA strip to out/variant2_return_hook/qa_v2_hook_check.png (width <= 1024px).
"""

from __future__ import annotations

import argparse
import io
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.lib.guardrails import (
    log_result,
    record_state_status,
    resize_ref_image,
    retry_with_breaker,
    trunc_err,
)

SHOT_ID = "v2_01_return_hook"

REF_ROOM_WIDE = ROOT / "public/raw_ai/Backgrounds/room_wide.jpg"
REF_EMMA_FULLBODY = ROOT / "public/raw_ai/female_tryon/Emma full body.png"

OUT_DIR = ROOT / "public/flow_plates/variant2_return_hook"
START_FRAME_PATH = OUT_DIR / "v2_01_return_hook.jpg"
VEO_VIDEO_PATH = OUT_DIR / "flow_v2_01_return_hook.mp4"

QA_DIR = ROOT / "out/variant2_return_hook"
STATE_PATH = QA_DIR / "state.json"
QA_SHEET_PATH = QA_DIR / "qa_v2_hook_check.png"

PROJECT_ID = os.environ.get("GCP_PROJECT_ID", "")
VERTEX_IMAGE_LOCATION = os.environ.get("VERTEX_IMAGE_LOCATION", "global")
VERTEX_VEO_LOCATION = os.environ.get("VERTEX_VEO_LOCATION", "us-central1")
IMAGE_MODEL_DEFAULT = "gemini-nano-banana-2.1"
VEO_MODEL_DEFAULT = os.environ.get("GENMEDIA_VEO_MODEL", "veo-3.1-generate-001")
GCS_BUCKET = os.environ.get("MEDIA_BUCKET", "")

MAX_INPUT_DIM = 1024
MAX_RETRIES = 3

START_FRAME_PROMPT = (
    "Vertical 9:16 candid handheld smartphone photograph in the exact cozy winter bedroom from "
    "room_wide.jpg (multi-pane window with gentle snowfall in the center-back, neatly made cream bed "
    "mid-left, warm illuminated Christmas tree mid-right, open hardwood floor in the foreground) so "
    "cutting directly to the next bedroom shot feels seamless. "
    "CRITICAL FRAMING RULE: Keep curvy Emma's face, upper body, hands, the wrinkled dress, and the "
    "open return shipping bag cleanly inside the center 1:1 square safe zone (1080x1080) with generous "
    "margin from the top and bottom edges. "
    "SUBJECT & ACTION: Curvy Emma (exact face, natural curvy proportions from Emma full body.png, "
    "messy brunette bun, wearing an oversized grey fleece hoodie and black leggings) sits cross-legged "
    "on the hardwood floor surrounded by 5 to 6 crumpled online shopping bags and open cardboard parcel "
    "boxes. Directly in front of her on the floor is an open brown kraft shipping bag/box with a bold, "
    "crisp, clearly readable black printed 'RETURN' shipping label facing the camera. She holds up a "
    "mismatched wrinkled holiday dress with both hands and looks toward the camera with an exhausted, "
    "annoyed frown. "
    "AESTHETIC: Authentic natural UGC smartphone texture, warm indoor tungsten bedroom lighting mixed "
    "with soft snowy window light, realistic skin texture, zero beauty filters, zero slimming, zero UI "
    "overlays, zero watermarks."
)

VIDEO_PROMPT = (
    "Locked-off static tripod smartphone camera, anchored to the start frame. Cozy bedroom. "
    "Emma sighs with relatable frustration as she stuffs the wrinkled dress into the open bag "
    "clearly labeled 'RETURN', pushes the return bag aside, and speaks naturally to the camera "
    "with clear lip-sync from 0.3s to 3.4s: 'Returning fourteen dresses because none fit right!' "
    "Warm indoor tungsten lighting, single natural female voice, crisp spoken audio."
)


def fmt_mb(size_bytes: int) -> str:
    return f"{size_bytes / (1024 * 1024):.1f}MB"


def ensure_state_file() -> None:
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    if not STATE_PATH.exists():
        initial = {
            "variant": "variant2_return_hook",
            "shotId": SHOT_ID,
            "phases": {
                "phase_2_asset_ingestion": {
                    "milestones": {
                        "v2_01_start_frame": {"status": "PENDING"},
                        "v2_01_veo_clip": {"status": "PENDING"},
                        "v2_01_qa_sheet": {"status": "PENDING"},
                    }
                }
            },
        }
        STATE_PATH.write_text(json.dumps(initial, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def generate_start_frame(image_model: str) -> None:
    from google import genai
    from google.genai import types
    from PIL import Image

    for ref in (REF_ROOM_WIDE, REF_EMMA_FULLBODY):
        if not ref.exists():
            raise FileNotFoundError(f"Missing read-only reference: {ref.relative_to(ROOT)}")

    client = genai.Client(vertexai=True, project=PROJECT_ID, location=VERTEX_IMAGE_LOCATION)
    parts: list[Any] = [
        f"Reference 1 ({REF_ROOM_WIDE.name} — exact bedroom layout, snowy window, cream bed, Christmas tree, hardwood floor):",
        types.Part.from_bytes(data=resize_ref_image(REF_ROOM_WIDE, MAX_INPUT_DIM), mime_type="image/jpeg"),
        f"Reference 2 ({REF_EMMA_FULLBODY.name} — exact face, messy brunette bun, natural curvy proportions, grey hoodie, black leggings):",
        types.Part.from_bytes(data=resize_ref_image(REF_EMMA_FULLBODY, MAX_INPUT_DIM), mime_type="image/jpeg"),
        START_FRAME_PROMPT,
    ]

    def _call() -> None:
        resp = client.models.generate_content(
            model=image_model,
            contents=parts,
            config=types.GenerateContentConfig(
                response_modalities=["IMAGE"],
                image_config=types.ImageConfig(
                    aspect_ratio="9:16",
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
            raise RuntimeError("Hydrogen returned empty image response")

        START_FRAME_PATH.parent.mkdir(parents=True, exist_ok=True)
        im = Image.open(io.BytesIO(img_bytes)).convert("RGB")
        im.save(START_FRAME_PATH, format="JPEG", quality=92, optimize=True)
        record_state_status(STATE_PATH, "v2_01_start_frame", "DONE", shot_id=SHOT_ID)
        log_result(
            f"{SHOT_ID}:still",
            "OK",
            f"hydrogen({image_model}) | {im.width}x{im.height} | {fmt_mb(START_FRAME_PATH.stat().st_size)} | {START_FRAME_PATH.relative_to(ROOT)}",
        )

    retry_with_breaker(
        _call,
        max_retries=MAX_RETRIES,
        shot_id=f"{SHOT_ID}:still",
        milestone_key="v2_01_start_frame",
        state_path=STATE_PATH,
        backoff_sec=5.0,
    )


def ffprobe_clip(path: Path) -> tuple[float, int, int, bool]:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "stream=codec_type,width,height:format=duration",
            "-of",
            "json",
            str(path),
        ],
        text=True,
    )
    info = json.loads(out)
    streams = info.get("streams") or []
    w = 0
    h = 0
    has_audio = False
    for st in streams:
        if st.get("codec_type") == "video" and w == 0:
            w = int(st.get("width") or 0)
            h = int(st.get("height") or 0)
        elif st.get("codec_type") == "audio":
            has_audio = True
    dur = float((info.get("format") or {}).get("duration") or 0.0)
    return dur, w, h, has_audio


def upload_to_gcs(local_path: Path, blob_name: str) -> str:
    from google.cloud import storage

    client = storage.Client(project=PROJECT_ID)
    bucket = client.bucket(GCS_BUCKET)
    blob = bucket.blob(blob_name)
    mime = "image/png" if local_path.suffix.lower() == ".png" else "image/jpeg"
    blob.upload_from_filename(str(local_path), content_type=mime)
    return f"gs://{GCS_BUCKET}/{blob_name}"


def download_from_gcs(gcs_uri: str, local_path: Path) -> None:
    from google.cloud import storage

    assert gcs_uri.startswith("gs://"), f"Invalid GCS URI: {gcs_uri}"
    rest = gcs_uri[5:]
    bucket_name, blob_name = rest.split("/", 1)
    client = storage.Client(project=PROJECT_ID)
    local_path.parent.mkdir(parents=True, exist_ok=True)
    client.bucket(bucket_name).blob(blob_name).download_to_filename(str(local_path))


def generate_veo_clip(veo_model: str) -> None:
    from google import genai
    from google.genai import types

    if not START_FRAME_PATH.exists():
        raise FileNotFoundError(f"Missing Start Frame: {START_FRAME_PATH.relative_to(ROOT)}")

    def _call() -> None:
        in_blob = f"veo_inputs/variant2_return_hook/{START_FRAME_PATH.name}"
        in_uri = upload_to_gcs(START_FRAME_PATH, in_blob)
        out_prefix = f"gs://{GCS_BUCKET}/veo_outputs/variant2_return_hook/{SHOT_ID}/"

        client = genai.Client(vertexai=True, project=PROJECT_ID, location=VERTEX_VEO_LOCATION)
        operation = client.models.generate_videos(
            model=veo_model,
            source=types.GenerateVideosSource(
                prompt=VIDEO_PROMPT,
                image=types.Image(gcs_uri=in_uri, mime_type="image/jpeg"),
            ),
            config=types.GenerateVideosConfig(
                aspect_ratio="9:16",
                number_of_videos=1,
                duration_seconds=4,
                output_gcs_uri=out_prefix,
                generate_audio=True,
            ),
        )

        while not operation.done:
            time.sleep(15)
            operation = client.operations.get(operation)

        if getattr(operation, "error", None):
            raise RuntimeError(trunc_err(operation.error))

        vids = getattr(operation.response, "generated_videos", None) or []
        if not vids or not getattr(vids[0].video, "uri", None):
            raise RuntimeError("Veo returned no output GCS video URI")

        download_from_gcs(vids[0].video.uri, VEO_VIDEO_PATH)
        dur, w, h, has_audio = ffprobe_clip(VEO_VIDEO_PATH)
        if w <= 0 or h <= 0 or w >= h:
            raise RuntimeError(f"Unexpected aspect ratio from Veo: {w}x{h} (expected 9:16)")
        if not has_audio:
            raise RuntimeError("Veo output missing audio stream")
        if dur < 3.0 or dur > 5.0:
            raise RuntimeError(f"Unexpected Veo duration: {dur:.2f}s (expected ~4.0s)")

        record_state_status(STATE_PATH, "v2_01_veo_clip", "DONE", shot_id=SHOT_ID)
        log_result(
            f"{SHOT_ID}:veo",
            "OK",
            f"{dur:.2f}s | {w}x{h} | audio=yes | {fmt_mb(VEO_VIDEO_PATH.stat().st_size)} | {VEO_VIDEO_PATH.relative_to(ROOT)}",
        )

    retry_with_breaker(
        _call,
        max_retries=MAX_RETRIES,
        shot_id=f"{SHOT_ID}:veo",
        milestone_key="v2_01_veo_clip",
        state_path=STATE_PATH,
        backoff_sec=10.0,
    )


def build_qa_sheet() -> None:
    from PIL import Image, ImageDraw

    if not START_FRAME_PATH.exists():
        raise FileNotFoundError(f"Missing Start Frame: {START_FRAME_PATH.relative_to(ROOT)}")
    if not VEO_VIDEO_PATH.exists():
        raise FileNotFoundError(f"Missing Veo video: {VEO_VIDEO_PATH.relative_to(ROOT)}")

    dur, _, _, _ = ffprobe_clip(VEO_VIDEO_PATH)
    timestamps = [
        min(0.3, max(0.05, dur * 0.08)),
        min(1.3, max(0.2, dur * 0.33)),
        min(2.5, max(0.4, dur * 0.63)),
        min(max(0.5, dur - 0.35), max(0.5, dur * 0.90)),
    ]

    panels: list[tuple[str, Image.Image]] = [("START FRAME", Image.open(START_FRAME_PATH).convert("RGB"))]
    with tempfile.TemporaryDirectory() as td:
        td_path = Path(td)
        for idx, ts in enumerate(timestamps, start=1):
            frame_jpg = td_path / f"f{idx}.jpg"
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-v",
                    "error",
                    "-ss",
                    f"{ts:.2f}",
                    "-i",
                    str(VEO_VIDEO_PATH),
                    "-frames:v",
                    "1",
                    "-q:v",
                    "2",
                    str(frame_jpg),
                ],
                check=True,
            )
            panels.append((f"VEO t={ts:.2f}s", Image.open(frame_jpg).convert("RGB")))

    # 5 panels horizontally: total width <= 1024px
    pad = 8
    header_h = 26
    n = len(panels)
    cell_w = (1024 - pad * (n + 1)) // n  # 195px
    cell_h = int(cell_w * 16 / 9)  # 346px
    sheet_w = pad * (n + 1) + cell_w * n
    sheet_h = pad * 2 + header_h + cell_h

    sheet = Image.new("RGB", (sheet_w, sheet_h), (16, 18, 24))
    draw = ImageDraw.Draw(sheet)

    for i, (label, img) in enumerate(panels):
        resized = img.resize((cell_w, cell_h), Image.Resampling.LANCZOS)
        x = pad + i * (cell_w + pad)
        y = pad + header_h
        sheet.paste(resized, (x, y))
        draw.text((x + 4, pad + 4), label, fill=(240, 244, 255))

    QA_SHEET_PATH.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(QA_SHEET_PATH, format="PNG", optimize=True)
    record_state_status(STATE_PATH, "v2_01_qa_sheet", "DONE", shot_id=SHOT_ID)
    log_result(
        f"{SHOT_ID}:qa",
        "OK",
        f"{sheet.width}x{sheet.height} | {fmt_mb(QA_SHEET_PATH.stat().st_size)} | {QA_SHEET_PATH.relative_to(ROOT)}",
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Isolated Shot 01 (Return Bags Hook) generator for Variant 2.")
    parser.add_argument(
        "--step",
        choices=("still", "veo", "qa", "all"),
        default="all",
        help="Pipeline step to execute (default: all)",
    )
    parser.add_argument("--image-model", default=IMAGE_MODEL_DEFAULT)
    parser.add_argument("--veo-model", default=VEO_MODEL_DEFAULT)
    args = parser.parse_args()

    ensure_state_file()

    if args.step in ("still", "all"):
        generate_start_frame(args.image_model)
    if args.step in ("veo", "all"):
        generate_veo_clip(args.veo_model)
    if args.step in ("qa", "all"):
        build_qa_sheet()


if __name__ == "__main__":
    main()
