// Missions (PLAN §E1 E8): boards generate the same jobs for the same save and window, refresh each window, cap at
// three, persist in the save, and finish — including a real harpoon tow into a station's reach.
// Run: node --test prototypes/voidwright/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, fireHarpoon } from '../js/sim/world.js';
import { generateGalaxy } from '../js/sim/galaxy.js';
import { buildPremade, generateStation } from '../js/sim/shipgen.js';
import { newGame } from '../js/sim/state.js';
import { checkQuests, CHAPTERS } from '../js/sim/quests.js';
import { BLOCKS } from '../js/data/blocks.js';
import { makeItem } from '../js/sim/loot.js';
import { GOODS } from '../js/sim/economy.js';
import { rng } from '../js/core/math.js';
import { MISSION_WINDOW, MAX_ACTIVE, missionState, boardOf, boardOffers, acceptMission, abandonMission, progressOf, handInBlock, handIn, missionTick } from '../js/sim/missions.js';

const gal = generateGalaxy(31);
const sys = gal.systems.find(s => s.station === 'trade' && s.tier >= 3) || gal.systems[gal.start];
const station = () => { const st = generateStation({ seed: 5, size: 48, faction: 'guild', kind: 'trade', tier: sys.tier }); st.x = 0; st.y = 0; st.static = true; st.name = 'Test Station'; return st; };
const board = boardOf(sys, Object.assign(station(), { x: 2000, y: 0 }));
/** The first offer of a kind on this board, looking through the windows. */
function offerOf(G, kind) {
  for (let k = 0; k < 60; k++) { const o = boardOffers(G, gal, board, k * MISSION_WINDOW + 5).find(m => m.kind === kind); if (o) return o; }
  throw new Error('no ' + kind);
}

test('missions: a board is the same for the same save and window, and changes the next window', () => {
  const G = newGame({ seed: 31 });
  const a = boardOffers(G, gal, board, 100), b = boardOffers(newGame({ seed: 31 }), generateGalaxy(31), board, 200);
  assert.deepEqual(a.map(m => [m.id, m.title, m.reward.cr]), b.map(m => [m.id, m.title, m.reward.cr]));
  const c = boardOffers(G, gal, board, MISSION_WINDOW + 100);
  assert.notDeepEqual(a.map(m => m.id), c.map(m => m.id));
  assert.equal(a.length, 4); assert.equal(new Set(a.map(m => m.kind)).size, 4, 'never two of a kind on one board');
  for (const m of a) { assert.ok(m.reward.cr > 0, m.title); assert.ok(!/undefined|NaN|\[object/.test(m.title + m.text), m.title + m.text); }
});

test('missions: every kind can be offered, and pay grows with danger', () => {
  const G = newGame({ seed: 31 });
  for (const k of ['recovery', 'delivery', 'clear', 'escort', 'survey', 'acquire']) assert.ok(offerOf(G, k));
  const lo = gal.systems.find(s => s.tier === 1), hi = gal.systems.find(s => s.tier >= 6);
  const pay = s => { let t = 0; for (let k = 0; k < 20; k++) for (const m of boardOffers(G, gal, { ...board, id: 'X', system: s.id, seed: 77 }, k * MISSION_WINDOW)) if (m.kind === 'clear') t += m.reward.cr; return t; };
  assert.ok(pay(hi) > pay(lo) * 2, `${pay(hi)} vs ${pay(lo)}`);
});

test('missions: at most three at once, a taken job leaves the board, and the save keeps them', () => {
  const G = newGame({ seed: 31 });
  const offers = boardOffers(G, gal, board, 10);
  for (let i = 0; i < MAX_ACTIVE; i++) assert.equal(acceptMission(G, offers[i]), null);
  assert.match(acceptMission(G, offers[3]), /already have 3/);
  assert.ok(!boardOffers(G, gal, board, 10).some(m => m.id === offers[0].id), 'taken job is gone from the board');
  const back = JSON.parse(JSON.stringify(G));
  assert.equal(missionState(back).active.length, MAX_ACTIVE);
  assert.deepEqual(back.missions.active.map(m => m.id), offers.slice(0, 3).map(m => m.id));
  abandonMission(G, G.missions.active[0]); assert.equal(G.missions.active.length, 2);
  assert.ok(!boardOffers(G, gal, board, 10).some(m => m.id === offers[0].id), 'a dropped job does not come straight back');
});

test('missions: a harpoon recovery finishes when the towed body reaches the station', () => {
  const G = newGame({ seed: 31 }); G.system = sys.id;
  const m = offerOf(G, 'recovery');
  const st = station();
  m.dest = { x: st.x, y: st.y, r: st.r, name: st.name };
  m.target.x = st.x + st.r + 1300; m.target.y = 0; m.system = sys.id;
  assert.equal(acceptMission(G, m), null);
  const w = createWorld({ seed: 3, game: G }); w.system = sys; w.tier = sys.tier; w.stations = [st]; w.bodies.push(st);
  const P = buildPremade('mule'); P.team = 'player'; w.bodies.push(P); w.player = P;
  missionTick(w, G, 0.1);
  const body = w.missions[m.id].body; assert.ok(body && !body.dead, 'tow target spawned at the marker');
  assert.ok(w.poi.some(p => p.body === body), 'and marked');
  P.x = body.x + body.r + 180; P.y = body.y; P.a = Math.PI;   // nose (and harpoon arc) toward the target
  for (let i = 0; i < 20; i++) step(w, 1 / 60, { mx: 0, my: 0, ax: body.x, ay: body.y });
  assert.equal(fireHarpoon(w, P), 'fired');
  for (let i = 0; i < 60 && !P.tether; i++) step(w, 1 / 60, { mx: 0, my: 0, ax: body.x, ay: body.y });
  assert.ok(P.tether && P.tether.b === body, 'hooked the target');
  const cr0 = G.credits;
  let done = false;
  for (let i = 0; i < 60 * 40 && !done; i++) {
    // fly toward the station, dragging the target behind
    step(w, 1 / 60, { mx: -1, my: (st.y - P.y) / 2000, ax: body.x, ay: body.y });
    if (i % 6 === 0) done = missionTick(w, G, 0.1).length > 0;
  }
  assert.ok(done, `towed in (target ${Math.round(body.x)}, station r ${Math.round(st.r)})`);
  assert.equal(G.missions.active.length, 0);
  assert.equal(G.missions.done, 1); assert.equal(G.stats.missions, 1);
  assert.equal(G.credits, cr0 + m.reward.cr);
});

test('missions: the "Odd jobs" goal counts finished missions', () => {
  const G = newGame({ seed: 2 });
  const i = CHAPTERS.findIndex(c => c.id === 'mission');
  G.quest.done = CHAPTERS.slice(0, i).map(c => c.id); G.quest.chapter = i;
  checkQuests(G); assert.equal(G.quest.chapter, i);
  G.stats.missions = 1; checkQuests(G); assert.ok(G.quest.done.includes('mission'));
});

test('missions: delivery and acquisition are handed over at the right board only', () => {
  const G = newGame({ seed: 31 });
  const d = offerOf(G, 'delivery'); acceptMission(G, d);
  const live = G.missions.active[0];
  assert.match(handInBlock(G, live, 'nowhere'), /Deliver at/);
  const isMat = !!GOODS[d.good]?.mat;
  (isMat ? G.cargo : (G.goods ||= {}))[d.good] = d.need;
  assert.equal(progressOf(G, live).have, d.need);
  assert.equal(handInBlock(G, live, d.to.id), null);
  const cr = G.credits; handIn(G, live);
  assert.equal(G.credits, cr + d.reward.cr); assert.equal(G.stats.missions, 1);
  assert.ok(!(isMat ? G.cargo : G.goods)[d.good], 'the goods were handed over');
  // a part request takes the worst matching part and leaves the rest
  let a; for (let k = 0; k < 200; k++) { a = boardOffers(G, gal, board, k * MISSION_WINDOW).find(m => m.kind === 'acquire' && m.want.cat); if (a) break; }
  acceptMission(G, a); const la = G.missions.active.find(m => m.id === a.id);
  assert.match(handInBlock(G, la, board.id), /None/);
  const block = Object.values(BLOCKS).find(b => b.cat === a.want.cat && b.module && !b.race);
  const r = rng(9);
  G.parts.push(makeItem(r, block.id, 'common'), makeItem(r, block.id, 'legendary'), makeItem(r, block.id, a.want.rarity));
  assert.equal(handInBlock(G, la, board.id), null);
  handIn(G, la);
  assert.ok(G.parts.some(p => p.rarity === 'legendary'), 'the best part is kept');
  assert.ok(G.parts.some(p => p.rarity === 'common'), 'parts that do not qualify are kept');
});
