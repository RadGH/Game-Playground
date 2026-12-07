// Deepmark — the first seconds of play in a cold browser (reports #277 / #278, 2026-12-06: "Took about 45 seconds to stop
// lagging" and "I started getting attacked when still loading"). A fresh browser context (no cache), straight into a
// descent; records every frame for 20 s after the loading screen ends and the hero's health, and fails on any frame over
// 250 ms (lessons: a stall a player sees) or on any hit taken in the first 4 s. Desktop 1707×791 (the report's screen)
// and a phone. Round D2: `--start town` (default: a new hero in Millbridge) or `--start cellar` (straight down); round D3:
// `--start fields` (the Mill Fields, walking the road east); round D4: `--start rookwood`, `--start barrow`; round D5: `--start caves|bleakmoor|cragpass|broken-keep|keep`.
//   node prototypes/deepmark/tests/first-play.mjs [--label before|after] [--base http://localhost:8401]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const base = opt('--base', 'http://localhost:8401'), label = opt('--label', 'run'), where = opt('--start', 'town');   // round D2: a new hero starts in Millbridge
const OUT = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const DEV = {
  desktop: { viewport: { width: 1707, height: 791 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const res = { label, at: new Date().toISOString(), runs: {} };
let bad = false;
for (const dev of ['desktop', 'phone']) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });   // a new browser each: nothing cached
  const ctx = await browser.newContext(DEV[dev]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
  const t0 = Date.now();
  // round D4: `--start rookwood` (the wood, walking the path east) and `--start barrow` (straight down the Mill Fields' barrow)
  const go = { town: 'go=town', fields: 'go=fields', rookwood: 'go=rookwood&open=1', barrow: 'go=1&zone=mill-fields', caves: 'go=1&zone=rookwood&lvl=5', bleakmoor: 'go=bleakmoor&open=1&lvl=5', cragpass: 'go=cragpass&open=1&lvl=7', 'broken-keep': 'go=broken-keep&open=1&lvl=8', keep: 'go=1&zone=broken-keep&lvl=9' }[where] || 'go=1';
  await page.goto(`${base}/prototypes/deepmark/index.html?${go}&cls=mage&seed=59222&town=7`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  const loadS = Math.round((Date.now() - t0) / 100) / 10;
  const r = await page.evaluate(() => new Promise(done => {
    const P = window.deepmark.play, gaps = [], hp0 = P.hero.hp;
    // in town: walk the high street, over the bridge, to the cellar door (everything comes into view on the way)
    if (P.S.kind === 'town') { const sp = P.place.spots.find(q => q.id === 'cellar'); P.input.moveTo = { x: sp.x, z: sp.z }; }
    // in the Mill Fields (round D3): walk the road east (fields, farms, the brook and its bridge come into view; packs
    // may notice: the hero keeps walking, a warm-up check, not a fight)
    if (P.S.kind === 'fields') { P.hero.safeUntil = 1e9; const w = P.place.spots.find(q => q.id === 'waystone'); P.input.moveTo = { x: w.x, z: w.z }; }
    let last = performance.now(), hitEarly = 0, start = last;
    const f = t => {
      gaps.push(t - last); last = t;
      if (t - start < 4000 && P.hero.hp < hp0 - 0.5) hitEarly = Math.max(hitEarly, hp0 - P.hero.hp);
      if (t - start < 20000) requestAnimationFrame(f);
      else { const s = [...gaps].sort((a, b) => a - b); done({ frames: gaps.length, worst: Math.round(s.at(-1)), over250: gaps.filter(g => g > 250).length, over100: gaps.filter(g => g > 100).length, median: Math.round(s[s.length >> 1] * 10) / 10, hitEarly: Math.round(hitEarly), portraits: window.deepmark.portraits.stats }); }
    };
    requestAnimationFrame(f);
  }));
  r.loadSeconds = loadS; r.errors = errors;
  res.runs[dev] = r;
  r.start = where;
  console.log(label, where, dev, JSON.stringify(r));
  if (r.over250 > 0 || r.hitEarly > 0 || errors.length) bad = true;
  await page.screenshot({ path: `${OUT}${dev}-first-play-${where}-${label}.png` });
  await browser.close();
}
writeFileSync(`${OUT}first-play-${where}-${label}.json`, JSON.stringify(res, null, 1));
process.exit(bad ? 1 : 0);
