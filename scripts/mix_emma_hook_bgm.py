#!/usr/bin/env python3
"""Layer a slow, dreamy, whisper-soft C-major ballad bed (warm piano/Rhodes
rolls + airy pad + sparse celesta droplets, no percussion) under a dry
spoken/sung vocal track.

Enforces AGENT.md:
- Deterministic RNG seed (42), Zero Base64, 1-line summary log, fail-fast exit 1.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
import tempfile
import wave
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent

SR = 48000
DUR_SEC = 4.00
N_SAMPLES = int(SR * DUR_SEC)


def _add_stereo(
    left: np.ndarray,
    right: np.ndarray,
    i0: int,
    sig: np.ndarray,
    pan: float = 0.5,
) -> None:
    if i0 >= N_SAMPLES:
        return
    n = min(len(sig), N_SAMPLES - i0)
    if n <= 0:
        return
    gain_l = np.cos(pan * np.pi * 0.5) * 1.4142
    gain_r = np.sin(pan * np.pi * 0.5) * 1.4142
    left[i0 : i0 + n] += sig[:n] * gain_l
    right[i0 : i0 + n] += sig[:n] * gain_r


def _read_stereo_pcm(path: Path) -> tuple[np.ndarray, np.ndarray]:
    if not path.exists():
        raise FileNotFoundError(f"Missing dry vocal source: {path}")
    raw = subprocess.check_output(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            str(path),
            "-ar",
            str(SR),
            "-ac",
            "2",
            "-f",
            "f32le",
            "-",
        ]
    )
    arr = np.frombuffer(raw, dtype=np.float32).astype(np.float64).reshape(-1, 2)
    out = np.zeros((N_SAMPLES, 2), dtype=np.float64)
    n = min(len(arr), N_SAMPLES)
    out[:n] = arr[:n]
    return out[:, 0], out[:, 1]


def _smooth_envelope(mono: np.ndarray, win_ms: float = 150.0) -> np.ndarray:
    win = max(1, int(SR * win_ms / 1000.0))
    kernel = np.ones(win, dtype=np.float64) / win
    power = np.convolve(mono * mono, kernel, mode="same")
    return np.sqrt(np.maximum(0.0, power))


def synth_dreamy_bed() -> tuple[np.ndarray, np.ndarray]:
    left = np.zeros(N_SAMPLES, dtype=np.float64)
    right = np.zeros(N_SAMPLES, dtype=np.float64)

    # Slow, flowing C-major ballad harmony aligned with Emma's slow vocal phrasing:
    # 0.00-1.50s: Cmaj9 ("Twenty takes": D4 -> E4 -> G4)
    # 1.45-2.45s: Fmaj9 ("still... look": C5 -> A4 -> G4)
    # 2.38-2.92s: Dm9   ("so": E4 -> D4)
    # 2.86-3.42s: G6    ("stiff": C4 -> B3)
    # 3.32-4.00s: Cmaj9 (warm floating resolve)
    chords = [
        (0.00, 1.55, 130.81, [196.00, 246.94, 293.66, 329.63]),  # Cmaj9
        (1.42, 1.05, 87.31,  [174.61, 220.00, 261.63, 329.63]),  # Fmaj9
        (2.35, 0.62, 146.83, [220.00, 261.63, 329.63, 349.23]),  # Dm9
        (2.85, 0.62, 98.00,  [196.00, 246.94, 293.66, 329.63]),  # G6
        (3.30, 0.70, 130.81, [196.00, 246.94, 329.63, 392.00]),  # Cmaj9 resolve
    ]

    # 1. Slow rolled felt-piano / Rhodes chords + warm airy pad (zero percussion)
    for onset, dur, bass_hz, notes_hz in chords:
        i0 = int(onset * SR)
        clen = min(N_SAMPLES - i0, int((dur + 0.45) * SR))
        if clen <= 0:
            continue
        ct = np.arange(clen, dtype=np.float64) / SR
        pad_atk = np.minimum(1.0, ct / 0.16)
        rel_start = max(0.15, dur - 0.12)
        rel = np.where(ct > rel_start, np.exp(-(ct - rel_start) * 3.2), 1.0)
        pad_env = pad_atk * np.exp(-ct * 0.55) * rel

        sig_l = np.zeros(clen, dtype=np.float64)
        sig_r = np.zeros(clen, dtype=np.float64)
        # Slow, gentle stereo shimmer
        lfo_l = 0.94 + 0.06 * np.sin(2.0 * np.pi * 1.6 * ct)
        lfo_r = 0.94 + 0.06 * np.sin(2.0 * np.pi * 1.6 * ct + np.pi * 0.5)

        for idx, f in enumerate(notes_hz):
            detune = 1.0 + (0.0016 if idx % 2 == 0 else -0.0016)
            # Slow harp/piano roll (48ms between chord tones) for a tender, unhurried feel
            delay_s = idx * 0.048
            nt = np.maximum(0.0, ct - delay_s)
            mask = (ct >= delay_s).astype(np.float64)
            note_atk = np.minimum(1.0, nt / 0.035)
            note_dec = np.exp(-nt * 0.95)
            warm_overtone = np.exp(-nt * 4.5)
            vl = (
                1.00 * np.sin(2.0 * np.pi * f * nt)
                + 0.14 * np.sin(2.0 * np.pi * (f * 2.0) * nt) * warm_overtone
            ) * mask * note_atk * note_dec
            vr = (
                1.00 * np.sin(2.0 * np.pi * (f * detune) * nt + 0.30)
                + 0.14 * np.sin(2.0 * np.pi * (f * 2.0 * detune) * nt) * warm_overtone
            ) * mask * note_atk * note_dec
            sig_l += vl
            sig_r += vr

        left[i0 : i0 + clen] += sig_l * rel * lfo_l * 0.15
        right[i0 : i0 + clen] += sig_r * rel * lfo_r * 0.15

        # Soft, deep warm root swell
        bass = (
            1.0 * np.sin(2.0 * np.pi * bass_hz * ct)
            + 0.12 * np.sin(2.0 * np.pi * (bass_hz * 2.0) * ct)
        ) * pad_env * 0.14
        left[i0 : i0 + clen] += bass
        right[i0 : i0 + clen] += bass

    # 2. Very sparse, slow, tender celesta droplets (6 floating notes across 4.0s)
    droplets = [
        (0.08, 523.25, 0.36),  # C5
        (0.82, 783.99, 0.64),  # G5 (echoing "takes")
        (1.52, 659.25, 0.38),  # E5 (soft harmony under "still")
        (2.22, 587.33, 0.62),  # D5
        (2.92, 493.88, 0.40),  # B4 (gentle resonance on "stiff")
        (3.40, 523.25, 0.56),  # C5 (warm resolving bell)
    ]
    for onset, f0, pan in droplets:
        i0 = int(onset * SR)
        plen = min(N_SAMPLES - i0, int(0.95 * SR))
        if plen <= 0:
            continue
        pt = np.arange(plen, dtype=np.float64) / SR
        penv = np.minimum(1.0, pt / 0.018) * np.exp(-pt * 3.0)
        bell = (
            1.00 * np.sin(2.0 * np.pi * f0 * pt)
            + 0.16 * np.sin(2.0 * np.pi * (f0 * 2.0) * pt) * np.exp(-pt * 7.0)
        ) * penv * 0.055
        _add_stereo(left, right, i0, bell, pan=pan)

    # Smooth, gentle boundary fades
    fade_in = int(0.10 * SR)
    fade_out = int(0.45 * SR)
    left[:fade_in] *= np.linspace(0.0, 1.0, fade_in)
    right[:fade_in] *= np.linspace(0.0, 1.0, fade_in)
    left[-fade_out:] *= np.linspace(1.0, 0.0, fade_out)
    right[-fade_out:] *= np.linspace(1.0, 0.0, fade_out)

    # Normalize bed to whisper-soft reference RMS (-30 dBFS)
    bed_rms = float(np.sqrt(0.5 * (np.mean(left**2) + np.mean(right**2))))
    if bed_rms > 0.0:
        target_rms = 10.0 ** (-30.0 / 20.0)
        scale = target_rms / bed_rms
        left *= scale
        right *= scale

    return left, right


def mix_vocal_and_bgm(dry_vocal_mp3: Path, out_mp3: Path) -> None:
    vox_l, vox_r = _read_stereo_pcm(dry_vocal_mp3)
    bed_l, bed_r = synth_dreamy_bed()

    # Smooth vocal-presence ducking (~2.5 dB softer while Emma sings)
    vox_mono = 0.5 * (vox_l + vox_r)
    vox_env = _smooth_envelope(vox_mono, win_ms=150.0)
    env_norm = np.clip(vox_env / (np.max(vox_env) + 1e-9), 0.0, 1.0)
    duck = 1.0 - 0.25 * env_norm

    # Whisper-soft bed under crisp, unmasked vocal
    bed_gain = 0.80
    mix_l = vox_l + bed_l * duck * bed_gain
    mix_r = vox_r + bed_r * duck * bed_gain

    stereo = np.stack([mix_l, mix_r], axis=1)
    # Gentle safety soft-clip + peak normalize to -2.0 dBFS (0.79)
    stereo = np.tanh(stereo * 1.03) / np.tanh(1.03)
    peak = float(np.max(np.abs(stereo)))
    if peak > 0.0:
        stereo = stereo * (0.79 / peak)

    pcm = np.clip(stereo * 32767.0, -32767.0, 32767.0).astype("<i2")

    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        wav_path = Path(tmp.name)

    try:
        with wave.open(str(wav_path), "wb") as wf:
            wf.setnchannels(2)
            wf.setsampwidth(2)
            wf.setframerate(SR)
            wf.writeframes(pcm.tobytes())

        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-i",
                str(wav_path),
                "-c:a",
                "libmp3lame",
                "-b:a",
                "192k",
                "-ar",
                str(SR),
                "-ac",
                "2",
                str(out_mp3),
            ],
            check=True,
        )
    finally:
        if wav_path.exists():
            wav_path.unlink()

    rel_out = out_mp3.relative_to(ROOT) if out_mp3.is_relative_to(ROOT) else out_mp3
    print(
        f"[mix_hook_bgm] OK | Slow dreamy C-major ballad bed (-30 dBFS) + vocal | {DUR_SEC:.2f}s | {SR}Hz stereo | {rel_out}",
        flush=True,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Layer dreamy C-major ballad bed under dry vocal MP3")
    parser.add_argument(
        "--input",
        default=os.environ.get("DRY_VOCAL_INPUT", ""),
        help="Path to dry vocal input audio (or set DRY_VOCAL_INPUT)",
    )
    parser.add_argument(
        "--output",
        default=os.environ.get("HOOK_BGM_OUTPUT", ""),
        help="Output mixed MP3 path (defaults to brands/<brand>/assets/sfx/vo_01_hook.mp3 or public/sfx/vo_01_hook.mp3)",
    )
    parser.add_argument("--brand", default=os.environ.get("BRAND_ID", ""), help="Target brand ID")
    args = parser.parse_args()

    if not args.input:
        print("[mix_hook_bgm] FAIL | Missing --input (or DRY_VOCAL_INPUT)", file=sys.stderr, flush=True)
        return 1

    dry_vocal_path = Path(args.input).expanduser()
    if not dry_vocal_path.is_absolute():
        dry_vocal_path = ROOT / dry_vocal_path

    if args.output:
        out_path = Path(args.output).expanduser()
        if not out_path.is_absolute():
            out_path = ROOT / out_path
    elif args.brand:
        out_path = ROOT / "brands" / args.brand / "assets/sfx/vo_01_hook.mp3"
    else:
        out_path = ROOT / "public/sfx/vo_01_hook.mp3"

    try:
        mix_vocal_and_bgm(dry_vocal_path, out_path)
    except Exception as exc:
        print(f"[mix_hook_bgm] FAIL | {exc}", file=sys.stderr, flush=True)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
