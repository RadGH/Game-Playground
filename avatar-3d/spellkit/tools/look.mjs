// Spell Lab quick look: screenshots of chosen spells mid-cast, desktop + phone, on the real GPU (Windows: ANGLE d3d11).
//   node avatar-3d/spellkit/tools/look.mjs <id>[@seconds][:cam] …   (dev server on 8401; ONE browser run at a time)
//   cam: side | ground | self | front | high (default by kind). Output: avatar-3d/spellkit/shots/look/<id>-<s>-<desktop|phone>.png
//   LOOK_PAGE=1 also saves the whole page (side panel included) once per viewport. LOOK_COST=1 prints frame cost.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'shots', 'look');
mkdirSync(OUT, { recursive: true });
const URL_ = process.env.LAB_URL || 'http://localhost:8401/avatar-3d/spellkit/index.html';
const CAM = {
  side: [[-5.6, 2.5, 3.4], [0, 1.1, 3.9]],
  ground: [[-5.5, 7.5, -3.8], [0.3, 0.4, 7]],
  high: [[-7, 12, -4], [0, 0, 7]],
  self: [[-3.4, 2.6, 4.2], [0, 1.0, 0.2]],
  front: [[1.6, 2.2, 4.6], [0, 1.2, 0.6]],
  orb: [[-7.5, 5, 1], [0, 1, 6]],
};
const KIND_CAM = { area: 'ground', ground: 'ground', emitter: 'orb', nova: 'self', self: 'self', cone: 'side', beam: 'side', missile: 'side' };
const args = process.argv.slice(2);
const views = [['desktop', { width: 1280, height: 760 }], ['phone', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]];

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const [vname, vp] of views) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch, deviceScaleFactor: vp.deviceScaleFactor || 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  await page.goto(URL_ + (process.env.LOOK_QUALITY ? '?quality=' + process.env.LOOK_QUALITY : ''), { waitUntil: 'load' });
  await page.waitForFunction(() => window.__lab?.ready, null, { timeout: 180000 });
  await page.waitForTimeout(500);
  if (process.env.LOOK_PAGE) await page.screenshot({ path: join(OUT, `_page-${vname}.png`), fullPage: false });
  await page.evaluate(() => window.__lab.manual(true));
  for (const a of args) {
    const m = a.match(/^([\w]+)(?:@([\d.]+))?(?::(\w+))?$/); if (!m) continue;
    const [, id, s = '1.2', cam] = m;
    const kind = await page.evaluate(i => window.__lab.kit.visuals[i]?.kind, id);
    if (!kind) { console.log('no visual', id); continue; }
    const view = CAM[cam || KIND_CAM[kind] || 'side'];
    await page.evaluate(([v]) => { const L = window.__lab; L.kit.clear(); L.view(...v); L.advance(0.1); }, [view]);
    const t0 = Date.now();
    const cost = await page.evaluate(async ([i, sec]) => {
      const L = window.__lab; L.begin(i);
      const n = Math.round(sec * 60); let worst = 0, sum = 0, peak = 0;
      for (let k = 0; k < n; k++) { await new Promise(r => setTimeout(r)); const a = performance.now(); L.advance(1 / 60); const d = performance.now() - a; sum += d; worst = Math.max(worst, d); peak = Math.max(peak, L.kit.liveParticles()); }
      const st = L.stats();
      return { avg: sum / n, worst, peak, ...st };
    }, [id, Number(s)]);
    // keep the camera where the spell is, then let the GPU finish before the picture
    await page.evaluate(() => window.__lab.advance(1 / 60));
    const file = join(OUT, `${id}-${s}${cam ? "-" + cam : ""}-${vname}.png`);
    await page.screenshot({ path: file });
    console.log(`${vname} ${id}@${s}s: ${file}  frame avg ${cost.avg.toFixed(2)} ms, worst ${cost.worst.toFixed(1)} ms, particles peak ${cost.peak}, draws ${cost.draws}, effects ${cost.effects} (${Date.now() - t0} ms)`);
  }
  if (errors.length) console.log(vname, 'errors:', [...new Set(errors)].slice(0, 12).join('\n'));
  await ctx.close();
}
await browser.close();
