import React from 'react';
import { AbsoluteFill, Audio, Series, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { HookSceneProps } from '../../../configs/schemas/VideoProps.schema';
import { computeSafeZoneRect } from '../../components/motion/safeZones';
import { HandheldShake } from '../../components/motion/HandheldShake';
import { PopupAlertCard } from '../../components/motion/PopupAlertCard';
import { MOTION_PRESETS } from '../../shared/tokens/motion';
import { MediaPlate } from '../components/MediaPlate';
import { ACT_DURATIONS, getSubtitleReserveHeight } from '../compositions/MasterCommercial';

interface HookSceneComponentProps extends HookSceneProps {
  actDuration?: number;
  aspectRatio: '9:16' | '4:5' | '1:1';
  brandColor: string;
}

const EmmaHookShot: React.FC<{
  videoUrl: string;
  alertCard: HookSceneProps['alertCard'];
  durationInFrames: number;
  aspectRatio: '9:16' | '4:5' | '1:1';
  plateMuted: boolean;
}> = ({ videoUrl, alertCard, durationInFrames, aspectRatio, plateMuted }) => {
  const frame = useCurrentFrame();
  const safeRect = computeSafeZoneRect(aspectRatio);
  const subtitleReserve = getSubtitleReserveHeight(aspectRatio);

  const shakeProgress = interpolate(frame, [0, durationInFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const alertProgress = interpolate(frame, [8, durationInFrames - 6], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const cardWidth = Math.min(safeRect.width - 24, 620);
  const cardTop =
    safeRect.y +
    safeRect.height -
    subtitleReserve -
    (aspectRatio === '9:16' ? 142 : aspectRatio === '4:5' ? 136 : 132);

  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0D13', overflow: 'hidden' }}>
      <HandheldShake
        progress={shakeProgress}
        intensity={10}
        rotationIntensityDeg={0.7}
        frequency={7}
        seed={101}
      >
        <MediaPlate src={videoUrl} muted={plateMuted} />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(11,13,19,0.52) 0%, transparent 32%, transparent 65%, rgba(11,13,19,0.72) 100%)',
          }}
        />
      </HandheldShake>

      {/* Safe-Zone Credit Alert Card docked cleanly above DynamicSubtitle & clear of Emma's head/bun */}
      <div
        style={{
          position: 'absolute',
          left: safeRect.x,
          top: cardTop,
          width: safeRect.width,
          display: 'flex',
          justifyContent: 'center',
          zIndex: 20,
        }}
      >
        <div style={{ width: cardWidth, maxWidth: '100%' }}>
          <PopupAlertCard
            progress={alertProgress}
            title={alertCard.title}
            message={alertCard.message}
            metricValue={alertCard.metricValue}
            badgeText={alertCard.badgeText}
            tone="danger"
            surface="glass"
            direction="up"
            style={{ maxWidth: '100%' }}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};

const AveryEnterShot: React.FC<{
  videoUrl: string;
  endAt?: number;
  marqueeText: string;
  aspectRatio: '9:16' | '4:5' | '1:1';
  brandColor: string;
  plateMuted: boolean;
}> = ({ videoUrl, endAt, marqueeText, aspectRatio, plateMuted }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const safeRect = computeSafeZoneRect(aspectRatio);
  const subtitleReserve = getSubtitleReserveHeight(aspectRatio);

  const rawParts = marqueeText
    .split('✦')
    .map((s) => s.trim())
    .filter(Boolean);
  const badge1Raw = rawParts[0] || 'NO SKINNY FILTERS';
  const badge2Raw = rawParts[1] || 'REAL CURVES ONLY';
  const badge1Label = badge1Raw.endsWith('!') ? badge1Raw : `${badge1Raw}!`;
  const badge2Label = badge2Raw.endsWith('✦') ? badge2Raw : `${badge2Raw} ✦`;

  const pop1 = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: MOTION_PRESETS.punchy,
  });
  const pop2 = spring({
    frame: Math.max(0, frame - 14),
    fps,
    config: MOTION_PRESETS.punchy,
  });

  const stickerFontSize = aspectRatio === '1:1' ? 24 : 26;
  // Position comic stickers cleanly inside safeRect above DynamicSubtitle band
  const stickerTop = safeRect.y + safeRect.height - subtitleReserve - 110;

  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0D13', overflow: 'hidden' }}>
      <MediaPlate src={videoUrl} muted={plateMuted} endAt={endAt} />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(180deg, rgba(11,13,19,0.22) 0%, transparent 40%, rgba(11,13,19,0.62) 100%)',
        }}
      />

      <div
        data-qa-box="marquee-ticker"
        style={{
          position: 'absolute',
          left: safeRect.x,
          width: safeRect.width,
          top: stickerTop,
          padding: '10px 8px',
          boxSizing: 'border-box',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'center',
          gap: aspectRatio === '1:1' ? 14 : 18,
          overflow: 'hidden',
          zIndex: 20,
        }}
      >
        <div
          style={{
            padding: '10px 20px',
            borderRadius: 16,
            backgroundColor: '#FFE600',
            border: '3px solid #0B0D13',
            boxShadow: '5px 5px 0 #0B0D13',
            color: '#0B0D13',
            fontFamily:
              "'Fredoka', 'Poppins', 'Arial Rounded MT Bold', 'Inter', sans-serif",
            fontSize: stickerFontSize,
            fontWeight: 900,
            letterSpacing: '0.02em',
            lineHeight: 1.15,
            whiteSpace: 'nowrap',
            opacity: interpolate(pop1, [0, 0.3], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            }),
            transform: `rotate(-3deg) scale(${(0.75 + 0.25 * pop1).toFixed(4)})`,
          }}
        >
          {badge1Label}
        </div>

        <div
          style={{
            padding: '10px 20px',
            borderRadius: 16,
            backgroundColor: '#FF3D9A',
            border: '3px solid #0B0D13',
            boxShadow: '5px 5px 0 #0B0D13',
            color: '#FFFFFF',
            fontFamily:
              "'Fredoka', 'Poppins', 'Arial Rounded MT Bold', 'Inter', sans-serif",
            fontSize: stickerFontSize,
            fontWeight: 900,
            letterSpacing: '0.02em',
            lineHeight: 1.15,
            whiteSpace: 'nowrap',
            opacity: interpolate(pop2, [0, 0.3], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            }),
            transform: `rotate(2.5deg) scale(${(0.75 + 0.25 * pop2).toFixed(4)})`,
          }}
        >
          {badge2Label}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const HookScene: React.FC<HookSceneComponentProps> = ({
  emmaHookVideoUrl,
  emmaHookAudioUrl,
  averyEnterVideoUrl,
  averyEnterEndAt,
  cutFrame,
  alertCard,
  marqueeText,
  plateMuted = true,
  actDuration = ACT_DURATIONS.ACT_1_HOOK,
  aspectRatio,
  brandColor,
}) => {
  const shot1Duration = Math.min(Math.max(10, cutFrame), actDuration - 10);
  const shot2Duration = actDuration - shot1Duration;

  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0D13', overflow: 'hidden' }}>
      <Series>
        <Series.Sequence durationInFrames={shot1Duration} name="Act1_EmmaHook">
          <EmmaHookShot
            videoUrl={emmaHookVideoUrl}
            alertCard={alertCard}
            durationInFrames={shot1Duration}
            aspectRatio={aspectRatio}
            plateMuted={emmaHookAudioUrl ? true : plateMuted}
          />
          {emmaHookAudioUrl && <Audio src={staticFile(emmaHookAudioUrl)} />}
        </Series.Sequence>

        <Series.Sequence durationInFrames={shot2Duration} name="Act1_AveryEnter">
          <AveryEnterShot
            videoUrl={averyEnterVideoUrl}
            endAt={averyEnterEndAt}
            marqueeText={marqueeText}
            aspectRatio={aspectRatio}
            brandColor={brandColor}
            plateMuted={plateMuted}
          />
        </Series.Sequence>
      </Series>
    </AbsoluteFill>
  );
};
