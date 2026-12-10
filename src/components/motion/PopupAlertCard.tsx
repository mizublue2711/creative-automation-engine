import React from 'react';

export interface PopupAlertCardProps {
  progress: number;                  // 0.0 -> 1.0
  title?: string;                    // Mặc định: "METRIC THRESHOLD"
  message?: string;                  // Mặc định: "Automated alert triggered"
  metricValue?: string;              // VD: "+42.8%" hoặc "99.9% SLA"
  badgeText?: string;                // VD: "LIVE" hoặc "ALERT"
  tone?: 'info' | 'success' | 'warning' | 'danger';
  surface?: 'glass' | 'solid';       // Mặc định: 'glass'
  direction?: 'up' | 'down' | 'scale'; // Hướng nảy vào (mặc định: 'up')
  exitAnimation?: boolean;           // Có tự ẩn ở cuối progress (0.8 -> 1.0) hay không (mặc định: false)
  icon?: React.ReactNode;
  accentColor?: string;              // Override màu chủ đạo qua var(--cap-...)
  borderRadius?: number | string;    // Mặc định: var(--cap-radius-md, 12px)
  className?: string;
  style?: React.CSSProperties;
}

const clamp01 = (val: number): number => {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1, val));
};

const easeInOutCubic = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

/**
 * Hàm lò xo điều hòa tắt dần (Damped Harmonic Spring):
 * Đi từ 0.0 -> vọt nhẹ lên ~1.21 (tương ứng scale 0.80 -> 1.042 -> 1.00)
 */
const dampedEntranceSpring = (tNorm: number): number => {
  const t = clamp01(tNorm);
  const decay = Math.exp(-1.85 * t);
  const wave = Math.cos(1.45 * Math.PI * t);
  const boundarySettle = 1 - Math.pow(t, 3);
  return 1 - decay * wave * boundarySettle;
};

const TONE_COLOR_MAP: Record<NonNullable<PopupAlertCardProps['tone']>, string> = {
  info: 'var(--cap-accent-cyan, #00E5FF)',
  success: 'var(--cap-status-success, #10B981)',
  warning: 'var(--cap-status-warning, #F59E0B)',
  danger: 'var(--cap-status-danger, #EF4444)',
};

const TONE_DEFAULT_BADGE: Record<NonNullable<PopupAlertCardProps['tone']>, string> = {
  info: 'LIVE',
  success: 'OPTIMAL',
  warning: 'WARNING',
  danger: 'ALERT',
};

const DefaultToneIcon: React.FC<{
  tone: NonNullable<PopupAlertCardProps['tone']>;
  color: string;
}> = ({ tone, color }) => {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      {tone === 'success' && (
        <path
          d="M4.5 10.5L8.2 14.2L15.5 6.2"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {tone === 'info' && (
        <>
          <circle cx="10" cy="10" r="7.5" stroke={color} strokeWidth="1.75" />
          <path d="M10 9V13.5" stroke={color} strokeWidth="1.75" strokeLinecap="round" />
          <circle cx="10" cy="6.3" r="1" fill={color} />
        </>
      )}
      {(tone === 'warning' || tone === 'danger') && (
        <>
          <path
            d="M10 3.2L17.4 16H2.6L10 3.2Z"
            stroke={color}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path d="M10 8.2V11.6" stroke={color} strokeWidth="1.75" strokeLinecap="round" />
          <circle cx="10" cy="13.9" r="0.95" fill={color} />
        </>
      )}
    </svg>
  );
};

export const PopupAlertCard: React.FC<PopupAlertCardProps> = ({
  progress,
  title = 'METRIC THRESHOLD',
  message = 'Automated alert triggered',
  metricValue = '+24.5%',
  badgeText,
  tone = 'info',
  surface = 'glass',
  direction = 'up',
  exitAnimation = false,
  icon,
  accentColor,
  borderRadius = 'var(--cap-radius-md, 12px)',
  className,
  style,
}) => {
  const p = clamp01(progress);
  const resolvedAccent = accentColor || TONE_COLOR_MAP[tone];
  const resolvedBadge = badgeText !== undefined ? badgeText : TONE_DEFAULT_BADGE[tone];
  const resolvedRadius =
    typeof borderRadius === 'number' ? `${borderRadius}px` : borderRadius;

  // =========================================================================
  // ĐỘNG HỌC LÒ XO TẤT ĐỊNH 3 GIAI ĐOẠN THEO PROGRESS (0.0 -> 1.0)
  // =========================================================================
  let opacity = 1;
  let scale = 1;
  let translateY = 0;
  let pulseIntensity = 0.5; // Nhịp thở viền sáng & chấm trạng thái [0..1]

  if (p < 0.35) {
    // PHA 1 (0.00 -> 0.35): Bật nảy lò xo tắt dần có overshoot nhẹ (0.80 -> 1.04 -> 1.00)
    const tIn = p / 0.35;
    const spring = dampedEntranceSpring(tIn);

    opacity = clamp01(p / 0.16);
    scale = 0.8 + 0.2 * spring;

    if (direction === 'up') {
      translateY = (1 - spring) * 34;
    } else if (direction === 'down') {
      translateY = (spring - 1) * 34;
    } else {
      translateY = 0;
    }

    pulseIntensity = clamp01(tIn);
  } else if (p <= 0.8 || !exitAnimation) {
    // PHA 2 (0.35 -> 0.80, hoặc tới 1.00 khi exitAnimation = false): Trạng thái Giữ (Hold)
    const holdSpan = exitAnimation ? 0.45 : 0.65;
    const tHold = (p - 0.35) / holdSpan;

    opacity = 1;
    scale = 1;
    translateY = 0;
    // Hàm sin tất định tạo nhịp thở mượt mà cho status dot và viền sáng
    pulseIntensity = 0.55 + 0.45 * Math.sin(tHold * Math.PI * 3);
  } else {
    // PHA 3 (0.80 -> 1.00 khi exitAnimation = true): Thu gọn mượt mà
    const tOut = easeInOutCubic((p - 0.8) / 0.2);

    opacity = 1 - tOut;
    scale = 1 - 0.12 * tOut;
    if (direction === 'up') {
      translateY = -18 * tOut;
    } else if (direction === 'down') {
      translateY = 18 * tOut;
    } else {
      translateY = 0;
    }
    pulseIntensity = (1 - tOut) * 0.5;
  }

  const primaryText = '#0B0D13';
  const secondaryText = '#1F2437';
  const badgeColor = '#FF3D9A';
  const metricBg = '#FFE600';

  return (
    <div
      data-qa-box="popup-alert"
      className={className}
      role="status"
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '16px',
        width: '100%',
        maxWidth: '640px',
        padding: '14px 18px',
        borderRadius: '18px',
        background: '#FFFDF7',
        border: '3px solid #0B0D13',
        boxShadow: '6px 6px 0 #0B0D13',
        color: primaryText,
        fontFamily:
          "'Fredoka', 'Poppins', 'Arial Rounded MT Bold', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
        opacity: Number(opacity.toFixed(4)),
        transform: `translate3d(0, ${translateY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`,
        transformOrigin: '50% 50%',
        overflow: 'hidden',
        boxSizing: 'border-box',
        userSelect: 'none',
        ...style,
      }}
    >
      {/* Left Accent Pop Bar */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: 0,
          top: '12%',
          bottom: '12%',
          width: '5px',
          borderRadius: '0 4px 4px 0',
          backgroundColor: badgeColor,
          opacity: 0.75 + 0.25 * pulseIntensity,
        }}
      />

      {/* Icon + Title + Message */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          minWidth: 0,
          flex: 1,
        }}
      >
        <div
          style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: metricBg,
            border: '2.5px solid #0B0D13',
            boxShadow: '2px 2px 0 #0B0D13',
          }}
        >
          {icon !== undefined ? (
            icon
          ) : (
            <DefaultToneIcon tone={tone} color="#0B0D13" />
          )}
        </div>

        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '3px',
            }}
          >
            <span
              style={{
                fontSize: '20px',
                fontWeight: 900,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                color: primaryText,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {title}
            </span>

            {resolvedBadge && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '3px 10px',
                  borderRadius: '999px',
                  fontSize: '20px',
                  fontWeight: 900,
                  letterSpacing: '0.04em',
                  color: '#FFFFFF',
                  background: badgeColor,
                  border: '2px solid #0B0D13',
                  flexShrink: 0,
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    backgroundColor: '#FFFFFF',
                    opacity: 0.6 + 0.4 * pulseIntensity,
                  }}
                />
                {resolvedBadge}
              </span>
            )}
          </div>

          <div
            style={{
              fontSize: '20px',
              fontWeight: 700,
              lineHeight: 1.25,
              color: secondaryText,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {message}
          </div>
        </div>
      </div>

      {/* Metric Pill */}
      {metricValue && (
        <div
          style={{
            flexShrink: 0,
            padding: '8px 14px',
            borderRadius: '12px',
            background: metricBg,
            border: '2.5px solid #0B0D13',
            boxShadow: '3px 3px 0 #0B0D13',
            fontFamily:
              "'Fredoka', 'Poppins', 'Inter', sans-serif",
            fontSize: '26px',
            fontWeight: 900,
            letterSpacing: '0.02em',
            color: '#0B0D13',
          }}
        >
          {metricValue}
        </div>
      )}
    </div>
  );
};

export default PopupAlertCard;