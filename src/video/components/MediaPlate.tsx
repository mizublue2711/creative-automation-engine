import React from 'react';
import { Img, OffthreadVideo, staticFile } from 'remotion';

export interface MediaPlateProps {
  src: string;
  style?: React.CSSProperties;
  muted?: boolean;
  startFrom?: number;
  endAt?: number;
}

const VIDEO_EXT_REGEX = /\.(mp4|mov|webm|m4v)(\?.*)?$/i;

/**
 * Deterministic media plate renderer using Remotion staticFile().
 * Renders <OffthreadVideo> for video plates and <Img> for still image plates,
 * filling the container with objectFit: 'cover' for full-bleed multi-ratio framing.
 */
export const MediaPlate: React.FC<MediaPlateProps> = ({
  src,
  style,
  muted = true,
  startFrom = 0,
  endAt,
}) => {
  const resolvedSrc = staticFile(src);
  const baseStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
    ...style,
  };

  if (VIDEO_EXT_REGEX.test(src)) {
    return (
      <OffthreadVideo
        src={resolvedSrc}
        muted={muted}
        startFrom={startFrom}
        endAt={endAt}
        style={baseStyle}
      />
    );
  }

  return <Img src={resolvedSrc} style={baseStyle} />;
};
