import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, RULES, EVENTS, CARDS, METERS, applyCard, windFor, perBeat, CPU } from '../js/games/storm-shelter/sim.js';

const DT = 0.05;
const make = (n, seed = 3) => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 10 + i, seat: i, name: 'P' + i })), difficulty: 'normal' });
const pidsOf = n => Array.from({ length: n }, (_, i) => 10 + i);
const add = (m, fx) => { const out = m.slice(); for (const [k, v] of Object.entries(fx)) out[METERS.indexOf(k)] += v; return out; };
/** The talking team: looks at what the storm will hit, then each player in turn plays the card that raises the lowest
 *  meter most (counting the cap of 10). (Round 12: there is no vote any more.) */
function smart(g, n) {
  let seen = -1;
  return () => {
    const st = g.state(); if (st.ph !== 'beat' || st.beat === seen) return; seen = st.beat;
    const ev = EVENTS[st.ev]; let base = add(st.m, ev.hit); base = base.map((v, i) => v + st.wind[i]);
    const m = base.slice();
    for (const p of pidsOf(n)) {
      const hand = g.priv(p).hand, used = new Set();
      for (let k = 0; k < perBeat(n); k++) {
        let pick = -1, score = -1e9;
        hand.forEach((id, i) => { if (used.has(i)) return; const mm = m.slice(); applyCard(mm, CARDS[id].fx); const s = Math.min(...mm) * 10 + mm.reduce((a, b) => a + Math.min(b, 10), 0); if (s > score) { score = s; pick = i; } });
        used.add(pick); applyCard(m, CARDS[hand[pick]].fx); g.act(p, 'play', pick);
      }
    }
  };
}
/** A team that does not talk: random cards. */
function random(g, n, rng) {
  let seen = -1;
  return () => {
    const st = g.state(); if (st.ph !== 'beat' || st.beat === seen) return; seen = st.beat;
    for (const p of pidsOf(n)) { const h = g.priv(p).hand; const picks = rng.shuffle(h.map((_, i) => i)).slice(0, perBeat(n)); for (const i of picks) g.act(p, 'play', i); }
  };
}
function run(g, bot) { let steps = 0; while (!g.over && steps < meta.seconds / DT + 5) { bot?.(); g.step(DT); g.events.splice(0); steps++; } return steps; }
function checkResult(g, n) {
  const r = g.result();
  assert.ok(r.coop && typeof r.coop.success === 'boolean'); assert.equal(r.order.length, 1);
  assert.deepEqual([...r.order[0]].sort(), pidsOf(n)); assert.equal(Object.keys(r.scores).length, n); assert.equal(r.unit, meta.unit);
  return r;
}

test('the deck: 40+ events with 2-3 choices; every hit and choice uses real meters; no free choices', () => {
  assert.ok(EVENTS.length >= 40, `${EVENTS.length} events`);
  for (const e of EVENTS) {
    assert.ok(e.t && e.d && e.a); assert.ok(e.ch.length >= 2 && e.ch.length <= 3, e.t);
    const hit = Object.values(e.hit).reduce((a, b) => a + b, 0); assert.ok(hit <= -2 && hit >= -3, `${e.t} hit ${hit}`);
    for (const c of e.ch) { for (const k of Object.keys(c.fx)) assert.ok(METERS.includes(k)); const s = Object.values(c.fx).reduce((a, b) => a + b, 0); assert.ok(s <= 1 && s >= -1, `${e.t}: ${c.l}`); }
  }
  for (const c of Object.values(CARDS)) for (const k of Object.keys(c.fx)) assert.ok(METERS.includes(k) || k === 'low');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): nobody plays — the shelter falls early, a loss`, () => {
  const g = make(n, 40 + n), steps = run(g);
  assert.ok(g.over); assert.ok(steps < meta.seconds / DT);
  const r = checkResult(g, n); assert.equal(r.coop.success, false);
  assert.ok(g.state().m.some(v => v === 0));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a team that talks it over survives; one that plays at random usually does not`, () => {
  let ok = 0, lucky = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const g = make(n, seed * 31 + n), steps = run(g, smart(g, n));
    assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
    const r = checkResult(g, n); if (r.coop.success) ok++;
    if (r.coop.success) assert.ok(Object.values(r.scores).every(s => s > 0), 'everyone contributed');
    const h = make(n, seed * 31 + n); run(h, random(h, n, makeRng(seed))); if (h.result().coop.success) lucky++;
  }
  assert.ok(ok >= 15, `talking team survived ${ok}/20`);
  assert.ok(lucky <= (n === 1 ? 14 : 8), `random team survived ${lucky}/20`);   // solo: Bramble plays well, so it carries half the team
});

test('a meter tops out at 10, and the extra is not credited', () => {
  const m = [9, 5, 5]; assert.equal(applyCard(m, { heat: 3 }), 1); assert.deepEqual(m, [10, 5, 5]);
  const m2 = [4, 2, 7]; assert.equal(applyCard(m2, { low: 2 }), 2); assert.deepEqual(m2, [4, 4, 7]);
  const m3 = [5, 10, 5]; assert.equal(applyCard(m3, { roof: 3, food: -1 }), 0); assert.deepEqual(m3, [5, 10, 4]);
});

test('one thing to do: the incoming hit is shown and lands as shown; the beat ends early once everyone has played', () => {
  const g = make(3, 4), [a, b, c] = pidsOf(3);
  while (g.state().ph !== 'beat') g.step(DT);
  const st = g.state(), ev = EVENTS[st.ev];
  assert.equal(st.votes, undefined, 'no vote any more');
  g.act(a, 'vote', 1); g.act(a, 'play', 99); g.act(a, 'nope', 1);     // ignored
  assert.ok(g.state().bl > 1);
  for (const p of [a, b, c]) g.act(p, 'play', 0);
  assert.ok(g.state().bl <= 1, 'everyone in: ends early');
  let ev2 = []; for (let i = 0; i < 20 && !ev2.length; i++) { g.step(DT); ev2 = g.events.splice(0).filter(e => e.e === 'resolve'); }
  assert.equal(ev2[0].played.length, 3);
  // what landed = the hit + the wind + what the cards added (each card's own net change), nothing else
  const cardNet = ev2[0].played.reduce((s, [, id]) => s + Object.values(CARDS[id].fx).reduce((x, y) => x + y, 0), 0);
  const hit = Object.values(ev.hit).reduce((x, y) => x + y, 0) + st.wind.reduce((x, y) => x + y, 0);
  const capped = ev2[0].played.some(([, id, got]) => got < Object.values(CARDS[id].fx).filter(v => v > 0).reduce((x, y) => x + y, 0));
  if (!capped) assert.equal(ev2[0].d.reduce((x, y) => x + y, 0), hit + cardNet);
  // nobody plays: the hit still lands
  const h = make(2, 4); while (h.state().ph !== 'beat') h.step(DT);
  let r = []; while (!r.length) { h.step(DT); r = h.events.splice(0).filter(e => e.e === 'resolve'); }
  assert.equal(r[0].played.length, 0); assert.ok(r[0].d.reduce((x, y) => x + y, 0) < 0);
});

test('hands are private and refill; everyone (solo too) plays ONE card; tapping another switches, the same takes it back', () => {
  const g = make(1, 8), p = 10;
  while (g.state().ph !== 'beat') g.step(DT);
  assert.equal(g.priv(p).hand.length, RULES.hand); assert.equal(g.init().per, 1);
  g.act(p, 'play', 0); g.act(p, 'play', 2); assert.deepEqual(g.priv(p).play, [2]);
  g.act(p, 'play', 2); assert.deepEqual(g.priv(p).play, [], 'tap again to take it back');
  const st = JSON.stringify(g.state()); assert.ok(!st.includes('hand'));
  const t = make(2, 8); while (t.state().ph !== 'beat') t.step(DT);
  t.act(10, 'play', 0); t.act(10, 'play', 1); assert.deepEqual(t.priv(10).play, [1]);
  let r = []; while (!r.length) { t.step(DT); r = t.events.splice(0).filter(e => e.e === 'resolve'); }
  assert.equal(t.priv(10).hand.length, RULES.hand, 'refilled');
});

test('M4 bug: a new team is no longer flattened in the first beats (avg game was 18 s of 75) — nobody playing still lasts past beat 3', () => {
  for (const n of [1, 2, 3, 4]) for (let seed = 1; seed <= 10; seed++) {
    const g = make(n, seed); let beatsLived = 0;
    while (!g.over) { g.step(DT); for (const e of g.events.splice(0)) if (e.e === 'resolve') beatsLived++; }
    assert.ok(beatsLived >= 3, `${n}p seed ${seed}: fell after ${beatsLived} beats with nobody playing`);
  }
  assert.ok(RULES.beat >= 7 && RULES.start + RULES.beats * RULES.beat + RULES.end <= meta.seconds, 'a whole storm fits the clock');
});

test('solo: Bramble the computer shelter-mate plays a card every beat, after seeing yours, and is not on the results', () => {
  const g = make(1, 12); assert.equal(g.init().cpu, 'Bramble');
  while (g.state().ph !== 'beat') g.step(DT);
  g.act(10, 'play', 0);
  let r = []; while (!r.length) { g.step(DT); r = g.events.splice(0).filter(e => e.e === 'resolve'); }
  assert.deepEqual(r[0].played.map(x => x[0]), [10, CPU]);
  assert.equal(g.priv(CPU).hand, undefined, 'its hand is not anybody\'s business');
  run(g, smart(g, 1)); assert.ok(!(CPU in g.result().scores));
});

test('the wind grows with the team and the storm', () => {
  assert.ok(windFor(4, 5) > windFor(2, 5)); assert.ok(windFor(3, 9) > windFor(3, 0)); assert.ok(windFor(4, 0) < windFor(4, RULES.ramp), 'builds up');
});

test('same seed, same plays, same storm', () => {
  const a = make(3, 9), b = make(3, 9), ba = smart(a, 3), bb = smart(b, 3);
  for (let i = 0; i < 800; i++) { ba(); bb(); a.step(DT); b.step(DT); }
  assert.deepEqual(a.state(), b.state());
});
