// Expansion 1, M2 "Finish the night": the time estimates, Quick Match, the match clock, Play again and the highlight reel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { world, withBots } from './helpers.js';
import { TIMES } from '../js/sim/room.js';
import { lobbyEstimates, matchEstimate, remainingMs, PACE } from '../js/sim/match-time.js';
import { buildHighlights } from '../js/sim/highlights.js';
import { playMatch } from '../tools/match-length.mjs';
import { GAMES } from '../js/games/index.js';
const titleOf = id => GAMES[id].meta.title;

function solo({ seed = 3, cpus = 3, report } = {}) {
  const w = world({ seed, report });
  const host = withBots(w.phone()); host.send({ t: 'create' });
  if (cpus) host.send({ t: 'opt', key: 'cpus', value: cpus });
  return { w, host, code: host.room.code };
}
const toFinal = (w, host, ms = 40 * 60 * 1000) => w.run(ms, () => host.phase === 'final');

test('estimates come from the real timers: change a timer and the minutes change', () => {
  const base = matchEstimate({ mode: 'board', rounds: 4, players: 4, times: TIMES });
  const slow = matchEstimate({ mode: 'board', rounds: 4, players: 4, times: { ...TIMES, INTRO_MS: TIMES.INTRO_MS * 3 } });
  assert.ok(slow > base + 4 * TIMES.INTRO_MS, 'a longer intro makes every round longer');
  assert.ok(matchEstimate({ mode: 'board', rounds: 6, players: 4, times: TIMES }) > base, 'more rounds, longer');
  assert.equal(matchEstimate({ mode: 'endless', times: TIMES }), null, 'no end: no total');
  assert.equal(matchEstimate({ mode: 'custom', times: TIMES }), null);
  const e = lobbyEstimates({ players: 4, times: TIMES });
  for (const k of ['board', 'marathon', 'golf', 'goal']) for (const v of Object.values(e[k])) assert.ok(Number.isInteger(v) && v >= 1 && v < 90, `${k}: ${v}`);
  assert.ok(e.goal[200] > e.goal[60], 'a bigger ticket goal takes longer');
  assert.ok(e.perGameS > 30 && e.perGameS < 200);
  assert.ok(e.quick.min <= 10 && e.quick.rounds >= 2, 'Quick Match fits in ten minutes');
});

test('the estimate lands between a match where everyone taps ready and one where nobody does (measured with bots)', () => {
  for (const [mode, rounds] of [['board', 4], ['marathon', 4]]) {
    const runs = s => playMatch({ mode, rounds, people: 1, cpus: 3, seed: s, taps: false }).ms, fast = s => playMatch({ mode, rounds, people: 1, cpus: 3, seed: s, taps: true }).ms;
    const waits = (runs(5) + runs(9)) / 2, taps = (fast(5) + fast(9)) / 2;
    const est = matchEstimate({ mode, rounds, players: 4, times: TIMES });
    assert.ok(est >= taps * 0.9 && est <= waits * 1.1, `${mode}: estimate ${(est / 60000).toFixed(1)} min vs measured ${(taps / 60000).toFixed(1)}-${(waits / 60000).toFixed(1)}`);
  }
});

test('the lobby shows the estimates; Quick Match starts a ~10 minute board match in one tap', () => {
  const reports = [];
  const { w, host } = solo({ report: (k, d) => reports.push({ k, ...d }) });
  const est = host.room.est;
  assert.ok(est && est.board[4] && est.quick, 'est in the lobby');
  host.send({ t: 'opt', key: 'mode', value: 'marathon' }); host.send({ t: 'opt', key: 'rounds', value: 6 });
  host.send({ t: 'quick' });
  assert.notEqual(host.phase, 'lobby', 'started');
  assert.equal(host.room.match.mode, 'board');
  assert.equal(host.room.match.rounds, est.quick.rounds);
  assert.equal(host.room.match.quick, true);
  assert.ok(reports.some(r => r.k === 'match' && r.quick === true), 'the insights log knows it was a quick match');
  const t0 = w.now;
  assert.ok(toFinal(w, host));
  const mins = (w.now - t0) / 60000;
  assert.ok(mins > 4 && mins < 12, `Quick Match took ${mins.toFixed(1)} min`);
  const fin = reports.find(r => r.k === 'final');
  assert.ok(fin && typeof fin.minutes === 'number' && fin.quick === true, 'the final report says how long it took');
});

test('only the host can start a Quick Match', () => {
  const { w, code, host } = solo({ cpus: 0 });
  const guest = withBots(w.phone()); guest.send({ t: 'join', code });
  guest.send({ t: 'quick' });
  assert.equal(host.phase, 'lobby');
  assert.equal(guest.last.err?.code, 'host');
});

test('the match clock: rounds and minutes left go down; none for a match with no end', () => {
  const { w, host } = solo();
  host.send({ t: 'opt', key: 'rounds', value: 4 }); host.send({ t: 'start' });
  const seen = [];
  w.run(40 * 60 * 1000, () => { const m = host.room.match; if (m && typeof m.left === 'number' && host.phase === 'vote') { const last = seen[seen.length - 1]; if (!last || last.round !== m.round) seen.push({ round: m.round, left: m.left }); } return host.phase === 'final'; });
  assert.ok(seen.length >= 3, `saw ${seen.length} rounds`);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i].left < seen[i - 1].left, `round ${seen[i].round}: ${seen[i].left} < ${seen[i - 1].left}`);
  assert.ok(seen[0].left > 3 * 60000 && seen[0].left < 10 * 60000, 'about right at the start');
  assert.equal(host.room.match.left, null, 'no clock on the final screen');
  // endless: no "left"
  const b = solo({ seed: 8 });
  b.host.send({ t: 'opt', key: 'mode', value: 'endless' }); b.host.send({ t: 'start' });
  assert.ok(b.w.run(60000, () => b.host.phase === 'vote'));
  assert.equal(b.host.room.match.left, null);
  // remainingMs is 0-ish in the last results and never negative
  assert.equal(remainingMs({ mode: 'board', round: 4, rounds: 4, players: 4, times: TIMES, phase: 'results', phaseLeft: 0 }) <= TIMES.BONUS_MS, true);
});

test('Play again: same people, same CPUs, same settings; someone who left is dropped', () => {
  const { w, host, code } = solo({ cpus: 2 });
  const friend = withBots(w.phone()); friend.send({ t: 'join', code });
  host.send({ t: 'opt', key: 'mode', value: 'marathon' }); host.send({ t: 'opt', key: 'rounds', value: 2 }); host.send({ t: 'opt', key: 'difficulty', value: 'hard' });
  const cpuNames = host.room.members.filter(m => m.cpu).map(m => m.name).sort();
  assert.equal(cpuNames.length, 2);
  host.send({ t: 'start' });
  assert.ok(toFinal(w, host));
  // a guest taps Play again: it only asks
  friend.send({ t: 'again' });
  assert.equal(host.phase, 'final');
  assert.deepEqual(host.room.again, [friend.pid]);
  // the host taps: the same match again, at once
  host.send({ t: 'again' });
  assert.notEqual(host.phase, 'final'); assert.notEqual(host.phase, 'lobby');
  const m = host.room.match;
  assert.equal(m.mode, 'marathon'); assert.equal(m.rounds, 2); assert.equal(host.room.opts.difficulty, 'hard');
  assert.deepEqual(host.room.members.filter(x => x.cpu).map(x => x.name).sort(), cpuNames, 'the same CPUs');
  assert.ok(host.room.members.find(x => x.pid === friend.pid)?.seat != null, 'the friend still has a seat');
  assert.deepEqual(Object.values(m.points), [0, 0, 0, 0], 'scores start again');
  // second time round, the friend has gone: dropped, and everyone left (just the host) wanting again starts it
  assert.ok(toFinal(w, host));
  friend.close(); w.run(200);
  host.send({ t: 'again' });
  assert.equal(host.room.members.some(x => x.pid === friend.pid), false, 'the one who left is not seated');
  assert.equal(host.room.members.filter(x => x.seat != null).length, 3);
});

test('Play again also starts when every person has tapped it (no host needed)', () => {
  const { w, host, code } = solo({ cpus: 0 });
  const friend = withBots(w.phone()); friend.send({ t: 'join', code });
  host.send({ t: 'opt', key: 'mode', value: 'marathon' }); host.send({ t: 'opt', key: 'rounds', value: 1 });
  host.send({ t: 'start' });
  assert.ok(toFinal(w, host));
  host.close(); w.run(100);                                         // the host's phone went: the friend now hosts
  friend.send({ t: 'again' });
  assert.notEqual(friend.phase, 'final');
});

test('the highlight reel: 3-5 cards, each one about something that really happened in the match', () => {
  const { w, host } = solo({ seed: 17 });
  host.send({ t: 'opt', key: 'rounds', value: 5 }); host.send({ t: 'start' });
  assert.ok(toFinal(w, host));
  const reel = host.last.phase.reel;
  assert.ok(Array.isArray(reel) && reel.length >= 3 && reel.length <= 5, `reel of ${reel?.length}`);
  const results = host.got.filter(m => m.t === 'phase' && m.phase === 'results');
  const names = Object.fromEntries(host.room.members.map(m => [m.pid, m.name]));
  for (const c of reel) {
    assert.ok(c.title && c.text && Array.isArray(c.pids) && c.pids.length, JSON.stringify(c));
    for (const p of c.pids) assert.ok(names[p], 'a real player');
    if (c.id === 'bigwin') assert.ok(results.some(r => r.result.order[0]?.[0] === c.pids[0] && c.text.includes(titleOf(r.game))), 'the big win was a real first place');
    if (c.id === 'wheel') assert.ok(host.got.some(m => m.t === 'bd' && m.ev === 'fx' && m.kind === 'chance' && m.pid === c.pids[0]), 'a real wheel spin');
    if (c.id === 'star') assert.ok(results.filter(r => r.result.order[0]?.includes(c.pids[0])).length >= 2);
  }
});

test('buildHighlights never makes anything up', () => {
  const name = p => ({ 1: 'Ann', 2: 'Bob', 3: 'Cy' }[p]);
  assert.deepEqual(buildHighlights({ games: [], swings: [], wheel: [], stats: null, wins: {}, players: [1, 2] }, name), [], 'nothing happened: no cards');
  const rec = {
    games: [
      { id: 'a', title: 'Pin the Tail', order: [[1], [2], [3]], scores: { 1: 30, 2: 10, 3: 5 }, unit: 'points' },
      { id: 'b', title: 'Bumper Bash', order: [[2, 3], [1]], scores: { 1: 2, 2: 4, 3: 4 }, unit: 'bumps' },
      { id: 'c', title: 'Sky Serpent', order: [[1, 2, 3]], scores: {}, coop: { success: true } },
    ],
    swings: [{ round: 2, pid: 3, d: 14 }, { round: 1, pid: 1, d: -6 }, { round: 1, pid: 2, d: 2 }],
    wheel: [{ pid: 2, d: 8, round: 1 }, { pid: 1, d: -3, round: 2 }],
    stats: { 1: { walked: 20 }, 2: { walked: 9 }, 3: { walked: 4 } }, wins: { 1: 1, 2: 1, 3: 2 }, players: [1, 2, 3],
  };
  const cards = buildHighlights(rec, name), by = Object.fromEntries(cards.map(c => [c.id, c]));
  assert.ok(cards.length >= 3 && cards.length <= 5);
  assert.match(by.bigwin.text, /Ann ran away with Pin the Tail: 30 points to Bob's 10/);
  assert.match(by.close.text, /Bob and Cy tied for first in Bumper Bash/);
  assert.match(by.swing.text, /Cy picked up 14 tickets on the board in round 2/);
  assert.match(by.wheel.text, /Bob spun the Wheel of Whatever for \+8 tickets/);
  assert.ok(!cards.some(c => c.id === 'star'), 'two wins of three is a star only when it is really two');
  // a solo match: no "biggest win" against nobody
  assert.deepEqual(buildHighlights({ games: [{ id: 'a', title: 'X', order: [[1]], scores: { 1: 5 } }], players: [1], wins: {} }, name), []);
});

test('the host ending a match early is written to the insights log (why matches go unfinished)', () => {
  const reports = [];
  const { w, host } = solo({ report: (k, d) => reports.push({ k, ...d }) });
  host.send({ t: 'start' });
  w.run(5000);
  host.send({ t: 'end' });
  assert.equal(host.phase, 'lobby');
  const q = reports.find(r => r.k === 'quit');
  assert.ok(q && q.mode === 'board' && q.round === 1 && typeof q.minutes === 'number', JSON.stringify(q));
  assert.ok(PACE.GAME_SHARE > 0 && PACE.GAME_SHARE < 1);
});
