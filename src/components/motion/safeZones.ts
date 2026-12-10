/**
 * safeZones.ts
 * Foundation Safe Zone & Multi-Ratio Layout Engine for Remotion Video-as-Code & Webapp Showroom.
 * 
 * Constitutional Guardrails:
 * - Pure TypeScript mathematics (Tier-1 Universal)
 * - Zero external animation libraries (No GSAP)
 * - Zero Brand IP / Neutral naming
 * - Deterministic, pure functions
 */

export type AspectRatioId = '16:9' | '9:16' | '4:5' | '1:1';

export type FitMode = 'contain' | 'cover';

export interface SafeZoneInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface SafeZoneRect {
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export interface CanvasDimensions {
  width: number;
  height: number;
}

/**
 * Canonical canvas dimensions per aspect ratio.
 * - '16:9': Master landscape (1920x1080)
 * - '9:16': Vertical reels/shorts/tiktok (1080x1920)
 * - '4:5': Social feed portrait (1080x1350)
 * - '1:1': Square feed (1080x1080)
 */
export const RATIO_CANVAS_DIMENSIONS: Readonly<Record<AspectRatioId, CanvasDimensions>> = {
  '16:9': { width: 1920, height: 1080 },
  '9:16': { width: 1080, height: 1920 },
  '4:5': { width: 1080, height: 1350 },
  '1:1': { width: 1080, height: 1080 },
};

/**
 * Standard safe-zone insets in pixels.
 * 9:16 accounts for standard platform chrome: top header/status, right action bar, and bottom caption/audio area.
 */
export const DEFAULT_SAFE_ZONE_INSETS: Readonly<Record<AspectRatioId, SafeZoneInsets>> = {
  '16:9': {
    top: 60,
    right: 80,
    bottom: 60,
    left: 80,
  },
  '9:16': {
    top: 140,
    right: 120, // Action icons / sidebar clearance
    bottom: 340, // Platform caption, sound title, navigation bar
    left: 80,
  },
  '4:5': {
    top: 70,
    right: 70,
    bottom: 120,
    left: 70,
  },
  '1:1': {
    top: 60,
    right: 60,
    bottom: 60,
    left: 60,
  },
};

/**
 * Returns merged safe-zone insets for a target aspect ratio with optional overrides.
 */
export function getSafeZoneInsets(
  ratio: AspectRatioId,
  override?: Partial<SafeZoneInsets>
): SafeZoneInsets {
  const base = DEFAULT_SAFE_ZONE_INSETS[ratio] ?? DEFAULT_SAFE_ZONE_INSETS['16:9'];
  if (!override) {
    return { ...base };
  }
  return {
    top: Math.max(0, override.top ?? base.top),
    right: Math.max(0, override.right ?? base.right),
    bottom: Math.max(0, override.bottom ?? base.bottom),
    left: Math.max(0, override.left ?? base.left),
  };
}

/**
 * Computes bounding rectangle and center coordinates for safe zone in target aspect ratio.
 */
export function computeSafeZoneRect(
  ratio: AspectRatioId,
  override?: Partial<SafeZoneInsets>
): SafeZoneRect {
  const dims = RATIO_CANVAS_DIMENSIONS[ratio] ?? RATIO_CANVAS_DIMENSIONS['16:9'];
  const insets = getSafeZoneInsets(ratio, override);

  const x = insets.left;
  const y = insets.top;
  const width = Math.max(0, dims.width - insets.left - insets.right);
  const height = Math.max(0, dims.height - insets.top - insets.bottom);

  return {
    x,
    y,
    width,
    height,
    centerX: x + width / 2,
    centerY: y + height / 2,
  };
}

/**
 * Adapts master source canvas dimensions to target ratio with contain/cover fit mode.
 * Returns scale, translation offsets, full crop rectangle, and safe zone inner rectangle.
 */
export function adaptMasterToRatio(
  source: { width: number; height: number },
  targetRatio: AspectRatioId,
  fitMode: FitMode = 'cover'
): {
  scale: number;
  offsetX: number;
  offsetY: number;
  cropRect: SafeZoneRect;
  safeRect: SafeZoneRect;
} {
  const targetDims = RATIO_CANVAS_DIMENSIONS[targetRatio] ?? RATIO_CANVAS_DIMENSIONS['16:9'];
  const scaleX = targetDims.width / Math.max(1, source.width);
  const scaleY = targetDims.height / Math.max(1, source.height);

  const scale = fitMode === 'cover'
    ? Math.max(scaleX, scaleY)
    : Math.min(scaleX, scaleY);

  const scaledWidth = source.width * scale;
  const scaledHeight = source.height * scale;

  const offsetX = (targetDims.width - scaledWidth) / 2;
  const offsetY = (targetDims.height - scaledHeight) / 2;

  const cropRect: SafeZoneRect = {
    x: 0,
    y: 0,
    width: targetDims.width,
    height: targetDims.height,
    centerX: targetDims.width / 2,
    centerY: targetDims.height / 2,
  };

  const safeRect = computeSafeZoneRect(targetRatio);

  return {
    scale,
    offsetX,
    offsetY,
    cropRect,
    safeRect,
  };
}

/**
 * Clamps a bounding box within the calculated safe zone rectangle of a ratio.
 * If box is larger than safe zone, it is proportionally downscaled or clamped.
 */
export function clampToSafeZone(
  box: { x: number; y: number; width: number; height: number },
  ratio: AspectRatioId
): {
  x: number;
  y: number;
  width: number;
  height: number;
  clipped: boolean;
} {
  const safe = computeSafeZoneRect(ratio);

  let targetWidth = Math.max(0, box.width);
  let targetHeight = Math.max(0, box.height);
  let clipped = false;

  if (targetWidth > safe.width || targetHeight > safe.height) {
    clipped = true;
    const shrink = Math.min(
      safe.width / Math.max(1, targetWidth),
      safe.height / Math.max(1, targetHeight)
    );
    targetWidth = Math.floor(targetWidth * shrink);
    targetHeight = Math.floor(targetHeight * shrink);
  }

  const minX = safe.x;
  const maxX = safe.x + safe.width - targetWidth;
  const minY = safe.y;
  const maxY = safe.y + safe.height - targetHeight;

  const clampedX = Math.min(Math.max(box.x, minX), Math.max(minX, maxX));
  const clampedY = Math.min(Math.max(box.y, minY), Math.max(minY, maxY));

  if (clampedX !== box.x || clampedY !== box.y) {
    clipped = true;
  }

  return {
    x: clampedX,
    y: clampedY,
    width: targetWidth,
    height: targetHeight,
    clipped,
  };
}
