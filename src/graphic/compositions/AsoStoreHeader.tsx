import React from 'react';
import { Img, staticFile } from 'remotion';
import { AsoHeaderProps } from '../../../configs/schemas/GraphicProps.schema';

interface PhoneFrameSpec {
  url?: string;
  label: string;
  width: number;
  height: number;
  borderRadius: number;
  transform: string;
  isCenter?: boolean;
}

export const AsoStoreHeader: React.FC<AsoHeaderProps> = ({
  width = 3840,
  height = 1646,
  variant,
  brandName = 'Brand',
  title,
  subtitle,
  brandColor = '#5322FF',
  appIconUrl,
  phoneScreenUrls,
  phoneLabels,
  featureBadges,
}) => {
  const isPF = variant === 'patricia_faure';
  const phones: PhoneFrameSpec[] = [
    {
      url: phoneScreenUrls?.[0],
      label: phoneLabels?.[0] ?? featureBadges[0] ?? 'Feature 1',
      width: 440,
      height: 900,
      borderRadius: 56,
      transform: 'rotate(-5deg) translateY(36px)',
    },
    {
      url: phoneScreenUrls?.[1],
      label: phoneLabels?.[1] ?? brandName,
      width: 490,
      height: 1000,
      borderRadius: 62,
      transform: 'rotate(0deg)',
      isCenter: true,
    },
    {
      url: phoneScreenUrls?.[2],
      label: phoneLabels?.[2] ?? featureBadges[1] ?? 'Feature 3',
      width: 440,
      height: 900,
      borderRadius: 56,
      transform: 'rotate(5deg) translateY(36px)',
    },
  ];

  return (
    <div
      style={{
        width,
        height,
        backgroundColor: isPF ? '#07080B' : '#0B0D13',
        color: '#F7F8FA',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 200px',
        boxSizing: 'border-box',
        position: 'relative',
        overflow: 'hidden',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
      }}
    >
      {/* Background radial gradient spotlights */}
      <div
        style={{
          position: 'absolute',
          top: -220,
          left: '16%',
          width: 1450,
          height: 1450,
          borderRadius: 999,
          background: `radial-gradient(circle, ${brandColor}42 0%, transparent 65%)`,
          filter: 'blur(120px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: -300,
          right: '8%',
          width: 1200,
          height: 1200,
          borderRadius: 999,
          background: `radial-gradient(circle, ${brandColor}33 0%, transparent 65%)`,
          filter: 'blur(120px)',
        }}
      />

      {/* Left Column: App Icon, Brand Title, Subtitle & Feature Badges */}
      <div style={{ maxWidth: 1760, zIndex: 10 }}>
        {/* App Icon + Brand Lockup Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 32,
            marginBottom: 42,
          }}
        >
          {appIconUrl && (
            <div
              style={{
                width: 148,
                height: 148,
                borderRadius: 36,
                overflow: 'hidden',
                border: '2px solid rgba(255, 255, 255, 0.18)',
                boxShadow: `0 24px 60px rgba(0, 0, 0, 0.65), 0 0 40px ${brandColor}45`,
                backgroundColor: '#151821',
                flexShrink: 0,
              }}
            >
              <Img
                src={staticFile(appIconUrl)}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                }}
              />
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                alignSelf: 'flex-start',
                gap: 12,
                padding: '12px 28px',
                borderRadius: isPF ? 8 : 999,
                backgroundColor: isPF ? 'rgba(190, 18, 60, 0.28)' : `${brandColor}28`,
                border: isPF ? '2px solid rgba(225, 29, 72, 0.85)' : `2px solid ${brandColor}88`,
              }}
            >
              <span
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 999,
                  backgroundColor: isPF ? '#FB7185' : '#F3B755',
                  display: 'inline-block',
                }}
              />
              <span
                style={{
                  fontSize: 26,
                  fontWeight: 800,
                  letterSpacing: isPF ? 2.8 : 2.2,
                  color: '#FFFFFF',
                  textTransform: 'uppercase',
                }}
              >
                {isPF ? 'UNAPOLOGETIC AI CREATIVE SUITE' : 'NEXT-GEN AI CREATIVE SUITE'}
              </span>
            </div>
            <span
              style={{
                fontSize: 40,
                fontWeight: 800,
                letterSpacing: '-0.02em',
                color: '#E5E7EB',
              }}
            >
              {brandName}
            </span>
          </div>
        </div>

        {/* Store Title */}
        <h1
          style={{
            fontSize: 126,
            lineHeight: 1.03,
            fontWeight: 900,
            letterSpacing: '-0.035em',
            margin: '0 0 28px 0',
          }}
        >
          {title}
        </h1>

        {/* Subtitle */}
        <p
          style={{
            fontSize: 44,
            lineHeight: 1.35,
            color: '#A1A8B8',
            margin: '0 0 56px 0',
            maxWidth: 1580,
          }}
        >
          {subtitle}
        </p>

        {/* Feature Pill Tags */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
          {featureBadges.map((badge) => (
            <div
              key={badge}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 14,
                padding: '20px 38px',
                borderRadius: isPF ? 12 : 24,
                backgroundColor: isPF ? '#12141C' : '#151821',
                border: isPF
                  ? '2px solid rgba(255, 255, 255, 0.22)'
                  : '2px solid rgba(255, 255, 255, 0.16)',
                fontSize: 32,
                fontWeight: 700,
                color: '#FFFFFF',
                boxShadow: '0 12px 30px rgba(0, 0, 0, 0.4)',
              }}
            >
              <span style={{ color: isPF ? '#FB7185' : '#F3B755', fontWeight: 900 }}>✓</span>
              <span>{badge}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Right Column: Triple iPhone Mockups */}
      <div
        style={{
          zIndex: 10,
          display: 'flex',
          alignItems: 'center',
          gap: 36,
        }}
      >
        {phones.map((phone, idx) => (
          <div
            key={`${phone.label}-${idx}`}
            style={{
              width: phone.width,
              height: phone.height,
              borderRadius: phone.borderRadius,
              backgroundColor: '#0E1017',
              padding: 14,
              boxSizing: 'border-box',
              border: phone.isCenter
                ? `4px solid ${brandColor}`
                : '3px solid rgba(255, 255, 255, 0.18)',
              transform: phone.transform,
              zIndex: phone.isCenter ? 3 : 1,
              boxShadow: phone.isCenter
                ? `0 50px 120px rgba(0, 0, 0, 0.85), 0 0 70px ${brandColor}66`
                : '0 40px 100px rgba(0, 0, 0, 0.72)',
              display: 'flex',
            }}
          >
            <div
              style={{
                width: '100%',
                height: '100%',
                borderRadius: phone.borderRadius - 12,
                overflow: 'hidden',
                position: 'relative',
                backgroundColor: '#151821',
              }}
            >
              {/* Dynamic Island */}
              <div
                style={{
                  position: 'absolute',
                  top: 18,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: 126,
                  height: 34,
                  borderRadius: 999,
                  backgroundColor: '#050608',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  zIndex: 10,
                }}
              />

              {phone.url && (
                <Img
                  src={staticFile(phone.url)}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    objectPosition: 'center top',
                    display: 'block',
                  }}
                />
              )}

              {/* Bottom Feature Label Pill */}
              <div
                style={{
                  position: 'absolute',
                  bottom: 24,
                  left: 20,
                  right: 20,
                  padding: '16px 22px',
                  borderRadius: 24,
                  backgroundColor: 'rgba(11, 13, 19, 0.8)',
                  backdropFilter: 'blur(16px)',
                  border: phone.isCenter
                    ? `1.5px solid ${brandColor}AA`
                    : '1px solid rgba(255, 255, 255, 0.16)',
                  textAlign: 'center',
                  zIndex: 10,
                }}
              >
                <span
                  style={{
                    fontSize: phone.isCenter ? 28 : 24,
                    fontWeight: 800,
                    letterSpacing: 0.4,
                    color: '#FFFFFF',
                  }}
                >
                  {phone.label}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
