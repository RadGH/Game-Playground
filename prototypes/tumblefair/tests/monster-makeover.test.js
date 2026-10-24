import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeRequest, dealTray, lookOf, starsFor, meets, bestOutfit, maxStars, SLOTS, PARTS, NONE_OK, LEVELS, SHOW_S, VOTE_S, REVEAL_S } from '../js/games/monster-makeover/sim.js';
import { monsterSvg } from '../js/games/monster-svg.js';
import { descOf } from '../js/games/monster-makeover/view.js';
import { eligible } from '../js/games/index.js';
import { world, withBots } from './helpers.js';

const mk = (n, seed = 5, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + (i + 1) })), difficulty, season: 'halloween' });
const placed = r => r.order.flat().sort((a, b) => a - b);
const priv = (g, p) => g.priv(p);
/** Dress each pid with `how(pid, tray, req)` -> outfit, say done, run to the end; votes with `vote(pid, mine, n)`. */
function play(g, pids, how, vote = (p, mine, n) => (mine + 1) % n) {
  const req = g.init().req;
  for (const p of pids) { const o = how(p, priv(g, p).tray, req); for (const s of SLOTS) if (o[s] != null && o[s] >= 0) g.act(p, 'wear', { s, i: o[s] }); g.act(p, 'done', true); }
  let t = 0, voted = false;
  while (!g.over && t < meta.seconds + 5) { const st = g.state(); if (st.phase === 'vote' && !voted) { voted = true; for (const p of pids) { const m = priv(g, p).mine; g.act(p, 'vote', vote(p, m, st.show.length)); } } g.step(0.05); t += 0.05; }
  return t;
}
const sloppy = (p, tray) => Object.fromEntries(SLOTS.map((s, j) => [s, (p + j) % tray[s].length]));

test('a Halloween holiday game, offered only in its season', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(eligible(3, [], 'halloween').includes(meta.id)); assert.ok(!eligible(3, [], null).includes(meta.id)); assert.ok(eligible(1, [], 'halloween').includes(meta.id));
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  for (const d of Object.keys(LEVELS)) assert.ok(LEVELS[d].dress + 4 * SHOW_S + VOTE_S + REVEAL_S <= meta.seconds, d);
});

test('the request: wishes on different slots, every wish reachable from every tray, a "NO" wish only on Tricky', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let seed = 1; seed <= 40; seed++) {
    const L = LEVELS[d], rng = makeRng(seed), req = makeRequest(rng, L);
    assert.equal(req.wishes.length, L.wishes); assert.equal(new Set(req.wishes.map(w => w.s)).size, L.wishes, 'one wish a slot');
    assert.equal(req.wishes.some(w => w.none), L.no, `${d}: NO wish`);
    for (const w of req.wishes) assert.ok(!meets(req.base, w), `${d} ${seed}: the client does not walk in already meeting ${JSON.stringify(w)}`);
    for (let k = 0; k < 4; k++) {
      const tray = dealTray(rng, req, L);
      for (const s of SLOTS) { assert.equal(tray[s].length, Math.min(L.deal, Object.keys(PARTS[s]).length) + (NONE_OK.has(s) ? 1 : 0)); assert.equal(new Set(tray[s]).size, tray[s].length); for (const v of tray[s]) assert.ok(v === 'none' || PARTS[s][v]); }
      const o = bestOutfit(tray, req), { look, chosen } = lookOf(req, tray, o), st = starsFor(look, chosen, req);
      assert.equal(st.wishes, req.wishes.length, `${d} ${seed}: all wishes reachable`);
      assert.ok(st.stars <= maxStars(req));
    }
  }
});

test('stars: one per wish, +1 for three pieces in the style, +2 for five; a slot left alone is not "chosen"', () => {
  const req = { style: 'cute', wishes: [{ s: 'eyes', v: '3' }, { s: 'hat', any: true }, { s: 'horns', none: true }], base: { fur: 'grey', eyes: '2', horns: 'big', hat: 'none', mouth: 'oh', extra: 'none' } };
  const look = { fur: 'pink', eyes: '3', horns: 'none', hat: 'bow', mouth: 'smile', extra: 'scarf' }, all = Object.fromEntries(SLOTS.map(s => [s, true]));
  assert.deepEqual(starsFor(look, all, req), { wishes: 3, styled: 4, stars: 4 });
  assert.deepEqual(starsFor({ ...look, eyes: '2' }, all, req), { wishes: 2, styled: 5, stars: 4 }, 'a wish missed, but five cute pieces');
  assert.equal(starsFor(look, { ...all, mouth: false, extra: false }, req).styled, 2);
  assert.equal(starsFor({ ...look, eyes: '2', mouth: 'tongue' }, all, req).styled, 5);
  assert.equal(starsFor(req.base, {}, req).stars, 0, 'as it came in: no stars');
});

test('what is drawn matches the look (eyes, horns, hat)', () => {
  const req = { body: 1, legs: 3, spots: 2 };
  for (const eyes of ['1', '2', '3', '5', '7']) for (const horns of ['none', 'little', 'curly']) {
    const svg = monsterSvg(descOf({ fur: 'green', eyes, horns, hat: 'crown', mouth: 'tongue', extra: 'wings' }, req));
    assert.equal((svg.match(/data-part="eye"/g) || []).length, +eyes); assert.equal((svg.match(/data-part="horn"/g) || []).length, horns === 'none' ? 0 : 2);
    assert.equal((svg.match(/data-part="leg"/g) || []).length, 3); assert.equal((svg.match(/data-part="hat"/g) || []).length, 1);
  }
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): dress, mirror, ${n >= 3 ? 'vote, ' : ''}results — ends by itself in time at every difficulty`, () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = mk(n, 10 + n, d), seen = new Set();
    const pids = Array.from({ length: n }, (_, i) => i + 1);
    let t = 0;
    while (!g.over) { seen.add(g.state().phase); g.step(0.05); t += 0.05; assert.ok(t <= meta.seconds, `${d}: by itself in ${t}`); }
    assert.equal(seen.has('vote'), n >= 3); assert.ok(seen.has('show') && seen.has('reveal'));
    const r = g.result(); assert.deepEqual(placed(r), pids); assert.equal(r.unit, meta.unit);
    const g2 = mk(n, 10 + n, d); play(g2, pids, (p, tray, req) => bestOutfit(tray, req)); assert.deepEqual(placed(g2.result()), pids);
  }
});

test('a careful dresser beats a sloppy one at every difficulty (votes split evenly); your own look cannot get your vote', () => {
  for (const d of ['easy', 'normal', 'hard']) for (const seed of [1, 2, 3, 4]) {
    const g = mk(2, seed, d);
    play(g, [1, 2], (p, tray, req) => p === 1 ? bestOutfit(tray, req) : sloppy(p, tray));
    const r = g.result();
    assert.ok(r.scores[1] > r.scores[2], `${d} seed ${seed}: ${r.scores[1]} vs ${r.scores[2]}`);
  }
  const g = mk(3, 4); for (const p of [1, 2, 3]) g.act(p, 'done', true);
  while (g.state().phase !== 'vote') g.step(0.05);
  const m1 = g.priv(1).mine; g.act(1, 'vote', m1); assert.deepEqual(g.state().voted, [], 'not your own');
  for (const d of [null, -1, 9, 'x', 1.5]) g.act(2, 'vote', d);
  assert.deepEqual(g.state().voted, []);
  g.act(1, 'vote', (m1 + 1) % 3); g.act(1, 'vote', (m1 + 2) % 3); assert.deepEqual(g.state().voted, [1]);
  while (!g.over) g.step(0.05);
  assert.equal(Object.values(g.state().reveal?.got || g.result().scores).length >= 1, true);
});

test('solo: the stars are the score; nonsense taps are refused; same seed + same taps = same game; small state', () => {
  const g = mk(1, 7), tray = g.priv(1).tray, req = g.init().req;
  for (const d of [null, { s: 'nose', i: 0 }, { s: 'fur', i: 99 }, { s: 'fur', i: -2 }, { s: 'fur', i: 0.5 }]) g.act(1, 'wear', d);
  assert.ok(SLOTS.every(s => g.priv(1).outfit[s] === -1));
  play(g, [1], () => bestOutfit(tray, req));
  const { look, chosen } = lookOf(req, tray, bestOutfit(tray, req));
  assert.equal(g.result().scores[1], starsFor(look, chosen, req).stars);
  const run = () => { const h = mk(4, 12); play(h, [1, 2, 3, 4], (p, t2, r2) => p % 2 ? bestOutfit(t2, r2) : sloppy(p, t2)); return JSON.stringify(h.result()); };
  assert.equal(run(), run());
  const h = mk(4, 12); let max = 0; while (!h.over) { h.step(0.05); max = Math.max(max, JSON.stringify(h.state()).length); }
  assert.ok(max < 1100, `state ${max} bytes`);
});

test('the room plays whole matches of it with bots (Halloween forced on)', () => {
  for (const n of [1, 2, 3, 4]) {
    const W = world({ seed: 60 + n }), ph = [withBots(W.phone())];
    ph[0].send({ t: 'create' }); const code = ph[0].room.code;
    for (let i = 1; i < n; i++) { const p = withBots(W.phone()); p.send({ t: 'join', code }); ph.push(p); }
    ph[0].send({ t: 'opt', key: 'holiday', value: 'halloween' }); ph[0].send({ t: 'opt', key: 'mode', value: 'marathon' }); ph[0].send({ t: 'opt', key: 'pool', value: [meta.id] }); ph[0].send({ t: 'opt', key: 'rounds', value: 1 });
    ph[0].send({ t: 'start' });
    assert.ok(W.run(5 * 60 * 1000, () => ph[0].phase === 'results'), `${n}: reached results`);
    const res = ph[0].last.phase.result;
    assert.equal(ph[0].last.phase.game, meta.id); assert.equal(res.order.flat().length, n);
    assert.ok(Object.values(res.scores).every(v => v >= 1), `bots dressed: ${JSON.stringify(res.scores)}`);
  }
});
