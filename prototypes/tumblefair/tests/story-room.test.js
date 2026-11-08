// Story Night (Expansion 1, M8) in a real room: whole matches with bot phones (1-4 players, with and without CPU
// fairgoers, a phone that never answers, a phone that drops and comes back), on the test hub's pretend clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { world, withBots, DATA } from './helpers.js';
import { STORY_DATA } from './story-fixture.js';
import { GAMES } from '../js/games/index.js';
import { PAYOUT } from '../js/sim/room.js';
import { STORY_ARCS } from '../js/sim/story.js';
import { hasCpu } from '../js/sim/cpu.js';

DATA.story = STORY_DATA;      // the server loads it the same way (server/main.mjs)

/** A bot that also plays story cards: picks a choice when it may (leader / vote), taps Next on cards to read. */
function storyBot(P, { answer = true } = {}) {
  withBots(P);
  const base = P.act;
  P.act = () => {
    base();
    if (!answer || P.phase !== 'story' || !P.room) return;
    const card = P.last.phase?.card; if (!card || P.doneCard === card.n) return;
    if (P.room.members.find(m => m.pid === P.pid)?.seat == null) return;
    P.doneCard = card.n;
    if (card.choices) { if (card.who === 'vote' || card.lead === P.pid) P.send({ t: 'vote', i: (P.pid + card.n) % card.choices.length }); }
    else P.send({ t: 'skip' });
  };
  return P;
}
function party(n, { seed = 5, cpus = 0, arc = null, beats = 3, quiet = [] } = {}) {
  const w = world({ seed });
  const host = storyBot(w.phone()); host.send({ t: 'create' });
  const code = host.room.code, all = [host];
  for (let i = 1; i < n; i++) { const p = storyBot(w.phone(), { answer: !quiet.includes(i) }); p.send({ t: 'join', code }); all.push(p); }
  host.send({ t: 'opt', key: 'mode', value: 'story' });
  host.send({ t: 'opt', key: 'rounds', value: beats });
  if (arc) host.send({ t: 'opt', key: 'arc', value: arc });
  if (cpus) host.send({ t: 'opt', key: 'cpus', value: cpus });
  return { w, host, all, code };
}
const toFinal = (w, host, ms = 40 * 60 * 1000) => w.run(ms, () => host.got.some(m => m.t === 'phase' && m.phase === 'final'));

for (const n of [1, 2, 3, 4]) {
  test(`${n} player${n > 1 ? 's' : ''} play a whole Story Night and are paid`, () => {
    const { w, host, all } = party(n, { seed: 31 + n, beats: 3 + (n % 3) });
    assert.equal(host.room.opts.mode, 'story');
    assert.ok(host.room.est?.story?.[4] >= 5 && host.room.est.story[4] <= 25, `the lobby says how long (${JSON.stringify(host.room.est?.story)})`);
    host.send({ t: 'start' });
    assert.ok(toFinal(w, host), `reached the final (stuck in ${host.phase})`);
    const cards = host.got.filter(m => m.t === 'phase' && m.phase === 'story').map(m => m.card);
    const results = host.got.filter(m => m.t === 'phase' && m.phase === 'results');
    const beats = 3 + (n % 3);
    assert.equal(results.length, beats + 1, 'a minigame for every beat and the climax');
    for (const r of results) { assert.equal(r.unit, 'stars'); assert.ok(GAMES[r.game]); }
    assert.equal(new Set(results.map(r => r.game)).size, results.length, 'no minigame twice in one story');
    assert.ok(cards.length >= beats * 2 + 4, `cards: ${cards.length}`);
    assert.ok(cards.some(c => c.choices), 'choices were offered');
    for (const c of cards) for (const t of [c.title, ...c.lines, ...(c.choices || []).map(x => x.label)]) assert.ok(!/[{}]/.test(t), t);
    const end = cards.at(-1); assert.equal(end.kind, 'end'); assert.equal(end.end.rows.length, n);
    const final = host.last.phase;
    assert.equal(final.mode, 'story'); assert.ok(final.story, 'the final carries the epilogue');
    assert.equal(final.story.rows.length, n);
    assert.equal(final.standings.length, n);
    for (const p of all) { assert.ok(final.payout[p.pid] >= PAYOUT.base); assert.equal(p.me.coins, final.payout[p.pid], 'coins reached the profile'); }
    // stars = the match points; the epilogue's numbers are the same ones
    for (const r of final.standings) assert.equal(final.story.rows.find(x => x.pid === r.pid).stars, r.points);
    assert.ok(w.run(60000, () => host.phase === 'lobby'), 'and back to the lobby');
  });
}

test('one person and three CPU fairgoers: the CPUs lead and vote, only CPU-ready games are played', () => {
  const { w, host } = party(1, { seed: 77, cpus: 3, beats: 4 });
  assert.equal(host.room.members.filter(m => m.cpu).length, 3);
  host.send({ t: 'start' });
  assert.ok(toFinal(w, host), `reached the final (stuck in ${host.phase})`);
  const cards = host.got.filter(m => m.t === 'phase' && m.phase === 'story').map(m => m.card);
  const cpuPids = host.room.members.filter(m => m.cpu).map(m => m.pid);
  for (const r of host.got.filter(m => m.t === 'phase' && m.phase === 'results')) assert.ok(hasCpu(r.game), `${r.game} has a CPU`);
  // the person leads most cards; a CPU only leads when a minigame winner hands it the lead
  const led = cards.filter(c => c.choices && c.who === 'active');
  assert.ok(led.some(c => c.lead === host.pid), 'the person leads');
  const final = host.last.phase; assert.equal(final.story.rows.length, 4);
  assert.ok(final.story.rows.some(r => cpuPids.includes(r.pid)));
});

test('a player who never answers is picked for when the timer runs out', () => {
  const { w, host, all } = party(3, { seed: 12, beats: 3, quiet: [1, 2] });
  host.send({ t: 'start' });
  assert.ok(toFinal(w, host), `reached the final (stuck in ${host.phase})`);
  const cards = host.got.filter(m => m.t === 'phase' && m.phase === 'story').map(m => m.card);
  assert.ok(cards.some(c => c.who === 'active' && c.choices && c.lead !== host.pid), 'a quiet player led a card');
  void all;
});

test('the host picks the arc; a phone that drops mid-story comes back to the same card', () => {
  const { w, host, all, code } = party(2, { seed: 9, arc: STORY_ARCS[0], beats: 3 });
  assert.equal(host.room.opts.arc, STORY_ARCS[0]);
  host.send({ t: 'start' });
  assert.ok(w.run(60000, () => host.phase === 'story'));
  assert.equal(host.last.phase.card.arc, STORY_ARCS[0]);
  const guest = all[1], token = guest.token, pid = guest.pid;
  guest.close();
  w.run(1500);
  const back = storyBot(w.phone({ token })); back.send({ t: 'join', code });
  assert.equal(back.pid, pid, 'same seat');
  const now = back.got.find(m => m.t === 'phase');
  assert.ok(now && (now.phase === 'story' || now.phase === 'intro' || now.phase === 'game'), `shown where the story is (${now?.phase})`);
  if (now.phase === 'story') { assert.ok(now.card?.lines.length, 'the card itself'); assert.ok(now.ms <= 15000); }
  assert.ok(toFinal(w, host));
  assert.equal(host.last.phase.story.arc, STORY_ARCS[0]);
});

test('the match clock counts down through a story', () => {
  const { w, host } = party(2, { seed: 4, beats: 3 });
  host.send({ t: 'start' });
  w.run(3000);
  const a = host.room.match.left;
  assert.ok(a > 4 * 60000 && a < 25 * 60000, `about ${Math.round(a / 60000)} min left at the start`);
  assert.ok(w.run(30 * 60000, () => host.phase === 'results'));
  w.run(200);
  assert.ok(host.room.match.left < a, 'less left after a minigame');
  assert.ok(host.room.match.round >= 1 && host.room.match.rounds === 5, `chapter ${host.room.match.round} of ${host.room.match.rounds}`);
});

test('a room with no story data refuses Story Night instead of breaking', async () => {
  const saved = DATA.story; delete DATA.story;
  try {
    const { host } = party(1, { seed: 3 });
    host.send({ t: 'start' });
    assert.equal(host.phase, 'lobby'); assert.equal(host.last.err?.code, 'story');
  } finally { DATA.story = saved; }
});
