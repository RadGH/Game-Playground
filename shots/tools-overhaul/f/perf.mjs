// F3 (2026-12-16): phone frame times, EMULATED — not a real phone. Every 3D tool page in a phone-sized Playwright view
// (390 × 844, touch, pixel ratio 2 as the page sees it) with Chrome's CPU slowed 4× (CDP Emulation.setCPUThrottlingRate;
// --rate 6 for 6×). The GPU is still this PC's RTX 3080 Ti, so GPU-heavy costs are UNDER-counted; the CPU side (JS, draw
// calls, skinning, crowd steps) is the part this stand-in shows. Frames are not held to 60 Hz (vsync off): the gap
// between frames is what a frame costs. One browser, one page at a time (the heavy-job lock).
//   node shots/tools-overhaul/f/perf.mjs [--tag before|after] [--rate 4] [ids,comma]
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const require = createRequire(resolve(ROOT, 'package.json'));
const { chromium } = require('playwright');
const args = process.argv.slice(2), flag = k => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
const TAG = flag('--tag') || 'now', RATE = +(flag('--rate') || 4);
const only = args[0] ? args[0].split(',') : null;
const BASE = process.env.BASE || 'http://localhost:8401/';
export const PAGES = [
  ['tabard', 'avatar-3d/tabard/'], ['housekit', 'housekit/'], ['treekit', 'treekit/?live=0'], ['biomekit', 'biomekit/'],
  ['biome-styles', 'biome-styles/'], ['waterkit', 'waterkit/'], ['dungeonkit', 'dungeonkit/'], ['planetkit', 'planetkit/'],
  ['realmkit', 'realmkit/'], ['drivekit', 'drivekit/'], ['drivekit-lake', 'drivekit/?v=rowboat'], ['faunakit', 'faunakit/'], ['faunakit-biome', 'faunakit/?view=biome&biome=sea_cliffs'],
  ['crowdkit', 'crowdkit/'], ['schedulekit', 'schedulekit/'], ['schedulekit-100', 'schedulekit/?n=100'], ['netkit', 'netkit/'], ['vehiclekit', 'vehiclekit/'],
  ['spellkit', 'avatar-3d/spellkit/'], ['worldbuild', 'worldbuild/'], ['tune-demo', 'shared/tune-demo.html'],
];
const SLOW = { realmkit: 40000, planetkit: 35000 };
const OUT = resolve(ROOT, 'shots/tools-overhaul/f'); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const out = { tag: TAG, rate: RATE, note: 'EMULATED phone: 390x844, DPR 2, CPU throttled ' + RATE + 'x via CDP; desktop GPU (RTX 3080 Ti) — not a real phone', pages: {} };
try {
  for (const [id, path] of PAGES) {
    if (only && !only.includes(id)) continue;
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await ctx.route('https://games.radgh.com/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message.slice(0, 120)));
    try {
      await page.goto(BASE + path, { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(SLOW[id.split('-')[0]] || 12000);
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
      await page.waitForTimeout(2500);
      const r = await page.evaluate(() => new Promise(done => {
        const gaps = []; let last = performance.now(); const end = last + 5000;
        const step = now => { gaps.push(now - last); last = now; if (now < end) requestAnimationFrame(step); else { gaps.sort((a, b) => a - b); const at = f => +gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * f))].toFixed(1); done({ median: at(0.5), p90: at(0.9), frames: gaps.length, pr: window.devicePixelRatio }); } };
        requestAnimationFrame(step);
      }));
      const extra = await page.evaluate(() => { const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0]; let q = null; try { q = localStorage.getItem('tools.quality'); } catch { /* */ } return { canvas: c ? [c.width, c.height] : null, quality: q }; });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      out.pages[id] = { ...r, ...extra, fps: Math.round(1000 / r.median), errors: errs };
      console.log(id.padEnd(16), `median ${r.median} ms  p90 ${r.p90} ms  (~${Math.round(1000 / r.median)} fps)  canvas ${extra.canvas}`);
    } catch (e) { out.pages[id] = { error: e.message.slice(0, 160) }; console.log(id, 'ERROR', e.message.slice(0, 120)); }
    await ctx.close();
  }
} finally { await browser.close(); }
const file = resolve(OUT, `perf-${TAG}${only ? '-' + only.join('_') : ''}.json`);
writeFileSync(file, JSON.stringify(out, null, 1));
