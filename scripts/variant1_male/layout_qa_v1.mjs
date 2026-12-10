#!/usr/bin/env node
/**
 * layout_qa_v1.mjs
 * Isolated Gate 2 Live DOM Audit for Variant1-MaleTryon-9x16 (1080x1920).
 * Enforces all Master Gate 2 rules plus explicit Act 3 3-column symmetry & center-X alignment.
 */

import path from 'node:path';
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { openBrowser, selectComposition } from '@remotion/renderer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

const TARGET = { id: 'Variant1-MaleTryon-9x16', ratio: '9:16' };
const SZ = { width: 1080, height: 1920, x: 80, y: 140, w: 880, h: 1440 };
const FACE_ZONE = {
  name: 'top-38%-face-zone',
  left: SZ.x,
  top: SZ.y,
  right: SZ.x + SZ.w,
  bottom: Math.round(SZ.y + SZ.h * 0.38),
};

const SUBTITLE_MIN_FONT_PX = 38;
const MIN_UI_FONT_PX = 18;
const MIN_OUTFIT_TITLE_FONT_PX = 24;
const TOLERANCE_PX = 2;

const PROBE_FRAMES = [35, 105, 180, 285, 350, 405, 465, 525, 585, 665];
const ACT3_CONTINUITY_FRAMES = new Set([405, 465, 525, 585]);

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
  console.log(`🔎 [VARIANT 1 LAYOUT QA PROBE] Target=${TARGET.id} (9:16) | Bundling Remotion project...`);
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

    const composition = await selectComposition({
      serveUrl: bundleLocation,
      id: TARGET.id,
      puppeteerInstance: browser,
    });

    const baseSnapshotUrl = composition.props?.lookbook?.baseSnapshotUrl || '';
    const outfitNames = (composition.props?.lookbook?.items || [])
      .map((item) => (typeof item?.outfitName === 'string' ? item.outfitName.trim() : ''))
      .filter(Boolean);

    await page.setViewport({ width: SZ.width, height: SZ.height, deviceScaleFactor: 1 });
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
      `\n📐 Probing ${TARGET.id} (9:16 · ${SZ.width}x${SZ.height}) | SafeZone: (${SZ.x},${SZ.y})->(${SZ.x + SZ.w},${SZ.y + SZ.h}) | MinSub=${SUBTITLE_MIN_FONT_PX}px`
    );

    for (const frame of PROBE_FRAMES) {
      totalChecks++;
      await page.evaluate(
        ({ f, id }) => {
          window.remotion_setFrame(f, id);
        },
        { f: frame, id: TARGET.id }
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
                  Boolean(el.closest('[data-qa-outfit-title="true"]')) ||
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

          let continuity = null;
          if (checkContinuity) {
            const simEl = document.querySelector('[data-qa-box="simulator-screen"]');
            if (!simEl || !isVisibleEl(simEl)) {
              continuity = { hasSimulator: false };
            } else {
              const origEl = simEl.querySelector('[data-qa-box="original-snapshot"]');
              const mannEl = simEl.querySelector('[data-qa-box="mannequin-stage"]');
              const swapEl = simEl.querySelector('[data-qa-box="swap-result"]');
              const titleEl = simEl.querySelector('[data-qa-outfit-title="true"]');
              const acceptEl = simEl.querySelector('[data-qa-box="accept-btn"]');

              let origImgSrc = null;
              if (origEl) {
                const img = origEl.tagName === 'IMG' ? origEl : origEl.querySelector('img');
                origImgSrc = img ? img.getAttribute('src') || img.src || '' : null;
              }

              const cx = (el) => {
                if (!el) return null;
                const r = el.getBoundingClientRect();
                return (r.left + r.right) / 2;
              };
              const rw = (el) => (el ? el.getBoundingClientRect().width : null);

              continuity = {
                hasSimulator: true,
                hasOriginalSnapshot: Boolean(origEl && isVisibleEl(origEl)),
                hasMannequinStage: Boolean(mannEl && isVisibleEl(mannEl)),
                hasSwapResult: Boolean(swapEl && isVisibleEl(swapEl)),
                origImgSrc,
                origW: rw(origEl),
                mannW: rw(mannEl),
                swapW: rw(swapEl),
                simCenterX: cx(simEl),
                mannCenterX: cx(mannEl),
                titleCenterX: cx(titleEl),
                acceptCenterX: cx(acceptEl),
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
        frameErrors.push('NO_QA_BOXES_FOUND');
      }

      for (const box of boxes) {
        if (
          box.left < SZ.x - TOLERANCE_PX ||
          box.top < SZ.y - TOLERANCE_PX ||
          box.right > SZ.x + SZ.w + TOLERANCE_PX ||
          box.bottom > SZ.y + SZ.h + TOLERANCE_PX
        ) {
          frameErrors.push(
            `OUT_OF_SAFEZONE [${box.id}] rect=(${box.left},${box.top})->(${box.right},${box.bottom})`
          );
        }
        if (box.overflowX) {
          frameErrors.push(`TEXT_OVERFLOW_X [${box.id}]`);
        }
      }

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

      if (subtitleFont !== null && subtitleFont < SUBTITLE_MIN_FONT_PX) {
        frameErrors.push(`SUBTITLE_FONT_TOO_SMALL ${subtitleFont}px < ${SUBTITLE_MIN_FONT_PX}px`);
      }

      for (const tm of uiTextMetrics) {
        if (tm.fontSize < MIN_UI_FONT_PX) {
          frameErrors.push(`UI_FONT_TOO_SMALL [${tm.container}] "${tm.text}" ${tm.fontSize}px`);
        }
        if (tm.isOutfitTitle && tm.fontSize < MIN_OUTFIT_TITLE_FONT_PX) {
          frameErrors.push(`OUTFIT_TITLE_TOO_SMALL [${tm.container}] "${tm.text}" ${tm.fontSize}px`);
        }
      }

      for (const box of boxes) {
        if (box.id !== 'simulator-screen' && box.id !== 'popup-alert') continue;
        if (boxesOverlap(box, FACE_ZONE)) {
          frameErrors.push(
            `FACE_OCCLUSION [${box.id}] (${box.left},${box.top}-${box.right},${box.bottom}) intersects ${FACE_ZONE.name}`
          );
        }
      }

      let symmetryNote = '';
      if (continuity) {
        if (!continuity.hasSimulator) {
          frameErrors.push('LOOKBOOK_CONTINUITY missing [simulator-screen]');
        } else {
          if (!continuity.hasOriginalSnapshot) frameErrors.push('missing [original-snapshot]');
          if (!continuity.hasMannequinStage) frameErrors.push('missing [mannequin-stage]');
          if (!continuity.hasSwapResult) frameErrors.push('missing [swap-result]');

          const decodedSrc = decodeURIComponent(continuity.origImgSrc || '');
          const normalizedBase = baseSnapshotUrl.replace(/^\/+/, '');
          if (!decodedSrc || !decodedSrc.includes(normalizedBase) || /lucas_swap_/i.test(decodedSrc)) {
            frameErrors.push(
              `LOOKBOOK_CONTINUITY [original-snapshot] src="${decodedSrc}" must display "${normalizedBase}"`
            );
          }

          const widths = [continuity.origW, continuity.mannW, continuity.swapW].filter((w) => w !== null);
          const widthSpread = widths.length === 3 ? Math.max(...widths) - Math.min(...widths) : 999;
          if (widthSpread > 2) {
            frameErrors.push(`3COL_UNEQUAL_WIDTH spread=${widthSpread.toFixed(1)}px (${widths.join('/')})`);
          }

          const dMann = Math.abs((continuity.mannCenterX ?? 0) - (continuity.simCenterX ?? 0));
          const dTitle = Math.abs((continuity.titleCenterX ?? 0) - (continuity.simCenterX ?? 0));
          const dAccept = Math.abs((continuity.acceptCenterX ?? 0) - (continuity.simCenterX ?? 0));
          if (dMann > 3 || dTitle > 3 || dAccept > 3) {
            frameErrors.push(
              `CENTER_X_DRIFT mann=${dMann.toFixed(1)}px title=${dTitle.toFixed(1)}px accept=${dAccept.toFixed(1)}px`
            );
          }
          symmetryNote = ` | cols=${widths.map((w) => w.toFixed(1)).join('/')}px | dx(mann=${dMann.toFixed(1)},title=${dTitle.toFixed(1)},accept=${dAccept.toFixed(1)})`;
        }
      }

      const boxList = boxes.map((b) => `${b.id}(${b.left},${b.top}-${b.right},${b.bottom})`).join(', ');
      if (frameErrors.length > 0) {
        failures += frameErrors.length;
        console.error(`  ❌ f${frame} [${boxList}]${symmetryNote} (${frameErrors.length} issue(s)):`);
        for (const err of frameErrors) {
          console.error(`     - ${err}`);
        }
      } else {
        console.log(`  ✅ f${frame} PASS [${boxList}]${symmetryNote}`);
      }
    }
  } finally {
    await browser.close({ silent: true });
    server.close();
  }

  console.log('\n========================================');
  if (failures > 0) {
    console.error(`💥 VARIANT 1 LAYOUT QA FAILED: ${failures} issue(s) across ${totalChecks} frame checks.`);
    process.exit(1);
  } else {
    console.log(`🛡️ VARIANT 1 LAYOUT QA PASSED (9:16): 0 violations across ${totalChecks} live DOM checks.`);
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('💥 Variant 1 Layout QA probe crashed:', err);
  process.exit(1);
});
