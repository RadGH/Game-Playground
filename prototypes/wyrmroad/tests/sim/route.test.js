// The road follows the hero's choices: Act I for everyone, Act II by the first choice, Act III by both.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergeActs, routeFor, progressOf, applyChoice, normStory, choiceAt, actOf } from '../../js/sim/route.js';

const J = f => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url)));
const fresh = () => mergeActs({ chapters: J('chapters.json'), story: J('story.json'), acts: J('acts.json'), storyActs: J('story-acts.json') });

test('Act I only until the first choice', () => {
  const D = fresh();
  assert.deepEqual(routeFor(D, {}), D.acts.routes.act1);
});

test('every pair of choices gives its own 15-chapter road, no chapter shared after Act I', () => {
  const D = fresh(), seen = new Map();
  for (const [a1, a2s] of [['free', ['bond', 'seal']], ['hold', ['crown', 'break']]]) for (const a2 of a2s) {
    const r = routeFor(D, { act1: a1, act2: a2 });
    assert.equal(r.length, 15, `${a1}.${a2}`);   // R7: eight Act I chapters; R8: + 4 in Act II, + 3 in Act III
    for (const id of r.slice(8, 12)) { if (seen.has(id)) assert.equal(seen.get(id).split('.')[0], a1, `${id} only on the ${a1} road`); seen.set(id, `${a1}.${a2}`); }
    for (const id of r.slice(12)) { assert.ok(!seen.has(id), `${id} is on one road only`); seen.set(id, `${a1}.${a2}`); }
    const last = D.chapters.chapters.find(c => c.id === r[14]);
    assert.ok(D.acts.endings[last.ending], `${a1}.${a2} ends in a named ending`);
  }
});

test('every new chapter exists once, has its scenes, and a boss', () => {
  const D = fresh(), ids = D.chapters.chapters.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const c of D.acts.chapters) {
    for (const k of ['intro', 'outro', ...(c.side ? [] : ['bossScene'])]) assert.ok(D.story.scenes[c[k]], `${c.id}.${k} → ${c[k]}`);   // (R8 side paths: no pre-boss scene)
    for (const s of c.sections) if (s.banter) assert.ok(D.story.lines[s.banter], `${c.id} banter ${s.banter}`);
    // ends in a boss fight (R7: or a choice in the street after it — Grell at his boat in Rookhaven)
    const bi = c.sections.findLastIndex(s => s.boss);
    assert.ok(bi >= 0 && c.sections.slice(bi + 1).every(s => s.spot), `${c.id} ends in a boss fight`);
    for (const sc of [c.intro, c.outro, c.bossScene].filter(Boolean)) for (const [who, what] of D.story.scenes[sc].lines) assert.ok(who === 'hero' || (who === '@ask' && typeof what === 'string') || D.story.speakers[who], `${sc}: speaker ${who}`);
  }
});

test('the choice chapters: Act I at Crownhollow, Act II at Bellwater / the Kiln', () => {
  const D = fresh();
  assert.equal(choiceAt(D, 'crownhollow').key, 'act1');
  assert.equal(choiceAt(D, 'bellwater').key, 'act2');
  assert.equal(choiceAt(D, 'kiln').key, 'act2');
  assert.equal(choiceAt(D, 'spine'), null);
  for (const sc of Object.values(D.acts.choices)) assert.ok(D.story.scenes[sc].choice, `${sc} holds a choice`);
  assert.equal(actOf(D, 'kiln'), 2); assert.equal(actOf(D, 'belltower'), 3); assert.equal(actOf(D, 'millbrook'), 1);
});

test('round-1 saves: `ending` becomes the Act I choice and the road goes on to Act II', () => {
  const D = fresh();
  const st = normStory({ reached: 5, done: D.acts.routes.act1, ending: 'free' });
  assert.equal(st.choices.act1, 'free');
  const p = progressOf(D, st);
  assert.equal(p.route[p.reached], 'brokenreach');
  assert.equal(p.act, 2);
});

test('changing the Act I choice drops the Act II choice; done chapters stay done', () => {
  const D = fresh();
  const st = normStory({ done: [...D.acts.routes.act1, 'brokenreach'], choices: { act1: 'free', act2: 'bond' } });
  applyChoice(st, 'act1', 'hold');
  assert.equal(st.choices.act2, undefined);
  assert.ok(st.done.includes('brokenreach'));
  assert.equal(progressOf(D, st).route[progressOf(D, st).reached], 'kingsway');
  applyChoice(st, 'act2', 'bond');            // not a choice on the hold road
  assert.equal(st.choices.act2, undefined);
});
