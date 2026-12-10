import React from 'react';

export interface HandheldShakeProps {
  progress: number;
  children: React.ReactNode;
  intensity?: number;               // Biên độ dịch chuyển px (mặc định: 12)
  rotationIntensityDeg?: number;    // Biên độ xoay độ (mặc định: 0.8)
  frequency?: number;               // Tần số dao động theo chu kỳ (mặc định: 8)
  seed?: number;                    // Seed cố định (mặc định: 42)
  edgeScaleCompensation?: boolean;  // Mặc định: true
  className?: string;
  style?: React.CSSProperties;
}

const clamp01 = (val: number): number => {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1, val));
};

const fadeQuintic = (t: number): number =>
  t * t * t * (t * (t * 6 - 15) + 10);

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * Pure 32-bit integer hash returning deterministic value in [-1, 1].
 */
const hash2D = (ix: number, iy: number, seed: number): number => {
  let h = Math.imul(ix | 0, 374761393);
  h = (h + Math.imul(iy | 0, 668265263)) | 0;
  h = (h + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  // Map unsigned 32-bit integer to [-1, 1]
  return ((h >>> 0) / 2147483647.5) - 1;
};

/**
 * Pure mathematical 2D deterministic value noise in [-1, 1].
 * Zero Math.random(), 100% reproducible per frame.
 */
export const deterministicNoise2D = (
  x: number,
  y: number,
  seed: number = 42
): number => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;

  const u = fadeQuintic(fx);
  const v = fadeQuintic(fy);

  const n00 = hash2D(ix, iy, seed);
  const n10 = hash2D(ix + 1, iy, seed);
  const n01 = hash2D(ix, iy + 1, seed);
  const n11 = hash2D(ix + 1, iy + 1, seed);

  const nx0 = lerp(n00, n10, u);
  const nx1 = lerp(n01, n11, u);
  return lerp(nx0, nx1, v);
};

/**
 * 2-octave fBm combining slow handheld sway with subtle micro-tremor.
 */
const organicShakeChannel = (t: number, yOffset: number, seed: number): number => {
  const primary = deterministicNoise2D(t, yOffset, seed);
  const micro = deterministicNoise2D(t * 2.13 + 7.4, yOffset + 3.1, seed + 53);
  return (primary * 0.72 + micro * 0.28);
};

export const HandheldShake: React.FC<HandheldShakeProps> = ({
  progress,
  children,
  intensity = 12,
  rotationIntensityDeg = 0.8,
  frequency = 8,
  seed = 42,
  edgeScaleCompensation = true,
  className,
  style,
}) => {
  const p = clamp01(progress);
  const safeIntensity = Number.isFinite(intensity) ? Math.max(0, intensity) : 12;
  const safeRotation = Number.isFinite(rotationIntensityDeg)
    ? Math.max(0, rotationIntensityDeg)
    : 0.8;
  const safeFrequency = Number.isFinite(frequency) ? Math.max(0, frequency) : 8;
  const safeSeed = Number.isFinite(seed) ? Math.floor(seed) : 42;

  const t = p * safeFrequency;

  // 3 decorrelated phase-shifted channels to avoid mechanical sinusoidal loops
  const translateX =
    organicShakeChannel(t, 1.37, safeSeed) * safeIntensity;
  const translateY =
    organicShakeChannel(t + 17.31, 4.91, safeSeed + 101) * safeIntensity;
  const rotateDeg =
    organicShakeChannel(t * 0.78 + 31.7, 9.13, safeSeed + 257) * safeRotation;

  // Conservative overscan scale so shifted/rotated edges never expose black margins
  const scale = edgeScaleCompensation
    ? 1 + (safeIntensity * 2.4) / 1000 + safeRotation * 0.018
    : 1;

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        ...style,
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          transform: `translate3d(${translateX.toFixed(3)}px, ${translateY.toFixed(3)}px, 0) rotate(${rotateDeg.toFixed(4)}deg) scale(${scale.toFixed(4)})`,
          transformOrigin: 'center center',
          willChange: 'transform',
        }}
      >
        {children}
      </div>
    </div>
  );
};

export default HandheldShake;
