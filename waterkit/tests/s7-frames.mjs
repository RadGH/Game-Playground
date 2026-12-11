// S7 (2026-12-11) — frame time before / after the Water Kit + Tree Kit polish, on the three pages that show it most:
//   the Water Kit review page (overview, river, lake), the Tree Kit page (Forest in the wind, the Species lineup) and
//   Realm Kit (seed 1: the start view and a lake shore), desktop (1400×820) and phone-sized (390×844 at 2×).
// Frames are NOT capped at 60 (so the numbers mean something): median and slowest 5% of 3 s of real frames; Realm Kit
// also its whole-frame cost (drawn and waited for, 30 frames, the look.mjs method).
//   node waterkit/tests/s7-frames.mjs --tag before|after [--base http://localhost:8401] [--pages water,tree,realm] [--devices desktop,phone]
//   → test-results/s7/frames-<tag>.json. Takes the machine-wide heavy-job lock (one browser at a time).
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), tag = arg('tag', 'after');
const pages = arg('pages', 'water,tree,realm').split(','), devs = arg('devices', 'desktop,phone').split(',');
const OUT = fileURLToPath(new URL('../../test-results/s7/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const report = {}, errors = [];
const frames = page => page.evaluate(() => new Promise(res => {
  const ms = []; let last = performance.now(); const end = last + 3000;
  const loop = now => { ms.push(now - last); last = now; if (now < end) requestAnimationFrame(loop); else { ms.sort((a, b) => a - b); res({ median: +ms[Math.floor(ms.length / 2)].toFixed(2), p95: +ms[Math.floor(ms.length * 0.95)].toFixed(2) }); } };
  requestAnimationFrame(loop);
}));
const DEV = { desktop: { viewport: { width: 1400, height: 820 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } };
for (const dev of devs) {
  const R = report[dev] = {};
  for (const p of pages) {
    const ctx = await browser.newContext(DEV[dev]), page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${dev} ${p}: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${dev} ${p}: ${m.text().slice(0, 300)}`); });
    if (p === 'water') {
      await page.goto(`${base}/waterkit/`);
      await page.waitForFunction(() => window.__wk?.ready, null, { timeout: 180000 });
      await page.waitForTimeout(1500);
      R.water = {};
      for (const v of ['overview', 'river', 'lake']) { await page.evaluate(v => window.__wk.set({ view: v }), v); await page.waitForTimeout(800); R.water[v] = await frames(page); }
    } else if (p === 'tree') {
      R.tree = {};
      for (const mode of ['forest', 'gallery']) {
        await page.goto(`${base}/treekit/?mode=${mode}&live=0`);
        await page.waitForFunction(() => window.__tk?.ready, null, { timeout: 300000 });
        await page.waitForTimeout(2000);
        R.tree[mode] = await frames(page);
      }
    } else if (p === 'realm') {
      await page.goto(`${base}/realmkit/?seed=1&time=10&day=0&clock=0&wx=clear`);
      await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
      await page.evaluate(() => { const b = document.getElementById('panel'); if (b && !b.hidden) document.getElementById('panel-btn')?.click(); });
      const settle = async () => { for (let k = 0; k < 40; k++) { if (await page.evaluate(() => window.realmkit.settled)) break; await page.waitForTimeout(400); } await page.waitForTimeout(1500); };
      const cost = () => page.evaluate(async () => {
        const K = window.realmkit, gl = K.renderer.getContext(), px = new Uint8Array(4), ms = [];
        for (let i = 0; i < 30; i++) { const t0 = performance.now(); K.renderer.render(K.scene, K.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t0); await new Promise(r => requestAnimationFrame(r)); }
        ms.sort((a, b) => a - b); return { drawMs: +ms[15].toFixed(2), drawP90: +ms[27].toFixed(2) };
      });
      await settle();
      R.realm = { start: { ...(await frames(page)), ...(await cost()) } };
      // a lake shore: the biggest lake, flown to from its own feature
      const ok = await page.evaluate(() => { const f = window.realm.features.filter(f => f.kind === 'lake').sort((a, b) => (b.area || 0) - (a.area || 0))[0]; if (!f) return false; const g = { ...f }; delete g.y; window.realmkit.flyTo(g); return true; });
      if (ok) { await page.waitForTimeout(1000); await settle(); R.realm.lake = { ...(await frames(page)), ...(await cost()) }; await page.screenshot({ path: `${OUT}frames-${tag}-${dev}-realm-lake.jpg`, type: 'jpeg', quality: 75 }); }
    }
    await ctx.close();
  }
}
report.errors = errors;
writeFileSync(`${OUT}frames-${tag}.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
await browser.close();
