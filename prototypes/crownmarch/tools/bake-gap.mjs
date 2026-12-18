#!/usr/bin/env node
// R3 review: how long a soldier is drawn as a stand-in (its own type still baking) — a FIRST visit (empty bake cache),
// phone-sized (390 × 844, Low), processor 4× slower. Normal play first (Play, walk the Warrior to the nearest lair at
// 6× speed until creeps are out, a minute more), then the worst case (types nothing has baked yet, made next to the
// camera). A gap = from the moment a unit of a type not yet ready is within 350 m of the view until its bake lands.
// Writes tests/shots/r3/bake-gap.json.   node prototypes/crownmarch/tools/bake-gap.mjs [--cpu 4]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const CPU = +flag('--cpu', 4), BASE = flag('--base', 'http://localhost:8401');
const dir = mkdtempSync(join(tmpdir(), 'cm-gap-'));
const out = { size: [390, 844], quality: 'low', cpu: CPU };
const errors = [];
try {
  const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  if (CPU > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU }); }
  const ev = (f, a) => page.evaluate(f, a);
  const t0 = Date.now();
  await page.goto(`${BASE}/prototypes/crownmarch/?q=low`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 300000, polling: 100 });
  out.titleSecs = (Date.now() - t0) / 1000;
  // a player reads the title a few seconds (the first prebakes run behind it)
  await page.waitForTimeout(4000);
  out.atPlay = await ev(() => ({ pending: window.gameEye.stats().pendingKinds, baked: [...window.crownmarch.units.army?.kinds?.keys?.() || []] }));
  await page.locator('[data-act=play]').first().tap();
  await page.waitForFunction(() => window.gameEye.state().mode === 'play');
  const speed = n => ev(n => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: n }), n);
  // normal play: the Warrior to the nearest lair
  const lair = await ev(() => { const a = window.crownmarch, h = a.units.byId.get(a.heroId); const L = a.M.lairs.filter(l => !l.hard).sort((p, q) => Math.hypot(p.x - h.x, p.z - h.z) - Math.hypot(q.x - h.x, q.z - h.z))[0]; a.units.order([h.id], L.x, L.z, 'amove'); return { x: L.x, z: L.z }; });
  await speed(6);
  const tN = Date.now();
  const follow = setInterval(() => ev(() => { const a = window.crownmarch, h = a.units.byId.get(a.heroId); if (h) a.jumpTo(h.x, h.z); }).catch(() => {}), 500);
  await page.waitForFunction(() => window.crownmarch.units.list.some(r => r && r.seat === -3 && !r.dead), null, { timeout: 180000, polling: 250 }).catch(() => {});
  await speed(1);
  await page.waitForTimeout(60000);
  clearInterval(follow);
  out.normal = await ev(() => ({ gaps: [...window.crownmarch.units.gaps], standIns: [...window.crownmarch.units.standIns] }));
  out.normalSecs = (Date.now() - tN) / 1000;
  // worst case: types nothing has baked, right by the camera
  const cam = await ev(() => { const a = window.crownmarch; return { x: a.cam.x, z: a.cam.z }; });
  const before = out.normal.gaps.length;
  for (const [kind, seat] of [['swordsman2', 0], ['archer2', 0], ['maceman', 0], ['keep_guard', -2], ['troll_crusher', -3]]) await ev(([kind, seat, x, z]) => window.crownmarch.units.test({ what: 'spawn', kind, n: 4, x, z, seatOf: seat }), [kind, seat, cam.x + 6, cam.z + 6]);
  await page.waitForFunction(n => window.crownmarch.units.gaps.length >= n + 5, before, { timeout: 120000, polling: 100 }).catch(() => {});
  out.worst = await ev(n => window.crownmarch.units.gaps.slice(n), before);
  await ctx.close();
} finally { try { rmSync(dir, { recursive: true, force: true }); } catch { /* busy a moment */ } }
out.errors = errors;
mkdirSync(join(HERE, '../tests/shots/r3'), { recursive: true });
writeFileSync(join(HERE, '../tests/shots/r3/bake-gap.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
