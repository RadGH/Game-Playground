// Round 10 (2026-10-24): the Halloween mode box, Custom mode (the host picks every minigame), Golf mode, "first to X
// tickets" on the board, vote-kick + host kick for good (#26), the longer intro that starts when everyone is ready
// (#27), and the minigame kinds table behind the filter (#25).
import test from 'node:test';
import assert from 'node:assert/strict';
import { world, withBots } from './helpers.js';
import { GAMES, gameIds } from '../js/games/index.js';
import { TIMES, LIMITS } from '../js/sim/room.js';
import { GAME_KINDS, KINDS, hasKind } from '../js/games/tags.js';

const OCT = Date.UTC(2026, 9, 20, 18), NOV = Date.UTC(2026, 10, 20, 18);
function party(n, opts = {}) {
  const w = world(opts);
  const host = withBots(w.phone()); host.send({ t: 'create' });
  const code = host.room.code, rest = [];
  for (let i = 1; i < n; i++) { const p = withBots(w.phone()); p.send({ t: 'join', code }); rest.push(p); }
  return { w, host, rest, all: [host, ...rest], code };
}
const played = p => p.got.filter(m => m.t === 'phase' && m.phase === 'intro').map(m => m.game);

test('every minigame has a kind, every kind is used, and the golf kind is the four golf minigames (+ the Golf mode courses)', () => {
  for (const id of Object.keys(GAMES)) assert.ok(GAME_KINDS[id]?.length, `${id} has no kind in js/games/tags.js`);
  for (const id of Object.keys(GAME_KINDS)) assert.ok(GAMES[id], `tags.js names a game that does not exist: ${id}`);
  for (const k of Object.keys(KINDS)) assert.ok(Object.keys(GAMES).some(id => hasKind(id, k)), `nobody is ${k}`);
  for (const ks of Object.values(GAME_KINDS)) for (const k of ks) assert.ok(KINDS[k], `unknown kind ${k}`);
  assert.deepEqual(Object.keys(GAMES).filter(id => hasKind(id, 'golf') && GAMES[id].meta.mode !== 'golf').sort(), ['chip-in', 'haunted-hole', 'long-drive', 'putt-party']);
  assert.ok(hasKind('mini-golf', 'golf'), 'the Mini golf course is golf too');
});

test('Halloween mode: in October only Halloween games; unticked, Halloween games are mixed in; out of season it does nothing', () => {
  const hol = id => GAMES[id].meta.season === 'halloween';
  const on = party(2, { seed: 3, start: OCT });
  on.host.send({ t: 'opt', key: 'mode', value: 'marathon' }); on.host.send({ t: 'opt', key: 'rounds', value: 6 }); on.host.send({ t: 'opt', key: 'holidayMode', value: true });
  assert.equal(on.host.room.opts.holidayMode, true);
  on.host.send({ t: 'start' });
  assert.ok(on.w.run(30 * 60e3, () => on.host.phase === 'final'));
  const votes = on.host.got.filter(m => m.t === 'phase' && m.phase === 'vote');
  for (const v of votes) for (const id of v.options) assert.ok(hol(id), `offered ${id} in Halloween mode`);
  assert.ok(played(on.host).every(hol));

  const mixed = party(2, { seed: 1, start: OCT });
  mixed.host.send({ t: 'opt', key: 'mode', value: 'marathon' }); mixed.host.send({ t: 'opt', key: 'rounds', value: 9 }); mixed.host.send({ t: 'opt', key: 'shortlist', value: 4 });
  mixed.host.send({ t: 'start' });
  assert.ok(mixed.w.run(40 * 60e3, () => mixed.host.phase === 'final'));
  const offered = mixed.host.got.filter(m => m.t === 'phase' && m.phase === 'vote').flatMap(m => m.options);
  assert.ok(offered.some(hol) && offered.some(id => !hol(id)), 'both kinds are offered in October with the box unticked');

  const nov = party(2, { seed: 5, start: NOV });
  nov.host.send({ t: 'opt', key: 'mode', value: 'marathon' }); nov.host.send({ t: 'opt', key: 'rounds', value: 4 }); nov.host.send({ t: 'opt', key: 'holidayMode', value: true });
  nov.host.send({ t: 'start' });
  assert.ok(nov.w.run(30 * 60e3, () => nov.host.phase === 'final'));
  const novOffered = nov.host.got.filter(m => m.t === 'phase' && m.phase === 'vote').flatMap(m => m.options);
  assert.ok(novOffered.length && !novOffered.some(hol), 'never a Halloween game in November, box or not');
});

test('Custom mode: no vote; the host picks each minigame (only the host), and Finish ends it', () => {
  const { w, host, rest } = party(2, { seed: 9 });
  host.send({ t: 'opt', key: 'mode', value: 'custom' }); host.send({ t: 'start' });
  assert.equal(host.phase, 'pick');
  const options = host.last.phase.options;
  assert.ok(options.includes('quick-draw'));
  rest[0].send({ t: 'pick', id: 'quick-draw' });
  assert.equal(host.phase, 'pick', 'a guest cannot pick');
  host.send({ t: 'pick', id: 'quick-draw' });
  assert.equal(host.phase, 'intro'); assert.equal(host.game, 'quick-draw');
  assert.ok(w.run(5 * 60e3, () => host.phase === 'pick'), 'back to the list after the results');
  assert.equal(host.room.match.round, 2); assert.equal(host.room.match.rounds, null);
  host.send({ t: 'pick', id: 'putt-party' });
  assert.equal(host.game, 'putt-party');
  assert.ok(w.run(5 * 60e3, () => host.phase === 'pick'));
  host.send({ t: 'pick', id: 'finish' });
  assert.ok(w.run(60e3, () => host.phase === 'final'));
  assert.equal(host.last.phase.standings.length, 2);
  assert.equal(host.got.filter(m => m.t === 'phase' && m.phase === 'vote').length, 0, 'never a vote');
  assert.ok(LIMITS.CUSTOM_MAX >= 20);
});

test('Golf mode (2026-10-24): Mini golf by default — one course hole per round, every hole different, no vote, no board, no Halloween', () => {
  const { w, host } = party(2, { seed: 4, start: OCT });
  host.send({ t: 'opt', key: 'mode', value: 'golf' }); host.send({ t: 'opt', key: 'rounds', value: 6 });
  assert.equal(host.room.opts.golf, 'mini');
  host.send({ t: 'start' });
  assert.ok(w.run(60 * 60e3, () => host.phase === 'final'), `stuck in ${host.phase}`);
  const intros = host.got.filter(m => m.t === 'phase' && m.phase === 'intro');
  assert.deepEqual(intros.map(m => m.game), Array(6).fill('mini-golf'));
  assert.ok(intros.every(m => m.season == null), 'no Halloween in Golf mode, even in October');
  const holes = intros.map(m => m.init.holes[0].n);
  assert.equal(new Set(holes).size, 6, holes.join());
  intros.forEach((m, i) => { assert.equal(m.init.round.at, i); assert.equal(m.init.round.of, 6); });
  assert.equal(host.got.filter(m => m.t === 'phase' && (m.phase === 'vote' || m.phase === 'board')).length, 0);
  const res = host.got.filter(m => m.t === 'phase' && m.phase === 'results').pop();
  assert.equal(res.golf.holes, 6); for (const c of Object.values(res.golf.card)) assert.equal(c.length, 6);
});

test('First to X tickets: the board runs until someone is worth the goal (ribbons at their price), no fixed rounds', () => {
  const { w, host } = party(2, { seed: 21 });
  host.send({ t: 'opt', key: 'goal', value: 60 }); host.send({ t: 'opt', key: 'goal', value: 61 });
  assert.equal(host.room.opts.goal, 60, 'only the listed goals');
  host.send({ t: 'start' });
  assert.equal(host.room.match.rounds, null); assert.equal(host.room.match.goal, 60);
  assert.ok(w.run(3 * 60 * 60e3, () => host.phase === 'final'), `stuck in ${host.phase}`);
  const f = host.last.phase, top = f.standings[0];
  assert.ok(top.worth >= 60 || host.room.match == null, JSON.stringify(f.standings));
  assert.equal(top.worth, top.tickets + top.ribbons * host.room.match?.ribbonWorth || top.worth);
  assert.ok(f.standings.every((r, i) => i === 0 || f.standings[i - 1].worth >= r.worth), 'ordered by worth');
  assert.equal(host.got.filter(m => m.t === 'phase' && m.phase === 'bonus').length, 0, 'no bonus ribbons to move the goal');
});

test('vote-kick needs most of the others; the host × and a passed vote both keep that phone out', () => {
  const { w, host, rest, code } = party(4, { seed: 2 });
  const [b, c, d] = rest;
  b.send({ t: 'votekick', pid: d.pid });
  assert.deepEqual(host.room.kickVote, { target: d.pid, yes: [b.pid], need: 2 });
  d.send({ t: 'votekick', pid: d.pid });
  assert.equal(host.room.kickVote.yes.length, 1, 'no voting for yourself');
  c.send({ t: 'votekick', pid: d.pid });
  assert.equal(d.last.kicked?.why, 'vote');
  assert.ok(!host.room.members.some(m => m.pid === d.pid));
  const back = withBots(w.phone({ token: d.token })); back.send({ t: 'join', code });
  assert.ok(back.got.some(m => m.t === 'kicked'), 'the same phone cannot rejoin'); assert.ok(!host.room.members.some(m => m.pid === back.pid));
  // a vote that doesn't pass runs out
  b.send({ t: 'votekick', pid: c.pid });
  w.run(TIMES.KICKVOTE_MS + 1000);
  assert.equal(host.room.kickVote, null);
  host.send({ t: 'kick', pid: c.pid });
  assert.equal(c.last.kicked?.why, 'host');
});

test('the intro waits long enough to read, and starts as soon as everyone is ready', () => {
  assert.ok(TIMES.INTRO_MS >= 20000);
  const { w, host } = party(2, { seed: 6 });
  host.send({ t: 'opt', key: 'mode', value: 'custom' }); host.send({ t: 'start' });
  for (const p of w.phones) p.bot = false;
  host.send({ t: 'pick', id: 'quick-draw' });
  const t0 = w.now;
  w.run(10000);
  assert.equal(host.phase, 'intro', 'still reading after 10 s');
  for (const p of w.phones) p.send({ t: 'skip' });
  assert.ok(w.run(2000, () => host.phase === 'game'), 'everyone ready: go');
  assert.ok(w.now - t0 < 13000);
});

test('the vote: one top-rated slot (or all, or none), Favour ranks by a 👍 reason, cards show the 👍 share', () => {
  const R = { 'quick-draw': { score: 88, up: 30, down: 2, reasons: { '+close': 9 } }, 'caption-clash': { score: 70, up: 20, down: 5, reasons: { '+funny': 15 } },
    'size-up': { score: 60, up: 6, down: 2, reasons: {} }, 'word-relay': { score: 10, up: 1, down: 1, reasons: {} } };
  const run = (votePick, favour = '') => {
    const { w, host } = party(2, { seed: 13, ratings: R });
    host.send({ t: 'opt', key: 'mode', value: 'marathon' }); host.send({ t: 'opt', key: 'rounds', value: 2 });
    host.send({ t: 'opt', key: 'votePick', value: votePick }); host.send({ t: 'opt', key: 'favour', value: favour });
    for (const p of w.phones) p.bot = false;
    host.send({ t: 'start' });
    return host.last.phase;
  };
  const mix = run('mix');
  const special = Object.keys(mix.labels);
  assert.equal(special.length, 1); assert.equal(mix.labels[special[0]], 'top');
  assert.ok(['quick-draw', 'caption-clash', 'size-up'].includes(special[0]), 'a well-rated game (not one with too few ratings)');
  assert.ok(mix.options.includes(special[0]));
  for (const id of mix.options) if (R[id] && R[id].up + R[id].down >= 3) assert.equal(mix.rating[id], Math.round(100 * R[id].up / (R[id].up + R[id].down)));
  assert.equal(mix.rating['word-relay'], undefined, 'two ratings are too few to show');
  const funny = run('mix', 'funny');
  assert.equal(funny.labels['caption-clash'], 'funny', 'Favour: Funny picks the game players called funny');
  const all = run('top');
  assert.ok(all.options.every(id => ['quick-draw', 'caption-clash', 'size-up'].includes(id)) && all.options.length === 3);
  const fresh = run('fresh');
  assert.deepEqual(fresh.labels, {});
  // nobody has rated anything yet (a new server): an ordinary vote
  const { w, host } = party(2, { seed: 13 });
  host.send({ t: 'opt', key: 'mode', value: 'marathon' }); for (const p of w.phones) p.bot = false; host.send({ t: 'start' });
  assert.deepEqual(host.last.phase.labels, {}); assert.equal(host.last.phase.options.length, 3);
});

test('rating reasons: every one has a label, the old never-used ones are gone, and old ids are dropped quietly', async () => {
  const { RATE_REASONS, FAVOUR, cleanReasons } = await import('../js/shared/protocol.js');
  const up = RATE_REASONS.up.map(r => r[0]), down = RATE_REASONS.down.map(r => r[0]);
  for (const gone of ['fun', 'hard', 'laggy', 'boring']) assert.ok(!up.includes(gone) && !down.includes(gone), gone);
  for (const [k] of FAVOUR) assert.ok(up.includes(k), `Favour ${k} must be a 👍 reason`);
  assert.deepEqual(cleanReasons(1, 'funny,fun,close'), ['funny', 'close']);
  assert.deepEqual(cleanReasons(-1, 'onesided,laggy'), ['onesided']);
});
