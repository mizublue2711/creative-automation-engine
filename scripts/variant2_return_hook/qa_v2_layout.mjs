#!/usr/bin/env node
/**
 * Isolated Gate 2 Layout QA Probe for Variant 2 (Variant2-ReturnHook-9x16).
 * Audits frames 35 & 105 (Shot 01 Return Bags Hook) without modifying Master scripts.
 * Enforces:
 *   - Safe-zone clamping & pairwise non-overlap
 *   - Minimum readable mobile font sizes (subtitle >= 38px, UI >= 18px)
 *   - Actor face exclusion zone (top 38% of 9:16 safe zone)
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

const TARGET = { id: 'Variant2-ReturnHook-9x16', ratio: '9:16' };
const SAFE_ZONE = { width: 1080, height: 1920, x: 80, y: 140, w: 880, h: 1440 };
const FACE_ZONE = {
  name: 'top-38%-face-zone',
  left: SAFE_ZONE.x,
  top: SAFE_ZONE.y,
  right: SAFE_ZONE.x + SAFE_ZONE.w,
  bottom: Math.round(SAFE_ZONE.y + SAFE_ZONE.h * 0.38),
};

const PROBE_FRAMES = [35, 105];
const MIN_SUBTITLE_FONT_PX = 38;
const MIN_UI_FONT_PX = 18;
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
  console.log(`🔎 [VARIANT 2 LAYOUT QA] Bundling Remotion project for ${TARGET.id}...`);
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

  try {
    const page = await browser.newPage({ logLevel: 'error', indent: false, pageIndex: 0 });
    page.sourceMapGetter = () => null;

    const composition = await selectComposition({
      serveUrl: bundleLocation,
      id: TARGET.id,
      puppeteerInstance: browser,
    });

    await page.setViewport({ width: SAFE_ZONE.width, height: SAFE_ZONE.height, deviceScaleFactor: 1 });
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

    for (const frame of PROBE_FRAMES) {
      await page.evaluate(({ f, id }) => window.remotion_setFrame(f, id), { f: frame, id: TARGET.id });
      await new Promise((r) => setTimeout(r, 250));

      const data = await page.evaluate(() => {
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

        const collectTextMetrics = (rootEl) => {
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
            metrics.push({
              text: (el.textContent || text).trim().slice(0, 60),
              fontSize: parseFloat(style.fontSize || '0'),
            });
          }
          return metrics;
        };

        const boxes = Array.from(document.querySelectorAll('[data-qa-box]'))
          .map((el) => {
            const rect = el.getBoundingClientRect();
            const style = window.getComputedStyle(el);
            return {
              id: el.getAttribute('data-qa-box') || 'unknown',
              parentQa: el.parentElement?.closest('[data-qa-box]')?.getAttribute('data-qa-box') || null,
              left: Math.round(rect.left),
              top: Math.round(rect.top),
              right: Math.round(rect.right),
              bottom: Math.round(rect.bottom),
              width: Math.round(rect.width),
              height: Math.round(rect.height),
              opacity: parseFloat(style.opacity || '1'),
              overflowX: el.scrollWidth > el.clientWidth + 2 && style.overflowX !== 'hidden',
            };
          })
          .filter((b) => b.width > 0 && b.height > 0 && b.opacity > 0.05);

        let subtitleFont = null;
        const subEl = document.querySelector('[data-qa-box="dynamic-subtitle"]');
        if (subEl && isVisibleEl(subEl)) {
          const m = collectTextMetrics(subEl);
          subtitleFont = m.length > 0 ? Math.min(...m.map((x) => x.fontSize)) : parseFloat(window.getComputedStyle(subEl).fontSize || '0');
        }

        const uiTextMetrics = [];
        for (const cid of ['popup-alert', 'marquee-ticker']) {
          const cEl = document.querySelector(`[data-qa-box="${cid}"]`);
          if (cEl && isVisibleEl(cEl)) {
            for (const item of collectTextMetrics(cEl)) {
              uiTextMetrics.push({ container: cid, ...item });
            }
          }
        }

        return { boxes, subtitleFont, uiTextMetrics };
      });

      const issues = [];
      for (const b of data.boxes) {
        if (
          b.left < SAFE_ZONE.x - TOLERANCE_PX ||
          b.top < SAFE_ZONE.y - TOLERANCE_PX ||
          b.right > SAFE_ZONE.x + SAFE_ZONE.w + TOLERANCE_PX ||
          b.bottom > SAFE_ZONE.y + SAFE_ZONE.h + TOLERANCE_PX
        ) {
          issues.push(`SafeZone overflow on [${b.id}]: (${b.left},${b.top})->(${b.right},${b.bottom})`);
        }
        if (b.overflowX) {
          issues.push(`Horizontal overflow on [${b.id}]`);
        }
        if (b.id === 'popup-alert' && boxesOverlap(b, FACE_ZONE)) {
          issues.push(`Face occlusion on [${b.id}] overlapping ${FACE_ZONE.name}`);
        }
      }

      const topBoxes = data.boxes.filter((b) => !b.parentQa);
      for (let i = 0; i < topBoxes.length; i++) {
        for (let j = i + 1; j < topBoxes.length; j++) {
          if (boxesOverlap(topBoxes[i], topBoxes[j])) {
            issues.push(`Overlap between [${topBoxes[i].id}] and [${topBoxes[j].id}]`);
          }
        }
      }

      if (data.subtitleFont !== null && data.subtitleFont < MIN_SUBTITLE_FONT_PX) {
        issues.push(`Subtitle font ${data.subtitleFont}px < ${MIN_SUBTITLE_FONT_PX}px`);
      }
      for (const m of data.uiTextMetrics) {
        if (m.fontSize < MIN_UI_FONT_PX) {
          issues.push(`UI font ${m.fontSize}px < ${MIN_UI_FONT_PX}px in [${m.container}] ("${m.text}")`);
        }
      }

      if (issues.length > 0) {
        failures += issues.length;
        console.error(`❌ [f${frame}] FAIL:\n  - ${issues.join('\n  - ')}`);
      } else {
        console.log(
          `✅ [f${frame}] PASS | boxes=${topBoxes.map((b) => b.id).join(',')} | subFont=${data.subtitleFont ?? 'none'}px | faceOcclusion=0 | overflow=0`
        );
      }
    }
  } finally {
    await browser.close({ silent: true });
    server.close();
  }

  if (failures > 0) {
    console.error(`\n💥 VARIANT 2 LAYOUT QA FAILED (${failures} issue(s))`);
    process.exit(1);
  }
  console.log('\n🛡️ VARIANT 2 LAYOUT QA PASSED (0 overflow, 0 overlap, 0 face occlusion)');
}

main().catch((err) => {
  console.error('❌ Layout QA crashed:', err);
  process.exit(1);
});
