import React from 'react';

export interface TouchRippleButtonProps {
  progress: number;                  // 0.0 -> 1.0
  label?: string;                    // Mặc định: "CONFIRM ACTION"
  icon?: React.ReactNode;
  variant?: 'primary' | 'glass' | 'brutalist'; // Mặc định: 'primary'
  tapPosition?: { xPercent: number; yPercent: number }; // Mặc định: { xPercent: 50, yPercent: 50 }
  showTouchIndicator?: boolean;      // Hiện chấm tròn giả lập đầu ngón tay chạm (mặc định: true)
  accentColor?: string;              // Mặc định: var(--cap-accent-cyan, #00E5FF)
  surfaceColor?: string;             // Mặc định: var(--cap-bg-elevated, #14161D)
  textColor?: string;                // Mặc định: var(--cap-text-primary, #FFFFFF)
  borderRadius?: number | string;    // Mặc định: var(--cap-radius-md, 12px)
  fontSize?: number | string;        // Mặc định: '20px'
  className?: string;
  style?: React.CSSProperties;
}

const clamp01 = (val: number): number => {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1, val));
};

const easeOutCubic = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);

/**
 * Hàm lò xo tắt dần từ trạng thái nhấn lún (0.94) bật nảy vượt ngưỡng nhẹ (~1.03) rồi về 1.00
 */
const springReleaseScale = (tNorm: number): number => {
  const t = clamp01(tNorm);
  const omega = 1.8 * Math.PI;
  const decay = Math.exp(-4.4 * t);
  const settleEnvelope = 1 - Math.pow(t, 3);
  const oscillation = -0.06 * Math.cos(omega * t) + 0.145 * Math.sin(omega * t);
  return 1 + oscillation * decay * settleEnvelope;
};

export const TouchRippleButton: React.FC<TouchRippleButtonProps> = ({
  progress,
  label = 'CONFIRM ACTION',
  icon,
  variant = 'primary',
  tapPosition = { xPercent: 50, yPercent: 50 },
  showTouchIndicator = true,
  accentColor = 'var(--cap-accent-cyan, #00E5FF)',
  surfaceColor = 'var(--cap-bg-elevated, #14161D)',
  textColor = 'var(--cap-text-primary, #FFFFFF)',
  borderRadius = 'var(--cap-radius-md, 12px)',
  fontSize = '20px',
  className,
  style,
}) => {
  const p = clamp01(progress);
  const tapX = Math.max(0, Math.min(100, tapPosition.xPercent));
  const tapY = Math.max(0, Math.min(100, tapPosition.yPercent));

  // =========================================================================
  // TÍNH TOÁN ĐỘNG HỌC 4 PHA THEO PROGRESS (0.0 -> 1.0)
  // =========================================================================
  let buttonScale = 1;
  let elevationFactor = 1; // 1: bình thường, 0.3: lún xuống, >1: nảy nhẹ
  let ripple1Scale = 0;
  let ripple1Opacity = 0;
  let ripple2Scale = 0;
  let ripple2Opacity = 0;
  let confirmGlowIntensity = 0;

  // Trạng thái đầu ngón tay giả lập (Touch Indicator)
  let indicatorScale = 1.6;
  let indicatorOpacity = 0;
  let indicatorOffsetY = 18;

  if (p < 0.25) {
    // PHA 1 (0.00 -> 0.25): Trạng thái chờ & con trỏ chạm tiếp cận tâm (tapX, tapY)
    const t = easeOutCubic(p / 0.25);
    buttonScale = 1;
    elevationFactor = 1;
    indicatorScale = 1.55 - 0.55 * t;
    indicatorOpacity = 0.85 * t;
    indicatorOffsetY = (1 - t) * 16;
  } else if (p < 0.45) {
    // PHA 2 (0.25 -> 0.45): Pha nhấn (Press Down) -> co nhẹ 0.94, sóng đầu bùng phát
    const t = easeOutCubic((p - 0.25) / 0.2);
    buttonScale = 1 - 0.06 * t;
    elevationFactor = 1 - 0.7 * t;

    ripple1Scale = 0.15 + 0.95 * t;
    ripple1Opacity = 0.55 * Math.sin(t * Math.PI * 0.5);

    indicatorScale = 1 - 0.16 * t;
    indicatorOpacity = 0.85 + 0.15 * t;
    indicatorOffsetY = 0;
  } else if (p < 0.75) {
    // PHA 3 (0.45 -> 0.75): Pha nảy lò xo (Spring Release) -> vượt 1.03 -> 1.0, sóng kép lan biên
    const tRaw = (p - 0.45) / 0.3;
    const tEase = easeOutCubic(tRaw);

    buttonScale = springReleaseScale(tRaw);
    elevationFactor = 0.3 + 0.7 * tEase + (buttonScale - 1) * 3;

    ripple1Scale = 1.1 + 2.1 * tEase;
    ripple1Opacity = 0.55 * (1 - tEase);

    ripple2Scale = 0.2 + 2.4 * easeOutCubic(Math.max(0, (tRaw - 0.1) / 0.9));
    ripple2Opacity = tRaw > 0.1 ? 0.42 * (1 - (tRaw - 0.1) / 0.9) : 0;

    indicatorScale = 0.84 + 0.65 * tEase;
    indicatorOpacity = Math.max(0, 1 - tRaw * 1.45);
    indicatorOffsetY = -10 * tEase;
  } else {
    // PHA 4 (0.75 -> 1.00): Trạng thái xác nhận (Confirmed Glow)
    const t = (p - 0.75) / 0.25;
    buttonScale = 1;
    elevationFactor = 1;
    // Lóe sáng xác nhận mượt mà và giữ dư âm nhẹ
    confirmGlowIntensity = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.82);
    indicatorOpacity = 0;
  }

  // =========================================================================
  // ĐỊNH KIỂU BIẾN THỂ GIAO DIỆN (PRIMARY | GLASS | BRUTALIST)
  // =========================================================================
  const resolvedRadius =
    variant === 'brutalist'
      ? '2px'
      : typeof borderRadius === 'number'
      ? `${borderRadius}px`
      : borderRadius;

  let backgroundStyle: string = surfaceColor;
  let borderStyle = `1px solid color-mix(in srgb, ${accentColor} 40%, rgba(255, 255, 255, 0.14))`;
  let boxShadowStyle = '';

  if (variant === 'primary') {
    backgroundStyle = `linear-gradient(135deg, color-mix(in srgb, ${accentColor} 24%, ${surfaceColor}) 0%, ${surfaceColor} 100%)`;
    borderStyle = `1px solid color-mix(in srgb, ${accentColor} ${Math.round(45 + confirmGlowIntensity * 55)}%, rgba(255, 255, 255, 0.18))`;
    boxShadowStyle = [
      `0 ${Math.round(10 * elevationFactor)}px ${Math.round(26 * elevationFactor)}px rgba(0, 0, 0, 0.48)`,
      `0 0 ${Math.round(14 + confirmGlowIntensity * 26)}px color-mix(in srgb, ${accentColor} ${Math.round(18 + confirmGlowIntensity * 46)}%, transparent)`,
      `inset 0 1px 0 rgba(255, 255, 255, ${0.14 + confirmGlowIntensity * 0.25})`,
    ].join(', ');
  } else if (variant === 'glass') {
    backgroundStyle = `color-mix(in srgb, ${surfaceColor} 58%, transparent)`;
    borderStyle = `1px solid color-mix(in srgb, ${accentColor} ${Math.round(32 + confirmGlowIntensity * 68)}%, rgba(255, 255, 255, 0.22))`;
    boxShadowStyle = [
      `0 ${Math.round(12 * elevationFactor)}px ${Math.round(30 * elevationFactor)}px rgba(0, 0, 0, 0.36)`,
      `0 0 ${Math.round(18 + confirmGlowIntensity * 28)}px color-mix(in srgb, ${accentColor} ${Math.round(14 + confirmGlowIntensity * 44)}%, transparent)`,
      'inset 0 1px 1px rgba(255, 255, 255, 0.22)',
    ].join(', ');
  } else if (variant === 'brutalist') {
    const offsetPx = Math.max(1, Math.round(5 * elevationFactor));
    backgroundStyle = surfaceColor;
    borderStyle = `2px solid ${confirmGlowIntensity > 0.2 ? accentColor : textColor}`;
    boxShadowStyle = `${offsetPx}px ${offsetPx}px 0px ${accentColor}, 0 0 ${Math.round(confirmGlowIntensity * 22)}px color-mix(in srgb, ${accentColor} ${Math.round(confirmGlowIntensity * 50)}%, transparent)`;
  }

  const defaultCheckIcon = (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path
        d="M3.5 8.2L6.6 11.3L12.5 4.8"
        stroke={accentColor}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        userSelect: 'none',
        ...style,
      }}
    >
      {/* Thân Nút Bấm */}
      <div
        role="button"
        aria-label={label}
        style={{
          position: 'relative',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '10px',
          padding: '14px 32px',
          minWidth: '188px',
          borderRadius: resolvedRadius,
          background: backgroundStyle,
          border: borderStyle,
          color: textColor,
          boxShadow: boxShadowStyle,
          backdropFilter: variant === 'glass' ? 'blur(14px)' : undefined,
          WebkitBackdropFilter: variant === 'glass' ? 'blur(14px)' : undefined,
          transform: `scale(${buttonScale.toFixed(4)})`,
          transformOrigin: `${tapX}% ${tapY}%`,
          overflow: 'hidden',
          fontFamily:
            'var(--cap-font-sans, Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif)',
          fontSize: typeof fontSize === 'number' ? `${fontSize}px` : fontSize,
          fontWeight: 700,
          letterSpacing: '0.08em',
          lineHeight: 1.2,
          isolation: 'isolate',
        }}
      >
        {/* Lớp Ánh Sáng Xác Nhận (Confirmed Sheen) */}
        {confirmGlowIntensity > 0.001 && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              opacity: confirmGlowIntensity * 0.35,
              background: `radial-gradient(circle at ${tapX}% ${tapY}%, ${accentColor} 0%, transparent 75%)`,
              zIndex: 0,
            }}
          />
        )}

        {/* Sóng Chạm Ripple 1 */}
        {ripple1Opacity > 0.001 && (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: `${tapX}%`,
              top: `${tapY}%`,
              width: '120px',
              height: '120px',
              marginLeft: '-60px',
              marginTop: '-60px',
              borderRadius: '50%',
              pointerEvents: 'none',
              zIndex: 1,
              opacity: ripple1Opacity,
              transform: `scale(${ripple1Scale.toFixed(4)})`,
              background: `radial-gradient(circle, color-mix(in srgb, ${accentColor} 20%, transparent) 35%, color-mix(in srgb, ${accentColor} 72%, transparent) 68%, transparent 72%)`,
              border: `1.5px solid ${accentColor}`,
            }}
          />
        )}

        {/* Sóng Chạm Kép Ripple 2 */}
        {ripple2Opacity > 0.001 && (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: `${tapX}%`,
              top: `${tapY}%`,
              width: '100px',
              height: '100px',
              marginLeft: '-50px',
              marginTop: '-50px',
              borderRadius: '50%',
              pointerEvents: 'none',
              zIndex: 1,
              opacity: ripple2Opacity,
              transform: `scale(${ripple2Scale.toFixed(4)})`,
              border: `1px solid color-mix(in srgb, ${accentColor} 85%, #FFFFFF)`,
              boxShadow: `0 0 12px color-mix(in srgb, ${accentColor} 50%, transparent)`,
            }}
          />
        )}

        {/* Nội Dung Icon & Nhãn Văn Bản */}
        <span
          style={{
            position: 'relative',
            zIndex: 2,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          {icon !== undefined ? icon : defaultCheckIcon}
          <span>{label}</span>
        </span>
      </div>

      {/* Điểm Giả Lập Đầu Ngón Tay Chạm (Touch Indicator) */}
      {showTouchIndicator && indicatorOpacity > 0.001 && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: `${tapX}%`,
            top: `${tapY}%`,
            width: '34px',
            height: '34px',
            marginLeft: '-17px',
            marginTop: '-17px',
            borderRadius: '50%',
            pointerEvents: 'none',
            zIndex: 10,
            opacity: indicatorOpacity,
            transform: `translateY(${indicatorOffsetY.toFixed(2)}px) scale(${indicatorScale.toFixed(4)})`,
            background: `radial-gradient(circle, #FFFFFF 0%, color-mix(in srgb, ${accentColor} 65%, #FFFFFF) 42%, transparent 72%)`,
            border: `1.5px solid color-mix(in srgb, ${accentColor} 80%, #FFFFFF)`,
            boxShadow: `0 0 16px color-mix(in srgb, ${accentColor} 65%, transparent)`,
          }}
        />
      )}
    </div>
  );
};

export default TouchRippleButton;