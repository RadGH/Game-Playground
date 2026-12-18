#!/usr/bin/env node
// R1's phone frame check (PLAN "Performance budget": median ≤ 20 ms with 300 units on a phone): the game page at
// 390 × 844, Graphics Low, Chrome's processor slowed 4× (CDP — the Wyrmroad / Dungeon Kit emulation; the desktop
// graphics card is not slowed), N units marching back and forth across the camera's view, frame times recorded with the
// frame cap lifted, then again capped at 60. Two views: zoomed out (the default play distance and farther) and zoomed
// in on the group. Prints median / 90th percentile, draws, triangles, how many units each tier drew; --label writes
// tests/shots/r1/frame-<label>.json.
//   node prototypes/crownmarch/tools/frame-cost.mjs [--units 300] [--cpu 4] [--secs 8] [--q low] [--w 390 --h 844] [--label phone]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), N = +flag('--units', 300), CPU = +flag('--cpu', 4), SECS = +flag('--secs', 8);
const Q = flag('--q', 'low'), W = +flag('--w', 390), H = +flag('--h', 844), LABEL = flag('--label', null);
// R2: --town builds a grown town first (the empire bot, every site at once, the sim 8× fast), then the units march round it
const TOWN = args.includes('--town'), ROUND = flag('--round', TOWN ? 'r2' : 'r1');

const browser = await chromium.launch({ args: ['--enable-precise-memory-info', ...(args.includes('--vsync') ? [] : ['--disable-gpu-vsync', '--disable-frame-rate-limit'])] });   // without vsync: the real frame time, not the screen's 16.7 ms tick
const out = { units: N, cpu: CPU, quality: Q, size: [W, H], views: {} };
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: W < 700, hasTouch: W < 700, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  const half = Math.round(N / 2);
  await page.goto(`${BASE}/prototypes/crownmarch/?q=${Q}&workers=${half}&soldiers=${N - half}&play=1${TOWN ? '&bot=instant&speed=8' : ''}`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play' && window.gameEye.state().units > 0, null, { timeout: 300000 });
  if (TOWN) {
    // grown: every planned building up, houses grown into Houses (the Copper Age)
    await page.waitForFunction(() => { const s = window.gameEye.state(); return s.buildings >= 90 && s.empire?.age >= 4 && s.empire.people >= 2000; }, null, { timeout: 400000, polling: 2000 });
    await page.evaluate(() => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 1 }));
    out.town = await page.evaluate(() => ({ buildings: window.gameEye.state().buildings, people: window.gameEye.state().empire.people, houses: window.gameEye.state().empire.houses, town: window.gameEye.stats().town, folk: window.gameEye.stats().folk }));
    console.log('town', JSON.stringify(out.town));
  }
  await page.waitForTimeout(3000);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  // everyone marches: two groups crossing the Crossing's meadow back and forth, every 14 s
  await page.evaluate(() => {
    const a = window.crownmarch, ids = a.units.list.filter(u => u && !u.dead && !u.gone && (u.kind === 'worker' || u.kind === 'spearman')).map(u => u.id);
    const hall = [...a.town.buildings.values()].find(b => b.kind === 'townhall' || b.kind === 'stonehall'), c = hall ? [hall.x, hall.z + 40] : a.M.places.crossing.at;
    const A = ids.filter((_, i) => i % 2), B = ids.filter((_, i) => !(i % 2));
    let flip = 0;
    const go = () => { flip ^= 1; a.units.order(A, c[0] + (flip ? -60 : 40), c[1] + (flip ? -50 : 30)); a.units.order(B, c[0] + (flip ? 50 : -50), c[1] + (flip ? 40 : -40)); };
    go(); window.__marchTimer = setInterval(go, 14000);
    a.select(new Set(ids.slice(0, 20)));
  });
  for (const [view, dist] of [['zoomed-out', 140], ['play-distance', 70], ['zoomed-in', 30]]) {
    for (const cap of [0, 60]) {
      await page.evaluate(([d, cap]) => { const a = window.crownmarch; a.settings.fps = cap; a.centreOnSelection(); a.cam.dist = d; }, [dist, cap]);
      await page.waitForTimeout(2500);
      const r = await page.evaluate(async secs => {
        const a = window.crownmarch, ts = [];
        let last = performance.now(), on = true;
        const f = t => { ts.push(t - last); last = t; if (on) requestAnimationFrame(f); };
        requestAnimationFrame(f);
        await new Promise(res => setTimeout(res, secs * 1000)); on = false;
        const s = [...ts].sort((x, y) => x - y), pick = p => s[Math.min(s.length - 1, Math.floor(s.length * p))];
        const st = window.gameEye.stats();
        return { frames: ts.length, median: +pick(0.5).toFixed(1), p90: +pick(0.9).toFixed(1), worst: +s[s.length - 1].toFixed(1), draws: st.draws, triangles: st.triangles, near: st.near, mid: st.mid, far: st.far, culled: st.culled, moving: a.units.list.filter(u => u && u.moving).length };
      }, SECS);
      out.views[`${view}${cap ? '-cap60' : ''}`] = { dist, cap: cap || 'none', ...r };
      console.log(view, cap ? 'cap 60' : 'uncapped', JSON.stringify(r));
    }
  }
  out.memory = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null));
  out.errors = errors;
} finally { await browser.close(); }
if (LABEL) { mkdirSync(join(HERE, `../tests/shots/${ROUND}`), { recursive: true }); writeFileSync(join(HERE, `../tests/shots/${ROUND}/frame-${LABEL}.json`), JSON.stringify(out, null, 1)); }
console.log(JSON.stringify({ errors: out.errors, memoryMB: out.memory }));
