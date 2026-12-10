import React, { useId } from 'react';

export interface LumaBurnTransitionProps {
  /** Animation progress 0.0 -> 1.0 driving the dissolve threshold */
  progress?: number;
  /** Foreground content to be dissolved / burned away */
  children?: React.ReactNode;
  /** Background layer revealed underneath the burn holes */
  underlay?: React.ReactNode;
  /** Burn pattern style */
  lumaMap?: 'perlin' | 'radial' | 'linear';
  /** Glowing embers / fiery edge color */
  burnColor?: string;
  /** Width of the fiery burn contour (0.05 -> 0.25) */
  burnWidth?: number;
  /** Optional container class */
  className?: string;
  /** Optional container style */
  style?: React.CSSProperties;
}

/**
 * LumaBurnTransition (Tier-1 Universal Primitive)
 * Organic luma burn dissolve transition with fiery ember contour edges.
 * Zero external runtime dependencies, 100% SVG/CSS mathematical shader logic.
 */
export const LumaBurnTransition: React.FC<LumaBurnTransitionProps> = ({
  progress = 0,
  children,
  underlay,
  lumaMap = 'perlin',
  burnColor,
  burnWidth = 0.12,
  className,
  style,
}) => {
  const filterId = useId().replace(/:/g, '_');
  const clampedProgress = Math.min(1, Math.max(0, progress));
  const effectiveBurnColor = burnColor || 'var(--cap-accent-amber, #ff9500)';

  // Calculate threshold cutoff and slope for SVG feColorMatrix / feComponentTransfer
  // At progress 0, cutoff is high (nothing burned). At progress 1, all burned.
  const threshold = clampedProgress * (1 + burnWidth);
  const emberThreshold = Math.max(0, threshold - burnWidth);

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
      {/* Hidden SVG Filter Definition */}
      <svg style={{ position: 'absolute', width: 0, height: 0 }} aria-hidden="true">
        <defs>
          <filter id={`luma-burn-${filterId}`} x="-10%" y="-10%" width="120%" height="120%">
            {/* Generate procedural organic noise map */}
            <feTurbulence
              type="fractalNoise"
              baseFrequency={lumaMap === 'radial' ? '0.02' : '0.04'}
              numOctaves="3"
              result="noise"
            />
            {/* Map thresholding to dissolve alpha */}
            <feColorMatrix
              type="matrix"
              values={`
                1 0 0 0 0
                0 1 0 0 0
                0 0 1 0 0
                3 -1 -1 0 ${1.0 - threshold * 2.0}
              `}
              result="burnAlpha"
            />
            <feComposite in="SourceGraphic" in2="burnAlpha" operator="in" />
          </filter>
        </defs>
      </svg>

      {/* 1. Underlay (Revealed Content) */}
      {underlay && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 1,
          }}
        >
          {underlay}
        </div>
      )}

      {/* 2. Fiery Burning Foreground Layer */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          zIndex: 2,
          filter: clampedProgress > 0 && clampedProgress < 1 ? `url(#luma-burn-${filterId})` : undefined,
          opacity: clampedProgress >= 1 ? 0 : 1,
          transition: clampedProgress >= 1 ? 'opacity 0.1s ease' : undefined,
        }}
      >
        {children}
      </div>

      {/* 3. Glowing Ember Burn Edge Embellishment */}
      {clampedProgress > 0.02 && clampedProgress < 0.98 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 3,
            pointerEvents: 'none',
            mixBlendMode: 'screen',
            opacity: Math.sin(clampedProgress * Math.PI) * 0.85,
            boxShadow: `inset 0 0 ${Math.round(clampedProgress * 80)}px ${effectiveBurnColor}`,
            transition: 'opacity 0.1s ease',
          }}
        />
      )}
    </div>
  );
};

export default LumaBurnTransition;
