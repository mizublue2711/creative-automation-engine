import React from 'react';
import {
  AbsoluteFill,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { LookbookSceneProps } from '../../../configs/schemas/VideoProps.schema';
import { computeSafeZoneRect } from '../../components/motion/safeZones';
import { ScanlineWipe } from '../../components/motion/ScanlineWipe';
import { TouchRippleButton } from '../../components/motion/TouchRippleButton';
import { MannequinDepthCard25D } from '../../components/props-3d/MannequinDepthCard25D';
import { MOTION_PRESETS } from '../../shared/tokens/motion';
import { MediaPlate } from '../components/MediaPlate';
import { ACT_DURATIONS, getSubtitleReserveHeight } from '../compositions/MasterCommercial';

interface LookbookSceneComponentProps extends LookbookSceneProps {
  actDuration?: number;
  aspectRatio: '9:16' | '4:5' | '1:1';
  brandColor: string;
}

export const LookbookScene: React.FC<LookbookSceneComponentProps> = ({
  observingCanvasVideoUrl,
  observingCanvasPart2VideoUrl,
  part2StartFrame,
  baseSnapshotUrl,
  acceptButtonLabel,
  bodyType,
  cycleDurations,
  items,
  plateMuted = true,
  actDuration = ACT_DURATIONS.ACT_3_LOOKBOOK,
  aspectRatio,
  brandColor,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const safeRect = computeSafeZoneRect(aspectRatio);
  const subtitleReserve = getSubtitleReserveHeight(aspectRatio);

  // 4 swap cycles: use audio-first per-cycle durations when provided, else uniform split
  const defaultPerCycle = Math.floor(actDuration / 4);
  const cycleStarts = cycleDurations
    ? [
        0,
        cycleDurations[0],
        cycleDurations[0] + cycleDurations[1],
        cycleDurations[0] + cycleDurations[1] + cycleDurations[2],
      ]
    : [0, defaultPerCycle, defaultPerCycle * 2, defaultPerCycle * 3];

  let cycleIndex = 0;
  for (let i = 3; i >= 0; i--) {
    if (frame >= cycleStarts[i]) {
      cycleIndex = i;
      break;
    }
  }
  const localFrame = frame - cycleStarts[cycleIndex];
  const activeItem = items[cycleIndex];

  // 1. ACCEPT button spring bounce & touch ripple (local frames 8..28)
  const tapProgress = interpolate(localFrame, [8, 28], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const acceptSpringVal = spring({
    frame: Math.max(0, localFrame - 12),
    fps,
    config: MOTION_PRESETS.punchy,
  });
  const acceptBounceScale =
    localFrame >= 12 && localFrame <= 36
      ? interpolate(acceptSpringVal, [0, 0.5, 1], [1.0, 1.07, 1.0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 1.0;

  // 2. ScanlineWipe triggered right after ACCEPT bounce (local frames 24..46)
  const wipeProgress = interpolate(localFrame, [24, 46], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // 3. MannequinDepthCard25D deterministic progress (tilt ±25°, 360° turntable, pitch tiltXDeg = 11)
  const mannequinProgress = interpolate(frame, [0, actDuration], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // 4. Responsive No-Face-Occlusion Simulator Geometry per Aspect Ratio
  const isNineSixteen = aspectRatio === '9:16';
  const isFourFive = aspectRatio === '4:5';
  const isSquare = aspectRatio === '1:1';

  const simLeft = isSquare
    ? safeRect.x + 12
    : safeRect.x + (isNineSixteen ? 12 : 14);
  const simWidth = isSquare
    ? safeRect.width - 24
    : safeRect.width - (isNineSixteen ? 24 : 28);
  const simTop = isNineSixteen
    ? safeRect.y + Math.ceil(safeRect.height * 0.39)
    : isFourFive
    ? safeRect.y + Math.ceil(safeRect.height * 0.29)
    : safeRect.y + Math.ceil(safeRect.height * 0.35);
  const bottomClearance = isNineSixteen ? 16 : isFourFive ? 14 : 12;
  const simHeight = safeRect.y + safeRect.height - subtitleReserve - bottomClearance - simTop;

  const glassBackground = 'rgba(18, 20, 34, 0.34)';
  const glassBlur = 'blur(6px)';

  const innerPad = isSquare ? 10 : isNineSixteen ? 14 : 12;
  const rowGap = isSquare ? 8 : 10;
  const headerH = isSquare ? 44 : isFourFive ? 46 : 50;
  const selectorH = isSquare ? 28 : 36;
  const dockH = isSquare ? 46 : isFourFive ? 58 : 64;
  const contentW = simWidth - innerPad * 2;
  const stageAreaH = Math.max(
    140,
    simHeight - innerPad * 2 - headerH - selectorH - dockH - rowGap * 3
  );

  const stageGap = 10;
  const canvasW = Math.max(160, Math.floor((contentW - stageGap * 2) / 3));
  const canvasH = stageAreaH;

  const canvasAspect = canvasW / Math.max(1, canvasH);
  const cameraZ =
    canvasAspect < 0.65
      ? Math.max(4.15, (1.62 / canvasAspect) / (2 * Math.tan((38 * Math.PI) / 360)))
      : 4.15;

  const splitFrame =
    part2StartFrame ??
    (cycleDurations
      ? cycleDurations[0] + cycleDurations[1]
      : Math.floor(actDuration / 2));

  // Mannequin always shows isolated garment asset (never bedroom person swaps)
  const mannequinGarmentUrl = activeItem.garmentUrl ?? activeItem.plateUrl;

  const originalPanel = (
    <div
      data-qa-box="original-snapshot"
      style={{
        minWidth: 0,
        minHeight: 0,
        position: 'relative',
        borderRadius: 18,
        overflow: 'hidden',
        border: '1px solid rgba(255, 255, 255, 0.18)',
        backgroundColor: '#090B12',
      }}
    >
      <Img
        src={staticFile(baseSnapshotUrl)}
        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top' }}
      />
      <div
        style={{
          position: 'absolute',
          left: 8,
          bottom: 8,
          padding: '4px 10px',
          borderRadius: 8,
          backgroundColor: 'rgba(8, 10, 18, 0.84)',
          border: '1px solid rgba(255, 255, 255, 0.28)',
          color: '#FFFFFF',
          fontSize: 18,
          fontWeight: 800,
          letterSpacing: '0.06em',
          lineHeight: 1.15,
          whiteSpace: 'nowrap',
        }}
      >
        ORIGINAL
      </div>
    </div>
  );

  const mannequinPanel = (
    <div
      data-qa-box="mannequin-stage"
      style={{
        minWidth: 0,
        minHeight: 0,
        position: 'relative',
        borderRadius: 18,
        overflow: 'hidden',
        border: `1px solid ${brandColor}80`,
        background:
          'radial-gradient(circle at 50% 45%, rgba(83, 34, 255, 0.16) 0%, rgba(14, 16, 28, 0.52) 82%)',
      }}
    >
      <ThreeCanvas
        width={canvasW}
        height={canvasH}
        camera={{ position: [0, 0, cameraZ], fov: 38 }}
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <ambientLight intensity={1.15} />
        <directionalLight position={[2.5, 4, 3.5]} intensity={1.25} />
        <pointLight position={[-2.5, 1.8, 2]} intensity={0.8} color={brandColor} />
        <MannequinDepthCard25D
          progress={mannequinProgress}
          maxTiltDeg={25}
          tiltXDeg={11}
          mode="displacement"
          garmentTextureUrl={staticFile(mannequinGarmentUrl)}
          bodyType={bodyType}
          accentColor={brandColor}
          showMannequin={false}
          showTurntableRing={true}
          scale={1}
          position={[0, -1.18, 0]}
        />
      </ThreeCanvas>
      <div
        style={{
          position: 'absolute',
          right: 8,
          bottom: 8,
          padding: '4px 10px',
          borderRadius: 8,
          backgroundColor: 'rgba(8, 10, 18, 0.84)',
          border: '1px solid rgba(255, 255, 255, 0.24)',
          color: '#E0D6FF',
          fontSize: 18,
          fontWeight: 800,
          letterSpacing: '0.06em',
          lineHeight: 1.15,
          whiteSpace: 'nowrap',
        }}
      >
        360° RIG
      </div>
    </div>
  );

  const swapResultPanel = (
    <div
      data-qa-box="swap-result"
      style={{
        minWidth: 0,
        minHeight: 0,
        position: 'relative',
        borderRadius: 18,
        overflow: 'hidden',
        border: `1px solid ${brandColor}99`,
        backgroundColor: '#090B12',
      }}
    >
      <ScanlineWipe
        progress={wipeProgress}
        direction="top-to-bottom"
        beamColor={brandColor}
        beamThickness={4}
        glowSpread={52}
        showGridOverlay={true}
        beforeContent={
          <Img
            src={staticFile(baseSnapshotUrl)}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition: 'center top',
              backgroundColor: '#090B12',
            }}
          />
        }
        afterContent={
          <Img
            src={staticFile(activeItem.plateUrl)}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition: 'center top',
              backgroundColor: '#090B12',
            }}
          />
        }
      />
      <div
        style={{
          position: 'absolute',
          left: 8,
          bottom: 8,
          padding: '4px 10px',
          borderRadius: 8,
          backgroundColor: 'rgba(8, 10, 18, 0.84)',
          border: `1px solid ${brandColor}`,
          color: '#FFFFFF',
          fontSize: 18,
          fontWeight: 800,
          letterSpacing: '0.06em',
          lineHeight: 1.15,
          whiteSpace: 'nowrap',
          zIndex: 10,
        }}
      >
        {wipeProgress < 0.5 ? 'SCANNING FIT' : 'SWAP APPLIED'}
      </div>
    </div>
  );

  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0D13', overflow: 'hidden' }}>
      {/* Background Plate: single clip or split 2-part sequential clips */}
      {observingCanvasPart2VideoUrl ? (
        <>
          <Sequence from={0} durationInFrames={splitFrame} name="Lookbook_Bg_Part1">
            <MediaPlate src={observingCanvasVideoUrl} muted={plateMuted} />
          </Sequence>
          <Sequence
            from={splitFrame}
            durationInFrames={Math.max(1, actDuration - splitFrame)}
            name="Lookbook_Bg_Part2"
          >
            <MediaPlate src={observingCanvasPart2VideoUrl} muted={plateMuted} />
          </Sequence>
        </>
      ) : (
        <MediaPlate src={observingCanvasVideoUrl} muted={plateMuted} />
      )}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(180deg, rgba(11,13,19,0.22) 0%, rgba(11,13,19,0.18) 45%, rgba(11,13,19,0.68) 100%)',
        }}
      />

      {/* Foreground Translucent Simulated App Screen */}
      <div
        data-qa-box="simulator-screen"
        style={{
          position: 'absolute',
          left: simLeft,
          top: simTop,
          width: simWidth,
          height: simHeight,
          borderRadius: 24,
          background: glassBackground,
          backdropFilter: glassBlur,
          WebkitBackdropFilter: glassBlur,
          border: '1.5px solid rgba(255, 255, 255, 0.18)',
          boxShadow: '0 20px 56px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
          padding: innerPad,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          gap: rowGap,
          overflow: 'hidden',
          zIndex: 20,
        }}
      >
        {/* Top Bar inside Simulator */}
        <div
          style={{
            height: headerH,
            flexShrink: 0,
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
            alignItems: 'center',
            gap: 10,
            padding: '0 4px',
          }}
        >
          <div
            style={{
              justifySelf: 'start',
              display: 'inline-flex',
              alignItems: 'center',
              padding: isSquare ? '3px 12px' : '5px 14px',
              borderRadius: 999,
              backgroundColor: 'rgba(255, 255, 255, 0.12)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              color: '#FFFFFF',
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: '0.06em',
              lineHeight: 1.2,
              whiteSpace: 'nowrap',
            }}
          >
            LOOK {cycleIndex + 1} / 4
          </div>

          <div
            data-qa-outfit-title="true"
            style={{
              justifySelf: 'center',
              maxWidth: '100%',
              minWidth: 0,
              textAlign: 'center',
              color: '#FFFFFF',
              fontSize: isSquare ? 26 : 30,
              fontWeight: 800,
              lineHeight: 1.15,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {activeItem.outfitName}
          </div>

          <div
            style={{
              justifySelf: 'end',
              padding: isSquare ? '3px 12px' : '5px 14px',
              borderRadius: 999,
              backgroundColor: brandColor,
              color: '#FFFFFF',
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: '0.06em',
              lineHeight: 1.2,
              whiteSpace: 'nowrap',
            }}
          >
            2.5D FIT
          </div>
        </div>

        {/* 4-Outfit Selector Strip (01 | 02 | 03 | 04) */}
        <div
          style={{
            height: selectorH,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
          }}
        >
          {items.map((item, idx) => {
            const isActive = idx === cycleIndex;
            return (
              <div
                key={`${item.outfitName}-${idx}`}
                style={{
                  padding: isSquare ? '2px 14px' : '4px 14px',
                  borderRadius: 999,
                  backgroundColor: isActive ? brandColor : 'rgba(255, 255, 255, 0.08)',
                  border: isActive
                    ? '1px solid rgba(255, 255, 255, 0.65)'
                    : '1px solid rgba(255, 255, 255, 0.16)',
                  color: isActive ? '#FFFFFF' : 'rgba(255, 255, 255, 0.72)',
                  fontSize: 18,
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  lineHeight: isSquare ? 1.15 : 1.2,
                  whiteSpace: 'nowrap',
                }}
              >
                0{idx + 1}
              </div>
            );
          })}
        </div>

        {/* Center Stage: ORIGINAL + 2.5D Mannequin + ScanlineWipe Swap */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: stageGap,
            alignItems: 'stretch',
          }}
        >
          {originalPanel}
          {mannequinPanel}
          {swapResultPanel}
        </div>

        {/* Bottom Dock: ACCEPT TouchRippleButton with spring() bounce */}
        <div
          style={{
            height: dockH,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            data-qa-box="accept-btn"
            style={{
              transform: `scale(${acceptBounceScale.toFixed(4)})`,
              transformOrigin: 'center center',
            }}
          >
            <TouchRippleButton
              progress={tapProgress}
              label={acceptButtonLabel}
              accentColor={brandColor}
              surfaceColor="#151226"
              variant="primary"
              borderRadius={14}
              fontSize={isSquare ? 18 : 20}
            />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
