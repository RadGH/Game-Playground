// M6 mana store, refining, batteries, crystals and the console contract (PLAN M6, §0.11). Rules, not wording.
import test from 'node:test';
import assert from 'node:assert/strict';
import { manaBase, run, hqOf } from './m6-helpers.js';
import { put } from './m3-helpers.js';
import { cell } from '../js/world/grid.js';
import { loadData } from '../tools/lib-data.mjs';
import { gaugeAngle } from '../js/console/machines/gauge.js';

test('regen stops at the regen share of the cap (odd knob 0.37), and refined crystal passes it', () => {
  const { sim, M } = manaBase({ mana: 0, edit: (d) => { d.mana.store.regenShare = 0.37; } });
  run(sim, 3000);
  assert.equal(M.store(), M.cap() * 0.37, 'regen tops out exactly at 37% of the cap');
  run(sim, 600);
  assert.equal(M.store(), 37, 'and stays there');
  sim.send({ t: 'dev.give', res: 'crystal', n: 200 });
  run(sim, 3000);
  assert.ok(M.store() > 37, `refined crystal fills past the regen line (${M.store()})`);
  assert.ok(M.store() <= M.cap(), 'never past the cap');
  assert.ok(M.state.refined > 0);
});

test('regen runs at the data rate (odd knob 0.7 a second)', () => {
  const { sim, M } = manaBase({ mana: 0, edit: (d) => { d.mana.store.regenPerSecond = 0.7; } });
  run(sim, 200); // 10 s
  assert.ok(Math.abs(M.store() - 7) < 0.01, `10 s of regen = 7 (got ${M.store()})`);
});

test('the refinery must stand inside the HQ yard ring; its mana goes nowhere else', () => {
  const { sim, hq } = manaBase({ refinery: false });
  sim.unlocked.add('mana_refinery');
  const ring = sim.data.B.hq.ring;
  const out = sim.buildings.canPlace('mana_refinery', hq.fp.cx + ring + 12, hq.fp.cy, { free: true });
  assert.equal(out.ok, false);
  assert.match(out.why, /yard ring/i);
  const inside = sim.buildings.canPlace('mana_refinery', hq.fp.cx, hq.fp.cy + 36, { free: true });
  assert.equal(inside.ok, true, inside.why);
});

test('the gauge and spell board arrive with the first refinery; casting is refused before it', () => {
  const { sim } = manaBase({ refinery: false, mana: 100 });
  const r = sim.send({ t: 'arm', spell: 'lightning' });
  assert.equal(r.ok, false);
  const hq = hqOf(sim);
  sim.buildings.place('mana_refinery', hq.fp.cx, hq.fp.cy + 36, { free: true, instant: true });
  const got = sim.drainEvents().filter((e) => e.e === 'machineUnlocked').map((e) => e.machine);
  assert.deepEqual(got.sort(), ['gauge', 'spellboard']);
  assert.equal(sim.send({ t: 'arm', spell: 'lightning' }).ok, true);
});

test('batteries raise the cap by their global level (raising the level raises every battery)', () => {
  const { sim, M, hq } = manaBase();
  const base = M.cap();
  put(sim, 'battery', hq.fp.cx + 40, hq.fp.cy - 40, { instant: true });
  const per = sim.data.raw.mana.battery.capByLevel['1'];
  assert.equal(M.cap(), base + per);
  sim.levels.battery = 3;
  assert.equal(M.cap(), base + sim.data.raw.mana.battery.capByLevel['3'], 'the battery built before the level-up holds more too');
});

test('a destroyed battery bursts, and the burst grows with the charge it held; one pulled down does not burst', () => {
  const burstR = (store) => {
    const { sim, M, hq } = manaBase();
    const b = put(sim, 'battery', hq.fp.cx + 40, hq.fp.cy - 40, { instant: true });
    M.state.milli = store * 1000;
    run(sim, 2);
    b.hp = 0;
    run(sim, 2);
    const ev = sim.drainEvents().find((e) => e.e === 'batteryBurst');
    assert.ok(ev, 'it burst');
    assert.ok(M.store() <= M.cap(), 'the store spilled to the smaller cap');
    return ev.r;
  };
  const low = burstR(120), high = burstR(390);
  assert.ok(high > low, `more charge, bigger burst (${low} → ${high})`);
  const { sim, M, hq } = manaBase();
  const b = put(sim, 'battery', hq.fp.cx + 40, hq.fp.cy - 40, { instant: true });
  M.state.milli = 390 * 1000; run(sim, 2);
  sim.buildings.demolish(b); run(sim, 2);
  assert.equal(sim.drainEvents().filter((e) => e.e === 'batteryBurst').length, 0, 'pulled down = bled safely');
  assert.ok(M.store() <= M.cap());
});

test('a crystal cluster grows back while any crystal is left, and never once stripped bare', () => {
  const { sim, M } = manaBase();
  const { g, M: MM } = sim.world;
  const cx = 60, cy = 60;
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (dx * dx + dy * dy <= 16) g.set(cx + dx, cy + dy, cell(MM.id.crystal, MM.ambient, 1, 0));
  const o = { id: 990, res: 'crystal', x: cx, y: cy, r: 4, cells: 0, known: true, remaining: 0, start: 0, dirty: true, worked: false };
  sim.survey.outcrops.push(o);
  M.crystals.adopt(o);
  // harvest half of it to scar
  const c = M.crystals.clusters.find((k) => k.o === o);
  c.bed.forEach((i, k) => { if (k % 2) g.cells[i] = cell(MM.id.scar, MM.ambient, 0, 0); });
  const before = M.crystals.state(990).units;
  run(sim, sim.data.raw.mana.crystal.regrowEvery * 12);
  assert.ok(M.crystals.state(990).units > before, 'it grew back');
  // strip it bare: never again
  for (const i of c.bed) g.cells[i] = cell(MM.id.scar, MM.ambient, 0, 0);
  run(sim, sim.data.raw.mana.crystal.regrowEvery * 12);
  assert.equal(M.crystals.state(990).units, 0);
  assert.equal(M.crystals.state(990).stripped, true);
});

test('a harvester digs crystal shards that are hauled like ore (nothing teleports), the refinery turns them into mana', () => {
  const { sim, M, hq } = manaBase({ mana: 0, edit: (d) => { d.mana.store.regenShare = 0; } });
  const { g, M: MM } = sim.world;
  const cx = hq.fp.cx + 90, cy = hq.fp.cy;
  for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) if (dx * dx + dy * dy <= 25) g.set(cx + dx, cy + dy, cell(MM.id.crystal, MM.ambient, 3, 0));
  sim.routeVer++;
  put(sim, 'harvester', cx - 12, cy + 2, { instant: true });
  run(sim, 6000);
  assert.ok(sim.produced.crystal > 0, 'crystal was harvested');
  const hauls = sim.deliveries.filter((d) => d.res === 'crystal');
  assert.ok(hauls.length > 0, 'shards were carried to the HQ by porters or carts');
  for (const h of hauls) {
    const v = sim.data.V[h.type], dist = Math.hypot(h.to[0] - h.from[0], h.to[1] - h.from[1]);
    assert.ok(h.at - h.loadedAt >= dist / ((v.speed * 2 / 20) * Math.max(v.road, v.offRoad, 1)) - 1, 'no haul arrived faster than the walk');
  }
  assert.ok(sim.produced.mana > 0 && M.store() > 0, `refined into the store (${M.store()})`);
});

test('the gauge face: needle angle grows with the store, tier marks in order, top tier at full sweep', () => {
  const a = [0, 25, 100, 400, 1500, 5000].map((v) => gaugeAngle(v, 5000));
  for (let i = 1; i < a.length; i++) assert.ok(a[i] > a[i - 1]);
  assert.equal(a[0], -120); assert.equal(a[a.length - 1], 120);
});

test('data: every spell has a known tier and shape; costs, cooldowns and travel are numbers; no banned names', () => {
  const d = loadData();
  const tiers = new Set(d.mana.tiers.map((t) => t.tier));
  assert.equal(d.spells.list.length, 9);
  for (const s of d.spells.list) {
    assert.ok(tiers.has(s.tier), s.id);
    assert.ok(['point', 'line'].includes(s.shape), s.id);
    assert.ok(s.cost > 0 && s.cooldown > 0 && s.travel.base >= 0, s.id);
    if (s.shape === 'line') assert.ok(s.maxLen > 0, s.id);
  }
  for (const id of ['lightning', 'shield', 'fireline', 'meteor']) assert.ok(d.spells.list.some((s) => s.id === id), `the owner's ${id}`);
  const banned = /\b(heroic|mythic|keystone|horde|alliance|hearthstone|delve|renown|counterspell|blink|hellfire|starfall|consecration|muster)\b|ember|veil/i;
  for (const f of ['mana', 'spells']) assert.equal(JSON.stringify(d[f]).match(banned), null, f);
});
