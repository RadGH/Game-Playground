// M6 spells (PLAN M6 tests): two separate actions, tiers by cap, the sight rule, and what each spell does to the world —
// asserted as rules on cells and hit points, not as sentences or tuning numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { manaBase, dummy, castNow, untilLanded, paintDisc, run } from './m6-helpers.js';
import { put } from './m3-helpers.js';
import { cellFactor } from '../js/sim/logistics/paths.js';
import { BURN, ROAD } from '../js/world/grid.js';
import { shieldEdge, meteorPose } from '../js/render/spellfx.js';
import { createSim } from '../js/sim/index.js';
import { installMana } from '../js/sim/mana/index.js';
import { loadData } from '../tools/lib-data.mjs';

const mat = (sim, x, y) => sim.world.M.list[sim.world.g.cells[sim.world.g.idx(x, y)] & 255].id;
const cellAt = (sim, x, y) => sim.world.g.cells[sim.world.g.idx(x, y)];

test('casting needs two separate actions: arm (the key turns itself) then fire', () => {
  const { sim, hq } = manaBase({ mana: 100 });
  const x = hq.fp.cx + 50, y = hq.fp.cy;
  assert.equal(sim.send({ t: 'cast', spell: 'lightning', x, y }).ok, false, 'no cast without a cartridge pulled');
  assert.equal(sim.send({ t: 'arm', spell: 'lightning' }).ok, true);
  const r = sim.send({ t: 'cast', spell: 'lightning', x, y });
  assert.equal(r.ok, false, 'not in the same moment: the key is still turning');
  run(sim, sim.mana.cfg.arm.ticks);
  assert.equal(sim.send({ t: 'cast', spell: 'shield', x, y }).ok, false, 'only the armed cartridge fires');
  assert.equal(sim.send({ t: 'cast', spell: 'lightning', x, y }).ok, true);
  assert.equal(sim.send({ t: 'cast', spell: 'lightning', x, y }).ok, false, 'after FIRE the key springs back');
});

test('the cost leaves the store, the spell lands after its travel time, cooldown holds the cartridge', () => {
  const { sim, M, hq } = manaBase({ mana: 100 });
  const x = hq.fp.cx + 50, y = hq.fp.cy;
  const before = M.store();
  assert.equal(castNow(sim, 'lightning', x, y).ok, true);
  assert.equal(M.store(), before - sim.data.raw.spells.list.find((s) => s.id === 'lightning').cost + 0);
  const a = M.state.active[0];
  assert.ok(a.landAt > sim.tick && !a.landed);
  untilLanded(sim);
  assert.equal(sim.drainEvents().filter((e) => e.e === 'spellLanded').length, 1);
  assert.equal(sim.send({ t: 'arm', spell: 'lightning' }).ok, true);
  run(sim, 10);
  assert.equal(sim.send({ t: 'cast', spell: 'lightning', x, y }).ok, false, 'still recharging');
});

test('tier II is refused below cap 400 and allowed at 400 (a battery raises the cap); odd knob: tier II at cap 250', () => {
  const { sim, M, hq } = manaBase({ mana: 100 });
  const r = sim.send({ t: 'arm', spell: 'meteor' });
  assert.equal(r.ok, false);
  assert.match(r.why, /400/);
  put(sim, 'battery', hq.fp.cx + 40, hq.fp.cy - 40, { instant: true });
  assert.equal(M.cap(), 400);
  assert.equal(sim.send({ t: 'arm', spell: 'meteor' }).ok, true);
  const odd = manaBase({ mana: 100, edit: (d) => { d.mana.tiers[1].cap = 250; d.mana.store.cap = 250; } });
  assert.equal(odd.sim.send({ t: 'arm', spell: 'meteor' }).ok, true, 'the tier mark comes from the data');
});

test('the sight rule: a target never seen, outside sensors, in smoke, or in the dark is refused with its reason', () => {
  const { sim, hq } = manaBase({ mana: 100, size: 512 });
  const g = sim.world.g;
  // never seen (far corner)
  g.fog.fill(0, 0, g.QW * 4); // the top four quarter rows: never seen
  let r = castNow(sim, 'lightning', 300, 2);
  assert.equal(r.ok, false); assert.match(r.why, /never seen/i);
  sim.send({ t: 'disarm' });
  // seen before but outside every sensor circle
  r = castNow(sim, 'lightning', 500, 500);
  assert.equal(r.ok, false); assert.match(r.why, /sensor/i);
  sim.send({ t: 'disarm' });
  // smoke over a spot inside the sensor circle
  const sx = hq.fp.cx + 60, sy = hq.fp.cy;
  sim.send({ t: 'dev.smoke', x: sx, y: sy, r: 14 });
  run(sim, 40);
  r = castNow(sim, 'lightning', sx, sy);
  assert.equal(r.ok, false); assert.match(r.why, /smoke/i);
  sim.send({ t: 'disarm' });
  // the dark
  const { sim: s2, hq: h2 } = manaBase({ mana: 100 });
  s2.send({ t: 'dev.hour', hour: 23 }); run(s2, 40);
  r = castNow(s2, 'lightning', h2.fp.cx + 80, h2.fp.cy + 50);
  assert.equal(r.ok, false); assert.match(r.why, /dark/i);
  // and a flare (sensor sight) lights it so the bolt may follow
  s2.send({ t: 'disarm' });
  assert.equal(castNow(s2, 'flare', h2.fp.cx + 80, h2.fp.cy + 50).ok, true, 'a flare only needs a sensor circle');
  untilLanded(s2, 25);
  assert.equal(s2.world.g.fog[s2.world.g.qIdx(h2.fp.cx + 80, h2.fp.cy + 50)], 2, 'the flare lit it: live');
  run(s2, s2.data.raw.spells.list.find((s) => s.id === 'lightning').cooldown);
  assert.equal(castNow(s2, 'lightning', h2.fp.cx + 80, h2.fp.cy + 50).ok, true);
});

test('lightning on a ford hits every creature standing in the connected water within range, none on dry land', () => {
  const { sim, hq } = manaBase({ mana: 100 });
  const px = hq.fp.cx + 60, py = hq.fp.cy;
  paintDisc(sim, px, py, 10, 'shallow');
  const wet = [dummy(sim, px - 4, py), dummy(sim, px + 5, py + 3), dummy(sim, px, py - 7)];
  const dry = [dummy(sim, px + 14, py), dummy(sim, px - 14, py + 1)];
  run(sim, 21);
  assert.equal(castNow(sim, 'lightning', px, py).ok, true);
  untilLanded(sim, 1);
  for (const e of wet) assert.ok(e.hp < e.hpMax, 'a creature in the water was hit');
  for (const e of dry) assert.equal(e.hp, e.hpMax, 'a creature on dry land was not');
});

test('on dry land the bolt jumps from creature to creature (each within chain range, each a little weaker)', () => {
  const { sim, hq } = manaBase({ mana: 100 });
  const x = hq.fp.cx + 50, y = hq.fp.cy + 30;
  const line = [0, 10, 20, 30].map((k) => dummy(sim, x + k, y, 500));
  const far = dummy(sim, x + 120, y, 500);
  assert.equal(castNow(sim, 'lightning', x, y).ok, true);
  untilLanded(sim, 1);
  const hits = line.map((e) => e.hpMax - e.hp);
  for (const h of hits) assert.ok(h > 0);
  for (let k = 1; k < hits.length; k++) assert.ok(hits[k] <= hits[k - 1], 'each jump no stronger than the one before');
  assert.equal(far.hp, far.hpMax, 'out of chain range');
});

test('a shield bubble stops a fire front at its edge, and puts creatures back outside it', () => {
  const { sim, hq } = manaBase({ mana: 100, mat: 'dry_grass', size: 320 });
  sim.send({ t: 'dev.wind', dir: 0, strength: 2 }); // blowing east
  const x = hq.fp.cx + 70, y = hq.fp.cy + 60, r = sim.data.raw.spells.list.find((s) => s.id === 'shield').shield.r;
  const inside = dummy(sim, x + 3, y + 2);
  assert.equal(castNow(sim, 'shield', x, y).ok, true);
  untilLanded(sim, 1);
  const d = Math.hypot(inside.x / 256 - x - 0.5, inside.y / 256 - y - 0.5);
  assert.ok(d >= r, `pushed out to the skin (${d.toFixed(1)} ≥ ${r})`);
  for (let k = -30; k <= 30; k += 2) sim.send({ t: 'dev.ignite', x: x - r - 12, y: y + k, r: 1 });
  run(sim, 500);
  let burntIn = 0, burntOut = 0;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const dd = Math.hypot(dx + 0.5 - 0.5, dy);
    const m = mat(sim, x + dx, y + dy), burning = !!(cellAt(sim, x + dx, y + dy) & BURN);
    const gone = m === 'scorched' || m === 'ash' || burning;
    if (dd < r - 1.5 && gone) burntIn++;
  }
  // the front reached the skin: ground burnt within 3 cells outside it on the windward side
  for (let k = -12; k <= 12; k++) for (let o = 1; o <= 3; o++) { const xx = Math.round(x - Math.sqrt(Math.max(0, r * r - k * k)) - o); const m = mat(sim, xx, y + k); if (m !== 'dry_grass') burntOut++; }
  assert.ok(burntOut > 20, `the fire front did reach the shield (${burntOut})`);
  assert.equal(burntIn, 0, 'nothing inside the skin burnt');
});

test('drawn == measured: the shield is drawn exactly on the radius the sim blocks at', () => {
  const { sim, hq } = manaBase({ mana: 100 });
  const x = hq.fp.cx + 60, y = hq.fp.cy;
  castNow(sim, 'shield', x, y); untilLanded(sim, 1);
  const a = sim.mana.hud().active.find((s) => s.spell === 'shield');
  for (const [px, py] of shieldEdge(a, 32)) {
    const ux = px - (a.x + 0.5), uy = py - (a.y + 0.5), L = Math.hypot(ux, uy);
    assert.ok(sim.mana.inShield(a.x + 0.5 + ux * (L - 0.3) / L, a.y + 0.5 + uy * (L - 0.3) / L), 'just inside the drawn skin is inside');
    assert.ok(!sim.mana.inShield(a.x + 0.5 + ux * (L + 0.3) / L, a.y + 0.5 + uy * (L + 0.3) / L), 'just outside is outside');
  }
  assert.ok(sim.mana.shotBlocked(x - 40, y, x + 40, y), 'a shot straight through the dome is stopped');
  assert.ok(!sim.mana.shotBlocked(x - 40, y + 40, x + 40, y + 40), 'one passing beside it is not');
});

test('a meteor leaves a crater ringed in rubble that slows walkers by the data factor, and hurts what it hits', () => {
  const { sim, M, hq } = manaBase({ size: 320 });
  put(sim, 'battery', hq.fp.cx - 40, hq.fp.cy - 40, { instant: true });
  M.state.milli = 400 * 1000;
  const x = hq.fp.cx + 80, y = hq.fp.cy + 60;
  const e = dummy(sim, x + 3, y, 400);
  run(sim, 21);
  assert.equal(castNow(sim, 'meteor', x, y).ok, true);
  untilLanded(sim, 2);
  let rubble = 0;
  const B = sim.data.raw.spells.list.find((s) => s.id === 'meteor').blast;
  for (let dy = -B.r; dy <= B.r; dy++) for (let dx = -B.r; dx <= B.r; dx++) if (Math.hypot(dx, dy) <= B.r * B.ringR && mat(sim, x + dx, y + dy) === 'rubble') rubble++;
  assert.ok(rubble > 40, `rubble in and around the crater (${rubble})`);
  const porter = sim.data.V.porter;
  const rub = sim.world.M.id.rubble;
  let rx = -1, ry = -1;
  for (let dy = -B.r; dy <= B.r && rx < 0; dy++) for (let dx = -B.r; dx <= B.r; dx++) if ((cellAt(sim, x + dx, y + dy) & 255) === rub && !(cellAt(sim, x + dx, y + dy) & ROAD)) { rx = x + dx; ry = y + dy; break; }
  assert.equal(cellFactor(sim.world.M, porter, cellAt(sim, rx, ry)), sim.data.raw.materials.list.find((m) => m.id === 'rubble').walk / 100, 'walking across it costs the rubble walk %');
  assert.ok(e.hp < e.hpMax || e.removed, 'the creature under it was hit');
  assert.ok(sim.drainEvents().some((v) => v.e === 'spellLanded' && v.spell === 'meteor' && v.shake), 'the bunker shakes');
});

test('spells never hurt infrastructure, houses or carriers; they may hurt production and military buildings', () => {
  const { sim, M, hq } = manaBase({ size: 320 });
  put(sim, 'battery', hq.fp.cx - 40, hq.fp.cy - 40, { instant: true });
  M.state.milli = 400 * 1000;
  const x = hq.fp.cx + 90, y = hq.fp.cy + 40;
  const depot = put(sim, 'depot', x, y, { instant: true });
  const camp = put(sim, 'sawmill', x + 16, y, { instant: true });
  for (const b of [depot, camp]) { b.hp = 500; b.hpMax = 500; }
  run(sim, 21);
  assert.equal(castNow(sim, 'meteor', x + 6, y).ok, true);
  untilLanded(sim, 2);
  assert.equal(depot.hp, 500, 'a depot (infrastructure) takes nothing');
  assert.ok(camp.hp < 500 || camp.removed, 'a camp (production) is hurt by the physics');
});

test('a line of fire lights what burns along the line, stops at water and never burns a road', () => {
  const { sim, hq } = manaBase({ mana: 100, mat: 'dry_grass', size: 320 });
  const y = hq.fp.cy + 60, x0 = hq.fp.cx + 30, x1 = x0 + 60;
  paintDisc(sim, x0 + 30, y, 4, 'shallow');
  sim.send({ t: 'dev.paint', x: x0 + 12, y, r: 3, mat: 'road' });
  run(sim, 21);
  assert.equal(castNow(sim, 'fireline', x0, y, x1, y).ok, true);
  untilLanded(sim, 40);
  let lit = 0;
  for (let x = x0; x <= x1; x++) { const c = cellAt(sim, x, y); if ((c & BURN) || ['scorched', 'ash'].includes(mat(sim, x, y))) lit++; }
  assert.ok(lit > 30, `the line burnt (${lit} cells)`);
  assert.equal(mat(sim, x0 + 30, y), 'shallow', 'the water is still water');
  assert.equal(cellAt(sim, x0 + 12, y) & BURN, 0, 'the road never burns');
  const r = castNow(sim, 'fireline', x0, y, x0 + 300, y);
  assert.equal(r.ok, false, 'longer than the spell reaches is refused');
});

test('frost snap freezes the water and stiffens what stands in it; rain puts a fire out', () => {
  const { sim, M, hq } = manaBase({ size: 320 });
  put(sim, 'battery', hq.fp.cx - 40, hq.fp.cy - 40, { instant: true });
  M.state.milli = 400 * 1000;
  const px = hq.fp.cx + 60, py = hq.fp.cy;
  paintDisc(sim, px, py, 8, 'shallow');
  const e = dummy(sim, px, py);
  run(sim, 21);
  assert.equal(castNow(sim, 'frost', px, py).ok, true);
  untilLanded(sim, 1);
  assert.equal(mat(sim, px + 2, py), 'ice');
  assert.ok(e.slowUntil > sim.tick && e.slowBy > 0, 'slowed');
  const fx = hq.fp.cx + 70, fy = hq.fp.cy + 70;
  sim.send({ t: 'dev.ignite', x: fx, y: fy, r: 10 });
  run(sim, 30);
  const burning = () => { let n = 0; for (let dy = -30; dy <= 30; dy++) for (let dx = -30; dx <= 30; dx++) if (cellAt(sim, fx + dx, fy + dy) & BURN) n++; return n; };
  const before = burning();
  M.state.milli = 400 * 1000;
  // the smoke hides the fire itself, so the rain is called on clear ground beside it (its circle still covers the fire)
  const rx = fx, ry = fy - 26;
  const rr = castNow(sim, 'rain', rx, ry);
  assert.equal(rr.ok, true, rr.why);
  untilLanded(sim, 400);
  assert.ok(burning() < before / 3, `rain drowned it (${before} → ${burning()})`);
});

test('a stone ridge blocks walking until it crumbles to rubble; it leaves a gap where it crosses a road', () => {
  const { sim, M, hq } = manaBase({ size: 320 });
  put(sim, 'battery', hq.fp.cx - 40, hq.fp.cy - 40, { instant: true });
  M.state.milli = 400 * 1000;
  const y = hq.fp.cy + 60, x0 = hq.fp.cx + 20, x1 = x0 + 50;
  sim.send({ t: 'dev.paint', x: x0 + 25, y, r: 2, mat: 'road' });
  run(sim, 21);
  assert.equal(castNow(sim, 'ridge', x0, y, x1, y).ok, true);
  untilLanded(sim, 40);
  const porter = sim.data.V.porter;
  assert.equal(mat(sim, x0 + 5, y), 'ridge_stone');
  assert.equal(cellFactor(sim.world.M, porter, cellAt(sim, x0 + 5, y)), 0, 'nothing walks through it');
  assert.ok(cellFactor(sim.world.M, porter, cellAt(sim, x0 + 25, y)) > 0, 'the road stays open');
  const R = sim.data.raw.spells.list.find((s) => s.id === 'ridge').ridge;
  run(sim, R.ticks + R.crumbleTicks + 40);
  assert.equal(mat(sim, x0 + 5, y), 'rubble', 'it crumbled');
});

test('mend knits our buildings back and greens burnt ground', () => {
  const { sim, M, hq } = manaBase({ size: 320 });
  put(sim, 'battery', hq.fp.cx - 40, hq.fp.cy - 40, { instant: true });
  M.state.milli = 400 * 1000;
  const x = hq.fp.cx + 70, y = hq.fp.cy + 40;
  const camp = put(sim, 'sawmill', x, y, { instant: true });
  camp.hp = 100; camp.hpMax = 500;
  sim.send({ t: 'dev.paint', x: x + 10, y: y + 10, r: 4, mat: 'scorched' });
  run(sim, 21);
  assert.equal(castNow(sim, 'mend', x, y).ok, true);
  untilLanded(sim, 1);
  assert.ok(camp.hp > 100);
  let green = 0; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (mat(sim, x + 10 + dx, y + 10 + dy) === 'grass') green++;
  assert.ok(green > 10, `burnt ground greened (${green})`);
});

test('spells add Glow where they land', () => {
  const { sim, hq } = manaBase({ mana: 100 });
  const x = hq.fp.cx + 60, y = hq.fp.cy + 30;
  const before = sim.world.g.glow[sim.world.g.qIdx(x, y)];
  castNow(sim, 'lightning', x, y); untilLanded(sim, 45);
  assert.ok(sim.world.g.glow[sim.world.g.qIdx(x, y)] > before, 'glow rose at the target');
});

test('combos are commended once each', () => {
  const { sim, hq } = manaBase({ mana: 100 });
  const px = hq.fp.cx + 60, py = hq.fp.cy;
  paintDisc(sim, px, py, 10, 'shallow');
  dummy(sim, px - 3, py, 500); dummy(sim, px + 3, py, 500);
  run(sim, 21);
  castNow(sim, 'lightning', px, py); untilLanded(sim, 1);
  run(sim, 40); sim.mana.state.milli = 100000;
  castNow(sim, 'lightning', px, py); untilLanded(sim, 1);
  assert.equal(sim.drainEvents().filter((e) => e.e === 'combo' && e.id === 'charged-water').length, 1);
});

test('the meteor is drawn falling onto its target: the pose reaches the target cell exactly at impact', () => {
  const p = meteorPose(1, 100, 200);
  assert.equal(p.z, 0); assert.equal(p.x, 100.5); assert.equal(p.y, 200.5);
  assert.ok(meteorPose(0.5, 100, 200).z > meteorPose(0.8, 100, 200).z);
});

test('same seed + same orders = same game, with spells', () => {
  const play = () => {
    const sim = createSim(loadData(), { seed: 11, size: 'small' });
    installMana(sim);
    const h = sim.world.meta.hq;
    sim.send({ t: 'dev.raise', type: 'mana_refinery', x: h.x, y: h.y + 36 });
    sim.send({ t: 'dev.mana', n: 100 });
    for (let i = 0; i < 40; i++) sim.step();
    sim.send({ t: 'arm', spell: 'fireline' }); for (let i = 0; i < 12; i++) sim.step();
    sim.send({ t: 'cast', spell: 'fireline', x: h.x + 30, y: h.y + 50, x2: h.x + 80, y2: h.y + 60 });
    for (let i = 0; i < 400; i++) sim.step();
    return [sim.hash(), sim.mana.store()];
  };
  assert.deepEqual(play(), play());
});
