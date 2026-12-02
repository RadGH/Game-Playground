// Round-2 screens fed by the REAL sim (helper B's world.js snapshot), so a shape that drifts turns this red instead of
// a screen going quietly empty: perk offers, the Farm Level progress, the woodpile view, the grouped collection, the
// fishing view and the stove's rows (the UI's own count of what the bag can cook agrees with the sim's).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFarmWorld } from '../../js/sim/world.js';
import { cookView } from '../../js/sim/cooking.js';
import { data } from '../sim/helpers.mjs';
import { createUiState } from '../../js/client/ui/state.js';
import { setNames } from '../../js/client/ui/names.js';
import { skillRows, waitingPerks, farmLevelView } from '../../js/client/ui/skills.js';
import { woodpileView } from '../../js/client/ui/woodpile.js';
import { flatCollection, findCard } from '../../js/client/ui/journal-more.js';
import { cookRows } from '../../js/client/ui/cook.js';
import { fishMeterModel } from '../../js/client/ui/fishing.js';

setNames(data);
const RAW = /[a-z]+_[a-z]|undefined|NaN|\{|\[object/;

function fed(mutate) {
  const w = createFarmWorld({ seed: 6, data });
  w.join('p1', { name: 'Robin Ash' });
  mutate?.(w.save.players.p1, w.save);
  const st = createUiState();
  st.feed(w.welcome('p1'));
  st.feed({ type: 's', t: 1, ack: 1, full: true, d: w.snapshot('p1') });
  return { w, st, ui: { data, state: st } };
}

test('skills: the sim offers a perk at level 3 and the screen shows it waiting, with names and text', () => {
  const { st } = fed(p => { p.skills.farming = { level: 3, xp: 300 }; });
  const me = st.v.me;
  assert.ok(Array.isArray(me.perkOffers), 'the sim sends perkOffers');
  const w = waitingPerks(data, me);
  assert.deepEqual(w.find(x => x.skill === 'farming'), { skill: 'farming', level: 3, options: data.skills.farming.perks['3'] });
  const farm = skillRows(data, me).find(r => r.id === 'farming');
  assert.equal(farm.perks[0].state, 'waiting');
});

test('Farm Level: the sim progress (need, next, earliest day) prints as the card numbers', () => {
  const { st } = fed();
  const fl = farmLevelView(data, st.v.farmLevel, st.v.clock);
  assert.equal(fl.level, 1);
  assert.ok(fl.nextPoints > 0 && fl.need > 0, JSON.stringify(st.v.farmLevel));
  for (const o of fl.opens) assert.ok(!RAW.test(o), o);
  const waiting = fed((p, save) => { save.farmLevel.points = 999; });
  const v = farmLevelView(data, waiting.st.v.farmLevel, waiting.st.v.clock);
  if (waiting.st.v.farmLevel.waiting) assert.ok(v.waitDay?.season, 'enough points before the earliest day: the day is named');
});

test('woodpile, collection and fishing views read straight from the snapshot', () => {
  const { st, ui } = fed((p, save) => {
    save.woodpile.batches = [{ wood: 'oak', n: 40, day: 0 }];
    p.collection = { fish: { perch: { n: 2, best: { cm: 28, kg: 0.3 }, first: 2 } }, forage: { dandelion: { n: 4, first: 1 } } };
  });
  const wp = woodpileView(data, st.v.woodpile, st.v.clock);
  assert.ok(wp && !RAW.test(wp.line), JSON.stringify(st.v.woodpile));
  assert.equal(wp.total, 40);
  const flat = flatCollection(st.v.collection);
  assert.ok(flat.perch && flat.dandelion);
  const card = findCard(ui, 'perch');
  assert.match(card.biggest, /28 cm/); assert.match(card.first, /Spring 3/);
  assert.equal(fishMeterModel(st.v.fishing).kind, null, 'not fishing: nothing on screen');
});

test('the stove: the UI and the sim agree on what the bag can cook', () => {
  const { w, st } = fed(p => {
    p.bag[10] = { item: 'egg', q: 1, n: 3 }; p.bag[11] = { item: 'oil', q: 0, n: 1 }; p.bag[12] = { item: 'flour', q: 0, n: 2 }; p.bag[13] = { item: 'milk', q: 1, n: 1 };
  });
  const p = w.save.players.p1;
  const sim = cookView(data, p, { kitchen: 'stove' });
  const mine = cookRows(data, st.v.me.bag, st.v.me.recipes, sim.slots).rows;
  for (const r of sim.rows) {
    const m = mine.find(x => x.id === r.id);
    assert.ok(m, `${r.id} listed`);
    assert.equal(m.ok, r.ok, `${r.id}: UI ${m.ok} (${m.why}) vs sim ${r.ok} (${r.why || ''})`);
  }
});

test('animals (B13): the sim view — mood word, ready items, doors per building, spaces — prints sensibly', async () => {
  const { animalView, buildingTabs } = await import('../../js/client/ui/animals.js');
  const { st, ui } = fed((p, save) => {
    save.buildings.push({ id: 'b1', kind: 'coop', plot: 'coop', built: 0, out: true, raise: false, hopper: 4 });
    save.animals.push({ id: 'a1', kind: 'chicken', name: 'Hettie', adult: true, home: 'b1', content: 82, ready: [{ item: 'egg_large', q: 2 }], today: { fed: true, pet: true } });
  });
  assert.ok(Array.isArray(st.v.animals) && st.v.animals.length === 1, JSON.stringify(st.v.animals));
  const tabs = buildingTabs(ui);
  assert.ok(tabs.some(t => t.id === 'b:b1') && tabs.some(t => t.id === 'pasture'));
  const d = animalView(ui, st.v.animals[0]);
  assert.equal(d.word, 'Happy');
  assert.match(d.gives, /ready to collect/);
  assert.ok(d.out, 'the coop doors are open: out on the pasture');
  for (const v of [d.name, d.kind, d.gives, d.word]) assert.ok(!RAW.test(v), v);
  assert.ok(st.v.ranch && 'hay' in st.v.ranch);
});

test('round-2 follow-ups (B c00931a6): friends hearts / mood reason, animal quality + price, the ledger, cook n', async () => {
  const { personView } = await import('../../js/client/ui/people.js');
  const { animalView, moveTargets } = await import('../../js/client/ui/animals.js');
  const { st, ui } = fed((p, save) => {
    p.friends.agnes = { pts: 150, level: 0, talkedDay: 0, talks: 3, gifts: [{ item: 'dandelion', q: 0, day: 0, tier: 'liked', points: 25 }], week: { n: 1, week: 0 }, giftDay: -1, known: { dandelion: 'liked' }, lastSeen: 0 };
    save.buildings.push({ id: 'b1', kind: 'coop', plot: 'coop', built: 0, out: false, raise: false, hopper: 4 });
    save.animals.push({ id: 'a1', kind: 'chicken', name: 'Hettie', adult: true, born: 0, home: 'b1', content: 82, ready: [], today: {} });
  });
  const f = st.v.friends.agnes;
  assert.ok(f && f.level >= 1, `hearts from the sim: ${JSON.stringify(f)}`);
  const pv = personView(ui, 'agnes');
  assert.equal(pv.level, f.level);
  assert.ok(pv.tiers.find(t => t.tier === 'liked').known.length >= 1, 'known likes from s.d.friends');
  assert.equal(pv.lastGift.tier, 'liked');
  assert.ok(!RAW.test(pv.reason), pv.reason);
  const a = st.v.animals[0];
  assert.ok(a.q != null && a.value > 0, JSON.stringify(a));
  const d = animalView(ui, a);
  assert.equal(d.q, 2, 'contentment 82 gives Fine products');
  assert.equal(d.value, a.value);
  assert.equal(moveTargets(ui, a).targets.length, 0, 'one coop: nowhere to move yet');
  assert.ok(Array.isArray(st.v.ledger), 'the ledger is a list (empty in solo)');
});
