import React from 'react';
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { OutroSceneProps, SeasonalTheme } from '../../../configs/schemas/VideoProps.schema';
import { computeSafeZoneRect } from '../../components/motion/safeZones';
import { SpotlightSweep } from '../../components/motion/SpotlightSweep';
import { MOTION_PRESETS } from '../../shared/tokens/motion';
import { MediaPlate } from '../components/MediaPlate';
import { ACT_DURATIONS, getSubtitleReserveHeight } from '../compositions/MasterCommercial';

interface OutroSceneComponentProps extends OutroSceneProps {
  actDuration?: number;
  aspectRatio: '9:16' | '4:5' | '1:1';
  brandColor: string;
  seasonalTheme?: SeasonalTheme;
  lookbookThumbnails?: string[];
}

interface BrandPalette {
  primary: string;
  light: string;
  softTint: string;
  dark: string;
  accent: string;
  accent2: string;
}

const parseHex = (hex: string): [number, number, number] => {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [83, 34, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
};

const toHex = (r: number, g: number, b: number): string =>
  `#${[r, g, b]
    .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;

const mixHex = (hexA: string, hexB: string, t: number): string => {
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
};

const hexRgba = (hex: string, alpha: number): string => {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
};

const deriveBrandPalette = (brandColor: string): BrandPalette => ({
  primary: brandColor,
  light: mixHex(brandColor, '#FFFFFF', 0.35),
  softTint: mixHex(brandColor, '#FFFFFF', 0.82),
  dark: mixHex(brandColor, '#0B0D13', 0.45),
  accent: mixHex(brandColor, '#FF5EC4', 0.45),
  accent2: mixHex(brandColor, '#FF9E44', 0.35),
});

// Pure deterministic hash in [0, 1) — zero Math.random()
const seeded = (i: number, salt: number): number => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const SnowfallOverlay: React.FC<{
  frame: number;
  layer: 'bg' | 'fg';
}> = ({ frame, layer }) => {
  const isBg = layer === 'bg';
  const count = isBg ? 20 : 14;

  return (
    <AbsoluteFill
      aria-hidden="true"
      style={{
        pointerEvents: 'none',
        overflow: 'hidden',
        zIndex: isBg ? 15 : 25,
      }}
    >
      {Array.from({ length: count }).map((_, i) => {
        const salt = isBg ? 11 : 37;
        // Foreground snowflakes bias gently toward left/right edges & top/bottom margins so faces stay clear
        let xPct = seeded(i, salt + 1) * 96 + 2;
        if (!isBg && xPct > 18 && xPct < 82) {
          xPct = i % 2 === 0 ? 3 + seeded(i, salt + 9) * 14 : 83 + seeded(i, salt + 9) * 14;
        }
        const startY = seeded(i, salt + 2) * 116;
        const speed = isBg ? 0.55 + seeded(i, salt + 3) * 0.65 : 0.85 + seeded(i, salt + 3) * 0.9;
        const yPct = ((startY + frame * speed) % 116) - 8;
        const swayPx = Math.sin(frame * (0.06 + seeded(i, salt + 4) * 0.05) + i * 1.3) * (isBg ? 10 : 14);
        const size = isBg
          ? 6 + seeded(i, salt + 5) * 8 // 6..14px
          : 4 + seeded(i, salt + 5) * 5; // 4..9px
        const opacity = isBg
          ? 0.25 + seeded(i, salt + 6) * 0.2 // 0.25..0.45
          : 0.55 + seeded(i, salt + 6) * 0.3; // 0.55..0.85
        const isStarFlake = !isBg && i % 3 === 0;
        const rotDeg = !isBg ? (frame * (i % 2 === 0 ? 1.8 : -1.8) + i * 25) % 360 : 0;

        if (isStarFlake) {
          const flakeSize = Math.round(size + 4);
          return (
            <div
              key={`${layer}-${i}`}
              style={{
                position: 'absolute',
                left: `${xPct.toFixed(2)}%`,
                top: `${yPct.toFixed(2)}%`,
                opacity: Number(opacity.toFixed(3)),
                transform: `translate3d(${swayPx.toFixed(2)}px, 0, 0) rotate(${rotDeg.toFixed(1)}deg)`,
              }}
            >
              <svg width={flakeSize} height={flakeSize} viewBox="0 0 24 24" fill="none">
                <g stroke={i % 2 === 0 ? '#FFFFFF' : '#E0D6FF'} strokeWidth="2.4" strokeLinecap="round">
                  <line x1="12" y1="2" x2="12" y2="22" />
                  <line x1="3.3" y1="7" x2="20.7" y2="17" />
                  <line x1="20.7" y1="7" x2="3.3" y2="17" />
                </g>
              </svg>
            </div>
          );
        }

        return (
          <div
            key={`${layer}-${i}`}
            style={{
              position: 'absolute',
              left: `${xPct.toFixed(2)}%`,
              top: `${yPct.toFixed(2)}%`,
              width: size,
              height: size,
              borderRadius: '50%',
              background: isBg
                ? 'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(224,214,255,0.45) 55%, transparent 100%)'
                : i % 2 === 0
                  ? '#FFFFFF'
                  : '#E0D6FF',
              boxShadow: isBg ? '0 0 10px rgba(224, 214, 255, 0.45)' : '0 0 6px rgba(255, 255, 255, 0.5)',
              filter: isBg ? 'blur(1.2px)' : undefined,
              opacity: Number(opacity.toFixed(3)),
              transform: `translate3d(${swayPx.toFixed(2)}px, 0, 0)`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

const AppStoreGlyph: React.FC = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="2.2" y="2.2" width="19.6" height="19.6" rx="5.5" stroke="currentColor" strokeWidth="1.7" />
    <path
      d="M12 6.5L16.8 15.8M12 6.5L7.2 15.8M6.5 13.6H17.5"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const GooglePlayGlyph: React.FC<{ accentColor: string }> = ({ accentColor }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5.2 3.8C4.8 4.1 4.6 4.6 4.6 5.2V18.8C4.6 19.4 4.8 19.9 5.2 20.2L13.4 12L5.2 3.8Z"
      fill="currentColor"
      fillOpacity="0.92"
    />
    <path d="M16.2 9.2L7.2 4.1L13.4 12L16.2 9.2Z" fill={accentColor} fillOpacity="0.95" />
    <path d="M16.2 14.8L13.4 12L7.2 19.9L16.2 14.8Z" fill="currentColor" fillOpacity="0.7" />
    <path
      d="M19.2 11.1L16.2 9.2L13.4 12L16.2 14.8L19.2 12.9C19.9 12.5 19.9 11.5 19.2 11.1Z"
      fill={accentColor}
    />
  </svg>
);

// Brand-Restyled Cartoon Christmas SVGs derived dynamically from brandColor
const SantaHatSvg: React.FC<{ size?: number; palette: BrandPalette }> = ({ size = 56, palette }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="brandHatGrad" x1="14" y1="12" x2="50" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={palette.light} />
        <stop offset="55%" stopColor={palette.accent} />
        <stop offset="100%" stopColor={palette.accent2} />
      </linearGradient>
    </defs>
    <path
      d="M14 40C16 22 30 10 47 13C43 22 46 31 50 38L14 40Z"
      fill="url(#brandHatGrad)"
      stroke="#0B0D13"
      strokeWidth="3.5"
      strokeLinejoin="round"
    />
    <circle cx="51" cy="15" r="6.5" fill="#FFFFFF" stroke="#0B0D13" strokeWidth="3.5" />
    <rect
      x="9"
      y="36"
      width="44"
      height="13"
      rx="6.5"
      fill={palette.softTint}
      stroke="#0B0D13"
      strokeWidth="3.5"
    />
  </svg>
);

const ChristmasTreeSvg: React.FC<{ size?: number; palette: BrandPalette }> = ({ size = 52, palette }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="brandTreeGrad" x1="16" y1="12" x2="48" y2="46" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={palette.light} />
        <stop offset="55%" stopColor={palette.primary} />
        <stop offset="100%" stopColor={palette.dark} />
      </linearGradient>
      <linearGradient id="brandTreeStarGrad" x1="22" y1="4" x2="42" y2="22" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={palette.accent} />
        <stop offset="100%" stopColor={palette.accent2} />
      </linearGradient>
    </defs>
    <rect x="27" y="48" width="10" height="10" rx="2" fill="#151821" stroke="#0B0D13" strokeWidth="3" />
    <path
      d="M32 10L49 30H39L52 44H12L25 30H15L32 10Z"
      fill="url(#brandTreeGrad)"
      stroke="#0B0D13"
      strokeWidth="3.5"
      strokeLinejoin="round"
    />
    <polygon
      points="32,4 35,11 42,11 36.5,15.5 38.5,22 32,18 25.5,22 27.5,15.5 22,11 29,11"
      fill="url(#brandTreeStarGrad)"
      stroke="#0B0D13"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <circle cx="27" cy="36" r="3" fill={palette.accent2} stroke="#0B0D13" strokeWidth="2" />
    <circle cx="38" cy="38" r="3" fill={palette.softTint} stroke="#0B0D13" strokeWidth="2" />
    <circle cx="32" cy="25" r="2.8" fill={palette.accent} stroke="#0B0D13" strokeWidth="2" />
  </svg>
);

const GiftBoxSvg: React.FC<{ size?: number; palette: BrandPalette }> = ({ size = 48, palette }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="brandGiftBoxGrad" x1="12" y1="25" x2="52" y2="55" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={palette.light} />
        <stop offset="100%" stopColor={palette.primary} />
      </linearGradient>
      <linearGradient id="brandGiftLidGrad" x1="9" y1="18" x2="55" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={palette.dark} />
        <stop offset="100%" stopColor={palette.accent} />
      </linearGradient>
      <linearGradient id="brandGiftRibGrad" x1="21" y1="6" x2="43" y2="55" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={palette.accent} />
        <stop offset="100%" stopColor={palette.accent2} />
      </linearGradient>
    </defs>
    <rect x="12" y="25" width="40" height="30" rx="5" fill="url(#brandGiftBoxGrad)" stroke="#0B0D13" strokeWidth="3.5" />
    <rect x="9" y="18" width="46" height="10" rx="4" fill="url(#brandGiftLidGrad)" stroke="#0B0D13" strokeWidth="3.5" />
    <rect x="28" y="18" width="8" height="37" fill="url(#brandGiftRibGrad)" stroke="#0B0D13" strokeWidth="3" />
    <path
      d="M32 18C24 18 19 13 21 9C23 5 29 9 32 18ZM32 18C40 18 45 13 43 9C41 5 35 9 32 18Z"
      fill="url(#brandGiftRibGrad)"
      stroke="#0B0D13"
      strokeWidth="3"
      strokeLinejoin="round"
    />
  </svg>
);

const CandyCaneSvg: React.FC<{ size?: number; palette: BrandPalette }> = ({ size = 44, palette }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path
      d="M22 25C22 14 39 14 39 25V53"
      stroke="#0B0D13"
      strokeWidth="14"
      strokeLinecap="round"
    />
    <path
      d="M22 25C22 14 39 14 39 25V53"
      stroke="#FFFFFF"
      strokeWidth="8"
      strokeLinecap="round"
    />
    <path
      d="M22 25C22 14 39 14 39 25V53"
      stroke={palette.accent}
      strokeWidth="8"
      strokeDasharray="6 7"
      strokeLinecap="butt"
    />
  </svg>
);

const CartoonStarSvg: React.FC<{ size?: number; variant?: 'coral' | 'violet'; palette: BrandPalette }> = ({
  size = 28,
  variant = 'coral',
  palette,
}) => {
  const gradId = variant === 'coral' ? 'brandStarAccent' : 'brandStarPrimary';
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={variant === 'coral' ? palette.accent : palette.light} />
          <stop offset="100%" stopColor={variant === 'coral' ? palette.accent2 : palette.softTint} />
        </linearGradient>
      </defs>
      <path
        d="M18 3L22.2 12.6L32.5 13.7L24.8 20.8L26.9 31L18 25.8L9.1 31L11.2 20.8L3.5 13.7L13.8 12.6L18 3Z"
        fill={`url(#${gradId})`}
        stroke="#0B0D13"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
    </svg>
  );
};

const CartoonSnowflakeSvg: React.FC<{ size?: number; palette: BrandPalette }> = ({ size = 26, palette }) => (
  <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <g stroke="#0B0D13" strokeWidth="5.2" strokeLinecap="round">
      <line x1="18" y1="4" x2="18" y2="32" />
      <line x1="6" y1="11" x2="30" y2="25" />
      <line x1="30" y1="11" x2="6" y2="25" />
    </g>
    <g stroke={palette.softTint} strokeWidth="2.4" strokeLinecap="round">
      <line x1="18" y1="4" x2="18" y2="32" />
      <line x1="6" y1="11" x2="30" y2="25" />
      <line x1="30" y1="11" x2="6" y2="25" />
    </g>
    <circle cx="18" cy="18" r="3.2" fill={palette.accent} stroke="#0B0D13" strokeWidth="2" />
  </svg>
);

export const OutroScene: React.FC<OutroSceneComponentProps> = ({
  dinerVideoUrl,
  bannerImageUrl,
  showcaseThumbnails,
  backgroundStartFrom = 0,
  plateMuted = true,
  appName,
  tagline,
  appIconUrl,
  overlayOpacity = 0.92,
  overlayStartFrame = 0,
  actDuration = ACT_DURATIONS.ACT_4_OUTRO,
  aspectRatio,
  brandColor,
  seasonalTheme = 'none',
  lookbookThumbnails = [],
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const safeRect = computeSafeZoneRect(aspectRatio);
  const subtitleReserve = getSubtitleReserveHeight(aspectRatio);
  const palette = deriveBrandPalette(brandColor);
  const isChristmas = seasonalTheme === 'christmas';

  const localFrame = Math.max(0, frame - overlayStartFrame);
  const popSpring = spring({
    frame: localFrame,
    fps,
    config: MOTION_PRESETS.punchy,
  });

  const cardScale = interpolate(popSpring, [0, 1], [0.72, 1.0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const cardTranslateY = interpolate(popSpring, [0, 1], [28, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const cardOpacity = interpolate(localFrame, [0, 8], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const backdropFade = interpolate(localFrame, [0, 10], [0.78, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const sweepProgress = interpolate(localFrame, [8, Math.max(36, actDuration - 16)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Deterministic festive sticker motions
  const hatWiggleDeg = Math.sin(localFrame * 0.22) * 5;
  const treeSpring = spring({
    frame: Math.max(0, localFrame - 4),
    fps,
    config: MOTION_PRESETS.punchy,
  });
  const giftSpring = spring({
    frame: Math.max(0, localFrame - 8),
    fps,
    config: MOTION_PRESETS.punchy,
  });
  const treeBobY = Math.sin(localFrame * 0.18) * 3;
  const giftBobY = Math.sin(localFrame * 0.18 + 1.6) * 3;
  const caneTiltDeg = -14 + Math.sin(localFrame * 0.16) * 4;
  const starScale1 = 0.88 + 0.18 * Math.sin(localFrame * 0.26);
  const starScale2 = 0.88 + 0.18 * Math.sin(localFrame * 0.26 + 2.1);
  const snowFloatY = Math.sin(localFrame * 0.15) * 4;

  const isNineSixteen = aspectRatio === '9:16';
  const isSquare = aspectRatio === '1:1';

  const displayThumbnails =
    showcaseThumbnails && showcaseThumbnails.length > 0
      ? showcaseThumbnails
      : lookbookThumbnails;

  const containerHeight = safeRect.height - subtitleReserve - 16;
  const maxCardHeight = safeRect.height - subtitleReserve - 20;
  const cardWidth = Math.round(safeRect.width * 0.92);

  const iconSize = isNineSixteen ? 86 : isSquare ? 56 : 70;
  const titleFontSize = isNineSixteen ? 42 : isSquare ? 30 : 36;
  const taglineFontSize = isNineSixteen ? 20 : isSquare ? 16 : 18;
  const cardPad = isNineSixteen ? '24px 22px' : isSquare ? '16px 18px' : '20px 20px';
  const cardGap = isNineSixteen ? 16 : isSquare ? 12 : 14;

  const gridCols = isSquare ? 4 : 2;
  const gridMaxWidth = isNineSixteen ? 560 : isSquare ? '100%' : 440;
  const thumbHeight = isNineSixteen ? 348 : isSquare ? 272 : 268;

  const hasStaticBanner = Boolean(bannerImageUrl);

  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0D13', overflow: 'hidden' }}>
      {/* Background: Static Studio Banner when provided, else legacy video plate */}
      {bannerImageUrl ? (
        <Img
          src={staticFile(bannerImageUrl)}
          style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center center' }}
        />
      ) : (
        <MediaPlate src={dinerVideoUrl} startFrom={backgroundStartFrom} muted={plateMuted} />
      )}

      {/* Scrim + Layer 1 Background Bokeh Snowfall + Showcase Popup + Layer 2 Foreground Crisp Snowfall */}
      {frame >= overlayStartFrame && (
        <AbsoluteFill style={{ zIndex: 20 }}>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: hasStaticBanner
                ? 'rgba(8, 10, 18, 0.55)'
                : `rgba(8, 10, 18, ${overlayOpacity})`,
              backdropFilter: hasStaticBanner ? undefined : 'blur(18px)',
              WebkitBackdropFilter: hasStaticBanner ? undefined : 'blur(18px)',
              opacity: backdropFade,
              zIndex: 10,
            }}
          />

          {/* Layer 1: Background Bokeh Snowfall (Christmas theme only) */}
          {isChristmas && <SnowfallOverlay frame={localFrame} layer="bg" />}

          {/* Safe-Zone Clamped Showcase Popup Container (zIndex: 20) */}
          <div
            data-qa-box="store-badges"
            style={{
              position: 'absolute',
              left: safeRect.x,
              top: safeRect.y,
              width: safeRect.width,
              height: containerHeight,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              zIndex: 20,
            }}
          >
            {/* Large Animated Showcase Popup Card */}
            <div
              style={{
                position: 'relative',
                width: cardWidth,
                maxWidth: '100%',
                maxHeight: maxCardHeight,
                padding: cardPad,
                borderRadius: 28,
                background:
                  'linear-gradient(160deg, rgba(20, 23, 40, 0.88) 0%, rgba(11, 13, 24, 0.94) 100%)',
                border: '2px solid rgba(255, 255, 255, 0.24)',
                boxShadow: `0 28px 72px rgba(0, 0, 0, 0.72), 0 0 42px ${brandColor}44, inset 0 1px 0 rgba(255, 255, 255, 0.16)`,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: cardGap,
                boxSizing: 'border-box',
                overflow: 'hidden',
                opacity: cardOpacity,
                transform: `translate3d(0, ${cardTranslateY.toFixed(2)}px, 0) scale(${cardScale.toFixed(4)})`,
              }}
            >
              {/* Subtle SpotlightSweep Sheen */}
              <SpotlightSweep
                progress={sweepProgress}
                angle={-22}
                width="42%"
                tint="rgba(255, 255, 255, 0.32)"
              />

              {/* Brand-Palette Cartoon Christmas Corner Accents (Christmas theme only) */}
              {isChristmas && (
                <>
                  <div
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      left: isSquare ? 14 : 20,
                      top: isSquare ? 12 : 18,
                      zIndex: 3,
                      pointerEvents: 'none',
                      transform: `translateY(${treeBobY.toFixed(2)}px) scale(${treeSpring.toFixed(4)}) rotate(-4deg)`,
                    }}
                  >
                    <ChristmasTreeSvg size={isSquare ? 42 : 52} palette={palette} />
                  </div>

                  <div
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      right: isSquare ? 14 : 20,
                      top: isSquare ? 12 : 18,
                      zIndex: 3,
                      pointerEvents: 'none',
                      transform: `translateY(${giftBobY.toFixed(2)}px) scale(${giftSpring.toFixed(4)}) rotate(5deg)`,
                    }}
                  >
                    <GiftBoxSvg size={isSquare ? 40 : 48} palette={palette} />
                  </div>

                  <div
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      left: isSquare ? 12 : 18,
                      bottom: isSquare ? 10 : 14,
                      zIndex: 3,
                      pointerEvents: 'none',
                      transform: `rotate(${caneTiltDeg.toFixed(2)}deg)`,
                    }}
                  >
                    <CandyCaneSvg size={isSquare ? 36 : 44} palette={palette} />
                  </div>

                  <div
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      right: isSquare ? 16 : 24,
                      bottom: isSquare ? 12 : 18,
                      zIndex: 3,
                      pointerEvents: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      transform: `translateY(${snowFloatY.toFixed(2)}px)`,
                    }}
                  >
                    <div style={{ transform: `scale(${starScale1.toFixed(3)})` }}>
                      <CartoonStarSvg size={isSquare ? 22 : 28} variant="coral" palette={palette} />
                    </div>
                    <CartoonSnowflakeSvg size={isSquare ? 22 : 26} palette={palette} />
                  </div>

                  <div
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      left: isSquare ? 64 : 82,
                      top: isSquare ? 18 : 26,
                      zIndex: 3,
                      pointerEvents: 'none',
                      transform: `scale(${starScale2.toFixed(3)}) rotate(12deg)`,
                    }}
                  >
                    <CartoonStarSvg size={isSquare ? 18 : 22} variant="violet" palette={palette} />
                  </div>
                </>
              )}

              {/* App Icon (with Brand Santa Hat) + Brand Title + Tagline */}
              <div
                style={{
                  position: 'relative',
                  zIndex: 2,
                  display: 'flex',
                  flexDirection: isSquare ? 'row' : 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: isSquare ? 14 : 8,
                  textAlign: isSquare ? 'left' : 'center',
                }}
              >
                <div style={{ position: 'relative', flexShrink: 0, overflow: 'visible' }}>
                  <div
                    style={{
                      width: iconSize,
                      height: iconSize,
                      borderRadius: isSquare ? 16 : 22,
                      overflow: 'hidden',
                      border: `2.5px solid ${brandColor}`,
                      boxShadow: `0 12px 32px ${brandColor}66`,
                      backgroundColor: '#11131A',
                    }}
                  >
                    <Img
                      src={staticFile(appIconUrl)}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  </div>
                  {isChristmas && (
                    <div
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        top: isSquare ? -18 : -24,
                        right: isSquare ? -16 : -20,
                        zIndex: 4,
                        pointerEvents: 'none',
                        transform: `rotate(${(16 + hatWiggleDeg).toFixed(2)}deg)`,
                        transformOrigin: '40% 70%',
                      }}
                    >
                      <SantaHatSvg size={isSquare ? 38 : 52} palette={palette} />
                    </div>
                  )}
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: isSquare ? 'flex-start' : 'center',
                    gap: 4,
                  }}
                >
                  <div
                    style={{
                      color: '#FFFFFF',
                      fontSize: titleFontSize,
                      fontWeight: 900,
                      letterSpacing: '-0.02em',
                      lineHeight: 1.08,
                    }}
                  >
                    {appName}
                  </div>

                  <div
                    style={{
                      color: palette.softTint,
                      fontSize: taglineFontSize,
                      fontWeight: 800,
                      letterSpacing: '0.09em',
                      lineHeight: 1.2,
                    }}
                  >
                    {tagline}
                  </div>
                </div>
              </div>

              {/* Animated Full-Body Editorial 4-Look Showcase Grid */}
              {displayThumbnails.length > 0 && (
                <div
                  style={{
                    position: 'relative',
                    zIndex: 2,
                    width: '100%',
                    maxWidth: gridMaxWidth,
                    display: 'grid',
                    gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
                    gap: isSquare ? 10 : 12,
                  }}
                >
                  {displayThumbnails.slice(0, 4).map((thumbUrl, idx) => {
                    const cardSpring = spring({
                      frame: Math.max(0, localFrame - idx * 4),
                      fps,
                      config: MOTION_PRESETS.punchy,
                    });
                    const itemScale = interpolate(cardSpring, [0, 1], [0.78, 1.0], {
                      extrapolateLeft: 'clamp',
                      extrapolateRight: 'clamp',
                    });
                    const itemY = interpolate(cardSpring, [0, 1], [24, 0], {
                      extrapolateLeft: 'clamp',
                      extrapolateRight: 'clamp',
                    });
                    const itemTilt = idx % 2 === 0 ? -1.5 : 1.5;

                    const kbScale = interpolate(localFrame, [0, actDuration], [1.0, 1.09], {
                      extrapolateLeft: 'clamp',
                      extrapolateRight: 'clamp',
                    });
                    const kbX = interpolate(
                      localFrame,
                      [0, actDuration],
                      [0, idx % 2 === 0 ? 4 : -4],
                      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
                    );
                    const kbY = interpolate(
                      localFrame,
                      [0, actDuration],
                      [0, idx < 2 ? -3 : 3],
                      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
                    );

                    // Staggered brand-derived shimmer border pulse
                    const pulse = Math.max(0, Math.sin((localFrame - idx * 8) * 0.14));
                    const borderColor =
                      pulse > 0.35
                        ? hexRgba(palette.accent, 0.48 + 0.48 * pulse)
                        : hexRgba(palette.softTint, 0.24);

                    return (
                      <div
                        key={`${thumbUrl}-${idx}`}
                        style={{
                          height: thumbHeight,
                          aspectRatio: '3 / 4',
                          width: '100%',
                          borderRadius: 16,
                          overflow: 'hidden',
                          border: `2px solid ${borderColor}`,
                          backgroundColor: '#090B12',
                          boxShadow: `0 10px 24px rgba(0, 0, 0, 0.48), 0 0 ${Math.round(pulse * 18)}px ${hexRgba(palette.accent, pulse * 0.45)}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          transform: `translate3d(0, ${itemY.toFixed(2)}px, 0) scale(${itemScale.toFixed(4)}) rotate(${itemTilt}deg)`,
                        }}
                      >
                        <Img
                          src={staticFile(thumbUrl)}
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'contain',
                            objectPosition: 'center center',
                            transform: `translate3d(${kbX.toFixed(2)}px, ${kbY.toFixed(2)}px, 0) scale(${kbScale.toFixed(4)})`,
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Readable Store Badges */}
              <div
                style={{
                  position: 'relative',
                  zIndex: 2,
                  display: 'flex',
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: isSquare ? 12 : 16,
                  width: '100%',
                }}
              >
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 10,
                    minWidth: isSquare ? 196 : 218,
                    padding: isSquare ? '9px 16px' : '12px 20px',
                    borderRadius: 14,
                    backgroundColor: '#0B0D13',
                    border: '1.5px solid rgba(255, 255, 255, 0.28)',
                    color: '#FFFFFF',
                    boxShadow: '0 10px 26px rgba(0, 0, 0, 0.45)',
                    boxSizing: 'border-box',
                  }}
                >
                  <AppStoreGlyph />
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                    <span style={{ fontSize: 12, fontWeight: 600, opacity: 0.78, lineHeight: 1.1 }}>
                      Download on the
                    </span>
                    <span style={{ fontSize: isSquare ? 19 : 22, fontWeight: 800, lineHeight: 1.15 }}>
                      App Store
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 10,
                    minWidth: isSquare ? 196 : 218,
                    padding: isSquare ? '9px 16px' : '12px 20px',
                    borderRadius: 14,
                    backgroundColor: '#0B0D13',
                    border: `1.5px solid ${brandColor}`,
                    color: '#FFFFFF',
                    boxShadow: `0 10px 26px ${brandColor}40`,
                    boxSizing: 'border-box',
                  }}
                >
                  <GooglePlayGlyph accentColor={brandColor} />
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                    <span style={{ fontSize: 12, fontWeight: 700, opacity: 0.78, lineHeight: 1.1 }}>
                      GET IT ON
                    </span>
                    <span style={{ fontSize: isSquare ? 19 : 22, fontWeight: 800, lineHeight: 1.15 }}>
                      Google Play
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Layer 2: Foreground Crisp Snowfall (Christmas theme only) */}
          {isChristmas && <SnowfallOverlay frame={localFrame} layer="fg" />}
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
