export const BRAND_COLORS = {
  primary: '#5322FF',
  primaryDark: '#3A14BF',
  primaryLight: '#784DFF',
  darkObsidian: '#0B0D13',
  obsidianCard: '#151821',
  obsidianBorder: '#232838',
  holidayVermillion: '#E5243B',
  holidayGold: '#F3B755',
  textLight: '#F7F8FA',
  textMuted: '#9CA3AF',
  textDim: '#64748B',
  accentGreen: '#10B981',
} as const;

export type BrandColorKey = keyof typeof BRAND_COLORS;
