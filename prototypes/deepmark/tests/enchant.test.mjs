// Deepmark round D3 — the enchanter: disenchant and enchant. Pure (node):
//   node --test prototypes/deepmark/tests/enchant.test.mjs
// data/enchanting.json `tests` lists what these hold: the table's yields, no enchant past the item level's tiers, costs
// rising with item level and rarity, the shown outcomes being exactly what can roll, and the save round trip.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero } from '../js/rules/hero.js';
import { makePiece, basesBySlot } from '../js/rules/shop.js';
import { tiersOpen } from '../js/rules/affixes.js';
import { itemSlot } from '../js/rules/slots.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import {
  matsOf, matsTotal, addMats, stashMats, disenchantYield, disenchantRefusal, needsConfirm, disenchant, enchantRefusal, lineSlots, linesOf,
  enchantCost, addOptions, replaceOptions, rerollRange, canAfford, enchant, possibleStats, possiblePlus,
} from '../js/rules/enchant.js';

const { rules, D } = await bootDeepmark({ seed: 7 });
const rng = makeRng(11);
const hero = (cls = 'mage') => { const c = createHero(rules, D, { cls, name: 'Tester' }, makeRng(3)); c.gold = 1e6; addMats(c, { dust: 9999, shard: 999, heart: 99 }); return c; };
const piece = (base, rarity, ilvl, c = hero(), r = rng) => makePiece(rules, D, c, base, rarity, ilvl, r, `t-${base}-${rarity}-${ilvl}-${Math.floor(r() * 1e9)}`);
const ALL_BASES = Object.values(basesBySlot(rules, D, 40)).flat();
const someBases = (n = 24) => ALL_BASES.filter((_, i) => i % Math.max(1, Math.floor(ALL_BASES.length / n)) === 0);
/** A line is inside its item level's tiers: its tier is open at the item's level and its number inside that tier. */
function legal(item, a) {
  if (!a.dm) return true;
  const open = tiersOpen(D, a.stat, item.ilvl || 1);
  const t = open.find(x => x.n === a.dm.tier);
  assert.ok(t, `${a.stat} tier ${a.dm.tier} is not open at item level ${item.ilvl}`);
  assert.ok(a.value >= t.lo - 1e-9 && a.value <= t.hi + 1e-9, `${a.stat} ${a.value} outside ${t.lo}-${t.hi}`);
  return true;
}

test('disenchant: each rarity gives the table\'s materials, more with item level; a common piece is refused; rare and better ask first', () => {
  const E = D.enchanting.disenchant;
  assert.equal(disenchantYield(D, piece('dagger', 'normal', 5)), null);
  assert.ok(disenchantRefusal(D, piece('dagger', 'normal', 5)));
  for (const r of ['magic', 'rare', 'legendary']) {
    for (const ilvl of [1, 10, 30]) {
      const it = piece('dagger', r, ilvl), Y = disenchantYield(D, it), bonus = Math.floor(E[r].perIlvl * ilvl);
      assert.deepEqual(Y.dust, [E[r].dust[0] + bonus, E[r].dust[1] + bonus], `${r} ${ilvl} dust`);
      if (E[r].shard) assert.deepEqual(Y.shard, E[r].shard); else assert.equal(Y.shard, undefined);
      if (E[r].heart) assert.deepEqual(Y.heart, E[r].heart); else assert.equal(Y.heart, undefined);
      // what it really gives lands inside the shown range, every time
      for (let n = 0; n < 20; n++) {
        const c = hero(), it2 = piece('dagger', r, ilvl, c); c.bag = [it2]; const before = { ...matsOf(c) };
        const res = disenchant(rules, D, c, it2.id, rng, { confirmed: true });
        assert.ok(res.ok, res.why);
        for (const [k, [lo, hi]] of Object.entries(Y)) { assert.ok(res.got[k] >= lo && res.got[k] <= hi, `${k} ${res.got[k]}`); assert.equal(matsOf(c)[k], before[k] + res.got[k]); }
        assert.equal(c.bag.length, 0, 'the piece is gone');
      }
    }
    assert.equal(needsConfirm(D, piece('dagger', r, 5)), r !== 'magic');
  }
  const c = hero(), it = piece('ring', 'rare', 8, c); c.bag = [it];
  const ask = disenchant(rules, D, c, it.id, rng);
  assert.equal(ask.ok, false); assert.equal(ask.ask, true); assert.match(ask.why, /cannot be undone/);
  assert.equal(c.bag.length, 1, 'nothing broken without the yes');
  assert.equal(disenchant(rules, D, c, 'nope', rng).ok, false, 'only from the bag');
});

test('add: never a stat the item has, never past its item level\'s tiers, never a +skills line below its own level or on a slot it does not go on', () => {
  for (const base of someBases()) for (const ilvl of [1, 5, 12, 24, 40]) for (const r of ['magic', 'rare', 'legendary']) {
    const c = hero(), it = piece(base, r, ilvl, c);
    if (!it) continue;
    while (linesOf(it).length >= lineSlots(D, it)) it.affixes.pop();
    const had = new Set(it.affixes.map(a => a.stat));
    const opts = addOptions(rules, D, it);
    for (const o of opts) assert.ok(!had.has(o.stat), `${o.stat} already on ${it.name}`);
    const res = enchant(rules, D, c, it, 'add', { rng });
    if (!opts.length) { assert.equal(res.ok, false); continue; }
    assert.ok(res.ok, res.why);
    assert.ok(!had.has(res.line.stat), 'a new stat');
    assert.ok(opts.some(o => o.stat === res.line.stat), 'one of the shown outcomes');
    legal(it, res.line);
    // a skill line: only where affix-tiers.json allows it
    const P = possiblePlus(D, it);
    const pr = enchant(rules, D, c, it, linesOf(it).length < lineSlots(D, it) ? 'add' : 'replace', { plus: true, line: linesOf(it)[0]?.i, rng });
    if (!P.length || P.every(p => it.affixes.some(a => a.stat === p.stat && a !== it.affixes[linesOf(it)[0]?.i]))) continue;
    if (pr.ok) {
      const fam = D.tiers.plus[pr.line.stat], slot = it.type === 'weapon' && itemSlot(it) === 'weapon' ? 'weapon' : itemSlot(it);
      assert.ok(fam.on.includes(slot), `${pr.line.stat} on ${slot}`);
      assert.ok(fam.tiers[0][0] <= ilvl, `${pr.line.stat} at item level ${ilvl}`);
      legal(it, pr.line);
    }
  }
  // the gates, by name: '+ to all skills' never before item level 24, '+ to a tree' 12, '+ to one skill' 4
  const ring = piece('ring', 'legendary', 23);
  assert.ok(!possiblePlus(D, ring).some(p => p.stat === 'dmAll'));
  assert.ok(possiblePlus(D, piece('ring', 'legendary', 24)).some(p => p.stat === 'dmAll'));
  assert.ok(!possiblePlus(D, piece('ring', 'magic', 30)).some(p => p.stat === 'dmAll'), 'not on a magic ring');
  assert.ok(!possiblePlus(D, piece('dagger', 'rare', 3)).some(p => p.stat === 'dmSkill'));
  assert.ok(possiblePlus(D, piece('dagger', 'rare', 4)).some(p => p.stat === 'dmSkill'));
  const boots = ALL_BASES.find(k => itemSlot(piece(k, 'rare', 30)) === 'feet');
  assert.equal(possiblePlus(D, piece(boots, 'legendary', 40)).length, 0, 'boots never carry a skill line');
});

test('reroll keeps stat and tier and lands inside the tier\'s range; replace keeps the line count and changes the stat', () => {
  for (const base of someBases(12)) for (const ilvl of [3, 14, 30]) {
    const c = hero(), it = piece(base, 'rare', ilvl, c);
    if (!it) continue;
    for (const { i, a } of linesOf(it)) {
      const R = rerollRange(D, it, i);
      if (!R) { assert.equal(enchant(rules, D, c, it, 'reroll', { line: i, rng }).ok, false); continue; }
      const stat = a.stat, tier = a.dm.tier;
      for (let n = 0; n < 12; n++) {
        const res = enchant(rules, D, c, it, 'reroll', { line: i, rng });
        assert.ok(res.ok, res.why);
        assert.equal(it.affixes[i].stat, stat); assert.equal(it.affixes[i].dm.tier, tier);
        assert.ok(it.affixes[i].value >= R.lo && it.affixes[i].value <= R.hi, `${stat} ${it.affixes[i].value} in ${R.lo}-${R.hi}`);
      }
    }
    const n0 = linesOf(it).length, first = linesOf(it)[0];
    const old = first.a.stat, others = new Set(it.affixes.map(a => a.stat));
    const opts = replaceOptions(rules, D, it, first.i);
    const res = enchant(rules, D, c, it, 'replace', { line: first.i, rng });
    if (!opts.length) { assert.equal(res.ok, false); continue; }
    assert.ok(res.ok, res.why);
    assert.equal(linesOf(it).length, n0, 'the same number of lines');
    assert.notEqual(it.affixes[first.i].stat, old, 'a different affix');
    assert.ok(!others.has(it.affixes[first.i].stat), 'never one it already carries');
    legal(it, it.affixes[first.i]);
  }
});

test('costs: rise with item level and rarity; unique, set and common pieces are refused; an add needs a free line; you pay exactly the cost', () => {
  for (const s of ['add', 'reroll', 'replace']) {
    const lo = enchantCost(D, piece('dagger', 'magic', 2), s), hi = enchantCost(D, piece('dagger', 'magic', 30), s);
    assert.ok(hi.dust > lo.dust && hi.gold > lo.gold, `${s} by item level`);
    const m = enchantCost(D, piece('dagger', 'magic', 10), s), r = enchantCost(D, piece('dagger', 'rare', 10), s), l = enchantCost(D, piece('dagger', 'legendary', 10), s);
    assert.ok(m.dust < r.dust && r.dust < l.dust && m.gold < r.gold && r.gold < l.gold, `${s} by rarity`);
    assert.equal(enchantCost(D, piece('dagger', 'rare', 10), s, { plus: true }).heart, D.enchanting.enchant.plusSkills.heart);
  }
  assert.ok(enchantRefusal(D, piece('dagger', 'normal', 5)));
  assert.ok(enchantRefusal(D, { ...piece('dagger', 'legendary', 5), isUnique: true }));
  assert.ok(enchantRefusal(D, { ...piece('dagger', 'legendary', 5), setId: 'x' }));
  const c = hero(), it = piece('ring', 'magic', 10, c);
  while (linesOf(it).length < lineSlots(D, it)) assert.ok(enchant(rules, D, c, it, 'add', { rng }).ok);
  assert.equal(enchant(rules, D, c, it, 'add', { rng }).ok, false, 'no free line');
  // paying: exactly the shown cost, from the bag first then the stash
  const p = hero(); p.gold = 500; p.dm.mats = { dust: 3, shard: 0, heart: 0 }; stashMats(p).dust = 100; stashMats(p).shard = 5;
  const it2 = piece('dagger', 'rare', 6, p); while (linesOf(it2).length >= lineSlots(D, it2)) it2.affixes.pop();
  const cost = enchantCost(D, it2, 'add'), tot = matsTotal(p), gold = p.gold;
  assert.ok(canAfford(p, cost).ok);
  assert.ok(enchant(rules, D, p, it2, 'add', { rng }).ok);
  assert.equal(matsOf(p).dust, 0, 'the bag first');
  assert.equal(matsTotal(p).dust, tot.dust - cost.dust); assert.equal(matsTotal(p).shard, tot.shard - cost.shard); assert.equal(p.gold, gold - cost.gold);
  const poor = hero(); poor.dm.mats = { dust: 0, shard: 0, heart: 0 };
  const it3 = piece('dagger', 'magic', 6, poor); const before = JSON.stringify(it3);
  const no = enchant(rules, D, poor, it3, 'reroll', { line: linesOf(it3)[0].i, rng });
  assert.equal(no.ok, false); assert.match(no.why, /more arcane dust/);
  assert.equal(JSON.stringify(it3), before, 'nothing changed when you cannot pay');
});

test('the shown outcomes are exactly what can roll (1000 adds: every result in the list, every listed stat seen, every tier inside the shown ones)', () => {
  const c = hero(), base = piece('ring', 'rare', 20, c);
  while (linesOf(base).length >= lineSlots(D, base)) base.affixes.pop();
  const opts = addOptions(rules, D, base), shown = new Map(opts.map(o => [o.stat, o]));
  assert.ok(Math.abs(opts.reduce((s, o) => s + o.chance, 0) - 1) < 1e-9, 'chances add up to 1');
  for (const o of opts) assert.ok(Math.abs(o.tiers.reduce((s, t) => s + t.chance, 0) - 1) < 1e-9);
  const seen = new Set();
  for (let n = 0; n < 1000; n++) {
    const it = structuredClone(base);
    addMats(c, { dust: 100, shard: 10 }); c.gold += 500;
    const res = enchant(rules, D, c, it, 'add', { rng });
    assert.ok(res.ok, res.why);
    const o = shown.get(res.line.stat);
    assert.ok(o, `${res.line.stat} was not shown`);
    const t = o.tiers.find(x => x.n === res.line.dm.tier);
    assert.ok(t && res.line.value >= t.lo && res.line.value <= t.hi, `${res.line.stat} ${res.line.value}`);
    seen.add(res.line.stat);
  }
  for (const s of shown.keys()) assert.ok(seen.has(s), `${s} shown but never came out`);
  // every possible stat really is one the item's own maker can put there (its pool or Oathwild's rows for it)
  assert.ok(possibleStats(rules, D, base).every(s => D.tiers.families[s]));
});

test('the save: materials, the stash and an enchanted piece survive JSON (the real save is JSON.stringify of the hero)', () => {
  const c = hero(); c.gold = 900;
  const it = piece('dagger', 'rare', 9, c); c.bag = [it];
  while (linesOf(it).length >= lineSlots(D, it)) it.affixes.pop();
  assert.ok(enchant(rules, D, c, it, 'add', { rng }).ok);
  stashMats(c).shard = 7; c.dm.stash.items.push(piece('ring', 'magic', 4, c));
  const back = JSON.parse(JSON.stringify(c));
  assert.deepEqual(back.dm.mats, c.dm.mats);
  assert.equal(JSON.stringify(back.dm.stash), JSON.stringify(c.dm.stash));
  assert.equal(JSON.stringify(back.bag[0]), JSON.stringify(c.bag[0]));
  assert.ok(back.bag[0].affixes.some(a => a.ench), 'the enchanted line is marked');
  assert.equal(back.bag[0].enchanted, 1);
  assert.deepEqual(matsTotal(back), matsTotal(c));
});
