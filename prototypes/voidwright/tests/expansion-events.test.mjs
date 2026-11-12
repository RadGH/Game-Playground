// Galaxy events (PLAN §E1 E10) + treasure systems (E4): fixed by the galaxy seed and the play clock, never at the
// start star, and the sim really reads them (loot luck in destroy(), rich rocks in sector fields, encounterTick).
// Run: node --test prototypes/voidwright/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, hitBlock } from '../js/sim/world.js';
import { generateGalaxy, populate } from '../js/sim/galaxy.js';
import { generateShip } from '../js/sim/shipgen.js';
import { streamSectors, sectorInfo } from '../js/sim/sectors.js';
import { resetIds } from '../js/sim/ship.js';
import { newGame, playerShip, sysMem } from '../js/sim/state.js';
import { activeEvents, eventsAt, eventMods, EVENT_KINDS, EVENT_WINDOW, upcomingEvents } from '../js/sim/events.js';
import { encounterTick } from '../js/sim/encounters.js';
import { RARITY_BY_ID } from '../js/data/types.js';

const gal = generateGalaxy(55);

test('events: the same galaxy and clock give the same events; the clock moves them on', () => {
  const g2 = generateGalaxy(55);
  for (const t of [0, 500, 1300, 5000, 20000]) assert.deepEqual(activeEvents(gal, t), activeEvents(g2, t));
  const ids = new Set(); for (let t = 0; t < EVENT_WINDOW * 40; t += 300) for (const e of activeEvents(gal, t)) ids.add(e.id);
  assert.ok(ids.size > 20, `${ids.size} different events over 40 windows`);
});

test('events: every kind happens, never at the start star, aliens and wars only past danger 1, timers count down', () => {
  const kinds = new Set();
  for (let t = 0; t < EVENT_WINDOW * 60; t += 200) for (const e of activeEvents(gal, t)) {
    kinds.add(e.kind);
    assert.ok(!e.systems.includes(gal.start), 'never at the start');
    if (e.kind !== 'goldrush') for (const id of e.systems) assert.ok(gal.systems[id].tier >= 2);
    if (e.kind === 'treasure') assert.equal(e.systems.length, 1, 'a treasure system is one star');
    assert.ok(e.start <= t && t < e.end);
  }
  for (const k of Object.keys(EVENT_KINDS)) assert.ok(kinds.has(k), k);
  for (const K of Object.values(EVENT_KINDS)) assert.ok(K.name && K.gives && K.color);
  // something is always about to happen or happening
  let any = 0; for (let t = 0; t < EVENT_WINDOW * 10; t += 120) if (activeEvents(gal, t).length || upcomingEvents(gal, t).length) any++;
  assert.ok(any > 80, `${any}/100 checks show an event or one coming`);
});

test('events: what each one changes (treasure is luck >= 0.5 so treasure uniques can drop)', () => {
  const find = kind => { for (let t = 0; t < EVENT_WINDOW * 60; t += 200) { const e = activeEvents(gal, t).find(x => x.kind === kind); if (e) return { e, t }; } return null; };
  const tr = find('treasure'); const m = eventMods(gal, tr.e.center, tr.t);
  assert.ok(m.luck >= 0.5 && m.tough > 1, JSON.stringify(m));
  const gr = find('goldrush'); assert.ok(eventMods(gal, gr.e.center, gr.t).rich >= 0.3);
  const inv = find('invasion'); assert.ok(eventMods(gal, inv.e.center, inv.t).bounty.aliens > 0);
  const pw = find('piratewar'); const pm = eventMods(gal, pw.e.center, pw.t); assert.ok(pm.spawn.pirates > 0 && pm.bounty.pirates > 0);
  const quiet = gal.start; assert.equal(eventMods(gal, quiet, tr.t).luck, 0);
  assert.ok(eventsAt(gal, tr.e.center, tr.t).some(e => e.kind === 'treasure'));
});

test('events: the sim reads them — encounterTick sets the world knobs, destroy() drops better loot, fields get richer', () => {
  // encounterTick copies this star's event numbers into the world
  let hit = null; for (let t = 0; t < EVENT_WINDOW * 60 && !hit; t += 200) { const e = activeEvents(gal, t).find(x => x.kind === 'treasure'); if (e) hit = { e, t }; }
  const sys = gal.systems[hit.e.center];
  const G = newGame({ seed: 55 }); G.system = sys.id; G.playTime = hit.t;
  const w = createWorld({ seed: 2, game: G }); populate(w, sys, sysMem(G, sys.id), {});
  const P = playerShip(G); P.x = -20000; P.y = 0; w.bodies.push(P); w.player = P;
  encounterTick(w, G, gal, 0.1);
  assert.ok(w.eventLuck >= 0.5, 'loot luck on'); assert.ok(w.eventRich > 0);
  // destroy() adds w.eventLuck to the loot roll: the same kills drop better parts with it on
  const avg = luck => {
    let sum = 0, n = 0;
    for (let k = 0; k < 40; k++) {
      resetIds(1000 + k);
      const ww = createWorld({ seed: 9, game: newGame({ seed: 1 }) }); ww.eventLuck = luck;
      const me = playerShip(ww.game); ww.bodies.push(me); ww.player = me;
      const e = generateShip({ cls: 'frigate', faction: 'redfang', tier: 3, seed: 50 + k }); e.x = 400; ww.bodies.push(e);
      hitBlock(ww, e, e.grid.blocks.find(b => b.def.core), 1e9, 'kinetic', 'l', me);
      step(ww, 1 / 60, { mx: 0, my: 0 });
      for (const p of ww.pickups) if (p.kind === 'item') { sum += RARITY_BY_ID[p.rarity].index; n++; }
    }
    return sum / Math.max(1, n);
  };
  const lo = avg(0), hi = avg(3);
  assert.ok(hi > lo + 0.5, `luck 3 avg rarity ${hi.toFixed(2)} vs ${lo.toFixed(2)}`);
  // sectors.js reads w.eventRich when it fills an asteroid field
  const rich = r => {
    const ww = createWorld({ seed: 4, game: newGame({ seed: 1 }) }); ww.system = sys; ww.stations = []; ww.belts = []; ww.eventRich = r;
    let info = null; for (let y = -9; y <= 9 && !info; y++) for (let x = -9; x <= 9 && !info; x++) { const i = sectorInfo(sys, x, y, ww); if (i?.kind === 'field') info = i; }
    for (let k = 0; k < 12; k++) streamSectors(ww, info.x, info.y);
    return ww.bodies.filter(b => b.kind === 'rock' && b.sector === info.key && b.rich).length;
  };
  assert.ok(rich(0.9) > rich(0) + 3, `rich rocks ${rich(0.9)} vs ${rich(0)}`);
});
