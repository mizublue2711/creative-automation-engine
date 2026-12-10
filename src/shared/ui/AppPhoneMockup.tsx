import React from 'react';
import { interpolate, useCurrentFrame, Img, staticFile } from 'remotion';

interface AppPhoneMockupProps {
  screenAssetUrl: string;
  templateName?: string;
  glowColor?: string;
}

export const AppPhoneMockup: React.FC<AppPhoneMockupProps> = ({
  screenAssetUrl,
  templateName,
  glowColor = '#5322FF',
}) => {
  const frame = useCurrentFrame();

  const floatY = interpolate(Math.sin(frame / 15), [-1, 1], [-8, 8]);
  const glowOpacity = interpolate(Math.sin(frame / 20), [-1, 1], [0.35, 0.65]);

  return (
    <div
      style={{
        position: 'relative',
        width: 320,
        height: 640,
        borderRadius: 48,
        padding: 12,
        background: 'linear-gradient(145deg, #2D3142, #111319)',
        boxShadow: `0 24px 60px rgba(0,0,0,0.6), 0 0 50px ${glowColor}${Math.round(
          glowOpacity * 255
        ).toString(16).padStart(2, '0')}`,
        transform: `translateY(${floatY}px)`,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Notch / Dynamic Island */}
      <div
        style={{
          position: 'absolute',
          top: 18,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 90,
          height: 20,
          backgroundColor: '#000000',
          borderRadius: 20,
          zIndex: 10,
        }}
      />

      {/* Screen Frame */}
      <div
        style={{
          flex: 1,
          borderRadius: 38,
          overflow: 'hidden',
          backgroundColor: '#0B0D13',
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Img
          src={staticFile(screenAssetUrl)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
          }}
          onError={(e) => {
            // Fallback placeholder display if asset is pending ingestion
            (e.currentTarget as HTMLElement).style.display = 'none';
          }}
        />

        {/* Fallback Mock UI header/body */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            padding: '40px 16px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            background: 'linear-gradient(180deg, rgba(11,13,19,0.2) 0%, rgba(11,13,19,0.85) 100%)',
            pointerEvents: 'none',
          }}
        >
          <div style={{ color: '#F7F8FA', fontSize: 13, fontWeight: 700, letterSpacing: 0.5 }}>
            MAGIC SWAP STUDIO
          </div>
          {templateName && (
            <div
              style={{
                backgroundColor: 'rgba(83, 34, 255, 0.35)',
                border: '1px solid rgba(83, 34, 255, 0.7)',
                backdropFilter: 'blur(8px)',
                borderRadius: 12,
                padding: '8px 12px',
                color: '#FFFFFF',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              Preset: {templateName}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
