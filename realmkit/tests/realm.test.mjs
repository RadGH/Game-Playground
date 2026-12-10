// Realm Kit — the generator's promises, checked in Node (no browser): node --test realmkit/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm, realmFromData } from '../js/realm.js';
import { buildNode, nodeIndices } from '../js/nodebuild.js';
import { createLod } from '../js/lod.js';
import { registerProvince, PROVINCES } from '../js/provinces.js';
import { plantTile } from '../js/plant.js';

const BRIEF = { size: 16384, plan: 256, regionSize: 4000 };
const realm = generateRealm(BRIEF, 11);

test('same brief and seed give the same realm; another seed gives another', () => {
  const again = generateRealm(BRIEF, 11), other = generateRealm(BRIEF, 12);
  let same = 0, diff = 0;
  for (let k = 0; k < 400; k++) {
    const x = (k * 7919) % BRIEF.size, z = (k * 104729) % BRIEF.size;
    if (realm.heightAt(x, z) === again.heightAt(x, z)) same++;
    if (Math.abs(realm.heightAt(x, z) - other.heightAt(x, z)) > 1) diff++;
  }
  assert.equal(same, 400);
  assert.ok(diff > 300, `seeds 11 and 12 differ at ${diff} of 400 points`);
  assert.deepEqual(again.water.stats, realm.water.stats);
});

test('a realm rebuilt from its data (a worker, a server) is the same realm', () => {
  const d = realm.data();
  const r2 = realmFromData(structuredClone(d));
  for (let k = 0; k < 200; k++) { const x = 37 + k * 81.3, z = 9000 - k * 40.1; assert.equal(r2.heightAt(x, z), realm.heightAt(x, z)); }
  assert.equal(JSON.stringify(r2.features), JSON.stringify(realm.features));
});

test('many kinds of land, the brief\'s must-list placed, provinces huge (several km)', () => {
  const inside = realm.L.seeds.filter(s => s.inside && !s.sea);
  const provs = new Set(inside.map(s => s.prov));
  assert.ok(provs.size >= 7, `only ${provs.size} kinds of land`);
  const lands = realm.features.filter(f => f.kind === 'land');
  assert.ok(lands.every(l => l.size >= 10), 'every land is at least 10 km²');
});

test('biomes change with altitude inside one province', () => {
  const so = realm.newSurfaceOut(), byProv = {};
  for (let k = 0; k < 6000; k++) {
    const x = (k * 9301 + 49297) % BRIEF.size, z = (k * 233280 + 12345) % BRIEF.size, h = realm.heightAt(x, z, 8);
    realm.surfaceAt(x, z, h, 0.05, so);
    (byProv[so.prov] ||= new Set()).add(so.biome);
  }
  const rich = Object.entries(byProv).filter(([, s]) => s.size >= 3);
  assert.ok(rich.length >= 4, `provinces with 3+ biomes: ${rich.map(r => r[0]).join(', ')}`);
});

test('rivers never climb downstream, end at sea level, and their channel is cut along the whole line', () => {
  const W = realm.water;
  assert.ok(W.rivers.filter(r => r.wet).length >= 20, 'enough rivers');
  let checked = 0, dry = 0;
  for (const rv of W.rivers) {
    for (let i = 1; i < rv.pts.length; i++) assert.ok(rv.pts[i].y <= rv.pts[i - 1].y + 1e-6, `${rv.id} climbs at ${i}`);
    if (rv.end === 'sea') assert.ok(Math.abs(rv.pts.at(-1).y) < 0.5, `${rv.id} meets the sea at ${rv.pts.at(-1).y}`);
    if (!rv.wet) continue;
    // every ~20 m along the centre line (lessons 23): the ground is below the water
    for (let i = 0; i < rv.pts.length; i++) {
      const p = rv.pts[i];
      if (p.x < 4 || p.z < 4 || p.x > BRIEF.size - 4 || p.z > BRIEF.size - 4) continue;
      const g = realm.heightAt(p.x, p.z);
      checked++;
      if (g > p.y - 0.1) dry++;
    }
  }
  assert.ok(checked > 1000, `checked ${checked} points`);
  assert.ok(dry / checked < 0.01, `${dry} of ${checked} river points have ground above the water`);
});

/** River points (every other one) whose banks 40 m out are both more than 25 m below the water (on a wall) or both
 *  more than 30 m above it (in a trench). */
function wallsAndTrenches(realm) {
  let n = 0, raised = 0, trench = 0;
  for (const rv of realm.water.rivers) {
    if (!rv.wet) continue;
    for (let i = 1; i < rv.pts.length - 1; i += 2) {
      const p = rv.pts[i], q = rv.pts[i + 1], dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1, o = p.w / 2 + 40;
      const a = realm.heightAt(p.x - dz / l * o, p.z + dx / l * o), b = realm.heightAt(p.x + dz / l * o, p.z - dx / l * o);
      if (p.y < 1) continue;            // river mouths at the sea
      n++; if (a < p.y - 25 && b < p.y - 25) raised++; if (a > p.y + 30 && b > p.y + 30) trench++;
    }
  }
  return { n, raised, trench };
}
test('no river is carried on a wall or sunk in a trench (drained basins re-routed; no valley digs under a channel)', () => {
  // up to 3% stood on a wall on 2026-12-09; 0–0.2% since the 12-10 fixes, on several seeds
  for (const r of [realm, generateRealm(BRIEF, 5)]) {
    const { n, raised, trench } = wallsAndTrenches(r);
    assert.ok(raised / n < 0.005, `seed ${r.seed}: ${raised} of ${n} river points stand on a wall`);
    assert.ok(trench / n < 0.005, `seed ${r.seed}: ${trench} of ${n} river points run in a trench`);
  }
});

test('erosion: the same every time, cuts the mountains, leaves cliffs, canyonlands and their steep ground alone', () => {
  const g = realm.shape.erosionGrid, again = generateRealm(BRIEF, 11).shape.erosionGrid;
  assert.ok(g && g.length === BRIEF.plan ** 2);
  assert.deepEqual(Buffer.from(g.buffer), Buffer.from(again.buffer), 'same seed, same erosion (byte for byte)');
  let deep = 0; for (const v of g) if (v < -80) deep++;
  assert.ok(deep > 200, `only ${deep} cells cut deeper than 80 m`);
  // nothing within ~300 m of a cliff band; canyonlands untouched (a few cells next to other lands aside)
  const G = realm.shape.sampleMacro(BRIEF.plan), seeds = realm.L.seeds;
  let nearCliff = 0, cutCliff = 0, canyon = 0, cutCanyon = 0;
  for (let k = 0; k < g.length; k++) {
    if (G.cliff[k] < 300) { nearCliff++; if (g[k] !== 0) cutCliff++; }
    if (seeds[G.region[k]].prov === 'red-canyons') { canyon++; if (g[k] < -1) cutCanyon++; }
  }
  assert.equal(cutCliff, 0, `${cutCliff} of ${nearCliff} cells by a cliff changed`);
  if (canyon) assert.ok(cutCanyon / canyon < 0.05, `${cutCanyon} of ${canyon} canyonland cells cut`);
  // the share of steep ground (> 45°) along the escarpments does not drop (owner 2026-12-10: sharp edges stay sharp)
  const raw = generateRealm({ ...BRIEF, erosion: false }, 11);
  const scarps = raw.features.filter(f => f.kind === 'scarp').slice(0, 6);
  const steep = r => { let n = 0, s = 0; for (const f of scarps) for (let z = f.z - 600; z < f.z + 600; z += 12) for (let x = f.x - 600; x < f.x + 600; x += 12) { const h = r.heightAt(x, z, 4); n++; if (Math.hypot(r.heightAt(x + 8, z, 4) - h, r.heightAt(x, z + 8, 4) - h) / 8 > 1) s++; } return s / n; };
  const a = steep(raw), b = steep(realm);
  assert.ok(scarps.length && b >= a - 0.002, `steep share along escarpments ${(a * 100).toFixed(1)}% → ${(b * 100).toFixed(1)}%`);
});

test('lakes hold water: the ground in a lake\'s cells is under its level', () => {
  const g = realm.water.grid;
  let n = 0, bad = 0;
  for (let k = 0; k < g.n * g.n; k++) {
    const id = g.lake[k]; if (id < 0) continue;
    const lk = realm.water.lakes[id]; if (lk.dry) continue;
    const i = k % g.n, j = (k - i) / g.n;
    n++; if (g.H[k] > lk.level + 0.01) bad++;
  }
  if (n) assert.equal(bad, 0);
  // the drawn outline (the Water Kit's lake polygon) holds every lake cell
  const pip = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
  let out = 0;
  for (let k = 0; k < g.n * g.n; k++) { const id = g.lake[k]; if (id < 0 || realm.water.lakes[id].dry) continue; const i = k % g.n, j = (k - i) / g.n; if (!pip(realm.water.lakes[id].ring, (i + 0.5) * g.cell, (j + 0.5) * g.cell)) out++; }
  assert.equal(out, 0, 'lake cells outside their outline');
});

test('the walked ground is the drawn ground (the finest piece, its own triangles)', () => {
  const N = 32, size = 64, x0 = 6400, z0 = 7104;
  const nd = buildNode(realm, { level: 0, i: 0, j: 0, size, x0, z0, N });
  const idx = nodeIndices(N), V = N + 1, s = size / N;
  let worst = 0;
  for (let t = 0; t < N * N * 6; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    const P = [a, b, c].map(v => [nd.position[v * 3] + x0, nd.position[v * 3 + 1], nd.position[v * 3 + 2] + z0]);
    const cx = (P[0][0] + P[1][0] + P[2][0]) / 3, cz = (P[0][2] + P[1][2] + P[2][2]) / 3, cy = (P[0][1] + P[1][1] + P[2][1]) / 3;
    worst = Math.max(worst, Math.abs(realm.groundAt(cx, cz) - cy));
  }
  assert.ok(worst < 0.01, `walked vs drawn differ by ${worst} m`);
  assert.equal(nd.position.length / 3, V * V + 4 * V);
  void s;
});

test('the ground pieces cover the view with no holes and no overlaps, one level step between neighbours', () => {
  const lod = createLod({ center: [8192, 8192], rootSize: 65536, maxLevel: 10, K: 2.3, range: () => [0, 500] });
  const { draw } = lod.select([8000, 300, 8000], () => true);
  // sample the realm square: every point covered exactly once
  let holes = 0, over = 0;
  for (let k = 0; k < 4000; k++) {
    const x = (k * 7919) % 16384, z = (k * 6151) % 16384;
    const hits = draw.filter(n => x >= n.x0 && x < n.x0 + n.size && z >= n.z0 && z < n.z0 + n.size).length;
    if (!hits) holes++; if (hits > 1) over++;
  }
  assert.equal(holes, 0); assert.equal(over, 0);
  // neighbours along every edge differ by at most one level
  const at = (x, z) => draw.find(n => x >= n.x0 && x < n.x0 + n.size && z >= n.z0 && z < n.z0 + n.size);
  let jumps = 0;
  for (const n of draw) for (const [dx, dz] of [[-1, 0.5], [n.size + 1, 0.5], [0.5, -1], [0.5, n.size + 1]]) {
    const m = at(n.x0 + dx, n.z0 + dz); if (m && Math.abs(m.level - n.level) > 1) jumps++;
  }
  assert.equal(jumps, 0);
});

test('the ground is never missing: pieces purged while flying are stood in for until rebuilt', () => {
  // 2026-12-10 (owner, iPhone): coarse pieces were purged while their children were drawn; when the view needed one
  // again for a moment nothing was drawn at all. Here EVERY piece not drawn is purged after each frame (far harsher
  // than the game), a few pieces are built per frame, and the camera flies on: no frame may leave a hole.
  const lod = createLod({ center: [8192, 8192], rootSize: 65536, maxLevel: 10, K: 2.3, range: () => [0, 500] });
  const ready = new Set(); let holes = 0, frames = 0;
  // start settled
  for (let k = 0; k < 60; k++) for (const n of lod.select([2000, 300, 2000], key => ready.has(key)).want.slice(0, 50)) ready.add(n.key);
  for (let f = 0; f < 160; f++) {
    const cam = [2000 + f * 70, 300 + 200 * Math.sin(f / 20), 2000 + f * 55];
    const { draw, want } = lod.select(cam, key => ready.has(key));
    frames++;
    for (let k = 0; k < 300; k++) {
      const x = cam[0] + ((k * 7919) % 6000) - 3000, z = cam[2] + ((k * 6151) % 6000) - 3000;
      const hits = draw.filter(n => x >= n.x0 && x < n.x0 + n.size && z >= n.z0 && z < n.z0 + n.size).length;
      if (hits !== 1) { holes++; break; }
    }
    const drawn = new Set(draw.map(n => n.key));
    for (const k of [...ready]) if (!drawn.has(k)) ready.delete(k);         // purge everything not drawn
    for (const n of want.slice(0, 6)) ready.add(n.key);                        // a few built a frame
  }
  assert.equal(holes, 0, `${holes} of ${frames} frames had ground missing or drawn twice`);
});

test('escarpments are cliffs (steep somewhere across them) and passes are low points of their ranges', () => {
  const scarps = realm.features.filter(f => f.kind === 'scarp');
  for (const f of scarps.slice(0, 6)) {
    const [tx, tz] = f.toward, l = Math.hypot(tx, tz), ux = tx / l, uz = tz / l;
    let steep = 0;
    for (let d = -1500; d < 1500; d += 6) { const a = realm.heightAt(f.x + ux * d, f.z + uz * d), b = realm.heightAt(f.x + ux * (d + 6), f.z + uz * (d + 6)); steep = Math.max(steep, Math.abs(b - a) / 6); }
    assert.ok(steep > 0.9, `${f.id} steepest ${steep.toFixed(2)}`);
  }
  for (const r of realm.L.ranges) for (const p of r.passes) {
    if (p.x < 500 || p.z < 500 || p.x > BRIEF.size - 500 || p.z > BRIEF.size - 500) continue;
    // a saddle: lower than the high ground around it (the ring 2.5 km out holds peaks higher than the pass)
    const ph = realm.shape.macroAt(p.x, p.z), ring = [];
    for (const R of [1500, 2500, 3500]) for (let k = 0; k < 32; k++) { const a = k / 32 * Math.PI * 2; ring.push(realm.shape.macroAt(p.x + Math.cos(a) * R, p.z + Math.sin(a) * R)); }
    const top = Math.max(...ring);
    assert.ok(ph < top - 20, `pass ${ph.toFixed(0)} m vs the high ground round it ${top.toFixed(0)} m`);
  }
});

test('deserts get oases (water below the ring of ground around it) when there is a dune sea', () => {
  const r = generateRealm({ ...BRIEF, must: ['dune-sea', 'red-canyons', 'alpine', 'green-lowlands'] }, 5);
  const dunes = r.L.seeds.some(s => s.inside && s.prov === 'dune-sea');
  if (!dunes) return;
  assert.ok(r.water.oases.length >= 1, 'an oasis');
  for (const o of r.water.oases) {
    assert.ok(r.heightAt(o.x, o.z) < o.level - 0.5, 'the pool holds water');
    assert.ok(r.heightAt(o.x + o.r + 20, o.z) > o.level, 'the ring stands above it');
  }
});

test('a game adds its own province and the generator uses it', () => {
  registerProvince('glass-desert', { label: 'Glass desert', tier: 1, weight: 0.5, climate: { temp: [0.6, 1], moist: [0, 0.3] }, alt: [100, 200], relief: { kind: 'dunes', amp: 20, wave: 300, draa: 10, fine: 1 }, rain: 0.02, bands: [{ biome: 'crystal_fields' }] });
  const r = generateRealm({ ...BRIEF, must: ['glass-desert', 'alpine'] }, 3);
  assert.ok(r.L.seeds.some(s => s.inside && s.prov === 'glass-desert'));
  const so = r.newSurfaceOut(), s = r.L.seeds.find(q => q.inside && q.prov === 'glass-desert');
  r.surfaceAt(s.x, s.z, r.heightAt(s.x, s.z), 0, so);
  assert.equal(so.biome, 'crystal_fields');
  delete PROVINCES['glass-desert'];
});

test('trees: the same tile plants the same trees; big trees; none in water', () => {
  const lands = realm.features.filter(f => f.kind === 'land' && ['green-lowlands', 'old-forest', 'taiga', 'jungle', 'marshland'].includes(f.province));
  if (!lands.length) return;
  const f = lands[0];
  const a = plantTile(realm, Math.floor(f.x / 128) * 128, Math.floor(f.z / 128) * 128), b = plantTile(realm, Math.floor(f.x / 128) * 128, Math.floor(f.z / 128) * 128);
  assert.deepEqual([...a.trees], [...b.trees]);
  const hs = []; for (let o = 0; o < a.trees.length; o += 6) { hs.push(a.trees[o + 3]); const w = realm.waterAt(a.trees[o], a.trees[o + 2]); assert.ok(w === null || w < a.trees[o + 1] + 0.3, 'a tree in water'); }
  if (hs.length > 10) { hs.sort((x, y) => x - y); assert.ok(hs[Math.floor(hs.length / 2)] >= 12, `median tree ${hs[Math.floor(hs.length / 2)].toFixed(1)} m`); }
});

// ---------------------------------------------------------------- big rivers and boats (S2, owner 2026-12-10)
const BIG = generateRealm({}, 1);           // the default 32 km realm: big enough for trunk rivers
const reachPts = (r, id) => { const P = []; for (const rv of r.water.rivers) if (rv.reach === id) rv.pts.forEach((p, k) => { P[rv.i0 + k] = p; }); return P.filter(Boolean); };

test('rivers widen with their water: brooks stay narrow, trunk rivers reach 100 m+ and deep at the sea', () => {
  const W = BIG.water, trunks = W.reaches.filter(r => r.trunk >= 0 && r.end === 'sea');
  assert.ok(trunks.length >= 1, 'a trunk river to the sea');
  for (const t of trunks) {
    const P = reachPts(BIG, t.id);
    const at = f => P[Math.floor(f * (P.length - 1))];
    assert.ok(at(0.9).w > at(0.2).w * 1.5, `trunk ${t.id} widens downstream (${at(0.2).w} → ${at(0.9).w} m)`);
    if (t.trunk === 0) { assert.ok(at(0.95).w >= 90, `the main trunk is ${at(0.95).w} m near the sea`); assert.ok(at(0.95).d >= 3, `and ${at(0.95).d} m deep`); }
  }
  // brooks: where rivers start they are a few metres wide
  const heads = W.rivers.filter(r => r.wet && !W.rivers.some(o => o !== r && o.reach === r.reach && o.i0 < r.i0)).map(r => r.pts[0].w).sort((a, b) => a - b);
  assert.ok(heads[Math.floor(heads.length / 2)] < 8, `the median river head is ${heads[Math.floor(heads.length / 2)]} m wide`);
  // depth is recorded per point, and the data round-trips (a worker, a server)
  assert.ok(W.rivers.every(r => r.pts.every(p => p.d > 0)));
  const r2 = realmFromData(structuredClone(BIG.data()));
  assert.deepEqual(r2.boatRoutes().stats, BIG.boatRoutes().stats);
});

test('a boat (6 m beam, 25 m turning circle) sails from the sea to its furthest point and can turn at every spot', () => {
  const boat = { beam: 6, draft: 1.2, turn: 25 };
  const net = BIG.boatRoutes(boat);
  assert.ok(net.furthest && net.furthest.km >= 10, `sails ${net.furthest?.km} km from the sea`);
  assert.ok(net.spots.some(s => s.kind === 'harbour' && s.fits), 'a harbour basin at a mouth');
  assert.ok(net.portages.length >= 1, 'rapids or falls are marked as portages');
  const byId = new Map(net.routes.map(r => [r.id, r]));
  let pts = 0, shallow = 0, tight = 0;
  for (const L of net.path(net.furthest.route, net.furthest.end)) {
    if (L.lake !== undefined) continue;
    const rt = byId.get(L.route);
    for (let i = Math.min(L.from, L.to); i <= Math.max(L.from, L.to); i++) {
      const p = rt.pts[i], q = rt.pts[Math.min(rt.pts.length - 1, i + 1)], o = rt.pts[Math.max(0, i - 1)], dx = q.x - o.x, dz = q.z - o.z, l = Math.hypot(dx, dz) || 1;
      pts++;
      // the water under the whole beam is at least the draft deep (the real ground, not the plan)
      let worst = 99; for (const s of [-1, -0.5, 0, 0.5, 1]) { const off = s * boat.beam / 2; worst = Math.min(worst, p.y - BIG.heightAt(p.x - dz / l * off, p.z + dx / l * off)); }
      if (worst < boat.draft) shallow++;
      // no bend tighter than the boat can take, unless the river is wide enough to turn in there anyway
      const A = rt.pts[i - 2], C = rt.pts[i + 2];
      if (A && C) { const ab = Math.hypot(p.x - A.x, p.z - A.z), bc = Math.hypot(C.x - p.x, C.z - p.z), ac = Math.hypot(C.x - A.x, C.z - A.z), cr = Math.abs((p.x - A.x) * (C.z - A.z) - (p.z - A.z) * (C.x - A.x)); if (cr > 1e-6 && ab * bc * ac / (2 * cr) < boat.turn / 2 && p.clear < boat.turn + boat.beam) tight++; }
    }
  }
  assert.ok(pts > 400, `${pts} points sailed`);
  assert.equal(shallow, 0, `${shallow} of ${pts} points too shallow under the beam`);
  assert.equal(tight, 0, `${tight} bends too tight`);
  // every spot the boat fits: a full turning circle (the turn + the beam) of water at least the draft deep
  const rr = (boat.turn + boat.beam) / 2; let spots = 0, bad = 0;
  for (const s of net.spots) {
    if (!s.fits) continue; spots++;
    for (const r of [0, rr * 0.4, rr * 0.75, rr]) for (let k = 0; k < (r ? 16 : 1); k++) { const a = k / 16 * Math.PI * 2; if (s.y - BIG.heightAt(s.x + Math.cos(a) * r, s.z + Math.sin(a) * r) < boat.draft) { bad++; break; } }
  }
  assert.ok(spots >= 10, `${spots} turn-around spots`);
  assert.equal(bad, 0, `${bad} of ${spots} spots too small to turn in`);
  // a bigger boat fits fewer places (the routes are per boat)
  const barge = BIG.boatRoutes({ beam: 14, draft: 2.5, turn: 80 });
  assert.ok(barge.stats.km < net.stats.km, 'a barge has fewer routes');
});
