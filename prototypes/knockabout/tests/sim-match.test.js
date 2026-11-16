// Knockabout sim: the match contract — modes end with a valid result, every arena loads and finishes,
// the snapshot is small and JSON-safe, the same seed gives the same match, and it is fast enough.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, ARENAS, MODES } from '../js/sim/match.js';
import { DT } from './sim-helpers.js';

function playOut(m, maxSecs) {
  let steps = 0;
  while (!m.over && steps < maxSecs * 60) { m.step(DT); steps++; }
  return steps / 60;
}
function assertResult(m, players) {
  assert.equal(m.over, true, 'match finished');
  const r = m.result();
  const flat = r.order.flat();
  assert.deepEqual(flat.slice().sort((a, b) => a - b), players.map((p) => p.pid).sort((a, b) => a - b), 'every player pid exactly once');
  assert.ok(r.order.every((g) => Array.isArray(g) && g.length > 0));
  assert.equal(typeof r.scores, 'object');
  assert.equal(r.arena, m.arenaId);
  assert.equal(r.mode, m.mode);
  const over = m.events.find((e) => e.e === 'over');
  assert.ok(over, 'an over event');
  assert.deepEqual(over.standings, r.order);
  return r;
}
const fast = { rules: { introSecs: 0.5, roundEndSecs: 0.5, waveBreakSecs: 0.5, suddenDeathSecs: 10 } };

test('ARENAS and MODES load: 7+ arenas with spawns, cam, theme, outY; three modes', () => {
  assert.ok(ARENAS.length >= 7);
  const ids = new Set();
  for (const a of ARENAS) {
    assert.ok(a.id && !ids.has(a.id)); ids.add(a.id);
    assert.ok(a.name && a.blurb && a.trick, `${a.id} has words`);
    assert.ok(a.spawns.length >= 8, `${a.id} has 8 spawns`);
    assert.ok(typeof a.outY === 'number' && a.cam && a.cam.pos && a.theme && a.theme.sky);
    for (const s of a.static) assert.ok(['box', 'cyl', 'ramp'].includes(s.type));
    for (const h of a.hazards) assert.ok(['blade', 'popspikes', 'dropfloor', 'fire', 'crusher', 'piston', 'conveyor', 'mover', 'sweeper'].includes(h.kind), `${a.id}/${h.id}`);
  }
  for (const id of ['the-ring', 'saw-pit', 'spike-floor', 'furnace', 'crusher-yard', 'spinner-dome', 'sky-lift']) assert.ok(ids.has(id), id);
  assert.deepEqual(MODES.modes.map((x) => x.id), ['versus', 'teams', 'waves']);
  // no third-party names or banned words in anything a player reads
  const words = JSON.stringify(ARENAS.map((a) => [a.name, a.blurb, a.trick])) + JSON.stringify(MODES.modes.map((x) => [x.name, x.blurb]));
  assert.doesNotMatch(words, /ember|veil|muster|gang beasts|battlebots/i);
});

test('versus ends with a valid result (bots fill the match)', () => {
  const players = [{ pid: 1, cpu: true }, { pid: 2, cpu: true }, { pid: 3, cpu: true }];
  const m = createMatch({ arena: 'the-ring', mode: 'versus', players, seed: 3, rounds: 1, roundTime: 25, tuning: fast });
  playOut(m, 120);
  const r = assertResult(m, players);
  assert.ok(m.events.some((e) => e.e === 'round'));
  assert.ok(Object.values(r.scores).every((n) => typeof n === 'number'));
});

test('teams ends with a valid result and team mates share the round win', () => {
  const players = [1, 2, 3, 4].map((pid) => ({ pid, cpu: true, team: pid % 2 }));
  const m = createMatch({ arena: 'crusher-yard', mode: 'teams', players, seed: 4, rounds: 1, roundTime: 25, tuning: fast });
  playOut(m, 120);
  const r = assertResult(m, players);
  const winTeam = Object.keys(r.scores).find((k) => k.startsWith('t') && r.scores[k] > 0);
  if (winTeam) {
    const team = +winTeam.slice(1);
    const mates = players.filter((p) => p.team === team).map((p) => p.pid).sort();
    assert.deepEqual(r.order[0].slice().sort(), mates, 'the winning team shares first place');
  }
});

test('teams auto-split players who all came in on one team', () => {
  const players = [1, 2, 3, 4].map((pid) => ({ pid, cpu: true }));
  const m = createMatch({ arena: 'the-ring', mode: 'teams', players, seed: 4, teams: 2 });
  assert.deepEqual(m.snapshot().fighters.map((f) => f.team), [0, 1, 0, 1]);
});

test('waves: goons come in growing waves, knocked-out players return next wave, result is valid', () => {
  const players = [{ pid: 1, cpu: true, level: 'hard' }, { pid: 2, cpu: true, level: 'hard' }];
  const m = createMatch({ arena: 'the-ring', mode: 'waves', players, seed: 5, waves: 3, difficulty: 'easy', tuning: fast });
  const waveSizes = [];
  let returned = false, waveAfterOut = false;
  const outBefore = new Set();
  let steps = 0;
  while (!m.over && steps < 60 * 400) {
    m.step(DT); steps++;
    for (const e of m.events) {
      if (e.e === 'wave') {
        waveSizes.push(m.snapshot().fighters.filter((f) => f.goon && f.alive).length);
        if (outBefore.size) { waveAfterOut = true; for (const pid of outBefore) if (m.fighters.find((f) => f.pid === pid).alive) returned = true; }
        outBefore.clear();
      }
      if (e.e === 'out' && e.pid < 1000) outBefore.add(e.pid);
    }
    if (!m.over) m.events.length = 0;
  }
  assert.equal(m.over, true);
  const r = m.result();
  assert.deepEqual(r.order.flat().sort(), [1, 2]);
  assert.equal(typeof r.waves, 'number');
  assert.ok(waveSizes.length >= 1);
  for (let i = 1; i < waveSizes.length; i++) assert.ok(waveSizes[i] >= waveSizes[i - 1], `wave ${i + 1} is no smaller (${waveSizes})`);
  if (waveAfterOut) assert.ok(returned, 'a knocked-out player came back next wave');
  const snap = m.snapshot();
  assert.ok(snap.fighters.some((f) => f.goon), 'goons are in the snapshot, flagged goon');
});

test('every arena loads and a bot-vs-bot match ends inside its time', () => {
  for (const a of ARENAS) {
    const players = [{ pid: 1, cpu: true }, { pid: 2, cpu: true }];
    const m = createMatch({ arena: a.id, mode: 'versus', players, seed: 11, rounds: 1, roundTime: 30, tuning: fast });
    const limit = 0.5 + 30 + 10 + 0.5 + 1;
    const secs = playOut(m, limit);
    assert.ok(m.over, `${a.id} finished (${secs.toFixed(1)}s)`);
    assertResult(m, players);
  }
});

test('snapshot is JSON-safe, matches the contract shape, and is small', () => {
  const players = [1, 2, 3, 4, 5, 6, 7, 8].map((pid) => ({ pid, cpu: true }));
  const m = createMatch({ arena: 'spike-floor', mode: 'versus', players, seed: 2 });
  for (let i = 0; i < 600; i++) m.step(DT);
  m.events.length = 0;
  const s = m.snapshot();
  const json = JSON.stringify(s);
  assert.deepEqual(JSON.parse(json), JSON.parse(JSON.stringify(s)));
  assert.doesNotMatch(json, /NaN|Infinity|undefined/);
  for (const k of ['t', 'phase', 'round', 'rounds', 'fighters', 'props', 'hazards', 'score', 'events']) assert.ok(k in s, k);
  assert.ok(['intro', 'fight', 'roundEnd', 'waveBreak', 'over'].includes(s.phase));
  const f = s.fighters[0];
  for (const k of ['pid', 'team', 'bot', 'alive', 'down', 'downs', 'out', 'torso', 'head', 'hands', 'feet', 'grip', 'raise', 'face', 'daze']) assert.ok(k in f, 'fighter.' + k);
  assert.equal(f.torso.length, 7); assert.equal(f.head.length, 3); assert.equal(f.hands.length, 2); assert.equal(f.feet.length, 2);
  for (const h of s.hazards) { assert.ok(Array.isArray(h.s)); assert.ok([0, 1, 2].includes(h.s[0])); }
  // 8 fighters + 36 trapdoors: keep it well under 6 KB (sent ~30x/s online)
  assert.ok(json.length < 6000, `snapshot ${json.length} bytes`);
  // a quieter arena is smaller still
  const m2 = createMatch({ arena: 'the-ring', mode: 'versus', players: players.slice(0, 4), seed: 2 });
  for (let i = 0; i < 300; i++) m2.step(DT);
  m2.events.length = 0;
  assert.ok(JSON.stringify(m2.snapshot()).length < 2500);
});

test('same seed + same inputs = the same match (determinism)', () => {
  const run = () => {
    const players = [{ pid: 1 }, { pid: 2, cpu: true }, { pid: 3, cpu: true, level: 'hard' }, { pid: 4, cpu: true, level: 'easy' }];
    const m = createMatch({ arena: 'saw-pit', mode: 'versus', players, seed: 99 });
    for (let i = 0; i < 60 * 20; i++) {
      m.input(1, { mx: Math.sin(i / 40), mz: Math.cos(i / 55), grabL: i % 90 < 4, grabR: i % 140 > 100, jump: i % 200 === 0 });
      m.step(DT);
    }
    return JSON.stringify(m.snapshot());
  };
  assert.equal(run(), run());
  // a different seed gives a different match
  const other = createMatch({ arena: 'saw-pit', mode: 'versus', players: [{ pid: 1, cpu: true }, { pid: 2, cpu: true }], seed: 100 });
  for (let i = 0; i < 600; i++) other.step(DT);
  assert.notEqual(JSON.stringify(other.snapshot()), run());
});

test('input: missing input = no input; junk input is cleaned up', () => {
  const m = createMatch({ arena: 'the-ring', mode: 'versus', players: [{ pid: 1 }, { pid: 2 }], seed: 1, tuning: { rules: { introSecs: 0.02 } } });
  for (let i = 0; i < 10; i++) m.step(DT);
  const x0 = m.fighters[0].torso.position.x;
  m.input(1, { mx: 1 }); m.step(DT);
  for (let i = 0; i < 60; i++) m.step(DT);            // no more input: should not keep walking
  const x1 = m.fighters[0].torso.position.x;
  assert.ok(x1 - x0 < 0.5, 'one frame of input is one frame of walking');
  m.input(1, { mx: NaN, mz: 'x', jump: 'yes', grabL: 1 }); m.step(DT);
  m.input(99, { mx: 1 }); m.step(DT); // unknown pid is ignored
  assert.ok(Number.isFinite(m.fighters[0].torso.position.x));
});

test('speed: 8 fighters + props step well under 4 ms at 60 Hz', () => {
  // The full unit run tests many files at once, so one timing can land on a busy moment (it failed publish-stable
  // that way, 2026-11-15). Each arena gets the fastest of 3 batches: a real slowdown is slow in all three.
  const players = [1, 2, 3, 4, 5, 6, 7, 8].map((pid) => ({ pid, cpu: true }));
  for (const arena of ['crusher-yard', 'spike-floor']) {
    const m = createMatch({ arena, mode: 'versus', players, seed: 8, roundTime: 300 });
    for (let i = 0; i < 120; i++) m.step(DT); // warm up
    const N = 200, tries = [];
    for (let k = 0; k < 3; k++) {
      const t0 = process.hrtime.bigint();
      for (let i = 0; i < N; i++) m.step(DT);
      tries.push(Number(process.hrtime.bigint() - t0) / 1e6 / N);
      if (tries[k] < 4) break;
    }
    const ms = Math.min(...tries);
    assert.ok(ms < 4, `${arena}: ${tries.map((t) => t.toFixed(3)).join(', ')} ms per step`);
  }
});

test('sudden death: when time runs out, one punch knocks down and the round still ends', () => {
  const players = [{ pid: 1 }, { pid: 2 }];
  const m = createMatch({ arena: 'the-ring', mode: 'versus', players, seed: 1, rounds: 1, roundTime: 2, tuning: fast });
  playOut(m, 60); // nobody fights: every round is a draw, and the match gives up after rounds x 3
  assert.ok(m.over);
  const ev = m.events.map((e) => e.e);
  assert.ok(ev.includes('sudden'));
  assert.ok(ev.includes('round'));
  assert.ok(m.events.filter((e) => e.e === 'round').every((e) => e.winner === null), 'draws');
  assert.equal(m.result().order.length, 1, 'a full draw: everyone shares the place');
});

test('waves: a player knocked out mid-wave is back for the next wave; tossing goons scores', () => {
  const players = [{ pid: 1 }, { pid: 2 }];
  const m = createMatch({ arena: 'the-ring', mode: 'waves', players, seed: 5, waves: 3, tuning: fast });
  const step = (n) => { for (let i = 0; i < n; i++) m.step(DT); };
  step(60);
  // pid 2 falls out of the ring
  m.fighters.find((f) => f.pid === 2).torso.position.y = -20;
  step(2);
  assert.equal(m.fighters.find((f) => f.pid === 2).alive, false);
  // pid 1 "tosses" every goon: credit them to pid 1, then drop them out
  const goons = m.fighters.filter((f) => f.goon);
  for (const g of goons) { g.credit(1); g.torso.position.y = -20; }
  step(2);
  assert.equal(m.phase, 'waveBreak');
  assert.equal(m.score.waves, 1);
  assert.equal(m.score[1], goons.length, 'goons tossed count for pid 1');
  step(60);
  assert.equal(m.phase, 'fight');
  assert.equal(m.wave, 2);
  assert.equal(m.fighters.find((f) => f.pid === 2).alive, true, 'pid 2 is back');
  assert.ok(m.fighters.filter((f) => f.goon && f.alive).length > goons.length, 'wave 2 is bigger');
});
