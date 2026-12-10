#!/usr/bin/env python3
"""Sequential Google Veo video generation worker for creative-automation-engine.

Rules enforced (AGENT.md Law 5):
- Runs STRICTLY 1 clip at a time (sequential) to avoid quota & timeout issues.
- Uploads Start Frame to GCS gs://${MEDIA_BUCKET}/veo_inputs/, invokes
  Vertex AI Veo outputting MP4 directly to GCS, downloads to public/flow_plates/.
- Zero Base64 / raw binary / raw SSE/JSON dumps.
- Strictly 1 compact log line per clip ([shotId] OK | 6.0s | 1080x1920 | 4.1MB);
  errors truncated to <= 300 chars.
- Auto-extracts 3 frames (start / mid / end) of all 6 clips via ffmpeg and composes
  out/contact_sheet_videos.png (width <= 1024px).
"""

from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.lib.guardrails import log_result, record_state_status, retry_with_breaker, trunc_err

STORYBOARD_PATH = ROOT / "configs/videos/storyboard_master_ep1.json"
STATE_PATH = ROOT / "STATE.json"
CONTACT_SHEET_PATH = ROOT / "out/contact_sheet_videos.png"

PROJECT_ID = os.environ.get("GCP_PROJECT_ID", "")
VEO_LOCATION = os.environ.get("VERTEX_VEO_LOCATION", "us-central1")
VEO_MODEL = os.environ.get("GENMEDIA_VEO_MODEL", "veo-3.1-generate-001")
GCS_BUCKET = os.environ.get("MEDIA_BUCKET", "")
FPS = 30
MAX_RETRIES = 3


def trunc_err(msg: Any, limit: int = 300) -> str:
    text = " ".join(str(msg).split())
    return text if len(text) <= limit else text[: limit - 3] + "..."


def record_failure_to_state(shot_id: str, error_msg: str) -> None:
    """Write FAILED circuit-breaker status to STATE.json (max 3 retries exhausted)."""
    if not STATE_PATH.exists():
        return
    try:
        state = json.loads(STATE_PATH.read_text(encoding="utf-8"))
        ms = (
            state.setdefault("phases", {})
            .setdefault("phase_2_asset_ingestion", {})
            .setdefault("milestones", {})
            .setdefault("task_3_3_veo_video_generation", {})
        )
        ms["status"] = "FAILED"
        ms["failed_shot"] = shot_id
        ms["attempts"] = MAX_RETRIES
        ms["last_error"] = trunc_err(error_msg, 300)
        STATE_PATH.write_text(json.dumps(state, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    except Exception:
        pass


def fmt_mb(size_bytes: int) -> str:
    return f"{size_bytes / (1024 * 1024):.1f}MB"


def load_shots(sb: dict) -> list[dict]:
    shots: list[dict] = []
    for act in sb.get("acts", []):
        for s in act.get("shots", []):
            if s.get("veoSkip"):
                continue
            shots.append({
                "shotId": s["shotId"],
                "actId": act["actId"],
                "durationFrames": s.get("veoDurationFrames", s["durationFrames"]),
                "startFramePath": s["startFramePath"],
                "startFrameSource": s.get("startFrameSource"),
                "outputVideoPath": s["outputVideoPath"],
                "videoPrompt": s["videoPrompt"],
            })
        bg = act.get("backgroundPlate")
        if bg:
            shots.append({
                "shotId": bg["shotId"],
                "actId": act["actId"],
                "durationFrames": bg.get("durationFrames", act["durationFrames"]),
                "startFramePath": bg["startFramePath"],
                "startFrameSource": bg.get("startFrameSource"),
                "outputVideoPath": bg["outputVideoPath"],
                "videoPrompt": bg["videoPrompt"],
            })
        for bg_item in act.get("backgroundPlates", []):
            shots.append({
                "shotId": bg_item["shotId"],
                "actId": act["actId"],
                "durationFrames": bg_item.get("durationFrames", act["durationFrames"]),
                "startFramePath": bg_item["startFramePath"],
                "startFrameSource": bg_item.get("startFrameSource"),
                "outputVideoPath": bg_item["outputVideoPath"],
                "videoPrompt": bg_item["videoPrompt"],
            })
    return shots


def choose_veo_duration(duration_frames: int) -> int:
    """Pick shortest supported Veo clip duration (4, 6, or 8s) covering shot frames."""
    secs = duration_frames / FPS
    if secs <= 4.0:
        return 4
    if secs <= 6.0:
        return 6
    return 8


def ffprobe_video(path: Path) -> tuple[float, int, int]:
    out = subprocess.check_output(
        [
            "ffprobe", "-v", "error",
            "-select_streams", "v:0",
            "-show_entries", "stream=width,height:format=duration",
            "-of", "json",
            str(path),
        ],
        text=True,
    )
    info = json.loads(out)
    stream = (info.get("streams") or [{}])[0]
    dur = float((info.get("format") or {}).get("duration") or 0.0)
    return dur, int(stream.get("width") or 0), int(stream.get("height") or 0)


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


def extract_last_frame(prev_video_path: Path, out_image_path: Path, prev_shot_id: str) -> None:
    """Extract a clean last frame (dur - 0.08s) from prev_video_path via ffmpeg."""
    if not prev_video_path.exists():
        raise FileNotFoundError(
            f"Cannot extract last_frame from '{prev_shot_id}': missing previous video {prev_video_path.relative_to(ROOT)}. "
            f"Generate '{prev_shot_id}' first."
        )
    dur, _, _ = ffprobe_video(prev_video_path)
    ts = max(0.05, dur - 0.08)
    out_image_path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-ss", f"{ts:.2f}",
            "-i", str(prev_video_path),
            "-frames:v", "1",
            "-q:v", "2",
            str(out_image_path),
        ],
        check=True,
    )
    if not out_image_path.exists() or out_image_path.stat().st_size == 0:
        raise RuntimeError(
            f"ffmpeg failed to extract last frame at {ts:.3f}s from {prev_video_path.relative_to(ROOT)}"
        )


def run_veo_clip(shot: dict, model_name: str, shots_by_id: dict[str, dict] | None = None) -> None:
    from google import genai
    from google.genai import types

    sid = shot["shotId"]
    start_path = ROOT / shot["startFramePath"]
    out_path = ROOT / shot["outputVideoPath"]

    start_source = shot.get("startFrameSource") or ""
    if start_source.startswith("last_frame:"):
        prev_shot_id = start_source.split(":", 1)[1].strip()
        if not shots_by_id or prev_shot_id not in shots_by_id:
            raise ValueError(f"Shot '{sid}' references unknown startFrameSource shotId: '{prev_shot_id}'")
        prev_vid_path = ROOT / shots_by_id[prev_shot_id]["outputVideoPath"]
        extract_last_frame(prev_vid_path, start_path, prev_shot_id)

    if not start_path.exists():
        raise FileNotFoundError(f"Missing Start Frame: {shot['startFramePath']}")

    dur_sec = choose_veo_duration(shot["durationFrames"])
    in_blob = f"veo_inputs/{sid}{start_path.suffix.lower()}"
    in_uri = upload_to_gcs(start_path, in_blob)
    out_prefix = f"gs://{GCS_BUCKET}/veo_outputs/{sid}/"
    mime = "image/png" if start_path.suffix.lower() == ".png" else "image/jpeg"

    client = genai.Client(vertexai=True, project=PROJECT_ID, location=VEO_LOCATION)
    operation = client.models.generate_videos(
        model=model_name,
        source=types.GenerateVideosSource(
            prompt=shot["videoPrompt"],
            image=types.Image(gcs_uri=in_uri, mime_type=mime),
        ),
        config=types.GenerateVideosConfig(
            aspect_ratio="9:16",
            number_of_videos=1,
            duration_seconds=dur_sec,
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

    video_gcs_uri = vids[0].video.uri
    download_from_gcs(video_gcs_uri, out_path)
    actual_dur, w, h = ffprobe_video(out_path)
    record_state_status(STATE_PATH, "task_3_3_veo_video_generation", "DONE", shot_id=sid)
    log_result(sid, "OK", f"{actual_dur:.1f}s | {w}x{h} | {fmt_mb(out_path.stat().st_size)} | {shot['outputVideoPath']}")


def build_video_contact_sheet(shots: list[dict]) -> None:
    from PIL import Image, ImageDraw, ImageFont

    # 3 frames (start / mid / end) per clip across 6 rows; width <= 1024px
    # 3 * 220 + 4 * 12 + 220 label col = 928px <= 1024px
    thumb_w = 220
    thumb_h = 124
    label_w = 220
    pad = 12
    header_h = 34
    rows = len(shots)
    canvas_w = pad + label_w + pad + 3 * (thumb_w + pad)
    canvas_h = header_h + pad + rows * (thumb_h + pad)

    canvas = Image.new("RGB", (canvas_w, canvas_h), (14, 16, 24))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()
    draw.text((pad, 10), "Veo Videos Contact Sheet (<=1024px) | Start / Mid / End Frames", fill=(235, 238, 255), font=font)

    with tempfile.TemporaryDirectory() as td:
        td_path = Path(td)
        for r_idx, shot in enumerate(shots):
            y = header_h + pad + r_idx * (thumb_h + pad)
            vid_path = ROOT / shot["outputVideoPath"]
            draw.rectangle([pad, y, pad + label_w, y + thumb_h], fill=(24, 27, 40))
            draw.text((pad + 8, y + 14), f"{r_idx + 1}. {shot['shotId']}", fill=(235, 238, 255), font=font)

            if not vid_path.exists():
                draw.text((pad + 8, y + 36), "MISSING MP4", fill=(255, 110, 110), font=font)
                continue

            dur, w, h = ffprobe_video(vid_path)
            draw.text((pad + 8, y + 36), f"{dur:.1f}s | {w}x{h}", fill=(160, 190, 255), font=font)
            timestamps = [0.05, max(0.1, dur / 2.0), max(0.1, dur - 0.12)]
            for c_idx, ts in enumerate(timestamps):
                frame_file = td_path / f"{shot['shotId']}_{c_idx}.jpg"
                subprocess.run(
                    [
                        "ffmpeg", "-y", "-v", "error",
                        "-ss", f"{ts:.2f}",
                        "-i", str(vid_path),
                        "-frames:v", "1",
                        "-q:v", "4",
                        str(frame_file),
                    ],
                    check=False,
                )
                x = pad + label_w + pad + c_idx * (thumb_w + pad)
                if frame_file.exists():
                    im = Image.open(frame_file).convert("RGB")
                    im.thumbnail((thumb_w, thumb_h), Image.Resampling.LANCZOS)
                    ox = x + (thumb_w - im.width) // 2
                    oy = y + (thumb_h - im.height) // 2
                    draw.rectangle([x, y, x + thumb_w, y + thumb_h], fill=(8, 10, 16))
                    canvas.paste(im, (ox, oy))

    CONTACT_SHEET_PATH.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(CONTACT_SHEET_PATH, format="PNG", optimize=True)
    print(
        f"[contact_sheet_videos] OK | {canvas.width}x{canvas.height} | "
        f"{fmt_mb(CONTACT_SHEET_PATH.stat().st_size)} | {CONTACT_SHEET_PATH.relative_to(ROOT)}",
        flush=True,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Sequential Veo video batch worker (Zero Base64, 1-line logs)")
    parser.add_argument("--only", default="", help="Comma-separated shotIds (default: all 6 shots)")
    parser.add_argument("--model", default=VEO_MODEL, help="Vertex AI Veo model name")
    parser.add_argument("--dry-run", action="store_true", help="Print plan without calling any API")
    args = parser.parse_args()

    sb = json.loads(STORYBOARD_PATH.read_text(encoding="utf-8"))
    all_shots = load_shots(sb)
    shots_by_id = {s["shotId"]: s for s in all_shots}
    if args.only.strip():
        wanted = {s.strip() for s in args.only.split(",") if s.strip()}
        selected = [s for s in all_shots if s["shotId"] in wanted]
        unknown = wanted - {s["shotId"] for s in selected}
        if unknown:
            raise ValueError(f"Unknown --only shotIds: {sorted(unknown)}")
    else:
        selected = all_shots

    if args.dry_run:
        print(f"[DRY-RUN] gen_veo_batch | mode=SEQUENTIAL(1 clip/run) | max_retries={MAX_RETRIES} | project={PROJECT_ID} | location={VEO_LOCATION} | model={args.model} | bucket=gs://{GCS_BUCKET}")
        for s in selected:
            sf = ROOT / s["startFramePath"]
            dur_s = choose_veo_duration(s["durationFrames"])
            in_uri = f"gs://{GCS_BUCKET}/veo_inputs/{s['shotId']}{sf.suffix.lower()}"
            out_uri = f"gs://{GCS_BUCKET}/veo_outputs/{s['shotId']}/"
            src = s.get("startFrameSource") or ""
            if src.startswith("last_frame:"):
                sf_status = f"AUTO-EXTRACT({src})"
            else:
                sf_status = "OK" if sf.exists() else "MISSING"
            print(
                f"[DRY-RUN] [{s['shotId']}] READ {s['startFramePath']}[{sf_status}] "
                f"-> UPLOAD {in_uri} -> Vertex:{args.model} ({dur_s}s, 9:16, out={out_uri}) -> WRITE {s['outputVideoPath']}"
            )
        print(f"[DRY-RUN] [contact_sheet_videos] AUTO (ffmpeg 3 frames/clip) -> WRITE {CONTACT_SHEET_PATH.relative_to(ROOT)} (width<=1024px)")
        return 0

    for s in selected:
        retry_with_breaker(
            lambda shot=s: run_veo_clip(shot, args.model, shots_by_id),
            max_retries=MAX_RETRIES,
            shot_id=s["shotId"],
            milestone_key="task_3_3_veo_video_generation",
            state_path=STATE_PATH,
            backoff_sec=5.0,
        )

    build_video_contact_sheet(all_shots)
    return 0


if __name__ == "__main__":
    sys.exit(main())
