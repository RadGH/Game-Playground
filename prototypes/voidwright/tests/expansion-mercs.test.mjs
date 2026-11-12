// Mercenaries (play-test #29, rulings E1 + E2): hiring, who can fly what (CPU / crew), wing slots by flagship class,
// wages and leaving, wingmen in space (escort brain, shot down → wrecked → repaired), repair rigs patching allies.
// Run: node --test prototypes/voidwright/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, playerShip } from '../js/sim/state.js';
import { buildPremade, generateShip } from '../js/sim/shipgen.js';
import { gridToJSON } from '../js/sim/grid.js';
import { recompute } from '../js/sim/ship.js';
import { createWorld, step, destroy, hitBlock } from '../js/sim/world.js';
import { generateGalaxy } from '../js/sim/galaxy.js';
import { CHAPTERS } from '../js/sim/quests.js';
import { rng } from '../js/core/math.js';
import {
  rollMerc, mercsForHire, hire, cannotHire, assign, cannotFly, wingSlots, payWages, WAGE_EVERY, WAGE_GRACE, flyingMercs,
  spawnWing, storeWing, wingTick, wingOf, repairShip, repairCost, syncMercs, hidOf, GRADES, TRAITS, MAX_ROSTER,
} from '../js/sim/mercs.js';

const rec = (id, extra = {}) => { const b = buildPremade(id); return { design: id, cls: b.cls, name: b.name, grid: gridToJSON(b.grid), crew: 0, ...extra }; };
const merc = (grade, trait = 'hunter') => {
  const r = rng(grade * 101); let m;
  for (let i = 0; i < 400; i++) { m = rollMerc(r, grade * 2, 'test' + grade + '.' + i); if (m.grade === grade) break; }
  assert.equal(m.grade, grade); m.trait = trait; return m;
};
function fakeApp(G) {
  const w = createWorld({ seed: 5, game: G });
  const P = playerShip(G); w.bodies.push(P); w.player = P;
  const said = [];
  return { G, w, P, toast: t => said.push(t), banner: (a, b) => said.push(a + ' ' + (b || '')), R: { forget() {} }, said, mode: 'fly' };
}

test('mercs: the hire board is fixed for the day, better and dearer further in (E2)', () => {
  const G = newGame({ seed: 11 }); const gal = generateGalaxy(11);
  const near = gal.systems.find(s => s.tier === 1), far = gal.systems.find(s => s.tier >= 8);
  const a = mercsForHire(G, near), b = mercsForHire(G, near);
  assert.deepEqual(a.map(m => m.id), b.map(m => m.id), 'same station, same 10 minutes: same faces');
  assert.ok(a.length >= 3);
  const avg = l => l.reduce((s, m) => s + m.grade, 0) / l.length;
  const farList = mercsForHire(G, far);
  assert.ok(avg(farList) > avg(a), 'better pilots at more dangerous stations');
  assert.ok(Math.min(...farList.map(m => m.fee)) > Math.max(...a.map(m => m.fee)) * 0.9, 'and they cost more');
  for (const m of [...a, ...farList]) {
    assert.ok(m.name && m.callsign && TRAITS[m.trait] && m.pilot.cpu > 0 && m.pilot.crew > 0 && m.gunnery > 0.8 && m.wage > 0);
    assert.ok(!/ember|veil|muster/i.test(m.name + m.callsign), 'no banned words in names');
  }
  G.playTime += WAGE_EVERY;
  assert.notDeepEqual(mercsForHire(G, near).map(m => m.id), a.map(m => m.id), 'new faces after 10 minutes');
});

test('mercs: hiring costs the fee; the roster has a limit', () => {
  const G = newGame({ seed: 3 }); G.credits = 1e7;
  const m = merc(1);
  assert.equal(hire(G, m), null);
  assert.equal(G.credits, 1e7 - m.fee);
  assert.equal(cannotHire(G, m), 'Already hired');
  for (let i = 0; i < MAX_ROSTER - 1; i++) assert.equal(hire(G, { ...merc(1), id: 'x' + i }), null);
  assert.match(cannotHire(G, { ...merc(1), id: 'y' }), /already have/);
  const poor = newGame({ seed: 4 }); poor.credits = 10;
  assert.match(cannotHire(poor, merc(2)), /Needs/);
});

test('mercs: piloting limits decide which hangar ships they can fly, with the reason on the row', () => {
  const G = newGame({ seed: 5 }); G.credits = 1e7;
  const small = merc(1), big = merc(2);
  hire(G, small); hire(G, big);
  const wasp = rec('wasp'), bastion = rec('bastion');
  G.hangar.push(wasp, bastion);
  const ms = G.mercs;
  assert.equal(cannotFly(G, ms[0], wasp), null, 'a corvette pilot flies a skiff');
  const why = cannotFly(G, ms[0], bastion);
  assert.match(why, /Needs \d+ (CPU|crew)/, 'a frigate is refused, and the row says why');
  assert.equal(cannotFly(G, ms[1], bastion), null, 'a frigate pilot flies the frigate');
  assert.equal(assign(G, ms[1].id, bastion), null);
  assert.match(cannotFly(G, ms[0], bastion), /flies it/, 'one ship, one pilot');
  assert.equal(cannotFly(G, ms[0], G.ship), 'That is your flagship');
  // quests count wingmen with a ship (ids are strings, so the first hangar slot counts too)
  assert.equal(assign(G, ms[0].id, wasp), null);
  assert.equal(CHAPTERS.find(c => c.id === 'merc').goal(G), 2);
  // grade table rises
  for (let g = 2; g < GRADES.length; g++) assert.ok(GRADES[g].cpu > GRADES[g - 1].cpu && GRADES[g].crew > GRADES[g - 1].crew);
});

test('mercs: wing slots follow the flagship class (E1: 1 / 2 / 3)', () => {
  const G = newGame({ seed: 6 });
  assert.equal(wingSlots(G), 1);
  G.ship.cls = 'corvette'; assert.equal(wingSlots(G), 1);
  G.ship.cls = 'frigate'; assert.equal(wingSlots(G), 2);
  G.ship.cls = 'destroyer'; assert.equal(wingSlots(G), 2);
  G.ship.cls = 'cruiser'; assert.equal(wingSlots(G), 3);
  G.ship.cls = 'dreadnought'; assert.equal(wingSlots(G), 3);
  // only that many fly
  G.ship.cls = 'skiff'; G.credits = 1e7;
  for (let i = 0; i < 3; i++) { const m = { ...merc(1), id: 'w' + i }; hire(G, m); const r = rec('wasp'); G.hangar.push(r); assign(G, m.id, r); }
  assert.equal(flyingMercs(G).length, 1);
  G.ship.cls = 'cruiser'; assert.equal(flyingMercs(G).length, 3);
});

test('mercs: wages every 10 minutes of play; unpaid mercs warn, then leave (ship stays)', () => {
  const G = newGame({ seed: 7 }); G.credits = 1e6;
  const m = merc(1); hire(G, m); const r = rec('wasp'); G.hangar.push(r); assign(G, m.id, r);
  const before = G.credits;
  G.playTime += WAGE_EVERY - 1; assert.equal(payWages(G).length, 0, 'nothing due yet');
  G.playTime += 2; const ev = payWages(G);
  assert.equal(ev[0].t, 'paid'); assert.equal(G.credits, before - m.wage);
  G.credits = 0; G.playTime += WAGE_EVERY;
  assert.equal(payWages(G)[0].t, 'warn', 'cannot pay: a warning first');
  assert.equal(G.mercs.length, 1);
  G.playTime += WAGE_GRACE - 5; assert.equal(payWages(G).length, 0, 'still in the grace');
  G.credits = m.wage; G.playTime += 2; assert.equal(payWages(G)[0].t, 'paid', 'paying in time keeps them');
  G.credits = 0; G.playTime += WAGE_EVERY; payWages(G); G.playTime += WAGE_GRACE + 1;
  const left = payWages(G);
  assert.equal(left[0].t, 'left'); assert.equal(G.mercs.length, 0);
  assert.ok(G.hangar.includes(r), 'their ship stays in your hangar');
});

test('mercs: wingmen launch beside you, follow, and fight what attacks you', () => {
  const G = newGame({ seed: 8 }); G.credits = 1e6; G.unlocked.mercs = true;
  const m = merc(1, 'hunter'); hire(G, m); const r = rec('wasp'); G.hangar.push(r); assign(G, m.id, r);
  const app = fakeApp(G);
  const [s] = spawnWing(app);
  assert.ok(s && s.wing && s.team === 'player' && s !== app.w.player, 'a wingman: player team, never the player');
  assert.ok(Math.hypot(s.x - app.P.x, s.y - app.P.y) < 600, 'launches beside you');
  assert.equal(spawnWing(app).length, 1, 'spawning again keeps the same wingman');
  // fly away: the wingman follows
  for (let i = 0; i < 360; i++) { step(app.w, 1 / 60, { mx: 1, my: 0, ax: app.P.x + 100, ay: app.P.y }); wingTick(app, 1 / 60); }
  assert.ok(Math.hypot(s.x - app.P.x, s.y - app.P.y) < 900, `keeps up (${Math.round(Math.hypot(s.x - app.P.x, s.y - app.P.y))})`);
  // an enemy shoots you: the wingman goes for it
  const e = generateShip({ cls: 'skiff', faction: 'redfang', tier: 1, seed: 4 });
  e.x = app.P.x + 500; e.y = app.P.y + 200; app.w.bodies.push(e);
  hitBlock(app.w, app.P, app.P.grid.blocks.find(b => b.alive), 1, 'kinetic', 's', e);
  for (let i = 0; i < 120; i++) { step(app.w, 1 / 60, { mx: 0, my: 0, ax: app.P.x, ay: app.P.y }); wingTick(app, 1 / 60); }
  assert.equal(s.ai.target, e, 'the wingman targets what hit you');
});

test('mercs: a wingman shot down ejects; the ship is wrecked, drops no loot, and is repaired for credits', () => {
  const G = newGame({ seed: 9 }); G.credits = 1e6;
  const m = merc(1); hire(G, m); const r = rec('wasp'); G.hangar.push(r); assign(G, m.id, r);
  const app = fakeApp(G);
  const [s] = spawnWing(app);
  const pick0 = app.w.pickups.length;
  destroy(app.w, s);
  assert.equal(app.w.pickups.length, pick0, 'your own wingman drops no loot');
  wingTick(app, 0.6);
  assert.equal(r.wrecked, true); assert.equal(G.mercs[0].down, true);
  assert.ok(G.mercs.length === 1, 'the merc never dies');
  assert.equal(flyingMercs(G).length, 0);
  assert.equal(wingOf(app.w).length, 0);
  assert.match(cannotFly(G, { ...G.mercs[0], id: 'other' }, r), /Wrecked/);
  const cost = repairCost(r); assert.ok(cost > 0);
  const before = G.credits;
  assert.equal(repairShip(G, r), null);
  assert.equal(G.credits, before - cost); assert.equal(r.wrecked, false); assert.equal(G.mercs[0].down, false);
  assert.equal(spawnWing(app).length, 1, 'back in the air');
});

test('mercs: wingman damage is stored back into the hangar; shipyard swaps keep links honest', () => {
  const G = newGame({ seed: 10 }); G.credits = 1e6;
  const m = merc(1); hire(G, m); const r = rec('wasp'); G.hangar.push(r); assign(G, m.id, r);
  const app = fakeApp(G);
  const [s] = spawnWing(app);
  const b = s.grid.blocks.find(x => x.alive && !x.def.core); b.hp = 1;
  storeWing(app);
  assert.ok(r.grid.b.some(x => x[4] === 1), 'the dented block is in the record');
  // you take the merc's ship as your flagship at a shipyard
  hidOf(r); const old = G.ship; G.ship = r; G.hangar[0] = old;
  const notes = syncMercs(G);
  assert.equal(G.mercs[0].ship, null); assert.equal(notes.length, 1);
});

test('mercs: repair rigs patch allies nearby out of combat; trait bonuses reach the ship', () => {
  const G = newGame({ seed: 12 }); G.credits = 1e6;
  const m = merc(1, 'shields'); hire(G, m); const r = rec('hornet'); G.hangar.push(r); assign(G, m.id, r);
  // fit a repair rig to the player (one of the Sparrow's cargo bays becomes a rig)
  const cargo = G.ship.grid.b.find(x => x[0] === 'cargo'); cargo[0] = 'repair_bay'; cargo[4] = 1e9;
  const app = fakeApp(G);
  const P = app.P;
  assert.ok(P.grid.blocks.some(b => b.alive && b.id === 'repair_bay'));
  const [s] = spawnWing(app);
  assert.ok(s.bonus.shield > 1.3, 'Shield tech: +35% shields');
  s.x = P.x + 200; s.y = P.y;
  for (const b of s.grid.blocks) if (b.alive) b.hp = b.maxHp * 0.5;
  recompute(s);
  const hp0 = s.grid.blocks.reduce((t, b) => t + (b.alive ? b.hp : 0), 0);
  app.w.t = 50; P.lastHit = -99; s.lastHit = -99;
  for (let i = 0; i < 180; i++) step(app.w, 1 / 60, { mx: 0, my: 0, ax: P.x, ay: P.y });
  const hp1 = s.grid.blocks.reduce((t, b) => t + (b.alive ? b.hp : 0), 0);
  assert.ok(hp1 > hp0 + 50, `the rig patched the wingman (${Math.round(hp0)} → ${Math.round(hp1)})`);
});

test('mercs: some stations run a Mercenaries board (every den, about half the trade stations)', () => {
  const gal = generateGalaxy(77);
  const trade = gal.systems.filter(s => s.station === 'trade');
  const withM = trade.filter(s => s.shops.includes('mercs'));
  assert.ok(withM.length >= 2 && withM.length < trade.length, `${withM.length} of ${trade.length}`);
  for (const s of gal.systems.filter(s => s.station === 'pirate')) assert.ok(s.shops.includes('mercs'));
});

