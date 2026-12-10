import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Sequence,
  Series,
  interpolate,
  staticFile,
  useCurrentFrame,
} from 'remotion';
import { VideoProps } from '../../../configs/schemas/VideoProps.schema';
import { computeSafeZoneRect, getSafeZoneInsets } from '../../components/motion/safeZones';
import { DynamicSubtitle } from '../../components/motion/DynamicSubtitle';
import { HookScene } from '../sequences/01_HookScene';
import { UIWorkflowScene } from '../sequences/02_UIWorkflowScene';
import { LookbookScene } from '../sequences/03_LookbookScene';
import { OutroScene } from '../sequences/04_OutroScene';

export const ACT_DURATIONS = {
  ACT_1_HOOK: 126, // f0 - f126
  ACT_2_WORKFLOW: 129, // f126 - f255
  ACT_3_LOOKBOOK: 351, // f255 - f606
  ACT_4_OUTRO: 84, // f606 - f690
} as const;

export const getSubtitleReserveHeight = (aspectRatio: '9:16' | '4:5' | '1:1'): number => {
  if (aspectRatio === '9:16') return 148;
  if (aspectRatio === '4:5') return 132;
  return 118;
};

export const MasterCommercial: React.FC<VideoProps> = ({
  aspectRatio,
  seasonalTheme = 'none',
  durationInFrames,
  actDurations,
  brandColor,
  subtitles,
  hook,
  workflow,
  lookbook,
  outro,
}) => {
  const frame = useCurrentFrame();
  const safeRect = computeSafeZoneRect(aspectRatio);
  const safeInsets = getSafeZoneInsets(aspectRatio);
  const subtitleFontSize = aspectRatio === '9:16' ? 46 : aspectRatio === '4:5' ? 40 : 36;

  const durations = {
    hook: actDurations?.hook ?? ACT_DURATIONS.ACT_1_HOOK,
    workflow: actDurations?.workflow ?? ACT_DURATIONS.ACT_2_WORKFLOW,
    lookbook: actDurations?.lookbook ?? ACT_DURATIONS.ACT_3_LOOKBOOK,
    outro: actDurations?.outro ?? ACT_DURATIONS.ACT_4_OUTRO,
  };
  const totalDuration =
    durationInFrames ??
    durations.hook + durations.workflow + durations.lookbook + durations.outro;

  const hookEnd = durations.hook;
  const workflowEnd = hookEnd + durations.workflow;
  const lookbookEnd = workflowEnd + durations.lookbook;

  const isCueActUsingPlateAudio = (startFrame: number): boolean => {
    if (startFrame < hookEnd) return hook.plateMuted === false;
    if (startFrame < workflowEnd) return workflow.plateMuted === false;
    if (startFrame < lookbookEnd) return lookbook.plateMuted === false;
    return outro.plateMuted === false;
  };

  const activeCue = subtitles.find(
    (cue) => frame >= cue.startFrame && frame <= cue.endFrame
  );

  const subtitleProgress = activeCue
    ? interpolate(frame, [activeCue.startFrame, activeCue.endFrame], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      })
    : 0;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#0B0D13',
        overflow: 'hidden',
        fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      {/* 4 SEQUENTIAL ACTS STRICTLY ENCLOSED IN <Series> */}
      <Series>
        <Series.Sequence durationInFrames={durations.hook} name="Act1_Hook">
          <HookScene
            {...hook}
            actDuration={durations.hook}
            aspectRatio={aspectRatio}
            brandColor={brandColor}
          />
        </Series.Sequence>

        <Series.Sequence durationInFrames={durations.workflow} name="Act2_Workflow">
          <UIWorkflowScene
            {...workflow}
            actDuration={durations.workflow}
            aspectRatio={aspectRatio}
            brandColor={brandColor}
            appIconUrl={outro.appIconUrl}
          />
        </Series.Sequence>

        <Series.Sequence durationInFrames={durations.lookbook} name="Act3_Lookbook">
          <LookbookScene
            {...lookbook}
            actDuration={durations.lookbook}
            aspectRatio={aspectRatio}
            brandColor={brandColor}
          />
        </Series.Sequence>

        <Series.Sequence durationInFrames={durations.outro} name="Act4_Outro">
          <OutroScene
            {...outro}
            actDuration={durations.outro}
            aspectRatio={aspectRatio}
            brandColor={brandColor}
            seasonalTheme={outro.seasonalTheme ?? seasonalTheme}
            lookbookThumbnails={lookbook.items.map((item) => item.plateUrl)}
          />
        </Series.Sequence>
      </Series>

      {/* SYNCED VO AUDIO TRACKS (UNCLIPPED PLAYBACK: +6f TAIL SAFETY BUFFER) */}
      {/* Skip external TTS <Audio> when the cue's Act plays native Veo plate audio (plateMuted === false) */}
      {subtitles.map((cue, idx) => {
        if (!cue.audioUrl) return null;
        if (isCueActUsingPlateAudio(cue.startFrame)) return null;
        const rawFrames = Math.max(1, cue.endFrame - cue.startFrame + 1);
        const safeFrames = Math.min(totalDuration - cue.startFrame, rawFrames + 6);
        return (
          <Sequence
            key={`vo-${idx}-${cue.startFrame}`}
            from={cue.startFrame}
            durationInFrames={Math.max(1, safeFrames)}
            name={`VO_${idx + 1}_${cue.speaker ?? 'voice'}`}
          >
            <Audio src={staticFile(cue.audioUrl)} />
          </Sequence>
        );
      })}

      {/* FESTIVE OUTRO BGM WITH 3-STAGE DUCKING ENVELOPE (545..690) */}
      {outro.bgmAudioUrl && (() => {
        const bgmStart = outro.bgmStartFrame ?? 545;
        const bgmDuration = Math.max(1, totalDuration - bgmStart);
        return (
          <Sequence from={bgmStart} durationInFrames={bgmDuration} name="BGM_Holiday_Outro">
            <Audio
              src={staticFile(outro.bgmAudioUrl)}
              volume={(localF) => {
                const g = bgmStart + localF;
                return interpolate(
                  g,
                  [545, 556, 600, 650, 690],
                  [0.0, 0.14, 0.14, 0.55, 0.18],
                  { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
                );
              }}
            />
          </Sequence>
        );
      })()}

      {/* GLOBAL VO-SYNCED DYNAMIC SUBTITLE IN BOTTOM SAFE ZONE */}
      {activeCue && (
        <AbsoluteFill
          style={{
            pointerEvents: 'none',
            zIndex: 50,
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: safeRect.x,
              width: safeRect.width,
              bottom: safeInsets.bottom + 8,
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'flex-end',
            }}
          >
            <div data-qa-box="dynamic-subtitle" style={{ maxWidth: '100%' }}>
              <DynamicSubtitle
                progress={subtitleProgress}
                text={activeCue.text}
                highlightMode="comic"
                highlightColor="#FFE600"
                fontSize={subtitleFontSize}
                maxWidth={safeRect.width - 16}
                backdropColor="transparent"
              />
            </div>
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
