/**
 * motion.ts
 * Foundation Motion Tokens, Spring Configs & Easing Math for CAPITAL-RESOURCES.
 * Compatible with Remotion spring() and Web CSS Transitions.
 * 
 * Constitutional Guardrails:
 * - 100% Pure TypeScript mathematics (Zero GSAP)
 * - Deterministic easing functions with clamped inputs [0, 1]
 * - Direct object structure compatibility with Remotion spring({ damping, stiffness, mass, overshootClamping })
 * - Zero Brand IP / Neutral naming
 */

export interface SpringConfig {
  damping: number;
  stiffness: number;
  mass: number;
  overshootClamping?: boolean;
}

export type SpringPresetName = 'snappy' | 'smooth' | 'bouncy' | 'heavy' | 'crisp';

/**
 * Standard spring configs directly consumable by Remotion's spring() and physics engines.
 */
export const SPRING_PRESETS: Readonly<Record<SpringPresetName, SpringConfig>> = {
  snappy: {
    damping: 20,
    stiffness: 220,
    mass: 0.8,
    overshootClamping: false,
  },
  smooth: {
    damping: 26,
    stiffness: 140,
    mass: 1.0,
    overshootClamping: false,
  },
  bouncy: {
    damping: 12,
    stiffness: 180,
    mass: 0.9,
    overshootClamping: false,
  },
  heavy: {
    damping: 32,
    stiffness: 110,
    mass: 1.4,
    overshootClamping: true,
  },
  crisp: {
    damping: 24,
    stiffness: 300,
    mass: 0.7,
    overshootClamping: true,
  },
};

/**
 * Pure mathematical easing functions t => value, where t is clamped to [0, 1].
 */
export const EASING_CURVES = {
  linear: (t: number): number => {
    const clamped = Math.max(0, Math.min(1, t));
    return clamped;
  },

  easeOutCubic: (t: number): number => {
    const clamped = Math.max(0, Math.min(1, t));
    const inv = 1 - clamped;
    return 1 - inv * inv * inv;
  },

  easeInOutCubic: (t: number): number => {
    const clamped = Math.max(0, Math.min(1, t));
    return clamped < 0.5
      ? 4 * clamped * clamped * clamped
      : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
  },

  easeOutQuart: (t: number): number => {
    const clamped = Math.max(0, Math.min(1, t));
    const inv = 1 - clamped;
    return 1 - inv * inv * inv * inv;
  },

  easeOutExpo: (t: number): number => {
    const clamped = Math.max(0, Math.min(1, t));
    return clamped === 1 ? 1 : 1 - Math.pow(2, -10 * clamped);
  },

  easeInOutExpo: (t: number): number => {
    const clamped = Math.max(0, Math.min(1, t));
    if (clamped === 0) return 0;
    if (clamped === 1) return 1;
    return clamped < 0.5
      ? Math.pow(2, 20 * clamped - 10) / 2
      : (2 - Math.pow(2, -20 * clamped + 10)) / 2;
  },
} as const;

export type EasingCurveName = keyof typeof EASING_CURVES;

/**
 * CSS cubic-bezier strings matching the mathematical easing curves.
 */
export const CSS_CUBIC_BEZIER: Readonly<Record<EasingCurveName, string>> = {
  linear: 'linear',
  easeOutCubic: 'cubic-bezier(0.33, 1, 0.68, 1)',
  easeInOutCubic: 'cubic-bezier(0.65, 0, 0.35, 1)',
  easeOutQuart: 'cubic-bezier(0.25, 1, 0.5, 1)',
  easeOutExpo: 'cubic-bezier(0.16, 1, 0.3, 1)',
  easeInOutExpo: 'cubic-bezier(0.87, 0, 0.13, 1)',
};

export interface ResolvedMotionConfig {
  spring: SpringConfig;
  springPreset: SpringPresetName;
  easingName: EasingCurveName;
  easing: (t: number) => number;
  cssBezier: string;
}

/**
 * Resolves complete motion configuration from JSON input or preset keys.
 */
export function resolveMotionConfig(jsonInput?: {
  springPreset?: SpringPresetName;
  customSpring?: Partial<SpringConfig>;
  easing?: EasingCurveName;
}): ResolvedMotionConfig {
  const presetKey = jsonInput?.springPreset && SPRING_PRESETS[jsonInput.springPreset]
    ? jsonInput.springPreset
    : 'smooth';

  const baseSpring = SPRING_PRESETS[presetKey];

  const spring: SpringConfig = {
    damping: jsonInput?.customSpring?.damping ?? baseSpring.damping,
    stiffness: jsonInput?.customSpring?.stiffness ?? baseSpring.stiffness,
    mass: jsonInput?.customSpring?.mass ?? baseSpring.mass,
    overshootClamping: jsonInput?.customSpring?.overshootClamping ?? baseSpring.overshootClamping,
  };

  const easingName: EasingCurveName = jsonInput?.easing && EASING_CURVES[jsonInput.easing]
    ? jsonInput.easing
    : 'easeOutCubic';

  return {
    spring,
    springPreset: presetKey,
    easingName,
    easing: EASING_CURVES[easingName],
    cssBezier: CSS_CUBIC_BEZIER[easingName],
  };
}
