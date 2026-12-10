export interface DesignThemePalette {
  bgVoid: string;
  bgSurface: string;
  bgElevated: string;
  textPrimary: string;
  textSecondary: string;
  borderSubtle: string;
  accentPrimary: string;
  accentSecondary: string;
  statusSuccess: string;
  statusWarning: string;
  statusDanger: string;
}

export interface DesignThemeTypography {
  fontDisplay: string;
  fontBody: string;
  fontMono: string;
  letterSpacingTight: string;
  letterSpacingMono: string;
}

export interface DesignThemeRadii {
  none: string;
  sm: string;
  md: string;
  lg: string;
  pill: string;
}

export interface DesignThemeTokens {
  id: string;
  palette: DesignThemePalette;
  typography: DesignThemeTypography;
  radii: DesignThemeRadii;
}

export const CAP_THEME_CSS_VARS = {
  bgVoid: '--cap-bg-void',
  bgSurface: '--cap-bg-surface',
  bgElevated: '--cap-bg-elevated',
  textPrimary: '--cap-text-primary',
  textSecondary: '--cap-text-secondary',
  borderSubtle: '--cap-border-subtle',
  accentPrimary: '--cap-accent-primary',
  accentSecondary: '--cap-accent-secondary',
  statusSuccess: '--cap-status-success',
  statusWarning: '--cap-status-warning',
  statusDanger: '--cap-status-danger',
  fontDisplay: '--cap-font-display',
  fontBody: '--cap-font-body',
  fontMono: '--cap-font-mono',
  letterSpacingTight: '--cap-letter-spacing-tight',
  letterSpacingMono: '--cap-letter-spacing-mono',
  radiusNone: '--cap-radius-none',
  radiusSm: '--cap-radius-sm',
  radiusMd: '--cap-radius-md',
  radiusLg: '--cap-radius-lg',
  radiusPill: '--cap-radius-pill',
} as const;

export const DESIGN_THEME_PRESETS: Readonly<Record<string, DesignThemeTokens>> = {
  'swiss-brutalist': {
    id: 'swiss-brutalist',
    palette: {
      bgVoid: 'var(--cap-bg-void, #050505)',
      bgSurface: 'var(--cap-bg-surface, #121212)',
      bgElevated: 'var(--cap-bg-elevated, #1c1c1c)',
      textPrimary: 'var(--cap-text-primary, #f5f5f5)',
      textSecondary: 'var(--cap-text-secondary, #a3a3a3)',
      borderSubtle: 'var(--cap-border-subtle, #2e2e2e)',
      accentPrimary: 'var(--cap-accent-primary, #ff3b00)',
      accentSecondary: 'var(--cap-accent-secondary, #ffffff)',
      statusSuccess: 'var(--cap-status-success, #00e676)',
      statusWarning: 'var(--cap-status-warning, #ffd600)',
      statusDanger: 'var(--cap-status-danger, #ff1744)',
    },
    typography: {
      fontDisplay: 'var(--cap-font-display, "Space Grotesk", system-ui, sans-serif)',
      fontBody: 'var(--cap-font-body, "Inter", system-ui, sans-serif)',
      fontMono: 'var(--cap-font-mono, "JetBrains Mono", monospace)',
      letterSpacingTight: 'var(--cap-letter-spacing-tight, -0.04em)',
      letterSpacingMono: 'var(--cap-letter-spacing-mono, -0.01em)',
    },
    radii: {
      none: 'var(--cap-radius-none, 0px)',
      sm: 'var(--cap-radius-sm, 2px)',
      md: 'var(--cap-radius-md, 4px)',
      lg: 'var(--cap-radius-lg, 6px)',
      pill: 'var(--cap-radius-pill, 9999px)',
    },
  },
  'editorial-light': {
    id: 'editorial-light',
    palette: {
      bgVoid: 'var(--cap-bg-void, #f7f6f2)',
      bgSurface: 'var(--cap-bg-surface, #ffffff)',
      bgElevated: 'var(--cap-bg-elevated, #edece6)',
      textPrimary: 'var(--cap-text-primary, #141413)',
      textSecondary: 'var(--cap-text-secondary, #6b6a65)',
      borderSubtle: 'var(--cap-border-subtle, #d8d6ce)',
      accentPrimary: 'var(--cap-accent-primary, #1e3a8a)',
      accentSecondary: 'var(--cap-accent-secondary, #047857)',
      statusSuccess: 'var(--cap-status-success, #15803d)',
      statusWarning: 'var(--cap-status-warning, #b45309)',
      statusDanger: 'var(--cap-status-danger, #b91c1c)',
    },
    typography: {
      fontDisplay: 'var(--cap-font-display, "Playfair Display", Georgia, serif)',
      fontBody: 'var(--cap-font-body, "Newsreader", Garamond, serif)',
      fontMono: 'var(--cap-font-mono, "IBM Plex Mono", monospace)',
      letterSpacingTight: 'var(--cap-letter-spacing-tight, -0.02em)',
      letterSpacingMono: 'var(--cap-letter-spacing-mono, 0em)',
    },
    radii: {
      none: 'var(--cap-radius-none, 0px)',
      sm: 'var(--cap-radius-sm, 4px)',
      md: 'var(--cap-radius-md, 8px)',
      lg: 'var(--cap-radius-lg, 12px)',
      pill: 'var(--cap-radius-pill, 9999px)',
    },
  },
  'midnight-studio': {
    id: 'midnight-studio',
    palette: {
      bgVoid: 'var(--cap-bg-void, #090a0f)',
      bgSurface: 'var(--cap-bg-surface, #12141e)',
      bgElevated: 'var(--cap-bg-elevated, #1b1e2e)',
      textPrimary: 'var(--cap-text-primary, #f1f5f9)',
      textSecondary: 'var(--cap-text-secondary, #94a3b8)',
      borderSubtle: 'var(--cap-border-subtle, #272d45)',
      accentPrimary: 'var(--cap-accent-primary, #6366f1)',
      accentSecondary: 'var(--cap-accent-secondary, #06b6d4)',
      statusSuccess: 'var(--cap-status-success, #10b981)',
      statusWarning: 'var(--cap-status-warning, #f59e0b)',
      statusDanger: 'var(--cap-status-danger, #ef4444)',
    },
    typography: {
      fontDisplay: 'var(--cap-font-display, "Plus Jakarta Sans", system-ui, sans-serif)',
      fontBody: 'var(--cap-font-body, "Inter", system-ui, sans-serif)',
      fontMono: 'var(--cap-font-mono, "Fira Code", monospace)',
      letterSpacingTight: 'var(--cap-letter-spacing-tight, -0.03em)',
      letterSpacingMono: 'var(--cap-letter-spacing-mono, -0.02em)',
    },
    radii: {
      none: 'var(--cap-radius-none, 0px)',
      sm: 'var(--cap-radius-sm, 6px)',
      md: 'var(--cap-radius-md, 12px)',
      lg: 'var(--cap-radius-lg, 20px)',
      pill: 'var(--cap-radius-pill, 9999px)',
    },
  },
};


/**
 * Extracts a fallback HEX or color string from a `var(--cap-*, fallback)` expression.
 */
export function resolveSafeHex(tokenValue: string, fallbackHex = '#000000'): string {
  if (!tokenValue) {
    return fallbackHex;
  }
  const trimmed = tokenValue.trim();
  const varRegex = /var\([^,]+,\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\)|[a-zA-Z]+)\)/;
  const match = trimmed.match(varRegex);
  if (match && match[1]) {
    return match[1].trim();
  }
  if (/^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) {
    return trimmed;
  }
  if (/^(?:rgba?|hsla?)\(/.test(trimmed)) {
    return trimmed;
  }
  return fallbackHex;
}

/**
 * Resolves theme tokens from preset name, partial object, or JSON string.
 */
export function resolveThemeTokens(
  presetOrJson?: string | Partial<DesignThemeTokens>
): DesignThemeTokens {
  const defaultTheme = DESIGN_THEME_PRESETS['midnight-studio'];

  if (!presetOrJson) {
    return JSON.parse(JSON.stringify(defaultTheme));
  }

  let sourceObj: Partial<DesignThemeTokens> = {};

  if (typeof presetOrJson === 'string') {
    const trimmed = presetOrJson.trim();
    if (DESIGN_THEME_PRESETS[trimmed]) {
      return JSON.parse(JSON.stringify(DESIGN_THEME_PRESETS[trimmed]));
    }
    try {
      sourceObj = JSON.parse(trimmed) as Partial<DesignThemeTokens>;
    } catch {
      return JSON.parse(JSON.stringify(defaultTheme));
    }
  } else if (typeof presetOrJson === 'object' && presetOrJson !== null) {
    sourceObj = presetOrJson;
  }

  const baseTheme = (sourceObj.id && DESIGN_THEME_PRESETS[sourceObj.id])
    ? DESIGN_THEME_PRESETS[sourceObj.id]
    : defaultTheme;

  return {
    id: sourceObj.id || baseTheme.id,
    palette: {
      ...baseTheme.palette,
      ...(sourceObj.palette || {}),
    },
    typography: {
      ...baseTheme.typography,
      ...(sourceObj.typography || {}),
    },
    radii: {
      ...baseTheme.radii,
      ...(sourceObj.radii || {}),
    },
  };
}
