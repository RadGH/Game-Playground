// Street geometry (lessons rules 22 + 25), measured from what the street builder DREW, in a real browser:
//   node prototypes/wyrmroad/tests/render-geometry.mjs [--base http://192.168.1.34:8401]
// For every building in all six chapters: the roof covers every wall (its footprint reaches past the walls on all four
// sides), the roof's base is the wall top, and the walls stand ON a surface (road, ground, quay) over their whole
// footprint — sampled every 0.5 m, never only at the centre — reaching down to it (no gap) and not buried by more than
// 0.3 m. Nothing stands in the river gap. Exits 1 on any failure.
import { chromium } from 'playwright';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://192.168.1.34:8401');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' || m.text().startsWith('batch:')) errors.push(m.text()); });
await page.goto(`${BASE}/prototypes/wyrmroad/tests/render/geometry.html`);
await page.waitForFunction(() => window.geometry, null, { timeout: 120000 });
const all = await page.evaluate(() => window.geometry);
await browser.close();

const fails = [], EAVE = 0.1, SEAT = 0.03, BURY = 0.3;
let count = 0;
for (const { chapter, buildings, grounds, gap } of all) {
  const groundAt = (x, z) => { let y = null; for (const g of grounds) if (x >= g.x0 - 1e-6 && x <= g.x1 + 1e-6 && z >= g.z0 - 1e-6 && z <= g.z1 + 1e-6) y = y == null ? g.y : Math.max(y, g.y); return y; };
  for (const b of buildings) {
    count++;
    const w = b.wall, r = b.roof, name = `${chapter} ${b.kind} at x ${w.x0.toFixed(1)}..${w.x1.toFixed(1)}`;
    if (!r) fails.push(`${name}: no roof`);
    else {
      if (r.x0 > w.x0 - EAVE || r.x1 < w.x1 + EAVE || r.z0 > w.z0 - EAVE || r.z1 < w.z1 + EAVE)
        fails.push(`${name}: roof ${r.x0.toFixed(2)}..${r.x1.toFixed(2)} × ${r.z0.toFixed(2)}..${r.z1.toFixed(2)} does not overhang walls ${w.x0.toFixed(2)}..${w.x1.toFixed(2)} × ${w.z0.toFixed(2)}..${w.z1.toFixed(2)}`);
      if (Math.abs(r.y0 - w.y1) > SEAT) fails.push(`${name}: roof base ${r.y0.toFixed(2)} is not the wall top ${w.y1.toFixed(2)}`);
    }
    if (gap && w.x1 > gap[0] && w.x0 < gap[1]) fails.push(`${name}: stands in the river`);
    let bad = null;
    for (let x = w.x0; x <= w.x1 + 1e-6 && !bad; x += Math.min(0.5, (w.x1 - w.x0) / 2)) for (let z = w.z0; z <= w.z1 + 1e-6; z += Math.min(0.5, (w.z1 - w.z0) / 2)) {
      const g = groundAt(x, z);
      if (g == null) { bad = `nothing under it at (${x.toFixed(1)}, ${z.toFixed(1)}) — floating`; break; }
      if (w.y0 > g + 1e-3) { bad = `a ${(w.y0 - g).toFixed(2)} m gap under it at (${x.toFixed(1)}, ${z.toFixed(1)})`; break; }
      if (g - w.y0 > BURY) { bad = `buried ${(g - w.y0).toFixed(2)} m at (${x.toFixed(1)}, ${z.toFixed(1)})`; break; }
    }
    if (bad) fails.push(`${name}: ${bad}`);
  }
}
// R6: the kit pieces (House Kit houses, fences, lamps, yard pieces — their colliders are what the kit drew) never stand
// on the road, in the river gap (a mill's wheel turns in it), or inside a code-built building (lessons rules 22, 76, 83)
let kitCount = 0;
for (const { chapter, buildings, gap, kitBoxes } of all) {
  for (const b of kitBoxes || []) {
    kitCount++;
    const c = Math.abs(Math.cos(b.yaw)), s = Math.abs(Math.sin(b.yaw)), hx = (b.w * c + b.d * s) / 2, hz = (b.w * s + b.d * c) / 2;
    const x0 = b.at[0] - hx, x1 = b.at[0] + hx, z0 = b.at[1] - hz, z1 = b.at[1] + hz, name = `${chapter} kit ${b.kind || 'piece'} at x ${b.at[0].toFixed(1)} z ${b.at[1].toFixed(1)}`;
    if (z1 > -3.0 && z0 < 3.0 && b.y1 > 0.05) fails.push(`${name}: on the road (z ${z0.toFixed(2)}..${z1.toFixed(2)})`);
    if (gap && b.kind !== 'mill wheel' && x1 > gap[0] && x0 < gap[1] && b.y1 - b.y0 > 1) fails.push(`${name}: in the river gap`);
    if (b.y1 - b.y0 > 2.5) for (const w of buildings) { const W = w.wall; if (x1 > W.x0 + 0.1 && x0 < W.x1 - 0.1 && z1 > W.z0 + 0.1 && z0 < W.z1 - 0.1) fails.push(`${name}: inside the code ${w.kind} at x ${W.x0.toFixed(1)}`); }
  }
}
// R6b.4: nothing in front of the road covers a fighter — every plant, stone and log there stays under the line from the
// desktop camera to a fighter's feet on the road's front edge (js/render/kitstreet.js frontRoom)
let frontCount = 0;
const frontRoom = z => (z <= 2.9 ? Infinity : 0.25 + (z - 2.9) * 0.38);
for (const { chapter, front } of all) for (const p of front || []) {
  frontCount++;
  if (p.h > frontRoom(p.z) + 0.02) fails.push(`${chapter}: ${p.kind} in front of the road at z ${p.z.toFixed(2)} is ${p.h.toFixed(2)} m tall (room ${frontRoom(p.z).toFixed(2)} m): it covers the fight`);
}
const perCh = all.map(o => `${o.chapter} ${o.buildings.length}`).join(', ');
if (errors.length) fails.push(...errors.map(e => 'console: ' + e));
if (fails.length) { console.log(`FAIL (${fails.length}) over ${count} buildings (${perCh}):\n` + fails.join('\n')); process.exit(1); }
console.log(`ok: ${count} buildings + ${kitCount} kit pieces + ${frontCount} front plants under the fighters' line (${perCh}) — every roof covers its walls and sits on the wall top; every wall stands on the ground`);
