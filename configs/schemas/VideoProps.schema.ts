import { z } from 'zod';

export const HexColorRegex = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;

export const SeasonalThemeSchema = z.enum(['none', 'christmas', 'lunar_new_year', 'editorial']);

export const SubtitleCueSchema = z.object({
  startFrame: z.number().int().nonnegative(),
  endFrame: z.number().int().positive(),
  text: z.string().min(1, 'subtitle cue text must not be empty'),
  speaker: z.string().min(1).optional(),
  audioUrl: z.string().min(1).optional(),
});

export const AlertCardSchema = z.object({
  title: z.string().min(1, 'alertCard.title must not be empty'),
  message: z.string().min(1, 'alertCard.message must not be empty'),
  metricValue: z.string().min(1, 'alertCard.metricValue must not be empty'),
  badgeText: z.string().min(1).default('ALERT'),
});

export const HookScenePropsSchema = z.object({
  type: z.enum(['ugc_talking', 'return_bags']),
  emmaHookVideoUrl: z.string().min(1, 'emmaHookVideoUrl must not be empty'),
  emmaHookAudioUrl: z.string().min(1).optional(),
  averyEnterVideoUrl: z.string().min(1, 'averyEnterVideoUrl must not be empty'),
  averyEnterEndAt: z.number().int().positive().optional(),
  cutFrame: z.number().int().min(10).max(600).default(68),
  alertCard: AlertCardSchema,
  marqueeText: z.string().min(1, 'marqueeText must not be empty'),
  audioUrl: z.string().min(1, 'audioUrl must not be empty'),
  plateMuted: z.boolean().default(true).optional(),
});

export const WorkflowScenePropsSchema = z.object({
  bedroomSnapVideoUrl: z.string().min(1, 'bedroomSnapVideoUrl must not be empty'),
  bedroomSnapStartFrom: z.number().int().min(0).default(0).optional(),
  tapLogoVideoUrl: z.string().min(1, 'tapLogoVideoUrl must not be empty'),
  cutFrame: z.number().int().min(10).max(600).default(64),
  shutterFlashFrame: z.number().int().min(2).max(500).default(42),
  tapButtonLabel: z.string().min(1).default('TRY NOW'),
  selectedTemplateName: z.string().min(1, 'selectedTemplateName must not be empty'),
  tapImpactFrame: z.number().int().min(0).max(500).default(22),
  tapNormX: z.number().min(0).max(1).default(0.5),
  tapNormY: z.number().min(0).max(1).default(0.5),
  zoomStartFrame: z.number().int().min(1).max(600).default(90),
  plateMuted: z.boolean().default(true).optional(),
});

export const LookbookItemSchema = z.object({
  outfitName: z.string().min(1, 'outfitName must not be empty'),
  plateUrl: z.string().min(1, 'plateUrl must not be empty'),
  garmentUrl: z.string().min(1).optional(),
  poseDescription: z.string().min(1, 'poseDescription must not be empty'),
  subtitleText: z.string().min(1, 'subtitleText must not be empty'),
});

export const LookbookScenePropsSchema = z.object({
  observingCanvasVideoUrl: z.string().min(1, 'observingCanvasVideoUrl must not be empty'),
  observingCanvasPart2VideoUrl: z.string().min(1).optional(),
  part2StartFrame: z.number().int().positive().optional(),
  baseSnapshotUrl: z.string().min(1, 'baseSnapshotUrl must not be empty'),
  acceptButtonLabel: z.string().min(1).default('ACCEPT'),
  bodyType: z.enum(['curvy', 'standard', 'male']).default('standard'),
  cycleDurations: z
    .tuple([
      z.number().int().positive(),
      z.number().int().positive(),
      z.number().int().positive(),
      z.number().int().positive(),
    ])
    .optional(),
  items: z.array(LookbookItemSchema).length(4, 'Lookbook must contain exactly 4 outfits'),
  plateMuted: z.boolean().default(true).optional(),
});

export const OutroScenePropsSchema = z.object({
  dinerVideoUrl: z.string().min(1, 'dinerVideoUrl must not be empty'),
  bannerImageUrl: z.string().min(1).optional(),
  showcaseThumbnails: z.array(z.string().min(1)).optional(),
  bgmAudioUrl: z.string().min(1).optional(),
  bgmStartFrame: z.number().int().nonnegative().optional(),
  backgroundStartFrom: z.number().int().nonnegative().default(0).optional(),
  plateMuted: z.boolean().default(true).optional(),
  appName: z.string().min(1, 'appName must not be empty'),
  tagline: z.string().min(1).default('AI STUDIO'),
  seasonalTheme: SeasonalThemeSchema.optional(),
  appIconUrl: z.string().min(1, 'appIconUrl must not be empty'),
  overlayOpacity: z.number().min(0).max(1).default(0.8),
  overlayStartFrame: z.number().int().min(0).max(400).default(24),
  brandColor: z.string().regex(HexColorRegex, 'brandColor must be a valid hex string (e.g. #5322FF)'),
});

export const ActDurationsSchema = z.object({
  hook: z.number().int().positive(),
  workflow: z.number().int().positive(),
  lookbook: z.number().int().positive(),
  outro: z.number().int().positive(),
});

export const VideoPropsSchema = z.object({
  id: z.string().min(1),
  brandName: z.string().min(1).default('Brand'),
  seasonalTheme: SeasonalThemeSchema.default('none'),
  aspectRatio: z.enum(['9:16', '4:5', '1:1']),
  fps: z.number().int().positive().default(30),
  durationInFrames: z.number().int().positive().default(690), // Audio-first total duration
  actDurations: ActDurationsSchema.optional(),
  brandColor: z.string().regex(HexColorRegex, 'brandColor must be a valid hex string (e.g. #5322FF)').default('#5322FF'),
  subtitles: z.array(SubtitleCueSchema).min(1, 'At least one subtitle cue is required'),
  hook: HookScenePropsSchema,
  workflow: WorkflowScenePropsSchema,
  lookbook: LookbookScenePropsSchema,
  outro: OutroScenePropsSchema,
});

export type SeasonalTheme = z.infer<typeof SeasonalThemeSchema>;
export type SubtitleCue = z.infer<typeof SubtitleCueSchema>;
export type AlertCardConfig = z.infer<typeof AlertCardSchema>;
export type VideoProps = z.infer<typeof VideoPropsSchema>;
export type HookSceneProps = z.infer<typeof HookScenePropsSchema>;
export type WorkflowSceneProps = z.infer<typeof WorkflowScenePropsSchema>;
export type LookbookItem = z.infer<typeof LookbookItemSchema>;
export type LookbookSceneProps = z.infer<typeof LookbookScenePropsSchema>;
export type OutroSceneProps = z.infer<typeof OutroScenePropsSchema>;
