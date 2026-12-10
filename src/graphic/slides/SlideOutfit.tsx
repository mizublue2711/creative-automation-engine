import React from 'react';
import { Img, staticFile } from 'remotion';
import { CarouselOutfitSlideSchema } from '../../../configs/schemas/GraphicProps.schema';
import { z } from 'zod';

type SlideOutfitProps = z.infer<typeof CarouselOutfitSlideSchema>;

export const SlideOutfit: React.FC<SlideOutfitProps> = ({
  variant,
  badge,
  headline,
  subheadline,
  outfitIndex,
  outfitName,
  beforeImageUrl,
  afterImageUrl,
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
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        overflow: 'hidden',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
      }}
    >
      {/* Full-Bleed 100% After Editorial Image */}
      <Img
        src={staticFile(afterImageUrl)}
        alt={outfitName}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: 'center top',
        }}
      />

      {/* Top Row: Before PiP Card + Slide Index */}
      <div
        style={{
          position: 'relative',
          zIndex: 10,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          padding: '52px 52px 0 52px',
        }}
      >
        {/* Before Selfie Picture-in-Picture (PiP) */}
        <div
          style={{
            width: 224,
            borderRadius: isPF ? 10 : 24,
            overflow: 'hidden',
            backgroundColor: isPF ? '#0C0D12' : '#151821',
            border: isPF
              ? '2.5px solid rgba(255, 255, 255, 0.95)'
              : '3px solid rgba(255, 255, 255, 0.9)',
            boxShadow: '0 24px 56px rgba(0, 0, 0, 0.65)',
          }}
        >
          <Img
            src={staticFile(beforeImageUrl)}
            alt="Original selfie"
            style={{
              width: '100%',
              height: 288,
              objectFit: 'cover',
              objectPosition: 'center top',
              display: 'block',
            }}
          />
          <div
            style={{
              padding: '9px 10px',
              backgroundColor: 'rgba(11, 13, 19, 0.9)',
              borderTop: '1px solid rgba(255, 255, 255, 0.15)',
              textAlign: 'center',
              fontSize: isPF ? 13 : 14,
              fontWeight: 800,
              letterSpacing: isPF ? 1.4 : 1,
              color: '#FFFFFF',
            }}
          >
            {isPF ? '1 SELFIE → ZERO RETOUCH' : '1 SELFIE → INSTANT FIT'}
          </div>
        </div>

        {/* Look Index Pill */}
        <div
          style={{
            padding: '10px 22px',
            borderRadius: isPF ? 4 : 999,
            backgroundColor: isPF ? 'rgba(7, 8, 11, 0.82)' : 'rgba(11, 13, 19, 0.72)',
            backdropFilter: 'blur(14px)',
            border: isPF
              ? '1px solid rgba(225, 29, 72, 0.55)'
              : '1px solid rgba(255, 255, 255, 0.18)',
            fontSize: 22,
            fontWeight: 800,
            color: isPF ? '#FB7185' : '#F3B755',
            letterSpacing: isPF ? 2 : 1,
          }}
        >
          0{outfitIndex} / 04
        </div>
      </div>

      {/* Bottom Smooth Dark Gradient Overlay + Editorial Copy */}
      <div
        style={{
          position: 'relative',
          zIndex: 10,
          marginTop: 'auto',
          padding: '180px 60px 68px 60px',
          background:
            'linear-gradient(to top, rgba(11, 13, 19, 0.95) 0%, rgba(11, 13, 19, 0.76) 46%, rgba(11, 13, 19, 0.24) 76%, transparent 100%)',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            padding: '10px 22px',
            borderRadius: isPF ? 4 : 999,
            backgroundColor: isPF ? '#BE123C' : '#5322FF',
            color: '#FFFFFF',
            fontWeight: 800,
            fontSize: 20,
            letterSpacing: isPF ? 2.4 : 1.8,
            textTransform: 'uppercase',
            marginBottom: 18,
            boxShadow: isPF
              ? '0 8px 24px rgba(190, 18, 60, 0.48)'
              : '0 8px 24px rgba(83, 34, 255, 0.45)',
          }}
        >
          {badge || `LOOK 0${outfitIndex}`}
        </div>

        <h2
          style={{
            fontFamily:
              "'Instrument Serif', 'Playfair Display', 'Didot', Georgia, serif",
            fontSize: isPF ? 70 : 82,
            lineHeight: isPF ? 1.05 : 1.04,
            fontWeight: 400,
            fontStyle: isPF ? 'italic' : 'normal',
            color: '#FFFFFF',
            margin: '0 0 12px 0',
            textShadow: '0 4px 20px rgba(0, 0, 0, 0.65)',
          }}
        >
          {headline}
        </h2>

        {subheadline && (
          <p
            style={{
              fontSize: 28,
              color: '#D1D5DB',
              fontWeight: 500,
              margin: 0,
            }}
          >
            {subheadline}
          </p>
        )}
      </div>
    </div>
  );
};
