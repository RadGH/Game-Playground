// Progress: the save, the Grimoire (buying pages, tiers), levels, discoveries, upgrades, boons.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  freshSave, buyPage, pageRefusal, tierOpen, recordLevel, discover, earn, levelOpen, starTotal,
  buyUpgrade, upgradeCost, buyBoon, realmMana, loadSave, unitDamage,
} from '../js/game/progress.js';
import { rawCopy } from './helpers.mjs';

const raw = rawCopy();
const G = raw.grimoire;
const pagesOfTier = (t) => G.pages.filter(p => p.tier === t && !p.free);

test('a fresh save owns exactly the free pages and nothing else', () => {
  const s = freshSave(G);
  const free = G.pages.filter(p => p.free).map(p => p.id);
  assert.ok(free.length > 0);
  assert.deepEqual([...s.pages].sort(), [...free].sort());
  assert.equal(s.essence, 0);
  assert.deepEqual(s.discoveries, []);
});

test('loadSave without a browser falls back to a fresh save', () => {
  const s = loadSave(G);
  assert.deepEqual(s.pages.sort(), freshSave(G).pages.sort());
});

test('buyPage refuses when too poor, and works (and charges) when affordable', () => {
  const s = freshSave(G);
  const p = pagesOfTier(1)[0];
  s.essence = p.cost - 1;
  const no = buyPage(s, G, p.id);
  assert.equal(no.ok, false);
  assert.equal(s.essence, p.cost - 1, 'nothing taken');
  assert.ok(!s.pages.includes(p.id));
  s.essence = p.cost + 5;
  assert.equal(buyPage(s, G, p.id).ok, true);
  assert.equal(s.essence, 5);
  assert.ok(s.pages.includes(p.id));
  assert.equal(buyPage(s, G, p.id).ok, false, 'cannot buy twice');
  assert.equal(buyPage(s, G, 'spell:nope').ok, false, 'unknown page');
});

test('buyPage refuses a page whose tier is still locked, however rich you are', () => {
  const s = freshSave(G);
  s.essence = 1e6;
  const p = pagesOfTier(2)[0];
  assert.equal(tierOpen(s, G, 2), false);
  const r = buyPage(s, G, p.id);
  assert.equal(r.ok, false);
  assert.ok(pageRefusal(s, G, p.id));
  assert.equal(s.essence, 1e6);
});

test('tier rule: tier 1 is open from the start; tier t opens after owning opensAt[t] non-free pages of tier t-1', () => {
  const s = freshSave(G);
  s.essence = 1e6;
  assert.ok(tierOpen(s, G, 0) && tierOpen(s, G, 1));
  const need = G.opensAt[2];
  const t1 = pagesOfTier(1);
  for (let k = 0; k < need - 1; k++) buyPage(s, G, t1[k].id);
  assert.equal(tierOpen(s, G, 2), false, `one short of ${need}`);
  buyPage(s, G, t1[need - 1].id);
  assert.equal(tierOpen(s, G, 2), true);
  assert.equal(tierOpen(s, G, 3), false, 'the next tier still needs its own pages');
  assert.equal(buyPage(s, G, pagesOfTier(2)[0].id).ok, true);
});

test('the tier rule reads grimoire.json opensAt (opensAt[2] = 1 in a copy)', () => {
  const g = structuredClone(G);
  g.opensAt[2] = 1;
  const s = freshSave(g);
  s.essence = 1e6;
  buyPage(s, g, pagesOfTier(1)[0].id);
  assert.equal(tierOpen(s, g, 2), true);
});

test('a page price is read from grimoire.json (cost 3 in a copy)', () => {
  const g = structuredClone(G);
  const p = g.pages.find(p => p.tier === 1 && !p.free);
  p.cost = 3;
  const s = freshSave(g);
  s.essence = 3;
  assert.equal(buyPage(s, g, p.id).ok, true);
  assert.equal(s.essence, 0);
});

test('recordLevel pays essence once per star, once for the first clear, and unlocks the reward page', () => {
  const s = freshSave(G);
  const level = raw.levels.acts[0].levels[0];
  assert.ok(level.reward && !s.pages.includes(level.reward), 'reward not owned yet');
  const g1 = recordLevel(s, level, { won: true, stars: [true, false, true], secs: 50 });
  assert.equal(g1.firstClear, true);
  assert.equal(g1.newStars, 2);
  assert.ok(g1.essence > 0);
  assert.equal(s.essence, g1.essence);
  assert.equal(g1.reward, level.reward);
  assert.ok(s.pages.includes(level.reward));
  // the same result again pays nothing
  const g2 = recordLevel(s, level, { won: true, stars: [true, false, true], secs: 40 });
  assert.equal(g2.essence, 0);
  assert.equal(g2.reward, null);
  assert.equal(s.levels[level.id].best, 40, 'best time kept');
  // a new star pays just that star
  const g3 = recordLevel(s, level, { won: true, stars: [true, true, false], secs: 60 });
  assert.equal(g3.newStars, 1);
  assert.ok(g3.essence > 0 && g3.essence < g1.essence);
  assert.deepEqual(s.levels[level.id].stars, [true, true, true], 'stars are the best of all tries');
  assert.equal(starTotal(s), 3);
  assert.equal(s.levels[level.id].plays, 3);
});

test('a lost level pays nothing and opens nothing', () => {
  const s = freshSave(G);
  const act = raw.levels.acts[0];
  const g = recordLevel(s, act.levels[0], { won: false, stars: [], secs: 10 });
  assert.equal(g.essence, 0);
  assert.equal(s.essence, 0);
  assert.equal(levelOpen(s, act, 1), false);
  recordLevel(s, act.levels[0], { won: true, stars: [true, false, false], secs: 10 });
  assert.equal(levelOpen(s, act, 0), true);
  assert.equal(levelOpen(s, act, 1), true);
  assert.equal(levelOpen(s, act, 2), false);
});

test('every level reward is a grimoire page', () => {
  for (const lv of raw.levels.acts.flatMap(a => a.levels)) if (lv.reward) assert.ok(G.pages.some(p => p.id === lv.reward), lv.reward);
});

test('discover pays its essence once; unknown ids pay nothing', () => {
  const s = freshSave(G);
  const [id, d] = Object.entries(raw.discoveries.list)[0];
  assert.equal(discover(s, raw.discoveries, id), d.essence);
  assert.equal(s.essence, d.essence);
  assert.equal(discover(s, raw.discoveries, id), 0);
  assert.equal(s.essence, d.essence);
  assert.equal(discover(s, raw.discoveries, 'no-such-discovery'), 0);
  // the essence comes from discoveries.json
  const copy = structuredClone(raw.discoveries);
  copy.list[id].essence = 37;
  assert.equal(discover(freshSave(G), copy, id), 37);
});

test('earn rounds and ignores nothing-or-less', () => {
  const s = freshSave(G);
  assert.equal(earn(s, 2.6), 3);
  assert.equal(earn(s, -5), 0);
  assert.equal(s.essence, 3);
  assert.equal(s.essenceTotal, 3);
});

test('spell upgrades need the spell, cost what the table says, and stop at the max', () => {
  const s = freshSave(G);
  s.essence = 1e6;
  const spell = G.pages.find(p => p.free && p.id.startsWith('spell:')).id.split(':')[1];
  assert.equal(buyUpgrade(s, G, 'meteor').ok, false, 'not learned');
  for (let k = 0; k < G.upgrades.max; k++) {
    const c = upgradeCost(s, G, spell);
    const before = s.essence;
    assert.equal(buyUpgrade(s, G, spell).ok, true);
    assert.equal(before - s.essence, c);
  }
  assert.equal(s.spellLevels[spell], G.upgrades.max);
  assert.equal(upgradeCost(s, G, spell), null);
  assert.equal(buyUpgrade(s, G, spell).ok, false);
});

test('boons raise the realm mana numbers by their step', () => {
  const s = freshSave(G);
  const base = realmMana(s, G);
  s.essence = 1e6;
  assert.equal(buyBoon(s, G, 'manaCap').ok, true);
  assert.equal(realmMana(s, G).max, base.max + G.boons.manaCap.step);
  s.essence = 0;
  assert.equal(buyBoon(s, G, 'manaRegen').ok, false, 'too poor');
});

test('Sharper steel adds 10% a level', () => {
  const g = raw.grimoire;
  assert.equal(unitDamage({ boons: {} }, g), 1);
  assert.ok(Math.abs(unitDamage({ boons: { unitDamage: 3 } }, g) - 1.3) < 1e-9);
});
