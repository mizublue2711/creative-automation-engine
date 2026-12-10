import React from 'react';
import { Img, staticFile } from 'remotion';
import { CarouselOutroSlideSchema } from '../../../configs/schemas/GraphicProps.schema';
import { z } from 'zod';

type SlideOutroProps = z.infer<typeof CarouselOutroSlideSchema>;

export const SlideOutro: React.FC<SlideOutroProps> = ({
  variant,
  brandName = 'Brand',
  badge,
  headline,
  tagline,
  ctaHeadline,
  brandLogoUrl,
  previewThumbnails = [],
}) => {
  const isPF = variant === 'patricia_faure';
  return (
    <div
      style={{
        width: 1080,
        height: 1350,
        backgroundColor: isPF ? '#07080B' : '#0B0D13',
        color: '#F7F8FA',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '72px 64px',
        boxSizing: 'border-box',
        position: 'relative',
        overflow: 'hidden',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
      }}
    >
      {/* Background Accent Aura (#5322FF) */}
      <div
        style={{
          position: 'absolute',
          top: '14%',
          width: 780,
          height: 780,
          borderRadius: 999,
          background: isPF
            ? 'radial-gradient(circle, rgba(190, 18, 60, 0.38) 0%, rgba(83, 34, 255, 0.16) 45%, transparent 70%)'
            : 'radial-gradient(circle, rgba(83, 34, 255, 0.38) 0%, transparent 68%)',
          filter: 'blur(90px)',
        }}
      />

      {/* Badge */}
      {badge && (
        <div
          style={{
            zIndex: 10,
            padding: '10px 26px',
            borderRadius: isPF ? 4 : 999,
            backgroundColor: isPF ? 'rgba(190, 18, 60, 0.25)' : 'rgba(83, 34, 255, 0.25)',
            border: isPF
              ? '1.5px solid rgba(225, 29, 72, 0.85)'
              : '1.5px solid rgba(83, 34, 255, 0.85)',
            color: '#FFFFFF',
            fontWeight: 800,
            fontSize: 20,
            letterSpacing: isPF ? 3 : 2.2,
            textTransform: 'uppercase',
            marginBottom: 28,
          }}
        >
          {badge}
        </div>
      )}

      {/* Real Brand Icon + Brand Wordmark */}
      <div
        style={{
          zIndex: 10,
          display: 'flex',
          alignItems: 'center',
          gap: 24,
          marginBottom: 36,
        }}
      >
        <div
          style={{
            width: 112,
            height: 112,
            borderRadius: 28,
            overflow: 'hidden',
            border: '2px solid rgba(255, 255, 255, 0.2)',
            boxShadow: '0 22px 54px rgba(83, 34, 255, 0.5)',
            backgroundColor: '#151821',
          }}
        >
          <Img
            src={staticFile(brandLogoUrl)}
            alt={`${brandName} Logo`}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
        </div>
        <span
          style={{
            fontSize: 48,
            fontWeight: 900,
            letterSpacing: '-0.03em',
            color: '#FFFFFF',
          }}
        >
          {brandName}
        </span>
      </div>

      {/* 4 Preview Thumbnails Row */}
      {previewThumbnails.length > 0 && (
        <div
          style={{
            zIndex: 10,
            display: 'flex',
            justifyContent: 'center',
            gap: 18,
            marginBottom: 42,
          }}
        >
          {previewThumbnails.map((thumbUrl, idx) => (
            <div
              key={`${thumbUrl}-${idx}`}
              style={{
                width: 210,
                height: 280,
                borderRadius: isPF ? 10 : 20,
                overflow: 'hidden',
                border: isPF
                  ? '1.5px solid rgba(255, 255, 255, 0.28)'
                  : '1.5px solid rgba(255, 255, 255, 0.2)',
                boxShadow: '0 20px 44px rgba(0, 0, 0, 0.58)',
                backgroundColor: '#151821',
              }}
            >
              <Img
                src={staticFile(thumbUrl)}
                alt={`Look preview ${idx + 1}`}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  objectPosition: 'center top',
                }}
              />
            </div>
          ))}
        </div>
      )}

      {/* Full CTA Headline */}
      <h1
        style={{
          zIndex: 10,
          fontFamily:
            "'Instrument Serif', 'Playfair Display', 'Didot', Georgia, serif",
          fontSize: isPF ? 56 : 58,
          lineHeight: 1.14,
          fontWeight: 400,
          fontStyle: isPF ? 'italic' : 'normal',
          letterSpacing: '-0.015em',
          margin: '0 0 18px 0',
          maxWidth: 920,
          color: '#FFFFFF',
        }}
      >
        {ctaHeadline || headline}
      </h1>

      <p
        style={{
          zIndex: 10,
          fontSize: isPF ? 20 : 26,
          fontWeight: isPF ? 700 : 400,
          letterSpacing: isPF ? 2.4 : 0,
          textTransform: isPF ? 'uppercase' : 'none',
          color: isPF ? '#FECDD3' : '#A1A8B8',
          lineHeight: 1.4,
          maxWidth: 820,
          margin: '0 0 42px 0',
        }}
      >
        {tagline}
      </p>

      {/* Download Action Box with Vector Store Badges */}
      <div
        style={{
          zIndex: 10,
          backgroundColor: '#151821',
          border: '1px solid rgba(255, 255, 255, 0.16)',
          borderRadius: 28,
          padding: '26px 42px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 18,
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)',
        }}
      >
        <span style={{ fontSize: 23, fontWeight: 700, color: '#E5E7EB' }}>
          Available Free on iOS &amp; Android
        </span>
        <div style={{ display: 'flex', gap: 20 }}>
          {/* App Store Vector Badge */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              padding: '12px 26px',
              borderRadius: 14,
              backgroundColor: '#000000',
              border: '1.5px solid rgba(255, 255, 255, 0.28)',
              textAlign: 'left',
            }}
          >
            <svg width="30" height="36" viewBox="0 0 24 29" fill="none">
              <path
                d="M19.7 15.3c0-3.2 2.6-4.8 2.7-4.9-1.5-2.2-3.8-2.5-4.6-2.5-1.9-.2-3.8 1.2-4.8 1.2-1 0-2.5-1.2-4.2-1.1-2.1 0-4.1 1.3-5.2 3.2-2.3 3.9-.6 9.7 1.6 12.9 1.1 1.6 2.3 3.3 4 3.2 1.6-.1 2.2-1 4.1-1 1.9 0 2.4 1 4.1 1 1.7 0 2.8-1.6 3.9-3.2 1.2-1.8 1.7-3.6 1.8-3.7-.1 0-3.4-1.3-3.4-5.1ZM16.5 5.8c.9-1.1 1.5-2.6 1.3-4.1-1.3.1-2.9.9-3.8 1.9-.8 1-1.5 2.5-1.3 4 1.5.1 2.9-.7 3.8-1.8Z"
                fill="#FFFFFF"
              />
            </svg>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 12, color: '#D1D5DB', lineHeight: 1.1 }}>
                Download on the
              </span>
              <span style={{ fontSize: 22, fontWeight: 700, color: '#FFFFFF', lineHeight: 1.15 }}>
                App Store
              </span>
            </div>
          </div>

          {/* Google Play Vector Badge */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              padding: '12px 26px',
              borderRadius: 14,
              backgroundColor: '#000000',
              border: '1.5px solid rgba(255, 255, 255, 0.28)',
              textAlign: 'left',
            }}
          >
            <svg width="30" height="34" viewBox="0 0 24 27" fill="none">
              <path d="M1.2 1.1C.9 1.4.7 2 .7 2.7v21.6c0 .7.2 1.3.5 1.6l.1.1 12.1-12.1v-.3L1.3 1l-.1.1Z" fill="#32BBFF" />
              <path d="M17.4 17.9 13.4 13.9v-.3l4-4 .1.1 4.8 2.7c1.4.8 1.4 2.1 0 2.9l-4.8 2.7-.1-.1Z" fill="#FFCE00" />
              <path d="M17.5 17.8 13.4 13.7 1.2 25.9c.5.5 1.2.5 2.1 0l14.2-8.1Z" fill="#F14336" />
              <path d="M17.5 9.6 3.3 1.5C2.4 1 1.7 1 1.2 1.5l12.2 12.2 4.1-4.1Z" fill="#00F076" />
            </svg>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 12, color: '#D1D5DB', lineHeight: 1.1, letterSpacing: 0.6 }}>
                GET IT ON
              </span>
              <span style={{ fontSize: 22, fontWeight: 700, color: '#FFFFFF', lineHeight: 1.15 }}>
                Google Play
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
