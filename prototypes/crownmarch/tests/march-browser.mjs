#!/usr/bin/env node
// R1 acceptance in a real browser: 200 workers at the Crossing, all chosen with a dragged box (real mouse), sent with a
// right click across the brook and round Hawk Ridge (~300 m), the sim in its worker. Every 2 s the worker is asked
// where everyone is: the closest two bodies, anyone on a blocked cell, how many still walk. Passes when all stand,
// nobody was ever inside anybody (≥ 1.9 × the body radius apart) and nobody stood on a blocked cell. Pictures in
// tests/shots/r1/march-*.png, numbers in tests/shots/r1/march-browser.json.
//   node prototypes/crownmarch/tests/march-browser.mjs [--base http://localhost:8401] [--n 200]
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), N = +flag('--n', 200);
const OUT = join(HERE, 'shots', 'r1'); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
let result = null;
try {
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 820 } })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${BASE}/prototypes/crownmarch/?workers=${N}&soldiers=0&play=1`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play' && window.gameEye.state().units > 0, null, { timeout: 300000 });
  await page.evaluate(() => { const a = window.crownmarch; a.centreOnSelection(); a.cam.dist = 120; a.cam.yaw = 0; a.jumpTo(a.M.places.crossing.at[0], a.M.places.crossing.at[1]); });
  await page.waitForTimeout(2500);
  // a real box drag round everyone on screen
  await page.mouse.move(40, 90); await page.mouse.down(); await page.mouse.move(700, 450, { steps: 8 }); await page.mouse.move(1320, 780, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(400);
  const chosen = await page.evaluate(() => window.gameEye.state().selected);
  // right click on the ground at the far spot (screen point of (-100, -60))
  await page.evaluate(() => { const a = window.crownmarch; a.cam.dist = 300; a.jumpTo(30, 40); });
  await page.waitForTimeout(1500);
  const at = await page.evaluate(() => window.crownmarch.screenOf([-100, -60]));
  await page.mouse.click(at[0], at[1], { button: 'right' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(OUT, 'march-01-ordered.png') });
  let minD = Infinity, onBlocked = 0, t = 0, moving = N, samples = 0;
  for (; t < 400; t += 2) {
    const p = await page.evaluate(() => window.crownmarch.units.probe().then(r => ({ units: r.units, blocked: r.units.filter(u => window.crownmarch.M.grid.blockedAt(u.x, u.z, 0)).length })));
    const U = p.units; samples++;
    for (let i = 0; i < U.length; i++) for (let j = i + 1; j < U.length; j++) { const dx = U[i].x - U[j].x; if (dx > 1.2 || dx < -1.2) continue; const d = Math.hypot(dx, U[i].z - U[j].z); if (d < minD) minD = d; }
    onBlocked += p.blocked;
    moving = U.filter(u => u.state === 'move').length;
    if (t === 40) { await page.evaluate(() => { const a = window.crownmarch; a.centreOnSelection(); a.cam.dist = 90; }); await page.waitForTimeout(800); await page.screenshot({ path: join(OUT, 'march-02-under-way.png') }); }
    if (!moving && t > 10) break;
    await page.waitForTimeout(2000);
  }
  await page.evaluate(() => { const a = window.crownmarch; a.centreOnSelection(); a.cam.dist = 90; });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(OUT, 'march-03-arrived.png') });
  result = { units: N, chosenByBox: chosen, secs: t, stillMoving: moving, minDist: +minD.toFixed(3), radius: 0.42, onBlockedSamples: onBlocked, samples, errors };
} finally { await browser.close(); }
writeFileSync(join(OUT, 'march-browser.json'), JSON.stringify(result, null, 1));
console.log(JSON.stringify(result));
const ok = result && result.stillMoving === 0 && result.chosenByBox === N && result.minDist >= 0.42 * 1.9 && result.onBlockedSamples === 0 && !result.errors.length;
console.log(ok ? 'PASS' : 'FAIL'); process.exitCode = ok ? 0 : 1;
