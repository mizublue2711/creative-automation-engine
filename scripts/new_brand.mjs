#!/usr/bin/env node
/**
 * Multi-brand workspace scaffolder.
 * Usage: npm run new-brand -- --name=<brand_id> [--brand-name="Display Name"] [--color=#5322FF] [--theme=none] [--force]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const opts = {
    name: '',
    brandName: '',
    color: '#5322FF',
    theme: 'none',
    force: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--name=')) {
      opts.name = arg.slice('--name='.length).trim();
    } else if (arg === '--name' && argv[i + 1]) {
      opts.name = argv[++i].trim();
    } else if (arg.startsWith('--brand-name=')) {
      opts.brandName = arg.slice('--brand-name='.length).trim();
    } else if (arg === '--brand-name' && argv[i + 1]) {
      opts.brandName = argv[++i].trim();
    } else if (arg.startsWith('--color=')) {
      opts.color = arg.slice('--color='.length).trim();
    } else if (arg === '--color' && argv[i + 1]) {
      opts.color = argv[++i].trim();
    } else if (arg.startsWith('--theme=')) {
      opts.theme = arg.slice('--theme='.length).trim();
    } else if (arg === '--theme' && argv[i + 1]) {
      opts.theme = argv[++i].trim();
    } else if (arg === '--force') {
      opts.force = true;
    }
  }
  return opts;
}

function toDisplayName(brandId) {
  return brandId
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf-8');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const brandId = opts.name;

  if (!brandId || !/^[a-z0-9][a-z0-9_-]*$/.test(brandId)) {
    console.error('❌ [new-brand] FAIL | Missing or invalid --name=<brand_id> (lowercase alphanumeric, _ or -)');
    process.exit(1);
  }

  if (!/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(opts.color)) {
    console.error(`❌ [new-brand] FAIL | Invalid --color="${opts.color}" (expected #RGB or #RRGGBB)`);
    process.exit(1);
  }

  const validThemes = new Set(['none', 'christmas', 'lunar_new_year', 'editorial']);
  if (!validThemes.has(opts.theme)) {
    console.error(`❌ [new-brand] FAIL | Invalid --theme="${opts.theme}" (expected none|christmas|lunar_new_year|editorial)`);
    process.exit(1);
  }

  const brandDir = path.join(ROOT, 'brands', brandId);
  const configsDir = path.join(brandDir, 'configs');
  const assetsDir = path.join(brandDir, 'assets');
  const outDir = path.join(ROOT, 'out', brandId);

  if (fs.existsSync(brandDir) && !opts.force) {
    console.error(`❌ [new-brand] FAIL | Brand workspace already exists: brands/${brandId} (use --force to overwrite)`);
    process.exit(1);
  }

  const brandName = opts.brandName || toDisplayName(brandId);

  fs.mkdirSync(configsDir, { recursive: true });
  fs.mkdirSync(assetsDir, { recursive: true });
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(assetsDir, '.gitkeep'), '', 'utf-8');

  writeJson(path.join(brandDir, 'brand.json'), {
    brandId,
    brandName,
    brandColor: opts.color,
    seasonalTheme: opts.theme,
    r2Prefix: `brands/${brandId}/`,
  });

  writeJson(path.join(brandDir, 'brand_rules.json'), {
    brandName,
    forbiddenPhrases: [],
    requireIsolatedGarments: false,
    characterRefLocks: [],
    scriptFilesToScan: [],
  });

  writeJson(path.join(configsDir, 'video_master.json'), {
    id: `${brandId}-master-9x16`,
    brandName,
    seasonalTheme: opts.theme,
    aspectRatio: '9:16',
    fps: 30,
    durationInFrames: 690,
    brandColor: opts.color,
    subtitles: [
      {
        startFrame: 0,
        endFrame: 90,
        text: `${brandName} creative automation`,
      },
    ],
    hook: {
      type: 'ugc_talking',
      emmaHookVideoUrl: `brands/${brandId}/assets/hook.mp4`,
      averyEnterVideoUrl: `brands/${brandId}/assets/enter.mp4`,
      cutFrame: 68,
      alertCard: {
        title: `${brandName} Alert`,
        message: 'Replace with campaign hook message',
        metricValue: '100%',
        badgeText: 'NEW',
      },
      marqueeText: brandName.toUpperCase(),
      audioUrl: `brands/${brandId}/assets/vo_hook.mp3`,
      plateMuted: true,
    },
    workflow: {
      bedroomSnapVideoUrl: `brands/${brandId}/assets/snap.mp4`,
      tapLogoVideoUrl: `brands/${brandId}/assets/tap.mp4`,
      cutFrame: 64,
      shutterFlashFrame: 42,
      tapButtonLabel: 'TRY NOW',
      selectedTemplateName: `${brandName} Preset`,
      tapImpactFrame: 22,
      tapNormX: 0.5,
      tapNormY: 0.5,
      zoomStartFrame: 90,
      plateMuted: true,
    },
    lookbook: {
      observingCanvasVideoUrl: `brands/${brandId}/assets/canvas.mp4`,
      baseSnapshotUrl: `brands/${brandId}/assets/snapshot.png`,
      acceptButtonLabel: 'ACCEPT',
      bodyType: 'standard',
      items: [
        {
          outfitName: 'Look 1',
          plateUrl: `brands/${brandId}/assets/look_1.png`,
          poseDescription: 'Front pose',
          subtitleText: 'Look 1',
        },
        {
          outfitName: 'Look 2',
          plateUrl: `brands/${brandId}/assets/look_2.png`,
          poseDescription: 'Side pose',
          subtitleText: 'Look 2',
        },
        {
          outfitName: 'Look 3',
          plateUrl: `brands/${brandId}/assets/look_3.png`,
          poseDescription: 'Walk pose',
          subtitleText: 'Look 3',
        },
        {
          outfitName: 'Look 4',
          plateUrl: `brands/${brandId}/assets/look_4.png`,
          poseDescription: 'Hero pose',
          subtitleText: 'Look 4',
        },
      ],
      plateMuted: true,
    },
    outro: {
      dinerVideoUrl: `brands/${brandId}/assets/outro.mp4`,
      appName: brandName,
      tagline: 'AI STUDIO',
      seasonalTheme: opts.theme,
      appIconUrl: `brands/${brandId}/assets/icon.png`,
      overlayOpacity: 0.8,
      overlayStartFrame: 24,
      brandColor: opts.color,
      plateMuted: true,
    },
  });

  writeJson(path.join(configsDir, 'aso_header.json'), {
    width: 3840,
    height: 1646,
    variant: 'editorial',
    brandName,
    title: `${brandName} Studio`,
    subtitle: 'Deterministic Multi-Ratio Ad & Graphic Pipeline',
    brandColor: opts.color,
    phoneLabels: ['Feature 1', brandName, 'Feature 3'],
    featureBadges: ['AI Video', 'AI Lighting', 'Batch Export'],
  });

  writeJson(path.join(configsDir, 'ig_carousel.json'), {
    width: 1080,
    height: 1350,
    slides: [
      {
        id: 'slide-1',
        type: 'cover',
        brandName,
        headline: `${brandName} Collection`,
        heroImageUrl: `brands/${brandId}/assets/cover.png`,
        ctaText: 'Swipe',
      },
      {
        id: 'slide-2',
        type: 'outfit',
        brandName,
        outfitIndex: 1,
        headline: 'Look 1',
        outfitName: 'Look 1',
        beforeImageUrl: `brands/${brandId}/assets/before.png`,
        afterImageUrl: `brands/${brandId}/assets/after_1.png`,
        promptSnippet: 'Editorial look 1',
      },
      {
        id: 'slide-3',
        type: 'outfit',
        brandName,
        outfitIndex: 2,
        headline: 'Look 2',
        outfitName: 'Look 2',
        beforeImageUrl: `brands/${brandId}/assets/before.png`,
        afterImageUrl: `brands/${brandId}/assets/after_2.png`,
        promptSnippet: 'Editorial look 2',
      },
      {
        id: 'slide-4',
        type: 'outfit',
        brandName,
        outfitIndex: 3,
        headline: 'Look 3',
        outfitName: 'Look 3',
        beforeImageUrl: `brands/${brandId}/assets/before.png`,
        afterImageUrl: `brands/${brandId}/assets/after_3.png`,
        promptSnippet: 'Editorial look 3',
      },
      {
        id: 'slide-5',
        type: 'outfit',
        brandName,
        outfitIndex: 4,
        headline: 'Look 4',
        outfitName: 'Look 4',
        beforeImageUrl: `brands/${brandId}/assets/before.png`,
        afterImageUrl: `brands/${brandId}/assets/after_4.png`,
        promptSnippet: 'Editorial look 4',
      },
      {
        id: 'slide-6',
        type: 'outro',
        brandName,
        headline: 'Try Now',
        tagline: 'AI STUDIO',
        ctaHeadline: `Explore ${brandName}`,
        brandLogoUrl: `brands/${brandId}/assets/logo.png`,
      },
    ],
  });

  writeJson(path.join(configsDir, 'storyboard.json'), {
    specs: {
      brandId,
      brandName,
      aspectRatio: '9:16',
      fps: 30,
      durationInFrames: 690,
    },
    characters: {},
    acts: [
      {
        actId: 'act_1_hook',
        shots: [],
      },
      {
        actId: 'act_2_workflow',
        shots: [],
      },
      {
        actId: 'act_3_lookbook',
        shots: [],
      },
      {
        actId: 'act_4_outro',
        shots: [],
      },
    ],
  });

  writeJson(path.join(outDir, 'state.json'), {
    brandId,
    brandName,
    createdAt: new Date().toISOString(),
    phases: {
      phase_1_validation: { status: 'PENDING' },
      phase_2_asset_ingestion: { status: 'PENDING', milestones: {} },
      phase_3_render: { status: 'PENDING' },
    },
  });

  console.log(`[new-brand] OK | ${brandId} (${brandName}) | brands/${brandId}/ & out/${brandId}/state.json`);
}

main();
