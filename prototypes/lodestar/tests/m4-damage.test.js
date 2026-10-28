// THE damage rule (PLAN §0.7, M4 tests): one module decides (js/sim/defence/targets.js) and every attacker asks it.
//  * the table: for EVERY building row in buildings.json (other milestones' rows included) and every entity kind,
//    an enemy may or may not damage it exactly as §0.7 says;
//  * behaviour: enemies standing beside roads, bridges, a depot, a porters' hut, a house and a salvage pile for 60 s
//    of a raid do zero damage; beside a camp and a watch post they do;
//  * a porter is fair game only while it travels; builders never;
//  * our own blasts follow the physics (they hurt our production and military buildings and walls) but never
//    infrastructure; our mortar shells are fuzed and never hurt our own side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { flat, run, put, paint, wallNow, enemyAt, SUB } from './m4-helpers.js';
import { classOf, canDamage, RULE } from '../js/sim/defence/targets.js';
import { loadData } from '../tools/lib-data.mjs';
import { ROAD, BRIDGE } from '../js/world/grid.js';

const ENEMY = { team: 1 }, OWN = { team: 0, kind: 'blast' };

test('the table: every building row, by its tag — production and military yes; infrastructure and town never', () => {
  const sim = flat();
  const data = loadData();
  assert.ok(data.buildings.list.length >= 13);
  for (const row of data.buildings.list) {
    const b = { kind: 'building', type: row.id, built: 1, hp: 100, hpMax: 100, fp: { x0: 0, y0: 0, w: 1, h: 1, cx: 0, cy: 0 } };
    const want = row.tag === 'production' || row.tag === 'military';
    assert.equal(canDamage(sim, b, ENEMY), want, `enemy vs ${row.id} (${row.tag})`);
    assert.equal(canDamage(sim, b, OWN), want, `own fire/blast vs ${row.id} (${row.tag})`);
    // an unfinished site is never a target (there is nothing standing yet)
    assert.equal(canDamage(sim, { ...b, built: 0.5 }, ENEMY), false, `site of ${row.id}`);
  }
  // the named infrastructure of §0.7
  for (const id of ['depot', 'porter_hut', 'cart_shed']) assert.equal(data.buildings.list.find((r) => r.id === id).tag, 'infra', id);
  for (const r of data.buildings.list.filter((x) => x.tag === 'town')) assert.equal(canDamage(sim, { kind: 'building', type: r.id, built: 1 }, ENEMY), false, `town ${r.id}`);
  assert.equal(classOf(sim, { kind: 'building', type: 'hq', built: 1 }), 'military');
});

test('the table: entity kinds — units yes, carriers only on the move, builders/settlers/piles/roads/rails never; enemies and nests only by us', () => {
  const sim = flat();
  const porter = { kind: 'vehicle', type: 'porter', route: { cells: [] }, state: 'moving' };
  const parked = { kind: 'vehicle', type: 'porter', route: null, state: 'waiting' };
  const cases = [
    [porter, true, true], [parked, false, false],
    [{ kind: 'squad', type: 'militia' }, true, true],
    [{ kind: 'worker', type: 'builder', route: {} }, false, false],
    [{ kind: 'vehicle', type: 'migrant', route: {} }, false, false],
    [{ kind: 'pile', type: 'pile' }, false, false],
    [{ kind: 'road' }, false, false], [{ kind: 'rail' }, false, false], [{ kind: 'cliff' }, false, false],
    [{ kind: 'depot' }, false, false], [{ kind: 'station' }, false, false],
    [{ kind: 'enemy', type: 'skitter' }, false, true],
    [{ kind: 'nest', type: 'skitterkin' }, false, true],
  ];
  for (const [t, enemy, own] of cases) {
    assert.equal(canDamage(sim, t, ENEMY), enemy, `enemy vs ${t.kind}/${t.type || ''}${t.route ? ' moving' : ''}`);
    assert.equal(canDamage(sim, t, OWN), own, `own vs ${t.kind}/${t.type || ''}`);
  }
  // a train (a vehicle row with protected: 'moving', M10) is the other way round
  sim.data.V.train_test = { id: 'train_test', protected: 'moving', tag: 'vehicle' };
  assert.equal(canDamage(sim, { kind: 'vehicle', type: 'train_test', route: {} }, ENEMY), false, 'a moving train cannot be hit');
  assert.equal(canDamage(sim, { kind: 'vehicle', type: 'train_test', route: null }, ENEMY), true, 'a standing train can');
  // wall sections are military while standing
  const v = wallNow(sim, [[100, 100], [160, 100]]);
  assert.equal(canDamage(sim, { kind: 'section', wall: v, i: 0 }, ENEMY), true);
  v.sections[0].state = 'broken';
  assert.equal(canDamage(sim, { kind: 'section', wall: v, i: 0 }, ENEMY), false, 'a broken section has nothing left to hit');
  // the rule table itself names nothing else
  assert.deepEqual([...RULE.enemy].sort(), ['military', 'production', 'unit', 'vehicle']);
});

test('behaviour: 60 s of enemies beside roads, a bridge, a depot, a porters\' hut, a house and a pile — zero damage; a camp beside them is hit', () => {
  const sim = flat({ size: 768, stock: { timber: 2000, stone: 400 } });
  const g = sim.world.g;
  // a road with a bridge over a shallow ford
  paint(sim, 470, 300, 490, 420, 'shallow');
  const r = sim.send({ t: 'drawRoad', pts: [[420, 360], [540, 360]] });
  assert.ok(r.ok, r.why);
  run(sim, 4000, (s) => s.roads.get(r.id).spans.every((p) => p.done));
  assert.ok(sim.roads.get(r.id).spans.every((p) => p.done), 'road laid');
  const roadBefore = [];
  for (let x = 420; x <= 540; x++) roadBefore.push(g.cells[g.idx(x, 360)] & (ROAD | BRIDGE));
  const depot = put(sim, 'depot', 300, 520, { instant: true });
  const hut = put(sim, 'porter_hut', 340, 520, { instant: true });
  const tags = sim.data.raw.buildings.list;
  const houseRow = tags.find((x) => x.tag === 'town' && x.start && !x.fishing && !x.field);
  const house = houseRow ? put(sim, houseRow.id, 380, 520, { instant: true }) : null;
  const pile = sim.dropPile(600, 600, { timber: 5 });
  const watch = put(sim, 'watch_post', 460, 560, { instant: true });
  // enemies posted beside each (still: they stay where they are put and bite what they may)
  const posted = [];
  const ring = (cx, cy, rr) => { for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; posted.push(enemyAt(sim, k % 3 === 0 ? 'gnasher' : 'skitter', Math.round(cx + Math.cos(a) * rr), Math.round(cy + Math.sin(a) * rr), { still: true })); } };
  for (let x = 425; x <= 535; x += 12) posted.push(enemyAt(sim, 'skitter', x, 360, { still: true })); // on the road and the bridge
  ring(depot.fp.cx, depot.fp.cy, 6.5); ring(hut.fp.cx, hut.fp.cy, 5.5); if (house) ring(house.fp.cx, house.fp.cy, 5.5);
  ring(600.5, 600.5, 1.5);
  ring(watch.fp.cx, watch.fp.cy, 4.6);
  const hp0 = { depot: depot.hp, hut: hut.hp, house: house?.hp, watch: watch.hp };
  run(sim, 1200);
  assert.ok(!depot.removed && depot.hp === hp0.depot, 'depot untouched');
  assert.ok(!hut.removed && hut.hp === hp0.hut, 'porters\' hut untouched');
  if (house) assert.ok(!house.removed && house.hp === hp0.house, 'house untouched');
  assert.ok(!pile.removed && pile.store.timber === 5, 'pile untouched');
  const roadAfter = [];
  for (let x = 420; x <= 540; x++) roadAfter.push(g.cells[g.idx(x, 360)] & (ROAD | BRIDGE));
  assert.deepEqual(roadAfter, roadBefore, 'every road and bridge cell still there');
  assert.ok(watch.removed || watch.hp < hp0.watch, 'the watch post (military) was hit');
});

test('carriers: a porter on the move is bitten and drops its load; standing by the store it is not; a lost porter is replaced', () => {
  const sim = flat({ stock: { timber: 400 } });
  const p = sim.ents.list('vehicle').find((v) => v.type === 'porter');
  p.x = 100.5 * SUB; p.y = 100.5 * SUB; p.idleSince = sim.tick; // out in the field, away from the HQ (which they would bite first)
  const e = enemyAt(sim, 'skitter', Math.floor(p.x / SUB) + 1, Math.floor(p.y / SUB), { still: true });
  run(sim, 60);
  assert.ok(!p.removed && !(p.hpMax > 1 && p.hp < p.hpMax), 'a parked porter is left alone');
  // send it walking past
  const r = sim.paths.find(Math.floor(p.x / SUB), Math.floor(p.y / SUB), Math.floor(p.x / SUB) + 40, Math.floor(p.y / SUB), p.vrow);
  p.cargo = { timber: 6 };
  sim.movers.go(p, r);
  const more = [8, 16, 24, 32].map((dx) => enemyAt(sim, 'skitter', Math.floor(p.x / SUB) + dx, Math.floor(p.y / SUB) + 1, { still: true }));
  run(sim, 400, () => p.removed);
  assert.ok(p.removed, 'the moving porter was killed');
  assert.ok(sim.ents.list('pile').some((q) => q.store.timber === 6), 'its load is on the ground (nothing vanished)');
  const before = sim.ents.list('vehicle').filter((v) => v.type === 'porter').length;
  for (const x of [e, ...more]) if (!x.removed) sim.ents.remove(x.id);
  run(sim, sim.data.raw.balance.defence.crew.respawn + 40);
  assert.equal(sim.ents.list('vehicle').filter((v) => v.type === 'porter').length, before + 1, 'a new porter came from home');
});

test('our own blasts: production / military / walls take it, infrastructure never; our shells are fuzed for our side', () => {
  const sim = flat({ size: 768, stock: { timber: 2000, stone: 400 } });
  const depot = put(sim, 'depot', 300, 300, { instant: true });
  const watch = put(sim, 'watch_post', 330, 300, { instant: true });
  const v = wallNow(sim, [[296, 314], [340, 314]]);
  const d0 = depot.hp, w0 = watch.hp, s0 = v.sections.map((s) => s.hp);
  sim.world.blast(316, 304, 14, 1.2, { by: 'shell', splash: 14, damage: 80 });
  assert.equal(depot.hp, d0, 'a shell never hurts our depot');
  assert.equal(watch.hp, w0, 'a shell never hurts our own tower');
  assert.ok(v.sections.every((s, i) => s.hp === s0[i]), 'nor our wall');
  sim.world.blast(316, 304, 14, 1.2);                 // a plain blast (a spell, a stray barrel)
  assert.equal(depot.hp, d0, 'the depot (infrastructure) is never hurt');
  assert.ok(watch.hp < w0, 'the watch post (military) is');
  assert.ok(v.sections.some((s, i) => s.hp < s0[i]), 'so is the wall');
});
