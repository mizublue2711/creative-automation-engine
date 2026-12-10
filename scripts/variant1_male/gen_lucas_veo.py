#!/usr/bin/env python3
"""Strictly isolated sequential Google Veo 3.1 worker for Variant 1 (Male — Lucas).

Follows AGENT.md & strict isolation rules:
- Zero edits to scripts/gen_veo_batch.py, STATE.json, Master configs, or flow_ep1_*.
- Reuses shared helpers from scripts/lib/guardrails.py.
- Resizes input start frames to <= 1024px before uploading to isolated GCS prefix.
- Strictly sequential (1 clip at a time), circuit breaker max 3 attempts, 1-line summary logs.
- Verifies 9:16 portrait dimensions, audio stream, and duration via ffprobe.
- Auto-extracts 3 keyframes per clip and writes out/variant1_male/qa_v1_veo_check.png (width <= 1024px).
"""

from __future__ import annotations

import argparse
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

from scripts.lib.guardrails import log_result, record_state_status, resize_ref_image, retry_with_breaker, trunc_err

STATE_PATH = ROOT / "out/variant1_male/state.json"
QA_SHEET_PATH = ROOT / "out/variant1_male/qa_v1_veo_check.png"
MIRROR_QA_SHEET_PATH = ROOT / "out/variant1_male/qa_v1_01_mirror_check.png"

PROJECT_ID = os.environ.get("GCP_PROJECT_ID", "")
VEO_LOCATION = os.environ.get("VERTEX_VEO_LOCATION", "us-central1")
VEO_MODEL = os.environ.get("GENMEDIA_VEO_MODEL", "veo-3.1-generate-001")
GCS_BUCKET = os.environ.get("MEDIA_BUCKET", "")
MAX_INPUT_DIM = 1024
MAX_RETRIES = 3
BACKOFF_SEC = 15.0

SHOTS: list[dict[str, Any]] = [
    {
        "shotId": "v1_01_lucas_hook",
        "durationSeconds": 4,
        "startFramePath": "public/flow_plates/variant1_male/v1_01_lucas_hook.png",
        "outputVideoPath": "public/flow_plates/variant1_male/v1_01_lucas_hook.mp4",
        "videoPrompt": (
            "Strictly anchored to the start frame, preserving the visible mirror frame along the edges so the "
            "scene is clearly a mirror reflection in the warm quiet bedroom. Lucas in the plain heather-grey "
            "crewneck sweatshirt stands on the right half holding his smartphone up toward the mirror. From "
            "0s to 0.9s, he adjusts his posture stiffly in the mirror and taps the phone screen once with his "
            "thumb to snap a mirror selfie (natural movement, zero fake flash). From 0.9s to 1.3s, he lowers "
            "the phone slightly to chest height and glances down at the photo on his screen with a slightly "
            "awkward, relatable frown. From 1.3s to 3.6s, he gives a subtle relaxed shoulder shrug and speaks "
            "casually in a warm, everyday male voice with natural lip-sync: 'Twenty takes… and I still look so "
            "stiff!' From 3.6s to 4.0s, he closes his mouth and holds a calm natural expression looking at his "
            "phone. Subtle handheld 24mm camera feel, warm indoor lighting, strictly one natural spoken voice "
            "only, zero laugh track, zero background music, zero text, zero UI overlays."
        ),
    },
    {
        "shotId": "v1_02_03_avery_snap",
        "durationSeconds": 6,
        "startFramePath": "public/flow_plates/variant1_male/v1_02_avery_enter.png",
        "outputVideoPath": "public/flow_plates/variant1_male/v1_02_03_avery_snap.mp4",
        "videoPrompt": (
            "Locked-off static tripod camera, anchored to the start frame. Quiet cozy bedroom. "
            "On the left, Avery steps in calmly with relaxed confidence and speaks naturally from 0.2s to 2.2s: "
            "'Lucas, let me try. My turn.' Then Avery smoothly raises his smartphone to frame a photo of Lucas "
            "while Lucas puts his hands casually at his sides and waits. Keep both faces and hands inside the "
            "center 1:1 safe zone, warm indoor lighting, no magic pocket teleportation."
        ),
    },
    {
        "shotId": "v1_05a_observing_part1",
        "durationSeconds": 4,
        "startFramePath": "public/flow_plates/variant1_male/v1_05_observing_canvas.png",
        "outputVideoPath": "public/flow_plates/variant1_male/v1_05a_observing_part1.mp4",
        "videoPrompt": (
            "Locked-off static tripod camera, anchored to the start frame. Both Avery (left) and Lucas (right) "
            "stand calmly with open center space between them. From 0.2s to 1.6s Avery gestures slightly and says: "
            "'Real you. Tap Accept.' From 2.0s to 3.6s Lucas reacts with genuine surprise and says: "
            "'Wait—that's me?!' Clean lip-sync, warm indoor lighting."
        ),
    },
    {
        "shotId": "v1_05b_observing_part2",
        "durationSeconds": 4,
        "startFrameSource": "last_frame:v1_05a_observing_part1",
        "fallbackStartFramePath": "public/flow_plates/variant1_male/v1_05_observing_canvas.png",
        "startFramePath": "public/flow_plates/variant1_male/v1_05b_part2_start.png",
        "outputVideoPath": "public/flow_plates/variant1_male/v1_05b_observing_part2.mp4",
        "videoPrompt": (
            "Locked-off static tripod camera, anchored to the start frame. Avery (left) nods calmly and says "
            "from 0.2s to 1.4s: 'Try this one.' Lucas (right) breaks into an impressed smile from 1.8s to 3.4s "
            "and says: 'Okay, I love it!' Both hold a natural relaxed smile cleanly to the end. Warm indoor lighting."
        ),
    },
]


def fmt_mb(size_bytes: int) -> str:
    return f"{size_bytes / (1024 * 1024):.1f}MB"


def init_isolated_state() -> None:
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    if STATE_PATH.exists():
        state = json.loads(STATE_PATH.read_text(encoding="utf-8"))
    else:
        state = {"project": "creative-automation-engine", "track": "variant1_male", "isolated": True}
    ms = (
        state.setdefault("phases", {})
        .setdefault("phase_2_asset_ingestion", {})
        .setdefault("milestones", {})
        .setdefault("task_3_3_veo_video_generation", {})
    )
    ms.setdefault("status", "PENDING")
    state.setdefault("veo_clips", {})
    STATE_PATH.write_text(json.dumps(state, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def record_clip_done(sid: str, rel_path: str, dur: float, w: int, h: int, audio_codec: str, size_bytes: int) -> None:
    init_isolated_state()
    state = json.loads(STATE_PATH.read_text(encoding="utf-8"))
    clips = state.setdefault("veo_clips", {})
    clips[sid] = {
        "status": "DONE",
        "path": rel_path,
        "durationSec": round(dur, 2),
        "resolution": f"{w}x{h}",
        "audioCodec": audio_codec,
        "sizeBytes": size_bytes,
    }
    STATE_PATH.write_text(json.dumps(state, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    record_state_status(STATE_PATH, "task_3_3_veo_video_generation", "DONE", shot_id=sid)


def ffprobe_clip(path: Path) -> dict[str, Any]:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "stream=codec_type,codec_name,width,height,sample_rate,channels:format=duration",
            "-of",
            "json",
            str(path),
        ],
        text=True,
    )
    info = json.loads(out)
    streams = info.get("streams") or []
    v_stream = next((s for s in streams if s.get("codec_type") == "video"), {})
    a_stream = next((s for s in streams if s.get("codec_type") == "audio"), {})
    dur = float((info.get("format") or {}).get("duration") or 0.0)
    return {
        "duration": dur,
        "width": int(v_stream.get("width") or 0),
        "height": int(v_stream.get("height") or 0),
        "video_codec": str(v_stream.get("codec_name") or ""),
        "audio_codec": str(a_stream.get("codec_name") or ""),
        "sample_rate": str(a_stream.get("sample_rate") or ""),
        "channels": int(a_stream.get("channels") or 0),
    }


def extract_last_frame(prev_video_path: Path, out_image_path: Path, prev_shot_id: str) -> None:
    if not prev_video_path.exists():
        raise FileNotFoundError(
            f"Cannot extract last_frame from '{prev_shot_id}': missing {prev_video_path.relative_to(ROOT)}"
        )
    meta = ffprobe_clip(prev_video_path)
    ts = max(0.05, meta["duration"] - 0.08)
    out_image_path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-ss",
            f"{ts:.2f}",
            "-i",
            str(prev_video_path),
            "-frames:v",
            "1",
            "-q:v",
            "2",
            str(out_image_path),
        ],
        check=True,
    )
    if not out_image_path.exists() or out_image_path.stat().st_size == 0:
        raise RuntimeError(f"ffmpeg failed to extract last frame at {ts:.2f}s from {prev_video_path.name}")


def upload_resized_start_frame(local_path: Path, blob_name: str) -> str:
    from google.cloud import storage

    jpg_bytes = resize_ref_image(local_path, MAX_INPUT_DIM)
    client = storage.Client(project=PROJECT_ID)
    blob = client.bucket(GCS_BUCKET).blob(blob_name)
    blob.upload_from_string(jpg_bytes, content_type="image/jpeg")
    return f"gs://{GCS_BUCKET}/{blob_name}"


def download_from_gcs(gcs_uri: str, local_path: Path) -> None:
    from google.cloud import storage

    if not gcs_uri.startswith("gs://"):
        raise ValueError(f"Invalid GCS URI: {gcs_uri}")
    bucket_name, blob_name = gcs_uri[5:].split("/", 1)
    client = storage.Client(project=PROJECT_ID)
    local_path.parent.mkdir(parents=True, exist_ok=True)
    client.bucket(bucket_name).blob(blob_name).download_to_filename(str(local_path))


def run_veo_clip(
    shot: dict[str, Any],
    model_name: str,
    shots_by_id: dict[str, dict[str, Any]],
    *,
    use_canvas_for_part2: bool,
) -> None:
    from google import genai
    from google.genai import types

    sid = shot["shotId"]
    if use_canvas_for_part2 and shot.get("fallbackStartFramePath"):
        start_path = ROOT / shot["fallbackStartFramePath"]
    else:
        start_path = ROOT / shot["startFramePath"]
        src = shot.get("startFrameSource") or ""
        if src.startswith("last_frame:"):
            prev_sid = src.split(":", 1)[1].strip()
            prev_vid = ROOT / shots_by_id[prev_sid]["outputVideoPath"]
            extract_last_frame(prev_vid, start_path, prev_sid)

    if not start_path.exists():
        raise FileNotFoundError(f"Missing Start Frame: {start_path.relative_to(ROOT)}")

    dur_sec = int(shot["durationSeconds"])
    in_blob = f"veo_inputs/variant1_male/{sid}.jpg"
    in_uri = upload_resized_start_frame(start_path, in_blob)
    out_prefix = f"gs://{GCS_BUCKET}/veo_outputs/variant1_male/{sid}/"

    client = genai.Client(vertexai=True, project=PROJECT_ID, location=VEO_LOCATION)
    operation = client.models.generate_videos(
        model=model_name,
        source=types.GenerateVideosSource(
            prompt=shot["videoPrompt"],
            image=types.Image(gcs_uri=in_uri, mime_type="image/jpeg"),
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

    out_path = ROOT / shot["outputVideoPath"]
    download_from_gcs(vids[0].video.uri, out_path)

    meta = ffprobe_clip(out_path)
    if meta["width"] <= 0 or meta["height"] <= meta["width"]:
        raise RuntimeError(f"Expected 9:16 portrait video, got {meta['width']}x{meta['height']}")
    if not meta["audio_codec"]:
        raise RuntimeError(f"Missing audio stream in {shot['outputVideoPath']}")
    if abs(meta["duration"] - dur_sec) > 0.6:
        raise RuntimeError(f"Duration mismatch: got {meta['duration']:.2f}s, expected {dur_sec}s")

    size_bytes = out_path.stat().st_size
    record_clip_done(
        sid,
        shot["outputVideoPath"],
        meta["duration"],
        meta["width"],
        meta["height"],
        meta["audio_codec"],
        size_bytes,
    )
    log_result(
        sid,
        "OK",
        f"{meta['duration']:.1f}s | {meta['width']}x{meta['height']} | audio={meta['audio_codec']} | {fmt_mb(size_bytes)} | {shot['outputVideoPath']}",
    )


def build_qa_sheet(shots: list[dict[str, Any]]) -> None:
    from PIL import Image, ImageDraw, ImageFont

    # 3 frames (start / mid / end) per clip; width = 12 + 220 + 12 + 3 * (220 + 12) = 940px <= 1024px
    thumb_w = 220
    thumb_h = 220
    label_w = 220
    pad = 12
    header_h = 34
    rows = len(shots)
    canvas_w = pad + label_w + pad + 3 * (thumb_w + pad)
    canvas_h = header_h + pad + rows * (thumb_h + pad)

    canvas = Image.new("RGB", (canvas_w, canvas_h), (14, 16, 24))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()
    draw.text(
        (pad, 10),
        "Variant 1 (Lucas) Veo QA Sheet (<=1024px) | Start / Mid / End Frames (9:16)",
        fill=(235, 238, 255),
        font=font,
    )

    with tempfile.TemporaryDirectory() as td:
        td_path = Path(td)
        for r_idx, shot in enumerate(shots):
            y = header_h + pad + r_idx * (thumb_h + pad)
            vid_path = ROOT / shot["outputVideoPath"]
            draw.rectangle([pad, y, pad + label_w, y + thumb_h], fill=(24, 27, 40))
            draw.text((pad + 8, y + 14), f"{r_idx + 1}. {shot['shotId']}", fill=(235, 238, 255), font=font)

            if not vid_path.exists():
                draw.text((pad + 8, y + 40), "MISSING MP4", fill=(255, 110, 110), font=font)
                continue

            meta = ffprobe_clip(vid_path)
            draw.text(
                (pad + 8, y + 40),
                f"{meta['duration']:.1f}s | {meta['width']}x{meta['height']}",
                fill=(160, 190, 255),
                font=font,
            )
            draw.text(
                (pad + 8, y + 60),
                f"v={meta['video_codec']} a={meta['audio_codec']}",
                fill=(150, 235, 190),
                font=font,
            )

            timestamps = [0.05, max(0.1, meta["duration"] / 2.0), max(0.1, meta["duration"] - 0.12)]
            for c_idx, ts in enumerate(timestamps):
                frame_file = td_path / f"{shot['shotId']}_{c_idx}.jpg"
                subprocess.run(
                    [
                        "ffmpeg",
                        "-y",
                        "-v",
                        "error",
                        "-ss",
                        f"{ts:.2f}",
                        "-i",
                        str(vid_path),
                        "-frames:v",
                        "1",
                        "-q:v",
                        "4",
                        str(frame_file),
                    ],
                    check=False,
                )
                x = pad + label_w + pad + c_idx * (thumb_w + pad)
                draw.rectangle([x, y, x + thumb_w, y + thumb_h], fill=(8, 10, 16))
                if frame_file.exists():
                    im = Image.open(frame_file).convert("RGB")
                    im.thumbnail((thumb_w, thumb_h), Image.Resampling.LANCZOS)
                    ox = x + (thumb_w - im.width) // 2
                    oy = y + (thumb_h - im.height) // 2
                    canvas.paste(im, (ox, oy))

    QA_SHEET_PATH.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(QA_SHEET_PATH, format="PNG", optimize=True)
    log_result(
        "qa_v1_veo_check",
        "OK",
        f"{canvas.width}x{canvas.height} | {fmt_mb(QA_SHEET_PATH.stat().st_size)} | {QA_SHEET_PATH.relative_to(ROOT)}",
    )


def build_v1_01_mirror_qa_sheet() -> None:
    from PIL import Image, ImageDraw, ImageFont

    start_png = ROOT / "public/flow_plates/variant1_male/v1_01_lucas_hook.png"
    vid_path = ROOT / "public/flow_plates/variant1_male/v1_01_lucas_hook.mp4"
    # 5 panels x 190 + 6 x 12 = 1022px <= 1024px
    cell_w = 190
    cell_h = 338
    pad = 12
    header_h = 34
    label_h = 22
    canvas_w = pad + 5 * (cell_w + pad)
    canvas_h = header_h + pad + cell_h + label_h + pad

    canvas = Image.new("RGB", (canvas_w, canvas_h), (14, 16, 24))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()
    draw.text(
        (pad, 10),
        "v1_01_lucas_hook Mirror QA (<=1024px) | Start PNG + MP4 @ 0.3s, 1.0s, 2.2s, 3.6s (w/ 1:1 Safe Zone)",
        fill=(235, 238, 255),
        font=font,
    )

    panels: list[tuple[str, Path | None]] = [("1. Start Frame", start_png)]
    with tempfile.TemporaryDirectory() as td:
        td_path = Path(td)
        for idx, ts in enumerate((0.3, 1.0, 2.2, 3.6), start=2):
            frame_file = td_path / f"v1_01_{idx}.jpg"
            if vid_path.exists():
                subprocess.run(
                    [
                        "ffmpeg",
                        "-y",
                        "-v",
                        "error",
                        "-ss",
                        f"{ts:.2f}",
                        "-i",
                        str(vid_path),
                        "-frames:v",
                        "1",
                        "-q:v",
                        "3",
                        str(frame_file),
                    ],
                    check=False,
                )
            panels.append((f"{idx}. MP4 @ {ts:.1f}s", frame_file if frame_file.exists() else None))

        y_top = header_h + pad
        for i, (lbl, p) in enumerate(panels):
            x = pad + i * (cell_w + pad)
            if p and p.exists():
                im = Image.open(p).convert("RGB").resize((cell_w, cell_h), Image.Resampling.LANCZOS)
                canvas.paste(im, (x, y_top))
            else:
                draw.rectangle([x, y_top, x + cell_w, y_top + cell_h], fill=(40, 20, 24))
            sq_top = y_top + (cell_h - cell_w) // 2
            draw.rectangle([x + 1, sq_top, x + cell_w - 1, sq_top + cell_w], outline=(116, 224, 255), width=1)
            draw.rectangle([x, y_top + cell_h, x + cell_w, y_top + cell_h + label_h], fill=(24, 27, 40))
            draw.text((x + 6, y_top + cell_h + 5), lbl, fill=(235, 238, 255), font=font)

    MIRROR_QA_SHEET_PATH.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(MIRROR_QA_SHEET_PATH, format="PNG", optimize=True)
    log_result(
        "qa_v1_01_mirror_check",
        "OK",
        f"{canvas.width}x{canvas.height} | {fmt_mb(MIRROR_QA_SHEET_PATH.stat().st_size)} | {MIRROR_QA_SHEET_PATH.relative_to(ROOT)}",
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Isolated Variant 1 (Lucas) sequential Veo worker")
    parser.add_argument("--only", default="", help="Comma-separated shotIds (default: all 4 Lucas shots)")
    parser.add_argument("--model", default=VEO_MODEL, help="Vertex AI Veo model name")
    parser.add_argument("--cooldown-sec", type=float, default=15.0, help="Seconds to pause between sequential clips")
    parser.add_argument("--use-canvas-for-part2", action="store_true", help="Anchor v1_05b to v1_05_observing_canvas.png")
    parser.add_argument("--sheet-only", action="store_true", help="Only extract QA contact sheet without generating clips")
    parser.add_argument("--mirror-qa-v1-01", action="store_true", help="Build out/variant1_male/qa_v1_01_mirror_check.png")
    parser.add_argument("--dry-run", action="store_true", help="Print plan without calling any API")
    args = parser.parse_args()

    shots_by_id = {s["shotId"]: s for s in SHOTS}
    if args.only.strip():
        wanted = {t.strip() for t in args.only.split(",") if t.strip()}
        selected = [s for s in SHOTS if s["shotId"] in wanted]
        unknown = wanted - {s["shotId"] for s in selected}
        if unknown:
            raise ValueError(f"Unknown --only shotIds: {sorted(unknown)}")
    else:
        selected = SHOTS

    if args.dry_run:
        print(
            f"[DRY-RUN] variant1_male/gen_lucas_veo | mode=SEQUENTIAL | max_retries={MAX_RETRIES} | "
            f"project={PROJECT_ID} | location={VEO_LOCATION} | model={args.model} | "
            f"isolated_state={STATE_PATH.relative_to(ROOT)}"
        )
        for s in selected:
            sid = s["shotId"]
            sf = ROOT / s["startFramePath"]
            src = s.get("startFrameSource") or ""
            if src.startswith("last_frame:") and not args.use_canvas_for_part2:
                sf_status = f"AUTO-EXTRACT({src})"
            else:
                sf_check = ROOT / s["fallbackStartFramePath"] if (args.use_canvas_for_part2 and s.get("fallbackStartFramePath")) else sf
                sf_status = "OK" if sf_check.exists() else "MISSING"
            print(
                f"[DRY-RUN] [{sid}] READ {s['startFramePath']}[{sf_status}, <=1024px] -> "
                f"UPLOAD gs://{GCS_BUCKET}/veo_inputs/variant1_male/{sid}.jpg -> "
                f"Vertex:{args.model} ({s['durationSeconds']}s, 9:16, audio=true) -> WRITE {s['outputVideoPath']}"
            )
        print(f"[DRY-RUN] [qa_v1_veo_check] AUTO -> WRITE {QA_SHEET_PATH.relative_to(ROOT)} (width<=1024px)")
        return 0

    if not args.sheet_only:
        init_isolated_state()
        for idx, s in enumerate(selected):
            if idx > 0 and args.cooldown_sec > 0:
                time.sleep(args.cooldown_sec)
            retry_with_breaker(
                lambda shot=s: run_veo_clip(
                    shot,
                    args.model,
                    shots_by_id,
                    use_canvas_for_part2=args.use_canvas_for_part2,
                ),
                max_retries=MAX_RETRIES,
                shot_id=s["shotId"],
                milestone_key="task_3_3_veo_video_generation",
                state_path=STATE_PATH,
                backoff_sec=BACKOFF_SEC,
            )

    build_qa_sheet(SHOTS)
    if args.mirror_qa_v1_01:
        build_v1_01_mirror_qa_sheet()
    return 0


if __name__ == "__main__":
    sys.exit(main())
