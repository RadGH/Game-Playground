#!/usr/bin/env node
// L1 (lag report #326, 2026-12-22): the owner's path with the lag recorder on, in a real browser — title → Play → Play as
// (Empire and hero) → the hero chooser → Begin → the first minute (the wagon unpacked, the hero sent at the nearest creeps,
// the camera close on soldiers, a look round) → the hero's windows (skills / book / bag, quests, shops). Every frame of
// 250 ms or more AFTER the loading screen is listed with the scripts Chrome names for it and the shaders compiled in it.
// A fresh browser profile is a first visit (no baked soldiers in IndexedDB); --visits 2 plays the path again on the same
// profile (a second visit). --phone: a phone-sized page on Low with the processor 4× slower (the desktop graphics card).
// Browsers take the machine-wide heavy lock (browser-guard).
// R12: --prof = a CPU profile of the whole path (Chrome's sampler, 1 ms); every frame of 250 ms or more lists the functions
// that ran longest inside it (their own time). --out <dir under tests/shots> (default r10).
//   node prototypes/crownmarch/tools/lag-path.mjs [--phone] [--visits 1] [--tag before] [--prof] [--out r12] [--base http://localhost:8401]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), PHONE = args.includes('--phone'), VISITS = +flag('--visits', 1), TAG = flag('--tag', 'run');
const OUT = join(HERE, '..', 'tests', 'shots', flag('--out', 'r10')); mkdirSync(OUT, { recursive: true });
const PROF = args.includes('--prof');
const LIMIT = 250;

const browser = await chromium.launch();
const out = { tag: TAG, view: PHONE ? 'phone' : 'desktop', visits: [] };
try {
  const ctx = await browser.newContext(PHONE ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1600, height: 900 } });
  for (let v = 1; v <= VISITS; v++) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const cdp = (PHONE || PROF) ? await ctx.newCDPSession(page) : null;
    if (PHONE) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    if (PROF) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start'); }
    // (an older build has no lag.t0: note when the page hands app its lag meter — the meter is made just before)
    await page.addInitScript(() => { let cm = null; Object.defineProperty(window, 'crownmarch', { configurable: true, get: () => cm, set(v) { cm = v; let l = null; Object.defineProperty(v, 'lag', { configurable: true, get: () => l, set(x) { l = x; v.__lagT0 = performance.now(); } }); } }); });
    const ev = (f, a) => page.evaluate(f, a);
    const press = async sel => { const l = page.locator(sel).first(); if (PHONE) await l.tap(); else await l.click(); };
    const t0 = Date.now();
    await page.goto(`${BASE}/prototypes/crownmarch/?q=${PHONE ? 'low' : 'medium'}`);
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 300000 });
    const titleAt = await ev(() => (performance.now() - (window.crownmarch.lag.t0 ?? window.crownmarch.__lagT0)) / 1000);
    const loadS = (Date.now() - t0) / 1000;
    const marks = [['title', titleAt]];
    const mark = async what => marks.push([what, await ev(() => (performance.now() - (window.crownmarch.lag.t0 ?? window.crownmarch.__lagT0)) / 1000)]);
    await page.waitForTimeout(4000);
    // Play → Play as → the hero chooser → Begin (a person reads each screen a moment)
    await mark('play'); await press('[data-act=play]');
    if (await page.waitForSelector('.cm-playas [data-go], .cm-hu-choose [data-go]').then(() => page.locator('.cm-playas [data-go]').count())) { await page.waitForTimeout(1500); await press('.cm-playas [data-go]'); }
    await page.waitForSelector('.cm-hu-choose [data-go]'); await page.waitForTimeout(1200);
    for (const c of ['ranger', 'wizard', 'warrior']) { await press(`.cm-hu-class[data-cls=${c}]`); await page.waitForTimeout(700); }
    await mark('begin'); await press('.cm-hu-choose [data-go]');
    await page.waitForFunction(() => window.gameEye.state().mode === 'play', null, { timeout: 120000 });
    await page.waitForTimeout(4000);
    // the first minute: unpack, the hero at the nearest creeps, the camera close on soldiers, a look round
    await mark('unpack'); await page.keyboard.press('KeyU'); await page.waitForTimeout(5000);
    await mark('hero out');
    await ev(() => {
      const a = window.crownmarch, h = a.units.byId.get(a.heroId); if (!h) return;
      const foe = a.units.list.filter(r => r && !r.dead && !r.gone && r.seat < 0).sort((p, q) => Math.hypot(p.x - h.x, p.z - h.z) - Math.hypot(q.x - h.x, q.z - h.z))[0];
      if (foe) { a.units.order([h.id], foe.x, foe.z, 'amove'); }
      a.select(new Set([h.id]));
    });
    for (let k = 0; k < 10; k++) { await ev(() => { const a = window.crownmarch, h = a.units.byId.get(a.heroId); if (h) { a.cam.x = h.x; a.cam.z = h.z; a.cam.dist = 26; } }); await page.waitForTimeout(1500); }
    await mark('close on soldiers');
    await ev(() => { const a = window.crownmarch; const mine = a.units.list.filter(r => r && !r.dead && !r.gone && r.seat === 0 && r.kind !== 'worker' && !r.hero); if (mine.length) { a.select(new Set(mine.slice(0, 12).map(r => r.id))); a.cam.x = mine[0].x; a.cam.z = mine[0].z; a.cam.dist = 18; } });
    await page.waitForTimeout(6000);
    await mark('look round');
    for (const yaw of [0.8, 1.6, 2.4, 3.2]) { await ev(y => { window.crownmarch.cam.yaw = y; window.crownmarch.cam.dist = 60; }, yaw); await page.waitForTimeout(1500); }
    // the hero's windows
    await mark('hero windows');
    await ev(() => { const a = window.crownmarch; a.select(new Set([a.heroId])); });
    for (const k of ['KeyN', 'KeyI', 'KeyM', 'KeyO']) { await page.keyboard.press(k); await page.waitForTimeout(1800); await page.keyboard.press('Escape'); await page.waitForTimeout(600); }
    await page.waitForTimeout(3000);
    await mark('end');
    const rows = await ev(() => window.crownmarch.lag.stalls());
    // (--prof: the profile's clock → the page's: the profile ends now, and performance.now() is read right after)
    let blame = null;
    if (PROF) {
      const { profile: P } = await cdp.send('Profiler.stop');
      const [nowMs, t0] = await ev(() => [performance.now(), window.crownmarch.lag.t0 ?? window.crownmarch.__lagT0]);
      const byId = new Map(P.nodes.map(n => [n.id, n]));
      const times = []; let t = P.startTime; for (const d of P.timeDeltas) { t += d; times.push(t); }
      const shift = nowMs - P.endTime / 1000;          // profile µs → page ms (≈ a few ms)
      blame = (atS, ms) => { const a = t0 + atS * 1000 - ms - 50, b = t0 + atS * 1000 + 50, tally = {};          // (at is rounded to 0.1 s)
        for (let i = 0; i < P.samples.length; i++) { const pt = times[i] / 1000 + shift; if (pt < a || pt > b) continue; const n = byId.get(P.samples[i]); const f = n.callFrame; if (f.functionName === '(idle)') continue; const k = `${f.functionName || '(anon)'} ${(f.url || '').split('/').slice(-2).join('/')}:${f.lineNumber + 1}`; tally[k] = (tally[k] || 0) + 1; }
        return Object.entries(tally).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, n]) => `${n} ms ${k}`); };
    }
    const after = rows.filter(r => !r.gap && r.at >= titleAt);
    const big = after.filter(r => r.ms >= LIMIT).map(r => ({ at: r.at, ms: r.ms, render: r.render, outside: r.outside, programs: r.programs, newPrograms: (r.newPrograms || []).map(p => p.split(' | ')[0]), scripts: (r.scripts || []).filter(s => s.ms >= 30).map(s => `${s.ms} ms ${s.src} ${s.by}`.trim()), ...(blame ? { own: blame(r.at, r.ms) } : {}) }));
    const sum = after.reduce((a, r) => a + r.ms, 0);
    // frames of 100–249 ms, grouped by the script that ran longest in them (what is left to slice)
    const mid = {}; for (const r of after.filter(r => r.ms >= 100 && r.ms < LIMIT)) { const t = (r.scripts || [])[0]; const k = r.programs ? 'shader compile' : t ? t.src + ' ' + (t.by || '').split(':')[0] : 'outside scripts'; (mid[k] ||= []).push(r.ms); }
    const res = { visit: v, loadS: Math.round(loadS * 10) / 10, titleAt: Math.round(titleAt * 10) / 10, marks: marks.map(([w, t]) => [w, Math.round(t * 10) / 10]), stalls: after.length, over100: after.filter(r => r.ms >= 100).length, over250: big.length, worstMs: Math.max(0, ...after.map(r => r.ms)), mid, stalledMs: Math.round(sum), big, errors, summary: await ev(() => window.crownmarch.lag.summary()) };
    out.visits.push(res);
    console.log(`visit ${v} (${out.view}): load ${res.loadS} s · after the loading screen ${res.stalls} frames ≥ 50 ms, ${res.over100} ≥ 100 ms, ${res.over250} ≥ ${LIMIT} ms, worst ${res.worstMs} ms` + (errors.length ? ` · ${errors.length} errors` : ''));
    for (const b of big) console.log(`  ${b.at} s ${b.ms} ms (render ${b.render}, outside ${b.outside}${b.programs ? `, ${b.programs} programs: ${b.newPrograms.join(', ')}` : ''}) ${b.scripts.join(' | ')}${b.own ? '\n      own: ' + b.own.join(' · ') : ''}`);
    for (const [k, v] of Object.entries(mid).sort((x, y) => y[1].length - x[1].length)) console.log(`  100–249 ms × ${v.length}: ${k} (max ${Math.max(...v)} ms)`);
    console.log('  marks ' + res.marks.map(([w, t]) => `${w} ${t}`).join(' · '));
    await page.close();
  }
} finally { await browser.close(); }
writeFileSync(join(OUT, `lag-${out.view}-${TAG}.json`), JSON.stringify(out, null, 1));
