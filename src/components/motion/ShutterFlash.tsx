import React from 'react';

export interface ShutterFlashProps {
  progress: number;
  flashAt?: number;                 // Mốc kích hoạt 0.0 -> 1.0 (mặc định: 0.0)
  flashWidth?: number;              // Độ rộng xung (mặc định: 0.06)
  peakOpacity?: number;             // Mặc định: 0.92
  flashColor?: string;              // Mặc định: var(--cap-flash-white, #FFFFFF)
  blendMode?: 'normal' | 'screen' | 'overlay'; // Mặc định: 'screen'
  className?: string;
  style?: React.CSSProperties;
}

const clamp01 = (val: number): number => {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1, val));
};

const easeOutQuad = (t: number): number => {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x);
};

export const ShutterFlash: React.FC<ShutterFlashProps> = ({
  progress,
  flashAt = 0.0,
  flashWidth = 0.06,
  peakOpacity = 0.92,
  flashColor = 'var(--cap-flash-white, #FFFFFF)',
  blendMode = 'screen',
  className,
  style,
}) => {
  const p = clamp01(progress);
  const start = clamp01(flashAt);
  const width = Number.isFinite(flashWidth) ? Math.max(0.001, flashWidth) : 0.06;
  const peak = clamp01(peakOpacity);

  let opacity = 0;

  if (p >= start && p <= start + width) {
    const localT = clamp01((p - start) / width);
    const attackEnd = 0.25;

    if (localT <= attackEnd) {
      // Rapid shutter flash attack reaching peakOpacity at 25% of pulse width
      const attackT = localT / attackEnd;
      opacity = peak * easeOutQuad(attackT);
    } else {
      // Natural exponential falloff: Math.pow(1 - decayT, 2.2)
      const decayT = (localT - attackEnd) / (1 - attackEnd);
      opacity = peak * Math.pow(Math.max(0, 1 - decayT), 2.2);
    }
  }

  return (
    <div
      aria-hidden="true"
      className={className}
      style={{
        position: 'absolute',
        inset: 0,
        backgroundColor: flashColor,
        mixBlendMode: blendMode,
        opacity: Number(opacity.toFixed(4)),
        pointerEvents: 'none',
        willChange: 'opacity',
        ...style,
      }}
    />
  );
};

export default ShutterFlash;
