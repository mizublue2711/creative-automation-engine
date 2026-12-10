#!/usr/bin/env python3
"""Single-shot diagnostic probe for Vertex AI Veo 3.1 Video Extension.

Guardrails (AGENT.md Law 5):
- Zero Base64 / raw JSON / raw SSE dumps.
- Strict 1-shot API call (NO retries on API rejection).
- Does NOT modify STATE.json or any production file in public/flow_plates/.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.lib.guardrails import log_result, trunc_err

PROJECT_ID = os.environ.get("GCP_PROJECT_ID", "")
VEO_LOCATION = os.environ.get("VERTEX_VEO_LOCATION", "us-central1")
VEO_MODEL = os.environ.get("GENMEDIA_VEO_MODEL", "veo-3.1-generate-001")
GCS_BUCKET = os.environ.get("MEDIA_BUCKET", "")
INPUT_PREFIX = "veo_outputs/ep1_01_emma_hook/"
OUTPUT_PREFIX = f"gs://{GCS_BUCKET}/veo_outputs/_test_extend/"

CONTINUATION_PROMPT = (
    "Seamless continuation of the previous video in the same warm bedroom. "
    "The 23-year-old curvy woman in the oversized grey hoodie looks up slightly "
    "from the camera with a small tired half-smile, shifts on the rug, and speaks "
    "naturally with clear lip-sync: \"Seriously, I just want to see how it looks "
    "on my actual body first.\" Subtle handheld camera, natural bedroom lighting, "
    "clean spoken dialogue only, zero background music, zero text, zero UI overlays."
)


def step1_sdk() -> int:
    import google.genai as genai
    from google.genai import types

    print(f"google-genai version: {getattr(genai, '__version__', 'unknown')}")

    for cls_name in ("GenerateVideosSource", "GenerateVideosConfig", "Video"):
        cls = getattr(types, cls_name, None)
        if cls is None:
            print(f"{cls_name}: NOT FOUND")
            continue
        fields = getattr(cls, "model_fields", {})
        print(f"\n[{cls_name}] ({len(fields)} fields):")
        for fname, finfo in fields.items():
            ann = getattr(finfo, "annotation", None)
            print(f"  - {fname}: {ann}")

    src_fields = getattr(types.GenerateVideosSource, "model_fields", {})
    cfg_fields = getattr(types.GenerateVideosConfig, "model_fields", {})
    highlights = {
        "source.video": "video" in src_fields,
        "source.image": "image" in src_fields,
        "config.reference_images": "reference_images" in cfg_fields,
        "config.last_frame": "last_frame" in cfg_fields,
        "config.generate_audio": "generate_audio" in cfg_fields,
        "config.aspect_ratio": "aspect_ratio" in cfg_fields,
        "config.duration_seconds": "duration_seconds" in cfg_fields,
    }
    print("\n[Key Support Summary]")
    for k, v in highlights.items():
        print(f"  {k}: {v}")
    return 0


def find_latest_input_mp4() -> str:
    from google.cloud import storage

    client = storage.Client(project=PROJECT_ID)
    blobs = [
        b for b in client.list_blobs(GCS_BUCKET, prefix=INPUT_PREFIX)
        if b.name.lower().endswith(".mp4")
    ]
    if not blobs:
        raise FileNotFoundError(f"No .mp4 found under gs://{GCS_BUCKET}/{INPUT_PREFIX}")
    blobs.sort(key=lambda b: b.updated or 0, reverse=True)
    return f"gs://{GCS_BUCKET}/{blobs[0].name}"


def download_from_gcs(gcs_uri: str, local_path: Path) -> None:
    from google.cloud import storage

    rest = gcs_uri[5:]
    bucket_name, blob_name = rest.split("/", 1)
    client = storage.Client(project=PROJECT_ID)
    local_path.parent.mkdir(parents=True, exist_ok=True)
    client.bucket(bucket_name).blob(blob_name).download_to_filename(str(local_path))


def ffprobe_info(path: Path) -> dict:
    out = subprocess.check_output(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,sample_rate,channels:format=duration,size",
            "-of", "json",
            str(path),
        ],
        text=True,
    )
    return json.loads(out)


def step2_extend(out_dir: Path) -> int:
    from google import genai
    from google.genai import types

    if "video" not in getattr(types.GenerateVideosSource, "model_fields", {}):
        log_result("test_extend", "SKIPPED", "GenerateVideosSource has no 'video' field")
        return 2

    try:
        input_uri = find_latest_input_mp4()
        log_result("test_extend", "INPUT", input_uri)

        client = genai.Client(vertexai=True, project=PROJECT_ID, location=VEO_LOCATION)
        operation = client.models.generate_videos(
            model=VEO_MODEL,
            source=types.GenerateVideosSource(
                prompt=CONTINUATION_PROMPT,
                video=types.Video(uri=input_uri, mime_type="video/mp4"),
            ),
            config=types.GenerateVideosConfig(
                aspect_ratio="9:16",
                number_of_videos=1,
                generate_audio=True,
                output_gcs_uri=OUTPUT_PREFIX,
            ),
        )

        while not operation.done:
            time.sleep(15)
            operation = client.operations.get(operation)

        if getattr(operation, "error", None):
            log_result("test_extend", "ERROR", trunc_err(operation.error, 300))
            return 1

        vids = getattr(operation.response, "generated_videos", None) or []
        if not vids or not getattr(vids[0].video, "uri", None):
            log_result("test_extend", "ERROR", "Veo returned no output GCS video URI")
            return 1

        out_uri = vids[0].video.uri
        local_mp4 = out_dir / "test_extend_output.mp4"
        download_from_gcs(out_uri, local_mp4)

        info = ffprobe_info(local_mp4)
        dur = float((info.get("format") or {}).get("duration") or 0.0)
        v_streams = [s for s in info.get("streams", []) if s.get("codec_type") == "video"]
        a_streams = [s for s in info.get("streams", []) if s.get("codec_type") == "audio"]
        w = v_streams[0].get("width", 0) if v_streams else 0
        h = v_streams[0].get("height", 0) if v_streams else 0
        has_audio = len(a_streams) > 0
        size_mb = local_mp4.stat().st_size / (1024 * 1024)

        log_result(
            "test_extend",
            "OK",
            f"dur={dur:.2f}s | {w}x{h} | audio={has_audio} | {size_mb:.2f}MB | gcs={out_uri}",
        )
        print(f"LOCAL_MP4: {local_mp4}")
        return 0
    except Exception as exc:
        log_result("test_extend", "ERROR", trunc_err(exc, 300))
        return 1


def step4_list_models() -> int:
    from google import genai

    for loc in ("us-central1", "global"):
        print(f"\n[Veo models in {PROJECT_ID} / {loc}]")
        try:
            client = genai.Client(vertexai=True, project=PROJECT_ID, location=loc)
            found = []
            for m in client.models.list():
                name = getattr(m, "name", "") or ""
                if "veo" in name.lower():
                    found.append(name)
            if found:
                for name in sorted(set(found)):
                    print(f"  - {name}")
            else:
                print("  (none returned by models.list)")
        except Exception as exc:
            print(f"  ERROR: {trunc_err(exc, 300)}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Probe Vertex AI Veo 3.1 Video Extension")
    parser.add_argument("--step1-sdk", action="store_true")
    parser.add_argument("--step2-extend", action="store_true")
    parser.add_argument("--step4-list-models", action="store_true")
    parser.add_argument(
        "--out-dir",
        default="/tmp/veo_extend_probe",
        help="Directory to download test output MP4 for ffprobe/QA",
    )
    args = parser.parse_args()

    if args.step1_sdk:
        return step1_sdk()
    if args.step2_extend:
        return step2_extend(Path(args.out_dir))
    if args.step4_list_models:
        return step4_list_models()

    parser.print_help()
    return 1


if __name__ == "__main__":
    sys.exit(main())
