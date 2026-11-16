import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, snowBot, SLOTS, OPTIONS, THEMES, fits, fitOf, filledOf, parseShow, DRESS_S, VOTE_S, N_SLOTS } from '../js/games/snowman-styling/sim.js';
import { snowmanSVG, optionIcon } from '../js/games/snowman-styling/art.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + (i + 1) })), difficulty, season: 'winter' });
/** Run a whole game with one bot per player (null = idle); returns the time it took and the biggest state. */
function play(g, bots) {
  let t = 0, big = 0;
  while (!g.over && t < meta.seconds + 3) { for (const b of bots) b?.(); g.step(0.05); t += 0.05; big = Math.max(big, JSON.stringify(g.state()).length); }
  return { t, big };
}
const placed = r => r.order.flat().sort((a, b) => a - b);
const all = n => Array.from({ length: n }, (_, i) => i + 1);

test('meta: a Winter Fair holiday game, voted, 1-4 players', () => {
  assert.equal(meta.season, 'winter'); assert.ok(meta.tags.includes('holiday')); assert.equal(meta.kind, 'ui');
  assert.equal(meta.scoring, 'vote'); assert.equal(meta.min, 1); assert.equal(meta.max, 4); assert.equal(meta.card, 'card-snowman-styling'); assert.equal(meta.css, true);
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  const words = JSON.stringify({ meta, OPTIONS, THEMES });
  assert.doesNotMatch(words, /muster|ember|veil/i);
});

test('every theme can be fully dressed: each slot has at least one piece that fits it', () => {
  for (const th of THEMES) for (let s = 0; s < N_SLOTS; s++) {
    assert.ok(OPTIONS[SLOTS[s].id].some((o, i) => fits(th, s, i)), `${th.id} has nothing for ${SLOTS[s].id}`);
  }
  for (const s of SLOTS) assert.equal(OPTIONS[s.id].length, 5, s.id);
});

test('the art draws every piece and every outfit without throwing', () => {
  const bare = snowmanSVG(new Array(N_SLOTS).fill(-1)); assert.match(bare, /^<svg/);
  for (let s = 0; s < N_SLOTS; s++) for (let i = 0; i < 5; i++) {
    const o = new Array(N_SLOTS).fill(-1); o[s] = i; assert.ok(snowmanSVG(o).length > bare.length || SLOTS[s].id === 'colour', `${SLOTS[s].id} ${i}`);
    assert.ok(optionIcon(SLOTS[s].id, i).length > 10);
  }
  assert.doesNotMatch(snowmanSVG([0, 1, 2, 3, 4, 0, 1]), /NaN|undefined/);
});

test('wear / done / vote: everything checked, nonsense ignored', () => {
  const g = mk(3);
  g.act(1, 'wear', { s: 0, i: 2 }); assert.equal(g.priv(1).outfit[0], 2);
  g.act(1, 'wear', { s: 0, i: -1 }); assert.equal(g.priv(1).outfit[0], -1, 'take a piece off');
  for (const bad of [null, 5, 'x', [], {}, { s: 7, i: 0 }, { s: -1, i: 0 }, { s: 0, i: 5 }, { s: 0, i: -2 }, { s: 0.5, i: 0 }, { s: '0', i: 1 }]) g.act(1, 'wear', bad);
  assert.deepEqual(g.priv(1).outfit, new Array(N_SLOTS).fill(-1));
  g.act(9, 'wear', { s: 0, i: 1 }); g.act(1, 'vote', 0); g.act(1, 'fly', 1); g.act(1, 'done', 'yes');
  assert.equal(g.priv(1).done, false);
  g.act(1, 'wear', { s: 1, i: 1 }); g.act(2, 'wear', { s: 1, i: 2 });          // player 3 stays bare
  for (const p of [1, 2, 3]) g.act(p, 'done', true);
  for (let k = 0; k < 20; k++) g.step(0.05);
  assert.equal(g.state().phase, 'vote', 'everyone ready: straight to the vote');
  const mine = g.priv(1).mine, bare = g.priv(3).mine;
  g.act(1, 'vote', mine); assert.equal(g.priv(1).vote, null, 'not your own');
  g.act(1, 'vote', bare); assert.equal(g.priv(1).vote, null, 'not a bare snowman');
  for (const bad of [-1, 3, 1.5, 'x', null]) g.act(1, 'vote', bad);
  assert.equal(g.priv(1).vote, null);
  g.act(1, 'wear', { s: 2, i: 1 }); assert.equal(g.priv(1).outfit[2], -1, 'no dressing once the vote is on');
});

test('the public state: no CPUs or outfits leak while dressing; rows parse back; small', () => {
  const g = mk(1, 8);
  const s = g.state(); assert.equal(s.phase, 'dress'); assert.equal(s.show, undefined);
  g.act(1, 'wear', { s: 3, i: 0 }); g.act(1, 'done', true); for (let k = 0; k < 20; k++) g.step(0.05);
  const v = g.state(); assert.equal(v.phase, 'vote'); assert.equal(v.show.length, 3, 'two CPU builders in the yard');
  assert.deepEqual(parseShow(v.show[g.priv(1).mine]), g.priv(1).outfit);
  assert.equal(v.rv, undefined, 'who built which is a secret until the reveal');
  assert.deepEqual(parseShow('0-1-1234'), [0, -1, -1, 2, 3, 4]);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole bot game ends inside the clock, every pid placed once`, () => {
  const g = mk(n, 20 + n), bots = all(n).map(p => snowBot(g, p, { fit: p === 1 ? 1 : 0.3, seed: 4 }));
  const { t, big } = play(g, bots);
  assert.ok(g.over && t <= meta.seconds, `took ${t}`);
  const r = g.result(); assert.deepEqual(placed(r), all(n)); assert.equal(r.unit, 'points');
  assert.equal(Object.keys(r.scores).length, n);
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]], 'groups best first');
  for (const grp of r.order) for (const p of grp) assert.equal(r.scores[p], r.scores[grp[0]], 'a group is a tie');
  assert.ok(big < 400, `state ${big} chars`);
  if (n === 1) assert.ok(r.cpu, 'CPU builders reported'); else assert.equal(r.cpu, undefined, 'no CPU builder competes with 2+ people (#50)');
});

test('a slow game (nobody presses ready) still ends by the clock', () => {
  for (let n = 1; n <= 4; n++) { const g = mk(n, 50 + n), { t } = play(g, []); assert.ok(g.over && t <= DRESS_S + VOTE_S + 12); assert.deepEqual(placed(g.result()), all(n)); }
});

test('solo: a well-dressed snowman beats the CPU builders; a bare one never wins', () => {
  let wins = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const g = mk(1, seed), { t } = play(g, [snowBot(g, 1, { fit: 1, seed })]);
    assert.ok(g.over && t <= meta.seconds);
    if (g.result().beat) wins++;
    const idle = mk(1, seed); play(idle, []);
    const r = idle.result(); assert.equal(r.scores[1], 0, 'a bare snowman gets no votes'); assert.equal(r.beat, false);
  }
  assert.ok(wins >= 9, `good bot won ${wins} of 12`);
});

test('solo hard CPUs dress better than easy ones', () => {
  const avg = d => { let f = 0; for (let s = 1; s <= 20; s++) { const g = mk(1, s, d); play(g, []); const st = g.state(); for (const row of st.show) f += fitOf(g._theme, parseShow(row)); } return f / 20; };
  assert.ok(avg('hard') > avg('easy'));
});

test('votes are points and the Frost Ribbon goes to exactly one best fit', () => {
  const g = mk(3, 11), th = g._theme;
  const good = SLOTS.map((_, s) => OPTIONS[SLOTS[s].id].findIndex((o, i) => fits(th, s, i)));
  good.forEach((i, s) => g.act(1, 'wear', { s, i }));                   // player 1: a perfect fit
  g.act(2, 'wear', { s: 0, i: OPTIONS.hat.findIndex((o, i) => !fits(th, 0, i)) });
  g.act(3, 'wear', { s: 0, i: OPTIONS.hat.findIndex((o, i) => !fits(th, 0, i)) });
  for (const p of [1, 2, 3]) g.act(p, 'done', true);
  for (let k = 0; k < 20; k++) g.step(0.05);
  const m = p => g.priv(p).mine;
  g.act(1, 'vote', m(2)); g.act(2, 'vote', m(1)); g.act(3, 'vote', m(1));
  play(g, []);
  const r = g.result(); assert.deepEqual(r.order[0], [1]); assert.equal(r.scores[1], 3, '2 votes + the ribbon'); assert.equal(r.scores[2], 1); assert.equal(r.scores[3], 0);
  assert.equal(fitOf(th, g._outfit[1]), N_SLOTS); assert.equal(filledOf(g._outfit[3]), 1);
});

test('same seed, same game', () => {
  const once = () => { const g = mk(2, 9); play(g, [snowBot(g, 1, { seed: 2 }), snowBot(g, 2, { fit: 0.4, seed: 3 })]); return JSON.stringify([g.result(), g.state()]); };
  assert.equal(once(), once());
  const other = () => { const g = mk(2, 10); play(g, [snowBot(g, 1, { seed: 2 }), snowBot(g, 2, { fit: 0.4, seed: 3 })]); return JSON.stringify(g.state()); };
  assert.notEqual(once(), other());
});

test('"Rival when alone" off: no builders or judges, no vote, the snowman is scored on theme fit alone', () => {
  const g = create({ seed: 3, rng: makeRng(3), players: [{ pid: 1, seat: 0, name: 'P1' }], difficulty: 'normal', rivals: false });
  assert.equal(meta.rival, true); assert.deepEqual(g.init().cpus, []); assert.deepEqual(g.init().judges, []); assert.equal(g.init().alone, true);
  const { t } = play(g, [snowBot(g, 1, { fit: 1, seed: 1 })]);
  assert.ok(g.over && t <= meta.seconds);
  const r = g.result(); assert.deepEqual(r.order, [[1]]); assert.equal(r.scores[1], N_SLOTS, 'every piece fits: 7'); assert.equal(r.cpu, undefined); assert.equal(r.beat, undefined);
  const idle = create({ seed: 3, rng: makeRng(3), players: [{ pid: 1, seat: 0, name: 'P1' }], rivals: false }); play(idle, []);
  assert.deepEqual(idle.result().order, [[1]]); assert.equal(idle.result().scores[1], 0);
  const on = create({ seed: 3, rng: makeRng(3), players: [{ pid: 1, seat: 0, name: 'P1' }], difficulty: 'normal', rivals: true });
  assert.deepEqual(on.init(), mk(1, 3).init(), 'rivals on = as before');
});

test('#50 "go away bot": with 2+ people no CPU snowman stands in the yard, so the votes go only to people', () => {
  for (const n of [2, 3, 4]) for (let seed = 1; seed <= 12; seed++) {
    const g = mk(n, seed), bots = all(n).map(p => snowBot(g, p, { fit: 0.6, seed }));
    assert.deepEqual(g.init().cpus, [], `${n} players: no builders`);
    play(g, bots);
    const st = g.state(); assert.equal(st.show.length, n, 'one snowman per person');
    assert.ok(st.rv.who.every(w => typeof w === 'number'), 'every snowman in the row belongs to a person');
    const total = Object.values(g.result().scores).reduce((a, b) => a + b, 0);
    assert.ok(total >= 1, 'the points (votes, judges, ribbon) all land on people');
  }
  const g2 = mk(2, 5); assert.equal(g2.init().judges.length, 2, 'two judges break the 1-1 vote of a pair');
});
