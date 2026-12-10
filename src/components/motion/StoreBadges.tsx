import React from 'react';

export interface StoreBadgesProps {
  progress: number;
  appName?: string;                 // Mặc định: "APP STUDIO"
  tagline?: string;                 // Mặc định: "Available on iOS and Android"
  appIcon?: React.ReactNode;
  aspectRatio?: '16:9' | '9:16' | '4:5' | '1:1';
  showAppStore?: boolean;           // Mặc định: true
  showGooglePlay?: boolean;         // Mặc định: true
  backdropColor?: string;           // Mặc định: rgba(5, 5, 5, 0.82)
  accentColor?: string;             // Mặc định: var(--cap-accent-cyan, #00E5FF)
  textColor?: string;               // Mặc định: var(--cap-text-primary, #FFFFFF)
  appStoreTopLabel?: string;        // Mặc định: "Download on the"
  appStoreMainLabel?: string;       // Mặc định: "App Store"
  googlePlayTopLabel?: string;      // Mặc định: "GET IT ON"
  googlePlayMainLabel?: string;     // Mặc định: "Google Play"
  className?: string;
  style?: React.CSSProperties;
}

interface AspectLayoutConfig {
  padding: string;
  contentScale: number;
  badgeDirection: 'row' | 'column';
  iconSize: number;
  titleSize: number;
  taglineSize: number;
  gap: number;
}

const ASPECT_LAYOUTS: Record<
  NonNullable<StoreBadgesProps['aspectRatio']>,
  AspectLayoutConfig
> = {
  '16:9': {
    padding: '6% 8%',
    contentScale: 1,
    badgeDirection: 'row',
    iconSize: 92,
    titleSize: 48,
    taglineSize: 22,
    gap: 24,
  },
  '1:1': {
    padding: '6% 6%',
    contentScale: 0.95,
    badgeDirection: 'row',
    iconSize: 84,
    titleSize: 42,
    taglineSize: 20,
    gap: 20,
  },
  '4:5': {
    padding: '7% 7% 10% 7%',
    contentScale: 0.92,
    badgeDirection: 'column',
    iconSize: 82,
    titleSize: 40,
    taglineSize: 19,
    gap: 18,
  },
  '9:16': {
    padding: '11% 12% 19% 8%',
    contentScale: 0.88,
    badgeDirection: 'column',
    iconSize: 80,
    titleSize: 38,
    taglineSize: 18,
    gap: 18,
  },
};

const clamp01 = (val: number): number => {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1, val));
};

const segmentProgress = (p: number, start: number, end: number): number => {
  if (end <= start) return p >= end ? 1 : 0;
  return clamp01((p - start) / (end - start));
};

const easeOutCubic = (t: number): number => {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
};

/**
 * Damped spring entrance (0 -> slight overshoot ~1.06 -> settles cleanly at 1.0).
 */
const dampedEntranceSpring = (tNorm: number): number => {
  const t = clamp01(tNorm);
  const decay = Math.exp(-3.1 * t);
  const wave = Math.cos(1.65 * Math.PI * t);
  const settle = 1 - Math.pow(t, 4);
  return 1 - decay * wave * settle;
};

const DefaultAppIconSvg: React.FC<{ size: number; accentColor: string }> = ({
  size,
  accentColor,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 96 96"
    fill="none"
    aria-hidden="true"
  >
    <rect
      x="4"
      y="4"
      width="88"
      height="88"
      rx="22"
      fill="rgba(255, 255, 255, 0.08)"
      stroke={accentColor}
      strokeWidth="2.5"
    />
    <rect
      x="22"
      y="22"
      width="52"
      height="52"
      rx="14"
      stroke="rgba(255, 255, 255, 0.22)"
      strokeWidth="1.5"
    />
    <path
      d="M48 28L66 59H30L48 28Z"
      stroke={accentColor}
      strokeWidth="3"
      strokeLinejoin="round"
    />
    <circle cx="48" cy="50" r="5" fill={accentColor} />
  </svg>
);

const AppStoreGlyphSvg: React.FC = () => (
  <svg
    width="26"
    height="26"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <rect
      x="2.2"
      y="2.2"
      width="19.6"
      height="19.6"
      rx="5.5"
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <path
      d="M12 6.5L16.8 15.8M12 6.5L7.2 15.8M6.5 13.6H17.5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const GooglePlayGlyphSvg: React.FC<{ accentColor: string }> = ({
  accentColor,
}) => (
  <svg
    width="26"
    height="26"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M5.2 3.8C4.8 4.1 4.6 4.6 4.6 5.2V18.8C4.6 19.4 4.8 19.9 5.2 20.2L13.4 12L5.2 3.8Z"
      fill="currentColor"
      fillOpacity="0.92"
    />
    <path
      d="M16.2 9.2L7.2 4.1L13.4 12L16.2 9.2Z"
      fill={accentColor}
      fillOpacity="0.9"
    />
    <path
      d="M16.2 14.8L13.4 12L7.2 19.9L16.2 14.8Z"
      fill="currentColor"
      fillOpacity="0.65"
    />
    <path
      d="M19.2 11.1L16.2 9.2L13.4 12L16.2 14.8L19.2 12.9C19.9 12.5 19.9 11.5 19.2 11.1Z"
      fill={accentColor}
    />
  </svg>
);

export const StoreBadges: React.FC<StoreBadgesProps> = ({
  progress,
  appName = 'APP STUDIO',
  tagline = 'Available on iOS and Android',
  appIcon,
  aspectRatio = '16:9',
  showAppStore = true,
  showGooglePlay = true,
  backdropColor = 'rgba(5, 5, 5, 0.82)',
  accentColor = 'var(--cap-accent-cyan, #00E5FF)',
  textColor = 'var(--cap-text-primary, #FFFFFF)',
  appStoreTopLabel = 'Download on the',
  appStoreMainLabel = 'App Store',
  googlePlayTopLabel = 'GET IT ON',
  googlePlayMainLabel = 'Google Play',
  className,
  style,
}) => {
  const p = clamp01(progress);
  const layout = ASPECT_LAYOUTS[aspectRatio] ?? ASPECT_LAYOUTS['16:9'];

  // Phase 1 (0.00 -> 0.25): Backdrop fade-in
  const backdropOpacity = easeOutCubic(segmentProgress(p, 0.0, 0.25));

  // Phase 2 (0.20 -> 0.55): Brand block (Icon + Name + Tagline) spring entrance
  const heroRaw = segmentProgress(p, 0.2, 0.55);
  const heroSpring = dampedEntranceSpring(heroRaw);
  const heroOpacity = easeOutCubic(segmentProgress(p, 0.2, 0.38));
  const heroTranslateY = (1 - heroSpring) * 34;
  const heroScale = 0.86 + 0.14 * heroSpring;

  // Phase 3 (0.45 -> 0.85): Staggered store badges pop-in
  const appStoreRaw = segmentProgress(p, 0.45, 0.75);
  const appStoreSpring = dampedEntranceSpring(appStoreRaw);
  const appStoreOpacity = easeOutCubic(segmentProgress(p, 0.45, 0.6));

  const playStoreRaw = segmentProgress(p, 0.55, 0.85);
  const playStoreSpring = dampedEntranceSpring(playStoreRaw);
  const playStoreOpacity = easeOutCubic(segmentProgress(p, 0.55, 0.7));

  const badgeBaseStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '12px',
    minWidth: '216px',
    padding: '12px 20px',
    borderRadius: 'var(--cap-radius-lg, 14px)',
    backgroundColor: 'rgba(14, 16, 22, 0.92)',
    border: '1px solid rgba(255, 255, 255, 0.2)',
    color: textColor,
    boxShadow: '0 10px 28px rgba(0, 0, 0, 0.45)',
    boxSizing: 'border-box',
  };

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: layout.padding,
        boxSizing: 'border-box',
        overflow: 'hidden',
        fontFamily: "var(--cap-font-display, 'Inter', sans-serif)",
        ...style,
      }}
    >
      {/* Backdrop overlay */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: backdropColor,
          opacity: backdropOpacity,
          pointerEvents: 'none',
        }}
      />

      {/* Safe-zone centered outro stack */}
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: `${layout.gap}px`,
          transform: `scale(${layout.contentScale})`,
          transformOrigin: 'center center',
          maxWidth: '100%',
        }}
      >
        {/* App Icon + Title + Tagline */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '12px',
            opacity: heroOpacity,
            transform: `translate3d(0, ${heroTranslateY.toFixed(2)}px, 0) scale(${heroScale.toFixed(4)})`,
            willChange: 'transform, opacity',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 'var(--cap-radius-lg, 22px)',
              boxShadow: '0 14px 36px rgba(0, 0, 0, 0.48)',
            }}
          >
            {appIcon ?? (
              <DefaultAppIconSvg
                size={layout.iconSize}
                accentColor={accentColor}
              />
            )}
          </div>

          <div
            style={{
              fontSize: `${layout.titleSize}px`,
              fontWeight: 800,
              letterSpacing: '0.04em',
              lineHeight: 1.1,
              color: textColor,
            }}
          >
            {appName}
          </div>

          <div
            style={{
              fontSize: `${layout.taglineSize}px`,
              fontWeight: 500,
              lineHeight: 1.35,
              color: textColor,
              opacity: 0.76,
              maxWidth: '520px',
            }}
          >
            {tagline}
          </div>
        </div>

        {/* Store Badges */}
        {(showAppStore || showGooglePlay) && (
          <div
            style={{
              display: 'flex',
              flexDirection: layout.badgeDirection,
              alignItems: 'center',
              justifyContent: 'center',
              gap: '14px',
              marginTop: '6px',
            }}
          >
            {showAppStore && (
              <div
                style={{
                  ...badgeBaseStyle,
                  opacity: appStoreOpacity,
                  transform: `translate3d(0, ${((1 - appStoreSpring) * 26).toFixed(2)}px, 0) scale(${(0.84 + 0.16 * appStoreSpring).toFixed(4)})`,
                  willChange: 'transform, opacity',
                }}
              >
                <AppStoreGlyphSvg />
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    lineHeight: 1.15,
                  }}
                >
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 500,
                      opacity: 0.78,
                      letterSpacing: '0.02em',
                    }}
                  >
                    {appStoreTopLabel}
                  </span>
                  <span
                    style={{
                      fontSize: '20px',
                      fontWeight: 700,
                      letterSpacing: '-0.01em',
                    }}
                  >
                    {appStoreMainLabel}
                  </span>
                </div>
              </div>
            )}

            {showGooglePlay && (
              <div
                style={{
                  ...badgeBaseStyle,
                  opacity: playStoreOpacity,
                  transform: `translate3d(0, ${((1 - playStoreSpring) * 26).toFixed(2)}px, 0) scale(${(0.84 + 0.16 * playStoreSpring).toFixed(4)})`,
                  willChange: 'transform, opacity',
                }}
              >
                <GooglePlayGlyphSvg accentColor={accentColor} />
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    lineHeight: 1.15,
                  }}
                >
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 600,
                      opacity: 0.78,
                      letterSpacing: '0.05em',
                    }}
                  >
                    {googlePlayTopLabel}
                  </span>
                  <span
                    style={{
                      fontSize: '20px',
                      fontWeight: 700,
                      letterSpacing: '-0.01em',
                    }}
                  >
                    {googlePlayMainLabel}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default StoreBadges;
