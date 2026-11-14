// Round 2 world systems without a browser: standing, jobs (each can be finished in the sim and not by idling),
// encounters, outposts, the harpoon, drones, scanning, and saves of every new field.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, addBody, hostile, hitBlock } from '../js/sim/world.js';
import { think } from '../js/sim/ai.js';
import { generateGalaxy, populate } from '../js/sim/galaxy.js';
import { createBody } from '../js/sim/body.js';
import { createGrid, put } from '../js/sim/grid.js';
import { generateRock, generateShip } from '../js/sim/shipgen.js';
import { makeItem } from '../js/sim/items.js';
import { computeStats } from '../js/sim/stats.js';
import { newGame, liveGrid, migrate, cargoUsed, orePrices, worldDefaults } from '../js/sim/state.js';
import { addRep, repOf, repLevel, levelFor, REP_LEVELS, START_REP, stationOwner, priceMul, KILL_REP } from '../js/sim/factions.js';
import { boardOf, boardOffers, acceptMission, abandonMission, handIn, handInBlock, progressOf, missionState, MAX_ACTIVE, KINDS, missionMarks } from '../js/sim/missions.js';
import { rollEncounters, spawnEncounter, encounterStep, joinRaid, ENCOUNTERS } from '../js/sim/encounters.js';
import { foundOutpost, buildModule, produce, collectAll, raidClock, capOf, MODULES, RAID_WARN, LOSS_BY_GUNS, foundCost, orbitSpot, ORBIT_DIST } from '../js/sim/outposts.js';
import { fireHarpoon, harpoonStep, harpoonState, HARPOON } from '../js/sim/harpoon.js';
import { makeDrone, launchDrones, REBUILD, droneNumbers } from '../js/sim/drones.js';
import { scanPulse, BASE_SCAN, rockOre } from '../js/sim/scan.js';
import { attachWorld, interaction, startLiveRaid } from '../js/sim/worldsys.js';
import { vdist, vsub, vnorm, vadd, vscale, vlen } from '../js/core/math.js';

const DT = 1 / 60;
/** A fresh game in a system, the player out in space (not in the safe zone). */
function setup({ starter = 'wasp', sysId = 0, seed = 7, traffic = false, items = [] } = {}) {
  const G = newGame({ starter, seed });
  for (const [k, t, r] of items) G.items.push(makeItem(k, t, r));
  const gal = generateGalaxy(G.galaxySeed); const sys = gal.systems[sysId];
  const w = createWorld(123); w.brain = think;
  populate(w, sys);
  const P = createBody(liveGrid(G), { kind: 'ship', team: 'player', name: 'Test' });
  P.pos = { x: 1400, y: 60, z: 300 }; P.grace = 0;
  addBody(w, P); w.player = P;
  attachWorld(w, G, gal, { traffic });
  return { G, gal, sys, w, P };
}
const run = (w, secs, each) => { for (let i = 0; i < secs * 60; i++) { step(w); each?.(i); } };
const clearHostiles = w => { for (const b of w.bodies) if (b.kind === 'ship' && b.team === 'hostile') b.dead = true; };

// ------------------------------------------------------------------ standing
test('standing: hurting a faction pleases its rivals; the Hive never rises; levels read from one table', () => {
  const G = newGame({ seed: 3 });
  assert.equal(repOf(G, 'pirate'), START_REP.pirate);
  addRep(G, 'pirate', -10);
  assert.equal(repOf(G, 'pirate'), START_REP.pirate - 10);
  assert.equal(repOf(G, 'traders'), 5, 'rivals gain half');
  assert.equal(repOf(G, 'navy'), 5);
  addRep(G, 'swarm', 20); assert.equal(repOf(G, 'swarm'), START_REP.swarm, 'the Hive never deals');
  addRep(G, 'navy', 500); assert.equal(repOf(G, 'navy'), 100, 'clamped');
  assert.equal(repLevel(G, 'navy').id, 'allied');
  assert.equal(levelFor(-100).id, 'hated'); assert.equal(levelFor(0).id, 'neutral');
  // price and pay move with the level (a knob moved to an odd value changes the result)
  const sys = { id: 3, seed: 99, danger: 2 };
  const base = orePrices(sys).sunstone; sys.oreMul = priceMul(G, 'navy'); assert.ok(orePrices(sys).sunstone > base, 'allied station pays more for ore');
  const keep = REP_LEVELS[5].price; REP_LEVELS[5].price = 0.5; assert.equal(priceMul(G, 'navy'), 1.5); REP_LEVELS[5].price = keep;
});

test('standing: kills you make change it; kills by the patrol do not count as yours', () => {
  const { G, w, P } = setup();
  clearHostiles(w);
  const { grid } = generateShip(11, { danger: 1, faction: 'pirate' });
  const pir = addBody(w, createBody(grid, { kind: 'ship', team: 'hostile', faction: 'pirate', pos: vadd(P.pos, { x: 300, y: 0, z: 0 }) }));
  const br = [...pir.grid.cells.values()].find(b => b.t === 'bridge');
  const before = repOf(G, 'traders'); const kills = w.stats.kills;
  hitBlock(w, pir, br, 1e9, 'kinetic', P, pir.pos); step(w);
  assert.equal(repOf(G, 'pirate'), START_REP.pirate + KILL_REP.pirate);
  assert.ok(repOf(G, 'traders') > before);
  assert.equal(w.stats.kills, kills + 1);
  // the patrol kills one: no standing, no kill for you
  const { grid: g2 } = generateShip(12, { danger: 1, faction: 'pirate' });
  const pir2 = addBody(w, createBody(g2, { kind: 'ship', team: 'hostile', faction: 'pirate', pos: vadd(P.pos, { x: -300, y: 0, z: 0 }) }));
  const navy = addBody(w, createBody(generateShip(13, { faction: 'navy' }).grid, { kind: 'ship', team: 'ally', faction: 'navy', pos: vadd(P.pos, { x: 0, y: 500, z: 0 }) }));
  const pr = repOf(G, 'pirate');
  hitBlock(w, pir2, [...pir2.grid.cells.values()].find(b => b.t === 'bridge'), 1e9, 'kinetic', navy, pir2.pos); step(w);
  assert.equal(repOf(G, 'pirate'), pr); assert.equal(w.stats.kills, kills + 1);
});

test('no friendly fire: auto-turrets never shoot traders or the patrol; their shots pass through', () => {
  const { w, P } = setup();
  clearHostiles(w);
  const tr = addBody(w, createBody(generateShip(21, { faction: 'traders' }).grid, { kind: 'ship', team: 'neutral', faction: 'traders', pos: vadd(P.pos, { x: 0, y: 0, z: 60 }) }));
  assert.equal(hostile(P, tr), false); assert.equal(hostile(tr, P), false);
  const hp = tr.stats.hp;
  P.input.fire = true; P.input.aimPoint = tr.pos; P.input.aimDir = vnorm(vsub(tr.pos, P.pos));
  run(w, 3, () => { P.input.aimPoint = tr.pos; });
  assert.equal(tr.stats.hp, hp, 'held fire at a trader: not one block hurt');
  // an angry trader (you robbed its convoy) is fair game
  tr.angry = true; assert.equal(hostile(P, tr), true);
});

// ------------------------------------------------------------------ jobs
function offerOf(G, gal, sys, kind) {
  const board = boardOf(sys);
  for (let t = 0; t < 600 * 200; t += 600) { const o = boardOffers(G, gal, board, t).find(m => m.kind === kind); if (o) return o; }
  throw new Error('no offer of ' + kind);
}
test('jobs: a board offers 4 jobs, none at Hated, up to MAX_ACTIVE taken, abandon frees a slot', () => {
  const { G, gal, sys } = setup();
  const board = boardOf(sys);
  assert.equal(boardOffers(G, gal, board, 0).length, 4);
  const offers = boardOffers(G, gal, board, 0);
  for (const m of offers.slice(0, MAX_ACTIVE)) assert.equal(acceptMission(G, m), null);
  assert.match(acceptMission(G, offers[3]) || '', /already have/);
  abandonMission(G, missionState(G).active[0]);
  assert.equal(missionState(G).active.length, MAX_ACTIVE - 1);
  G.rep[board.faction] = -90; assert.equal(boardOffers(G, gal, board, 600).length, 0, 'hated: no jobs');
  G.rep[board.faction] = 50; assert.equal(boardOffers(G, gal, board, 1200).length, 5, 'trusted: one more');
});

test('job: recovery — idling does nothing; harpoon the target and tow it into the safe zone finishes it', () => {
  const { G, gal, sys, w, P } = setup();
  clearHostiles(w);
  const m = offerOf(G, gal, sys, 'recovery'); m.target.what = 'rock';
  acceptMission(G, m); const cr = G.credits;
  run(w, 5);
  assert.equal(missionState(G).active.length, 1, 'not done by idling');
  const L = w.missionLive[m.id]; const tgt = L.body; assert.ok(tgt && !tgt.dead);
  // fly up to it and harpoon it
  P.pos = vadd(tgt.pos, vscale(vnorm(vsub(P.pos, tgt.pos)), tgt.radius + 40)); P.vel = { x: 0, y: 0, z: 0 };
  assert.equal(fireHarpoon(w, P, tgt.pos), 'fired');
  run(w, 1);
  assert.equal(harpoonState(w).tether?.b, tgt, 'hooked');
  // tow it home: fly toward the station
  let t = 0;
  while (missionState(G).active.length && t++ < 60 * 400) {
    P.input.aimDir = vnorm(vsub(w.station.pos, P.pos)); P.quat = lookAlong(P.input.aimDir); P.input.thrust = { x: 0, y: 0, z: vdist(P.pos, w.station.pos) > 400 ? 1 : 0 };
    step(w);
  }
  assert.equal(missionState(G).active.length, 0, 'job finished by towing');
  assert.ok(G.credits >= cr + m.reward.cr);
});
function lookAlong(d) {   // quaternion turning +z onto d (keeps the test ship's nose on course)
  const z = { x: 0, y: 0, z: 1 }; const c = { x: z.y * d.z - z.z * d.y, y: z.z * d.x - z.x * d.z, z: z.x * d.y - z.y * d.x };
  const q = { x: c.x, y: c.y, z: c.z, w: 1 + d.z }; const l = Math.hypot(q.x, q.y, q.z, q.w) || 1;
  return l < 1e-6 ? { x: 0, y: 1, z: 0, w: 0 } : { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l };
}

test('job: delivery — freight takes hold room, hands over only at the destination board', () => {
  const { G, gal, sys } = setup();
  const m = offerOf(G, gal, sys, 'delivery');
  const used = cargoUsed(G);
  assert.match(acceptMission(G, m, 2) || '', /hold room/, 'refused without room');
  assert.equal(acceptMission(G, m, 999), null);
  assert.equal(cargoUsed(G), used + m.freight);
  const live = missionState(G).active[0];
  assert.ok(handInBlock(G, live, boardOf(sys).id), 'not here');
  assert.equal(handInBlock(G, live, live.to.id), null);
  const cr = G.credits; handIn(G, live);
  assert.equal(cargoUsed(G), used); assert.ok(G.credits > cr); assert.equal(G.stats.missions, 1);
});

test('job: clear a site — finishes when every camp ship is destroyed, not before', () => {
  const { G, gal, sys, w, P } = setup();
  clearHostiles(w);
  const m = offerOf(G, gal, sys, 'clear'); acceptMission(G, m);
  run(w, 2);
  const ships = w.missionLive[m.id].ships; assert.equal(ships.length, m.site.n);
  run(w, 5); assert.equal(missionState(G).active.length, 1);
  for (const s of ships) hitBlock(w, s, [...s.grid.cells.values()].find(b => b.t === 'bridge'), 1e9, 'kinetic', P, s.pos);
  run(w, 1);
  assert.equal(missionState(G).active.length, 0);
});

test('job: escort — the freighter waits for you, then reaches the beacon with you guarding it', () => {
  const { G, gal, sys, w, P } = setup();
  clearHostiles(w);
  const m = offerOf(G, gal, sys, 'escort'); acceptMission(G, m);
  P.pos = vadd(m.from, { x: 900, y: 0, z: 0 });
  run(w, 2);
  const L = w.missionLive[m.id]; assert.ok(L.ship, 'freighter spawned');
  run(w, 10); assert.ok(!L.started, 'waits for you');
  let t = 0;
  while (missionState(G).active.length && t++ < 60 * 600) {
    const s = L.ship; P.pos = vadd(s.pos, { x: 0, y: 40, z: 0 }); P.vel = { ...s.vel };
    for (const b of w.bodies) if (b.kind === 'ship' && b.team === 'hostile' && !b.dead && vdist(b.pos, s.pos) < 900) hitBlock(w, b, [...b.grid.cells.values()].find(x => x.t === 'bridge'), 1e9, 'kinetic', P, b.pos);
    step(w);
  }
  assert.equal(missionState(G).active.length, 0, 'escort done');
  assert.ok(L.waves >= 3, 'three waves came');
});

test('job: survey — only scans count (idle does nothing), and only rocks scanned after taking it', () => {
  const { G, gal, sys, w, P } = setup();
  clearHostiles(w);
  let m; for (let t = 0; t < 600 * 300; t += 600) { m = boardOffers(G, gal, boardOf(sys), t).find(x => x.kind === 'survey' && x.survey.what === 'rock' && !x.survey.ore); if (m) break; }
  acceptMission(G, m); run(w, 3);
  assert.equal(missionState(G).active.length, 1);
  // fly through the fields scanning
  for (const f of w.fields) { P.pos = { ...f }; P.scanCd = 0; scanPulse(w, P); run(w, 1); if (!missionState(G).active.length) break; }
  assert.equal(missionState(G).active.length, 0, 'survey done by scanning');
});

test('job: acquisition — ore from the hold or a spare part, handed over at the board', () => {
  const { G, gal, sys } = setup();
  let m; for (let t = 0; t < 600 * 300; t += 600) { m = boardOffers(G, gal, boardOf(sys), t).find(x => x.kind === 'acquire' && x.want.ore); if (m) break; }
  acceptMission(G, m); const live = missionState(G).active[0];
  assert.match(handInBlock(G, live, live.board.id), /carry 0/);
  G.cargo[live.want.ore] = live.need + 3;
  assert.equal(progressOf(G, live).have, live.need);
  handIn(G, live); assert.equal(G.cargo[live.want.ore], 3);
  // a part job: only a spare (not fitted) part of that kind and rarity counts
  let p; for (let t = 0; t < 600 * 300; t += 600) { p = boardOffers(G, gal, boardOf(sys), t).find(x => x.kind === 'acquire' && x.want.kind); if (p) break; }
  acceptMission(G, p); const lp = missionState(G).active[0];
  assert.ok(handInBlock(G, lp, lp.board.id));
  G.items.push(makeItem(lp.want.kind, 1, lp.want.rarity));
  assert.equal(handInBlock(G, lp, lp.board.id), null);
  handIn(G, lp); assert.equal(missionState(G).active.length, 0);
});

// ------------------------------------------------------------------ encounters
test('encounters: rolled per visit, spawned when you come near, convoy saved pays; joining makes traders angry', () => {
  const sys = { id: 4, seed: 4242, danger: 3, name: 'X' };
  const seen = new Set(); for (let s = 0; s < 60; s++) for (const e of rollEncounters(sys, s)) seen.add(e.kind);
  for (const k of Object.keys(ENCOUNTERS)) assert.ok(seen.has(k), `rolls ${k}`);
  const { G, w, P } = setup();
  clearHostiles(w);
  const e = { id: 'x', kind: 'convoy', pos: vadd(P.pos, { x: 3000, y: 0, z: 0 }), seed: 5, state: 'idle' }; w.enc = [e];
  run(w, 1); assert.ok(!e.spawned, 'not yet: too far');
  P.pos = vadd(e.pos, { x: -500, y: 0, z: 0 }); run(w, 1); assert.ok(e.spawned);
  const raiders = e.ships.filter(s => s.raider); const cr = G.credits;
  for (const s of raiders) hitBlock(w, s, [...s.grid.cells.values()].find(b => b.t === 'bridge'), 1e9, 'kinetic', P, s.pos);
  run(w, 1);
  assert.equal(e.state, 'done'); assert.ok(G.credits > cr);
  // a second convoy: join the raiders
  const e2 = { id: 'y', kind: 'convoy', pos: vadd(P.pos, { x: 300, y: 0, z: 0 }), seed: 6, state: 'idle' }; w.enc.push(e2);
  run(w, 1);
  assert.equal(interaction(w)?.kind, 'join');
  const before = repOf(G, 'traders'); joinRaid(w, e2, G);
  assert.ok(repOf(G, 'traders') < before);
  const tr = e2.ships.find(s => s.faction === 'traders'); const rd = e2.ships.find(s => s.raider);
  assert.equal(hostile(P, tr), true); assert.equal(hostile(P, rd), false);
});

test('encounters: each kind spawns its bodies; derelict cache opens when you fly into it; ambush springs at range', () => {
  const { G, w, P } = setup({ sysId: 0 });
  clearHostiles(w); w.sys = { ...w.sys, danger: 3 };
  for (const kind of Object.keys(ENCOUNTERS)) {
    const e = { id: kind, kind, pos: vadd(P.pos, { x: 5000, y: 0, z: 0 }), seed: 77, state: 'idle' };
    spawnEncounter(w, e, G);
    const made = (e.ships?.length || 0) + (e.rocks?.length || 0) + (e.body ? 1 : 0);
    assert.ok(made > 0 || kind === 'ion' || kind === 'rift', `${kind} made bodies`);
  }
  const d = { id: 'd', kind: 'derelict', pos: vadd(P.pos, { x: 0, y: 0, z: 2000 }), seed: 9, state: 'idle' }; w.enc = [d];
  P.pos = vadd(d.pos, { x: 0, y: 0, z: -1500 }); run(w, 1);
  assert.ok(d.cache.hidden, 'cache hidden until scanned');
  P.scanCd = 0; scanPulse(w, P); assert.ok(!d.cache.hidden, 'scan shows it');
  w.events.length = 0; P.pos = { ...d.cache.pos }; run(w, 0.2);
  assert.ok(d.cache.dead); assert.ok(w.events.some(e => e.type === 'cacheOpen') && w.events.some(e => e.type === 'pickup'), 'loot dropped and picked up');
  const a = { id: 'a', kind: 'ambush', pos: vadd(P.pos, { x: 1000, y: 0, z: 0 }), seed: 3, state: 'idle' }; w.enc = [a];
  run(w, 0.5); assert.ok(!a.sprung);
  P.pos = vadd(a.pos, { x: -440, y: 0, z: 0 }); run(w, 0.2); assert.ok(a.sprung);
  for (const s of a.ships) assert.ok(vdist(s.pos, P.pos) > 350, 'ambushers appear out of gun range (rule 39)');
});

// ------------------------------------------------------------------ outposts
test('outposts: founding costs credits + ore; modules produce over play time to the cap; collect moves it aboard', () => {
  const G = newGame({ seed: 5 }); const sys = { id: 2, name: 'Test', danger: 2, seed: 1 };
  const cost = foundCost(2);
  assert.ok(foundOutpost(G, sys, 0).why, 'too poor');
  G.credits = 1e6; G.cargo = { iron: 500 };
  const { outpost: o } = foundOutpost(G, sys, 0); assert.ok(o);
  assert.equal(G.credits, 1e6 - cost.cr); assert.equal(G.cargo.iron, 500 - cost.ore);
  for (const k of ['ore', 'trade', 'factory', 'lab']) assert.equal(buildModule(G, o, k, 0), null);
  produce(o, 1800);   // half an hour
  assert.equal(o.store.cr, Math.floor(MODULES.trade.rate(1, 2) * 0.5));
  assert.ok(o.store.ore && Object.values(o.store.ore).reduce((a, b) => a + b, 0) >= 19);
  produce(o, 3600 * 50);   // a long time: capped
  const cap = capOf(o, 2); assert.equal(o.store.cr, cap.cr); assert.ok(o.store.parts.length <= cap.parts);
  const items = G.items.length, cr = G.credits;
  const got = collectAll(G, o, 10, 3600 * 50);
  assert.equal(got.ore, 10, 'ore only up to the room you have'); assert.equal(G.credits, cr + cap.cr); assert.ok(G.items.length > items); assert.ok(G.researchPoints > 0);
});

test('outposts: raids are warned 3 min ahead; away = settled by guns (never destroyed); here = raiders spawn', () => {
  const G = newGame({ seed: 5 }); G.credits = 1e6; G.cargo = { iron: 999 };
  const sys = { id: 2, name: 'Test', danger: 2, seed: 1 };
  const { outpost: o } = foundOutpost(G, sys, 0); buildModule(G, o, 'trade', 0);
  const at = o.raid.at; assert.ok(at >= 1800 && at <= 3300);
  assert.deepEqual(raidClock(G, at - RAID_WARN - 5, null).map(e => e.t), []);
  assert.deepEqual(raidClock(G, at - RAID_WARN + 1, null).map(e => e.t), ['warn']);
  produce(o, at + 1); const before = o.store.cr; const ev = raidClock(G, at + 1, 5);
  assert.equal(ev[0].t, 'paper'); assert.ok(o.store.cr < before && o.store.cr > 0, 'lost a share, not everything');
  assert.ok(Math.abs(o.store.cr - Math.ceil(before * (1 - LOSS_BY_GUNS[0]))) <= 1);
  assert.ok(G.outposts.includes(o), 'never destroyed');
  // in the system when it hits: live raid with raiders by the outpost body
  const { w, P, G: G2 } = setup({ sysId: 0 });
  G2.credits = 1e6; G2.cargo = { iron: 999 };
  const { outpost: o2 } = foundOutpost(G2, w.sys, 0); buildModule(G2, o2, 'turrets', 0);
  w.outpostBody = (await_outpost(w, G2));
  const ev2 = raidClock(G2, o2.raid.at + 1, w.sys.id); assert.equal(ev2.find(e => e.t === 'live')?.o, o2);
  const R = startLiveRaid(w, o2); assert.ok(R.ships.length >= 2);
  for (const s of R.ships) assert.ok(vdist(s.pos, w.outpostBody.pos) < 1200);
  for (const s of R.ships) hitBlock(w, s, [...s.grid.cells.values()].find(b => b.t === 'bridge'), 1e9, 'kinetic', P, s.pos);
  run(w, 0.5); assert.equal(w.raid, null, 'raid beaten');
});
import { refreshOutpost } from '../js/sim/worldsys.js';
function await_outpost(w, G) { return refreshOutpost(w, G); }

test('outposts: the orbit spot sits ORBIT_DIST from the station toward the planet', () => {
  const p = orbitSpot({ x: 0, y: 0, z: 0 }, { x: 14000, y: 0, z: 0 });
  assert.ok(Math.abs(p.x - ORBIT_DIST) < 1e-6 && Math.abs(p.z) < 1e-6);
});

// ------------------------------------------------------------------ harpoon
test('harpoon: the spring drags the lighter body more; G again lets go; it snaps when overstretched', () => {
  const { w, P } = setup();
  clearHostiles(w);
  const small = addBody(w, createBody(generateRock(5, { radius: 2 }), { kind: 'rock', pos: vadd(P.pos, { x: 0, y: 0, z: 80 }) }));
  P.quat = { x: 0, y: 0, z: 0, w: 1 }; P.vel = { x: 0, y: 0, z: 0 };
  assert.equal(fireHarpoon(w, P, small.pos), 'fired');
  for (let i = 0; i < 40 && !harpoonState(w).tether; i++) step(w);
  const T = harpoonState(w).tether; assert.ok(T, 'hooked');
  // the spring itself: one pull, both at rest — each body's change in speed goes as the OTHER's mass
  T.len = 20; P.vel = { x: 0, y: 0, z: 0 }; small.vel = { x: 0, y: 0, z: 0 };
  harpoonStep(w);
  const dvShip = vlen(P.vel), dvRock = vlen(small.vel);
  assert.ok(dvRock > 0 && dvShip > 0);
  assert.ok(Math.abs(dvRock / dvShip - P.stats.mass / small.stats.mass) < 0.15 * P.stats.mass / small.stats.mass, 'lighter body moves more');
  if (small.stats.mass < P.stats.mass) assert.ok(dvRock > dvShip);
  const r0 = { ...small.pos }; for (let i = 0; i < 30; i++) step(w);
  assert.ok(vdist(small.pos, r0) > 0.5, 'the rock comes toward you');
  assert.equal(fireHarpoon(w, P), 'released'); assert.equal(harpoonState(w).tether, null);
  // a big rock drags you
  small.dead = true; step(w);
  const big = addBody(w, createBody(generateRock(6, { radius: 8 }), { kind: 'rock', pos: vadd(P.pos, { x: 0, y: 0, z: 90 }) }));
  w.t += 2; fireHarpoon(w, P, big.pos);
  for (let i = 0; i < 40 && !harpoonState(w).tether; i++) step(w);
  const T2 = harpoonState(w).tether; assert.equal(T2?.b, big);
  big.vel = { x: 0, y: 0, z: 30 }; T2.len = 30;
  const s0 = { ...P.pos }, b0 = { ...big.pos };
  for (let i = 0; i < 60; i++) step(w);
  assert.ok(vdist(P.pos, s0) > vdist(big.pos, b0) * 0.3, 'the big thing pulls you along');
  // overstretch: snap
  big.pos = vadd(P.pos, { x: 0, y: 0, z: T2.len * HARPOON.snap + 200 }); step(w);
  assert.equal(harpoonState(w).tether, null, 'snapped');
});

test('harpoon: towing a rock into the safe zone sells it as salvage', () => {
  const { G, w, P } = setup();
  clearHostiles(w);
  const rock = addBody(w, createBody(generateRock(8, { radius: 2, danger: 3 }), { kind: 'rock', pos: vadd(w.station.pos, { x: 900, y: 0, z: 0 }) }));
  P.pos = vadd(rock.pos, { x: 0, y: 0, z: -40 }); fireHarpoon(w, P, rock.pos);
  for (let i = 0; i < 40 && !harpoonState(w).tether; i++) step(w);
  assert.ok(harpoonState(w).tether);
  const cr = G.credits; rock.pos = vadd(w.station.pos, { x: 600, y: 0, z: 0 }); P.pos = vadd(rock.pos, { x: 0, y: 0, z: -40 }); step(w);
  assert.ok(G.credits > cr, 'paid'); assert.ok(rock.tractor, 'pulled in');
  run(w, 4); assert.ok(rock.dead || !w.bodies.includes(rock));
});

// ------------------------------------------------------------------ drones
test('drones: a bay launches its drone; a lost drone is rebuilt free after REBUILD seconds', () => {
  const { G, w, P } = setup();
  clearHostiles(w);
  // fit a drone bay on the live ship
  const top = [...P.grid.cells.values()].reduce((a, b) => (b.y > a.y ? b : a));
  const bay = makeItem('dronebay'); G.items.push(bay);
  put(P.grid, { x: top.x, y: top.y + 1, z: top.z, t: 'dronebay', item: bay });
  P.stats = computeStats(P.grid);
  const d = makeDrone('fighter', 1, 0); G.drones.push(d); G.droneBays[bay.uid] = d.uid;
  assert.equal(launchDrones(w, G, P), 1);
  const body = w.drones[0].body; assert.ok(body && body.team === 'player');
  run(w, 2);
  assert.ok(vdist(body.pos, P.pos) < 120, 'flies with you');
  body.dead = true; run(w, REBUILD - 1);
  assert.equal(w.drones[0].body, null, 'not yet');
  run(w, 2); assert.ok(w.drones[0].body && !w.drones[0].body.dead, 'rebuilt');
  assert.ok(droneNumbers(makeDrone('fighter', 2, 3)).dps > droneNumbers(d).dps, 'Mk and rarity lift the gun');
});

test('drones: a repair drone mends damaged blocks; a mining drone cuts a nearby rock', () => {
  const { G, w, P } = setup();
  clearHostiles(w);
  const blocks = [...P.grid.cells.values()];
  const top = blocks.reduce((a, b) => (b.y > a.y ? b : a));
  const b1 = makeItem('dronebay'), b2 = makeItem('dronebay'); G.items.push(b1, b2);
  put(P.grid, { x: top.x, y: top.y + 1, z: top.z, t: 'dronebay', item: b1 }); put(P.grid, { x: top.x, y: top.y + 2, z: top.z, t: 'dronebay', item: b2 });
  P.stats = computeStats(P.grid);
  const mender = makeDrone('mender'), miner = makeDrone('miner'); G.drones.push(mender, miner); G.droneBays[b1.uid] = mender.uid; G.droneBays[b2.uid] = miner.uid;
  const hurt = blocks.find(b => b.t === 'hull'); hurt.hp = 2;
  const rock = addBody(w, createBody(generateRock(31, { radius: 5 }), { kind: 'rock', pos: vadd(P.pos, { x: 0, y: 0, z: 100 }) }));
  const cells = rock.grid.cells.size;
  launchDrones(w, G, P); run(w, 15);
  assert.ok(hurt.hp > 2, 'mended');
  assert.ok(rock.grid.cells.size < cells || rock.dead, 'the miner cut blocks');
});

// ------------------------------------------------------------------ scan
test('scan: marks rocks in range only, shows their real ore, and recharges', () => {
  const { w, P } = setup();
  const r = scanPulse(w, P); assert.ok(r.ok);
  for (const b of w.bodies) if (b.kind === 'rock') {
    const inRange = vdist(b.pos, P.pos) <= BASE_SCAN + b.radius;
    assert.equal(b.scannedAt != null, inRange, 'marked iff in range');
  }
  assert.equal(scanPulse(w, P).ok, false, 'recharging');
  const rock = w.bodies.find(b => b.kind === 'rock'); const o = rockOre(rock);
  assert.ok(o.type === 'rock' || o.type === 'mixed' || o.cells[o.type] >= 4);
  // a Scanner reaches further
  const sc = makeItem('scanner', 2); const g = liveGrid(newGame({ seed: 1 }));
  put(g, { x: 0, y: 5, z: 0, t: 'scanner', item: sc }); assert.equal(computeStats(g).scanRange, 3500);
});

// ------------------------------------------------------------------ saves
test('save → load keeps every round-2 field', () => {
  const G = newGame({ seed: 9 });
  addRep(G, 'navy', 12); G.missions.active.push({ id: 'S0:0:1', kind: 'survey', got: 2 }); G.missions.taken.push('S0:0:1'); G.missions.done = 4;
  G.freight['S0:0:2'] = 7; G.credits = 1e5; G.cargo = { iron: 200 };
  const { outpost } = foundOutpost(G, { id: 0, name: 'Home', danger: 1, seed: 1 }, 0); buildModule(G, outpost, 'ore', 0);
  const d = makeDrone('miner', 2, 1); G.drones.push(d); G.droneBays[123] = d.uid; G.dronesOut = false; G.researchPoints = 17;
  G.stats.salvaged = 3;
  const back = migrate(JSON.parse(JSON.stringify(G)));
  for (const k of ['rep', 'missions', 'freight', 'outposts', 'drones', 'droneBays', 'dronesOut', 'researchPoints']) assert.deepEqual(back[k], G[k], k);
  assert.equal(back.stats.salvaged, 3);
  // an old save gains every field with its default
  const old = JSON.parse(JSON.stringify(G)); for (const k of ['rep', 'missions', 'freight', 'outposts', 'drones', 'droneBays', 'dronesOut', 'researchPoints']) delete old[k];
  const up = migrate(old);
  assert.deepEqual(up.rep, START_REP); assert.deepEqual(up.missions, { active: [], taken: [], done: 0 }); assert.equal(up.dronesOut, true);
});

test('every part has a real price, card lines and a loot weight (drone bay and scanner included)', async () => {
  const { itemPrice, itemLines, rollLootItem } = await import('../js/sim/items.js');
  const { PARTS, TURRETS } = await import('../js/data/blocks.js');
  for (const kind of [...Object.keys(PARTS), ...Object.keys(TURRETS)]) for (let t = 1; t <= 4; t++) for (let r = 0; r <= 4; r++) {
    const it = makeItem(kind, t, r); assert.ok(Number.isFinite(itemPrice(it)) && itemPrice(it) > 0, `${kind} price`);
    for (const [, v] of itemLines(it)) assert.ok(!/NaN|undefined/.test(v), `${kind} card line`);
  }
  const seen = new Set(); for (let s = 0; s < 3000; s++) seen.add(rollLootItem(s, 3).kind);
  assert.ok(seen.has('dronebay') && seen.has('scanner'), 'both drop as loot');
});
