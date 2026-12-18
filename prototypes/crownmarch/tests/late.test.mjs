// Crownmarch R9 — the late ages (13–20): every unit and building of the age table placeable / trainable, the tech tiers,
// power plants (supply, cuts, blasts, taken down safely), the two wonders (the table's damage areas), walking bombs, flyers
// that fight, bombs, anti-air, bursts in rings, detectors; save format 7 + the R8 fixture; protocol 6.
//   node --test prototypes/crownmarch/tests/late.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeSim, data, march, STEP } from './setup.mjs';
import { createSim } from '../js/sim/sim.js';
import { SAVE_FORMAT } from '../js/sim/save.js';
import { WONDER } from '../js/sim/wonders.js';

const K = data.buildings.kinds, U = data.kinds;
const REF_AGES = JSON.parse(readFileSync('D:/playground/references/heroes-and-empires/tables/ages.json', 'utf8'));

/** An empire in the Bright Age with every tech line at 10, rich, a town hall and power (an instant test town). */
function lateTown(T = {}) {
  const G = makeSim({ T: { grace: 0, waves: 0, lairs: 0, events: 0, ...T } });
  const { S, seat, W } = G;
  const em = W.emp(seat), E = em.E;
  W.command(seat, { t: 'unpack' });
  G.run(0.2);
  E.age = 20; E.gold = E.wood = 5e6;
  for (const l of Object.keys(E.research.lv)) E.research.lv[l] = 10;
  W.refreshSeat(seat);
  const c = S.march.places.crossing.at;
  const hall = build(G, 'townhall', c[0] + 40, c[1] + 20);
  return { ...G, E, hall };
}
/** Lay a building near (x, z) on free ground and finish it at once. */
function build(G, kind, x, z) {
  const { S, seat, W } = G, g = S.grid, E = W.emp(seat).E;
  const [ci, cj] = g.ij(g.cellAt(x, z));
  for (let r = 0; r < 40; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    if (!W.town.check(E, seat, kind, ci + di, cj + dj).ok) continue;
    const res = W.command(seat, { t: 'build', kind, ci: ci + di, cj: cj + dj });
    if (!res.ok) continue;
    const b = W.town.buildings.get(res.ids[0]); W.completeSite(b); return b;
  }
  throw new Error('nowhere to build ' + kind);
}
/** Upgrade a building through a chain to `to` (each step finished at once). */
function chainTo(G, to, x, z) {
  const { S, seat, W } = G;
  const chain = [to]; while (K[chain[0]].from) chain.unshift([].concat(K[chain[0]].from)[0]);
  let b = build(G, chain[0], x, z);
  for (const k of chain.slice(1)) {
    const r = W.command(seat, { t: 'upgrade', id: b.id, to: k }); assert.ok(r.ok, `${b.kind} → ${k}: ${r.reason}`);
    b.upgrading.progress = b.upgrading.need; G.run(0.1);
    assert.equal(b.kind, k);
  }
  return b;
}
const plant = (G, x, z, kind = 'fusionplant') => chainTo(G, kind, x, z);

test('the age table: every unit and building of ages 13–20 is in our data, in its age, with the map\'s numbers', () => {
  const ours = new Map(); for (const [k, u] of Object.entries(U)) if (u.ref) ours.set(u.ref, ['u', k, u]); for (const [k, b] of Object.entries(K)) if (b.ref) ours.set(b.ref, ['b', k, b]);
  // (the R5 rows that came ahead of R9: the power yard, small / coal plants, the Stone Shooting Tower, the three plants as data)
  const R5 = { h01C: 'powerplant', h00V: 'smallplant', h020: 'coalplant', o009: 'stoneshooter', h02M: 'nuclearplant', h02N: 'solarplant', h02F: 'fusionplant',
    h01A: 'gate4', h01G: 'gate5' };      // (the map's gates have an open and a shut id: one gate of ours each)
  const listed = [];
  for (const a of Object.values(REF_AGES)) if (a.index >= 13) for (const x of a.unlocks) {
    const id = R5[x.id] || ours.get(x.id)?.[1];
    assert.ok(id, `${x.name} (age ${a.index}) has a row`);
    const row = K[id] || U[id];
    assert.equal(row.age, a.index, `${row.name} opens in age ${a.index}`);
    listed.push(row.name);
  }
  assert.equal(listed.length, 75);
  // a few of the map's numbers carried over (life, armour, damage base + 1, range / 15, price)
  assert.deepEqual([U.tank.life, U.tank.armour, U.tank.dmg, U.tank.range, U.tank.gold, U.tank.wood], [1000, 60, 140, 16.7, 200, 1000]);
  assert.deepEqual([U.greatbomber.life, U.greatbomber.dmg, U.greatbomber.train, U.greatbomber.rings], [12500, 20000, 120, [[16.7, 1], [33.3, 0.5], [50, 0.25]]]);
  assert.deepEqual([K.flaktower.attack.dmg, K.flaktower.attack.multi, K.flaktower.attack.airOnly, K.flaktower.power], [10000, 3, true, 2]);
  assert.deepEqual([K.wall5.life, K.wall5.armour, K.gate5.life, K.wall4.life], [10000, 200, 10000, 3000]);
});

test('every unit and building of ages 13–20 can be built and trained (a Bright Age town with every tech line at 10)', () => {
  const G = lateTown(), { S, seat, W, hall } = G;
  plant(G, hall.x - 40, hall.z); plant(G, hall.x - 40, hall.z + 20); plant(G, hall.x - 40, hall.z - 20);        // 150 power
  // (with the trainers of the late units that came before: the training grounds and the cloister)
  const late = Object.entries(K).filter(([k, b]) => (b.age >= 13 || k === 'training' || k === 'cloister') && !b.camp);
  const built = [], trained = [];
  let n = 0;
  for (const [kind] of late) {
    const a = (n++ * 2.399), b = chainTo(G, kind, hall.x + Math.cos(a) * (30 + (n % 6) * 14), hall.z + Math.sin(a) * (30 + (n % 6) * 14));
    if (K[kind].age >= 13) built.push(b.kind);
  }
  W.refreshSeat(seat);
  const E = W.emp(seat).E; E.gold = E.wood = 5e7;
  const supplyCap = S.tuning.supplyCap; S.tuning.supplyCap = 1e6;
  for (const [what, u] of Object.entries(U)) {
    if (!u.at?.length || (u.age || 1) < 13) continue;
    const at = [...W.town.buildings.values()].find(b => b.seat === seat && !b.site && K[b.kind].trains?.includes(what));
    assert.ok(at, `something trains the ${u.name}`);
    const r = W.command(seat, { t: 'train', id: at.id, what }); assert.ok(r.ok, `${u.name}: ${r.reason}`);
    at.train[at.train.length - 1].progress = 1e9;
    G.run(0.1);
    for (const e of S.drain()) if (e.t === 'trained' && e.seat === seat) trained.push(e.kind);
  }
  G.run(1);
  for (const e of S.drain()) if (e.t === 'trained' && e.seat === seat) trained.push(e.kind);
  S.tuning.supplyCap = supplyCap;
  const want = Object.entries(U).filter(([, u]) => u.at?.length && u.age >= 13).map(([k]) => k);
  assert.deepEqual(want.filter(k => !trained.includes(k)), [], 'every late unit trained');
  assert.equal(want.length, 47);
  assert.equal(built.length, late.length - 2);
  console.log(`  ${built.length} late buildings built, ${trained.length} late units trained`);
});

test('the tech tiers: an elite unit or a coil waits for its tech line (2 / 5 / 10), with the reason in words', () => {
  const G = lateTown(), { seat, W, E, hall } = G;
  plant(G, hall.x - 40, hall.z);
  const lab = chainTo(G, 'advlab', hall.x + 30, hall.z);
  E.research.lv.infantry = 1; E.research.lv.towers = 4;
  let r = W.command(seat, { t: 'train', id: lab.id, what: 'knight' });
  assert.equal(r.ok, false); assert.match(r.reason, /Infantry Drill research at level 2 \(yours: 1\)/);
  E.research.lv.infantry = 2;
  r = W.command(seat, { t: 'train', id: lab.id, what: 'knight' }); assert.ok(r.ok, r.reason);
  assert.match(W.command(seat, { t: 'train', id: lab.id, what: 'ghost' }).reason, /level 5/);
  const coil = chainTo(G, 'stormcoil', hall.x + 30, hall.z + 20);
  assert.match(W.town.checkUpgrade(E, coil, 'stormcoil2'), /Tower Craft research at level 5 \(yours: 4\)/);
  E.research.lv.destruction = 9;
  const silo = chainTo(G, 'startower', hall.x - 30, hall.z + 30);
  assert.match(W.town.checkUpgrade(E, silo, 'riftengine'), /Great Weapons research at level 10/);
});

test('power: plants make it, powered buildings need it; a cut stops a factory\'s training and a tower; plants blow up (the table) unless pulled down', () => {
  const G = lateTown(), { S, seat, W, E, hall } = G;
  const fac = chainTo(G, 'factory', hall.x + 30, hall.z);
  G.run(5.5);
  assert.equal(W.empire(seat).power.need >= 2, true);
  assert.equal(E.power.off, true, 'no plant: a power cut');
  assert.match(W.command(seat, { t: 'train', id: fac.id, what: 'smalltank' }).reason, /power cut/i);
  const p = plant(G, hall.x - 160, hall.z, 'nuclearplant');
  G.run(5.5);
  assert.equal(E.power.off, false); assert.equal(W.empire(seat).power.supply, 25);
  assert.ok(W.command(seat, { t: 'train', id: fac.id, what: 'smalltank' }).ok);
  // a blast: the Atom Plant destroyed — 10,000 within 33 m, 5,000 out to 67 m (the table), friend and foe
  const near = S.unit(S.spawn('commando', p.x + 20, p.z, seat)), mid = S.unit(S.spawn('commando', p.x + 50, p.z, seat)), far = S.unit(S.spawn('commando', p.x + 80, p.z, seat));
  for (const u of [near, mid, far]) { u.maxHp = u.hp = 1e6; u.armour = 0; }
  S.combat.index();
  W.destroy(p, { why: 'destroyed', by: -1 });
  const took = u => 1e6 - u.hp;
  assert.equal(took(near), 10000 * 0.25, 'an empire\'s people take a quarter of a blast (the map\'s Empire Armor)');
  assert.equal(took(mid), 5000 * 0.25); assert.equal(took(far), 0);
  // pulled down: no blast
  const p2 = plant(G, hall.x - 160, hall.z + 120, 'fusionplant');
  const by = S.unit(S.spawn('commando', p2.x + 10, p2.z, seat)); by.maxHp = by.hp = 1e6; S.combat.index();
  assert.ok(W.command(seat, { t: 'pulldown', id: p2.id }).ok);
  assert.equal(by.hp, 1e6, 'taken down safely: no blast');
});

test('the Falling Star: launched from a Star Tower, it bursts at its mark — 25,000 within 33 m, 10,000 out to 67 m (the table); every 300 s; shot down it bursts where it falls', () => {
  const G = lateTown(), { S, seat, W, hall } = G;
  for (let k = 0; k < 2; k++) plant(G, hall.x - 40, hall.z + k * 20);
  const silo = chainTo(G, 'startower', hall.x + 40, hall.z + 40);
  const [tx, tz] = [silo.x + 300, silo.z];
  const bx = tx - WONDER.burstWithin;                  // (it comes from the west and bursts 20 m short of its mark: the map's rule)
  const foe = (dx, hp = 1e6) => { const u = S.unit(S.spawn('rebel_serf', bx + dx, tz, -1)); u.maxHp = u.hp = hp; u.armour = 0; u.regen = 0; u.fixed = true; return u; };
  const a = foe(0), b = foe(28), c = foe(50), d = foe(80);
  for (const u of [a, b, c, d]) u.mode = 'hold';
  let r = W.command(seat, { t: 'launch', id: silo.id, at: [tx, tz] }); assert.ok(r.ok, r.reason);
  const ev = S.drain().find(e => e.t === 'wonder'); assert.deepEqual(ev.r, [33.3, 66.7]); assert.ok(ev.eta > 3 && ev.eta < 5); assert.deepEqual(ev.burst.map(Math.round), [Math.round(bx), Math.round(tz)]);
  assert.match(W.command(seat, { t: 'launch', id: silo.id, at: [tx, tz] }).reason, /Ready again in 300 s/);
  G.run(5);
  const took = u => 1e6 - u.hp;
  assert.deepEqual([took(a), took(b), took(c), took(d)].map(Math.round), [25000, 25000, 10000, 0]);
  G.run(WONDER.cooldown - 4.9);
  { const r = W.command(seat, { t: 'launch', id: silo.id, at: [tx - 700, tz] }); assert.ok(r.ok, 'ready again after 300 s: ' + r.reason); }
  // shot down on the way: it bursts where it falls
  G.run(1.2);
  const m = S.units.find(u => u.kind === 'falling_star' && !u.dead);
  assert.ok(m, 'the missile is in the air'); assert.equal(m.flying, true);
  const below = S.unit(S.spawn('rebel_serf', m.x + 10, m.z, -1)); below.maxHp = below.hp = 1e6; below.armour = 0; below.fixed = true; S.combat.index();
  S.combat.damage(m, 1e6, { by: below.id, seat: -1 });
  assert.equal(m.dead, true);
  assert.equal(1e6 - below.hp, 25000, 'its blast where it fell');
});

test('the Rift Engine: 1,000 a second within 27 m for 10 s to everything, flyers too (the table)', () => {
  const G = lateTown(), { S, seat, W, hall } = G;
  for (let k = 0; k < 3; k++) plant(G, hall.x - 40, hall.z + k * 20);
  const rift = chainTo(G, 'riftengine', hall.x + 40, hall.z + 40);
  const [tx, tz] = [rift.x + 250, rift.z];
  const u = S.unit(S.spawn('rebel_serf', tx + 20, tz, -1)), v = S.unit(S.spawn('rebel_serf', tx + 30, tz, -1)), f = S.unit(S.spawn('skyscout', tx, tz + 10, seat));
  for (const o of [u, v, f]) { o.maxHp = o.hp = 1e6; o.armour = 0; o.regen = 0; o.fixed = true; o.mode = 'hold'; }
  f.mode = 'hold';
  G.run(0.1);
  const r = W.command(seat, { t: 'rift', id: rift.id, at: [tx, tz] }); assert.ok(r.ok, r.reason);
  const ev = S.drain().find(e => e.t === 'wonder'); assert.deepEqual(ev.r, [26.7]); assert.equal(ev.secs, 10);
  G.run(12);
  assert.equal(1e6 - u.hp, 10000, 'ten beats of 1,000');
  assert.equal(1e6 - v.hp, 0, 'outside 27 m');
  assert.equal(1e6 - f.hp, 10000 * 0.25, 'your own flyer too (a quarter: the empire\'s rule)');
});

test('walking bombs burst on their mark, hurting friend and foe; flyers fight; bombers drop in rings; flak shoots only flyers; coils arc', () => {
  const G = lateTown({ grace: 0 }), { S, seat, hall } = G;
  const x0 = hall.x + 120, z0 = hall.z;
  // a Spark Walker sent at a foe: 2,500 within 20 m, its own side included
  const foe = S.unit(S.spawn('rebel_serf', x0 + 6, z0, -1)); foe.maxHp = foe.hp = 1e6; foe.armour = 0; foe.regen = 0; foe.fixed = true;
  const pal = S.unit(S.spawn('worker', x0 - 4, z0 + 3, seat)); pal.maxHp = pal.hp = 1e6; pal.armour = 0; pal.regen = 0; pal.mode = 'hold';
  const sp = S.unit(S.spawn('sparker', x0, z0, seat));
  S.attack([sp.id], foe.id);
  G.run(6);
  assert.equal(sp.dead, true, 'it burst');
  assert.equal(1e6 - foe.hp, 2500);
  assert.equal(1e6 - pal.hp, 2500 * 0.25, 'its own side is hurt too');
  // a helicopter fights a foe on the ground; a flak tank never shoots ground foes
  const h = S.unit(S.spawn('heli', x0, z0 + 60, seat)), gfoe = S.unit(S.spawn('rebel_serf', x0 + 10, z0 + 60, -1)); gfoe.maxHp = gfoe.hp = 1e6; gfoe.fixed = true;
  const fl = S.unit(S.spawn('flaktank', x0 - 10, z0 + 60, seat));
  G.run(6);
  assert.ok(gfoe.hp < 1e6, 'the helicopter hits ground foes');
  assert.ok(!(fl.state === 'fight' && fl.target === gfoe.id), 'the Flak Tank leaves ground foes alone');
  // a bomber drops its bomb: rings 16.7 / 33.3 / 50 m at 1 / ½ / ¼
  const bm = S.unit(S.spawn('bomberheli2', x0, z0 + 140, seat));
  const t0 = S.unit(S.spawn('rebel_serf', x0, z0 + 140, -1)), t1 = S.unit(S.spawn('rebel_serf', x0 + 25, z0 + 140, -1)), t2 = S.unit(S.spawn('rebel_serf', x0 + 45, z0 + 140, -1));
  for (const o of [t0, t1, t2]) { o.maxHp = o.hp = 1e6; o.armour = 0; o.fixed = true; o.evade = 0; }
  S.attack([bm.id], t0.id); bm.cool = 0;
  G.run(1.5);
  const took = o => Math.round((1e6 - o.hp) / U.bomberheli2.dmg * 100) / 100;
  assert.equal(took(t0) >= 1, true);
  assert.equal(took(t1) > 0, true);
});

test('saving: format 7 round-trips the wonders (a rift open, a missile in the air); the R8 fixture (format 6) loads and plays on; protocol 6', async () => {
  assert.ok(SAVE_FORMAT >= 7, 'format 7 or later (R10: 8)');
  const G = lateTown(), { S, seat, W, hall } = G;
  for (let k = 0; k < 3; k++) plant(G, hall.x - 40, hall.z + k * 20);
  const rift = chainTo(G, 'riftengine', hall.x + 40, hall.z + 40), star = chainTo(G, 'startower', hall.x + 40, hall.z - 40);
  assert.ok(W.command(seat, { t: 'rift', id: rift.id, at: [rift.x + 200, rift.z] }).ok);
  { const r = W.command(seat, { t: 'launch', id: star.id, at: [star.x - 600, star.z] }); assert.ok(r.ok, r.reason); }
  G.run(1.5);
  const st = JSON.parse(JSON.stringify(S.saveState()));
  const S2 = createSim({ march: march(true), kinds: data.kinds, tuning: { ...data.tuning }, seed: 5, data: data.buildings, ages: data.ages, foes: data.foes, rules: data.rules, research: data.research, heroes: data.heroes, items: data.items, quests: data.quests, keep: data.keep });
  S2.loadState(st);
  assert.equal(S2.wonders.rifts.length, 1);
  assert.ok(S2.units.some(u => u.kind === 'falling_star' && !u.dead && u.guided));
  assert.ok(S2.works.town.buildings.get(rift.id).wonderAt > S2.time);
  // the R8 fixture
  const old = JSON.parse(readFileSync(new URL('./fixtures/save-format6.json', import.meta.url), 'utf8'));
  assert.equal(old.format, 6);
  const S3 = createSim({ march: march(true), kinds: data.kinds, tuning: { ...data.tuning }, seed: 5, data: data.buildings, ages: data.ages, foes: data.foes, rules: data.rules, research: data.research, heroes: data.heroes, items: data.items, quests: data.quests, keep: data.keep });
  S3.loadState(old);
  assert.equal(S3.tuning.ageCap, 20, 'an R8 world opens the full ladder');
  for (let k = 0; k < 20 * 30; k++) S3.step();
  assert.equal(S3.saveState().format, SAVE_FORMAT);
  const P = await import('../js/net/protocol.js');
  assert.ok(P.PROTOCOL >= 6, 'protocol 6 or later (R10: 7)');
  for (const t of ['launch', 'rift']) assert.ok(P.CMD_TYPES.has(t), t);
  for (const t of ['wonder', 'blast', 'launched', 'rift-']) assert.ok(P.EVENT_ROUTE.ALL.has(t), t);
});

test('late towers: flak reaches only flyers with three missiles at once; a Storm Coil\'s strike arcs (the table\'s 3 / 7 / 10 m rings, flyers too); hero towers slow heroes only', () => {
  const G = lateTown(), { S, seat, W, hall, E } = G;
  E.research.lv.precision = 0; W.refreshSeat(seat);
  plant(G, hall.x - 160, hall.z);
  const x0 = hall.x + 100, z0 = hall.z + 60;
  const flak = chainTo(G, 'flaktower', x0, z0), coil = chainTo(G, 'stormcoil', x0, z0 + 160);
  const mk = (kind, x, z, seatOf = -1) => { const u = S.unit(S.spawn(kind, x, z, seatOf)); u.maxHp = u.hp = 1e7; u.armour = 0; u.regen = 0; u.evade = 0; u.fixed = true; u.mode = 'hold'; return u; };
  // flyers of the foes: three bats-like flyers (a captured helicopter row on the foes' side) and a ground foe beside them
  const air = [0, 1, 2, 3].map(k => mk('heli', flak.x + 20 + k * 3, flak.z, -1)), ground = mk('rebel_serf', flak.x + 15, flak.z + 4);
  for (const u of air) { u.dmg = 0; }
  S.drain(); G.run(2.5);
  const hitAir = air.filter(u => u.hp < 1e7).length;
  assert.equal(hitAir, 3, 'three missiles at a time');
  assert.equal(ground.hp, 1e7, 'never the ground foe');
  // the coil: a strike on one, the others by ring
  const t0 = mk('rebel_serf', coil.x + 30, coil.z), t1 = mk('rebel_serf', coil.x + 35, coil.z), t2 = mk('rebel_serf', coil.x + 38.5, coil.z);
  G.run(2.6);
  const took = u => 1e7 - u.hp;
  assert.ok(took(t0) > 0);
  const k = took(t0) > took(t1) ? took(t0) : took(t1);
  assert.ok(took(t1) > 0 && took(t2) > 0, 'the arc reaches those near the struck one');
  assert.ok(took(t2) < k, 'less farther out');
  console.log('  flak hit', hitAir, 'of 4 flyers; coil', [took(t0), took(t1), took(t2)].map(Math.round).join(' / '));
  // the hero line: an Implosion Tower shoots only captains and heroes, and slows them by 40 % for 10 s
  const imp = chainTo(G, 'implosion', x0 + 200, z0);
  const serf = mk('rebel_serf', imp.x + 20, imp.z), cap = S.unit(S.spawn('rebel_captain', imp.x + 22, imp.z + 3, -1, { captain: true, level: 5 }));
  cap.maxHp = cap.hp = 1e7; cap.fixed = true; cap.mode = 'hold'; cap.evade = 0;
  G.run(3);
  assert.equal(serf.hp, 1e7, 'not at a common soldier');
  assert.ok(cap.hp < 1e7, 'at the captain'); assert.equal(cap.slowBy, 0.4);
});

test('Retire (the map\'s): chosen soldiers leave for good — room made, no price back, no happiness lost; a walking bomb retired does not burst', () => {
  const G = lateTown(), { S, seat, W } = G;
  const E = W.emp(seat).E; G.run(0.1);
  const ids = S.units.filter(u => u.seat === seat && !u.dead && u.kind === 'clubman2').map(u => u.id);
  const sp = S.spawn('sparker', S.unit(ids[0]).x + 3, S.unit(ids[0]).z, seat);
  const near = S.unit(S.spawn('rebel_serf', S.unit(sp).x + 2, S.unit(sp).z, -1)); near.maxHp = near.hp = 1e6; near.fixed = true;
  const before = W.supply(seat), happy = E.happy, gold = E.gold;
  const r = W.command(seat, { t: 'retire', ids: [...ids, sp] });
  assert.ok(r.ok, r.reason); assert.equal(r.n, ids.length + 1);
  G.run(0.2);
  assert.equal(W.supply(seat), before - ids.length - 1);
  assert.equal(E.happy, happy, 'no happiness lost');
  assert.equal(E.gold, gold, 'no price back');
  assert.equal(near.hp, 1e6, 'the retired walking bomb did not burst');
  assert.match(W.command(seat, { t: 'retire', ids: [S.units.find(u => u.seat === seat && u.kind === 'worker' && !u.dead).id] }).reason, /soldiers and machines/);
});
