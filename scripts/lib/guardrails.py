"""Shared pipeline guardrails for creative-automation-engine.

Enforces in code:
- retry_with_breaker(fn, max_retries=3): max 3 attempts; on failure writes FAILED +
  truncated error (<= 300 chars) to STATE.json, prints 1-line report, and sys.exit(1).
- resize_ref_image(path, max_dim=1024): resizes reference images before API upload.
- log_result(tag, status, detail): prints strictly 1 compact line, blocking raw JSON,
  SSE payloads, or Base64 strings from stdout.
"""

from __future__ import annotations

import io
import json
import re
import sys
import time
from pathlib import Path
from typing import Any, Callable, TypeVar

T = TypeVar("T")

_BASE64_RE = re.compile(r"(data:image/[^;]+;base64,[A-Za-z0-9+/=]+|[A-Za-z0-9+/]{120,}={0,2})")
_SSE_OR_JSON_RE = re.compile(r"(^\s*data:\s*\{|\{\s*\"[a-zA-Z0-9_]+\"\s*:)")


def trunc_err(msg: Any, limit: int = 300) -> str:
    """Collapse whitespace and truncate error message to <= limit chars."""
    text = " ".join(str(msg).split())
    return text if len(text) <= limit else text[: limit - 3] + "..."


def _sanitize_detail(detail: str) -> str:
    """Block raw JSON, SSE, or Base64 blobs from stdout."""
    one_line = " ".join(str(detail).split())
    if _BASE64_RE.search(one_line):
        one_line = _BASE64_RE.sub("[REDACTED_BASE64]", one_line)
    if _SSE_OR_JSON_RE.search(one_line):
        return "[REDACTED_RAW_PAYLOAD]"
    return trunc_err(one_line, 300)


def log_result(tag: str, status: str, detail: str = "") -> None:
    """Print strictly 1 compact status line; never dump raw JSON, SSE, or Base64."""
    clean_tag = " ".join(str(tag).split())
    clean_status = " ".join(str(status).split())
    if detail:
        print(f"[{clean_tag}] {clean_status} | {_sanitize_detail(detail)}", flush=True)
    else:
        print(f"[{clean_tag}] {clean_status}", flush=True)


def resize_ref_image(path: str | Path, max_dim: int = 1024) -> bytes:
    """Resize reference image so max(width, height) <= max_dim and return JPEG bytes."""
    from PIL import Image

    with Image.open(path) as img:
        if img.mode not in ("RGB", "L"):
            img = img.convert("RGB")
        elif img.mode == "L":
            img = img.convert("RGB")
        w, h = img.size
        if max(w, h) > max_dim:
            scale = max_dim / float(max(w, h))
            img = img.resize((int(w * scale), int(h * scale)), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=92)
        return buf.getvalue()


def record_state_status(
    state_path: Path | None,
    milestone_key: str,
    status: str,
    *,
    shot_id: str | None = None,
    attempts: int | None = None,
    error_msg: str | None = None,
) -> None:
    """Update milestone status in STATE.json."""
    if not state_path or not state_path.exists():
        return
    try:
        state = json.loads(state_path.read_text(encoding="utf-8"))
        ms = (
            state.setdefault("phases", {})
            .setdefault("phase_2_asset_ingestion", {})
            .setdefault("milestones", {})
            .setdefault(milestone_key, {})
        )
        ms["status"] = status
        if shot_id is not None:
            ms["last_shot" if status == "DONE" else "failed_shot"] = shot_id
        if attempts is not None:
            ms["attempts"] = attempts
        if error_msg is not None:
            ms["last_error"] = trunc_err(error_msg, 300)
        elif status == "DONE":
            ms.pop("last_error", None)
        state_path.write_text(json.dumps(state, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    except Exception:
        pass


def retry_with_breaker(
    fn: Callable[[], T],
    max_retries: int = 3,
    *,
    shot_id: str = "unknown",
    milestone_key: str = "task_3_3_veo_video_generation",
    state_path: Path | None = None,
    backoff_sec: float = 3.0,
) -> T:
    """Retry fn up to max_retries times; on exhaustion write FAILED to STATE.json and exit(1)."""
    last_exc: Exception | None = None
    for attempt in range(1, max_retries + 1):
        try:
            return fn()
        except Exception as exc:
            last_exc = exc
            if attempt < max_retries:
                time.sleep(backoff_sec * attempt)

    err_short = trunc_err(last_exc or "Unknown error", 300)
    record_state_status(
        state_path,
        milestone_key,
        "FAILED",
        shot_id=shot_id,
        attempts=max_retries,
        error_msg=err_short,
    )
    log_result(shot_id, "FAILED", f"attempts={max_retries}/{max_retries} | {err_short}")
    sys.exit(1)
