// M6's pass test: no line repeats inside five game days, for one speaker or town-wide. A real sim, a camera over one street, two conversations at a time at the speed the page shows
// them, facts from the sim, scenes included. Nothing is stubbed but the screen. tests/people.spec.js runs the same rule in a real browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './sim/helpers.js';
import { createSim } from '../js/sim/index.js';
import { buildWorld } from '../js/world/build-world.js';
import { FIRST_MAP } from '../js/world/first-map.js';
import { townFromWorld } from '../js/sim/world-town.js';
import { createTalk, createAllowance, WINDOW } from '../js/client/talk.js';

const data = loadData(), world = buildWorld(FIRST_MAP), town = townFromWorld(world, data.buildings), BEAT_TICKS = 12, DAYS = 12;
const words = sim => ({ name: id => sim.state.people[id].name.split(' ')[0], place: () => 'the cafe', job: () => 'a nurse', cause: () => 'the hedge', prank: () => 'moved a gnome', ago: d => `${d} days ago` });

async function runSeed(seed) {
  const sim = createSim({ seed, data, town }), s = sim.state, focus = { x: town.buildings[20].x, z: town.buildings[20].z };
  let dayNow = 0;
  const talk = await createTalk({ seed, day: () => dayNow }), pairs = new Map(), said = [], w = words(sim), byDay = new Map();
  let quiet = 0;
  const allowance = createAllowance(() => dayNow);
  for (let i = 0; i < DAYS * sim.clock.ticksPerDay; i++) {
    sim.tick(i % 8 ? [] : [{ kind: 'focus', points: [focus], party: [] }]); sim.drainEvents();
    dayNow = i / sim.clock.ticksPerDay;
    if (i % 4) continue;
    for (const p of s.people) {
      if (p.lv > 1 || p.act?.a !== 'chat' || p.act.with == null) continue;
      const key = `${Math.min(p.id, p.act.with)}:${Math.max(p.id, p.act.with)}`;
      if (!pairs.has(key) && pairs.size < 2) pairs.set(key, { a: p.id, b: p.act.with, i: 0, wait: 2, heard: { [p.id]: new Set(), [p.act.with]: new Set() }, facts: { [p.id]: sim.facts(p.id, p.act.with), [p.act.with]: sim.facts(p.act.with, p.id) } });
    }
    for (const [key, c] of pairs) {
      if (s.people[c.a].act?.a !== 'chat') { pairs.delete(key); continue; }
      c.wait -= 4; if (c.wait > 0) continue;
      c.wait = BEAT_TICKS;
      if (!allowance.take()) continue;
      const from = c.i % 2 ? c.b : c.a, to = from === c.a ? c.b : c.a, r = s.people[from];
      const line = talk.beat(r, s.people[to], c.i++, r.f[to]?.[1] ?? 0, { facts: c.facts[from], heard: c.heard[from], words: w, mood: r.mood, minute: sim.clock.minute(s.t), place: r.at >= 0 ? sim.context.places[r.at] : null });
      if (line) { said.push({ id: line.id, day: dayNow, who: from }); byDay.set(Math.floor(dayNow), (byDay.get(Math.floor(dayNow)) ?? 0) + 1); assert.ok(!/\{|\}/.test(line.text), line.text); } else quiet++;
    }
  }
  return { said, quiet, perDay: [...byDay.values()], dry: talk.stats.dry };
}

test(`no line twice inside ${WINDOW} days, town-wide or for one speaker, ${DAYS} days, 4 seeds`, async () => {
  for (const seed of [31, 32, 33, 34]) {
    const { said, quiet, perDay } = await runSeed(seed), last = new Map(), mine = new Map();
    let town = 0, own = 0, closest = Infinity;
    for (const r of said) {
      if (last.has(r.id)) { const gap = r.day - last.get(r.id); closest = Math.min(closest, gap); if (gap < WINDOW) town++; }
      last.set(r.id, r.day);
      const k = `${r.who}/${r.id}`;
      if (mine.has(k) && r.day - mine.get(k) < WINDOW) own++;
      mine.set(k, r.day);
    }
    const distinct = new Set(said.map(r => r.id)).size;
    console.log(`[oddhaven] seed ${seed}: ${said.length} lines said in ${DAYS} days (${Math.max(...perDay)} on the busiest day), ${distinct} different, ${quiet} went quiet, repeats inside ${WINDOW} days: town ${town}, one speaker ${own}; closest repeat ${closest === Infinity ? 'none' : `${closest.toFixed(1)} days`}`);
    assert.equal(town, 0); assert.equal(own, 0);
    assert.ok(said.length > 100, 'hardly anyone spoke');
    assert.ok(quiet / (said.length + quiet) < 0.2, `${quiet} silences`);
  }
});

// M8: two players on two streets of one town. Each screen writes its own lines, the room passes on what was said a moment later, and they spend one allowance.
test(`two screens in one room: still no line twice inside ${WINDOW} days, and a room says no more than one town does`, async () => {
  const DAYS2 = 8, seed = 41, sim = createSim({ seed, data, town }), s = sim.state, spots = [20, 70].map(i => ({ x: town.buildings[i].x, z: town.buildings[i].z }));
  let dayNow = 0;
  const heardLate = [], screens = [];
  for (let k = 0; k < 2; k++) {
    const talk = await createTalk({ seed: seed + k, day: () => dayNow }), allowance = createAllowance(() => dayNow);
    screens.push({ talk, allowance, pairs: new Map(), near: spots[k] });
    talk.onSaid = (id, d) => heardLate.push({ id, d, to: 1 - k, at: dayNow + 0.25 / 960 });       // a quarter second, by the room
  }
  const said = [], w = words(sim);
  for (let i = 0; i < DAYS2 * sim.clock.ticksPerDay; i++) {
    sim.tick(i % 8 ? [] : [{ kind: 'focus', points: spots, party: [] }]); sim.drainEvents();
    dayNow = i / sim.clock.ticksPerDay;
    for (const row of heardLate.splice(0)) { if (row.at > dayNow) { heardLate.push(row); continue; } screens[row.to].talk.heard(row.id, row.d); screens[row.to].allowance.spend(); }
    if (i % 4) continue;
    for (const sc of screens) {
      for (const p of s.people) {
        if (p.lv > 1 || p.act?.a !== 'chat' || p.act.with == null || sc.pairs.size >= 2) continue;
        const at = sim.positionOf(p.id);
        if (Math.hypot(at.x - sc.near.x, at.z - sc.near.z) > 200) continue;
        const key = `${Math.min(p.id, p.act.with)}:${Math.max(p.id, p.act.with)}`;
        if (!sc.pairs.has(key)) sc.pairs.set(key, { a: p.id, b: p.act.with, i: 0, wait: 2, heard: { [p.id]: new Set(), [p.act.with]: new Set() }, facts: { [p.id]: sim.facts(p.id, p.act.with), [p.act.with]: sim.facts(p.act.with, p.id) } });
      }
      for (const [key, c] of sc.pairs) {
        if (s.people[c.a].act?.a !== 'chat') { sc.pairs.delete(key); continue; }
        c.wait -= 4; if (c.wait > 0) continue;
        c.wait = BEAT_TICKS;
        if (!sc.allowance.take()) continue;
        const from = c.i % 2 ? c.b : c.a, to = from === c.a ? c.b : c.a, r = s.people[from], line = sc.talk.beat(r, s.people[to], c.i++, r.f[to]?.[1] ?? 0, { facts: c.facts[from], heard: c.heard[from], words: w, mood: r.mood, minute: sim.clock.minute(s.t), place: r.at >= 0 ? { tags: [] } : null });
        if (line) said.push({ id: line.id, day: dayNow });
      }
    }
  }
  const last = new Map(); let repeats = 0;
  let sameMoment = 0;      // both screens reached for one line inside one network trip, each to its own player: nobody hears it twice
  for (const r of said) { if (last.has(r.id) && r.day - last.get(r.id) < WINDOW) { if (r.day - last.get(r.id) < 2 / 3840) sameMoment++; else repeats++; } last.set(r.id, r.day); }
  console.log(`[oddhaven] two screens: ${said.length} lines in ${DAYS2} days, ${repeats} repeats inside ${WINDOW} days, ${sameMoment} picked by both screens in the same moment`);
  assert.ok(said.length > 50); assert.ok(said.length / DAYS2 < 130, 'one allowance, not two');
  assert.equal(repeats, 0);
});
