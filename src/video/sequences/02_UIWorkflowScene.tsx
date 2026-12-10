import React from 'react';
import {
  AbsoluteFill,
  Series,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { WorkflowSceneProps } from '../../../configs/schemas/VideoProps.schema';
import { computeSafeZoneRect } from '../../components/motion/safeZones';
import { ShutterFlash } from '../../components/motion/ShutterFlash';
import { TouchRippleButton } from '../../components/motion/TouchRippleButton';
import { MOTION_PRESETS } from '../../shared/tokens/motion';
import { MediaPlate } from '../components/MediaPlate';
import { ACT_DURATIONS, getSubtitleReserveHeight } from '../compositions/MasterCommercial';

interface UIWorkflowSceneComponentProps extends WorkflowSceneProps {
  actDuration?: number;
  aspectRatio: '9:16' | '4:5' | '1:1';
  brandColor: string;
  appIconUrl?: string;
}

const BedroomSnapShot: React.FC<{
  videoUrl: string;
  bedroomSnapStartFrom?: number;
  shutterFlashFrame: number;
  durationInFrames: number;
  plateMuted: boolean;
}> = ({ videoUrl, bedroomSnapStartFrom = 0, shutterFlashFrame, durationInFrames, plateMuted }) => {
  const frame = useCurrentFrame();
  const progress = interpolate(frame, [0, durationInFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Crisp 3-frame flash-cut entrance at local frame 0 + 2-frame camera snap flash at shutterFlashFrame
  const entranceFlashAt = 1.5 / durationInFrames;
  const entranceFlashWidth = 3.5 / durationInFrames;
  const flashAt = shutterFlashFrame / durationInFrames;
  const flashWidth = 2.5 / durationInFrames;

  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0D13', overflow: 'hidden' }}>
      <MediaPlate src={videoUrl} muted={plateMuted} startFrom={bedroomSnapStartFrom} />
      <ShutterFlash
        progress={progress}
        flashAt={entranceFlashAt}
        flashWidth={entranceFlashWidth}
        peakOpacity={0.94}
        flashColor="#FFFFFF"
        blendMode="screen"
      />
      <ShutterFlash
        progress={progress}
        flashAt={flashAt}
        flashWidth={flashWidth}
        peakOpacity={0.96}
        flashColor="#FFFFFF"
        blendMode="screen"
      />
    </AbsoluteFill>
  );
};

const PLATE_NATIVE_W = 720;
const PLATE_NATIVE_H = 1280;

const TapLogoZoomShot: React.FC<{
  videoUrl: string;
  tapButtonLabel: string;
  selectedTemplateName: string;
  tapImpactFrame: number;
  tapNormX: number;
  tapNormY: number;
  zoomStartFrame: number;
  appIconUrl?: string;
  durationInFrames: number;
  aspectRatio: '9:16' | '4:5' | '1:1';
  brandColor: string;
  plateMuted: boolean;
}> = ({
  videoUrl,
  tapButtonLabel,
  selectedTemplateName,
  tapImpactFrame,
  tapNormX,
  tapNormY,
  zoomStartFrame,
  durationInFrames,
  aspectRatio,
  brandColor,
  plateMuted,
}) => {
  const frame = useCurrentFrame();
  const { fps, width: canvasWidth, height: canvasHeight } = useVideoConfig();
  const safeRect = computeSafeZoneRect(aspectRatio);
  const subtitleReserve = getSubtitleReserveHeight(aspectRatio);

  // Exact fingertip contact coordinates on canvas under MediaPlate objectFit: 'cover'
  const plateScale = Math.max(canvasWidth / PLATE_NATIVE_W, canvasHeight / PLATE_NATIVE_H);
  const tapX = tapNormX * PLATE_NATIVE_W * plateScale + (canvasWidth - PLATE_NATIVE_W * plateScale) / 2;
  const tapY = tapNormY * PLATE_NATIVE_H * plateScale + (canvasHeight - PLATE_NATIVE_H * plateScale) / 2;
  const originXPercent = ((tapX / Math.max(1, canvasWidth)) * 100).toFixed(2);
  const originYPercent = ((tapY / Math.max(1, canvasHeight)) * 100).toFixed(2);

  // Sync TouchRippleButton press peak (p=0.45) to tapImpactFrame
  const tapProgressStart = Math.max(0, tapImpactFrame - 18);
  const tapProgress = interpolate(frame, [tapProgressStart, tapProgressStart + 40], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // =========================================================================
  // 3-STAGE CONTINUOUS CAMERA GLIDE & ZOOM (ZERO STATIC HOLD)
  // =========================================================================
  const zoomStart = Math.max(
    tapImpactFrame + 1,
    Math.min(zoomStartFrame, Math.max(tapImpactFrame + 20, durationInFrames - 27))
  );
  const stage1End = Math.max(1, tapImpactFrame);
  const stage3End = Math.max(zoomStart + 1, durationInFrames);

  // Stage 1 (0 -> tapImpactFrame): Pre-tap drift & dolly-in tracking hand
  const stage1Scale = interpolate(frame, [0, stage1End], [1.0, 1.07], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const stage1Tx = interpolate(frame, [0, stage1End], [12, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const stage1Rot = interpolate(frame, [0, stage1End], [-0.9, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Stage 2 (tapImpactFrame -> zoomStart): Impact micro-punch + continuous push-in & glide
  const stage2Scale = interpolate(frame, [tapImpactFrame, zoomStart], [1.07, 1.24], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const stage2Rot = interpolate(frame, [tapImpactFrame, zoomStart], [0, 1.1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const stage2Ty = interpolate(frame, [tapImpactFrame, zoomStart], [0, -8], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Crisp spring micro-punch at tapImpactFrame (+0.05 scale impulse + 1.5px damped settle)
  const impactSpring = spring({
    frame: Math.max(0, frame - tapImpactFrame),
    fps,
    config: { stiffness: 260, damping: 14, mass: 0.7 },
  });
  const impactDecay = interpolate(frame, [tapImpactFrame, tapImpactFrame + 14], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const microPunchScale =
    frame >= tapImpactFrame
      ? 0.05 * Math.sin(Math.min(1, impactSpring) * Math.PI) * impactDecay
      : 0;
  const microPunchY =
    frame >= tapImpactFrame
      ? 1.5 * Math.sin((frame - tapImpactFrame) * 1.35) * impactDecay
      : 0;

  // Stage 3 (zoomStart -> durationInFrames): Accelerated zoom-through straight into Act 3
  const zoomProgress = interpolate(frame, [zoomStart, stage3End], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const zoomEaseIn = zoomProgress * zoomProgress * (0.4 + 0.6 * zoomProgress);
  const stage3Scale = interpolate(zoomEaseIn, [0, 1], [1.24, 2.8], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const camScale =
    frame < tapImpactFrame
      ? stage1Scale
      : frame < zoomStart
      ? stage2Scale + microPunchScale
      : stage3Scale;
  const camTx = frame < tapImpactFrame ? stage1Tx : 0;
  const camTy = frame < tapImpactFrame ? 0 : stage2Ty + microPunchY;
  const camRot = frame < tapImpactFrame ? stage1Rot : stage2Rot;
  const camBlur = interpolate(zoomEaseIn, [0, 1], [0, 14], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const camOpacity = interpolate(zoomProgress, [0.65, 1], [1, 0.15], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // =========================================================================
  // STRICT PRE-TAP SILENCE (frame < tapImpactFrame -> opacity: 0)
  // =========================================================================
  const hasImpacted = frame >= tapImpactFrame;

  // Additive luminous contact bloom (mixBlendMode: 'screen', zero finger occlusion)
  const contactBloomSpring = spring({
    frame: Math.max(0, frame - tapImpactFrame),
    fps,
    config: { stiffness: 200, damping: 11, mass: 0.75 },
  });
  const contactBloomScale = hasImpacted ? 0.25 + contactBloomSpring * 0.95 : 0;
  const bloomPeakFrame = tapImpactFrame + 4;
  const bloomMidFrame = Math.max(bloomPeakFrame + 1, Math.min(tapImpactFrame + 32, zoomStart - 1));
  const bloomEndFrame = Math.max(bloomMidFrame + 1, zoomStart);
  const contactBloomOpacity = hasImpacted
    ? interpolate(frame, [tapImpactFrame, bloomPeakFrame, bloomMidFrame, bloomEndFrame], [0, 0.92, 0.45, 0.65], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      })
    : 0;

  // Full-viewport SVG span so shockwaves (scale 0.1 -> 2.1) reach 100% of viewport edges
  const viewportSvgSpan = Math.max(canvasWidth, canvasHeight);
  const glowDiameter = aspectRatio === '9:16' ? 240 : aspectRatio === '4:5' ? 210 : 185;

  // 3 staggered shockwaves locked strictly to frame >= tapImpactFrame
  const shockwaves = [
    { id: 'w1', start: tapImpactFrame, dur: 22, grad: 'url(#ms-lum-grad-a)', strokeW: 1.2, hasDiamond: true },
    { id: 'w2', start: tapImpactFrame + 8, dur: 20, grad: 'url(#ms-lum-grad-b)', strokeW: 0.95, hasDiamond: false },
    { id: 'w3', start: tapImpactFrame + 34, dur: 22, grad: 'url(#ms-lum-grad-a)', strokeW: 1.15, hasDiamond: true },
  ];

  // 16 ultra-fine radial light-rays fired strictly at impact + secondary pulse
  const rayAngles = Array.from({ length: 16 }, (_, idx) => idx * 22.5);
  const rayBursts = [
    {
      id: 'rb1',
      t: hasImpacted
        ? interpolate(frame, [tapImpactFrame, tapImpactFrame + 20], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          })
        : 0,
      rotOffset: 0,
    },
    {
      id: 'rb2',
      t: hasImpacted
        ? interpolate(frame, [tapImpactFrame + 34, tapImpactFrame + 54], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          })
        : 0,
      rotOffset: 11.25,
    },
  ];

  // UI Overlays stay OUTSIDE the 2.8x camera zoom wrapper, cleanly fading out during Stage 3
  const usableHeight = safeRect.height - subtitleReserve;
  const phoneCenterOffsetX = aspectRatio === '9:16' ? 30 : 10;
  const topPillRatio = aspectRatio === '9:16' ? 0.14 : aspectRatio === '4:5' ? 0.1 : 0.08;
  const topPillTop = safeRect.y + Math.round(usableHeight * topPillRatio);
  const bottomBtnTop = safeRect.y + usableHeight - 80;
  const uiFadeStart = Math.min(zoomStart + 4, Math.max(1, durationInFrames - 7));
  const uiFadeEnd = Math.max(uiFadeStart + 1, durationInFrames - 6);
  const uiFadeOpacity = interpolate(frame, [uiFadeStart, uiFadeEnd], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // =========================================================================
  // UPPER TEMPLATE PILL: 4 DETERMINISTIC MOTION PHASES (ZERO CSS TRANSITIONS)
  // =========================================================================
  // 1. Snappy Entrance (f0 -> f18)
  const pillEnterSpring = spring({
    frame,
    fps,
    config: MOTION_PRESETS.snappy,
  });
  const pillEnterTy = interpolate(pillEnterSpring, [0, 1], [-14, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const pillEnterScale = interpolate(pillEnterSpring, [0, 1], [0.84, 1.0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const pillEnterOpacity = interpolate(frame, [0, 12], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // 2. Continuous Subtle Float & Border Glow (f18 -> f90)
  const pillFloatWeight = interpolate(frame, [14, 24], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const pillFloatY = Math.sin(frame / 7) * 3 * pillFloatWeight;
  const pillGlowWave = 0.55 + 0.45 * Math.sin(frame / 7);
  const pillLetterSpacingEm = (0.1 + 0.012 * (0.5 + 0.5 * Math.sin(frame / 7))).toFixed(4);

  // 3. Tap-Impact Reaction (frame >= tapImpactFrame)
  const pillImpactSpring = spring({
    frame: Math.max(0, frame - tapImpactFrame),
    fps,
    config: MOTION_PRESETS.snappy,
  });
  const pillImpactDecay = interpolate(
    frame,
    [tapImpactFrame, tapImpactFrame + 22],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  const pillImpactScale =
    frame >= tapImpactFrame
      ? 1 + 0.08 * Math.sin(Math.min(1, pillImpactSpring) * Math.PI) * pillImpactDecay
      : 1;
  const pillImpactFlash =
    frame >= tapImpactFrame
      ? interpolate(
          frame,
          [tapImpactFrame, tapImpactFrame + 4, tapImpactFrame + 22],
          [0, 1, 0],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
        )
      : 0;

  // 4. Diagonal Shimmer Sweep + Clean Stage 3 Exit (zoomStart -> durationInFrames)
  const shimmer1 = interpolate(frame, [tapImpactFrame + 3, tapImpactFrame + 33], [-130, 230], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const shimmer2 = interpolate(frame, [tapImpactFrame + 40, tapImpactFrame + 64], [-130, 230], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const activeShimmerX = frame < tapImpactFrame + 36 ? shimmer1 : shimmer2;
  const activeShimmerOpacity =
    frame < tapImpactFrame + 36
      ? interpolate(
          frame,
          [tapImpactFrame + 3, tapImpactFrame + 8, tapImpactFrame + 28, tapImpactFrame + 33],
          [0, 1, 1, 0],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
        )
      : interpolate(
          frame,
          [tapImpactFrame + 40, tapImpactFrame + 44, tapImpactFrame + 60, tapImpactFrame + 64],
          [0, 0.72, 0.72, 0],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
        );

  const pillExitTy = interpolate(frame, [zoomStart, stage3End], [0, -18], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const pillOpacity = pillEnterOpacity * uiFadeOpacity;
  const pillScale = pillEnterScale * pillImpactScale;
  const pillTy = pillEnterTy + pillFloatY + pillExitTy;
  const pillFlashPct = Math.round(pillImpactFlash * 100);
  const pillBorderColor = `color-mix(in srgb, #E0D6FF ${pillFlashPct}%, ${brandColor})`;
  const pillBoxShadow = `0 0 ${Math.round(14 + pillGlowWave * 10 + pillImpactFlash * 22)}px color-mix(in srgb, #E0D6FF ${Math.round(
    pillImpactFlash * 65
  )}%, ${brandColor}), 0 0 ${Math.round(28 + pillImpactFlash * 26)}px rgba(83, 34, 255, ${(
    0.32 +
    pillGlowWave * 0.16 +
    pillImpactFlash * 0.36
  ).toFixed(2)})`;

  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0D13', overflow: 'hidden' }}>
      {/* Dedicated 3-Stage Camera Container (MediaPlate + Additive Glow + Hairline Burst) */}
      <AbsoluteFill
        style={{
          transform: `translate(${camTx.toFixed(2)}px, ${camTy.toFixed(2)}px) rotate(${camRot.toFixed(3)}deg) scale(${camScale.toFixed(4)})`,
          transformOrigin: `${originXPercent}% ${originYPercent}%`,
          filter: camBlur > 0.1 ? `blur(${camBlur.toFixed(2)}px)` : undefined,
          opacity: camOpacity,
        }}
      >
        <MediaPlate src={videoUrl} muted={plateMuted} />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(circle at 50% 46%, rgba(83, 34, 255, 0.18) 0%, rgba(11, 13, 19, 0.62) 78%)',
          }}
        />

        {/* Additive Luminous Contact Glow (mixBlendMode: 'screen' — NEVER occludes Avery's finger) */}
        {hasImpacted && contactBloomOpacity > 0.001 && (
          <div
            style={{
              position: 'absolute',
              left: tapX - glowDiameter / 2,
              top: tapY - glowDiameter / 2,
              width: glowDiameter,
              height: glowDiameter,
              borderRadius: '50%',
              background:
                'radial-gradient(circle, rgba(255, 255, 255, 0.72) 0%, rgba(0, 240, 255, 0.48) 26%, rgba(255, 94, 196, 0.34) 52%, rgba(139, 92, 255, 0) 76%)',
              transform: `scale(${contactBloomScale.toFixed(4)})`,
              transformOrigin: 'center center',
              opacity: contactBloomOpacity,
              mixBlendMode: 'screen',
              pointerEvents: 'none',
              zIndex: 13,
            }}
          />
        )}

        {/* Full-Viewport Ultra-Fine Luminous Hairline Burst (strictly opacity: 0 before f22) */}
        {hasImpacted && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              overflow: 'hidden',
              pointerEvents: 'none',
              mixBlendMode: 'screen',
              zIndex: 14,
            }}
          >
            <svg
              width={viewportSvgSpan}
              height={viewportSvgSpan}
              viewBox="0 0 1000 1000"
              style={{
                position: 'absolute',
                left: tapX - viewportSvgSpan / 2,
                top: tapY - viewportSvgSpan / 2,
                overflow: 'visible',
                filter:
                  'drop-shadow(0 0 6px rgba(0, 240, 255, 0.72)) drop-shadow(0 0 16px rgba(255, 94, 196, 0.48))',
              }}
            >
              <defs>
                <linearGradient id="ms-lum-grad-a" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="22%" stopColor="#E0D6FF" />
                  <stop offset="50%" stopColor="#00F0FF" />
                  <stop offset="78%" stopColor="#FF5EC4" />
                  <stop offset="100%" stopColor="#8B5CFF" />
                </linearGradient>
                <linearGradient id="ms-lum-grad-b" x1="100%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#00F0FF" />
                  <stop offset="30%" stopColor="#FFFFFF" />
                  <stop offset="60%" stopColor="#FF5EC4" />
                  <stop offset="100%" stopColor="#8B5CFF" />
                </linearGradient>
                <filter id="ms-lum-glow" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="3.0" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* 3 Staggered Full-Viewport Shockwave Rings (scale 0.1 -> 2.1) */}
              {shockwaves.map((wave) => {
                if (frame < wave.start) return null;
                const t = interpolate(frame, [wave.start, wave.start + wave.dur], [0, 1], {
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                });
                if (t <= 0 || t >= 1) return null;
                const waveSpring = spring({
                  frame: Math.max(0, frame - wave.start),
                  fps,
                  config: { stiffness: 170, damping: 14, mass: 0.8 },
                });
                const eased = 1 - Math.pow(1 - t, 3);
                const waveScale = interpolate(
                  Math.min(1.06, eased * 0.72 + waveSpring * 0.28),
                  [0, 1],
                  [0.1, 2.1],
                  { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
                );
                const waveOpacity = interpolate(t, [0, 0.08, 0.62, 1], [0, 1, 0.78, 0], {
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                });
                const rotDeg = wave.hasDiamond ? eased * 28 : -eased * 18;
                return (
                  <g
                    key={wave.id}
                    opacity={waveOpacity.toFixed(3)}
                    transform={`translate(500 500) scale(${waveScale.toFixed(4)}) rotate(${rotDeg.toFixed(2)}) translate(-500 -500)`}
                  >
                    <circle
                      cx="500"
                      cy="500"
                      r="260"
                      fill="none"
                      stroke={wave.grad}
                      strokeWidth={wave.strokeW}
                      vectorEffect="non-scaling-stroke"
                      filter="url(#ms-lum-glow)"
                    />
                    <circle
                      cx="500"
                      cy="500"
                      r="260"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth={0.85}
                      opacity={0.92}
                      vectorEffect="non-scaling-stroke"
                    />
                    <circle
                      cx="500"
                      cy="500"
                      r="210"
                      fill="none"
                      stroke={wave.grad}
                      strokeWidth={0.85}
                      strokeDasharray="18 14 4 14"
                      opacity={0.82}
                      vectorEffect="non-scaling-stroke"
                    />
                    {wave.hasDiamond && (
                      <path
                        d="M 500 220 L 780 500 L 500 780 L 220 500 Z"
                        fill="none"
                        stroke="#E0D6FF"
                        strokeWidth={0.85}
                        opacity={0.78}
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                  </g>
                );
              })}

              {/* 16 Snappy Full-Viewport Radial Light-Rays */}
              {rayBursts.map((burst) => {
                if (burst.t <= 0 || burst.t >= 1) return null;
                const eased = 1 - Math.pow(1 - burst.t, 3);
                const burstOpacity = interpolate(burst.t, [0, 0.12, 0.65, 1], [0, 1, 0.8, 0], {
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                });
                return (
                  <g key={burst.id} opacity={burstOpacity.toFixed(3)}>
                    {rayAngles.map((deg, idx) => {
                      const isMajor = idx % 2 === 0;
                      const rad = ((deg + burst.rotOffset) * Math.PI) / 180;
                      const rStart = interpolate(eased, [0, 1], [48, isMajor ? 220 : 180], {
                        extrapolateLeft: 'clamp',
                        extrapolateRight: 'clamp',
                      });
                      const rEnd = interpolate(eased, [0, 1], [96, isMajor ? 690 : 540], {
                        extrapolateLeft: 'clamp',
                        extrapolateRight: 'clamp',
                      });
                      const x1 = 500 + Math.cos(rad) * rStart;
                      const y1 = 500 + Math.sin(rad) * rStart;
                      const x2 = 500 + Math.cos(rad) * rEnd;
                      const y2 = 500 + Math.sin(rad) * rEnd;
                      return (
                        <g key={`${burst.id}-${deg}`}>
                          <line
                            x1={x1.toFixed(1)}
                            y1={y1.toFixed(1)}
                            x2={x2.toFixed(1)}
                            y2={y2.toFixed(1)}
                            stroke={isMajor ? 'url(#ms-lum-grad-a)' : 'url(#ms-lum-grad-b)'}
                            strokeWidth={isMajor ? 1.2 : 0.85}
                            strokeLinecap="round"
                            vectorEffect="non-scaling-stroke"
                            filter="url(#ms-lum-glow)"
                          />
                          {isMajor && (
                            <line
                              x1={x1.toFixed(1)}
                              y1={y1.toFixed(1)}
                              x2={x2.toFixed(1)}
                              y2={y2.toFixed(1)}
                              stroke="#FFFFFF"
                              strokeWidth={0.8}
                              opacity={0.92}
                              strokeLinecap="round"
                              vectorEffect="non-scaling-stroke"
                            />
                          )}
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </AbsoluteFill>

      {/* Upper Template Pill: OUTSIDE 2.8x camera zoom wrapper, crisp inside SafeZone */}
      <div
        style={{
          position: 'absolute',
          left: safeRect.x,
          width: safeRect.width,
          top: topPillTop,
          display: 'flex',
          justifyContent: 'center',
          opacity: pillOpacity,
          zIndex: 20,
        }}
      >
        <div
          data-qa-box="tap-logo-pill"
          style={{
            position: 'relative',
            overflow: 'hidden',
            transform: `translateX(${phoneCenterOffsetX}px) translateY(${pillTy.toFixed(2)}px) scale(${pillScale.toFixed(4)})`,
            transformOrigin: 'center center',
            padding: '10px 22px',
            borderRadius: 999,
            backgroundColor: 'rgba(11, 13, 22, 0.78)',
            border: `1px solid ${pillBorderColor}`,
            boxShadow: pillBoxShadow,
            color: '#E0D6FF',
            fontSize: 20,
            fontWeight: 700,
            letterSpacing: `${pillLetterSpacingEm}em`,
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
          }}
        >
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              zIndex: 1,
              opacity: activeShimmerOpacity,
              background:
                'linear-gradient(110deg, transparent 25%, rgba(255, 255, 255, 0.42) 50%, transparent 75%)',
              transform: `translateX(${activeShimmerX.toFixed(1)}%)`,
            }}
          />
          <span style={{ position: 'relative', zIndex: 2 }}>{selectedTemplateName}</span>
        </div>
      </div>

      {/* Lower Action Button: OUTSIDE 2.8x camera zoom wrapper, synced to tapImpactFrame */}
      <div
        style={{
          position: 'absolute',
          left: safeRect.x,
          width: safeRect.width,
          top: bottomBtnTop,
          display: 'flex',
          justifyContent: 'center',
          opacity: uiFadeOpacity,
          zIndex: 20,
        }}
      >
        <div
          data-qa-box="tap-logo-btn"
          style={{
            transform: `translateX(${phoneCenterOffsetX}px)`,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '6px 12px',
          }}
        >
          <TouchRippleButton
            progress={tapProgress}
            label={tapButtonLabel}
            accentColor={brandColor}
            surfaceColor="#131122"
            variant="primary"
            borderRadius={16}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const UIWorkflowScene: React.FC<UIWorkflowSceneComponentProps> = ({
  bedroomSnapVideoUrl,
  bedroomSnapStartFrom = 0,
  tapLogoVideoUrl,
  cutFrame,
  shutterFlashFrame,
  tapButtonLabel,
  selectedTemplateName,
  tapImpactFrame = 22,
  tapNormX = 0.5,
  tapNormY = 0.5,
  zoomStartFrame = 90,
  plateMuted = true,
  actDuration = ACT_DURATIONS.ACT_2_WORKFLOW,
  aspectRatio,
  brandColor,
  appIconUrl,
}) => {
  const shot1Duration = Math.min(Math.max(10, cutFrame), actDuration - 20);
  const shot2Duration = actDuration - shot1Duration;

  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0D13', overflow: 'hidden' }}>
      <Series>
        <Series.Sequence durationInFrames={shot1Duration} name="Act2_BedroomSnap">
          <BedroomSnapShot
            videoUrl={bedroomSnapVideoUrl}
            bedroomSnapStartFrom={bedroomSnapStartFrom}
            shutterFlashFrame={shutterFlashFrame}
            durationInFrames={shot1Duration}
            plateMuted={plateMuted}
          />
        </Series.Sequence>

        <Series.Sequence durationInFrames={shot2Duration} name="Act2_TapLogoZoom">
          <TapLogoZoomShot
            videoUrl={tapLogoVideoUrl}
            tapButtonLabel={tapButtonLabel}
            selectedTemplateName={selectedTemplateName}
            tapImpactFrame={tapImpactFrame}
            tapNormX={tapNormX}
            tapNormY={tapNormY}
            zoomStartFrame={zoomStartFrame}
            appIconUrl={appIconUrl}
            durationInFrames={shot2Duration}
            aspectRatio={aspectRatio}
            brandColor={brandColor}
            plateMuted={plateMuted}
          />
        </Series.Sequence>
      </Series>
    </AbsoluteFill>
  );
};
