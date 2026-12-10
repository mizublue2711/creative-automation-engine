// Central SSOT PropPhoneScreenUI - Unified Phone Chassis & Feed View
import React from 'react';

export interface PropPhoneScreenUIProps {
  variant?: 'chassis' | 'feed';
  progress?: number;
  scrollOffset?: number;
  bareScreen?: boolean;
  width?: number | string;
  height?: number | string;
  scale?: number;
  delay?: number;
  style?: React.CSSProperties;
  className?: string;
  children?: React.ReactNode;
  balance?: number;
  userName?: string;
  solveStreak?: number;
}

export const PropPhoneScreenUI: React.FC<PropPhoneScreenUIProps> = ({
  variant = 'chassis',
  progress = 1,
  scrollOffset = 0,
  bareScreen = false,
  width = 440,
  height = 840,
  scale = 1,
  delay = 0,
  style,
  className = '',
  children,
  balance = 1250,
  userName = 'Kim Min-jun',
  solveStreak = 7,
}) => {
  const effectiveProgress = Math.max(0, Math.min(1, progress));

  if (variant === 'feed' || bareScreen) {
    return (
      <div
        className={`phone-screen-feed ${className}`}
        style={{
          width,
          height,
          transform: `scale(${scale})`,
          opacity: effectiveProgress,
          background: '#0d1117',
          color: '#ffffff',
          borderRadius: bareScreen ? 0 : 36,
          overflow: 'hidden',
          padding: 24,
          fontFamily: 'system-ui, -apple-system, sans-serif',
          ...style,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <span style={{ fontWeight: 600, fontSize: 16 }}>{userName}</span>
          <span style={{ fontSize: 12, background: 'rgba(255,255,255,0.1)', padding: '4px 8px', borderRadius: 12 }}>
            Streak: {solveStreak}d
          </span>
        </div>
        <div style={{ background: 'linear-gradient(135deg, #1f2937, #111827)', padding: 16, borderRadius: 16, marginBottom: 20 }}>
          <div style={{ fontSize: 12, color: '#9ca3af' }}>CARAT BALANCE</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: '#38bdf8' }}>{balance.toLocaleString()}</div>
        </div>
        <div style={{ transform: `translateY(-${scrollOffset}px)`, transition: 'transform 0.1s ease-out' }}>
          {children || (
            <div style={{ fontSize: 14, color: '#6b7280', textAlign: 'center', marginTop: 40 }}>
              Live Telemetry Active
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`phone-screen-chassis-container ${className}`}
      style={{
        width,
        height,
        transform: `scale(${scale})`,
        opacity: effectiveProgress,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#05070a',
        borderRadius: 48,
        border: '4px solid #1e293b',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
        overflow: 'hidden',
        position: 'relative',
        ...style,
      }}
    >
      <div style={{ position: 'absolute', top: 12, width: 120, height: 24, background: '#0f172a', borderRadius: 12, zIndex: 10 }} />
      <div style={{ width: '100%', height: '100%', padding: '36px 16px 16px 16px' }}>
        {children}
      </div>
    </div>
  );
};

export default PropPhoneScreenUI;
