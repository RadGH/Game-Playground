// Play-test 2026-11-12 (owner reports #43-#65, helper C): job markers follow the job's stage, a delivered tow is
// pulled into the station, scanned asteroid labels come from the rock's real cells, insurance at every station.
// Run: node --test prototypes/voidwright/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, fireHarpoon } from '../js/sim/world.js';
import { generateGalaxy, makeRock } from '../js/sim/galaxy.js';
import { buildPremade, generateStation } from '../js/sim/shipgen.js';
import { newGame } from '../js/sim/state.js';
import { killBlock } from '../js/sim/grid.js';
import { rockOre, scanPulse, scanLabel, ORE_NODE_MIN } from '../js/sim/scan.js';
import { spawnEncounter } from '../js/sim/encounters.js';
import { MISSION_WINDOW, boardOf, boardOffers, acceptMission, missionTarget, missionMarks, missionTick, TRACTOR_TIME } from '../js/sim/missions.js';
import { UNLOCK_NAMES, CHAPTERS } from '../js/sim/quests.js';

const gal = generateGalaxy(31);
const sys = gal.systems.find(s => s.station === 'trade' && s.tier >= 3) || gal.systems[gal.start];
const station = () => { const st = generateStation({ seed: 5, size: 48, faction: 'guild', kind: 'trade', tier: sys.tier }); st.x = 0; st.y = 0; st.static = true; st.dockable = true; st.team = 'friendly'; st.name = 'Test Station'; return st; };
const board = boardOf(sys, Object.assign(station(), { x: 0, y: 0 }));
function offerOf(G, kind, pred = () => true) {
  for (let k = 0; k < 80; k++) { const o = boardOffers(G, gal, board, k * MISSION_WINDOW + 5).find(m => m.kind === kind && pred(m)); if (o) return o; }
  throw new Error('no ' + kind);
}
function world(G) {
  const st = station();
  const w = createWorld({ seed: 3, game: G }); w.system = sys; w.tier = sys.tier; w.stations = [st]; w.bodies.push(st);
  const P = buildPremade('mule'); P.team = 'player'; P.x = 9000; P.y = 9000; w.bodies.push(P); w.player = P;
  return { w, st, P };
}

// ------------------------------------------------------------------ #50 scan labels
test('#50 a scanned rock says what its cells really hold, and follows it as it is mined out', () => {
  let typed = 0;
  for (let i = 0; i < 200; i++) {
    const rock = makeRock(5000 + i, 2 + (i % 7), 1 + (i % 6));
    const real = rockOre(rock);
    assert.equal(rock.oreType, real.type, 'the type it was born with is what its cells hold');
    if (real.type === 'rock' || real.type === 'mixed') continue;
    typed++;
    assert.ok(real.cells[real.type] >= ORE_NODE_MIN, `${rock.name}: ${real.cells[real.type]} ore cells is not a decent node`);
    assert.match(rock.name, new RegExp(scanLabel(rock).label));
  }
  assert.ok(typed > 50, `typed rocks: ${typed}`);
  // mine every ore cell out: the label falls back to plain rock
  const rock = Array.from({ length: 50 }, (_, i) => makeRock(77 + i, 6, 3)).find(r => rockOre(r).type !== 'rock' && rockOre(r).type !== 'mixed');
  const ore = rockOre(rock).type;
  assert.equal(scanLabel(rock).label === 'Rock', false);
  for (const b of rock.grid.blocks) if (b.def.ore) killBlock(rock.grid, b);
  assert.equal(rockOre(rock).type, 'rock', `${ore} rock with its ore mined out`);
  assert.equal(scanLabel(rock).label, 'Rock');
});

test('#50 a rock with only a stray ore cell or two scans as plain rock', () => {
  const rock = makeRock(9, 6, 3, { type: 'rock' });
  const cells = rock.grid.blocks.filter(b => b.alive);
  // two stray ferrite cells: not a node
  for (const b of cells.slice(0, 2)) { b.def = { ...b.def, ore: 'ferrite' }; }
  rock.grid.version++;
  assert.equal(rockOre(rock).type, 'rock');
  const w = createWorld({ seed: 1 }); w.bodies.push(rock); rock.x = 0; rock.y = 0;
  const P = buildPremade('mule'); P.x = 100; P.y = 0; w.bodies.push(P); w.player = P;
  const res = scanPulse(w, P);
  assert.equal(res.found.find(f => f.body === rock)?.type, 'rock');
});

// ------------------------------------------------------------------ #43/#46 job markers follow the stage
test('#43/#46 a tow job points at the target, then (once harpooned) at the station that wants it', () => {
  const G = newGame({ seed: 31 }); G.system = sys.id;
  const m = offerOf(G, 'recovery'); m.system = sys.id;
  assert.equal(acceptMission(G, m), null);
  const { w, st } = world(G);
  // before the world spawns it: the marker spot
  const live = G.missions.active[0];
  let tg = missionTarget(live, w, sys.id);
  assert.equal(tg.stage, 'find'); assert.equal(tg.label, 'Tow target');
  missionTick(w, G, 0.1);
  const body = w.missions[live.id].body;
  body.x += 300;   // it drifts: the marker follows the body
  tg = missionTarget(live, w, sys.id);
  assert.equal(tg.x, body.x); assert.equal(tg.body, body);
  body.harpooned = true;
  tg = missionTarget(live, w, sys.id);
  assert.equal(tg.stage, 'tow'); assert.equal(tg.x, live.dest.x); assert.match(tg.label, /^Tow to /);
  assert.equal(tg.body, st, 'the destination is the board\'s station');
  // every job with a place shows; another system shows nothing
  assert.equal(missionMarks(G, w, sys.id).length, 1);
  assert.equal(missionMarks(G, w, sys.id + 1).length, 0);
});

test('#43 every job kind with a place gets a marker; delivery and hand-over point at the right board', () => {
  const G = newGame({ seed: 31 }); G.system = sys.id; G.drive = 9;   // reaches every star, so deliveries can go one jump away
  const { w } = world(G);
  const clear = offerOf(G, 'clear'); assert.equal(missionTarget(clear, w, sys.id).x, clear.site.x);
  const esc = offerOf(G, 'escort'); const e0 = missionTarget(esc, w, sys.id);
  assert.equal(e0.stage, 'meet'); assert.equal(e0.x, esc.from.x);
  const del = offerOf(G, 'delivery', m => m.to.system === sys.id);
  const d0 = missionTarget(del, w, sys.id); assert.equal(d0.stage, 'deliver'); assert.equal(d0.body, w.stations[0]);
  const delAway = offerOf(G, 'delivery', m => m.to.system !== sys.id);
  assert.equal(missionTarget(delAway, w, sys.id), null, 'a delivery to another star has no marker here');
  const acq = offerOf(G, 'acquire'); const a0 = missionTarget(acq, w, sys.id);
  assert.equal(a0.stage, 'deliver'); assert.equal(a0.body, w.stations[0]);
  // a job from a friendly outpost hands over at that outpost, not the station
  const out = spawnEncounter(w, 'outpost', 6000, 0, { seed: 4, faction: 'guild', type: 'depot' });
  const ob = out.ships[0];
  const acq2 = { ...acq, board: { ...acq.board, id: ob.outpost.board, name: ob.name } };
  assert.equal(missionTarget(acq2, w, sys.id).body, ob);
});

// ------------------------------------------------------------------ #48 tractor beam
test('#48 a delivered tow is pulled into the station and disappears', () => {
  const G = newGame({ seed: 31 }); G.system = sys.id;
  const m = offerOf(G, 'recovery'); m.system = sys.id;
  const st = station(); m.dest = { x: st.x, y: st.y, r: st.r, name: st.name };
  m.target.x = st.x + st.r + 1300; m.target.y = 0;
  assert.equal(acceptMission(G, m), null);
  const { w, P } = world(G);
  missionTick(w, G, 0.1);
  const body = w.missions[m.id].body;
  P.x = body.x + body.r + 180; P.y = body.y; P.a = Math.PI;
  for (let i = 0; i < 20; i++) step(w, 1 / 60, { mx: 0, my: 0, ax: body.x, ay: body.y });
  assert.equal(fireHarpoon(w, P), 'fired');
  for (let i = 0; i < 60 && !P.tether; i++) step(w, 1 / 60, { mx: 0, my: 0, ax: body.x, ay: body.y });
  assert.ok(P.tether, 'hooked');
  body.x = st.x + st.r + 300; body.y = 0;   // dragged home
  assert.equal(missionTick(w, G, 0.1).length, 1, 'job done');
  assert.ok(!P.tether, 'the harpoon lets go');
  assert.equal(w.tractors.length, 1);
  const d0 = Math.hypot(body.x - st.x, body.y - st.y);
  for (let i = 0; i < 10; i++) missionTick(w, G, 0.1);
  assert.ok(Math.hypot(body.x - st.x, body.y - st.y) < d0, 'pulled toward the station');
  assert.ok(body.shrink < 1, 'shrinking');
  for (let t = 0; t < TRACTOR_TIME + 0.5; t += 0.1) missionTick(w, G, 0.1);
  assert.ok(body.dead, 'gone into the station');
  assert.equal(w.tractors.length, 0);
});

// ------------------------------------------------------------------ #65 insurance everywhere, #64 no claims
test('#65 every station and friendly outpost sells insurance', () => {
  for (const seed of [1, 31, 77]) for (const s of generateGalaxy(seed).systems) if (s.station === 'trade' || s.station === 'pirate') assert.ok(s.shops.includes('insurance'), `${s.name} (${s.station})`);
  const w = createWorld({ seed: 2 }); w.system = sys; w.tier = sys.tier;
  for (const type of ['depot', 'mercs', 'scrap', 'research']) assert.ok(spawnEncounter(w, 'outpost', 0, 0, { seed: 3, faction: 'guild', type }).ships[0].services.includes('insurance'), type);
  // and it opens with the first dock, not late in the quest line
  assert.ok(CHAPTERS.find(c => c.id === 'dock').unlock.includes('insurance'));
});

test('#64 mining claims are gone from what the player sees', () => {
  assert.ok(!Object.values(UNLOCK_NAMES).some(n => /claim/i.test(n)));
});
