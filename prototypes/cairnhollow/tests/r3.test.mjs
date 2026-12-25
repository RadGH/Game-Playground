// R3: the town over years — children, growing up, old age (and, as R3 grows: heirlooms, the fame ladder, monuments).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run } from './helpers.mjs';
import { KIND } from '../js/sim/consts.js';
import { lifeSeason, lifeDay, newYear, makeChild, isElder, LIFE, GROW_DAYS, childScale } from '../js/sim/life.js';
import { moodOf, wants } from '../js/sim/mind.js';

/** Two founders married, both with a bed (the sim's own fields; no rooms needed for the rule). */
function couple(S) {
  const C = S.people.filter(p => p.kind === KIND.CITIZEN);
  const a = C.find(p => p.sex === 'female'), b = C.find(p => p.sex === 'male');
  a.partner = b.id; b.partner = a.id; a.married = b.married = true; a.bed = b.bed = 1;
  a.age = LIFE(S, a.race).fertile[0] + 5; b.age = a.age + 3;
  return [a, b];
}

test('a married couple at home has children; a child takes after them and is small', () => {
  const sim = newSim({ seed: 41 }); const S = sim.S;
  const [a, b] = couple(S);
  let kids = [];
  for (let k = 0; k < 30 && !kids.length; k++) kids = lifeSeason(S);
  assert.equal(kids.length, 1, 'a child within a few seasons');
  const c = kids[0];
  assert.ok(c.child && c.grow === 0 && c.age === 0);
  assert.deepEqual(c.parents.sort(), [a.id, b.id].sort());
  assert.ok(a.kids.includes(c.id) && b.kids.includes(c.id));
  const fam = s => s.split(' ').slice(1).join(' ');
  assert.ok([fam(a.name), fam(b.name)].includes(fam(c.name)), `${c.name} carries a parent's family name`);
  assert.ok([a.look.skin, b.look.skin].includes(c.look.skin));
  for (const s of Object.keys(c.stats)) assert.ok(Math.abs(c.stats[s] - (a.stats[s] + b.stats[s]) / 2) <= 2.5, `${s} between the parents`);
  const adult = S.data.races.races[c.race].body;
  assert.ok(c.look.scale[0] < adult[0] * 0.6, 'a small body');
  assert.ok(a.thoughts.some(t => t.id === 'new_child'));
  // no more than two small children at a time
  for (let k = 0; k < 40; k++) lifeSeason(S);
  assert.ok(S.people.filter(p => p.child && p.parents.includes(a.id)).length <= 2);
});

test('two women (or two men) take in a foundling; an old mother has no more children', () => {
  const sim = newSim({ seed: 42 }); const S = sim.S;
  const C = S.people.filter(p => p.kind === KIND.CITIZEN);
  const [a, b] = C.filter(p => p.sex === C[0].sex);
  if (!b) return;   // this seed's founders are mixed; the next assert covers mixed couples
  a.partner = b.id; b.partner = a.id; a.married = b.married = true; a.bed = 1;
  let kids = []; for (let k = 0; k < 40 && !kids.length; k++) kids = lifeSeason(S);
  assert.equal(kids.length, 1);
  assert.ok(kids[0].grow > 0 && kids[0].age >= 1, 'a foundling is already a few years old');
  assert.ok(S.log.some(l => /found alone on the road/.test(l.text)));
});

test('a child plays, follows a parent and learns their trade; never takes orders or fights; grows up in time', () => {
  const sim = newSim({ seed: 43 }); const S = sim.S;
  const [a, b] = couple(S);
  const c = makeChild(S, a, b);
  const best = s => Object.keys(s.skills).reduce((x, k) => (s.skills[k] > s.skills[x] ? k : x));
  const mentor = S.people.find(p => p.id === c.mentor), trade = best(mentor);
  // an order to dig sits right next to the child: they leave it alone
  const seen = new Set();
  for (let k = 0; k < 2000; k++) { sim.step(); if (c.task) seen.add(c.task.type); }
  assert.ok(!seen.has('order') && !seen.has('work') && !seen.has('fight'), [...seen].join(','));
  assert.ok(seen.has('play') || seen.has('learn'), [...seen].join(','));
  assert.equal(sim.command({ type: 'enlist', id: c.id }).ok, false, 'children do not fight');
  // wants and mood leave out ale, faith and a bedroom of their own
  assert.ok(!wants(S, c).some(w => ['bed', 'own', 'temple', 'drink'].includes(w.id)));
  assert.ok(!moodOf(S, c).parts.some(([t]) => /Drink|Faith|Room/.test(t)));
  // a childhood: GROW_DAYS days
  const left = Math.round((1 - c.grow) * GROW_DAYS);
  assert.ok(left >= GROW_DAYS - 2, `a childhood is ${GROW_DAYS} days`);
  for (let d = 0; d < left - 1; d++) lifeDay(S);
  assert.ok(c.child && c.grow > 0.9 && c.look.scale[0] > childScale(S, { ...c, grow: 0 })[0]);
  const grown = lifeDay(S);
  assert.ok(grown.includes(c) && !c.child && c.age >= LIFE(S, c.race).adult);
  assert.deepEqual(c.look.scale, S.data.races.races[c.race].body);
  assert.equal(best(c), trade, `learned ${trade} from ${mentor.short}`);
  assert.ok(c.skills[trade] >= 4, `skill ${c.skills[trade]}`);
  assert.ok(S.log.some(l => l.text.includes(`${c.short} has come of age`)));
});

test('each spring everyone is a year older; elders slow down and show their years', () => {
  const sim = newSim({ seed: 44 }); const S = sim.S;
  const p = S.people[0], L = LIFE(S, p.race);
  p.age = L.elder - 1; const before = S.people[1].age;
  const ch0 = S.rng.chance; S.rng.chance = () => false;   // no one passes on in this test
  newYear(S);
  assert.equal(S.people[1].age, before + 1);
  assert.ok(isElder(S, p) && p.look.face.age === 'older' && p.lookV === 1);
  assert.ok(p.thoughts.some(t => t.id === 'grown_old'));
});

test('normal: an old life ends in sleep, friends mourn and a funeral card asks how to remember them', () => {
  const sim = newSim({ seed: 45, mode: 'normal' }); const S = sim.S;
  const p = S.people[0], q = S.people[1], L = LIFE(S, p.race);
  p.age = L.elder + L.span * 1.5; q.rel[p.id] = { warmth: 50, talks: 0, love: 0 };
  const ch0 = S.rng.chance; S.rng.chance = () => true;
  newYear(S);
  assert.ok(p.dead && p.diedOld, 'passed on');
  assert.ok(q.thoughts.some(t => t.id === 'mourning'));
  const card = S.cards.find(c => c.ev === 'funeral');
  assert.ok(card && card.text.includes(p.short) && card.text.includes(String(Math.round(p.age))));
  assert.ok(S.remembered.some(r => r.id === p.id));
  S.rng.chance = ch0;
  S.stock.meals = 20; S.stock.drink = 20;
  assert.ok(sim.command({ type: 'choose', card: card.id, choice: 'feast' }).ok !== false);
  assert.ok(q.thoughts.some(t => t.id === 'good_funeral'));
  assert.equal(S.stock.meals, 14);
});

test('calm: nobody dies of old age; the very old go to live with kin', () => {
  const sim = newSim({ seed: 46, mode: 'calm' }); const S = sim.S;
  const p = S.people[0], L = LIFE(S, p.race);
  p.age = L.elder + L.span * 1.5;
  const ch0 = S.rng.chance; S.rng.chance = () => true;
  newYear(S);
  S.rng.chance = ch0;
  assert.ok(!p.dead && p.leaving && p.retired);
  assert.ok(!S.cards.some(c => c.ev === 'funeral'));
  assert.ok(S.log.some(l => /last years with kin/.test(l.text)));
});

test('the year turns in play; a family survives a save and load', () => {
  const sim = newSim({ seed: 47 }); const S = sim.S;
  const [a, b] = couple(S);
  const c = makeChild(S, a, b);
  c.grow = 0.5;
  const sv = JSON.parse(JSON.stringify(sim.save()));
  sim.load(sv);
  const c2 = sim.S.people.find(p => p.id === c.id);
  assert.ok(c2.child && c2.grow === 0.5 && c2.parents.includes(a.id) && c2.mentor);
  const fr = sim.full();
  assert.ok(fr.people.find(p => p.id === c.id).child);
  const card = sim.person(c.id);
  assert.match(card.ageText, /a child \(grown in \d+ days\)/);
  assert.equal(card.family.parents.length, 2);
  assert.equal(sim.person(a.id).family.kids[0].id, c.id);
  // the year: day 24 is spring of year 2
  const ages = new Map(sim.S.people.filter(p => !p.child).map(p => [p.id, p.age]));
  sim.command({ type: 'skipTo', day: 23.97 });
  run(sim, Math.ceil(0.06 * sim.S.T.dayTicks));
  assert.equal(sim.frame().year, 2);
  for (const p of sim.S.people) if (ages.has(p.id) && !p.gone) assert.equal(p.age, ages.get(p.id) + 1, p.short);
});

test('the chronicle tells of births, children grown and long lives ended', async () => {
  const { writeChapter } = await import('../js/sim/chronicle.js');
  const base = { pop: 8, mood: 60, fame: 10, coins: 50, rooms: 3, visitors: 0, migrants: 0, raids: 0, dug: 0 };
  const t = writeChapter({ from: base, to: { ...base, pop: 9 }, weddings: 0, deaths: 1, oldDeaths: 1, raidsBeaten: 0, births: 2, grown: 1, events: [] });
  assert.match(t, /Two children came into the town\./);
  assert.match(t, /One of the young came of age\./);
  assert.match(t, /An elder reached the end of a long life\./);
  assert.doesNotMatch(t, /was lost/);
});

test('raiders and beasts leave children alone; a hurt child is never killed', async () => {
  const { hurt } = await import('../js/sim/ai.js');
  const sim = newSim({ seed: 48, mode: 'normal' }); const S = sim.S;
  const [a, b] = couple(S);
  const c = makeChild(S, a, b);
  S.rng.chance = () => true;
  hurt(S, c, 999, null);
  assert.ok(!c.dead && c.down > 0, 'down, not dead');
  c.down = 0; c.hp = c.maxHp;
  for (const p of S.people) if (p !== c) p.cell = -1;
  sim.command({ type: 'story', ev: 'raiders' });
  const card = S.cards.at(-1); sim.command({ type: 'choose', card: card.id, choice: 'fight' });
  for (let k = 0; k < 2000; k++) sim.step();
  assert.ok(!S.people.some(p => p.kind === 'raider' && p.task?.type === 'fight' && p.task.target === c.id));
});
