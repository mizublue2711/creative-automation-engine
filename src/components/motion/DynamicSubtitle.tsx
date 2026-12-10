import React from 'react';

export interface SubtitleWordTiming {
  text: string;
  start?: number; // 0.0 -> 1.0
  end?: number;   // 0.0 -> 1.0
}

export interface DynamicSubtitleProps {
  progress: number;
  text?: string;
  words?: SubtitleWordTiming[];
  highlightMode?: 'text' | 'pill' | 'underline' | 'comic';
  maxWidth?: number | string;
  fontSize?: number;
  fontFamily?: string;      // Mặc định: var(--cap-font-display, 'Inter, sans-serif')
  textColor?: string;       // Mặc định: var(--cap-text-primary, #FFFFFF)
  mutedColor?: string;      // Mặc định: rgba(255, 255, 255, 0.55)
  highlightColor?: string;  // Mặc định: var(--cap-accent-cyan, #00E5FF)
  backdropColor?: string;   // Nền khung phụ đề mờ
  className?: string;
  style?: React.CSSProperties;
}

interface ResolvedWord {
  text: string;
  start: number;
  end: number;
}

const clamp01 = (val: number): number => {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1, val));
};

const easeOutCubic = (t: number): number => {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
};

/**
 * Pure mathematical damped spring for word pop-in (0.0 -> slight overshoot -> settles at 1.0).
 */
const dampedWordSpring = (tNorm: number): number => {
  const t = clamp01(tNorm);
  const decay = Math.exp(-3.4 * t);
  const wave = Math.cos(1.75 * Math.PI * t);
  const settle = 1 - Math.pow(t, 4);
  return 1 - decay * wave * settle;
};

const resolveWords = (
  text?: string,
  words?: SubtitleWordTiming[]
): ResolvedWord[] => {
  if (words && words.length > 0) {
    const count = words.length;
    const step = 1 / count;
    return words.map((item, idx) => {
      const start =
        typeof item.start === 'number' && Number.isFinite(item.start)
          ? clamp01(item.start)
          : idx * step;
      const defaultEnd = Math.min(1, start + step);
      const end =
        typeof item.end === 'number' && Number.isFinite(item.end)
          ? Math.max(start + 0.0001, clamp01(item.end))
          : Math.max(start + 0.0001, idx === count - 1 ? 1 : defaultEnd);
      return {
        text: item.text,
        start,
        end,
      };
    });
  }

  const tokens = (text ?? 'Dynamic captions synced to voiceover progress')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) return [];

  const step = 1 / tokens.length;
  return tokens.map((token, idx) => ({
    text: token,
    start: idx * step,
    end: idx === tokens.length - 1 ? 1 : (idx + 1) * step,
  }));
};

export const DynamicSubtitle: React.FC<DynamicSubtitleProps> = ({
  progress,
  text,
  words,
  highlightMode = 'pill',
  maxWidth = '86%',
  fontSize = 44,
  fontFamily = "var(--cap-font-display, 'Inter, sans-serif')",
  textColor = 'var(--cap-text-primary, #FFFFFF)',
  mutedColor = 'rgba(255, 255, 255, 0.55)',
  highlightColor = 'var(--cap-accent-cyan, #00E5FF)',
  backdropColor = 'var(--cap-bg-surface, rgba(8, 12, 20, 0.72))',
  className,
  style,
}) => {
  const p = clamp01(progress);
  const resolvedWords = resolveWords(text, words);
  const isComic = highlightMode === 'comic';

  // Subtle container fade-in over the first 6% of progress
  const containerOpacity = easeOutCubic(p / 0.06);
  const containerLift = (1 - containerOpacity) * 10;

  const resolvedFontFamily = isComic
    ? "'Fredoka', 'Poppins', 'Arial Rounded MT Bold', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif"
    : fontFamily;

  return (
    <div
      className={className}
      style={{
        display: 'inline-flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        columnGap: `${Math.round(fontSize * (isComic ? 0.26 : 0.28))}px`,
        rowGap: `${Math.round(fontSize * (isComic ? 0.16 : 0.22))}px`,
        maxWidth: typeof maxWidth === 'number' ? `${maxWidth}px` : maxWidth,
        padding: isComic
          ? '12px 38px'
          : `${Math.round(fontSize * 0.34)}px ${Math.round(fontSize * 0.56)}px`,
        borderRadius: isComic ? undefined : 'var(--cap-radius-md, 16px)',
        backgroundColor: isComic ? 'transparent' : backdropColor,
        backdropFilter: isComic ? undefined : 'blur(12px)',
        WebkitBackdropFilter: isComic ? undefined : 'blur(12px)',
        fontFamily: resolvedFontFamily,
        fontSize: `${fontSize}px`,
        fontWeight: isComic ? 800 : 700,
        lineHeight: isComic ? 1.22 : 1.28,
        letterSpacing: isComic ? '-0.01em' : '-0.015em',
        textAlign: 'center',
        opacity: containerOpacity,
        transform: `translate3d(0, ${containerLift.toFixed(2)}px, 0)`,
        boxSizing: 'border-box',
        ...style,
      }}
    >
      {resolvedWords.map((word, index) => {
        const isLast = index === resolvedWords.length - 1;
        const isActive =
          p >= word.start && (isLast ? p <= word.end : p < word.end);
        const isSpoken = p >= word.end && !isActive;

        const duration = Math.max(0.0001, word.end - word.start);
        const localT = isActive ? clamp01((p - word.start) / duration) : 0;
        const springVal = isActive ? dampedWordSpring(localT) : 0;

        // Active word scales 1.0 -> 1.24 (comic) or 1.12 (standard) deterministically via damped spring
        const scale = isActive ? 1 + (isComic ? 0.24 : 0.12) * springVal : 1;
        const translateY = isActive ? (isComic ? -4 : -2.5) * springVal : 0;
        const tiltDeg = isComic && isActive ? (index % 2 === 0 ? -3 : 3) * springVal : 0;

        const wordColor = isComic
          ? isActive
            ? highlightColor
            : isSpoken
              ? '#FFFFFF'
              : 'rgba(255, 255, 255, 0.92)'
          : isActive
            ? highlightMode === 'pill'
              ? '#05070B'
              : highlightColor
            : isSpoken
              ? textColor
              : mutedColor;

        const pillBackground =
          isActive && highlightMode === 'pill' ? highlightColor : 'transparent';

        const underlineScaleX =
          isActive && highlightMode === 'underline'
            ? easeOutCubic(Math.min(1, localT * 1.6))
            : 0;

        return (
          <span
            key={`${index}-${word.text}`}
            style={{
              position: 'relative',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: isComic
                ? `2px ${Math.round(fontSize * 0.08)}px`
                : highlightMode === 'pill'
                  ? `${Math.round(fontSize * 0.08)}px ${Math.round(fontSize * 0.22)}px`
                  : `${Math.round(fontSize * 0.04)}px ${Math.round(fontSize * 0.06)}px`,
              borderRadius:
                highlightMode === 'pill'
                  ? `${Math.round(fontSize * 0.24)}px`
                  : undefined,
              backgroundColor: pillBackground,
              color: wordColor,
              WebkitTextStroke: isComic ? '3px #0B0D13' : undefined,
              paintOrder: isComic ? 'stroke fill' : undefined,
              transform: `translate3d(0, ${translateY.toFixed(2)}px, 0) scale(${scale.toFixed(4)}) rotate(${tiltDeg.toFixed(2)}deg)`,
              transformOrigin: 'center bottom',
              textShadow: isComic
                ? '0 4px 0 #0B0D13, 0 6px 14px rgba(11, 13, 19, 0.55)'
                : isActive && highlightMode === 'text'
                  ? `0 0 ${Math.round(fontSize * 0.35)}px ${highlightColor}`
                  : '0 2px 10px rgba(0, 0, 0, 0.35)',
              willChange: 'transform',
              whiteSpace: 'pre',
            }}
          >
            {word.text}
            {highlightMode === 'underline' && isActive && (
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: `${Math.max(3, Math.round(fontSize * 0.09))}px`,
                  borderRadius: '999px',
                  backgroundColor: highlightColor,
                  transform: `scaleX(${underlineScaleX.toFixed(4)})`,
                  transformOrigin: 'left center',
                }}
              />
            )}
          </span>
        );
      })}
    </div>
  );
};

export default DynamicSubtitle;
