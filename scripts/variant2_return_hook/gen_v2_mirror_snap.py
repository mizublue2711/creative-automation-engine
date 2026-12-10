#!/usr/bin/env python3
"""Strictly isolated Scene 2 (Avery + Emma Mirror Snap with mirror.png) for Variant 2.

Enforces AGENT.md & strict isolation rules:
- Zero edits to Master files, Variant 1 files, STATE.json, or shared scripts.
- Imports shared guardrails from scripts/lib/guardrails.py.
- Zero Base64 or raw JSON/SSE payloads to stdout/stderr.
- All 5 input reference images resized to <= 1024px before upload.
- Start Frame locked to Hydrogen (gemini-nano-banana-2.1, 9:16, 2K).
- Veo clip generated sequentially (8s, 9:16, native spoken audio) using isolated GCS paths.
- Circuit breaker max 3 attempts; isolated state at out/variant2_return_hook/state.json.
- Extracts QA strip to out/variant2_return_hook/qa_v2_mirror_snap.png (width <= 1024px).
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

SHOT_ID = "v2_02_03_avery_mirror_snap"

REF_ROOM_WIDE = ROOT / "public/raw_ai/Backgrounds/room_wide.jpg"
REF_MIRROR = ROOT / "public/raw_ai/Backgrounds/mirror.png"
REF_EMMA_FULLBODY = ROOT / "public/raw_ai/female_tryon/Emma full body.png"
REF_AVERY_PORTRAIT = ROOT / "public/raw_ai/male_tryon/Avery portrait.png"
REF_AVERY_FULLBODY = ROOT / "public/raw_ai/male_tryon/Avery full body.png"

OUT_DIR = ROOT / "public/flow_plates/variant2_return_hook"
START_FRAME_PATH = OUT_DIR / "v2_02_03_avery_mirror_snap.jpg"
VEO_VIDEO_PATH = OUT_DIR / "flow_v2_02_03_avery_mirror_snap.mp4"

QA_DIR = ROOT / "out/variant2_return_hook"
STATE_PATH = QA_DIR / "state.json"
QA_SHEET_PATH = QA_DIR / "qa_v2_mirror_snap.png"

PROJECT_ID = os.environ.get("GCP_PROJECT_ID", "")
VERTEX_IMAGE_LOCATION = os.environ.get("VERTEX_IMAGE_LOCATION", "global")
VERTEX_VEO_LOCATION = os.environ.get("VERTEX_VEO_LOCATION", "us-central1")
IMAGE_MODEL_DEFAULT = "gemini-nano-banana-2.1"
VEO_MODEL_DEFAULT = os.environ.get("GENMEDIA_VEO_MODEL", "veo-3.1-generate-001")
GCS_BUCKET = os.environ.get("MEDIA_BUCKET", "")

MAX_INPUT_DIM = 1024
MAX_RETRIES = 3

START_FRAME_PROMPT = (
    "Vertical 9:16 wide two-shot inside the exact cozy winter bedroom from room_wide.jpg "
    "(neatly made cream bed mid-left, snowy multi-pane window center-back, illuminated Christmas "
    "tree mid-right, open hardwood floor). CRITICAL MIRROR INTEGRATION: Place the exact standing "
    "full-length mirror from mirror.png naturally angled on the right-midground hardwood floor "
    "beside the Christmas tree—NOT blocking the window—with realistic mirror reflection and floor "
    "shadow. On the RIGHT near the mirror, curvy Emma (messy brunette bun, oversized grey fleece "
    "hoodie, fitted black leggings, clean white sneakers) stands angled toward the mirror/Avery "
    "with both hands resting on her hips and a candid surprised look. On the LEFT (standing slightly "
    "further back in depth so his head sits comfortably lower inside the center 1:1 safe zone with "
    "18% empty headroom above), fashion director Avery (exact face and hair from Avery portrait.png, "
    "matte midnight-black tuxedo blazer, black sheer mesh mock-neck top, tiny neat 3cm "
    "orange-to-magenta silk pocket square in left breast pocket, chunky silver signet ring on right "
    "index finger) turns toward Emma, raising his smartphone in his right hand aimed toward Emma "
    "and the mirror reflection ready to snap a photo. Keep both faces, hands, phone, and mirror "
    "reflection cleanly inside the center 1:1 square safe zone. 24mm wide lens, warm indoor "
    "lighting, photorealistic, zero text."
)

VIDEO_PROMPT = (
    "Locked-off static tripod camera, anchored to the start frame, preserving the exact standing "
    "mirror from mirror.png on the right side of the bedroom and its realistic reflection. Quiet "
    "cozy bedroom. From 0.4s to 3.0s, Avery maintains calm editorial confidence, gestures smoothly "
    "toward Emma, and speaks in a warm natural voice with clear lip-sync: \"Emma, let me try. My "
    "turn.\" Emma lowers her phone slightly and listens. From 3.0s to 5.2s, Avery steps slightly "
    "to angle his smartphone toward Emma and her reflection in the mirror, raising the phone "
    "steadily to chest height and tapping to snap her photo in the mirror; at the same time, Emma "
    "places both hands firmly on her hips with a candid surprised look. From 5.2s to 6.8s, Emma "
    "reacts naturally with clear lip-sync: \"Oh, wait a sec!\" From 6.8s to 8.0s, Avery holds the "
    "phone steady aimed toward Emma in the mirror while Emma holds her hands-on-hips pose in "
    "silence. Warm indoor lighting, single clean spoken dialogue only, zero background music."
)


def fmt_mb(size_bytes: int) -> str:
    return f"{size_bytes / (1024 * 1024):.1f}MB"


def ensure_state_milestones() -> None:
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    if STATE_PATH.exists():
        state = json.loads(STATE_PATH.read_text(encoding="utf-8"))
    else:
        state = {"variant": "variant2_return_hook", "phases": {}}
    ms = (
        state.setdefault("phases", {})
        .setdefault("phase_2_asset_ingestion", {})
        .setdefault("milestones", {})
    )
    for key in ("v2_02_03_start_frame", "v2_02_03_veo_clip", "v2_02_03_qa_sheet"):
        ms.setdefault(key, {"status": "PENDING"})
    STATE_PATH.write_text(json.dumps(state, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def generate_start_frame(image_model: str) -> None:
    from google import genai
    from google.genai import types
    from PIL import Image

    refs = [
        (REF_ROOM_WIDE, "Reference 1 (room_wide.jpg — exact winter bedroom layout, cream bed left, snowy window center-back, Christmas tree right, clean hardwood floor):"),
        (REF_MIRROR, "Reference 2 (mirror.png — exact slim dark-framed arched full-length standing floor mirror to integrate naturally beside the Christmas tree with realistic reflection):"),
        (REF_EMMA_FULLBODY, "Reference 3 (Emma full body.png — exact face, messy brunette bun, natural curvy US 8-10 proportions, oversized grey fleece hoodie, black leggings, white sneakers):"),
        (REF_AVERY_PORTRAIT, "Reference 4 (Avery portrait.png — exact face, slicked-back hair, editorial expression):"),
        (REF_AVERY_FULLBODY, "Reference 5 (Avery full body.png — exact matte midnight-black tuxedo blazer, black sheer mesh mock-neck top, tiny 3cm orange-to-magenta pocket square, chunky silver signet ring):"),
    ]
    for ref_path, _ in refs:
        if not ref_path.exists():
            raise FileNotFoundError(f"Missing read-only reference: {ref_path.relative_to(ROOT)}")

    client = genai.Client(vertexai=True, project=PROJECT_ID, location=VERTEX_IMAGE_LOCATION)
    parts: list[Any] = []
    for ref_path, label in refs:
        parts.append(label)
        parts.append(types.Part.from_bytes(data=resize_ref_image(ref_path, MAX_INPUT_DIM), mime_type="image/jpeg"))
    parts.append(START_FRAME_PROMPT)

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
        record_state_status(STATE_PATH, "v2_02_03_start_frame", "DONE", shot_id=SHOT_ID)
        log_result(
            f"{SHOT_ID}:still",
            "OK",
            f"hydrogen({image_model}) | {im.width}x{im.height} | {fmt_mb(START_FRAME_PATH.stat().st_size)} | {START_FRAME_PATH.relative_to(ROOT)}",
        )

    retry_with_breaker(
        _call,
        max_retries=MAX_RETRIES,
        shot_id=f"{SHOT_ID}:still",
        milestone_key="v2_02_03_start_frame",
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
                duration_seconds=8,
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
        if dur < 7.0 or dur > 9.0:
            raise RuntimeError(f"Unexpected Veo duration: {dur:.2f}s (expected ~8.0s)")

        record_state_status(STATE_PATH, "v2_02_03_veo_clip", "DONE", shot_id=SHOT_ID)
        log_result(
            f"{SHOT_ID}:veo",
            "OK",
            f"{dur:.2f}s | {w}x{h} | audio=yes | {fmt_mb(VEO_VIDEO_PATH.stat().st_size)} | {VEO_VIDEO_PATH.relative_to(ROOT)}",
        )

    retry_with_breaker(
        _call,
        max_retries=MAX_RETRIES,
        shot_id=f"{SHOT_ID}:veo",
        milestone_key="v2_02_03_veo_clip",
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
        min(1.5, max(0.2, dur * 0.19)),
        min(4.2, max(0.5, dur * 0.52)),
        min(6.0, max(0.8, dur * 0.75)),
        min(max(1.0, dur - 0.5), max(1.0, dur * 0.94)),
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
    record_state_status(STATE_PATH, "v2_02_03_qa_sheet", "DONE", shot_id=SHOT_ID)
    log_result(
        f"{SHOT_ID}:qa",
        "OK",
        f"{sheet.width}x{sheet.height} | {fmt_mb(QA_SHEET_PATH.stat().st_size)} | {QA_SHEET_PATH.relative_to(ROOT)}",
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Isolated Scene 2 (Avery + Emma Mirror Snap) generator for Variant 2.")
    parser.add_argument(
        "--step",
        choices=("still", "veo", "qa", "all"),
        default="all",
        help="Pipeline step to execute (default: all)",
    )
    parser.add_argument("--image-model", default=IMAGE_MODEL_DEFAULT)
    parser.add_argument("--veo-model", default=VEO_MODEL_DEFAULT)
    args = parser.parse_args()

    ensure_state_milestones()

    if args.step in ("still", "all"):
        generate_start_frame(args.image_model)
    if args.step in ("veo", "all"):
        generate_veo_clip(args.veo_model)
    if args.step in ("qa", "all"):
        build_qa_sheet()


if __name__ == "__main__":
    main()
