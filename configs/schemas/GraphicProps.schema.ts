import { z } from 'zod';
import { HexColorRegex } from './VideoProps.schema';

export const GraphicVariantEnum = z.enum(['editorial', 'patricia_faure']);

export const AsoHeaderPropsSchema = z.object({
  width: z.literal(3840),
  height: z.literal(1646),
  variant: GraphicVariantEnum.optional(),
  brandName: z.string().min(1).default('Brand'),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  brandColor: z.string().regex(HexColorRegex),
  appIconUrl: z.string().min(1).optional(),
  phoneScreenUrls: z.array(z.string().min(1)).length(3).optional(),
  phoneLabels: z.array(z.string().min(1)).length(3).optional(),
  featureBadges: z.array(z.string().min(1)).min(1),
  heroMockupUrl: z.string().min(1).optional(),
  badgeUrls: z
    .object({
      appStore: z.string().min(1),
      googlePlay: z.string().min(1),
    })
    .optional(),
});

export const CarouselSlideBaseSchema = z.object({
  id: z.string().min(1),
  variant: GraphicVariantEnum.optional(),
  brandName: z.string().min(1).default('Brand'),
  badge: z.string().optional(),
  headline: z.string().min(1),
  subheadline: z.string().optional(),
});

export const CarouselCoverSlideSchema = CarouselSlideBaseSchema.extend({
  type: z.literal('cover'),
  partLabel: z.string().optional(),
  scriptAccent: z.string().optional(),
  heroImageUrl: z.string().min(1),
  ctaText: z.string().min(1),
});

export const CarouselOutfitSlideSchema = CarouselSlideBaseSchema.extend({
  type: z.literal('outfit'),
  outfitIndex: z.number().int().min(1).max(4),
  outfitName: z.string().min(1),
  beforeImageUrl: z.string().min(1),
  afterImageUrl: z.string().min(1),
  promptSnippet: z.string().min(1),
});

export const CarouselOutroSlideSchema = CarouselSlideBaseSchema.extend({
  type: z.literal('outro'),
  tagline: z.string().min(1),
  ctaHeadline: z.string().min(1),
  previewThumbnails: z.array(z.string().min(1)).max(4).optional(),
  appStoreBadgeUrl: z.string().min(1).optional(),
  googlePlayBadgeUrl: z.string().min(1).optional(),
  brandLogoUrl: z.string().min(1),
});

export const CarouselSlideSchema = z.discriminatedUnion('type', [
  CarouselCoverSlideSchema,
  CarouselOutfitSlideSchema,
  CarouselOutroSlideSchema,
]);

export const InstagramCarouselPropsSchema = z.object({
  width: z.literal(1080),
  height: z.literal(1350),
  slides: z.array(CarouselSlideSchema).length(6, 'Carousel must contain exactly 6 slides'),
});

export type AsoHeaderProps = z.infer<typeof AsoHeaderPropsSchema>;
export type CarouselSlide = z.infer<typeof CarouselSlideSchema>;
export type InstagramCarouselProps = z.infer<typeof InstagramCarouselPropsSchema>;
