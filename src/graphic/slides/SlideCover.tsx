import React from 'react';
import { Img, staticFile } from 'remotion';
import { CarouselCoverSlideSchema } from '../../../configs/schemas/GraphicProps.schema';
import { z } from 'zod';

type SlideCoverProps = z.infer<typeof CarouselCoverSlideSchema>;

export const SlideCover: React.FC<SlideCoverProps> = ({
  variant,
  brandName = 'Brand',
  partLabel,
  scriptAccent,
  headline,
  heroImageUrl,
  ctaText,
}) => {
  const isPF = variant === 'patricia_faure';
  return (
    <div
      style={{
        width: 1080,
        height: 1350,
        backgroundColor: isPF ? '#07080B' : '#0B0D13',
        color: '#F7F8FA',
        position: 'relative',
        overflow: 'hidden',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
      }}
    >
      {/* Full-Bleed Editorial Hero Image */}
      <Img
        src={staticFile(heroImageUrl)}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: 'center top',
        }}
      />

      {/* Top Scrim for Editorial Headroom Readability */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 520,
          background: isPF
            ? 'linear-gradient(to bottom, rgba(7, 8, 11, 0.84) 0%, rgba(7, 8, 11, 0.42) 55%, transparent 100%)'
            : 'linear-gradient(to bottom, rgba(11, 13, 19, 0.72) 0%, rgba(11, 13, 19, 0.35) 55%, transparent 100%)',
          zIndex: 2,
        }}
      />

      {/* Bottom Scrim for Footer CTA */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 360,
          background: isPF
            ? 'linear-gradient(to top, rgba(7, 8, 11, 0.92) 0%, rgba(7, 8, 11, 0.5) 55%, transparent 100%)'
            : 'linear-gradient(to top, rgba(11, 13, 19, 0.88) 0%, rgba(11, 13, 19, 0.45) 55%, transparent 100%)',
          zIndex: 2,
        }}
      />

      {/* Center 1:1 Safe Zone Container (y: 135px .. 1215px) */}
      <div
        style={{
          position: 'relative',
          zIndex: 10,
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
          paddingTop: 145,
          paddingBottom: 150,
          paddingLeft: 72,
          paddingRight: 72,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        {/* Top Cover Typography inside Headroom (never obscures face) */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
          }}
        >
          {partLabel && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: isPF ? '9px 24px' : '8px 22px',
                borderRadius: isPF ? 4 : 999,
                backgroundColor: isPF ? 'rgba(18, 8, 12, 0.78)' : 'rgba(11, 13, 19, 0.56)',
                backdropFilter: 'blur(12px)',
                border: isPF
                  ? '1px solid rgba(225, 29, 72, 0.78)'
                  : '1px solid rgba(243, 183, 85, 0.6)',
                color: isPF ? '#FFE4E6' : '#F3B755',
                fontWeight: 800,
                fontSize: 20,
                letterSpacing: isPF ? 4 : 3,
                textTransform: 'uppercase',
                marginBottom: 12,
              }}
            >
              {partLabel}
            </div>
          )}

          {scriptAccent && (
            <div
              style={{
                fontFamily:
                  "'Great Vibes', 'Snell Roundhand', 'Savoye LET', 'Brush Script MT', cursive",
                fontSize: isPF ? 130 : 124,
                fontWeight: 400,
                lineHeight: 0.92,
                color: isPF ? '#FFE4E6' : '#FFF8EC',
                textShadow: '0 6px 28px rgba(0, 0, 0, 0.75)',
                marginBottom: 0,
              }}
            >
              {scriptAccent}
            </div>
          )}

          <h1
            style={{
              fontFamily:
                "'Instrument Serif', 'Playfair Display', 'Didot', Georgia, serif",
              fontSize: isPF ? 84 : 78,
              lineHeight: 1.02,
              fontWeight: 400,
              fontStyle: isPF ? 'italic' : 'normal',
              letterSpacing: isPF ? '-0.02em' : '-0.015em',
              color: '#FFFFFF',
              margin: scriptAccent ? '-10px 0 0 0' : '0',
              textShadow: '0 6px 26px rgba(0, 0, 0, 0.8)',
            }}
          >
            {headline}
          </h1>
        </div>

        {/* Bottom Footer CTA inside Center 1:1 Safe Zone */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '20px 28px',
            borderRadius: isPF ? 6 : 20,
            backgroundColor: isPF ? 'rgba(7, 8, 11, 0.84)' : 'rgba(11, 13, 19, 0.72)',
            backdropFilter: 'blur(16px)',
            border: isPF
              ? '1px solid rgba(225, 29, 72, 0.55)'
              : '1px solid rgba(255, 255, 255, 0.16)',
            boxShadow: '0 18px 44px rgba(0, 0, 0, 0.5)',
          }}
        >
          <span
            style={{
              fontSize: 24,
              fontWeight: 800,
              color: '#FFFFFF',
              letterSpacing: 1.5,
            }}
          >
            {ctaText}
          </span>
          <span
            style={{
              fontSize: 24,
              fontWeight: 800,
              color: isPF ? '#FB7185' : '#A78BFA',
              letterSpacing: 0.4,
            }}
          >
            {brandName}
          </span>
        </div>
      </div>
    </div>
  );
};
