import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeRequest, dealTray, lookOf, starsFor, meets, bestOutfit, maxStars, SLOTS, PARTS, NONE_OK, LEVELS, SHOW_S, VOTE_S, REVEAL_S, QUICK } from '../js/games/monster-makeover/sim.js';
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
  for (const p of pids) { const o = how(p, g.tray, req); for (const s of SLOTS) if (o[s] != null && o[s] >= 0) g.act(p, 'wear', { s, i: o[s] }); g.act(p, 'done', true); }
  let t = 0, voted = false;
  while (!g.over && t < meta.seconds + 5) { const st = g.state(); if (st.phase === 'vote' && !voted) { voted = true; for (const p of pids) { const m = priv(g, p).mine; g.act(p, 'vote', vote(p, m, st.show.length)); } } g.step(0.05); t += 0.05; }
  return t;
}
const sloppy = (p, tray) => Object.fromEntries(SLOTS.map((s, j) => [s, (p + j) % tray[s].length]));

test('a Halloween holiday game, offered only in its season', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(eligible(3, [], 'halloween').includes(meta.id)); assert.ok(!eligible(3, [], null).includes(meta.id)); assert.ok(eligible(1, [], 'halloween').includes(meta.id));
  assert.ok(meta.how.length >= 2 && meta.how.length <= 3, 'a short how-to'); assert.match(meta.blurb, /!$/);
  for (const d of Object.keys(LEVELS)) { assert.ok(LEVELS[d].dress + 4 * SHOW_S + VOTE_S + REVEAL_S <= meta.seconds, d); assert.ok(LEVELS[d].dress >= 36, 'M4: no longer short'); }
});

test('the request: wishes on different slots, all reachable from THE tray, which is the same for everyone; a "NO" wish only on Tricky', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let seed = 1; seed <= 40; seed++) {
    const L = LEVELS[d], rng = makeRng(seed), req = makeRequest(rng, L);
    assert.equal(req.wishes.length, L.wishes); assert.equal(new Set(req.wishes.map(w => w.s)).size, L.wishes, 'one wish a slot');
    assert.equal(req.wishes.some(w => w.none), L.no, `${d}: NO wish`);
    assert.equal(req.style, undefined, 'M4: no style to juggle');
    for (const w of req.wishes) assert.ok(!meets(req.base, w), `${d} ${seed}: the client does not walk in already meeting ${JSON.stringify(w)}`);
    const tray = dealTray(rng);
    for (const s of SLOTS) { assert.equal(tray[s].length, Object.keys(PARTS[s]).length + (NONE_OK.has(s) ? 1 : 0)); assert.equal(new Set(tray[s]).size, tray[s].length); }
    assert.equal(starsFor(lookOf(req, tray, bestOutfit(tray, req)), req), maxStars(req), `${d} ${seed}: all wishes reachable`);
  }
  const g = mk(3, 2); assert.deepEqual(g.init().tray, g.tray, 'one tray, sent to everyone');
});

test('stars: one per wish met, nothing else', () => {
  const req = { wishes: [{ s: 'eyes', v: '3' }, { s: 'hat', any: true }, { s: 'horns', none: true }], base: { fur: 'grey', eyes: '2', horns: 'big', hat: 'none', mouth: 'oh', extra: 'none' } };
  const look = { fur: 'pink', eyes: '3', horns: 'none', hat: 'bow', mouth: 'smile', extra: 'scarf' };
  assert.equal(starsFor(look, req), 3); assert.equal(starsFor({ ...look, eyes: '2' }, req), 2); assert.equal(starsFor(req.base, req), 0);
});

test('M4: the Quick ribbon goes to the FIRST to press DONE with every wish met (not merely the first to finish)', () => {
  const g = mk(3, 9), req = g.init().req, best = bestOutfit(g.tray, req);
  g.act(1, 'done', true);                                         // done first, but nothing dressed
  for (let i = 0; i < 20; i++) g.step(0.05);
  for (const s of SLOTS) if (best[s] >= 0) { g.act(2, 'wear', { s, i: best[s] }); g.act(3, 'wear', { s, i: best[s] }); }
  g.act(3, 'done', true); g.step(0.05); g.act(2, 'done', true);
  assert.equal(g.state().quick, 3);
  assert.ok(g.events.some(e => e.e === 'quick' && e.pid === 3));
  g.act(3, 'wear', { s: req.wishes[0].s, i: -1 });                // changing your mind after DONE takes you out of the running
  assert.equal(g.state().quick, 2);
  while (!g.over) g.step(0.05);
  const r = g.result();
  assert.equal(r.scores[2], maxStars(req) + QUICK + (g.state().reveal.got[2] || 0));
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

test('a careful dresser beats a sloppy one at every difficulty; your own look (or Stitch) cannot get your vote', () => {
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
});

test('solo: you race Stylist Stitch (CPU) for the ribbon — beat her to it and it is yours; dawdle and she takes it', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = mk(1, 7, d), req = g.init().req; assert.equal(g.init().cpu, 'Stylist Stitch');
    for (const x of [null, { s: 'nose', i: 0 }, { s: 'fur', i: 99 }, { s: 'fur', i: -2 }, { s: 'fur', i: 0.5 }]) g.act(1, 'wear', x);
    assert.ok(SLOTS.every(s => g.priv(1).outfit[s] === -1));
    play(g, [1], () => bestOutfit(g.tray, req));                // dressed at once: faster than Stitch
    assert.equal(g.result().scores[1], maxStars(req) + QUICK, d);
    assert.ok(g.state().reveal.who.includes('cpu'), 'Stitch walks in the mirror');
    assert.deepEqual(g.result().order, [[1]]);
    const h = mk(1, 7, d), best = bestOutfit(h.tray, req);
    for (const s of SLOTS) if (best[s] >= 0) h.act(1, 'wear', { s, i: best[s] });
    while (h.state().phase === 'dress' && h.state().left > 3) h.step(0.05);
    h.act(1, 'done', true); while (!h.over) h.step(0.05);
    const stitchFull = starsFor(h._cpu.look, req) === maxStars(req);
    assert.equal(h.result().scores[1], maxStars(req) + (stitchFull ? 0 : QUICK), `${d}: a slow full match gets the ribbon only if Stitch slipped`);
  }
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
