#!/usr/bin/env node
/**
 * layout_qa_probe.mjs
 * Gate 2 — Automated Multi-Ratio Live DOM Audit for MagicSwap MasterCommercial.
 * Supports --ratio=9:16|4:5|1:1|all and enforces:
 *   - Safe-zone clamping & pairwise non-overlap
 *   - Minimum readable mobile font sizes (subtitle, UI badges/labels/cards, outfit title)
 *   - Actor face exclusion zones (zero face occlusion by simulator-screen / popup-alert)
 *   - Act 3 Lookbook continuity (original-snapshot, mannequin-stage, swap-result + baseSnapshotUrl lock)
 */

import path from 'node:path';
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { openBrowser, selectComposition } from '@remotion/renderer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const SAFE_ZONES = {
  '9:16': { width: 1080, height: 1920, x: 80, y: 140, w: 880, h: 1440 },
  '4:5': { width: 1080, height: 1350, x: 70, y: 70, w: 940, h: 1160 },
  '1:1': { width: 1080, height: 1080, x: 60, y: 60, w: 960, h: 960 },
};

const ALL_TARGETS = [
  { id: 'MasterCommercial-9x16', ratio: '9:16' },
  { id: 'MasterCommercial-4x5', ratio: '4:5' },
  { id: 'MasterCommercial-1x1', ratio: '1:1' },
];

const SUBTITLE_MIN_FONT = {
  '9:16': 38,
  '4:5': 34,
  '1:1': 30,
};

const MIN_UI_FONT_PX = 18;
const MIN_OUTFIT_TITLE_FONT_PX = 24;

// Key frames across all 4 Acts (including all 4 Act 3 Lookbook swap cycles)
const PROBE_FRAMES = [35, 105, 180, 285, 350, 405, 465, 525, 585, 665];
const ACT3_CONTINUITY_FRAMES = new Set([405, 465, 525, 585]);

const TOLERANCE_PX = 2;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
};

function parseRatioArg(argv) {
  let ratio = 'all';
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--ratio=')) {
      ratio = arg.slice('--ratio='.length).trim();
    } else if (arg === '--ratio' && argv[i + 1]) {
      ratio = argv[i + 1].trim();
      i++;
    }
  }
  const valid = new Set(['9:16', '4:5', '1:1', 'all']);
  if (!valid.has(ratio)) {
    console.error(`❌ Invalid --ratio="${ratio}". Expected one of: 9:16, 4:5, 1:1, all.`);
    process.exit(1);
  }
  return ratio;
}

function getFaceExclusionZones(ratio, sz) {
  if (ratio === '9:16') {
    return [
      {
        name: 'top-38%-face-zone',
        left: sz.x,
        top: sz.y,
        right: sz.x + sz.w,
        bottom: Math.round(sz.y + sz.h * 0.38),
      },
    ];
  }
  if (ratio === '4:5') {
    return [
      {
        name: 'top-28%-face-zone',
        left: sz.x,
        top: sz.y,
        right: sz.x + sz.w,
        bottom: Math.round(sz.y + sz.h * 0.28),
      },
    ];
  }
  // 1:1: top 35% of safeRect unobstructed for Emma/Avery's faces
  return [
    {
      name: 'top-35%-face-zone',
      left: sz.x,
      top: sz.y,
      right: sz.x + sz.w,
      bottom: Math.round(sz.y + sz.h * 0.35),
    },
  ];
}

function startStaticServer(dir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let relPath = decodeURIComponent(reqUrl.pathname);
      if (relPath === '/' || relPath === '') relPath = '/index.html';
      const filePath = path.join(dir, relPath);
      if (!filePath.startsWith(dir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({ server, port: address.port });
    });
  });
}

function boxesOverlap(a, b) {
  const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return overlapX > TOLERANCE_PX && overlapY > TOLERANCE_PX;
}

async function main() {
  const requestedRatio = parseRatioArg(process.argv.slice(2));
  const targets =
    requestedRatio === 'all'
      ? ALL_TARGETS
      : ALL_TARGETS.filter((t) => t.ratio === requestedRatio);

  console.log(
    `🔎 [GATE 2 · LAYOUT QA PROBE] Ratio=${requestedRatio} | Bundling Remotion project...`
  );
  const bundleLocation = await bundle({
    entryPoint: path.join(ROOT_DIR, 'src/index.ts'),
    publicDir: path.join(ROOT_DIR, 'public'),
  });

  const { server, port } = await startStaticServer(bundleLocation);
  const baseUrl = `http://127.0.0.1:${port}/index.html`;
  const browser = await openBrowser('chrome', {
    chromiumOptions: {
      gl: 'angle',
      disableWebSecurity: true,
      ignoreCertificateErrors: true,
    },
  });

  let failures = 0;
  let totalChecks = 0;

  try {
    const page = await browser.newPage({
      logLevel: 'error',
      indent: false,
      pageIndex: 0,
    });
    page.sourceMapGetter = () => null;

    for (const target of targets) {
      const sz = SAFE_ZONES[target.ratio];
      const faceZones = getFaceExclusionZones(target.ratio, sz);
      const minSubtitlePx = SUBTITLE_MIN_FONT[target.ratio];

      const composition = await selectComposition({
        serveUrl: bundleLocation,
        id: target.id,
        puppeteerInstance: browser,
      });

      const baseSnapshotUrl = composition.props?.lookbook?.baseSnapshotUrl || '';
      const outfitNames = (composition.props?.lookbook?.items || [])
        .map((item) => (typeof item?.outfitName === 'string' ? item.outfitName.trim() : ''))
        .filter(Boolean);

      await page.setViewport({ width: sz.width, height: sz.height, deviceScaleFactor: 1 });
      await page.goto({ url: baseUrl, timeout: 30000 });

      await page.evaluate(
        (comp) => {
          window.remotion_setBundleMode({
            type: 'composition',
            compositionName: comp.id,
            serializedResolvedPropsWithSchema: JSON.stringify(comp.props),
            compositionDurationInFrames: comp.durationInFrames,
            compositionFps: comp.fps,
            compositionHeight: comp.height,
            compositionWidth: comp.width,
          });
        },
        {
          id: composition.id,
          props: composition.props,
          durationInFrames: composition.durationInFrames,
          fps: composition.fps,
          height: composition.height,
          width: composition.width,
        }
      );

      await new Promise((r) => setTimeout(r, 450));

      console.log(
        `\n📐 Probing ${target.id} (${target.ratio} · ${sz.width}x${sz.height}) | SafeZone: (${sz.x},${sz.y})->(${sz.x + sz.w},${sz.y + sz.h}) | MinSub=${minSubtitlePx}px`
      );

      for (const frame of PROBE_FRAMES) {
        totalChecks++;
        await page.evaluate(
          ({ f, id }) => {
            window.remotion_setFrame(f, id);
          },
          { f: frame, id: target.id }
        );

        await new Promise((r) => setTimeout(r, 250));

        const probeData = await page.evaluate(
          ({ expectedOutfitNames, checkContinuity }) => {
            const isVisibleEl = (el) => {
              if (!el) return false;
              const rect = el.getBoundingClientRect();
              const style = window.getComputedStyle(el);
              return (
                rect.width > 0 &&
                rect.height > 0 &&
                parseFloat(style.opacity || '1') > 0.05 &&
                style.visibility !== 'hidden' &&
                style.display !== 'none'
              );
            };

            const collectVisibleTextMetrics = (rootEl) => {
              const metrics = [];
              const seen = new Set();
              const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
              let node;
              while ((node = walker.nextNode())) {
                const text = (node.nodeValue || '').trim();
                if (!text) continue;
                const el = node.parentElement;
                if (!el || seen.has(el) || !isVisibleEl(el)) continue;
                seen.add(el);
                const style = window.getComputedStyle(el);
                const fontSize = parseFloat(style.fontSize || '0');
                metrics.push({
                  text: (el.textContent || text).trim().slice(0, 60),
                  fontSize,
                  isOutfitTitle:
                    Boolean(el.closest('[data-qa-box="outfit-title"]')) ||
                    expectedOutfitNames.includes((el.textContent || '').trim()),
                });
              }
              return metrics;
            };

            const nodes = Array.from(document.querySelectorAll('[data-qa-box]'));
            const boxes = nodes
              .map((el) => {
                const rect = el.getBoundingClientRect();
                const id = el.getAttribute('data-qa-box') || 'unknown';
                const style = window.getComputedStyle(el);
                const parentQa =
                  el.parentElement?.closest('[data-qa-box]')?.getAttribute('data-qa-box') || null;
                const overflowX =
                  el.scrollWidth > el.clientWidth + 2 && style.overflowX !== 'hidden';
                return {
                  id,
                  parentQa,
                  left: Math.round(rect.left),
                  top: Math.round(rect.top),
                  right: Math.round(rect.right),
                  bottom: Math.round(rect.bottom),
                  width: Math.round(rect.width),
                  height: Math.round(rect.height),
                  opacity: parseFloat(style.opacity || '1'),
                  overflowX,
                };
              })
              .filter((b) => b.width > 0 && b.height > 0 && b.opacity > 0.05);

            // Subtitle font audit
            let subtitleFont = null;
            const subEl = document.querySelector('[data-qa-box="dynamic-subtitle"]');
            if (subEl && isVisibleEl(subEl)) {
              const subMetrics = collectVisibleTextMetrics(subEl);
              if (subMetrics.length > 0) {
                subtitleFont = Math.min(...subMetrics.map((m) => m.fontSize));
              } else {
                subtitleFont = parseFloat(window.getComputedStyle(subEl).fontSize || '0');
              }
            }

            // UI container font audit (PopupAlertCard, MarqueeTicker, simulator-screen)
            const uiContainers = ['popup-alert', 'marquee-ticker', 'simulator-screen'];
            const uiTextMetrics = [];
            for (const cid of uiContainers) {
              const cEl = document.querySelector(`[data-qa-box="${cid}"]`);
              if (cEl && isVisibleEl(cEl)) {
                const items = collectVisibleTextMetrics(cEl);
                for (const item of items) {
                  uiTextMetrics.push({ container: cid, ...item });
                }
              }
            }

            // Act 3 Lookbook continuity audit
            let continuity = null;
            if (checkContinuity) {
              const simEl = document.querySelector('[data-qa-box="simulator-screen"]');
              if (!simEl || !isVisibleEl(simEl)) {
                continuity = { hasSimulator: false };
              } else {
                const origEl = simEl.querySelector('[data-qa-box="original-snapshot"]');
                const mannEl = simEl.querySelector('[data-qa-box="mannequin-stage"]');
                const swapEl = simEl.querySelector('[data-qa-box="swap-result"]');
                let origImgSrc = null;
                if (origEl) {
                  const img =
                    origEl.tagName === 'IMG' ? origEl : origEl.querySelector('img');
                  origImgSrc = img ? img.getAttribute('src') || img.src || '' : null;
                }
                continuity = {
                  hasSimulator: true,
                  hasOriginalSnapshot: Boolean(origEl && isVisibleEl(origEl)),
                  hasMannequinStage: Boolean(mannEl && isVisibleEl(mannEl)),
                  hasSwapResult: Boolean(swapEl && isVisibleEl(swapEl)),
                  origImgSrc,
                };
              }
            }

            return { boxes, subtitleFont, uiTextMetrics, continuity };
          },
          {
            expectedOutfitNames: outfitNames,
            checkContinuity: ACT3_CONTINUITY_FRAMES.has(frame),
          }
        );

        const frameErrors = [];
        const { boxes, subtitleFont, uiTextMetrics, continuity } = probeData;

        if (boxes.length === 0) {
          frameErrors.push('NO_QA_BOXES_FOUND (composition may not have mounted)');
        }

        // 1. Safe-zone boundary checks
        for (const box of boxes) {
          if (
            box.left < sz.x - TOLERANCE_PX ||
            box.top < sz.y - TOLERANCE_PX ||
            box.right > sz.x + sz.w + TOLERANCE_PX ||
            box.bottom > sz.y + sz.h + TOLERANCE_PX
          ) {
            frameErrors.push(
              `OUT_OF_SAFEZONE [${box.id}] rect=(${box.left},${box.top})->(${box.right},${box.bottom}) vs safe=(${sz.x},${sz.y})->(${sz.x + sz.w},${sz.y + sz.h})`
            );
          }
          if (box.overflowX) {
            frameErrors.push(`TEXT_OVERFLOW_X [${box.id}]`);
          }
        }

        // 2. Pairwise non-nested overlap checks
        for (let i = 0; i < boxes.length; i++) {
          for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i];
            const b = boxes[j];
            if (a.parentQa === b.id || b.parentQa === a.id) continue;
            if (boxesOverlap(a, b)) {
              frameErrors.push(
                `OVERLAP [${a.id}] (${a.left},${a.top}-${a.right},${a.bottom}) x [${b.id}] (${b.left},${b.top}-${b.right},${b.bottom})`
              );
            }
          }
        }

        // 3. Minimum Readable Mobile Font Size
        if (subtitleFont !== null && subtitleFont < minSubtitlePx) {
          frameErrors.push(
            `SUBTITLE_FONT_TOO_SMALL [dynamic-subtitle] ${subtitleFont}px < ${minSubtitlePx}px (${target.ratio})`
          );
        }

        for (const tm of uiTextMetrics) {
          if (tm.fontSize < MIN_UI_FONT_PX) {
            frameErrors.push(
              `UI_FONT_TOO_SMALL [${tm.container}] "${tm.text}" ${tm.fontSize}px < ${MIN_UI_FONT_PX}px`
            );
          }
          if (tm.isOutfitTitle && tm.fontSize < MIN_OUTFIT_TITLE_FONT_PX) {
            frameErrors.push(
              `OUTFIT_TITLE_TOO_SMALL [${tm.container}] "${tm.text}" ${tm.fontSize}px < ${MIN_OUTFIT_TITLE_FONT_PX}px`
            );
          }
        }

        // 4. Actor Face Exclusion Zone (Zero Face Occlusion)
        for (const box of boxes) {
          if (box.id !== 'simulator-screen' && box.id !== 'popup-alert') continue;
          for (const zone of faceZones) {
            if (boxesOverlap(box, zone)) {
              frameErrors.push(
                `FACE_OCCLUSION [${box.id}] (${box.left},${box.top}-${box.right},${box.bottom}) intersects ${zone.name} (${zone.left},${zone.top}-${zone.right},${zone.bottom})`
              );
            }
          }
        }

        // 5. Act 3 Lookbook Continuity Check (f405, f465, f525, f585)
        if (continuity) {
          if (!continuity.hasSimulator) {
            frameErrors.push('LOOKBOOK_CONTINUITY missing [simulator-screen] in Act 3');
          } else {
            if (!continuity.hasOriginalSnapshot) {
              frameErrors.push('LOOKBOOK_CONTINUITY missing [original-snapshot] inside simulator-screen');
            }
            if (!continuity.hasMannequinStage) {
              frameErrors.push('LOOKBOOK_CONTINUITY missing [mannequin-stage] inside simulator-screen');
            }
            if (!continuity.hasSwapResult) {
              frameErrors.push('LOOKBOOK_CONTINUITY missing [swap-result] inside simulator-screen');
            }
            if (continuity.hasOriginalSnapshot) {
              const decodedSrc = decodeURIComponent(continuity.origImgSrc || '');
              const normalizedBase = baseSnapshotUrl.replace(/^\/+/, '');
              if (
                !decodedSrc ||
                !decodedSrc.includes(normalizedBase) ||
                /emma_swap_/i.test(decodedSrc)
              ) {
                frameErrors.push(
                  `LOOKBOOK_CONTINUITY [original-snapshot] src="${decodedSrc}" must always display baseSnapshotUrl="${normalizedBase}"`
                );
              }
            }
          }
        }

        const boxList = boxes
          .map((b) => `${b.id}(${b.left},${b.top}-${b.right},${b.bottom})`)
          .join(', ');
        if (frameErrors.length > 0) {
          failures += frameErrors.length;
          console.error(`  ❌ f${frame} [${boxList}] (${frameErrors.length} issue(s)):`);
          for (const err of frameErrors) {
            console.error(`     - ${err}`);
          }
        } else {
          console.log(`  ✅ f${frame} PASS [${boxList}]`);
        }
      }
    }
  } finally {
    await browser.close({ silent: true });
    server.close();
  }

  console.log('\n========================================');
  if (failures > 0) {
    console.error(
      `💥 GATE 2 FAILED (${requestedRatio}): ${failures} issue(s) across ${totalChecks} frame checks.`
    );
    process.exit(1);
  } else {
    console.log(
      `🛡️ GATE 2 PASSED (${requestedRatio}): 0 violations across ${totalChecks} live DOM checks.`
    );
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('💥 Layout QA probe crashed:', err);
  process.exit(1);
});
