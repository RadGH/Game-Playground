// Realm Kit H4 (2026-12-12, for Farhaul) — the player edits layer (README "The player edits layer (H4)"): pads and
// graded road corridors carved last into the one height, so the drawn ground, the walker and Drive Kit's patch agree;
// trees, grass and rocks cleared on an edit; remove = the old ground exactly; the list survives a reload.
//   node --test realmkit/tests/h4.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm, realmFromData } from '../js/realm.js';
import { createGroundEdits, planPad, planRoad, EDIT_RULES, GROUND_EDITS_FORMAT } from '../js/groundedits.js';
import { buildNode } from '../js/nodebuild.js';
import { plantTile, EDIT_CLEAR, isShrub, editUnder } from '../js/plant.js';
import { detailTile, DETAIL_TILE, ITEM, PROP_KINDS, rockId } from '../js/detail.js';
import { latticeHeights } from '../js/nodebuild.js';
import { createDrive } from '../../drivekit/js/drive.js';

const SEEDS = [1, 2, 3];
const realms = SEEDS.map(s => generateRealm({ size: 8192 }, s));

/** A seeded random. */
const rnd = seed => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const dry = (realm, x, z) => realm.waterAt(x, z) === null && realm.surfaceAt(x, z, realm.heightAt(x, z), 0, realm.newSurfaceOut()).town < 0.05;

/** Up to n planned edits (ok ones only) at random dry places in the middle 6 km: roads and pads, mixed. */
function randomEdits(realm, seed, n) {
  const r = rnd(seed), out = [];
  for (let tries = 0; out.length < n && tries < 400; tries++) {
    const x = 1000 + r() * 6000, z = 1000 + r() * 6000;
    if (r() < 0.6) {
      const a = r() * 6.283, L = 40 + r() * 80, bend = (r() - 0.5) * 1.2, w = 3 + r() * 4;
      const pts = [[x, z], [x + Math.cos(a) * L / 2, z + Math.sin(a) * L / 2], [x + Math.cos(a) * L / 2 + Math.cos(a + bend) * L / 2, z + Math.sin(a) * L / 2 + Math.sin(a + bend) * L / 2]];
      if (!pts.every(([px, pz]) => dry(realm, px, pz))) continue;
      const p = planRoad(realm, { pts, w });
      if (p.ok) out.push(realm.edits.add(p.rec));
    } else {
      if (!dry(realm, x, z)) continue;
      const p = planPad(realm, { x, z, w: 8 + r() * 16, d: 8 + r() * 16, yaw: r() * 3.14 });
      if (p.ok) out.push(realm.edits.add(p.rec));
    }
  }
  return out;
}

/** Points every 0.5 m along an edit: a road's centre line and both edges; a pad's middle lines, diagonals and edges. */
function along(rec) {
  const out = [];
  const line = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.floor(L / 0.5)); for (let k = 0; k <= n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); };
  if (rec.kind === 'road') {
    const p = rec.pts, hw = rec.w / 2 - 0.05;
    for (let i = 0; i + 3 < p.length; i += 3) {
      const dx = p[i + 3] - p[i], dz = p[i + 4] - p[i + 1], L = Math.hypot(dx, dz) || 1, nx = -dz / L * hw, nz = dx / L * hw;
      for (const s of [-1, 0, 1]) line(p[i] + nx * s, p[i + 1] + nz * s, p[i + 3] + nx * s, p[i + 4] + nz * s);
    }
  } else {
    const c = Math.cos(rec.yaw), s = Math.sin(rec.yaw), at = (u, v) => [rec.x + u * c - v * s, rec.z + u * s + v * c], hw = rec.w / 2 - 0.05, hd = rec.d / 2 - 0.05;
    for (const [a, b] of [[[-hw, 0], [hw, 0]], [[0, -hd], [0, hd]], [[-hw, -hd], [hw, hd]], [[-hw, hd], [hw, -hd]], [[-hw, -hd], [hw, -hd]], [[-hw, hd], [hw, hd]]]) line(...at(...a), ...at(...b));
  }
  return out;
}

/** The DRAWN ground: the finest ground piece (64 m, 32 squares, 2 m) built as the workers build it, its own triangles. */
function drawnGround(realm) {
  const nodes = new Map(), LEAF = 64;
  return (x, z) => {
    const i = Math.floor(x / LEAF), j = Math.floor(z / LEAF), key = i + ':' + j;
    let nd = nodes.get(key);
    if (!nd) { nd = buildNode(realm, { level: 99, i, j, size: LEAF, x0: i * LEAF, z0: j * LEAF, N: 32 }); nodes.set(key, nd); }
    const s = 2, V = 33, gx = (x - nd.x0) / s, gz = (z - nd.z0) / s, a = Math.min(31, Math.floor(gx)), b = Math.min(31, Math.floor(gz)), u = gx - a, v = gz - b;
    const H = (aa, bb) => nd.position[(bb * V + aa) * 3 + 1];
    const h00 = H(a, b), h10 = H(a + 1, b), h01 = H(a, b + 1), h11 = H(a + 1, b + 1);
    return u >= v ? h00 + (h10 - h00) * u + (h11 - h10) * v : h00 + (h11 - h01) * u + (h01 - h00) * v;
  };
}

test('the edits list: add / remove / list / onChange, ids, rounding, JSON round trip', () => {
  const E = createGroundEdits(), seen = [];
  const off = E.onChange(e => seen.push(e.type + ':' + (e.rec?.id ?? '')));
  const a = E.add({ kind: 'pad', x: 10.123, z: 20.456, w: 8, d: 6, yaw: 0.31234567, y: 5.555 });
  assert.equal(a.id, 'e1'); assert.equal(a.x, 10.12); assert.equal(a.y, 5.56); assert.equal(a.yaw, 0.3123);
  const b = E.add({ id: 'road-7', kind: 'road', w: 4, pts: [0, 0, 1, 50, 0, 2] });
  const c = E.add({ kind: 'pad', x: 0, z: 0, w: 4, d: 4, y: 0 });
  assert.equal(c.id, 'e2');
  assert.throws(() => E.add({ id: 'e1', kind: 'pad', x: 0, z: 0, w: 4, d: 4, y: 0 }), /taken/);
  assert.throws(() => E.add({ kind: 'hill' }), /kind/);
  assert.throws(() => E.add({ kind: 'road', pts: [0, 0, 1] }), /two points/);
  assert.deepEqual(E.list().map(r => r.id), ['e1', 'road-7', 'e2']);
  assert.equal(E.remove('road-7'), true); assert.equal(E.remove('nope'), false);
  const j = JSON.parse(JSON.stringify(E.toJSON()));
  assert.equal(j.format, GROUND_EDITS_FORMAT);
  const F = createGroundEdits(j);
  assert.deepEqual(F.list(), E.list());
  assert.throws(() => F.load({ format: 'other/9', edits: [] }), /format/);
  off(); E.add({ kind: 'pad', x: 1, z: 1, w: 2, d: 2, y: 0 });
  assert.deepEqual(seen, ['add:e1', 'add:road-7', 'add:e2', 'remove:road-7']);
  // small enough to sync: a 120 m road is a few hundred bytes
  const R = realms[0], p = planRoad(R, { pts: [[3000, 3000], [3060, 3030], [3120, 3020]], w: 4 });
  assert.ok(JSON.stringify(p.rec).length < 600, JSON.stringify(p.rec).length + ' bytes');
});

test('a pad is flat at its height, a road on its profile; banks 1 : 1.5; cut / fill within 6 m', () => {
  const R = realms[0];
  // a sloping spot a pad fits on (some cut and some fill, both within the limit)
  let pad = null;
  for (let k = 0; k < 200 && !(pad?.ok && pad.cut > 1 && pad.fill > 1); k++) pad = planPad(R, { x: 2500 + (k % 20) * 150, z: 2500 + Math.floor(k / 20) * 150, w: 16, d: 12, yaw: 0.4 });
  assert.ok(pad.ok && pad.cut > 1, pad.reason || 'a slope');
  R.edits.add(pad.rec);
  try {
    for (const [x, z] of along(pad.rec)) assert.ok(Math.abs(R.heightAt(x, z) - pad.rec.y) < 1e-9, 'pad flat');
    // a bank: from the core's edge outward the ground moves 1 m vertically per 1.5 m (where it was cut or filled)
    const c = Math.cos(0.4), s = Math.sin(0.4);
    for (const d of [1, 2, 3]) {
      const x = pad.rec.x + (8 + d) * c, z = pad.rec.z + (8 + d) * s, raw = R.edits.suspend(() => R.heightAt(x, z)), h = R.heightAt(x, z);
      const band = d / EDIT_RULES.bank;
      if (Math.abs(raw - pad.rec.y) > band) assert.ok(Math.abs(Math.abs(h - pad.rec.y) - band) < 1e-6, `bank at ${d} m: ${h - pad.rec.y} vs ±${band}`);
      else assert.equal(h, raw, 'inside the bank line the ground is untouched');
    }
  } finally { R.edits.clear(); }
  for (const R2 of realms) {
    const E = randomEdits(R2, 11, 12), roads = E.filter(e => e.kind === 'road');
    assert.ok(roads.length >= 3, 'some roads');
    for (const rec of roads) {
      const q = rec.pts, raw = (x, z) => R2.edits.suspend(() => R2.heightAt(x, z));
      for (let i = 0; i < q.length; i += 3) {
        assert.ok(Math.abs(R2.heightAt(q[i], q[i + 1]) - q[i + 2]) < 0.02 || R2.edits.list().indexOf(rec) < R2.edits.count - 1, 'road on its profile');
        assert.ok(Math.abs(raw(q[i], q[i + 1]) - q[i + 2]) <= EDIT_RULES.maxCut + 0.05, 'cut / fill ≤ 6 m');
      }
      for (let i = 3; i < q.length; i += 3) { const L = Math.hypot(q[i] - q[i - 3], q[i + 1] - q[i - 2]); if (L > 0.5) assert.ok(Math.abs(q[i + 2] - q[i - 1]) / L <= EDIT_RULES.grade + 0.006, 'graded'); }
    }
    R2.edits.clear();
  }
});

test('drawn == walked == driven at every 0.5 m along 20 random edits on 3 seeds (< 5 cm)', async () => {
  const report = [];
  for (const [k, R] of realms.entries()) {
    const E = randomEdits(R, 100 + k, 20);
    assert.equal(E.length, 20, `seed ${SEEDS[k]}: 20 edits planned`);
    const drawn = drawnGround(R);
    const ground = { heightAt: (x, z) => R.groundAt(x, z), rows: (x0, z0, s, n, j0, j1) => latticeHeights(R, x0, z0 + j0 * s, s, n, j1 - j0) };
    const D = await createDrive({ ground });
    const v = D.addVehicle('jeep', null, { at: [4096, 4096], yaw: 0 });
    let worst = 0, worstDrive = 0, n = 0;
    for (const rec of E) {
      const P = along(rec), cx = P.reduce((s, p) => s + p[0], 0) / P.length, cz = P.reduce((s, p) => s + p[1], 0) / P.length;
      v.patch.at(cx, cz);
      for (const [x, z] of P) {
        const a = drawn(x, z), b = R.groundAt(x, z), c = D.groundY(v, x, z);
        assert.ok(c !== null, 'on the patch');
        worst = Math.max(worst, Math.abs(a - b)); worstDrive = Math.max(worstDrive, Math.abs(a - c), Math.abs(b - c)); n++;
      }
    }
    D.dispose();
    report.push(`seed ${SEEDS[k]}: ${n} points, drawn-walked ${(worst * 100).toFixed(2)} cm, driven ${(worstDrive * 100).toFixed(2)} cm`);
    assert.ok(worst < 0.05 && worstDrive < 0.05, report.at(-1));
    R.edits.clear();
  }
  console.log('  ' + report.join('\n  '));
});

test('removing an edit gives the old ground exactly (heights, walked ground, trees, grass, rocks)', () => {
  const R = realms[1], x = 3900, z = 4200;
  const box = [], step = 1.7;
  for (let zz = z - 90; zz <= z + 90; zz += step) for (let xx = x - 90; xx <= x + 140; xx += step) box.push([xx, zz]);
  const before = box.map(([a, b]) => [R.heightAt(a, b), R.groundAt(a, b), R.heightAt(a, b, 16)]);
  const t0 = plantTile(R, 3840, 4096, 128), d0 = detailTile(R, 3904, 4160);
  const p = planRoad(R, { pts: [[x, z], [x + 60, z + 20], [x + 120, z - 10]], w: 5 });
  const pad = planPad(R, { x: x + 30, z: z + 40, w: 14, d: 10, yaw: 1 });
  const ids = [R.edits.add(p.rec).id, R.edits.add(pad.rec).id];
  let changed = 0; box.forEach(([a, b], i) => { if (R.heightAt(a, b) !== before[i][0]) changed++; });
  assert.ok(changed > 200, `the edits changed the ground (${changed} points)`);
  for (const id of ids) R.edits.remove(id);
  box.forEach(([a, b], i) => { assert.equal(R.heightAt(a, b), before[i][0]); assert.equal(R.groundAt(a, b), before[i][1]); assert.equal(R.heightAt(a, b, 16), before[i][2]); });
  const t1 = plantTile(R, 3840, 4096, 128), d1 = detailTile(R, 3904, 4160);
  assert.deepEqual([...t1.trees], [...t0.trees]); assert.deepEqual([...t1.drawn], [...t0.drawn]);
  assert.deepEqual([...d1.h], [...d0.h]); assert.deepEqual([...d1.mask], [...d0.mask]); assert.deepEqual([...d1.items], [...d0.items]);
});

test('no tree, shrub or grass on an edit; nothing else moves; what was cleared is listed', () => {
  const R = realms[0];
  // a wooded spot near the middle: the tile with the most trees
  let best = null;
  for (let j = 24; j < 40; j += 2) for (let i = 24; i < 40; i += 2) { const t = plantTile(R, i * 128, j * 128, 128); if (!best || t.trees.length > best.t.trees.length) best = { i, j, t }; }
  const tx = best.i * 128, tz = best.j * 128, before = best.t;
  assert.ok(before.trees.length / 6 > 30, `a wood (${before.trees.length / 6} trees)`);
  const road = planRoad(R, { pts: [[tx + 10, tz + 30], [tx + 118, tz + 70]], w: 5, grade: 0.3 });
  const pad = planPad(R, { x: tx + 64, z: tz + 100, w: 20, d: 14 });
  R.edits.add(road.rec); R.edits.add(pad.rec);
  try {
    const after = plantTile(R, tx, tz, 128);
    assert.ok(after.cleared.length > 3, `cleared ${after.cleared.length}`);
    const key = (a, o, kinds) => kinds[a[o + 5]] + '@' + a[o].toFixed(2) + ',' + a[o + 2].toFixed(2);
    const was = new Map(); for (let o = 0; o < before.trees.length; o += 6) was.set(key(before.trees, o, before.kinds), before.trees[o + 1]);
    for (let o = 0; o < after.trees.length; o += 6) {
      const k = key(after.trees, o, after.kinds), x = after.trees[o], z = after.trees[o + 2];
      assert.ok(was.has(k), 'no new tree: ' + k);
      assert.equal(R.edits.at(x, z, R.heightAt(x, z)).on, false, 'no tree on an edit');
      assert.equal(editUnder(R, x, z, isShrub(after.kinds[after.trees[o + 5]].split('|')[0]) ? EDIT_CLEAR.shrub : EDIT_CLEAR.tree), null, 'no tree within its clearance of an edit (4 m, a shrub 2 m: the dirt is drawn that far)');
      assert.ok(Math.abs(after.trees[o + 1] - R.heightAt(x, z, 4)) < 1e-4, 'stands on the edited ground');
    }
    assert.equal(after.trees.length / 6 + after.cleared.length, before.trees.length / 6, 'every tree kept or cleared');
    for (const [x, z, k] of after.cleared) assert.ok(was.has(k + '@' + x.toFixed(2) + ',' + z.toFixed(2)));
    // grass: none at any lattice point on an edit; rocks and props: none on an edit, the rest exactly where they were
    let onPts = 0;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const dx = tx + i * DETAIL_TILE, dz = tz + j * DETAIL_TILE, d = detailTile(R, dx, dz), b0 = R.edits.suspend(() => detailTile(R, dx, dz));
      for (let b = 0; b < d.cells; b++) for (let a = 0; a < d.cells; a++) {
        const x = dx + a * d.step, z = dz + b * d.step, o = b * d.cells + a;
        if (R.edits.at(x, z, d.h[o]).on) { onPts++; assert.equal(d.mask[o * 4], 0, 'no grass on an edit'); }
      }
      const it = d.items, kept = new Set(); for (let o = 0; o < it.length; o += ITEM) kept.add([...it.subarray(o, o + ITEM)].join(','));
      const all = new Set(); for (let o = 0; o < b0.items.length; o += ITEM) all.add([...b0.items.subarray(o, o + ITEM)].join(','));
      for (const k of kept) assert.ok(all.has(k), 'a rock or prop moved or was added');
      for (let o = 0; o < it.length; o += ITEM) assert.equal(R.edits.at(it[o], it[o + 2], R.heightAt(it[o], it[o + 2])).on, false, 'nothing lies on an edit');
    }
    assert.ok(onPts > 100, `grass checked at ${onPts} points on the edits`);
    // a cleared rock stays gone when its edit is removed (realm.clearedRocks, from the felled list)
    const d = detailTile(R, tx, tz), b0 = R.edits.suspend(() => detailTile(R, tx, tz));
    if (d.cleared.length) {
      R.clearedRocks = new Set(d.cleared.map(([x, z, kind]) => rockId(x, z, kind)));
      R.edits.clear();
      const again = detailTile(R, tx, tz);
      assert.equal(again.items.length / ITEM, b0.items.length / ITEM - d.cleared.length, 'cleared rocks stay gone');
      R.clearedRocks = null;
    }
  } finally { R.edits.clear(); }
});

test('edits survive a reload (the list through JSON into a realm rebuilt from its data)', () => {
  const R = realms[2], E = randomEdits(R, 7, 8);
  const pts = []; for (const rec of E) pts.push(...along(rec).filter((_, i) => i % 17 === 0));
  const want = pts.map(([x, z]) => R.groundAt(x, z));
  const saved = JSON.stringify(R.edits.toJSON());
  const back = realmFromData(structuredClone(R.data()));
  assert.equal(back.edits.count, 0, 'realm data holds no edits (the game saves them)');
  back.edits.load(JSON.parse(saved));
  pts.forEach(([x, z], i) => assert.equal(back.groundAt(x, z), want[i]));
  R.edits.clear();
});

test('no edits: the realm is what it was (the edit layer adds nothing)', () => {
  const R = realms[0], probe = [];
  for (let k = 0; k < 400; k++) probe.push([(k * 7919) % 8192, (k * 104729) % 8192]);
  const a = probe.map(([x, z]) => R.heightAt(x, z));
  R.shape.setEdits(null);
  const b = probe.map(([x, z]) => R.heightAt(x, z));
  R.shape.setEdits(R.edits);
  assert.deepEqual(a, b);
  const t = plantTile(R, 4096, 4096, 128);
  assert.deepEqual(t.cleared, []);
});

test("Drive Kit's patch follows an edit laid under a parked vehicle (part of the patch sampled again)", async () => {
  const R = realms[0], x = 4300, z = 3700;
  const ground = { heightAt: (a, b) => R.groundAt(a, b), rows: (x0, z0, s, n, j0, j1) => latticeHeights(R, x0, z0 + j0 * s, s, n, j1 - j0) };
  const D = await createDrive({ ground });
  const v = D.addVehicle('jeep', null, { at: [x, z], yaw: 0 });
  const p = planRoad(R, { pts: [[x - 50, z - 10], [x + 60, z + 15]], w: 5, grade: 0.3 });
  const rec = R.edits.add(p.rec);
  try {
    const pts = along(rec);
    const before = Math.max(...pts.map(([a, b]) => Math.abs(D.groundY(v, a, b) - R.groundAt(a, b))));
    const n = D.refreshGround(...R.edits.bounds(rec));
    assert.equal(n, 1);
    const after = Math.max(...pts.map(([a, b]) => Math.abs(D.groundY(v, a, b) - R.groundAt(a, b))));
    assert.ok(before > 0.05, `the old patch was off (${before.toFixed(2)} m)`);
    assert.ok(after < 0.05, `the patch now matches (${after.toFixed(3)} m)`);
  } finally { D.dispose(); R.edits.clear(); }
});
