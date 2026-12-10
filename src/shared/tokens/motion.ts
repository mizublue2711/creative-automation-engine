import { SpringConfig } from 'remotion';

export const MOTION_PRESETS = {
  // Smooth spring for screen transitions & cards
  gentle: {
    damping: 18,
    mass: 0.8,
    stiffness: 85,
    overshootClamping: false,
  } satisfies SpringConfig,

  // Snappy spring for UI clicks, taps, and badges
  snappy: {
    damping: 14,
    mass: 0.5,
    stiffness: 140,
    overshootClamping: false,
  } satisfies SpringConfig,

  // Heavy spring for high-impact hook intros and final logos
  punchy: {
    damping: 12,
    mass: 1.0,
    stiffness: 120,
    overshootClamping: false,
  } satisfies SpringConfig,

  // Strict linear / clamped feel for progressive reveals
  controlled: {
    damping: 24,
    mass: 1.0,
    stiffness: 100,
    overshootClamping: true,
  } satisfies SpringConfig,
} as const;
