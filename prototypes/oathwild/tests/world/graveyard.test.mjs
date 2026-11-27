// node --test prototypes/oathwild/tests/world/graveyard.test.mjs
// The graveyard region generator (brainstorm 2026-11-27 §2): Ashfield = the hamlet + the walled Old Graveyard, built by
// js/world/regions/graveyard.js from data/regions/ashfield*.json, its stones by js/world/regions/graves.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootGraveyard, loadRegionData, loadNameForge } from '../../js/world/regions/graveyard.js';
import { planGraves, rollOutcome, STONE_KINDS, fromLocal } from '../../js/world/regions/graves.js';
import { createGround } from '../../js/game/ground.js';
import { worldScene } from '../../js/world/live.js';
import { boxesOverlap } from '../../js/world/town.js';
import { makeRng } from '../../js/rules/farhold.js';

const here = p => new URL(p, import.meta.url);
const MONSTERS = JSON.parse(readFileSync(here('../../data/monsters.json'), 'utf8')).monsters;
const clone = o => JSON.parse(JSON.stringify(o));
const names = await loadNameForge();
const base = await loadRegionData('ashfield');
const boot = (seed = null) => { const d = clone(base); if (seed != null) d.region.seed = seed; return bootGraveyard({ data: d, names }); };
const W = await boot();
const L = W.graveyard, T = W.terrain, P = W.data.placements, R = W.regionInfo;
const G = base.region.graveyard;
const hamlet = T.places.ashfield_crossing;
const solidBoxes = [...P.boxes, ...(W.town.boxes || [])];
const sig = L2 => JSON.stringify([L2.stones.map(s => [s.kind, s.at, s.rot, s.name]), L2.openGraves.map(o => [o.at, o.outcome]), L2.trees.map(t => [t.x, t.z])]);

test('Name Forge is reachable here (every stone named by it, the plain table only as a fallback)', () => {
  assert.ok(names, 'playground/namegen loads');
});

test('same seed, same cemetery; another seed, another one', async () => {
  const again = await boot();
  assert.equal(sig(again.graveyard), sig(L));
  const other = await boot(base.region.seed + 1);
  assert.notEqual(sig(other.graveyard), sig(L));
});

test('the place: walls with gates where the paths cross, railings, the ruin, solid boxes for ground.js', () => {
  assert.ok(L.walls.boxes.length > 100, 'the wall goes all the way round');
  const gate = L.walls.gaps.find(g => Math.abs(g.at[0] - G.rect.maxX) < 1);
  assert.ok(gate && gate.width >= 6, 'the main gate on the Ashfield Road');
  assert.ok(L.walls.gaps.some(g => Math.abs(g.at[1] - G.rect.maxZ) < 1), 'the broken gap to the south (Paupers\' Path)');
  assert.ok(L.fences.every(f => f.boxes.length > 5), 'iron railings');
  assert.ok(L.ruin.boxes.length >= 8, 'the ruined chapel stands');
  const G2 = createGround(T, P, null, W.town);
  for (const b of L.walls.boxes.slice(0, 20)) assert.ok(G2.inBox(b.x, b.z), 'ground.js walks the drawn wall');
});

test('no stone on a path, inside a wall / building, under a trunk, or overlapping another', () => {
  const own = new Set(L.boxes.filter(b => b.stone).map(b => `${b.x},${b.z}`));
  const others = solidBoxes.filter(b => !own.has(`${b.x},${b.z}`));
  const bad = [];
  const foot = s => { const K = STONE_KINDS[s.kind]; return { x: s.at[0], z: s.at[1], hw: K.hw * s.scale, hd: K.hd * s.scale, facing: s.rot }; };
  const grid = new Map(), key = (x, z) => `${Math.floor(x / 6)},${Math.floor(z / 6)}`;
  for (const s of L.stones) {
    const b = foot(s);
    for (const [sx, sz] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const [x, z] = fromLocal(b.x, b.z, b.facing, sx * b.hw, sz * b.hd);
      const rd = T.roadAt(x, z, 10);
      if (rd && rd.d < rd.half) bad.push(`${s.id} on ${rd.road}`);
      if (others.some(o => { const c = Math.cos(o.facing), n = Math.sin(o.facing), dx = x - o.x, dz = z - o.z; return Math.abs(dx * c - dz * n) < o.hw && Math.abs(dx * n + dz * c) < o.hd; }) && !s.plot) bad.push(`${s.id} in a wall/house`);
    }
    for (const bd of P.buildings) if (Math.hypot(s.at[0] - bd.at[0], s.at[1] - bd.at[1]) < bd.footprint / 2) bad.push(`${s.id} in ${bd.id}`);
    for (const t of L.trees) if (Math.hypot(s.at[0] - t.x, s.at[1] - t.z) < t.r + Math.hypot(b.hw, b.hd)) bad.push(`${s.id} under a tree`);
    const k = key(...s.at);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const kk = `${Math.floor(s.at[0] / 6) + i},${Math.floor(s.at[1] / 6) + j}`;
      for (const o of grid.get(kk) || []) {
        if (s.plot === o.id || o.plot === s.id) continue;            // a family plot and the headstones inside its railing
        if (boxesOverlap(foot(o), b, 0)) bad.push(`${s.id} overlaps ${o.id}`);
      }
    }
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(s);
  }
  assert.deepEqual(bad.slice(0, 10), []);
});

test('every quarter has its own style mix', () => {
  for (const q of G.quarters) {
    const mine = L.stones.filter(s => s.quarter === q.id && !s.story);
    const allowed = new Set([...q.small.map(([k]) => k), ...(q.big?.kinds || []).map(([k]) => k), ...(q.big?.kinds.some(([k]) => k === 'family-plot') ? ['headstone-tall', 'headstone-round'] : [])]);
    assert.ok(mine.length > 60, `${q.id} is full of graves (${mine.length})`);
    for (const s of mine) assert.ok(allowed.has(s.kind), `${q.id}: ${s.kind} belongs to another quarter`);
    for (const [k, w] of [...q.small, ...(q.big?.kinds || [])]) if (w >= 1) assert.ok(mine.some(s => s.kind === k), `${q.id} has ${k}`);
  }
  const kinds = q => new Set(L.stones.filter(s => s.quarter === q).map(s => s.kind));
  assert.ok(kinds('paupers_field').has('cross-wood') && !kinds('paupers_field').has('mausoleum'), 'paupers: crosses, no mausoleums');
  assert.ok(kinds('mausoleum_hill').has('mausoleum'), 'the hill has its mausoleums');
  assert.ok(kinds('chapel_yard').has('table-tomb') && kinds('chapel_yard').has('angel'), 'chapel yard: table tombs and angels');
  assert.ok(kinds('old_families').has('family-plot') && kinds('old_families').has('obelisk'), 'old families: railed plots and obelisks');
  // paupers' stones lean and sink more than the old families'
  const avg = (q, f) => { const a = L.stones.filter(s => s.quarter === q); return a.reduce((t, s) => t + f(s), 0) / a.length; };
  assert.ok(avg('paupers_field', s => Math.abs(s.lean)) > avg('old_families', s => Math.abs(s.lean)) * 1.5);
  assert.ok(avg('paupers_field', s => s.sink) > avg('old_families', s => s.sink));
});

test('every stone has a plain name and dates; the story graves are where the quests say', () => {
  for (const s of L.stones) {
    assert.ok(typeof s.name === 'string' && s.name.length > 3, `${s.id} has a name`);
    assert.match(s.dates, /^\d+-\d+$/, `${s.id} has dates`);
    assert.doesNotMatch(s.name, /ember|veil|wyrm|gyre|\brim\b|shove|muster/i);
    const [a, b] = s.dates.split('-').map(Number);
    assert.ok(b >= a, `${s.id}: died after born`);
  }
  for (const st of G.story) {
    const s = L.stones.find(x => x.id === st.id);
    assert.ok(s && s.name === st.name, `${st.id} stands`);
    if (st.open?.object) assert.ok(P.objects.some(o => o.id === st.open.object && Math.hypot(o.at[0] - s.at[0], o.at[1] - s.at[1]) < 3), `${st.id}: its quest object is at the grave`);
  }
  assert.ok(new Set(L.stones.map(s => s.name)).size > L.stones.length * 0.7, 'names vary');
});

test('about 1 in 60 plots is an open grave; outcomes 70 / 20 / 8 / 2', async () => {
  // the roll itself, over many dice
  const r = makeRng(99), n = 200000, c = { cache: 0, skeleton: 0, named: 0, ring: 0 };
  for (let i = 0; i < n; i++) c[rollOutcome(r())]++;
  assert.ok(Math.abs(c.cache / n - 0.7) < 0.01 && Math.abs(c.skeleton / n - 0.2) < 0.01 && Math.abs(c.named / n - 0.08) < 0.006 && Math.abs(c.ring / n - 0.02) < 0.003, JSON.stringify(c));
  // real cemeteries over many seeds: the share, and the outcome split within tolerance
  let graves = 0, open = 0;
  const out = { cache: 0, skeleton: 0, named: 0, ring: 0 };
  const flat = { heightAt: () => 0, slopeAt: () => 0 };
  for (let s = 1; s <= 30; s++) {
    const g = planGraves({ seed: s * 7919, quarters: G.quarters, open: G.openGraves, ...flat });
    graves += g.graves;
    for (const o of g.openGraves) { open++; out[o.outcome]++; if (o.outcome === 'named') assert.ok(o.named.name.includes(',') && o.named.monster); }
  }
  assert.ok(Math.abs(open / graves - 1 / 60) < 0.0025, `share ${open}/${graves}`);
  assert.ok(Math.abs(out.cache / open - 0.7) < 0.05, JSON.stringify(out));
  assert.ok(Math.abs(out.skeleton / open - 0.2) < 0.045, JSON.stringify(out));
  assert.ok(Math.abs(out.named / open - 0.08) < 0.03, JSON.stringify(out));
  assert.ok(out.ring > 0 && out.ring / open < 0.05, JSON.stringify(out));
  // and the real region
  const rolled = L.openGraves.filter(o => !o.story);
  assert.ok(rolled.length / L.graves > 1 / 90 && rolled.length / L.graves < 1 / 40, `Ashfield: ${rolled.length}/${L.graves}`);
  for (const o of L.openGraves) {
    const st = L.stones.find(s => s.id === o.stone);
    assert.ok(st && Math.hypot(o.at[0] - st.at[0], o.at[1] - st.at[1]) < 2.5, 'the hole is at its stone');
    assert.ok(T.walkable(...o.at), 'an open grave can be reached');
    const rd = T.roadAt(...o.at, 10); assert.ok(!rd || rd.d > rd.half, `${o.id}: the hole is not on a path`);
  }
});

test('quests: every giver stands in the hamlet; every target exists in the region', () => {
  const Q = W.data.quests.quests, N = W.data.npcs.npcs, camps = R.rules.camps;
  const known = id => MONSTERS[id] || base.region.newMonsters[id];
  assert.ok(Object.keys(Q).length >= 4 && Object.keys(Q).length <= 6);
  for (const [id, q] of Object.entries(Q)) {
    for (const who of [q.giver, q.turnIn]) {
      const n = N[who];
      assert.ok(n, `${id}: ${who} exists`);
      assert.ok(Math.hypot(n.at[0] - hamlet.at[0], n.at[1] - hamlet.at[1]) < hamlet.radius, `${id}: ${who} stands in Ashfield Crossing`);
      assert.ok(T.walkable(...n.at));
    }
    assert.ok(q.level >= 3 && q.level <= 8, `${id}: level ${q.level}`);
    for (const s of q.steps) {
      if (s.kind === 'kill') for (const t of s.targets) {
        assert.ok(known(t.monster), `${id}: ${t.monster} is a monster (data/monsters.json or newMonsters)`);
        if (t.region && t.region !== R.id) continue;          // the Catacombs' own targets
        assert.ok(camps[t.camp], `${id}: camp ${t.camp}`);
        const have = camps[t.camp].spawns.filter(x => x.id === t.monster).reduce((a, x) => a + x.count, 0);
        assert.ok(have >= Math.min(t.count, 3), `${id}: ${t.camp} has ${t.monster} (${have})`);
      }
      for (const o of s.objects || []) assert.ok(P.objects.some(x => x.id === o), `${id}: object ${o}`);
      if (s.kind === 'reach') assert.ok(T.places[s.place], `${id}: place ${s.place}`);
    }
  }
  assert.ok(Object.values(Q).some(q => q.steps.some(s => s.worldFlags?.includes('ashfield_shortcut_open'))), 'a quest opens the shortcut');
  assert.deepEqual(W.entrances.find(e => e.id === 'collapsed_grave').requires.flags, ['ashfield_shortcut_open']);
  for (const lv of [3, 4, 5]) assert.ok(Object.values(Q).some(q => q.level === lv), `a level ${lv} quest outside`);
  assert.ok(Object.values(Q).some(q => q.level >= 6), 'a quest pointing into the Catacombs');
  // every monster the region spawns is known
  for (const c of Object.values(camps)) for (const s of c.spawns) assert.ok(known(s.id), s.id);
  for (const z of P.roam) for (const s of z.roster) assert.ok(known(s.id), s.id);
});

test('monster camps are level 3-8 and keep 40 m off the hamlet', () => {
  for (const [id, c] of Object.entries(R.rules.camps)) {
    assert.ok(c.levels[0] >= 3 && c.levels[1] <= 8 && c.levels[0] <= c.levels[1], `${id}: ${c.levels}`);
    for (const s of c.spawns) {
      const x = c.at[0] + s.at[0], z = c.at[1] + s.at[1];
      assert.ok(Math.hypot(x - hamlet.at[0], z - hamlet.at[1]) > hamlet.radius + 40, `${id} is 40 m clear of the hamlet`);
    }
  }
  for (const z of P.roam) {
    assert.ok(z.levels[0] >= 3 && z.levels[1] <= 8, z.id);
    if (z.roster.some(r => (MONSTERS[r.id]?.temper || 'hostile') === 'hostile'))
      assert.ok(Math.hypot(z.at[0] - hamlet.at[0], z.at[1] - hamlet.at[1]) - z.radius > hamlet.radius + 20, `${z.id} roams clear of the hamlet`);
    for (const s of z.spots) assert.ok(Math.hypot(s[0] - hamlet.at[0], s[1] - hamlet.at[1]) > hamlet.radius + 40, `${z.id} spot`);
  }
});

test('both catacomb entrances, the travel point, camps, quest objects and NPCs can be walked to from the arrival', () => {
  const sc = worldScene(W);
  const GR = createGround(T, P, { trees: [], decor: sc.decor }, W.town);
  const B = T.bounds, cell = 2, nx = Math.floor((B.maxX - B.minX) / cell), nz = Math.floor((B.maxZ - B.minZ) / cell);
  const cx = i => B.minX + (i + 0.5) * cell, cz = k => B.minZ + (k + 0.5) * cell;
  const free = (x, z) => !GR.solidsNear(x, z, 1.5).some(s => Math.hypot(s.x - x, s.z - z) < s.r + 0.35);
  const seen = new Uint8Array(nx * nz);
  const start = [Math.floor((R.arrival.at[0] - B.minX) / cell), Math.floor((R.arrival.at[1] - B.minZ) / cell)];
  const q = [start[1] * nx + start[0]]; seen[q[0]] = 1;
  while (q.length) {
    const j = q.pop(), i = j % nx, k = Math.floor(j / nx);
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + di, kk = k + dk, jj = kk * nx + ii;
      if (ii < 0 || kk < 0 || ii >= nx || kk >= nz || seen[jj]) continue;
      if (!GR.stepOk(cx(i), cz(k), cx(ii), cz(kk)) || !free(cx(ii), cz(kk))) continue;
      seen[jj] = 1; q.push(jj);
    }
  }
  const reach = (at, r = 2.5) => {
    for (let k = Math.floor((at[1] - r - B.minZ) / cell); k <= Math.floor((at[1] + r - B.minZ) / cell); k++) for (let i = Math.floor((at[0] - r - B.minX) / cell); i <= Math.floor((at[0] + r - B.minX) / cell); i++)
      if (i >= 0 && k >= 0 && i < nx && k < nz && seen[k * nx + i] && Math.hypot(cx(i) - at[0], cz(k) - at[1]) <= r + 1.5) return true;
    return false;
  };
  for (const e of [...W.entrances, ...W.travel]) {
    assert.ok(T.walkable(...e.at), `${e.id} stands on walkable ground`);
    assert.ok(!GR.inBox(...e.at), `${e.id} is not inside a wall`);
    assert.ok(reach(e.at, e.radius), `${e.id} can be reached from the arrival`);
  }
  for (const [id, c] of Object.entries(R.rules.camps)) for (const s of c.spawns) assert.ok(reach([c.at[0] + s.at[0], c.at[1] + s.at[1]], 2), `${id} spawn ${s.at}`);
  for (const o of P.objects) assert.ok(reach(o.at, 3), `object ${o.id}`);
  for (const n of Object.values(W.data.npcs.npcs)) assert.ok(reach(n.at, 2), `NPC at ${n.at}`);
  for (const z of P.roam) for (const s of z.spots) assert.ok(reach(s, 2.5), `${z.id} spot ${s}`);
  for (const ch of P.chests) assert.ok(reach(ch.at, 2.5), `chest ${ch.id}`);
  assert.ok(reach(R.waypoint.at, 3), 'the Lantern Post');
});

test('dead trees are big (10-15x a person), none on a path', () => {
  assert.ok(L.trees.length > 40);
  assert.ok(L.trees.filter(t => t.x > G.rect.minX && t.x < G.rect.maxX && t.z > G.rect.minZ && t.z < G.rect.maxZ).length >= 10, 'big dead trees inside the walls');
  for (const t of L.trees) {
    assert.ok(t.h >= 18, `${t.art} ${t.h} m`);
    const rd = T.roadAt(t.x, t.z, 10); assert.ok(!rd || rd.d > rd.half + t.r, 'trunk off the path');
  }
});

test('stone count and generation time', async () => {
  assert.ok(L.stones.length > 1200 && L.stones.length < 4000, `${L.stones.length} stones`);
  assert.ok(L.openGraves.length >= 15);
  let best = Infinity;
  for (let i = 0; i < 3 && best >= 1500; i++) { const t = performance.now(); await boot(); best = Math.min(best, performance.now() - t); }   // best of three (lessons: timing in a busy run)
  assert.ok(best < 1500, `the whole region boots in ${Math.round(best)} ms`);
});
