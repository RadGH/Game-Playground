// node --test prototypes/oathwild/tests/world/map.test.mjs
// The ground: same seed = same map; places on walkable, dry, gentle ground; roads walked every 2 m (lessons rule 23)
// stay out of deep water except on a bridge or a ford; every crossing declared and built (rule 24); roads connect;
// everything reachable on foot from the spawn; level bands sit inside their region's range.
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { W } from './setup.mjs';
import { createTerrain, reachableFrom, meshIndex, segDist } from '../../js/world/terrain.js';

const T = W.terrain, map = W.data.map;

test('same map file + same seed = the same ground; another seed differs', () => {
  const a = createTerrain(map), b = createTerrain(map), c = createTerrain(map, { seed: map.seed + 1 });
  assert.deepEqual(a.grid.heights, b.grid.heights);
  assert.deepEqual(a.biomeGrid.ids, b.biomeGrid.ids);
  assert.notDeepEqual(a.grid.heights, c.grid.heights);
  assert.deepEqual(a.bridges.map(x => x.deck), b.bridges.map(x => x.deck));
});

test('js/world is pure: no DOM, three.js, sockets or files (boot.js alone reads files)', () => {
  const dir = new URL('../../js/world/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    assert.ok(!/\b(document|window)\./.test(src), `${f} touches the DOM`);
    assert.ok(!/from ['"](three|ws|node:)/.test(src), `${f} imports three/ws/node`);
    if (f !== 'boot.js') assert.ok(!/node:fs|fetch\(/.test(src), `${f} reads files`);
  }
});

test('heightAt matches the mesh: the two triangles of a cell are cut the way meshIndex cuts them (rule 22)', () => {
  const { nx, cell, minX, minZ, heights } = T.grid;
  const idx = meshIndex(3, 3);
  assert.deepEqual([...idx.slice(0, 6)], [0, 3, 1, 1, 3, 4]);
  for (const [i, k] of [[100, 100], [300, 200], [450, 120]]) {
    const x0 = minX + i * cell, z0 = minZ + k * cell;
    const h = (a, b) => heights[(k + b) * nx + i + a];
    // vertices are exact; the midpoint of the cut diagonal is the average of its two ends
    assert.equal(T.heightAt(x0, z0), h(0, 0));
    assert.ok(Math.abs(T.heightAt(x0 + cell / 2, z0 + cell / 2) - (h(0, 1) + h(1, 0)) / 2) < 1e-4);
  }
});

test('every place stands on walkable, dry ground; levelled places are flat enough to build on', () => {
  for (const p of Object.values(T.places)) {
    assert.ok(T.walkable(...p.at), `${p.id} not walkable`);
    const w = T.waterAt(...p.at);
    assert.ok(!w || w.depth <= 0, `${p.id} is in water`);
    if (p.flat) assert.ok(T.slopeAt(...p.at) < 10, `${p.id} slope ${T.slopeAt(...p.at)}`);
    assert.equal(T.regionAt(...p.at), p.region, `${p.id} region`);
  }
});

test('roads walked every 2 m: never in deep water off a deck, never too steep, decks above both banks', () => {
  const bad = [];
  for (const r of T.roads) {
    for (const [i, p] of r.pts.entries()) {
      const w = T.walkHeightAt(p.x, p.z);
      if (w.on === 'water' && w.depth > map.limits.wadeDepth) bad.push(`${r.id} in deep water at ${Math.round(p.x)},${Math.round(p.z)}`);
      if (!T.walkable(p.x, p.z)) bad.push(`${r.id} not walkable at ${Math.round(p.x)},${Math.round(p.z)}`);
      if (i && !p.zone && !r.pts[i - 1].zone) {
        const grade = Math.abs(p.y - r.pts[i - 1].y) / Math.max(0.1, p.s - r.pts[i - 1].s);
        if (grade > map.limits.roadMaxGrade + 0.02) bad.push(`${r.id} grade ${grade.toFixed(2)} at ${Math.round(p.x)},${Math.round(p.z)}`);
      }
      // the road surface the client draws is the walked ground (off decks)
      if (!p.zone && Math.abs(T.heightAt(p.x, p.z) - p.y) > 0.35) bad.push(`${r.id} drawn ${p.y} vs ground ${T.heightAt(p.x, p.z).toFixed(2)} at ${Math.round(p.x)},${Math.round(p.z)}`);
    }
  }
  assert.deepEqual(bad.slice(0, 12), []);
  for (const b of T.bridges.filter(x => x.kind === 'bridge')) {
    for (const end of [b.a, b.b]) assert.ok(Math.abs(b.deck - T.heightAt(...end)) <= 0.25, `${b.id} deck end not flush with its bank (a step a walker cannot take)`);
    assert.ok(b.deck > b.surface + 1, `${b.id} deck too close to the water`);
  }
  for (const b of T.bridges.filter(x => x.kind === 'ford')) assert.ok(b.surface - b.deck <= map.limits.wadeDepth, `${b.id} too deep to wade`);
});

test('every road/river crossing is a declared bridge or ford, and every declared one is built', () => {
  assert.deepEqual(T.bridges.filter(b => b.kind === 'undeclared').map(b => b.id), []);
  assert.deepEqual(map.crossings.map(c => c.id).sort(), T.bridges.map(b => b.id).sort());
  for (const b of T.bridges) {
    // a bridge faces along its road (rule 24): the deck runs within 20 degrees of the road direction at the crossing
    const r = T.roads.find(x => x.id === b.road);
    const q = r.pts.findIndex(p => Math.hypot(p.x - b.at[0], p.z - b.at[1]) < 2.1);
    const dir = Math.atan2(r.pts[q + 1].x - r.pts[q].x, r.pts[q + 1].z - r.pts[q].z);
    const diff = Math.abs(((dir - b.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    assert.ok(diff < 0.35 || Math.abs(diff - Math.PI) < 0.35, `${b.id} turned ${diff}`);
  }
});

test('the roads make one network from Larkford, and every place is within 80 m of a road', () => {
  const ends = T.roads.map(r => ({ id: r.id, pts: r.pts }));
  const linked = (a, b) => [a.pts[0], a.pts[a.pts.length - 1]].some(e => b.pts.some((p, i) => i < b.pts.length - 1 && segDist(e.x, e.z, p.x, p.z, b.pts[i + 1].x, b.pts[i + 1].z).d < 3));
  const seen = new Set(['lark_road']);
  for (let grow = true; grow;) {
    grow = false;
    for (const a of ends) if (!seen.has(a.id) && ends.some(b => seen.has(b.id) && (linked(a, b) || linked(b, a)))) { seen.add(a.id); grow = true; }
  }
  assert.deepEqual(ends.map(e => e.id).filter(id => !seen.has(id)), []);
  for (const p of Object.values(T.places)) {
    const rd = T.roadAt(...p.at, 80);
    assert.ok(rd, `${p.id} is more than 80 m from any road`);
  }
});

test('everything is reachable on foot from the spawn (no place cut off by water or cliffs)', () => {
  const R = reachableFrom(T, map.spawn.at);
  const miss = [];
  for (const p of Object.values(T.places)) if (!R.at(...p.at)) miss.push(p.id);
  for (const n of Object.values(W.data.npcs.npcs)) if (!R.at(...n.at)) miss.push(`npc ${n.id}`);
  for (const g of ['shrines', 'chests', 'objects']) for (const o of W.data.placements[g]) if (!R.at(...o.at)) miss.push(`${g} ${o.id}`);
  assert.deepEqual(miss, []);
  assert.ok(R.count > 20000, `only ${R.count} cells reachable`);
});

test('level bands: the map is levels 1-5, every area inside its region (Vale 1-3, Wilds 3-5); the spawn is level 1-2', () => {
  for (const a of map.areas) {
    const reg = map.regions[T.regionAt(...a.at)];
    assert.ok(a.levels[0] >= reg.levels[0] && a.levels[1] <= reg.levels[1], `${a.id} ${a.levels} outside ${reg.name} ${reg.levels}`);
  }
  assert.deepEqual(T.levelBandAt(...map.spawn.at), [1, 2]);
  // every spot's band sits inside its region's (2026-11-27: the whole map is levels 1-5 — the Vale 1-3, the Wilds
  // 3-5; Ashfield and the Catacombs carry on from there), and the Wilds are never easier than the Vale
  const R = map.regions;
  assert.ok(R.thornmere_wilds.levels[0] >= R.brightwater_vale.levels[0] && Math.max(R.brightwater_vale.levels[1], R.thornmere_wilds.levels[1]) <= 5, 'the map is levels 1-5');
  for (let x = -540; x <= 540; x += 30) for (let z = -340; z <= 340; z += 30) {
    const [lo, hi] = T.levelBandAt(x, z), reg = R[T.regionAt(x, z)];
    assert.ok(lo >= reg.levels[0] && hi <= reg.levels[1], `${x},${z}: ${lo}-${hi} outside ${reg.name} ${reg.levels}`);
  }
});

test('the map preview tool draws a picture (pure Node PNG)', async () => {
  const { execFileSync } = await import('node:child_process');
  const out = fileURLToPath(new URL('../../../../test-results/oathwild-map-test.png', import.meta.url));
  execFileSync(process.execPath, [fileURLToPath(new URL('../../tools/map-preview.mjs', import.meta.url)), '--out', out, '--scale', '4']);
  const png = readFileSync(out);
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
});
