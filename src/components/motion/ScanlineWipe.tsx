import React from 'react';

export interface ScanlineWipeProps {
  progress: number;                  // 0.0 -> 1.0
  beforeContent?: React.ReactNode;   // Trạng thái / ảnh trước khi quét
  afterContent?: React.ReactNode;    // Trạng thái / ảnh sau khi quét
  children?: React.ReactNode;        // Hỗ trợ truyền 2 phần tử con xếp lớp thay thế
  direction?: 'left-to-right' | 'right-to-left' | 'top-to-bottom' | 'bottom-to-top';
  beamColor?: string;                // Mặc định: var(--cap-accent-cyan, #00E5FF)
  beamThickness?: number;            // Độ dày lõi tia (mặc định: 3px)
  glowSpread?: number;               // Độ rộng vầng sáng laser (mặc định: 48px)
  showGridOverlay?: boolean;         // Hiện lưới scanline CRT mờ nhẹ (mặc định: true)
  className?: string;
  style?: React.CSSProperties;
}

const clamp01 = (val: number): number => {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1, val));
};

/**
 * Hàm băm lượng giác tất định tạo nhiễu vi mô dọc tia laser theo progress
 */
const deterministicWave = (index: number, progress: number): number => {
  const raw = Math.sin(index * 19.137 + progress * 94.713) * 43758.5453;
  return raw - Math.floor(raw);
};

const DefaultFallbackLayer: React.FC<{ mode: 'before' | 'after'; accent: string }> = ({
  mode,
  accent,
}) => {
  const isAfter = mode === 'after';
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: isAfter
          ? `radial-gradient(circle at 50% 50%, color-mix(in srgb, ${accent} 18%, var(--cap-bg-void, #08090C)), var(--cap-bg-void, #08090C) 75%)`
          : 'var(--cap-bg-void, #08090C)',
        color: 'var(--cap-text-primary, #FFFFFF)',
        fontFamily: 'var(--cap-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)',
        userSelect: 'none',
      }}
    >
      <div
        style={{
          padding: '12px 24px',
          borderRadius: '8px',
          border: isAfter
            ? `1px solid ${accent}`
            : '1px solid rgba(255, 255, 255, 0.14)',
          background: isAfter
            ? `color-mix(in srgb, ${accent} 12%, transparent)`
            : 'rgba(255, 255, 255, 0.03)',
          letterSpacing: '0.16em',
          fontSize: '13px',
          fontWeight: 600,
          textTransform: 'uppercase',
          boxShadow: isAfter
            ? `0 0 24px color-mix(in srgb, ${accent} 28%, transparent)`
            : 'none',
        }}
      >
        {isAfter ? 'STATE B // RENDERED' : 'STATE A // WIREFRAME'}
      </div>
    </div>
  );
};

export const ScanlineWipe: React.FC<ScanlineWipeProps> = ({
  progress,
  beforeContent,
  afterContent,
  children,
  direction = 'left-to-right',
  beamColor = 'var(--cap-accent-cyan, #00E5FF)',
  beamThickness = 3,
  glowSpread = 48,
  showGridOverlay = true,
  className,
  style,
}) => {
  const p = clamp01(progress);
  const childArray = React.Children.toArray(children);

  const resolvedBefore =
    beforeContent !== undefined
      ? beforeContent
      : childArray.length > 0
      ? childArray[0]
      : <DefaultFallbackLayer mode="before" accent={beamColor} />;

  const resolvedAfter =
    afterContent !== undefined
      ? afterContent
      : childArray.length > 1
      ? childArray[1]
      : <DefaultFallbackLayer mode="after" accent={beamColor} />;

  const isHorizontal = direction === 'left-to-right' || direction === 'right-to-left';
  const pct = p * 100;
  const invPct = (1 - p) * 100;

  let beforeClipPath = '';
  let afterClipPath = '';

  switch (direction) {
    case 'left-to-right':
      beforeClipPath = `inset(0% 0% 0% ${pct.toFixed(4)}%)`;
      afterClipPath = `inset(0% ${invPct.toFixed(4)}% 0% 0%)`;
      break;
    case 'right-to-left':
      beforeClipPath = `inset(0% ${pct.toFixed(4)}% 0% 0%)`;
      afterClipPath = `inset(0% 0% 0% ${invPct.toFixed(4)}%)`;
      break;
    case 'top-to-bottom':
      beforeClipPath = `inset(${pct.toFixed(4)}% 0% 0% 0%)`;
      afterClipPath = `inset(0% 0% ${invPct.toFixed(4)}% 0%)`;
      break;
    case 'bottom-to-top':
      beforeClipPath = `inset(0% 0% ${pct.toFixed(4)}% 0%)`;
      afterClipPath = `inset(${invPct.toFixed(4)}% 0% 0% 0%)`;
      break;
  }

  // Độ mờ tự động ở biên đầu (< 0.05) và biên cuối (> 0.95)
  let beamEnvelope = 1;
  if (p <= 0.0001 || p >= 0.9999) {
    beamEnvelope = 0;
  } else if (p < 0.05) {
    beamEnvelope = p / 0.05;
  } else if (p > 0.95) {
    beamEnvelope = (1 - p) / 0.05;
  }

  // Vị trí tia quét theo trục
  const beamCoordPercent =
    direction === 'left-to-right' || direction === 'top-to-bottom' ? pct : invPct;

  // Hướng đổ vệt hào quang (glow trail kéo dài về phía vùng vừa quét qua, rực nhẹ phía trước)
  let trailGradientDir = 'to right';
  if (direction === 'left-to-right') trailGradientDir = 'to right';
  if (direction === 'right-to-left') trailGradientDir = 'to left';
  if (direction === 'top-to-bottom') trailGradientDir = 'to bottom';
  if (direction === 'bottom-to-top') trailGradientDir = 'to top';

  // Sinh 10 mảnh nhiễu CRT/digital vi mô dọc mép tia quét
  const glitchSlices = Array.from({ length: 10 }, (_, idx) => {
    const n1 = deterministicWave(idx + 1, Math.round(p * 120) / 120);
    const n2 = deterministicWave(idx + 17, Math.round(p * 90) / 90);
    const offsetCrossAxis = ((idx + 0.5) / 10) * 100 + (n1 - 0.5) * 6;
    const sliceSpan = 3 + n2 * 7;
    const shiftAlongScan = (n1 - 0.5) * (beamThickness * 5 + 10);
    const sliceOpacity = (0.35 + n2 * 0.55) * beamEnvelope;

    return {
      idx,
      offsetCrossAxis: Math.max(0, Math.min(96, offsetCrossAxis)),
      sliceSpan,
      shiftAlongScan,
      sliceOpacity,
    };
  });

  const layerBaseStyle: React.CSSProperties = {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  };

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        backgroundColor: 'var(--cap-bg-void, #08090C)',
        isolation: 'isolate',
        ...style,
      }}
    >
      {/* Lớp Trước (Before) */}
      <div
        aria-hidden={p >= 1}
        style={{
          ...layerBaseStyle,
          clipPath: beforeClipPath,
          WebkitClipPath: beforeClipPath,
          zIndex: 1,
        }}
      >
        {resolvedBefore}
      </div>

      {/* Lớp Sau (After) */}
      <div
        aria-hidden={p <= 0}
        style={{
          ...layerBaseStyle,
          clipPath: afterClipPath,
          WebkitClipPath: afterClipPath,
          zIndex: 2,
        }}
      >
        {resolvedAfter}
      </div>

      {/* Lưới CRT Scanline mờ nhẹ phủ toàn khung */}
      {showGridOverlay && (
        <div
          aria-hidden="true"
          style={{
            ...layerBaseStyle,
            zIndex: 3,
            pointerEvents: 'none',
            opacity: 0.22,
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.38) 0px, rgba(0, 0, 0, 0.38) 1px, transparent 1px, transparent 3px)',
            mixBlendMode: 'overlay',
          }}
        />
      )}

      {/* Cụm Tia Quét Laser & Vầng Sáng (ScanlineBeam) */}
      {beamEnvelope > 0 && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            zIndex: 4,
            pointerEvents: 'none',
            opacity: beamEnvelope,
            ...(isHorizontal
              ? {
                  top: 0,
                  bottom: 0,
                  left: `${beamCoordPercent.toFixed(4)}%`,
                  width: 0,
                }
              : {
                  left: 0,
                  right: 0,
                  top: `${beamCoordPercent.toFixed(4)}%`,
                  height: 0,
                }),
          }}
        >
          {/* Vầng sáng lan tỏa trước/sau đường cắt (Glow Trail) */}
          <div
            style={
              isHorizontal
                ? {
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: -glowSpread,
                    width: glowSpread * 2,
                    background: `linear-gradient(${trailGradientDir}, transparent 0%, color-mix(in srgb, ${beamColor} 34%, transparent) 46%, color-mix(in srgb, ${beamColor} 58%, transparent) 50%, color-mix(in srgb, ${beamColor} 22%, transparent) 62%, transparent 100%)`,
                    filter: 'blur(4px)',
                  }
                : {
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: -glowSpread,
                    height: glowSpread * 2,
                    background: `linear-gradient(${trailGradientDir}, transparent 0%, color-mix(in srgb, ${beamColor} 34%, transparent) 46%, color-mix(in srgb, ${beamColor} 58%, transparent) 50%, color-mix(in srgb, ${beamColor} 22%, transparent) 62%, transparent 100%)`,
                    filter: 'blur(4px)',
                  }
            }
          />

          {/* Lõi Tia Laser sắc nét */}
          <div
            style={
              isHorizontal
                ? {
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: -beamThickness / 2,
                    width: beamThickness,
                    backgroundColor: '#FFFFFF',
                    boxShadow: `0 0 ${Math.max(6, beamThickness * 3)}px ${beamColor}, 0 0 ${Math.max(16, glowSpread * 0.5)}px ${beamColor}`,
                  }
                : {
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: -beamThickness / 2,
                    height: beamThickness,
                    backgroundColor: '#FFFFFF',
                    boxShadow: `0 0 ${Math.max(6, beamThickness * 3)}px ${beamColor}, 0 0 ${Math.max(16, glowSpread * 0.5)}px ${beamColor}`,
                  }
            }
          />

          {/* Vi nhiễu kỹ thuật số (Deterministic Micro Digital Glitch Slices) */}
          {glitchSlices.map((slice) => (
            <div
              key={slice.idx}
              style={
                isHorizontal
                  ? {
                      position: 'absolute',
                      top: `${slice.offsetCrossAxis.toFixed(2)}%`,
                      height: `${slice.sliceSpan.toFixed(2)}%`,
                      left: slice.shiftAlongScan,
                      width: Math.max(1.5, beamThickness * 0.8),
                      backgroundColor: beamColor,
                      opacity: slice.sliceOpacity,
                      boxShadow: `0 0 6px ${beamColor}`,
                    }
                  : {
                      position: 'absolute',
                      left: `${slice.offsetCrossAxis.toFixed(2)}%`,
                      width: `${slice.sliceSpan.toFixed(2)}%`,
                      top: slice.shiftAlongScan,
                      height: Math.max(1.5, beamThickness * 0.8),
                      backgroundColor: beamColor,
                      opacity: slice.sliceOpacity,
                      boxShadow: `0 0 6px ${beamColor}`,
                    }
              }
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default ScanlineWipe;