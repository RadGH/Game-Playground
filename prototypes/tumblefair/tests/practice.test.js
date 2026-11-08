// Expansion 1 M3 "Learn by doing": every minigame can be practised in the intro. The phone builds a solo copy of the
// game's own rules (js/shared/practice-rules.js — the same function js/client/practice.js calls) and runs it locally.
// Here every game is built that way and played to its end with the game's computer player standing in for the person
// (or a wandering stick / random taps where a game has none), so a practice copy that throws is caught before a phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../js/games/index.js';
import { practiceInstance, PRACTICE_DIFFICULTY } from '../js/shared/practice-rules.js';
import { createCpuDriver, hasCpu } from '../js/sim/cpu.js';
import { DT } from '../js/shared/arena.js';
import { makeRng } from '../js/shared/rng.js';

const ME = 7;
function practise(id, seed) {
  const def = GAMES[id], meta = def.meta, arena = meta.kind === 'arena';
  const inst = practiceInstance(def, { me: ME, seat: 2, name: 'Tester', seed });
  JSON.stringify(inst.init());                                        // the phone hands init() to the view as is
  const driver = hasCpu(id) ? createCpuDriver({ id, inst, players: [{ pid: ME, seat: 2, name: 'Tester' }], cpus: new Map([[ME, 'normal']]), seed, difficulty: PRACTICE_DIFFICULTY }) : null;
  const rng = makeRng(seed), steps = Math.ceil((meta.seconds + 1) / DT);
  let k = 0, mx = 0, mz = 0;
  for (; k < steps && !inst.over; k++) {
    const inp = driver?.before(k * DT * 1000).get(ME);
    if (arena) {
      if (!driver && k % 20 === 0) { mx = rng() * 2 - 1; mz = rng() * 2 - 1; }
      inst.input(ME, inp || { mx, mz, b: driver ? 0 : (rng() < 0.1 ? 1 : 0) | (rng() < 0.05 ? 2 : 0) });
    }
    inst.step(DT);
    const ev = inst.events ? inst.events.splice(0) : [];
    const g = inst.state(); JSON.stringify(g);
    if (inst.priv) JSON.stringify(inst.priv(ME));
    driver?.after(g, ev);
  }
  const res = inst.result();
  return { res, steps: k, cpu: !!driver };
}

test('every minigame builds a solo practice copy and plays it to the end without an error', () => {
  const fails = [];
  for (const id of Object.keys(GAMES)) {
    try {
      const { res } = practise(id, 11);
      const all = res.order.flat();
      assert.deepEqual(all, [ME], `${id}: the practice copy holds only the player (the rival is the game's own)`);
    } catch (e) { fails.push(`${id}: ${String(e?.message || e).slice(0, 160)}`); }
  }
  assert.deepEqual(fails, [], fails.join('\n'));
});

test('the practice copy is the gentle version, with the game\'s own rival', () => {
  assert.equal(PRACTICE_DIFFICULTY, 'easy');
  let seen = null;
  practiceInstance({ create: c => { seen = c; return {}; } }, { me: 3, seat: 1, name: 'A', season: 'winter', seed: 5 });
  assert.equal(seen.difficulty, 'easy'); assert.equal(seen.rivals, true); assert.equal(seen.teams, false); assert.equal(seen.season, 'winter');
  assert.deepEqual(seen.players, [{ pid: 3, seat: 1, name: 'A' }]);
  assert.equal(typeof seen.rng, 'function');
});

test('a practice copy is the same game every time for the same seed (it is the real rules, seeded)', () => {
  for (const id of ['paint-panic', 'trapdoor-treasury', 'pin-the-tail']) {
    if (!GAMES[id]) continue;
    assert.deepEqual(practise(id, 21).res, practise(id, 21).res, id);
  }
});
