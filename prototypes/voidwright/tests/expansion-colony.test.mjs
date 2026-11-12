// Planet outposts (play-test #39, ruling E3): founding costs raw materials, modules produce over play time up to the
// storage cap, Collect all fills the hold only as far as it has room, raids are warned, settled on paper when you
// are away (never destroying the outpost) or fought live for loot, and the outpost is a real station in orbit.
// Run: node --test prototypes/voidwright/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, playerShip } from '../js/sim/state.js';
import { createWorld, destroy } from '../js/sim/world.js';
import { generateGalaxy, populate } from '../js/sim/galaxy.js';
import { CHAPTERS } from '../js/sim/quests.js';
import { matTier, matOf } from '../js/data/types.js';
import {
  found, foundCost, cannotFound, buildModule, moduleCost, produce, capOf, storedMats, collectAll, resolveRaidAway, levelOf,
  outpostBody, placeOutposts, planetInteract, colonyTick, RAID_WARN, MODULES, MAX_LEVEL,
} from '../js/sim/colony.js';

const SEED = 21;
function setup({ rich = true } = {}) {
  const G = newGame({ seed: SEED }); const gal = generateGalaxy(SEED);
  const sys = gal.systems[G.system];
  const w = createWorld({ seed: 3, game: G }); populate(w, sys, {}, {});
  const planet = w.planets[0];
  G.unlocked.colonies = true;
  if (rich) { G.credits = 1e7; const mt = matTier(sys.tier); for (const role of ['structural', 'energy', 'exotic']) G.cargo[matOf(role, mt)] = 5000; G.cargo.rock = 5000; }
  return { G, gal, sys, w, planet };
}
function fakeApp(G, w, gal) {
  const P = playerShip(G); w.bodies.push(P); w.player = P;
  const said = [];
  return { G, w, P, galaxy: gal, mode: 'fly', toast: t => said.push(t), banner: (a, b) => said.push(`${a} — ${b || ''}`), R: { forget() {} }, said };
}

test('outposts: founding needs credits + raw materials of the system tier, one per planet, and counts for the goal', () => {
  const { G, sys, planet } = setup({ rich: false });
  G.credits = 0; G.cargo = {};
  assert.match(cannotFound(G, sys.id, planet, sys.tier), /Needs/);
  const cost = foundCost(sys.tier);
  assert.ok(cost.cr > 0 && cost.mats.rock > 0 && Object.keys(cost.mats).length === 3);
  G.credits = cost.cr; for (const [m, n] of Object.entries(cost.mats)) G.cargo[m] = n;
  const res = found(G, sys, planet);
  assert.ok(res.colony, 'founded');
  assert.equal(G.credits, 0); assert.equal(Object.values(G.cargo).reduce((s, n) => s + n, 0), 0, 'the materials are used up');
  assert.match(cannotFound(G, sys.id, planet, sys.tier), /already/);
  assert.equal(CHAPTERS.find(c => c.id === 'colony').goal(G), 1);
  G.unlocked.colonies = false; assert.match(cannotFound(G, sys.id, { id: 'p9' }, sys.tier), /unlock/);
});

test('outposts: modules cost more per level, top out, and make output over play time up to the storage cap', () => {
  const { G, sys, planet } = setup();
  const { colony: c } = found(G, sys, planet);
  const mt = matTier(c.tier);
  assert.ok(moduleCost('ore', 2, mt).cr > moduleCost('ore', 1, mt).cr);
  for (const k of ['ore', 'lab', 'trade', 'factory']) assert.equal(buildModule(G, c, k), null);
  // one hour of play
  G.playTime += 3600; produce(c, G.playTime);
  assert.ok(storedMats(c) >= MODULES.ore.rate(1) - 15 && storedMats(c) <= MODULES.ore.rate(1), 'an hour of ore (the factory may have used 15)');
  assert.ok(storedMats(c) > 0 && c.ores.includes(Object.keys(c.store.mats)[0]), 'digs the planet\'s ores');
  assert.ok(Math.abs(c.store.rp - MODULES.lab.rate(1)) < 0.01, 'research points');
  assert.ok(Math.abs(c.store.cr - MODULES.trade.rate(1, mt)) < 1, 'credits');
  assert.equal(c.store.items.length, 1, 'one part an hour at level 1');
  // a day away: capped by storage
  G.playTime += 86400; produce(c, G.playTime);
  const cap = capOf(c);
  assert.ok(storedMats(c) <= cap.mats && c.store.items.length <= cap.items && c.store.cr <= cap.cr && c.store.rp <= cap.rp);
  assert.equal(c.store.cr, cap.cr, 'credits stop at the cap');
  // storage raises the cap
  assert.equal(buildModule(G, c, 'storage'), null);
  assert.ok(capOf(c).mats > cap.mats);
  for (let i = 0; i < MAX_LEVEL; i++) buildModule(G, c, 'turrets');
  assert.equal(levelOf(c, 'turrets'), MAX_LEVEL);
  assert.match(buildModule(G, c, 'turrets'), /top/);
});

test('outposts: Collect all fills the hold only as far as there is room; parts, credits and research all come', () => {
  const { G, sys, planet } = setup();
  const { colony: c } = found(G, sys, planet);
  buildModule(G, c, 'ore'); buildModule(G, c, 'lab'); buildModule(G, c, 'trade'); buildModule(G, c, 'factory');
  G.playTime += 7200; produce(c, G.playTime);
  const mats = storedMats(c), parts = c.store.items.length, cr0 = G.credits, rp0 = G.research.points;
  const cargo0 = Object.values(G.cargo).reduce((s, n) => s + n, 0);
  const got = collectAll(G, c, 30);
  assert.equal(got.n, 30, 'only what fits'); assert.equal(got.left, mats - 30);
  assert.equal(Object.values(G.cargo).reduce((s, n) => s + n, 0), cargo0 + 30);
  assert.equal(got.items, parts); assert.equal(c.store.items.length, 0);
  assert.ok(G.credits > cr0 && G.research.points > rp0);
  const again = collectAll(G, c, 1e6);
  assert.equal(again.left, 0); assert.equal(storedMats(c), 0);
});

test('outposts: a raid while you are away takes some stored goods by turret strength, and never destroys the outpost', () => {
  const { G, sys, planet } = setup();
  const { colony: c } = found(G, sys, planet);
  buildModule(G, c, 'ore'); buildModule(G, c, 'trade');
  G.playTime += 3 * 3600; produce(c, G.playTime);
  const before = storedMats(c);
  const res = resolveRaidAway(G, c);
  assert.equal(res.repelled, false, 'no turrets: never repelled');
  assert.ok(storedMats(c) < before && storedMats(c) > 0, 'some taken, not all');
  assert.equal(G.colonies.length, 1, 'still there');
  assert.ok(c.raid.at > G.playTime, 'the next raid is scheduled');
  // three turret levels: almost always driven off over many raids, and still never destroyed
  for (let i = 0; i < MAX_LEVEL; i++) buildModule(G, c, 'turrets');
  let repelled = 0;
  for (let i = 0; i < 40; i++) { G.playTime += 100; c.raid.at = G.playTime + i; if (resolveRaidAway(G, c).repelled) repelled++; }
  assert.ok(repelled >= 32, `turrets drive raiders off (${repelled}/40)`);
  assert.equal(G.colonies.length, 1);
});

test('outposts: the station in orbit has your colours, docks, cannot die, and carries 2 real guns per turret level', () => {
  const { G, sys, planet, w } = setup();
  const { colony: c } = found(G, sys, planet);
  let st = outpostBody(G, c, planet);
  assert.equal(st.kind, 'station'); assert.equal(st.stationKind, 'colony'); assert.equal(st.team, 'player');
  assert.ok(st.dockable && st.invuln && st.static);
  assert.equal(st.turrets.length, 0, 'no turrets until you build them');
  assert.ok(Math.hypot(st.x - planet.x, st.y - planet.y) > planet.r, 'beside the planet, not on its surface');
  buildModule(G, c, 'turrets'); buildModule(G, c, 'turrets');
  st = outpostBody(G, c, planet);
  assert.equal(st.turrets.length, MODULES.turrets.rate(2));
  // placed when you enter the system, after the system's own station
  const first = w.stations[0];
  placeOutposts(G, w);
  assert.equal(w.stations[0], first);
  assert.ok(w.stations.some(s => s.colony === c.id));
});

test('outposts: Use over a planet offers "Found an outpost" only when unlocked and not built yet', () => {
  const { G, w, gal, planet } = setup();
  const app = fakeApp(G, w, gal);
  app.P.x = planet.x; app.P.y = planet.y;
  assert.equal(planetInteract(app)?.kind, 'found');
  G.unlocked.colonies = false; assert.equal(planetInteract(app), null);
  G.unlocked.colonies = true; found(G, gal.systems[G.system], planet); assert.equal(planetInteract(app), null);
});

test('outposts: raids are warned 3 minutes ahead; away = settled on paper; here = raiders spawn, beat them for loot', () => {
  const { G, sys, planet, w, gal } = setup();
  const { colony: c } = found(G, sys, planet);
  buildModule(G, c, 'trade');
  // away (another system): warning, then settled on paper
  G.system = gal.systems.find(s => s.id !== c.system).id;
  const app = fakeApp(G, w, gal);
  G.playTime = c.raid.at - RAID_WARN + 1; app.colT = 0; colonyTick(app, 1);
  assert.ok(c.raid.warned); assert.ok(app.said.some(t => /Raiders heading for your outpost/.test(t)), 'warned');
  assert.match(app.hudRaid, /Raid on/);
  const at = c.raid.at;
  G.playTime = at + 1; app.colT = 0; colonyTick(app, 1);
  assert.ok(c.raid.at > at && !c.raid.warned, 'settled; next raid scheduled');
  assert.ok(app.said.some(t => /raided|held/.test(t)));
  // here: raiders come to the outpost
  G.system = c.system; placeOutposts(G, w);
  G.playTime = c.raid.at + 1; app.colT = 0; colonyTick(app, 1);
  assert.ok(c.raid.live, 'a live raid');
  const raiders = w.raiders.filter(s => s.raidOf === c.id);
  assert.ok(raiders.length >= 1 && raiders.every(s => s.team === 'hostile'));
  const cr0 = G.credits, pk0 = w.pickups.length;
  for (const s of raiders) destroy(w, s);
  app.colT = 0; colonyTick(app, 1);
  assert.ok(!c.raid.live && G.credits > cr0 && w.pickups.length > pk0, 'beaten: bonus credits and loot');
  assert.ok(app.said.some(t => /Raid beaten/.test(t)));
});
