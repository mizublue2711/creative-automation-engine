import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { z } from 'zod';
import { VideoPropsSchema } from '../configs/schemas/VideoProps.schema';
import { AsoHeaderPropsSchema, InstagramCarouselPropsSchema } from '../configs/schemas/GraphicProps.schema';

const BrandRulesSchema = z.object({
  brandName: z.string().min(1).optional(),
  forbiddenPhrases: z.array(z.string().min(1)).default([]),
  forbiddenCharacterRegex: z.string().min(1).optional(),
  forbiddenCharacterMessage: z.string().min(1).optional(),
  forbiddenGarmentRefRegex: z.string().min(1).optional(),
  requireIsolatedGarments: z.boolean().default(false),
  characterRefLocks: z
    .array(
      z.object({
        characterKey: z.string().min(1),
        mentionRegex: z.string().min(1),
        requiredRef: z.string().min(1),
        requireWardrobeRule: z.boolean().default(true),
      })
    )
    .default([]),
  scriptFilesToScan: z.array(z.string().min(1)).default([]),
});

type BrandRules = z.infer<typeof BrandRulesSchema>;

const rootDir = path.resolve(__dirname, '..');
const publicDir = path.join(rootDir, 'public');

interface CliOptions {
  targetDirs: string[];
  brandRulesPath?: string;
  strictMedia: boolean;
  skipMedia: boolean;
}

function parseCliArgs(argv: string[]): CliOptions {
  const positionalDirs: string[] = [];
  let brandRulesPath: string | undefined;
  let brandId: string | undefined;
  let strictMedia = false;
  let skipMedia = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--brand-rules' && argv[i + 1]) {
      brandRulesPath = argv[++i];
    } else if (arg === '--brand' && argv[i + 1]) {
      brandId = argv[++i];
    } else if (arg.startsWith('--brand=')) {
      brandId = arg.slice('--brand='.length);
    } else if (arg === '--dir' && argv[i + 1]) {
      positionalDirs.push(argv[++i]);
    } else if (arg === '--strict-media') {
      strictMedia = true;
    } else if (arg === '--skip-media') {
      skipMedia = true;
    } else if (!arg.startsWith('-')) {
      positionalDirs.push(arg);
    }
  }

  let targetDirs: string[] = [];
  if (brandId) {
    targetDirs.push(path.join(rootDir, 'brands', brandId, 'configs'));
    if (!brandRulesPath) {
      const candidate = path.join(rootDir, 'brands', brandId, 'brand_rules.json');
      if (fs.existsSync(candidate)) {
        brandRulesPath = candidate;
      }
    }
  } else if (positionalDirs.length > 0) {
    targetDirs = positionalDirs.map((d) => (path.isAbsolute(d) ? d : path.resolve(rootDir, d)));
  } else {
    const defaultVideos = path.join(rootDir, 'configs/videos');
    const defaultGraphics = path.join(rootDir, 'configs/graphics');
    if (fs.existsSync(defaultVideos)) targetDirs.push(defaultVideos);
    if (fs.existsSync(defaultGraphics)) targetDirs.push(defaultGraphics);
    const examplesDir = path.join(rootDir, 'configs/examples');
    if (fs.existsSync(examplesDir)) targetDirs.push(examplesDir);

    const brandsRoot = path.join(rootDir, 'brands');
    if (fs.existsSync(brandsRoot)) {
      for (const entry of fs.readdirSync(brandsRoot, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          const brandConfigs = path.join(brandsRoot, entry.name, 'configs');
          if (fs.existsSync(brandConfigs)) {
            targetDirs.push(brandConfigs);
          }
        }
      }
    }
  }

  return { targetDirs, brandRulesPath, strictMedia, skipMedia };
}

function loadBrandRules(opts: CliOptions): { rules: BrandRules | null; sourcePath: string | null } {
  const candidates: string[] = [];
  if (opts.brandRulesPath) {
    candidates.push(
      path.isAbsolute(opts.brandRulesPath) ? opts.brandRulesPath : path.resolve(rootDir, opts.brandRulesPath)
    );
  } else {
    for (const dir of opts.targetDirs) {
      candidates.push(path.join(dir, 'brand_rules.json'));
    }
    candidates.push(path.join(rootDir, 'configs/brand_rules.json'));
  }

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const raw = JSON.parse(fs.readFileSync(candidate, 'utf-8'));
      const parsed = BrandRulesSchema.parse(raw);
      return { rules: parsed, sourcePath: path.relative(rootDir, candidate) };
    }
  }

  if (opts.brandRulesPath) {
    throw new Error(`Brand rules file not found: ${opts.brandRulesPath}`);
  }
  return { rules: null, sourcePath: null };
}

function findForbiddenPhrase(text: string, phrases: string[]): string | null {
  if (phrases.length === 0) return null;
  const normalized = text.replace(/\s+/g, ' ').toLowerCase();
  for (const phrase of phrases) {
    if (normalized.includes(phrase.toLowerCase())) {
      return phrase;
    }
  }
  return null;
}

function resolvePublicAssetPath(assetPath: string): string {
  const normalized = assetPath.replace(/^\/+/, '');
  if (normalized.startsWith('public/')) {
    return path.join(rootDir, normalized);
  }
  return path.join(publicDir, normalized);
}

function collectMediaUrls(node: unknown, out: Set<string>): void {
  if (typeof node === 'string') {
    if (/\.(mp4|mp3)$/i.test(node.trim())) {
      out.add(node.trim());
    }
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectMediaUrls(item, out);
    }
    return;
  }
  if (node && typeof node === 'object') {
    for (const val of Object.values(node as Record<string, unknown>)) {
      collectMediaUrls(val, out);
    }
  }
}

function probeMediaAudioStream(relPath: string): string | null {
  const absPath = resolvePublicAssetPath(relPath);
  if (!fs.existsSync(absPath)) {
    return `Missing media file: ${relPath} (${absPath})`;
  }
  const stat = fs.statSync(absPath);
  if (!stat.isFile() || stat.size === 0) {
    return `Empty media file (0 bytes): ${relPath}`;
  }
  try {
    const raw = execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-select_streams',
        'a:0',
        '-show_entries',
        'stream=codec_type,codec_name,duration',
        '-of',
        'json',
        absPath,
      ],
      { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }
    );
    const parsed = JSON.parse(raw);
    const streams: any[] = Array.isArray(parsed?.streams) ? parsed.streams : [];
    if (streams.length === 0 || streams[0]?.codec_type !== 'audio') {
      return `No valid audio stream detected via ffprobe: ${relPath}`;
    }
    return null;
  } catch (err: any) {
    return `ffprobe failed for ${relPath}: ${err?.message || String(err)}`;
  }
}

function runVideoMediaChecks(rawData: any): string[] {
  const issues: string[] = [];
  const mediaUrls = new Set<string>();
  collectMediaUrls(rawData, mediaUrls);
  for (const mediaUrl of mediaUrls) {
    const mediaErr = probeMediaAudioStream(mediaUrl);
    if (mediaErr) {
      issues.push(mediaErr);
    }
  }
  return issues;
}

function validateBrandRulesOnVideo(file: string, rawText: string, rawData: any, rules: BrandRules): void {
  const issues: string[] = [];

  const forbidden = findForbiddenPhrase(rawText, rules.forbiddenPhrases);
  if (forbidden) {
    issues.push(`Forbidden phrase "${forbidden}" found in ${file}`);
  }

  if (rules.forbiddenCharacterRegex) {
    const charRe = new RegExp(rules.forbiddenCharacterRegex, 'i');
    if (charRe.test(rawText)) {
      issues.push(rules.forbiddenCharacterMessage || `Forbidden character pattern matched in ${file}`);
    }
  }

  if (rules.requireIsolatedGarments || rules.forbiddenGarmentRefRegex) {
    const garmentRe = rules.forbiddenGarmentRefRegex ? new RegExp(rules.forbiddenGarmentRefRegex, 'i') : null;
    const items: any[] = Array.isArray(rawData?.lookbook?.items) ? rawData.lookbook.items : [];
    items.forEach((item, idx) => {
      const garment: unknown = item?.garmentUrl ?? item?.garmentRef;
      const label = item?.outfitName || `index ${idx}`;
      if (rules.requireIsolatedGarments && (typeof garment !== 'string' || garment.trim().length === 0)) {
        issues.push(`Lookbook item #${idx + 1} ("${label}") is missing garmentUrl/garmentRef in ${file}`);
      } else if (garmentRe && typeof garment === 'string' && garmentRe.test(garment)) {
        issues.push(`Lookbook item #${idx + 1} ("${label}") garmentRef "${garment}" violates brand garment rule in ${file}`);
      }
    });
  }

  if (issues.length > 0) {
    throw new Error(issues.join('\n  - '));
  }
}

function validateBrandRulesOnStoryboard(file: string, rawText: string, rawData: any, rules: BrandRules): void {
  const issues: string[] = [];

  const forbidden = findForbiddenPhrase(rawText, rules.forbiddenPhrases);
  if (forbidden) {
    issues.push(`Forbidden phrase "${forbidden}" found in ${file}`);
  }

  if (rules.forbiddenCharacterRegex) {
    const charRe = new RegExp(rules.forbiddenCharacterRegex, 'i');
    if (charRe.test(rawText)) {
      issues.push(rules.forbiddenCharacterMessage || `Forbidden character pattern matched in ${file}`);
    }
  }

  for (const lock of rules.characterRefLocks) {
    if (lock.requireWardrobeRule) {
      const wardrobeRule: unknown = rawData?.characters?.[lock.characterKey]?.wardrobeRule;
      if (typeof wardrobeRule !== 'string' || wardrobeRule.trim().length === 0) {
        issues.push(`Missing characters.${lock.characterKey}.wardrobeRule in ${file}`);
      } else {
        const wardrobeForbidden = findForbiddenPhrase(wardrobeRule, rules.forbiddenPhrases);
        if (wardrobeForbidden) {
          issues.push(`Forbidden phrase "${wardrobeForbidden}" in characters.${lock.characterKey}.wardrobeRule (${file})`);
        }
      }
    }
  }

  const garmentRe = rules.forbiddenGarmentRefRegex ? new RegExp(rules.forbiddenGarmentRefRegex, 'i') : null;
  for (const act of rawData.acts) {
    const entries: any[] = [...(act.shots || [])];
    if (act.backgroundPlate) entries.push(act.backgroundPlate);
    if (Array.isArray(act.backgroundPlates)) entries.push(...act.backgroundPlates);

    for (const entry of entries) {
      const imgPrompt = entry.imagePrompt || '';
      const vidPrompt = entry.videoPrompt || '';
      for (const lock of rules.characterRefLocks) {
        const mentionRe = new RegExp(lock.mentionRegex, 'i');
        if (mentionRe.test(imgPrompt) || mentionRe.test(vidPrompt)) {
          const refs: string[] = Array.isArray(entry.refs) ? entry.refs : [];
          if (!refs.includes(lock.requiredRef)) {
            issues.push(
              `Shot "${entry.shotId || 'unknown'}" mentions ${lock.characterKey} but is missing "${lock.requiredRef}" in refs[]`
            );
          }
          const vidForbidden = findForbiddenPhrase(vidPrompt, rules.forbiddenPhrases);
          if (vidForbidden) {
            issues.push(`Shot "${entry.shotId || 'unknown'}" videoPrompt contains forbidden phrase "${vidForbidden}"`);
          }
        }
      }
    }

    if ((rules.requireIsolatedGarments || garmentRe) && Array.isArray(act?.stillsPipeline?.swaps)) {
      act.stillsPipeline.swaps.forEach((swap: any, idx: number) => {
        const garment: unknown = swap?.garmentRef ?? swap?.garmentUrl;
        const label = swap?.outfitName || `cycleIndex ${swap?.cycleIndex ?? idx}`;
        if (rules.requireIsolatedGarments && (typeof garment !== 'string' || garment.trim().length === 0)) {
          issues.push(`stillsPipeline.swaps[${idx}] ("${label}") is missing garmentRef/garmentUrl in ${file}`);
        } else if (garmentRe && typeof garment === 'string' && garmentRe.test(garment)) {
          issues.push(`stillsPipeline.swaps[${idx}] ("${label}") garmentRef "${garment}" violates brand garment rule in ${file}`);
        }
      });
    }
  }

  if (issues.length > 0) {
    throw new Error(issues.join('\n  - '));
  }
}

function classifyConfig(file: string, rawData: any): 'storyboard' | 'ig_carousel' | 'aso_header' | 'video' {
  if (file.startsWith('storyboard_') || (rawData?.specs && Array.isArray(rawData?.acts))) {
    return 'storyboard';
  }
  if (file.includes('ig_carousel') || Array.isArray(rawData?.slides)) {
    return 'ig_carousel';
  }
  if (file.includes('aso_header') || (rawData?.width === 3840 && rawData?.height === 1646)) {
    return 'aso_header';
  }
  return 'video';
}

function main(): void {
  const opts = parseCliArgs(process.argv.slice(2));
  const hasPublicDir = fs.existsSync(publicDir);
  const runMediaProbe = !opts.skipMedia && (hasPublicDir || opts.strictMedia);
  let errorCount = 0;

  console.log('🔍 [SSOT VALIDATION] Auditing configuration JSON contracts...');
  const { rules, sourcePath } = loadBrandRules(opts);
  if (rules && sourcePath) {
    console.log(`🏷️  [BRAND RULES]: Loaded ${sourcePath}${rules.brandName ? ` (${rules.brandName})` : ''}`);
  } else {
    console.log('🏷️  [BRAND RULES]: None provided (universal schema + media checks only)');
  }

  for (const dir of opts.targetDirs) {
    if (!fs.existsSync(dir)) {
      console.error(`❌ [DIR MISSING]: ${path.relative(rootDir, dir)}`);
      errorCount++;
      continue;
    }

    const jsonFiles = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.json') && f !== 'brand_rules.json')
      .sort();

    for (const file of jsonFiles) {
      const filePath = path.join(dir, file);
      const relLabel = path.relative(rootDir, filePath);
      try {
        const rawText = fs.readFileSync(filePath, 'utf-8');
        const rawData = JSON.parse(rawText);
        const kind = classifyConfig(file, rawData);

        if (kind === 'storyboard') {
          if (!rawData.specs || !Array.isArray(rawData.acts)) {
            throw new Error('Storyboard blueprint must include specs and acts[]');
          }
          if (rules) {
            validateBrandRulesOnStoryboard(file, rawText, rawData, rules);
          }
          console.log(`✅ [STORYBOARD PASS]: ${relLabel}`);
        } else if (kind === 'aso_header') {
          AsoHeaderPropsSchema.parse(rawData);
          console.log(`✅ [ASO HEADER PASS]: ${relLabel}`);
        } else if (kind === 'ig_carousel') {
          InstagramCarouselPropsSchema.parse(rawData);
          console.log(`✅ [IG CAROUSEL PASS]: ${relLabel}`);
        } else {
          VideoPropsSchema.parse(rawData);
          if (runMediaProbe) {
            const mediaIssues = runVideoMediaChecks(rawData);
            if (mediaIssues.length > 0) {
              throw new Error(mediaIssues.join('\n  - '));
            }
          }
          if (rules) {
            validateBrandRulesOnVideo(file, rawText, rawData, rules);
          }
          const mediaNote = runMediaProbe ? '' : ' (media check skipped: no public/ dir)';
          console.log(`✅ [VIDEO CONFIG PASS]: ${relLabel}${mediaNote}`);
        }
      } catch (err: any) {
        console.error(`❌ [CONFIG FAIL]: ${relLabel}`);
        console.error(err?.errors || `  - ${err?.message || String(err)}`);
        errorCount++;
      }
    }
  }

  if (rules && rules.scriptFilesToScan.length > 0 && rules.forbiddenPhrases.length > 0) {
    for (const relScript of rules.scriptFilesToScan) {
      const absScript = path.resolve(rootDir, relScript);
      try {
        if (!fs.existsSync(absScript)) {
          throw new Error(`Script file not found: ${relScript}`);
        }
        const scriptText = fs.readFileSync(absScript, 'utf-8');
        const forbidden = findForbiddenPhrase(scriptText, rules.forbiddenPhrases);
        if (forbidden) {
          throw new Error(`Forbidden phrase "${forbidden}" found in ${relScript}`);
        }
        console.log(`✅ [SCRIPT GUARDRAILS PASS]: ${relScript}`);
      } catch (err: any) {
        console.error(`❌ [SCRIPT GUARDRAILS FAIL]: ${relScript}`);
        console.error(`  - ${err?.message || String(err)}`);
        errorCount++;
      }
    }
  }

  console.log('----------------------------------------');
  if (errorCount > 0) {
    console.error(`💥 FAIL-FAST: Detected ${errorCount} contract violation(s). Build aborted.`);
    process.exit(1);
  }
  console.log('🛡️ ALL DATA CONTRACTS VERIFIED (PASS-0 SSOT)');
  process.exit(0);
}

main();
