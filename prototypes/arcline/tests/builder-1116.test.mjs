// Owner reports 2026-11-16 (#72 #73 #76 #78 #82 #86) — the defence and building fixes, tested on the real sim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startCity, freshTuning } from './arcline-setup.mjs';
import { T } from '../js/sim/tuning.js';
import * as B from '../js/sim/build.js';
import { turretStats, statRows, keyLine, MK, mkOf, refreshArms } from '../js/sim/arms.js';
import { ensureShips, answer, GOODS, supplyDrop } from '../js/sim/ships.js';
import { addGhost, ghostAt, quoteGhost, rebuildGhost, bulkPlan, bulkRebuild, wallTick, wallState, wallLook, damagedWalls } from '../js/sim/repair.js';
import { makeField, syncField } from '../js/sim/nests.js';
import { snapshot, record, undo, nextUndo } from '../js/sim/undo.js';
import { pylonPlan } from '../js/sim/networks.js';
import { Grid, T as K } from '../../../citykit/js/world/field.js';
import { Horde } from '../../../citykit/js/world/horde.js';
import { Defence } from '../../../citykit/js/world/defence.js';
import { dirOfHeading, headingOfDir, toScreen } from '../../../citykit/js/iso.js';
import { readFileSync } from 'node:fs';
// the facing counts the City Kit bakes (its recipe files import three.js, so read the number from the source)
const dirsIn = (file, group) => Math.min(...[...readFileSync(new URL(`../../../citykit/js/kit/${file}`, import.meta.url), 'utf8').matchAll(new RegExp(`group: '${group}', size: \\[1, 1\\], dirs: (\\d+)`, 'g'))].map(m => +m[1]));
const RECIPE_DIRS = { turret: dirsIn('defence.js', 'defence'), creature: dirsIn('creatures.js', 'creatures') };

const screenAng = (h, rot) => { const s = toScreen(Math.cos(h), Math.sin(h), 0, rot); return Math.atan2(s.sy, s.sx); };
const angDiff = (a, b) => { let d = Math.abs(a - b) % (Math.PI * 2); return Math.min(d, Math.PI * 2 - d) * 180 / Math.PI; };

// ---------------------------------------------------------------- #72 turrets face their target
test('#72 a turret aims from the middle of its tile: a creature straight "south" of it is straight south', () => {
  const g = new Grid(20, 20).solve([[10, 18]]), h = new Horde(g), d = new Defence(h);
  const t = d.add('pulse', 5, 5); t.cool = 99;
  for (const [cx, cz, want] of [[5.5, 8.5, 90], [8.5, 5.5, 0], [5.5, 2.5, -90], [2.5, 5.5, 180], [7.5, 7.5, 45]]) {
    h.list.length = 0; h.spawn('brute', cx, cz); t.target = null;
    d.step(1 / 30);
    assert.ok(angDiff(t.heading, want * Math.PI / 180) < 0.5, `creature at ${cx},${cz}: heading ${(t.heading * 180 / Math.PI).toFixed(1)}° wants ${want}°`);
  }
});
test('#72 every rotating picture is at most half a facing step off on screen: turrets ≤ 6°, creatures ≤ 12°', () => {
  for (const [kind, n, limit] of [['turret', RECIPE_DIRS.turret, 6], ['creature', RECIPE_DIRS.creature, 12]]) {
    let worst = 0;
    for (let rot = 0; rot < 4; rot++) for (let k = 0; k < 360; k++) {
      const h = k * Math.PI / 180, dir = dirOfHeading(h, n, rot), drawn = headingOfDir(dir, n, 0);   // what map.js picks and Sprites.facing bakes
      worst = Math.max(worst, angDiff(screenAng(drawn, 0), screenAng(h, rot)));
    }
    assert.ok(worst <= limit, `${kind}s (${n} facings) up to ${worst.toFixed(1)}° off on screen`);
  }
});

// ---------------------------------------------------------------- #78 Mk II parts refit turrets, visibly
test('#78 buying Pulse Gun Mk II parts refits every Pulse Gun, standing and new, and says so with numbers', () => {
  freshTuning();
  const { r, x0, z0 } = startCity({ money: 1e6 });
  r.stock.crystal = 999;
  assert.ok(B.buildTurret(r, 'tur-pulse', x0 + 10, z0 + 8).ok);
  assert.ok(B.buildTurret(r, 'tur-pulse', x0 + 12, z0 + 8).ok);
  const before = turretStats(r, 'pulse');
  ensureShips(r);
  const g = GOODS.find(o => o.id === 'mk2-pulse');
  r.ships.passing.push({ id: 77, kind: 'merchant', cls: 'merchant', name: 'Test', title: 'Test', came: r.day, leaves: r.day + 5, offer: { goods: [g.id] } });
  const res = answer(r, 77, g.id);
  assert.ok(res.ok, res.why);
  assert.equal(mkOf(r, 'pulse'), 2);
  assert.ok(r.turrets.every(t => t.tier === 2), 'the standing guns are refitted');
  const after = turretStats(r, 'pulse');
  assert.ok(Math.abs(after.damage / before.damage - MK[2].damage) < 1e-9);
  assert.match(res.text, /Pulse Gun Mk II: your 2 Pulse Guns are refitted — damage 7 → 10 a shot/);
  assert.ok(B.buildTurret(r, 'tur-pulse', x0 + 14, z0 + 8).ok);
  assert.equal(r.turrets.at(-1).tier, 2, 'a new one is built at Mk II');
  assert.match(statRows(r, { turret: 'pulse', power: -3, upkeep: 10 }).map(x => x.join(' ')).join('|'), /Damage 10 a bolt/);
  assert.match(keyLine(r, { turret: 'pulse' }), /dmg\/s · 6 tiles/);
});
test('#78 a part found in a sponsor crate refits too, and the wall blueprint toughens standing walls', () => {
  freshTuning();
  const { r, x0, z0 } = startCity({ money: 1e6 });
  r.milestone = 1; ensureShips(r);
  assert.ok(B.buildTurret(r, 'tur-pulse', x0 + 10, z0 + 8).ok);
  const old = T.rarePartChance; T.rarePartChance = 1;
  const drop = supplyDrop(r, Object.assign(() => 0.5, { range: (a, b) => (a + b) / 2, pick: a => a[0], chance: () => true, int: a => a }));
  T.rarePartChance = old;
  assert.ok(drop.part, 'a part came down');
  const g = GOODS.find(o => o.id === drop.part);
  if (g.turret === 'pulse') { assert.equal(r.turrets[0].tier, 2); assert.match(drop.text, /refitted/); }
  assert.ok(B.buildWall(r, [[x0 + 20, z0 + 20]], 'wall-1').ok);
  const i = (z0 + 20) * r.size + x0 + 20;
  r.ships.goods['bp-walls'] = r.day;
  refreshArms(r, GOODS.filter(o => r.ships.goods[o.id] != null));
  assert.equal(Math.round(r.tiles.wallHp[i]), 275); assert.equal(Math.round(B.wallMax(r, i)), 275);
});

// ---------------------------------------------------------------- #73 ghosts + bulk rebuild
test('#73 a wall, turret and building the creatures destroy leave ghosts; one rebuilds by tap, the rest in bulk', () => {
  freshTuning();
  const { r, x0, z0 } = startCity({ money: 1e6 });
  assert.ok(B.buildWall(r, B.lineTiles(x0 + 8, z0 + 12, x0 + 12, z0 + 12), 'wall-1').ok);
  assert.ok(B.buildTurret(r, 'tur-pulse', x0 + 8, z0 + 14).ok);
  assert.ok(B.place(r, 'svc-park', x0 + 14, z0 + 14).ok);
  const g = makeField(r), N = r.size;
  // the creatures break two walls, the turret and the park
  for (const [x, z] of [[x0 + 8, z0 + 12], [x0 + 9, z0 + 12], [x0 + 8, z0 + 14], [x0 + 14, z0 + 14]]) { g.kind[z * N + x] = K.LAND; g.hp[z * N + x] = 0; }
  const out = syncField(r, g);
  assert.ok(out.changed);
  assert.equal(r.ghosts.length, 4, JSON.stringify(r.ghosts));
  assert.equal(ghostAt(r, x0 + 15, z0 + 15)?.id, 'svc-park', 'the whole 2×2 footprint is the ghost');
  const wallGhost = ghostAt(r, x0 + 8, z0 + 12), q = quoteGhost(r, wallGhost);
  assert.ok(q.ok); assert.equal(q.cost, 40);
  const m0 = r.money; assert.ok(rebuildGhost(r, wallGhost).ok);
  assert.equal(m0 - r.money, 40); assert.equal(r.tiles.wall[(z0 + 12) * N + x0 + 8], 1); assert.equal(r.ghosts.length, 3);
  // bulk: defences only, then everything
  const pd = bulkPlan(r, { buildings: false, defences: true, walls: false });
  assert.deepEqual(pd.counts, { walls: 1, turrets: 1, buildings: 0 }); assert.equal(pd.cost, 40 + 700);
  const pa = bulkPlan(r, { buildings: true, defences: true, walls: false });
  assert.equal(pa.counts.buildings, 1); assert.equal(pa.cost, 40 + 700 + 1800);
  r.money = 100; assert.equal(bulkPlan(r, {}).ok, false); assert.match(bulkPlan(r, {}).why, /Needs ¢/);
  r.money = 1e6; const res = bulkRebuild(r, { buildings: true, defences: true, walls: true });
  assert.ok(res.ok); assert.equal(res.rebuilt, 3); assert.equal(r.ghosts.length, 0);
  assert.ok(r.turrets.some(t => t.x === x0 + 8 && t.z === z0 + 14)); assert.ok(r.lots.some(l => l.id === 'svc-park'));
});
test('#73 a ghost under a new road or building: blocked ones are left out of the bulk total; bulldoze clears a ghost', () => {
  freshTuning();
  const { r, x0, z0 } = startCity({ money: 1e6 });
  addGhost(r, { kind: 'turret', x: x0 + 6, z: z0 + 3, id: 'tur-pulse' });   // on the main road now
  addGhost(r, { kind: 'wall', x: x0 + 20, z: z0 + 20, v: 1 });
  const p = bulkPlan(r, {}); assert.equal(p.blocked, 1); assert.equal(p.counts.walls, 1);
  assert.ok(B.bulldoze(r, [[x0 + 20, z0 + 20]]).ok); assert.equal(ghostAt(r, x0 + 20, z0 + 20), null);
});

// ---------------------------------------------------------------- #82 walls heal above half
test('#82 a wall above half health heals to full after a quiet spell; below half it stays damaged and looks it', () => {
  freshTuning();
  const { r, x0, z0 } = startCity({ money: 1e6 });
  assert.ok(B.buildWall(r, [[x0 + 20, z0 + 20], [x0 + 21, z0 + 20]], 'wall-1').ok);
  const a = (z0 + 20) * r.size + x0 + 20, b = a + 1, day = T.dayLengthSec;
  wallTick(r, 0);
  r.tiles.wallHp[a] = 220 * 0.6; r.tiles.wallHp[b] = 220 * 0.4;   // both hit just now
  wallTick(r, 0.01);
  assert.equal(wallState(r, a).fighting, true);
  assert.equal(wallLook(0.6), 0); assert.equal(wallLook(0.4), 1); assert.equal(wallLook(0.2), 2);
  // quiet for a few seconds: nothing yet
  r.day += 4 / day; wallTick(r, 4 / day); assert.ok(r.tiles.wallHp[a] < 220 * 0.61);
  // then it heals: from 60% to full in well under the full-heal time
  for (let s = 0; s < 20; s++) { r.day += 1 / day; wallTick(r, 1 / day); }
  assert.equal(Math.round(r.tiles.wallHp[a]), 220);
  assert.equal(Math.round(r.tiles.wallHp[b]), 88, 'below half: no self-repair');
  assert.match(wallState(r, b).text, /can't heal itself/);
  assert.deepEqual(damagedWalls(r), [[x0 + 21, z0 + 20]]);
});

// ---------------------------------------------------------------- #76 undo
test('#76 undo puts back a multi-tile road and a wall run for a full refund, within the minute only', () => {
  freshTuning();
  const { r, x0, z0 } = startCity({ money: 50000 });
  const N = r.size, t0 = 1_000_000;
  let s = snapshot(r); const m0 = r.money;
  assert.ok(B.buildRoad(r, B.lineTiles(x0 + 8, z0 + 10, x0 + 16, z0 + 14)).ok);
  record(r, s, 'Street', t0);
  s = snapshot(r); const m1 = r.money;
  assert.ok(B.buildWall(r, B.lineTiles(x0 + 20, z0 + 8, x0 + 20, z0 + 16), 'wall-1').ok);
  record(r, s, 'Barrier Wall', t0 + 1000);
  assert.equal(nextUndo(r, t0 + 2000).label, 'Barrier Wall'); assert.equal(nextUndo(r, t0 + 2000).secondsLeft, 59);
  assert.ok(undo(r, t0 + 2000).ok);
  assert.equal(r.money, m1); for (let z = z0 + 8; z <= z0 + 16; z++) assert.equal(r.tiles.wall[z * N + x0 + 20], 0);
  assert.ok(undo(r, t0 + 3000).ok);
  assert.equal(r.money, m0); assert.equal(r.tiles.road[(z0 + 10) * N + x0 + 8], 0); assert.equal(r.tiles.road[(z0 + 14) * N + x0 + 16], 0);
  assert.equal(undo(r, t0 + 4000).ok, false);
  // too late
  s = snapshot(r); B.buildRoad(r, B.lineTiles(x0 + 8, z0 + 10, x0 + 12, z0 + 10)); record(r, s, 'Street', t0);
  assert.equal(nextUndo(r, t0 + 61_000), null); assert.equal(undo(r, t0 + 61_000).ok, false);
});
test('#76 undo of a turret and a building gives back credits and materials; money earned since is kept', () => {
  freshTuning();
  const { r, x0, z0 } = startCity({ money: 50000 });
  r.stock.steel = 100; r.milestone = 6;
  let s = snapshot(r);
  assert.ok(B.buildTurret(r, 'tur-rail', x0 + 10, z0 + 8).ok); record(r, s, 'Rail Lance', 0);
  r.money += 1234;   // income since
  const before = r.money; assert.ok(undo(r, 1000).ok);
  assert.equal(r.money, before + 5200); assert.equal(r.stock.steel, 100); assert.equal(r.turrets.length, 0);
  s = snapshot(r); const lot = B.place(r, 'svc-park', x0 + 10, z0 + 8).lot; record(r, s, 'Park', 0);
  assert.ok(undo(r, 1000).ok); assert.ok(!r.lots.includes(lot)); assert.equal(r.tiles.lot[(z0 + 8) * r.size + x0 + 10], -1);
});

// ---------------------------------------------------------------- #86 no pylon on a turret
test('#86 a power line over a turret, a wall or a building never puts a pylon on that tile', () => {
  freshTuning();
  const { r, x0, z0 } = startCity({ money: 1e6 });
  const z = z0 + 12;
  assert.ok(B.buildTurret(r, 'tur-pulse', x0 + 10, z).ok);
  assert.ok(B.buildLine(r, B.lineTiles(x0 + 4, z, x0 + 16, z), 'power').ok);
  // only the stretch over the turret left (the owner's case: the rest was bulldozed)
  for (let x = x0 + 4; x <= x0 + 16; x++) if (x !== x0 + 10) r.tiles.power[z * r.size + x] = 0;
  r.lineRev++;
  assert.ok(!pylonPlan(r).poles.some(p => p.x === x0 + 10 && p.z === z), 'no pylon drawn on the turret');
  // and a turret built under an existing pole moves the pole off it
  for (let x = x0 + 4; x <= x0 + 16; x++) r.tiles.power[z * r.size + x] = 1; r.lineRev++;
  assert.ok(B.buildTurret(r, 'tur-pulse', x0 + 4, z).ok);
  assert.ok(!pylonPlan(r).poles.some(p => r.turrets.some(t => t.x === p.x && t.z === p.z)));
});
