#!/usr/bin/env python3
"""Synthesize a chic, upbeat 124 BPM Fashion Runway / Holiday House BGM (5.20s stereo).

Enforces AGENT.md:
- Deterministic RNG seed (42), Zero Base64, 1-line summary log.
"""

from __future__ import annotations

from pathlib import Path
import subprocess
import tempfile
import wave
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT_MP3 = ROOT / "public/sfx/bgm_holiday_outro.mp3"

SR = 48000
DUR_SEC = 5.20
N_SAMPLES = int(SR * DUR_SEC)

BPM = 124.0
BEAT_SEC = 60.0 / BPM          # ~0.48387s
STEP16_SEC = BEAT_SEC / 4.0    # ~0.12097s


def _add_stereo(
    left: np.ndarray,
    right: np.ndarray,
    i0: int,
    sig: np.ndarray,
    pan: float = 0.5,
) -> None:
    """Mix a mono signal into stereo buffers at sample offset i0 (pan: 0=L, 1=R)."""
    if i0 >= N_SAMPLES:
        return
    n = min(len(sig), N_SAMPLES - i0)
    if n <= 0:
        return
    gain_l = np.cos(pan * np.pi * 0.5) * 1.4142
    gain_r = np.sin(pan * np.pi * 0.5) * 1.4142
    left[i0 : i0 + n] += sig[:n] * gain_l
    right[i0 : i0 + n] += sig[:n] * gain_r


def synth_bgm() -> None:
    rng = np.random.default_rng(42)
    t = np.linspace(0.0, DUR_SEC, N_SAMPLES, endpoint=False, dtype=np.float64)
    left = np.zeros(N_SAMPLES, dtype=np.float64)
    right = np.zeros(N_SAMPLES, dtype=np.float64)

    # Sidechain pump envelope locked to 4-on-the-floor quarter notes (duck -> swell)
    beat_phase = np.mod(t, BEAT_SEC) / BEAT_SEC
    sidechain = 0.64 + 0.36 * (1.0 - np.exp(-beat_phase * 7.5))

    # ------------------------------------------------------------------
    # 1. PUNCHY 4-ON-THE-FLOOR FASHION HOUSE KICK
    # ------------------------------------------------------------------
    num_beats = int(DUR_SEC / BEAT_SEC) + 1
    kick_len = int(0.24 * SR)
    kt = np.arange(kick_len, dtype=np.float64) / SR
    # Smooth pitch sweep 155Hz -> 46Hz
    kick_freq = 46.0 + 109.0 * np.exp(-kt * 38.0)
    kick_phase = 2.0 * np.pi * np.cumsum(kick_freq) / SR
    kick_body = np.sin(kick_phase) * np.exp(-kt * 11.5)
    kick_click = np.sin(2.0 * np.pi * 1650.0 * kt) * np.exp(-kt * 180.0) * 0.24
    kick = np.tanh((kick_body + kick_click) * 1.35) * 0.68

    for b in range(num_beats):
        i0 = int(b * BEAT_SEC * SR)
        _add_stereo(left, right, i0, kick, pan=0.5)

    # ------------------------------------------------------------------
    # 2. CRISP LAYERED CLAP / SNARE ON BEATS 2 & 4
    # ------------------------------------------------------------------
    clap_len = int(0.19 * SR)
    ct = np.arange(clap_len, dtype=np.float64) / SR
    for b in range(1, num_beats, 2):
        i0 = int(b * BEAT_SEC * SR)
        n_src = rng.normal(0.0, 1.0, clap_len)
        # Band-emphasize clap crack via simple difference + moving average
        hp = np.diff(n_src, prepend=0.0)
        bp = hp - 0.35 * np.roll(hp, 2)
        clap_env = (
            np.exp(-ct * 22.0)
            + 0.75 * np.exp(-np.maximum(0.0, ct - 0.011) * 34.0) * (ct >= 0.011)
            + 0.55 * np.exp(-np.maximum(0.0, ct - 0.022) * 26.0) * (ct >= 0.022)
        )
        snare_body = np.sin(2.0 * np.pi * 215.0 * ct) * np.exp(-ct * 36.0) * 0.28
        clap_sig = (bp * clap_env * 0.24 + snare_body) * 0.75
        _add_stereo(left, right, i0, clap_sig, pan=0.52)

    # ------------------------------------------------------------------
    # 3. SYNCOPATED 16TH HI-HATS + SUBTLE AIRY SLEIGH-BELL SHIMMER
    # ------------------------------------------------------------------
    num_steps = int(DUR_SEC / STEP16_SEC) + 1
    shimmer_freqs = [6350.0, 7820.0, 9410.0, 11100.0]
    for s in range(num_steps):
        onset = s * STEP16_SEC
        if onset >= DUR_SEC:
            break
        i0 = int(onset * SR)
        sub = s % 4
        # Off-beat eighth (sub == 2) gets open house hat + delicate festive shimmer
        if sub == 2:
            hlen = int(0.15 * SR)
            ht = np.arange(hlen, dtype=np.float64) / SR
            n_h = rng.normal(0.0, 1.0, hlen)
            hp_h = np.diff(np.diff(n_h, prepend=0.0), prepend=0.0)
            open_hat = hp_h * np.minimum(1.0, ht / 0.003) * np.exp(-ht * 19.0) * 0.13
            # Airy metallic holiday sparkle (subtle chic texture, zero cheesy bells)
            shimmer = sum(
                np.sin(2.0 * np.pi * (f + rng.uniform(-25.0, 25.0)) * ht)
                for f in shimmer_freqs
            ) * 0.25
            shimmer_sig = shimmer * np.minimum(1.0, ht / 0.005) * np.exp(-ht * 24.0) * 0.055
            pan_h = 0.62 if (s // 4) % 2 == 0 else 0.38
            _add_stereo(left, right, i0, open_hat + shimmer_sig, pan=pan_h)
        elif sub in (0, 3):
            hlen = int(0.055 * SR)
            ht = np.arange(hlen, dtype=np.float64) / SR
            n_h = rng.normal(0.0, 1.0, hlen)
            hp_h = np.diff(np.diff(n_h, prepend=0.0), prepend=0.0)
            vel = 0.065 if sub == 0 else 0.095
            closed_hat = hp_h * np.minimum(1.0, ht / 0.002) * np.exp(-ht * 68.0) * vel
            _add_stereo(left, right, i0, closed_hat, pan=0.45 if sub == 0 else 0.58)

    # ------------------------------------------------------------------
    # 4. BOUNCY F# MINOR FASHION HOUSE OCTAVE BASSLINE
    # ------------------------------------------------------------------
    # Progression across 16th steps (2-bar loop = 32 steps, repeats cleanly):
    # Bar 1: F#m7 (steps 0..7) -> Dmaj7 (steps 8..15)
    # Bar 2: Bm7  (steps 16..23) -> C#m7 (steps 24..31)
    bass_pattern_hz = [
        # F#m7: F#2(92.5), rest, F#3(185.0), F#2, rest, A2(110.0), F#3, E2(82.41)
        (0, 92.50, 0.22), (2, 185.00, 0.14), (3, 92.50, 0.16),
        (5, 110.00, 0.16), (6, 185.00, 0.14), (7, 110.00, 0.12),
        # Dmaj7: D2(73.42), D3(146.83), D2, F#2(92.50), A2(110.00)
        (8, 73.42, 0.22), (10, 146.83, 0.14), (11, 73.42, 0.16),
        (13, 92.50, 0.16), (14, 146.83, 0.14), (15, 110.00, 0.12),
        # Bm7: B1(61.74), B2(123.47), B1, D2(73.42), F#2(92.50)
        (16, 61.74, 0.22), (18, 123.47, 0.14), (19, 61.74, 0.16),
        (21, 73.42, 0.16), (22, 123.47, 0.14), (23, 92.50, 0.12),
        # C#m7: C#2(69.30), C#3(138.59), C#2, E2(82.41), G#2(103.83)
        (24, 69.30, 0.22), (26, 138.59, 0.14), (27, 69.30, 0.16),
        (29, 82.41, 0.16), (30, 138.59, 0.14), (31, 103.83, 0.12),
    ]
    bass_buf = np.zeros(N_SAMPLES, dtype=np.float64)
    for bar_offset in (0, 32):
        for step_idx, f0, dur_s in bass_pattern_hz:
            onset = (bar_offset + step_idx) * STEP16_SEC
            if onset >= DUR_SEC - 0.03:
                continue
            i0 = int(onset * SR)
            blen = min(N_SAMPLES - i0, int(dur_s * SR))
            bt = np.arange(blen, dtype=np.float64) / SR
            env = np.minimum(1.0, bt / 0.006) * np.exp(-bt * 8.5)
            # Warm analog house bass (sub + punchy 2nd/3rd harmonics with fast filter decay)
            filt_env = np.exp(-bt * 18.0)
            tone = (
                1.00 * np.sin(2.0 * np.pi * f0 * bt)
                + 0.48 * np.sin(2.0 * np.pi * (f0 * 2.0) * bt) * (0.35 + 0.65 * filt_env)
                + 0.22 * np.sin(2.0 * np.pi * (f0 * 3.0) * bt) * filt_env
            )
            bass_buf[i0 : i0 + blen] += np.tanh(tone * 1.15) * env * 0.34

    bass_buf *= sidechain
    left += bass_buf
    right += bass_buf

    # ------------------------------------------------------------------
    # 5. CHIC FILTERED HOUSE CHORD STABS & OFF-BEAT PLUCKS (F#m9 -> Dmaj9 -> Bm7 -> C#m7)
    # ------------------------------------------------------------------
    chord_voicings = [
        # (start_step_in_32, chord_freqs_hz)
        (0, [185.00, 220.00, 277.18, 329.63, 415.30]),   # F#m9
        (8, [146.83, 220.00, 277.18, 329.63, 369.99]),   # Dmaj9
        (16, [123.47, 185.00, 220.00, 293.66, 369.99]),  # Bm9
        (24, [138.59, 207.65, 246.94, 329.63, 415.30]),  # C#m7(add9)
    ]
    stab_offsets = [2, 5, 7]  # Syncopated off-beat house stabs per 8-step half-bar
    chords_l = np.zeros(N_SAMPLES, dtype=np.float64)
    chords_r = np.zeros(N_SAMPLES, dtype=np.float64)

    for bar_offset in (0, 32):
        for base_step, freqs in chord_voicings:
            for j, rel in enumerate(stab_offsets):
                onset = (bar_offset + base_step + rel) * STEP16_SEC
                if onset >= DUR_SEC - 0.04:
                    continue
                i0 = int(onset * SR)
                slen = min(N_SAMPLES - i0, int(0.30 * SR))
                st = np.arange(slen, dtype=np.float64) / SR
                env = np.minimum(1.0, st / 0.008) * np.exp(-st * (10.5 if j == 0 else 14.0))
                bright_env = np.exp(-st * 22.0)
                sig_l = np.zeros(slen, dtype=np.float64)
                sig_r = np.zeros(slen, dtype=np.float64)
                for k, f in enumerate(freqs):
                    # Subtle chorus detune left vs right for wide fashion-house stereo sheen
                    detune = 1.0 + (0.0018 if k % 2 == 0 else -0.0018)
                    vl = (
                        np.sin(2.0 * np.pi * f * st)
                        + 0.30 * np.sin(2.0 * np.pi * (f * 2.0) * st) * bright_env
                        + 0.10 * np.sin(2.0 * np.pi * (f * 3.0) * st) * (bright_env ** 2)
                    )
                    vr = (
                        np.sin(2.0 * np.pi * (f * detune) * st + 0.35)
                        + 0.30 * np.sin(2.0 * np.pi * (f * 2.0 * detune) * st) * bright_env
                        + 0.10 * np.sin(2.0 * np.pi * (f * 3.0 * detune) * st) * (bright_env ** 2)
                    )
                    sig_l += vl
                    sig_r += vr
                gain = (0.11 if j == 0 else 0.085)
                chords_l[i0 : i0 + slen] += sig_l * env * gain
                chords_r[i0 : i0 + slen] += sig_r * env * gain

    # Bright chic runway synth pluck hook (sparse, modern 16th-note motif)
    pluck_notes = [
        (2, 739.99), (6, 830.61), (10, 880.00), (14, 739.99),
        (18, 659.25), (22, 739.99), (26, 830.61), (30, 987.77),
    ]
    for bar_offset in (0, 32):
        for p_idx, (step_idx, f0) in enumerate(pluck_notes):
            onset = (bar_offset + step_idx) * STEP16_SEC
            if onset >= DUR_SEC - 0.05:
                continue
            i0 = int(onset * SR)
            plen = min(N_SAMPLES - i0, int(0.24 * SR))
            pt = np.arange(plen, dtype=np.float64) / SR
            env = np.minimum(1.0, pt / 0.005) * np.exp(-pt * 15.0)
            pluck = (
                1.0 * np.sin(2.0 * np.pi * f0 * pt)
                + 0.35 * np.sin(2.0 * np.pi * (f0 * 2.0) * pt) * np.exp(-pt * 24.0)
            ) * env * 0.12
            pan_p = 0.32 if p_idx % 2 == 0 else 0.68
            _add_stereo(chords_l, chords_r, i0, pluck, pan=pan_p)

    left += chords_l * sidechain
    right += chords_r * sidechain

    # Smooth boundary fades
    fade_in = int(0.03 * SR)
    fade_out = int(0.18 * SR)
    left[:fade_in] *= np.linspace(0.0, 1.0, fade_in)
    right[:fade_in] *= np.linspace(0.0, 1.0, fade_in)
    left[-fade_out:] *= np.linspace(1.0, 0.0, fade_out)
    right[-fade_out:] *= np.linspace(1.0, 0.0, fade_out)

    # Gentle bus soft-clip + peak normalize safely to 0.84 (~ -1.5 dBFS)
    stereo = np.stack([left, right], axis=1)
    stereo = np.tanh(stereo * 1.1)
    peak = float(np.max(np.abs(stereo)))
    if peak > 0.0:
        stereo = stereo * (0.84 / peak)
    pcm = np.clip(stereo * 32767.0, -32767.0, 32767.0).astype("<i2")

    OUT_MP3.parent.mkdir(parents=True, exist_ok=True)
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
                "ffmpeg", "-y", "-v", "error",
                "-i", str(wav_path),
                "-c:a", "libmp3lame",
                "-b:a", "192k",
                "-ar", str(SR),
                "-ac", "2",
                str(OUT_MP3),
            ],
            check=True,
        )
    finally:
        if wav_path.exists():
            wav_path.unlink()

    print(
        f"[bgm_holiday_outro] OK | 124 BPM Fashion House | {DUR_SEC:.2f}s | {SR}Hz stereo | {OUT_MP3.relative_to(ROOT)}",
        flush=True,
    )


if __name__ == "__main__":
    synth_bgm()
