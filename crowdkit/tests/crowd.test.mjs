// Crowd Kit — nobody walks through anybody; formations hold; herds run together; fast enough for a thousand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCrowd, steerMoves, resolveOverlaps, SpatialHash, SpatialHash3, boids3, vSlot, formationOffsets, FORMATION_SHAPES, Obstacles } from '../../shared/crowd.js';

const R = 0.5;
const run = (crowd, secs, each) => { const n = Math.round(secs * crowd.C.hz); for (let i = 0; i < n; i++) { each?.(i); crowd.step(1 / crowd.C.hz); } };
/** The closest any two came over the run, in radii (agents of one size r: 1.9 = never closer than 1.9 r). */
function watch(crowd, secs, each) {
  let worst = Infinity;
  run(crowd, secs, i => { each?.(i); if (i > 2) worst = Math.min(worst, crowd.minGap() * 2); });
  return worst;
}

test('two boars walking straight at each other step round, never through (and keep going)', () => {
  const c = createCrowd({ seed: 1 });
  const a = c.add({ x: -8, z: 0, r: R, speed: 2 }).seek(8, 0), b = c.add({ x: 8, z: 0, r: R, speed: 2 }).seek(-8, 0);
  const worst = watch(c, 12);
  assert.ok(worst >= 1.9, `closest ${worst.toFixed(2)} r`);
  assert.ok(a.x > 6 && b.x < -6, `both got past: ${a.x.toFixed(1)} ${b.x.toFixed(1)}`);
});

test('a row of head-on pairs and a crossing stream: nobody overlaps', () => {
  const c = createCrowd({ seed: 2 });
  for (let i = 0; i < 6; i++) { c.add({ x: -10, z: i * 1.6 - 4, r: R, speed: 2 }).seek(10, i * 1.6 - 4); c.add({ x: 10, z: i * 1.6 - 4 + 0.3, r: R, speed: 2 }).seek(-10, i * 1.6 - 4); }
  for (let i = 0; i < 8; i++) c.add({ x: i * 1.3 - 5, z: -14 - (i % 2), r: R, speed: 2.2 }).seek(i * 1.3 - 5, 14);
  const worst = watch(c, 20);
  assert.ok(worst >= 1.9, `closest ${worst.toFixed(2)} r`);
  const arrived = c.agents.filter(a => Math.hypot(a.tx - a.x, a.tz - a.z) < 2.5).length;
  assert.ok(arrived >= c.agents.length * 0.85, `${arrived}/${c.agents.length} reached the far side`);
});

test('a herd of 40 boars wanders and grazes for a minute without walking through each other or the trees', () => {
  const trees = []; for (let i = 0; i < 12; i++) trees.push({ x: Math.cos(i) * (6 + i), z: Math.sin(i * 1.7) * (6 + i), r: 0.6 + (i % 3) * 0.5 });
  const c = createCrowd({ seed: 3, obstacles: trees, bounds: { x: 0, z: 0, r: 40 } });
  const boars = []; for (let i = 0; i < 40; i++) boars.push(c.add({ x: (i % 8) * 1.4 - 5, z: Math.floor(i / 8) * 1.4 - 3, r: R, speed: 3 }));
  const herd = c.herd(boars, { home: [0, 0], radius: 18, roam: 0.9, graze: [2, 4] });
  let inTree = 0, moved = 0;
  const worst = watch(c, 60, i => { if (i < 3) return; for (const b of boars) { if (b.moving > 0.1) moved++; for (const t of trees) if (Math.hypot(b.x - t.x, b.z - t.z) < t.r + b.r * 0.9) inTree++; } });
  assert.ok(worst >= 1.9, `closest ${worst.toFixed(2)} r`);
  assert.equal(inTree, 0, 'a boar inside a trunk');
  assert.ok(moved > 2000, `they actually walked about (${moved})`);
  assert.ok(['graze', 'move', 'flee'].includes(herd.state));
});

test('a doorway: twenty walkers queue through a 1.6 m gap in a wall, none overlapping, none through the wall', () => {
  const wall = [{ minX: -20, minZ: -0.3, maxX: -0.8, maxZ: 0.3 }, { minX: 0.8, minZ: -0.3, maxX: 20, maxZ: 0.3 }];
  const c = createCrowd({ seed: 4, obstacles: wall });
  const ws = []; for (let i = 0; i < 20; i++) ws.push(c.add({ x: (i % 5) * 1.3 - 2.6, z: -3 - Math.floor(i / 5) * 1.3, r: 0.4, speed: 2 }).follow([[0, -1.2], [0, 1.5], [(i % 5) * 1.3 - 2.6, 6 + Math.floor(i / 5) * 1.3]]));
  const obs = new Obstacles(wall);
  let inWall = 0, worst = Infinity;
  run(c, 45, i => { if (i > 2) worst = Math.min(worst, c.minGap()); for (const w of ws) if (obs.hit(w.x, w.z, w.r * 0.8)) inWall++; });
  assert.ok(worst * 2 >= 1.9, `closest ${(worst * 2).toFixed(2)} r`);
  assert.equal(inWall, 0);
  const through = ws.filter(w => w.z > 1).length;
  assert.ok(through >= 18, `${through}/20 got through`);
});

test('formations: every shape holds its slots while the leader walks; "front" keeps companions AHEAD, "behind" behind', () => {
  for (const shape of FORMATION_SHAPES) for (const mode of ['front', 'flank', 'behind']) {
    const c = createCrowd({ seed: 5 });
    const hero = c.add({ x: 0, z: 0, r: R, speed: 2.4, fixed: true }).follow([[0, 60]]);
    const comp = [0, 1, 2].map(i => c.add({ x: i - 1, z: -2, r: R, speed: 3.2 }));
    const f = c.formation(hero, comp, { shape, mode });
    let ahead = 0, samples = 0, off = 0;
    run(c, 18, i => {
      if (i < c.C.hz * 8) return;   // settle in first (they start behind the leader and have to overtake it)
      for (const m of comp) {
        samples++; off = Math.max(off, m.slotFar);
        const along = (m.x - hero.x) * Math.sin(f.f.heading) + (m.z - hero.z) * Math.cos(f.f.heading);
        if (along > 0.5) ahead++;
      }
    });
    assert.ok(off < 1.6, `${shape}/${mode}: a companion ${off.toFixed(2)} m off its slot`);
    if (mode === 'front' && shape !== 'escort') assert.ok(ahead / samples > 0.97, `${shape} front: ahead ${(ahead / samples * 100).toFixed(0)}% of the time`);
    if (mode === 'behind' && shape !== 'escort') assert.equal(ahead, 0, `${shape} behind: someone got in front`);
  }
});

test('front-mode companions never block the leader: it walks its turns without being pushed', () => {
  const c = createCrowd({ seed: 6 });
  const hero = c.add({ x: 0, z: 0, r: R, speed: 2.4, fixed: true }).follow([[0, 12], [12, 12], [12, -6], [0, -6]]);
  const comp = [0, 1, 2].map(i => c.add({ x: i - 1, z: 2, r: R, speed: 3.2 }));
  c.formation(hero, comp, { shape: 'line', mode: 'front' });
  let slow = 0;
  const worst = watch(c, 24, () => { if (hero.pathI < 3 && Math.hypot(hero.vx, hero.vz) < 1.2 && c.time > 1) slow++; });   // (pathI < 3: it slows to a stop at the very end)
  assert.ok(hero.arrived, 'the leader reached the end of its walk');
  assert.ok(slow < 10, `the leader was held up ${slow} steps`);
  assert.ok(worst >= 1.9, `closest ${worst.toFixed(2)} r`);
});

test('tight spaces: in a 1.4 m corridor the companions fall in behind, and spread out again after', () => {
  const walls = [{ minX: -10, minZ: 10, maxX: -0.7, maxZ: 22 }, { minX: 0.7, minZ: 10, maxX: 10, maxZ: 22 }];
  const c = createCrowd({ seed: 7, obstacles: walls });
  const hero = c.add({ x: 0, z: 0, r: 0.4, speed: 2, fixed: true }).follow([[0, 34]]);
  const comp = [0, 1, 2].map(i => c.add({ x: i - 1, z: 1.5, r: 0.4, speed: 3 }));
  c.formation(hero, comp, { shape: 'line', mode: 'front' });
  const obs = new Obstacles(walls);
  let behind = 0, inWall = 0, samples = 0;
  run(c, 18, () => {
    for (const m of comp) if (obs.hit(m.x, m.z, m.r * 0.8)) inWall++;
    if (hero.z > 13 && hero.z < 20) { samples++; behind += comp.filter(m => m.slotBack).length; }
  });
  assert.equal(inWall, 0, 'a companion inside a wall');
  assert.ok(behind / samples >= 2, `in the corridor ${(behind / samples).toFixed(1)} of 3 fell back`);
  assert.ok(comp.every(m => !m.slotBack), 'out of the corridor everyone is back in formation');
});

test('regroup: a companion released to fight comes back to its slot with a catch-up boost', () => {
  const c = createCrowd({ seed: 8 });
  const hero = c.add({ x: 0, z: 0, r: R, speed: 2, fixed: true }).follow([[0, 80]]);
  const comp = [0, 1].map(i => c.add({ x: i, z: 2, r: R, speed: 3 }));
  const f = c.formation(hero, comp, { mode: 'front' });
  run(c, 3); f.release(comp[0]); comp[0].seek(-8, 0);
  run(c, 4); assert.ok(Math.hypot(comp[0].x - hero.x, comp[0].z - hero.z) > 6, 'it went off to fight');
  comp[0].busy = false; comp[0].mode = 'slot';
  let boosted = false; run(c, 1, () => { if (comp[0].slotBoost > 1.3) boosted = true; });
  assert.ok(boosted, 'catch-up boost while far');
  run(c, 8);
  assert.ok(comp[0].slotFar < 1.2, `back in its slot (${comp[0].slotFar.toFixed(2)} m)`);
});

test('a herd runs TOGETHER from a threat and settles again', () => {
  const c = createCrowd({ seed: 9 });
  const deer = []; for (let i = 0; i < 12; i++) deer.push(c.add({ x: (i % 4) * 1.5, z: Math.floor(i / 4) * 1.5, r: 0.45, speed: 5 }));
  const herd = c.herd(deer, { home: [2, 2], radius: 30 });
  run(c, 2);
  c.threats.push({ x: -4, z: 2, range: 8 });
  run(c, 0.2); assert.equal(herd.state, 'flee');
  run(c, 3);
  const mean = Math.atan2(deer.reduce((s, d) => s + d.vx, 0), deer.reduce((s, d) => s + d.vz, 0));
  const off = Math.max(...deer.map(d => Math.abs(((Math.atan2(d.vx, d.vz) - mean + Math.PI * 3) % (Math.PI * 2)) - Math.PI)));
  assert.ok(off < 0.9, `all run the same way (widest ${off.toFixed(2)} rad off)`);
  assert.ok(deer.every(d => d.x > 2), 'every one ran away from the threat side');
  let cx = 0, cz = 0; for (const d of deer) { cx += d.x; cz += d.z; } cx /= deer.length; cz /= deer.length;
  // one group: nobody further from the middle than the outermost running place (spread 2.2 x 0.62 x 0.8 x sqrt(11.5) = 3.7 m) + 3 m
  const far = Math.max(...deer.map(d => Math.hypot(d.x - cx, d.z - cz)));
  assert.ok(far < 6.7 + 0.01, `they stayed one group (furthest ${far.toFixed(1)} m from the middle)`);
  c.threats.length = 0; run(c, 8); assert.equal(herd.state, 'graze', 'calm again');
});

test('same seed, same steps → the same crowd; frame rate does not matter', () => {
  const make = () => { const c = createCrowd({ seed: 11 }); const ms = []; for (let i = 0; i < 20; i++) ms.push(c.add({ x: i % 5, z: Math.floor(i / 5), r: 0.4, speed: 2.5 })); c.herd(ms, { radius: 10, roam: 1, graze: [1, 2] }); return c; };
  const a = make(), b = make(), d = make();
  for (let i = 0; i < 600; i++) a.update(1 / 60);
  for (let i = 0; i < 600; i++) b.update(1 / 60);
  for (let i = 0; i < 250; i++) d.update(1 / 25);
  assert.deepEqual(a.agents.map(x => [x.x, x.z]), b.agents.map(x => [x.x, x.z]));
  assert.deepEqual(a.agents.map(x => [x.x.toFixed(6), x.z.toFixed(6)]), d.agents.map(x => [x.x.toFixed(6), x.z.toFixed(6)]), '60 fps and 25 fps give the same walk');
});

test('steerMoves (a game moving its own creatures): opposite walkers bend round each other; a fixed hero is never pushed', () => {
  const us = [{ x: -6, z: 0, r: R }, { x: 6, z: 0.05, r: R }, { x: 0, z: 4, r: R, fixed: true }];
  let worst = Infinity;
  for (let t = 0; t < 200; t++) {
    for (const u of us) { u.px = u.x; u.pz = u.z; }
    us[0].x += 0.05; us[1].x -= 0.05;   // the game walks them straight at each other
    steerMoves(us, 0.05);
    worst = Math.min(worst, Math.hypot(us[0].x - us[1].x, us[0].z - us[1].z) / R);
  }
  assert.ok(worst >= 1.9, `closest ${worst.toFixed(2)} r`);
  assert.ok(us[0].x > 3 && us[1].x < -3, 'they got past each other');
  assert.deepEqual([us[2].x, us[2].z], [0, 4]);
  // a pile of ten on one spot comes apart
  const pile = Array.from({ length: 10 }, () => ({ x: 3, z: 3, r: R }));
  resolveOverlaps(pile, { iterations: 40 });
  let m = Infinity; for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) m = Math.min(m, Math.hypot(pile[i].x - pile[j].x, pile[i].z - pile[j].z));
  assert.ok(m >= R * 1.9, `pile: closest ${m.toFixed(2)}`);
});

test('pieces: grid queries match brute force; slot layouts; V slots; boids pull a stray bird toward its flock', () => {
  const pts = Array.from({ length: 300 }, (_, i) => ({ x: Math.sin(i * 12.9898) * 40, z: Math.cos(i * 78.233) * 40 }));
  const g = new SpatialHash(3).build(pts), out = new Int32Array(300);
  for (const [i, r] of [[0, 5], [17, 9], [123, 2.5]]) {
    const n = g.near(pts[i].x, pts[i].z, r, out, i), got = [...out.subarray(0, n)].sort((a, b) => a - b);
    const want = pts.map((p, j) => j).filter(j => j !== i && Math.hypot(pts[j].x - pts[i].x, pts[j].z - pts[i].z) <= r);
    assert.deepEqual(got, want);
  }
  for (const s of FORMATION_SHAPES) { const o = formationOffsets(s, 5, 2); assert.equal(o.length, 5); for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) assert.ok(Math.hypot(o[i].s - o[j].s, o[i].f - o[j].f) > 1.2, `${s}: slots ${i} and ${j} too close`); }
  assert.deepEqual(vSlot(0), { back: 0, side: 0 });
  const v1 = vSlot(1, { angle: 0.6, spacing: 1 }), v2 = vSlot(2, { angle: 0.6, spacing: 1 });
  assert.ok(v1.side > 0 && v2.side < 0 && Math.abs(v1.back - v2.back) < 1e-9);
  const birds = Array.from({ length: 30 }, (_, i) => ({ p: [i % 6, 10 + (i % 3), Math.floor(i / 6)], v: [1, 0, 0] }));
  birds.push({ p: [9, 10, 2], v: [0, 0, 1] });
  const g3 = new SpatialHash3(4).build(birds), acc = [0, 0, 0];
  const k = boids3(30, birds, g3, { view: 8, neighbours: 7, sepR: 0.8, sep: 5, align: 1, cohere: 1 }, acc);
  assert.equal(k, 7);
  assert.ok(acc[0] < 0, 'cohesion pulls it back toward the flock');
  assert.ok(acc[2] < 0, "alignment turns it toward the flock's heading");
});

// Herd + mount check (2026-12-01, codex-recommendations "Fauna Kit and Crowd Kit"): a herd driven through a gate in a
// fence a little wider than one body. Before the fix the members whose place round the moving centre lay behind the
// fence pressed against it (4 of the 5 cases below never got everyone through in 90 s, the 5th took 66 s); now they walk the centre's trail.
function gateRun({ r, gap, n, gateX = 0, route }) {
  const fence = [{ minX: -30, minZ: -0.1, maxX: gateX - gap / 2, maxZ: 0.1 }, { minX: gateX + gap / 2, minZ: -0.1, maxX: 30, maxZ: 0.1 }];
  const c = createCrowd({ seed: 3, obstacles: fence });
  const ms = []; for (let i = 0; i < n; i++) ms.push(c.add({ x: (i % 4 - 1.5) * 1.6, z: -6 - Math.floor(i / 4) * 1.6, r, speed: 2 }));
  const herd = c.herd(ms, { home: [0, -6], radius: 4, scare: 0 });
  route ? herd.follow(route) : herd.moveTo(0, 10);
  let closest = Infinity, inFence = 0, through = -1, t = 0;
  run(c, 90, () => {
    t += 1 / c.C.hz;
    if (herd.state === 'graze') herd.timer = 99;   // stay put once there
    closest = Math.min(closest, c.minGap());
    for (const m of ms) for (const b of fence) { const cx = Math.max(b.minX, Math.min(m.x, b.maxX)), cz = Math.max(b.minZ, Math.min(m.z, b.maxZ)); inFence = Math.max(inFence, m.r - Math.hypot(m.x - cx, m.z - cz)); }
    if (through < 0 && ms.every(m => m.z > 1)) through = t;
  });
  return { closest, inFence, through };
}
test('a herd goes through a gate barely wider than one body: all through, nobody in the fence or in each other', () => {
  for (const [r, gap, n, max] of [[0.45, 1.3, 8, 30], [0.45, 1.1, 8, 30], [0.6, 1.5, 6, 30], [0.6, 1.4, 10, 60], [0.3, 0.8, 12, 30]]) {
    const o = gateRun({ r, gap, n });
    assert.ok(o.through > 0 && o.through < max, `r ${r} gap ${gap} ×${n}: everyone through after ${o.through.toFixed(1)} s`);
    assert.ok(o.closest >= 0.98, `r ${r} gap ${gap}: two bodies overlapped (${o.closest.toFixed(3)} of touching)`);
    assert.ok(o.inFence < 0.01, `r ${r} gap ${gap}: a body ${o.inFence.toFixed(3)} m into the fence`);
  }
});
test('a gate off to one side: the herd follows waypoints (any A* result) and the cut-off ones walk its trail', () => {
  const o = gateRun({ r: 0.5, gap: 1.3, n: 8, gateX: 9, route: [[9, -2], [9, 2], [2, 9]] });
  assert.ok(o.through > 0 && o.through < 60, `everyone through after ${o.through.toFixed(1)} s`);
  assert.ok(o.closest >= 0.98 && o.inFence < 0.01);
});
