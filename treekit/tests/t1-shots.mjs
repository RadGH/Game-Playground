// Tree Kit — T1 colours (owner 2026-12-10: "no black … dark colours should still be colours … brighter"): the Species
// lineup and One tree (an oak, a pine, a birch) on desktop and phone, plus the PAINTED atlases measured as the page made
// them: the darkest texel's value in the graded tuft / card / leaf / bark pictures (js/grade.js floors), how many texels
// of the raw paintings were near-black (value < 0.2), and how many transparent texels next to a leaf are still black.
//   node treekit/tests/t1-shots.mjs [--base http://localhost:8401] [--tag after]     → test-results/treekit/t1/<tag>-*.jpg
// "Before": --base http://localhost:8400 (the published stable build) --tag before. Takes the heavy-job lock.
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), tag = arg('tag', 'after');
const out = fileURLToPath(new URL('../../test-results/treekit/t1/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [];
for (const [dev, ctx] of [['desktop', { viewport: { width: 1400, height: 820 } }], ['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  const page = await (await browser.newContext(ctx)).newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text().slice(0, 200)}`); });
  for (const [mode, extra] of [['gallery', ''], ['one', '&tree=oak'], ['one', '&tree=pine'], ['one', '&tree=birch']]) {
    await page.goto(`${base}/treekit/?mode=${mode}${extra}&live=0`);
    await page.waitForFunction(() => window.__tk?.ready, null, { timeout: 300000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}${tag}-${dev}-${mode}${extra.replace(/[&=]/g, '-')}.jpg`, type: 'jpeg', quality: 85 });
  }
  if (dev === 'desktop') {
    const m = await page.evaluate(async () => {
      const { tuftAtlas } = await import('./js/tufts.js'), { cardAtlas } = await import('./js/cards.js');
      const V = (d, i) => Math.max(d[i], d[i + 1], d[i + 2]) / 255;
      const measure = (img, w, h) => {        // straight-alpha RGBA
        let min = 1, n = 0, blackEdge = 0;
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
          const i = (y * w + x) * 4;
          if (img[i + 3] > 0) { n++; min = Math.min(min, V(img, i)); continue; }
          // a transparent texel touching a leaf: its colour is what the mipmaps average in
          if (img[i + 7] > 0 || img[i - 1] > 0 || img[i + w * 4 + 3] > 0 || img[i - w * 4 + 3] > 0) if (V(img, i) < 0.1) blackEdge++;
        }
        return { min: +min.toFixed(3), texels: n, blackEdge };
      };
      const raw = cv => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let k = 0, n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0) { n++; if (V(d, i) < 0.2) k++; } return +(k / n * 100).toFixed(1); };
      const T = tuftAtlas(), C = cardAtlas();
      const tex = t => t.image?.data ? measure(t.image.data, t.image.width, t.image.height) : (() => { const cv = t.image; return measure(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height); })();
      return { tuft: { ...tex(T.texture), rawNearBlackPct: raw(T.canvas) }, card: { ...tex(C.texture), rawNearBlackPct: raw(C.canvas) }, kinds: T.kinds() };
    });
    console.log('atlases', JSON.stringify(m));
  }
}
console.log('errors', errors.length); for (const e of errors.slice(0, 8)) console.log('  ', e);
await browser.close();
