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
