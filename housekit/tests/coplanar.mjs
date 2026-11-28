// House Kit z-fighting check (owner report #156, 2026-11-27: "a lot of z fighting in the corner" of a plaster house):
// finds triangles of DIFFERENT parts lying in one plane (same facing, < 3 mm apart) whose shapes overlap — exactly what
// flickers. Fails on any such pair on a wall, porch or door face that faces sideways (tops / bottoms buried inside other
// pieces never show). Needs the 8401 page server (kit pieces are GLBs).
//   flock /tmp/oathwild-browser.lock node housekit/tests/coplanar.mjs [arena_court|larkford] [houseId,...]
import { readFileSync } from 'node:fs';
import { chromium } from '/home/radgh/claude/playground/node_modules/playwright/index.mjs';
import { createTerrain } from '/home/radgh/claude/playground/prototypes/oathwild/js/world/terrain.js';
import { planTowns } from '/home/radgh/claude/playground/prototypes/oathwild/js/world/town.js';
import { houseInput } from '/home/radgh/claude/playground/housekit/js/describe.js';
const town = process.argv[2] || 'arena_court', only = process.argv[3] ? process.argv[3].split(',') : null;
const dir = town === 'arena_court' ? 'arena/' : '';
const J = p => JSON.parse(readFileSync('/home/radgh/claude/playground/prototypes/oathwild/data/' + dir + p, 'utf8'));
const T = createTerrain(J('map.json'));
const P = planTowns(T, J('towns.json'), { placements: J('placements.json'), npcs: J('npcs.json').npcs });
const houses = P.houses.filter(h => h.town === town && (!only || only.includes(h.id))).map(h => houseInput(h, { yards: P.yards, heightAt: (x, z) => T.heightAt(x, z) }));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.goto('http://localhost:8401/housekit/?mode=pieces');
const res = await p.evaluate(async houses => {
  const { loadHouseKit } = await import('/housekit/js/build.js');
  const { describeHouse } = await import('/housekit/js/describe.js');
  const kit = await loadHouseKit({ quality: 'medium' });
  const out = [];
  for (const { house, ctx } of houses) {
    const h = { ...house, at: [0, 0], facing: 0 };
    const d = describeHouse(h, kit.S, { quality: 'medium', ...ctx });
    const tris = [];   // [ax,ay,az,bx,...,part]
    d.parts.forEach((part, pi) => {
      const sink = kit.sink();
      kit.addParts(sink, [part], { at: h.at, facing: 0, y0: h.baseY ?? h.floorY });
      for (let i = 0; i < sink.n; i++) tris.push({ p: Array.from(sink.pos.slice(i * 9, i * 9 + 9)), pi });
    });
    // plane of each triangle
    const planes = tris.map(t => { const [ax, ay, az, bx, by, bz, cx, cy, cz] = t.p; const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return null; nx /= l; ny /= l; nz /= l; return { n: [nx, ny, nz], d: nx * ax + ny * ay + nz * az, area: l / 2 }; });
    const key = (pl) => `${Math.round(pl.n[0] * 50)},${Math.round(pl.n[1] * 50)},${Math.round(pl.n[2] * 50)}|${Math.round(pl.d * 100)}`;
    const buckets = new Map();
    tris.forEach((t, i) => { const pl = planes[i]; if (!pl || pl.area < 1e-4) return; const k = key(pl); (buckets.get(k) || buckets.set(k, []).get(k)).push(i); });
    // 2D overlap of two coplanar triangles (project to the plane's dominant axes); separating axis test
    const proj = (t, n) => { const ax = Math.abs(n[0]) > Math.abs(n[1]) && Math.abs(n[0]) > Math.abs(n[2]) ? 0 : Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2; const a = [0, 1, 2].filter(x => x !== ax); return [0, 1, 2].map(k => [t.p[k * 3 + a[0]], t.p[k * 3 + a[1]]]); };
    const sat = (A, B) => { for (const P of [A, B]) for (let i = 0; i < 3; i++) { const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % 3]; const nx = y2 - y1, ny = x1 - x2; let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity; for (const [x, y] of A) { const v = x * nx + y * ny; amin = Math.min(amin, v); amax = Math.max(amax, v); } for (const [x, y] of B) { const v = x * nx + y * ny; bmin = Math.min(bmin, v); bmax = Math.max(bmax, v); } const eps = 1e-4 * Math.hypot(nx, ny); if (amax <= bmin + eps || bmax <= amin + eps) return false; } return true; };
    const hits = new Map();
    for (const list of buckets.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = tris[list[i]], c = tris[list[j]]; if (a.pi === c.pi) continue;
      const pa = planes[list[i]], pc = planes[list[j]];
      if (pa.n[0] * pc.n[0] + pa.n[1] * pc.n[1] + pa.n[2] * pc.n[2] < 0.999) continue;   // same facing only (back-to-back faces never both show)
      if (Math.abs(pa.d - pc.d) > 0.003) continue;
      if (!sat(proj(a, pa.n), proj(c, pa.n))) continue;
      const pk = [d.parts[a.pi].tag || d.parts[a.pi].s, d.parts[c.pi].tag || d.parts[c.pi].s].sort().join(' × ');
      const k = pk + ` (${pa.n.map(v => v.toFixed(2)).join(',')})`;
      hits.set(k, (hits.get(k) || 0) + 1);
    }
    out.push({ id: house.id, style: house.style, parts: d.parts.length, tris: tris.length, hits: Object.fromEntries([...hits].sort((x, y) => y[1] - x[1])) });
  }
  return out;
}, houses);
let bad = 0;
for (const r of res) {
  const shown = Object.entries(r.hits).filter(([k]) => /wall|porch|door/.test(k) && !/base course/.test(k) && !/,-?1\.00,/.test(k));
  bad += shown.length;
  console.log(r.id, r.style, `${r.tris} tris`, shown.length ? 'Z-FIGHTING ' + JSON.stringify(Object.fromEntries(shown)) : 'ok');
}
await b.close();
process.exit(bad ? 1 : 0);
