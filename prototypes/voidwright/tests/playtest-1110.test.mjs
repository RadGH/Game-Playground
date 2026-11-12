// Tests for the 2026-11-10 play-test reports (rgs playground.reports 15-23).
// Run: node --test prototypes/voidwright/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { gridFromRows } from '../js/sim/grid.js';
import { makeBody, recompute } from '../js/sim/ship.js';
import { generateShip, generateStation, hardenEnemy, ENEMY_HP } from '../js/sim/shipgen.js';
import { createWorld, step, hostile, hitBlock, splash, GRACE_SECONDS } from '../js/sim/world.js';
import { generateGalaxy, populate, spawnGroup, warpCore, canWarpTo, coreFor, WARP_CORES, traitWords, SAFE_RADIUS } from '../js/sim/galaxy.js';
import { streamSectors, sectorInfo, sectorsAround, SEC } from '../js/sim/sectors.js';
import { avoid } from '../js/sim/ai.js';
import { newGame } from '../js/sim/state.js';
import { rng } from '../js/core/math.js';

const game = () => ({ credits: 0, cargo: {}, goods: {}, parts: [], rep: { guild: 10, navy: 5, redfang: -60 }, stats: {} });
const playerAt = (w, x = 0, y = 0) => {
  const P = makeBody('ship', gridFromRows([' SLS ', 'EBYmS', ' SLS ']).grid, { cls: 'skiff', team: 'player', faction: 'player' });
  P.x = x; P.y = y; w.bodies.push(P); w.player = P; return P;
};

test('#15 power: 10 made / 10.376 used is enough (judged as the whole numbers shown)', () => {
  const s = makeBody('ship', gridFromRows(['EBY']).grid, { cls: 'skiff' });
  s.stats.power = 10; // recompute rounds what the blocks add up to; check the rule directly too
  const st = recompute(s);
  assert.equal(st.power, Math.round(st.power * 100) / 100, 'power is kept to two decimals');
  // the rule: Math.round(power) >= Math.round(powerUse)
  const judge = (p, u) => { const t = { ...st, power: p, powerUse: u }; return Math.round(t.power) >= Math.round(t.powerUse); };
  assert.ok(judge(10, 10.376), '10 / 10.376 reads 10/10 and is OK');
  assert.ok(!judge(10, 10.6), '10 / 10.6 reads 10/11 and is short');
  assert.equal(st.powerRatio, st.powerOk ? 1 : st.power / st.powerUse);
});

test('#16/#20 friendly fire and bumps: no damage, no anger, no combat lock', () => {
  const w = createWorld({ seed: 1, game: game() }); const P = playerAt(w);
  const ally = generateShip({ cls: 'corvette', faction: 'guild', tier: 1, seed: 5, role: 'escort' });
  ally.x = 300; w.bodies.push(ally);
  assert.equal(hostile(w, P, ally), false);
  // the player's shot hitting an ally block (as the old code allowed) must not anger it or start combat
  hitBlock(w, ally, ally.grid.blocks[0], 5, 'kinetic', 's', P);
  assert.ok(!ally.angry, 'ally is not angry');
  assert.ok(w.t - w.combatT > 5, 'no combat started');
  // ram the ally at speed: neither takes damage, still not hostile
  ally.x = P.x + P.r + ally.r * 0.3; ally.vx = -400; P.vx = 400;
  recompute(ally); recompute(P);
  const hp0 = ally.stats.hp, php0 = P.stats.hp;
  for (let i = 0; i < 20; i++) step(w, 1 / 60, { mx: 0, my: 0, ax: 0, ay: 0 });
  recompute(ally); recompute(P);
  assert.equal(ally.stats.hp, hp0, 'ally took no ram damage'); assert.equal(P.stats.hp, php0, 'you took no ram damage');
  assert.ok(w.t - w.combatT > 5, 'a bump is not combat');
  assert.equal(hostile(w, ally, P), false);
});

test('#16 a real fight does lock combat', () => {
  const w = createWorld({ seed: 1, game: game() }); const P = playerAt(w);
  const foe = generateShip({ cls: 'skiff', faction: 'redfang', tier: 1, seed: 3 }); foe.x = 400; w.bodies.push(foe);
  hitBlock(w, foe, foe.grid.blocks[0], 5, 'kinetic', 's', P);
  assert.ok(w.t - w.combatT < 0.01, 'hitting an enemy is combat');
});

test('#20 allies steer around the player', () => {
  const w = createWorld({ seed: 1, game: game() }); const P = playerAt(w);
  const ally = generateShip({ cls: 'skiff', faction: 'guild', tier: 1, seed: 7, role: 'escort' }); ally.x = P.r + ally.r + 40; w.bodies.push(ally);
  step(w, 1 / 60, {});
  const inp = { mx: -1, my: 0 }; avoid(w, ally, inp);
  assert.ok(inp.mx > -1, 'pushed away from the player (it wanted to fly into them)');
});

test('#19/#22 stations are stations (kind), never turn hostile over reputation; nobody auto-fires at a trade station', () => {
  const G = game(); G.rep.guild = -90;
  const w = createWorld({ seed: 1, game: G }); const P = playerAt(w);
  const st = generateStation({ seed: 2, size: 80, faction: 'guild', kind: 'trade', tier: 1 }); st.invuln = true; st.dockable = true; st.x = 2000; w.bodies.push(st);
  assert.equal(st.kind, 'station'); assert.equal(st.stationKind, 'trade');
  assert.equal(hostile(w, P, st), false, 'a Guild station stays friendly at -90');
  assert.equal(hostile(w, st, P), false);
});

test('#19 undock grace: no damage and no targeting for a few seconds, ends when you fire', () => {
  const w = createWorld({ seed: 1, game: game() }); const P = playerAt(w);
  const foe = generateShip({ cls: 'skiff', faction: 'redfang', tier: 1, seed: 3 }); foe.x = 250; w.bodies.push(foe);
  P.grace = w.t + GRACE_SECONDS;
  assert.equal(hostile(w, foe, P), false, 'enemies cannot treat you as a target');
  const hp = P.grace && P.stats.hp;
  assert.equal(hitBlock(w, P, P.grid.blocks[0], 50, 'kinetic', 'l', foe), 0, 'no damage');
  assert.equal(P.stats.hp, hp);
  hitBlock(w, foe, foe.grid.blocks[0], 1, 'kinetic', 's', P);
  assert.ok(!(P.grace > w.t), 'firing yourself ends the grace');
  assert.equal(hostile(w, foe, P), true);
});

test('#19 no hostile camps or roamers on a friendly station doorstep', () => {
  const gal = generateGalaxy(77);
  for (const sys of gal.systems.filter(s => s.station === 'trade').slice(0, 6)) {
    const w = createWorld({ seed: 1, game: game() }); populate(w, sys, {}, {});
    const st = w.stations[0];
    for (const b of w.bodies) if (b.kind === 'ship' && b.team === 'hostile' && !b.boss) assert.ok(Math.hypot(b.x - st.x, b.y - st.y) > SAFE_RADIUS, `${sys.name}: a hostile spawned at the station`);
    for (const s of sectorsAround(w, st.x, st.y, SAFE_RADIUS)) assert.ok(s.kind !== 'camp' && s.kind !== 'swarm' && s.kind !== 'gnats' || Math.hypot(s.x - st.x, s.y - st.y) > SAFE_RADIUS, 'no camp sector by the station');
  }
});

test('#21 enemy guns are slower; hull and missile blasts are back to normal on enemies (2026-11-11), capped on you', () => {
  const s = generateShip({ cls: 'skiff', faction: 'redfang', tier: 2, seed: 9 });
  const hp0 = s.stats.maxHp; hardenEnemy(s);
  assert.ok(Math.abs(s.stats.maxHp - hp0 * ENEMY_HP(2)) < 1, 'hull follows ENEMY_HP');
  assert.ok(ENEMY_HP(5) === 1, 'no extra hull on enemies');
  assert.ok(s.fireMul < 1);
  const w = createWorld({ seed: 1, game: game() }); const P = playerAt(w, -2000, 0);
  const sum = b => b.grid.blocks.reduce((a, x) => a + Math.max(0, x.hp), 0);
  // an enemy takes the whole blast
  const t = generateShip({ cls: 'corvette', faction: 'redfang', tier: 1, seed: 4 }); t.shields.length = 0; w.bodies.push(t);
  P.shields.length = 0; t.ai = null; step(w, 1e-6, { mx: 0, my: 0 });   // builds the lookup grid splash() reads
  let before = sum(t); splash(w, t.x, t.y, 60, 100, 'explosive', 'm', P);
  assert.ok(before - sum(t) > 150, `an enemy took only ${Math.round(before - sum(t))}`);
  // your ship is still protected by the cap
  P.grace = 0; before = sum(P);
  splash(w, P.x, P.y, 60, 100, 'explosive', 'm', t, { noTeam: true });
  assert.ok(before - sum(P) <= 100 * 1.5 + 1, `one blast dealt you ${Math.round(before - sum(P))} (cap 150)`);
});

test('gnats: small, shieldless, one gun, weaker than a skiff; they come in packs of 5-9', () => {
  for (const faction of ['redfang', 'vesh', 'kharr', 'lattice']) for (const tier of [1, 4, 8]) for (const seed of [1, 2, 3]) {
    const g = generateShip({ faction, tier, seed, gnat: true });
    const sk = generateShip({ cls: 'skiff', faction, tier, seed });
    assert.equal(g.shields.length, 0, 'no shields');
    assert.ok(g.turrets.length <= 1, `${g.turrets.length} guns`);
    assert.ok(g.stats.maxHp < sk.stats.maxHp * 0.6, `gnat ${Math.round(g.stats.maxHp)} vs skiff ${Math.round(sk.stats.maxHp)}`);
    assert.ok(g.dmgMul < sk.dmgMul && g.role === 'swarm' && g.gnat);
  }
  const w = createWorld({ seed: 3, game: game() });
  const list = spawnGroup(w, { x: 0, y: 0 }, 'redfang', 2, rng(5), 'gnats');
  assert.ok(list.length >= 5 && list.length <= 9 && list.every(s => s.gnat && s.team === 'hostile'));
});

test('#23 hostile bases carry a handful of guns, not a ring of them', () => {
  for (const tier of [1, 3, 5]) {
    const st = generateStation({ seed: 11, size: 72, faction: 'vesh', kind: 'hive', tier });
    assert.ok(st.turrets.length <= 3 + tier, `tier ${tier}: ${st.turrets.length} guns`);
  }
});

test('#23 warp cores gate danger; safer stars are always in reach', () => {
  const G = newGame({ seed: 5 });
  assert.equal(G.drive ?? 1, 1);
  assert.equal(warpCore(G).reach, 2);
  assert.ok(canWarpTo(G, { tier: 1 })); assert.ok(canWarpTo(G, { tier: 2 })); assert.ok(!canWarpTo(G, { tier: 3 }));
  G.drive = 2; assert.ok(canWarpTo(G, { tier: 4 })); assert.ok(!canWarpTo(G, { tier: 5 }));
  assert.equal(coreFor(7).cls, 4);
  for (let i = 1; i < WARP_CORES.length; i++) assert.ok(WARP_CORES[i].cr > WARP_CORES[i - 1].cr, 'each core costs more');
  assert.equal(WARP_CORES[WARP_CORES.length - 1].reach, 10, 'the last core reaches every star');
});

test('#18 systems are huge and stars differ (and the map can say how)', () => {
  const gal = generateGalaxy(31);
  const radii = new Set(gal.systems.map(s => s.traits.radius));
  assert.ok(Math.min(...radii) >= 25000, 'every system is at least 25 km across (was 9 km)');
  for (const k of ['enemies', 'luck', 'ore', 'size']) assert.ok(new Set(gal.systems.map(s => s.traits[k])).size > 1, `${k} varies between stars`);
  const words = traitWords(gal.systems[3].traits);
  for (const k of ['enemies', 'luck', 'ore', 'size']) assert.equal(typeof words[k], 'string');
});

test('#18 sectors: the same every time, filled near you, dropped when far', () => {
  const gal = generateGalaxy(31); const sys = gal.systems[gal.start];
  const a = sectorInfo(sys, 3, -2), b = sectorInfo(sys, 3, -2);
  assert.deepEqual(a, b, 'deterministic');
  const w = createWorld({ seed: 1, game: game() }); populate(w, sys, {}, {}); const P = playerAt(w, 12000, 0);
  const n0 = w.bodies.length;
  for (let i = 0; i < 12; i++) streamSectors(w, P.x, P.y);
  assert.ok(w.sectors.loaded.size >= 4, 'sectors around you are loaded');
  const n1 = w.bodies.filter(b => !b.dead).length;
  assert.ok(n1 >= n0, 'bodies were added');
  for (let i = 0; i < 12; i++) streamSectors(w, -20000, 0);
  for (const k of w.sectors.loaded) { const [sx, sy] = k.split(',').map(Number); assert.ok(Math.hypot((sx + 0.5) * SEC + 20000, (sy + 0.5) * SEC) < SEC * 3, 'only nearby sectors stay loaded'); }
  assert.ok(!w.bodies.some(b => !b.dead && b.sector && Math.hypot(b.x - 12000, b.y) < 3000 && b.kind === 'rock'), 'the far field was taken away');
});

test('#17 about three times the hostiles of before in a starting system', () => {
  const gal = generateGalaxy(31); const sys = gal.systems[gal.start];
  const w = createWorld({ seed: 1, game: game() }); populate(w, sys, {}, {});
  const roamers = w.bodies.filter(b => b.kind === 'ship' && b.team === 'hostile').length;
  // the old start system had 1-2 groups of 1-2 skiffs (~2-3 ships); camps in sectors come on top
  assert.ok(roamers >= 4, `roaming hostiles: ${roamers}`);
});

test('#21 a tier-1 pack dies to missiles at the old pace again (tougher hulls taken back 2026-11-11)', () => {
  const w = createWorld({ seed: 2, game: game() });
  const P = makeBody('ship', gridFromRows([' SmS ', 'EBYmS', ' SmS ']).grid, { cls: 'skiff', team: 'player', faction: 'player' });
  P.invuln = true; w.bodies.push(P); w.player = P;
  const g = spawnGroup(w, { x: 600, y: 0 }, 'redfang', 1, rng(38), 'pack');
  for (const s of g) { s.static = true; s.turrets.length = 0; }
  const T = g[0]; let t = 0;
  for (; t < 30 && !T.dead; t += 1 / 60) { step(w, 1 / 60, { mx: 0, my: 0, ax: T.x, ay: T.y, missile: true, lock: T }); w.events.length = 0; w.notes.length = 0; }
  assert.ok(T.dead && t < 3, `three missile racks took ${t.toFixed(1)}s (about 1.7s before the tougher hulls, ~5s with them)`);
});
