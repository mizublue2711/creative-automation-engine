import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { MOTION_PRESETS } from '../tokens/motion';

interface DynamicSubtitleProps {
  text: string;
  startFrame?: number;
  highlightColor?: string;
  fontSize?: number;
}

export const DynamicSubtitle: React.FC<DynamicSubtitleProps> = ({
  text,
  startFrame = 0,
  highlightColor = '#F3B755',
  fontSize = 32,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const words = text.split(' ');
  const elapsed = Math.max(0, frame - startFrame);
  const wordsPerSecond = 3.2;
  const currentWordIndex = Math.min(
    words.length - 1,
    Math.floor((elapsed / fps) * wordsPerSecond)
  );

  const containerSpring = spring({
    frame: elapsed,
    fps,
    config: MOTION_PRESETS.snappy,
  });

  const opacity = interpolate(elapsed, [0, 6], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: '8px 10px',
        padding: '12px 24px',
        borderRadius: 16,
        backgroundColor: 'rgba(11, 13, 19, 0.75)',
        backdropFilter: 'blur(10px)',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        maxWidth: '85%',
        margin: '0 auto',
        opacity,
        transform: `scale(${interpolate(containerSpring, [0, 1], [0.94, 1])})`,
      }}
    >
      {words.map((word, idx) => {
        const isCurrent = idx === currentWordIndex;
        const isPast = idx < currentWordIndex;

        return (
          <span
            key={`${word}-${idx}`}
            style={{
              fontSize,
              fontWeight: 800,
              fontFamily: 'system-ui, -apple-system, sans-serif',
              letterSpacing: '-0.02em',
              color: isCurrent
                ? highlightColor
                : isPast
                ? '#FFFFFF'
                : 'rgba(255, 255, 255, 0.5)',
              transform: isCurrent ? 'scale(1.08)' : 'scale(1)',
              transition: 'color 0.1s ease',
              textShadow: isCurrent ? `0 0 16px ${highlightColor}88` : 'none',
              display: 'inline-block',
            }}
          >
            {word}
          </span>
        );
      })}
    </div>
  );
};
