// Knockabout sim: CPU fighters. They have to actually play: knock people down, drag + throw them out,
// escape grabs, and not wander into hazards on their own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { quickMatch, F, place, run, drain } from './sim-helpers.js';

test('a bot grabs a dummy and gets it out of the ring (credited)', () => {
  const m = quickMatch({ players: [{ pid: 1, cpu: true, level: 'hard' }, { pid: 2 }], roundTime: 80 });
  const seen = new Set();
  let out = null;
  for (let i = 0; i < 60 * 60 && !out; i++) {
    run(m, 1);
    for (const e of drain(m)) { seen.add(e.e); if (e.e === 'out' && e.pid === 2) out = e; }
  }
  assert.ok(out, 'the dummy went out within a minute');
  assert.equal(out.by, 1, 'credited to the bot');
  assert.ok(seen.has('grab'), 'bot grabbed');
  assert.ok(seen.has('throw') || seen.has('down'), 'bot threw or knocked the dummy down');
});

test('a grabbed bot struggles free', () => {
  const m = quickMatch({ players: [{ pid: 1 }, { pid: 2, cpu: true, level: 'hard' }] });
  place(m, 1, 0, 0, Math.PI / 2); place(m, 2, 0.95, 0, -Math.PI / 2);
  run(m, 10);
  run(m, 25, { 1: { grabL: true, grabR: true } });
  assert.ok(F(m, 1).snapshot().grip.includes('f:2'), 'holding the bot');
  let freed = false;
  for (let i = 0; i < 60 * 4 && !freed; i++) { run(m, 1, { 1: { grabL: true, grabR: true } }); freed = F(m, 2).gripsOnMe === 0; }
  assert.ok(freed, 'the bot broke free');
});

test('bots keep themselves alive on hazard floors (no enemies to chase)', () => {
  for (const arena of ['spike-floor', 'saw-pit', 'furnace']) {
    // one bot alone plus a far-away dummy held out of reach: the bot only has to survive the arena
    const m = quickMatch({ arena, players: [{ pid: 1, cpu: true, level: 'hard' }, { pid: 2 }], roundTime: 120 });
    F(m, 2).removeFromWorld(); // the dummy is not in the world; the round cannot end on it
    m.fighters.find((f) => f.pid === 2).alive = true;
    let alive = 0;
    for (let i = 0; i < 60 * 30; i++) { run(m, 1); if (F(m, 1).alive) alive++; }
    assert.ok(alive >= 60 * 30 - 1, `${arena}: bot survived 30 s alone (${(alive / 60).toFixed(1)} s)`);
  }
});

test('difficulty matters: hard bots beat easy bots more often than not', () => {
  let hardWins = 0, games = 0, landed = 0;
  for (let s = 0; s < 6; s++) {
    const m = quickMatch({ seed: 50 + s, players: [{ pid: 1, cpu: true, level: 'hard' }, { pid: 2, cpu: true, level: 'easy' }], rounds: 1, roundTime: 60 });
    for (let i = 0; i < 60 * 95 && !m.over; i++) { m.step(1 / 60); for (const e of m.events.splice(0)) if (e.e === 'punch' && e.hit != null) landed++; }
    if (!m.over) continue;
    games++;
    if (m.result && m.result().order[0][0] === 1 && m.result().order[0].length === 1) hardWins++;
  }
  assert.ok(games >= 4, 'games finished');
  assert.ok(hardWins / games > 0.5, `hard won ${hardWins}/${games}`);
  assert.ok(landed > 20, `bots land punches (${landed})`);
});
