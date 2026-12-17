// R8 — Act II chapters and side paths (owner 2026-12-16: "Add more to the story utilizing our new biome assets and other
// kits … Choices could effect outcome or grant benefits for trade off … Expand the whole game"): one more chapter on each
// Act II road (Glowroot Hollow, Gallows Moor), levels re-spread, four optional side paths with a reward picked at the
// end, the glowcap's price, and officer / sergeant names that never clash inside a chapter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, loadT, play } from '../../tools/botrun.mjs';
import { progressOf, routeFor, isSide, sidePaths, sideOpen, sidesOpenAt } from '../../js/sim/route.js';
import { sideReward, SIDE_PICKS } from '../../js/sim/sides.js';
import { baseOf, chapterGear, heroStats } from '../../js/sim/items.js';
import { boonsFor, effectText, choiceOf } from '../../js/sim/choices.js';
import { nameWords } from '../../js/sim/squads.js';
import { rng } from '../../js/sim/rng.js';

const data = loadData(), T = loadT();
const chOf = id => data.chapters.chapters.find(c => c.id === id);
const ROADS = [['free', 'bond'], ['free', 'seal'], ['hold', 'crown'], ['hold', 'break']];

test('one more chapter on each Act II road, in place, on the kits; levels re-spread up to 18 (cap 20)', () => {
  assert.deepEqual(data.acts.routes.act2.free, ['brokenreach', 'underway', 'glowroot', 'bellwater']);
  assert.deepEqual(data.acts.routes.act2.hold, ['kingsway', 'gallows', 'rookhaven', 'kiln']);
  for (const id of ['glowroot', 'gallows']) {
    const c = chOf(id);
    assert.equal(c.act, 2); assert.equal(c.added, 'r8'); assert.ok(c.sections.at(-1).boss, `${id}: ends in a boss`);
    for (const k of ['intro', 'outro', 'bossScene']) assert.ok(data.story.scenes[c[k]], `${id}.${k}`);
    assert.ok(c.foeTier > c.tier && c.foeTier < c.tier + 1, `${id}: enemies between its neighbours`);
  }
  for (const [a1, a2] of ROADS) {
    const lv = routeFor(data, { act1: a1, act2: a2 }).map(id => chOf(id).level);
    assert.deepEqual(lv, [...lv].sort((a, b) => a - b), `${a1}.${a2}: levels never drop`);
    assert.deepEqual(lv.slice(8), [12, 13, 14, 15, 16, 17, 18], `${a1}.${a2}: Act II 12–15, Act III 16–18`);
    assert.ok(lv.at(-1) < data.classes.levels.length, 'under the level cap');
  }
  assert.equal(data.classes.levels.length, 20, 'the level cap stays 20');
});

test('old saves keep their place: an added Act II chapter behind one already cleared is passed by', () => {
  const act1 = data.acts.routes.act1;
  let P = progressOf(data, { done: [...act1, 'brokenreach', 'underway', 'bellwater'], choices: { act1: 'free', act2: 'bond' } });
  assert.equal(P.route[P.reached], 'halvenhold', 'past Bellwater: Glowroot is behind, open, not in the way');
  P = progressOf(data, { done: [...act1, 'brokenreach', 'underway'], choices: { act1: 'free' } });
  assert.equal(P.route[P.reached], 'glowroot', 'stopped after the Underway: Glowroot Hollow next');
  P = progressOf(data, { done: [...act1, 'kingsway', 'rookhaven'], choices: { act1: 'hold' } });
  assert.equal(P.route[P.reached], 'kiln', 'past Rookhaven: Gallows Moor behind');
  P = progressOf(data, { done: [...act1, 'kingsway'], choices: { act1: 'hold' } });
  assert.equal(P.route[P.reached], 'gallows');
});

test('side paths: optional, off every road, open once their chapter is cleared, each a story + fights + a mini-boss', () => {
  const S = sidePaths(data);
  assert.deepEqual(S.map(c => c.id).sort(), ['bonefields', 'frostwood', 'petrified', 'tidecaves']);
  const after = Object.fromEntries(S.map(c => [c.id, c.side.after]));
  assert.deepEqual(after, { tidecaves: 'saltmere', bonefields: 'spine', petrified: 'brokenreach', frostwood: 'ashfall' });
  for (const c of S) {
    for (const [a1, a2] of ROADS) assert.ok(!routeFor(data, { act1: a1, act2: a2 }).includes(c.id), `${c.id} is on no road`);
    assert.ok(!routeFor(data, {}).includes(c.id));
    assert.equal(chOf(c.side.after).act || 1, c.act || 1, `${c.id} hangs off a chapter of its own act`);
    for (const k of ['intro', 'outro']) assert.ok(data.story.scenes[c[k]], `${c.id}.${k}`);
    const fights = c.sections.filter(s => !s.boss).length, boss = c.sections.at(-1).boss;
    assert.ok(fights >= 1 && fights <= 2, `${c.id}: one or two fights`); assert.ok(data.enemies.bosses[boss], `${c.id}: a mini-boss`);
    // the mini-boss is smaller than the chapter boss of the chapter it leaves
    const main = chOf(c.side.after).sections.find(s => s.boss).boss;
    assert.ok(data.enemies.bosses[boss].hp < data.enemies.bosses[main].hp, `${boss} is a mini-boss`);
    assert.ok(Math.abs(c.level - chOf(c.side.after).level) <= 1, `${c.id}: about its chapter's level`);
    assert.equal(sideOpen(data, { done: [] }, c.id), false);
    assert.equal(sideOpen(data, { done: [c.side.after] }, c.id), true);
  }
  // never required: a hero who cleared every chapter of a road and no side path has that road's ending in reach
  for (const [a1, a2] of ROADS) {
    const road = routeFor(data, { act1: a1, act2: a2 }), story = { done: road.slice(0, -1), choices: { act1: a1, act2: a2 } };
    const P = progressOf(data, story);
    assert.equal(P.route[P.reached], road.at(-1), `${a1}.${a2}: the finale is next with no side path done`);
    assert.ok(data.acts.endings[chOf(road.at(-1)).ending], `${a1}.${a2}: ends in an ending`);
  }
  // a side path cleared never moves anyone's place on the road
  const base = { done: [...data.acts.routes.act1.slice(0, 4)], choices: {} };
  assert.equal(progressOf(data, { ...base, done: [...base.done, 'tidecaves'] }).reached, progressOf(data, base).reached);
  // the room server's view (choices + reached, no done list): open once the chapter it leaves lies behind
  const r1 = data.acts.routes.act1;
  assert.deepEqual(sidesOpenAt(data, {}, r1.indexOf('saltmere')), []);
  assert.deepEqual(sidesOpenAt(data, {}, r1.indexOf('saltmere') + 1), ['tidecaves']);
  assert.deepEqual(sidesOpenAt(data, { act1: 'free' }, r1.length + 1).sort(), ['bonefields', 'petrified', 'tidecaves']);
  assert.ok(!sidesOpenAt(data, { act1: 'hold' }, r1.length + 1).includes('petrified'), 'not off a road the host is not on');
});

test('the side-path reward: three pieces for the hero\'s class, each a different slot, Rare+ the first time, Fine+ after', () => {
  const R = data.items.rarity.map(r => r.id);
  for (const c of sidePaths(data)) for (const cls of ['vanguard', 'duelist', 'arcanist', 'warden']) for (const first of [true, false]) {
    const items = sideReward(data, { cls }, c.id, { first, rand: rng(7 + c.level) });
    assert.equal(items.length, SIDE_PICKS, `${c.id} ${cls}`);
    const bases = items.map(it => baseOf(data.items, it));
    assert.equal(new Set(bases.map(b => b.slot)).size, SIDE_PICKS, 'three different slots');
    for (const [i, b] of bases.entries()) {
      assert.ok(b.cls.includes(cls), `${b.id} fits a ${cls}`);
      assert.ok(R.indexOf(items[i].rarity) >= R.indexOf(first ? 'rare' : 'fine'), `${c.id} ${cls}: ${items[i].rarity}`);
    }
  }
  assert.deepEqual(sideReward(data, { cls: 'duelist' }, 'spine'), [], 'only a side path gives one');
});

test('the glowcap (choice 8): spell charges 25% faster in Act II, max health −10% in Act II, asked by Old Pim in Glowroot', () => {
  const C = choiceOf(data, 'glowcap');
  assert.equal(C.chapter, 'glowroot'); assert.equal(C.at, 'spot');
  assert.ok(chOf('glowroot').spots.some(s => s.choice === 'glowcap' && s.who === 'pim' && s.perHero));
  const eat = C.options.find(o => o.id === 'eat');
  assert.deepEqual(eat.gains.map(e => effectText(data, e)), ['Your spell charges 25% faster in Act II']);
  assert.deepEqual(eat.costs.map(e => effectText(data, e)), ['−10% max health in Act II']);
  const gear = chapterGear(data.items, 'warden', 7);
  const plain = heroStats(data.classes, data.items, { cls: 'warden', level: 14, gear });
  const fed = heroStats(data.classes, data.items, { cls: 'warden', level: 14, gear, boons: boonsFor(data, { glowcap: 'eat' }, 2) });
  assert.equal(fed.chargeK, 0.75); assert.equal(plain.chargeK, 1);
  assert.ok(Math.abs(fed.hp - plain.hp * 0.9) <= 1, `${fed.hp} vs ${plain.hp}`);
  assert.deepEqual(boonsFor(data, { glowcap: 'eat' }, 3), [], 'Act II only');
  assert.deepEqual(boonsFor(data, { glowcap: 'refuse' }, 2), []);
});

test('officer and sergeant names in one chapter never clash (R7 met "Brother Fenwick" and "Sergeant Fenwick")', () => {
  const speakers = new Set(Object.values(data.story.speakers).map(s => s.name).filter(Boolean).flatMap(nameWords));
  for (const ch of data.chapters.chapters) {
    const officers = [];
    for (const s of ch.sections) {
      for (const q of s.squads || []) if (q.officer?.name) officers.push(q.officer.name);
      for (const v of Object.values(s.spot?.then || {})) for (const q of v.squads || []) if (q.officer?.name) officers.push(q.officer.name);
    }
    const words = officers.map(nameWords);
    for (let i = 0; i < words.length; i++) for (let j = i + 1; j < words.length; j++) assert.ok(!words[i].some(w => words[j].includes(w)), `${ch.id}: ${officers[i]} / ${officers[j]}`);
    const taken = new Set(words.flat());
    const serg = ch.sergeants || [];
    assert.ok(serg.length >= 4, `${ch.id}: sergeants for co-op squads`);
    assert.equal(new Set(serg).size, serg.length, `${ch.id}: sergeants are all different`);
    for (const n of serg) assert.ok(!nameWords(n).some(w => taken.has(w) || speakers.has(w)), `${ch.id}: sergeant ${n} clashes with an officer or a story person`);
  }
  // the check finds the R7 clash it was written for
  assert.deepEqual(nameWords('Brother Fenwick'), nameWords('Fenwick'));
});

test('bots win both new chapters (every class alone, 2 and 4) in 2–5 minutes, and every side path', () => {
  for (const ch of ['glowroot', 'gallows', ...sidePaths(data).map(c => c.id)]) {
    const side = isSide(chOf(ch));
    for (const cls of ['vanguard', 'duelist', 'arcanist', 'warden']) {
      const { G } = play({ data, T, chapter: ch, n: 1, seed: 3, cls });
      assert.equal(G.outcome, 'won', `${ch} ${cls}`);
      if (!side) assert.ok(G.t > 120 && G.t < 330, `${ch} ${cls}: ${Math.round(G.t)} s`);
      else assert.ok(G.t > 50 && G.t < 200, `${ch} ${cls}: ${Math.round(G.t)} s (a short side path)`);
    }
    for (const n of [2, 4]) assert.equal(play({ data, T, chapter: ch, n, seed: 3 }).G.outcome, 'won', `${ch} ×${n}`);
  }
});
