// node --test prototypes/oathwild/tests/world/dungeon.test.mjs
//
// The dungeon system (js/world/dungeon/, brainstorm 2026-11-27-regions §3) against the faults of the old Thousandvale
// dungeons: aggro through walls, moves that checked only the end point, a body in a wall walking anywhere, void between
// floors, no ceilings, tight rooms that pulled the camera in, monsters teleporting home.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  planDungeon, planToJSON, planFromJSON, createWalk, createPather, lineOfSight, firstHit, canNotice, joinsFight,
  planEncounters, cameraBoom, boomPoint, CODE, featureState, pullLever, openSecret, buildDungeon, ROOM_KINDS,
} from '../../js/world/dungeon/index.js';
import { makeRng } from '../../js/rules/farhold.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');
const SPEC = JSON.parse(readFileSync(join(ROOT, 'data/dungeons/catacombs.json'), 'utf8'));
const MJ = JSON.parse(readFileSync(join(ROOT, 'data/monsters.json'), 'utf8')), MONSTERS = MJ.monsters || MJ;
const NEW_IDS = ['crypt_zombie', 'skeleton_archer', 'deep_king'];      // not in data/monsters.json yet (listed in the dungeon README)
const SEEDS = [1, 7, 42, 2026];
const PITCH = 25 * Math.PI / 180;

const plans = new Map(SEEDS.map(s => [s, planDungeon(SPEC, s)]));
const P1 = plans.get(1);
const allOpen = plan => { const s = featureState(plan); for (const k of Object.keys(s.open)) s.open[k] = true; return s; };
const passTiles = W => { const out = []; for (let t = 0; t < W.cols * W.rows; t++) if (W.pass[t]) out.push(t); return out; };

test('same seed gives the same plan; another seed another; the JSON form round-trips', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(planDungeon(SPEC, 1))), JSON.parse(JSON.stringify(P1)));
  assert.notDeepEqual(plans.get(7).cells, P1.cells);
  const j = JSON.parse(JSON.stringify(planToJSON(P1)));
  assert.deepEqual(planFromJSON(j), JSON.parse(JSON.stringify(P1)));
  const e1 = planEncounters(P1, SPEC, 1), e2 = planEncounters(P1, SPEC, 1);
  assert.deepEqual(e1, e2);
});

test('the Catacombs: 3 levels, two entrances, an exit by the boss, ramps between levels, every room kind asked for', () => {
  for (const p of plans.values()) {
    assert.equal(p.levels.length, 3);
    assert.deepEqual(p.levels.map(l => l.monsterLevel), [6, 7, 8]);
    assert.deepEqual(p.entrances.map(e => e.id).sort(), ['collapsed', 'main']);
    assert.equal(p.exits.length, 1);
    assert.equal(p.rooms.find(r => r.id === p.exits[0].room).boss, true);
    assert.equal(p.stairs.length, 2);
    for (const s of p.stairs) assert.equal(s.to, s.from + 1);
    for (const k of ['crypt', 'ossuary', 'chapel', 'pillared_hall', 'goblin_den', 'troll_pit', 'boss_hall', 'entrance', 'hall']) assert.ok(p.rooms.some(r => r.kind === k), k);
    for (const e of p.entrances) { const W = createWalk(p); assert.ok(W.fits(e.at[0], e.at[1], 0.5), `entrance ${e.id} stands on floor`); }
  }
});

test('every walkable tile is reachable from every entrance (gates and secret doors open); shut, only the rooms behind them are cut off', () => {
  for (const p of plans.values()) {
    const W = createWalk(p, allOpen(p)), P = createPather(W);
    for (const e of p.entrances) {
      const f = P.flowTo({ x: e.at[0], z: e.at[1] });
      const lost = passTiles(W).filter(t => !(f[t] < Infinity));
      assert.equal(lost.length, 0, `seed ${p.seed} entrance ${e.id}: ${lost.length} tiles cut off`);
    }
    // the start state: what is cut off lies only in the gated / secret rooms and their corridors
    const W0 = createWalk(p), P0 = createPather(W0);
    const behind = new Set(p.rooms.filter(r => r.gate || r.secret).map(r => r.id));
    const f0 = P0.flowTo({ x: p.entrances[0].at[0], z: p.entrances[0].at[1] });
    for (const t of passTiles(W0)) {
      if (f0[t] < Infinity) continue;
      const c = W0.centre(t);
      const room = p.rooms.find(r => c.x > r.rect[0] && c.x < r.rect[2] && c.z > r.rect[1] && c.z < r.rect[3]);
      const corr = p.corridors.find(k => c.x > k.rect[0] && c.x < k.rect[2] && c.z > k.rect[1] && c.z < k.rect[3]);
      assert.ok((room && behind.has(room.id)) || (corr && (corr.gate || corr.secret)), `seed ${p.seed}: tile at ${c.x},${c.z} cut off outside a gated room`);
    }
  }
});

test('no floor without a ceiling: every open tile has ≥ 6 m over it (corridors ≥ 6, rooms 10-24)', () => {
  for (const p of plans.values()) {
    for (let t = 0; t < p.cells.length; t++) if (p.cells[t] !== CODE.ROCK) assert.ok(p.ceiling[t] >= 6, `seed ${p.seed} tile ${t}: ceiling ${p.ceiling[t]}`);
    for (const r of p.rooms) assert.ok(r.ceiling >= 10 && r.ceiling <= 24, `${r.id} ceiling ${r.ceiling}`);
    for (const c of p.corridors) assert.ok(c.ceiling >= 6, `${c.id} ceiling ${c.ceiling}`);
  }
});

test('spacious: rooms ≥ 16 m, big halls 30-60 m, corridors 6-8 m wide', () => {
  for (const p of plans.values()) {
    for (const r of p.rooms) {
      const w = r.rect[2] - r.rect[0], h = r.rect[3] - r.rect[1];
      assert.ok(Math.min(w, h) >= 16, `${r.id} ${w}×${h}`);
      if (['pillared_hall', 'troll_pit', 'boss_hall'].includes(r.kind)) assert.ok(Math.max(w, h) >= 30 && Math.max(w, h) <= 60 && Math.min(w, h) >= 30, `${r.id} ${w}×${h}`);
    }
    for (const c of p.corridors) assert.ok(c.width >= 6 && c.width <= 8, `${c.id} width ${c.width}`);
  }
});

test('spacious camera: a 6 m boom at 25° fits or stays ≥ 3 m wherever there is 3 m of floor round you; every tile has a full-length yaw; the ceiling never shortens it', () => {
  for (const seed of [1, 42]) {
    const p = plans.get(seed), W = createWalk(p, allOpen(p)), clear = W.clearance();
    let tight = 0, checked = 0, ceilingClips = 0;
    const noFull = [];
    for (const t of passTiles(W)) {
      const c = W.centre(t);
      const target = { x: c.x, z: c.z, y: W.y(c.x, c.z) + 1.6 };
      let best = 0;
      for (let a = 0; a < 8; a++) {
        const yaw = a * Math.PI / 4, b = cameraBoom(W, target, yaw, PITCH, 6);
        best = Math.max(best, b);
        if (clear[t] >= 3) { checked++; if (b < 3) tight++; }
        if (b < 6) {      // what stopped it? a ceiling stop = open floor-height space right under the stopping point
          const q = boomPoint(target, yaw, PITCH, b + 0.2);
          if (W.air(q.x, W.y(q.x, q.z) + 1, q.z) && !W.air(q.x, q.y + 0.25, q.z) && W.air(q.x, q.y - 2, q.z) && q.y + 0.25 > W.y(q.x, q.z) + W.ceil[W.tileOf(q.x, q.z)]) ceilingClips++;
        }
      }
      if (best < 6) noFull.push(t);
    }
    assert.ok(tight <= checked * 0.01, `seed ${seed}: ${tight} of ${checked} views shorter than 3 m away from walls`);
    assert.equal(noFull.length, 0, `seed ${seed}: ${noFull.length} tiles where no yaw gives a 6 m boom`);
    assert.equal(ceilingClips, 0, `seed ${seed}: the ceiling shortened the boom ${ceilingClips} times`);
  }
});

test('columns: 2-3 m thick, 14-24 m tall, ≥ 6 m from each other and from the walls (no lane is ever blocked), never on the pit', () => {
  for (const p of plans.values()) {
    assert.ok(p.columns.length >= 12, `seed ${p.seed}: ${p.columns.length} columns`);
    for (const c of p.columns) {
      assert.ok(c.r * 2 >= 2 && c.r * 2 <= 3 && c.h >= 14 && c.h <= 24, JSON.stringify(c));
      const r = p.rooms.find(x => x.id === c.room);
      const gapWall = Math.min(c.x - r.rect[0], r.rect[2] - c.x, c.z - r.rect[1], r.rect[3] - c.z) - c.r;
      assert.ok(gapWall >= 6, `column ${c.x},${c.z} only ${gapWall} m from the wall`);
      for (const d of p.columns) if (d !== c) assert.ok(Math.hypot(c.x - d.x, c.z - d.z) - c.r - d.r >= 6, `columns ${c.x},${c.z} / ${d.x},${d.z} too close`);
      const ch = p.features.find(f => f.kind === 'chasm' && f.room === c.room);
      if (ch) assert.ok(!(c.x + c.r > ch.rect[0] && c.x - c.r < ch.rect[2] && c.z + c.r > ch.rect[1] && c.z - c.r < ch.rect[3]), 'column in the pit');
    }
  }
});

test('the chasm is never walkable; the bridge is the only way over', () => {
  const p = P1, W = createWalk(p), ch = p.features.find(f => f.kind === 'chasm');
  assert.ok(ch);
  let pit = 0;
  for (let t = 0; t < p.cells.length; t++) if (p.cells[t] === CODE.CHASM) { pit++; assert.equal(W.pass[t], 0); const c = W.centre(t); assert.equal(W.walkable(c.x, c.z), false); }
  assert.ok(pit > 20);
  // the path from the room before the pit to the room after it crosses the bridge rect
  const room = p.rooms.find(r => r.id === ch.room);
  const into = p.doors.find(d => d.room === room.id && d.corridor.endsWith(`-${room.id}`));
  const out = p.doors.find(d => d.room === room.id && d !== into);
  const path = createPather(W).path({ x: into.at[0] - Math.sin(into.facing) * 3, z: into.at[1] - Math.cos(into.facing) * 3 }, { x: out.at[0] - Math.sin(out.facing) * 3, z: out.at[1] - Math.cos(out.facing) * 3 });
  assert.ok(path);
  const [bx0, bz0, bx1, bz1] = ch.bridge.rect;
  assert.ok(path.points.some(([x, z]) => x > bx0 && x < bx1 && z > bz0 && z < bz1), 'the path crosses on the bridge');
  // walking straight at the pit stops at its rim
  const W2 = createWalk(p, allOpen(p));
  const [cx0, cz0, cx1, cz1] = ch.rect, mx = (cx0 + cx1) / 2, mz = (cz0 + cz1) / 2;
  const horiz = cx1 - cx0 < cz1 - cz0;          // the pit runs across x when it is thin along x
  const off = (horiz ? (cz1 - cz0) : (cx1 - cx0)) * 0.1;
  const start = horiz ? { x: cx0 - 4, z: cz0 + off + 1 } : { x: cx0 + off + 1, z: cz0 - 4 };
  const s0 = W2.standAt(start.x, start.z);
  const end = W2.settle(s0, horiz ? { x: cx1 + 4, z: s0.z } : { x: s0.x, z: cz1 + 4 });
  if (!(end.z > ch.bridge.rect[1] && end.z < ch.bridge.rect[3]) && !(end.x > ch.bridge.rect[0] && end.x < ch.bridge.rect[2])) {
    assert.ok(horiz ? end.x < cx0 + 0.01 : end.z < cz0 + 0.01, `walked into the pit: ${JSON.stringify(end)} (pit ${ch.rect}, mid ${mx},${mz})`);
  }
});

test('packs stand on open tiles, away from walls and columns; deterministic; nothing skipped; the ids exist', () => {
  for (const seed of SEEDS) {
    const p = plans.get(seed), W = createWalk(p), E = planEncounters(p, SPEC, seed, W);
    assert.deepEqual(E.skipped, [], `seed ${seed}`);
    assert.ok(E.packs.length >= 20);
    assert.ok(E.packs.some(k => k.kind === 'boss' && k.members[0].monster === 'deep_king'));
    assert.ok(E.packs.some(k => k.kind === 'named' && k.members[0].monster === 'bridge_troll' && p.rooms.find(r => r.id === k.room).kind === 'troll_pit'));
    assert.ok(E.packs.filter(k => k.room && p.rooms.find(r => r.id === k.room).wing === 'warren').length >= 3, 'the goblin warren is lived in');
    assert.ok(E.packs.some(k => k.kind === 'patrol' && k.route.length === 3));
    for (const k of E.packs) for (const m of k.members) {
      assert.ok(MONSTERS[m.monster] || NEW_IDS.includes(m.monster), `unknown monster ${m.monster}`);
      assert.ok(W.fits(m.at[0], m.at[1], 0.7), `seed ${seed} ${k.id}: ${m.monster} at ${m.at} not on open floor`);
      for (const c of p.columns) assert.ok(Math.hypot(m.at[0] - c.x, m.at[1] - c.z) >= c.r + 1, `${m.monster} hugs a column`);
      for (const f of p.features.filter(f => f.solid)) assert.ok(Math.hypot(m.at[0] - f.at[0], m.at[1] - f.at[1]) >= f.r + 0.7, `${m.monster} on a sarcophagus`);
      if (k.room) { const r = p.rooms.find(x => x.id === k.room); assert.ok(m.at[0] > r.rect[0] && m.at[0] < r.rect[2] && m.at[1] > r.rect[1] && m.at[1] < r.rect[3], `${m.monster} outside its room`); }
    }
  }
});

// two rooms back to back with a 4 m wall between, joined by a long way round
function backToBack() {
  const cols = 40, rows = 30, N = cols * rows;
  const cells = new Array(N).fill(0);
  const fill = (x0, z0, x1, z1) => { for (let k = z0; k < z1; k++) for (let i = x0; i < x1; i++) cells[k * cols + i] = 1; };
  fill(2, 2, 14, 14); fill(16, 2, 28, 14);            // A and B: 24 m rooms, a 2-tile (4 m) wall between
  fill(5, 14, 8, 26); fill(5, 23, 23, 26); fill(20, 14, 23, 26);   // the way round, 6 m wide
  return { id: 'b2b', tile: 2, cols, rows, cells, tiles: cells.slice(), heights: new Array(N).fill(0), ceiling: cells.map(c => c ? 12 : 0), columns: [{ x: 44, z: 16, r: 1.2, h: 20, room: 'A' }], features: [], stairs: [], rooms: [], doors: [] };
}

test('a monster cannot notice a player through a wall (back-to-back rooms), but can across an open hall; columns block sight', () => {
  const W = createWalk(backToBack());
  const monster = { x: 24, z: 14 }, player = { x: 36, z: 14 };      // 12 m apart, the wall between
  assert.equal(lineOfSight(W, monster, player), false);
  assert.equal(canNotice(W, monster, player, 20), false);
  assert.ok(firstHit(W, monster, player));
  assert.equal(canNotice(W, { x: 8, z: 14 }, { x: 22, z: 14 }, 20), true, 'same room, 14 m');
  assert.equal(joinsFight(W, { x: 34, z: 8 }, { x: 22, z: 14 }, 20), false, 'a pack mate in the next room does not join');
  // the real catacombs: a pillared hall — clear between columns, blocked by one
  const p = P1, Wp = createWalk(p);
  const hall = p.rooms.find(r => r.id === 'first-columns');
  const cols = p.columns.filter(c => c.room === hall.id);
  const c0 = cols[0];
  const a = { x: c0.x - c0.r - 3, z: c0.z }, b = { x: c0.x + c0.r + 3, z: c0.z };
  assert.equal(lineOfSight(Wp, a, b, { exact: true }), false, 'a column between');
  const lane = { x: c0.x + 5.5, z: c0.z };     // half-way between two columns of a row
  assert.equal(lineOfSight(Wp, { x: lane.x, z: hall.rect[1] + 3 }, { x: lane.x, z: hall.rect[3] - 3 }, { exact: true }), true, 'down a lane');
  assert.equal(canNotice(Wp, { x: lane.x, z: hall.rect[1] + 4 }, { x: lane.x, z: hall.rect[1] + 18 }, 20), true, 'across the open hall');
});

test('settle never ends off the grid: 10 000 seeded moves, 3 m knockbacks, starts inside walls; no walking through walls', () => {
  const p = P1, W = createWalk(p), P = createPather(W), rng = makeRng(99);
  const open = passTiles(W);
  let snapped = 0;
  for (let n = 0; n < 10000; n++) {
    let from;
    if (n % 10 === 0) { from = { x: rng() * p.cols * 2, z: rng() * p.rows * 2 }; snapped++; }       // anywhere — walls too
    else { const c = W.centre(rng.pick(open)); from = { x: c.x + (rng() - 0.5) * 1.8, z: c.z + (rng() - 0.5) * 1.8 }; }
    const a = rng() * Math.PI * 2, len = n % 3 === 0 ? 3 : rng() * 1.2;
    const to = { x: from.x + Math.sin(a) * len, z: from.z + Math.cos(a) * len };
    const end = W.settle(from, to, { body: n % 7 === 0 ? 0.6 : 0.4 });
    assert.ok(W.fits(end.x, end.z, n % 7 === 0 ? 0.6 : 0.4), `move ${n}: ${JSON.stringify(from)} → ${JSON.stringify(to)} ended at ${JSON.stringify(end)}`);
    if (n % 25 === 1 && W.fits(from.x, from.z)) {       // the end is reached by walking, not through a wall
      const c = P.cost(from, end, 12);
      assert.ok(c <= 12, `move ${n}: went through a wall (${c} tiles round)`);
    }
  }
  assert.ok(snapped > 900);
});

test('a body found inside a wall is snapped to the nearest open tile, then walks normally', () => {
  const p = P1, W = createWalk(p);
  let n = 0;
  for (let t = 0; t < p.cells.length && n < 300; t++) {
    if (p.cells[t] !== CODE.ROCK) continue;
    const c = W.centre(t), near = [[2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dz]) => { const u = W.tileOf(c.x + dx, c.z + dz); return u >= 0 && W.pass[u]; });
    if (!near) continue;
    n++;
    const s = W.standAt(c.x, c.z);
    assert.ok(W.fits(s.x, s.z), `snap from ${c.x},${c.z}`);
    assert.ok(Math.hypot(s.x - c.x, s.z - c.z) <= 3, 'snapped to the NEAREST open tile');
    const end = W.settle(c, { x: c.x + 0.3, z: c.z });             // "already blocked, so free to move" is gone
    assert.ok(W.fits(end.x, end.z));
  }
  assert.ok(n > 100);
});

test('a shut gate blocks the way to the boss; the lever (reachable while shut) opens it; pulling again shuts it', () => {
  for (const p of plans.values()) {
    const state = featureState(p), W = createWalk(p, state), P = createPather(W);
    const gate = p.features.find(f => f.kind === 'gate'), lever = p.features.find(f => f.kind === 'lever');
    const throne = p.rooms.find(r => r.boss);
    const start = { x: p.entrances.find(e => e.id === 'main').at[0], z: p.entrances.find(e => e.id === 'main').at[1] };
    const boss = { x: (throne.rect[0] + throne.rect[2]) / 2, z: (throne.rect[1] + throne.rect[3]) / 2 };
    assert.equal(P.path(start, boss), null, 'shut: no way in');
    assert.ok(P.path(start, { x: lever.at[0], z: lever.at[1] }), 'the lever can be reached while the gate is shut');
    for (const t of gate.tiles) { const c = W.centre(t); assert.equal(W.walkable(c.x, c.z), false); }
    assert.deepEqual(pullLever(p, state, lever.id, W), { gate: gate.id, open: true });
    assert.ok(P.path(start, boss), 'open: the way in');
    pullLever(p, state, lever.id, W);
    assert.equal(P.path(start, boss), null, 'shut again');
    // the secret door works the same way
    const sec = p.features.find(f => f.kind === 'secret'), hidden = p.rooms.find(r => r.secret);
    const mid = { x: (hidden.rect[0] + hidden.rect[2]) / 2 + 3, z: (hidden.rect[1] + hidden.rect[3]) / 2 + 3 };
    assert.equal(P.path(start, mid), null);
    openSecret(p, state, sec.id, W);
    assert.ok(P.path(start, mid));
  }
});

test('every pack has a walking path home from where the fight drags it; goHome walks there without a teleport; long chases give up', () => {
  const D = buildDungeon(SPEC, 1, allOpen(P1));
  const { plan, walk: W, pather: P, encounters: E } = D;
  for (const k of E.packs) {
    const home = { x: k.home[0], z: k.home[1] };
    const level = plan.levels[k.level - 1], first = plan.rooms.find(r => r.id === level.rooms[0]);
    const from = W.standAt((first.rect[0] + first.rect[2]) / 2, (first.rect[1] + first.rect[3]) / 2);
    assert.ok(P.path(from, home), `${k.id}: no path home from the level's first room`);
    // dragged 15 m off (the nearest open spot), it walks back step by step
    const m = { ...W.standAt(home.x + 15, home.z), facing: 0 };
    if (!P.path(m, home)) continue;                     // (15 m off lands across a wall: the first check covers it)
    let arrived = false;
    for (let s = 0; s < 2000 && !arrived; s++) {
      const before = { x: m.x, z: m.z };
      arrived = P.goHome(m, home, 0.1, 4);
      assert.ok(Math.hypot(m.x - before.x, m.z - before.z) <= 0.5 + 1e-6, `${k.id}: jumped ${Math.hypot(m.x - before.x, m.z - before.z)} m in one step`);
      assert.ok(W.fits(m.x, m.z));
    }
    assert.ok(arrived, `${k.id}: never got home`);
  }
  const k = E.packs.find(x => x.kind === 'boss'), far = plan.entrances.find(e => e.id === 'main');
  assert.equal(P.shouldGiveUp({ x: k.home[0], z: k.home[1] }, { x: far.at[0], z: far.at[1] }, SPEC.giveUpTiles), true);
});

test('ramps join the levels in one space: height changes smoothly along the way down, never a void', () => {
  const p = P1, W = createWalk(p, allOpen(p)), P = createPather(W);
  const a = p.entrances.find(e => e.id === 'main'), boss = p.rooms.find(r => r.boss);
  const path = P.path({ x: a.at[0], z: a.at[1] }, { x: (boss.rect[0] + boss.rect[2]) / 2, z: (boss.rect[1] + boss.rect[3]) / 2 });
  assert.ok(path);
  let prev = W.y(path.points[0][0], path.points[0][1]), lowest = prev;
  for (const [x, z] of path.points) { const y = W.y(x, z); assert.ok(Math.abs(y - prev) <= 0.9, `jump of ${y - prev} m`); prev = y; lowest = Math.min(lowest, y); }
  assert.equal(lowest, -20);
  // a ramp tile has floor under it and its ceiling over it
  for (const s of p.stairs) { const mid = { x: (s.rect[0] + s.rect[2]) / 2, z: (s.rect[1] + s.rect[3]) / 2 }; const y = W.y(mid.x, mid.z); assert.ok(y < s.y0 && y > s.y1); assert.ok(W.air(mid.x, y + 1, mid.z)); assert.ok(!W.air(mid.x, y - 0.5, mid.z)); }
});

test('room kinds and spec rooms are all known; the dungeon modules stay pure', () => {
  for (const L of SPEC.levels) for (const r of [...L.rooms, ...(L.branches || [])]) assert.ok(ROOM_KINDS[r.kind], r.kind);
  const dir = join(ROOT, 'js/world/dungeon');
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) {
    const code = readFileSync(join(dir, f), 'utf8').replace(/\/\/.*$/gm, '');
    for (const re of [/Math\.random\(/, /\bdocument\./, /\bwindow\./, /\bfetch\(/, /Date\.now\(/, /from ['"]node:/, /from ['"]three['"]/]) assert.ok(!re.test(code), `${f}: ${re}`);
  }
});
