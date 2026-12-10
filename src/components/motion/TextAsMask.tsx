import React from 'react';

export interface TextAsMaskProps {
  /** Animation progress 0.0 -> 1.0 */
  progress?: number;
  /** Foreground typography mask text */
  text: string;
  /** Background layer to reveal inside the text strokes */
  children: React.ReactNode;
  /** Enable dramatic zoom-through portal transition (progress > 0.7) */
  zoomThrough?: boolean;
  /** Font size (e.g. '12vw', '96px') */
  fontSize?: string | number;
  /** Font weight */
  fontWeight?: string | number;
  /** Typography font family */
  fontFamily?: string;
  /** Optional container class */
  className?: string;
  /** Optional container style */
  style?: React.CSSProperties;
}

/**
 * TextAsMask (Tier-1 Universal Primitive)
 * Cinematic typography punch-out mask with optional zoom-through portal kinetics.
 * 100% pure deterministic math, zero external runtime dependencies.
 */
export const TextAsMask: React.FC<TextAsMaskProps> = ({
  progress = 0,
  text,
  children,
  zoomThrough = false,
  fontSize = '12vw',
  fontWeight = 900,
  fontFamily,
  className,
  style,
}) => {
  const clampedProgress = Math.min(1, Math.max(0, progress));

  // Compute zoom scale: 1.0 at start, ramping exponentially up to 25.0 after progress 0.7
  let scale = 1.0;
  let textOpacity = 1.0;

  if (zoomThrough && clampedProgress > 0.7) {
    const pZoom = (clampedProgress - 0.7) / 0.3; // 0.0 -> 1.0
    scale = 1.0 + Math.pow(pZoom, 3) * 24.0;
    if (pZoom > 0.85) {
      textOpacity = 1.0 - (pZoom - 0.85) / 0.15;
    }
  }

  const effectiveFontFamily = fontFamily || 'var(--cap-font-headline, system-ui, -apple-system, sans-serif)';

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#000000',
        ...style,
      }}
    >
      {/* 1. Underlying media/video layer clipped by text */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1,
        }}
      >
        {children}
      </div>

      {/* 2. Punch-out Typography Cutout Mask */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          transform: `scale(${scale})`,
          opacity: textOpacity,
          transformOrigin: '50% 50%',
          userSelect: 'none',
          pointerEvents: 'none',
          willChange: 'transform, opacity',
        }}
      >
        <span
          style={{
            display: 'block',
            fontSize,
            fontWeight,
            fontFamily: effectiveFontFamily,
            textAlign: 'center',
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
            color: '#000000',
            mixBlendMode: 'screen',
            background: '#ffffff',
            WebkitBackgroundClip: 'text',
          }}
        >
          {text}
        </span>
      </div>
    </div>
  );
};

export default TextAsMask;
