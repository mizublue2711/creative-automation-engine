import React from 'react';
import { Img, staticFile } from 'remotion';

interface StoreBadgesProps {
  appStoreUrl?: string;
  googlePlayUrl?: string;
  badgeHeight?: number;
}

export const StoreBadges: React.FC<StoreBadgesProps> = ({
  appStoreUrl = 'brand/badge_app_store.svg',
  googlePlayUrl = 'brand/badge_google_play.svg',
  badgeHeight = 44,
}) => {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
      }}
    >
      <div
        style={{
          height: badgeHeight,
          borderRadius: 8,
          overflow: 'hidden',
          backgroundColor: '#000000',
          border: '1px solid rgba(255,255,255,0.2)',
          display: 'flex',
          alignItems: 'center',
          padding: '0 14px',
        }}
      >
        <Img
          src={staticFile(appStoreUrl)}
          style={{ height: badgeHeight * 0.65, objectFit: 'contain' }}
          onError={(e) => {
            (e.currentTarget as HTMLElement).style.display = 'none';
          }}
        />
        <span style={{ color: '#FFFFFF', fontSize: 13, fontWeight: 600, marginLeft: 6 }}>
          App Store
        </span>
      </div>

      <div
        style={{
          height: badgeHeight,
          borderRadius: 8,
          overflow: 'hidden',
          backgroundColor: '#000000',
          border: '1px solid rgba(255,255,255,0.2)',
          display: 'flex',
          alignItems: 'center',
          padding: '0 14px',
        }}
      >
        <Img
          src={staticFile(googlePlayUrl)}
          style={{ height: badgeHeight * 0.65, objectFit: 'contain' }}
          onError={(e) => {
            (e.currentTarget as HTMLElement).style.display = 'none';
          }}
        />
        <span style={{ color: '#FFFFFF', fontSize: 13, fontWeight: 600, marginLeft: 6 }}>
          Google Play
        </span>
      </div>
    </div>
  );
};
