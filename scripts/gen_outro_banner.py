#!/usr/bin/env python3
"""Generate the static 9:16 luxury studio backdrop banner for Act 4 Outro via Hydrogen.

Enforces AGENT.md:
- Zero Base64 stdout/stderr output.
- Hydrogen default (gemini-nano-banana-2.1).
- Circuit Breaker max 3 attempts, 1-line summary log.
"""

from __future__ import annotations

import argparse
import io
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.lib.guardrails import log_result, retry_with_breaker

PROJECT_ID = os.environ.get("GCP_PROJECT_ID", "")
VERTEX_LOCATION = os.environ.get("VERTEX_IMAGE_LOCATION", "global")
MODEL_NAME = "gemini-nano-banana-2.1"
STATE_PATH = ROOT / "STATE.json"
OUT_PATH = ROOT / "public/flow_plates/outro_static_banner.png"

DEFAULT_PROMPT = (
    "Sleek luxury dark-mode fashion AI studio backdrop in deep obsidian (#0B0D13) with soft "
    "volumetric accent and warm champagne rim light streaks, subtle abstract "
    "geometric light bokeh, clean uncluttered editorial atmosphere, zero people, zero text, zero UI."
)


def generate_banner(out_path: Path = OUT_PATH, prompt: str = DEFAULT_PROMPT) -> None:
    if not PROJECT_ID:
        raise RuntimeError("Missing GCP_PROJECT_ID environment variable")
    from google import genai
    from google.genai import types
    from PIL import Image

    client = genai.Client(vertexai=True, project=PROJECT_ID, location=VERTEX_LOCATION)
    resp = client.models.generate_content(
        model=MODEL_NAME,
        contents=[prompt],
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
        raise RuntimeError("empty image response from Hydrogen")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(io.BytesIO(img_bytes))
    im.save(out_path, format="PNG")
    mb = out_path.stat().st_size / (1024 * 1024)
    rel_out = out_path.relative_to(ROOT) if out_path.is_relative_to(ROOT) else out_path
    log_result(
        "outro_static_banner",
        "OK",
        f"hydrogen({MODEL_NAME}) | {im.width}x{im.height} | {mb:.1f}MB | {rel_out}",
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate static 9:16 outro backdrop banner")
    parser.add_argument("--brand", default="", help="Target brand ID under brands/<brand_id>/")
    parser.add_argument("--output", default="", help="Custom output PNG path")
    parser.add_argument("--prompt", default=DEFAULT_PROMPT, help="Banner generation prompt")
    args = parser.parse_args()

    target_out = (
        Path(args.output)
        if args.output
        else (ROOT / "brands" / args.brand / "assets/outro_static_banner.png" if args.brand else OUT_PATH)
    )
    if not target_out.is_absolute():
        target_out = ROOT / target_out
    target_state = ROOT / "out" / args.brand / "state.json" if args.brand else STATE_PATH

    retry_with_breaker(
        lambda: generate_banner(out_path=target_out, prompt=args.prompt),
        max_retries=3,
        shot_id="outro_static_banner",
        milestone_key="task_3_2_stills_generation",
        state_path=target_state,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
