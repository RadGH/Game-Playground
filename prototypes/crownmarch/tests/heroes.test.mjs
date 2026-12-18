// Crownmarch R6 — heroes in full: the class books with the map's numbers, skills in the sim, items and the slot rule,
// shops and trade points, potions, drops, every forging recipe, brewing, the Builder's camp (temple, traps, the tower to
// level 10), the General's mercenaries (and their death with the hero), saving, the R5 fixture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeSim, data, STEP } from './setup.mjs';
import { formula, tierOf, heroSkills, skillNumbers, passives, ringHits, bookOf } from '../js/sim/skills.js';
import { forgeCheck, forgeApply, brewCheck, brewApply, slotRefusal, bagStats, rollDrop } from '../js/sim/items.js';
import { mercGrowth } from '../js/sim/mercs.js';
import { createSim } from '../js/sim/sim.js';
import { buildMarch } from '../js/sim/march.js';
import { SAVE_FORMAT } from '../js/sim/save.js';

const H = data.heroes, I = data.items;
const hdOf = (cls, level, skills = {}) => ({ cls, level, skills: { staff: 0, sword: 0, axe: 0, hand: 0, bow: 0, magic: 0, dagger: 0, elemental: 0, ...skills }, type: null });
/** A hero of a class at a level, standing at (x, z) in a fresh sim (no war bands, no grace for the test foes). */
function heroAt(cls, { level = 1, type = null, x = null, z = null, T = {}, hold = true } = {}) {
  const A = makeSim({ hero: true, heroClass: cls, heroType: type, T: { waves: 0, lairs: 0, ...T } });
  const u = A.hero; u.hd.safeUntil = 0;
  if (level > 1) { let need = 0; for (let L = 1; L < level; L++) need += 3 * (Math.trunc(3 * L * L / 2) + 100 + 15 * L); A.S.heroes.give(u, need); }
  if (x != null) { u.x = u.px = x; u.z = u.pz = z; u.slot = { x, z }; }
  if (hold) A.S.hold([u.id]);            // (he fights only what is in reach: the numbers below are the skills' alone)
  return { ...A, u };
}
const town = () => data.spec.towns[0].at;
const foe = (S, kind, x, z) => { const id = S.spawn(kind, x, z, -3); const f = S.unit(id); f.mode = 'hold'; return f; };

// ---------------------------------------------------------------- the books and their numbers
test('the map\'s level formulas and the book levels', () => {
  assert.equal(formula('L3_300', 10), 253); assert.equal(formula('L3_300', 50), 1666); assert.equal(formula('L3_300', 100), 5833);
  assert.equal(formula('L3_500', 10), 252); assert.equal(formula('L3_500', 100), 4500); assert.equal(formula('L3_500', 800), 1044000);
  assert.equal(formula('L3_1250', 25), 262); assert.equal(formula('L3_1000', 100), 2000); assert.equal(formula('L3_250h', 100), 9000);
  assert.equal(bookOf(9), 1); assert.equal(bookOf(10), 2); assert.equal(bookOf(90), 10); assert.equal(bookOf(800), 10);
  // ring: a foe 10 m out is passed by the steps within 5 m of it
  assert.equal(ringHits(H.skills.thornring.ring, 10), 7); assert.equal(ringHits(H.skills.thornring.ring, 0), 4);
});

test('every class has its book from level 1 to 10 with the map\'s numbers', () => {
  for (const cls of H.classOrder) {
    const C = H.classes[cls];
    assert.equal(C.skills.length, 5, cls);
    for (const id of C.skills) { const sk = H.skills[id]; assert.ok(sk, id); assert.equal(sk.books.length, 10, id); assert.ok(sk.books.some(t => t > 0), id); }
    // book 1 has two of the class's skills (+ Mark the Map), book 10 all five (the map's book sizes: 4 … 7 with its two map buttons)
    const at = L => heroSkills(H, hdOf(cls, L)).filter(s => s.tier > 0 && s.id !== 'spots').length;
    assert.equal(at(1), cls === 'trader' ? 2 : 2, cls + ' book 1');
    assert.equal(at(90), 5, cls + ' book 10');
  }
  const n = (id, L, cls) => skillNumbers(H, id, hdOf(cls, L));
  assert.equal(n('might', 1, 'warrior').v, 0.15); assert.equal(n('might', 90, 'warrior').v, 0.75);
  assert.deepEqual([n('crit', 10, 'warrior').mult, n('crit', 90, 'warrior').mult], [2, 4]);
  assert.equal(n('skin', 10, 'warrior').v, null);
  assert.deepEqual([20, 40, 60, 80, 90].map(L => n('skin', L, 'warrior').v), [10, 25, 75, 225, 350]);
  assert.equal(n('battlecry', 90, 'warrior').dmg, formula('L3_500', 90));
  assert.deepEqual([1, 20, 40, 60, 80].map(L => n('trueshot', L, 'ranger').chance), [0.05, 0.1, 0.15, 0.2, 0.25]);
  assert.deepEqual([30, 50, 70, 90].map(L => n('mark', L, 'ranger').v), [50, 100, 200, 300]);
  assert.deepEqual([1, 10, 40, 90].map(L => [n('servants', L, 'necromancer').life, n('servants', L, 'necromancer').mana]), [[50, 3], [265, 18], [2100, 135], [15000, 570]]);
  assert.deepEqual([20, 40, 60, 80, 90].map(L => n('souldrain', L, 'necromancer').v), [0.1, 0.2, 0.3, 0.4, 0.5]);
  assert.deepEqual([1, 20, 40, 60, 80].map(L => n('quickhands', L, 'monk').v), [0.1, 0.2, 0.3, 0.4, 0.5]);
  assert.deepEqual([20, 40, 60, 80, 90].map(L => n('evasion', L, 'monk').v), [0.1, 0.15, 0.2, 0.25, 0.3]);
  assert.deepEqual([1, 10, 40, 90].map(L => [n('heal', L, 'cleric').v, n('heal', L, 'cleric').mana]), [[15, 2], [75, 4], [800, 22], [7500, 200]]);
  assert.deepEqual([10, 30, 50, 70, 90].map(L => n('soulburn', L, 'cleric').v), [120, 500, 1200, 2750, 6000]);
  assert.deepEqual([10, 30, 50, 70, 90].map(L => n('chain', L, 'wizard').v), [250, 1100, 2800, 6000, 16000]);
  assert.deepEqual([20, 40, 60, 80, 90].map(L => n('volcano', L, 'wizard').v), [270, 1125, 2700, 5850, 15750]);
  assert.equal(n('fireball', 50, 'wizard').dmg, 1666);
  assert.deepEqual([1, 20, 40, 60, 80].map(L => n('tradeflow', L, 'trader').v), [5, 10, 15, 20, 25]);
  assert.deepEqual([20, 30, 50, 70, 90].map(L => n('goldrush', L, 'trader').v), [300, 1000, 4000, 7000, 12000]);
  // the weapon skills' own spells: the first point teaches it, 1 + skill/5 (max 20)
  assert.equal(heroSkills(H, hdOf('warrior', 1)).some(s => s.id === 'burning'), false);
  const st = heroSkills(H, hdOf('warrior', 1, { staff: 1, magic: 25, dagger: 99, bow: 100 }));
  assert.equal(st.find(s => s.id === 'burning').level, 1); assert.equal(st.find(s => s.id === 'burnrain').level, 6);
  assert.equal(st.find(s => s.id === 'manashield').level, 3); assert.equal(st.find(s => s.id === 'spray').level, 20); assert.equal(st.find(s => s.id === 'bowmastery').level, 20);
  const P = passives(H, hdOf('ranger', 90, { bow: 20 }));
  assert.equal(P.multi, 2); assert.equal(P.crit.chance, 0.25); assert.equal(P.range, 10); assert.ok(P.poison);
});

test('the class\'s main attribute gives its damage (+3 a point); the bag adds its gear', () => {
  const { u, S } = heroAt('ranger');
  S.heroCmd(u.seat, { t: 'spend', skill: 'hand' });           // agility ×4 → 4 agility
  assert.equal(u.hd.agi, 4); assert.equal(u.dmg, 10 + 3 * 4);
  const w = heroAt('warrior'); w.S.heroCmd(w.u.seat, { t: 'spend', skill: 'hand' });
  assert.equal(w.u.dmg, 10, 'a Warrior\'s agility gives no damage (strength is his)');
  w.u.hd.bag[1] = { id: 'armour3', charges: null }; w.u.hd.bag[2] = { id: 'helm1', charges: null }; w.u.hd.bag[3] = { id: 'weapon2', charges: null };
  w.S.heroes.apply(w.u);
  assert.equal(Math.round(w.u.armour), Math.round(0.5 * (4 + 10) + 100));
  assert.equal(w.u.maxHp, 150 + 10 * 10 + 1000);
  assert.equal(w.u.dmg, 10 + 3 * 10 + 100);
});

// ---------------------------------------------------------------- skills in the sim
test('casts: Fireball hits for the formula (armour does not stand against spells: the rule of the map); Chain Lightning leaps; Thorn Ring passes; servants cap at 12', () => {
  const { S, u, run } = heroAt('wizard', { level: 30, x: -300, z: 300 });
  const f = foe(S, 'troll', -290, 300); f.maxHp = f.hp = 1e7; f.regen = 0;
  const cut = 0, mult = data.rules.counters.table.magic[f.armourType];          // (R8 follow-up: spells meet no armour)
  const r = S.heroCmd(u.seat, { t: 'cast', skill: 'fireball' }); assert.ok(r.ok, r.reason);
  assert.ok(Math.abs((1e7 - f.hp) - formula('L3_300', 30) * mult * (1 - cut)) < 1, `${1e7 - f.hp}`);
  assert.equal(S.heroCmd(u.seat, { t: 'cast', skill: 'fireball' }).ok, false, 'cooldown');
  const others = [0, 1, 2].map(k => { const o = foe(S, 'troll', -285 + k * 6, 306); o.maxHp = o.hp = 1e7; return o; });
  u.hd.mana = 1e4; const r2 = S.heroCmd(u.seat, { t: 'cast', skill: 'chain', target: f.id }); assert.ok(r2.ok, r2.reason);
  assert.ok(others.every(o => o.hp < 1e7), 'the lightning reached the others');
  // a Ranger's Thorn Ring
  const R = heroAt('ranger', { level: 20, x: -300, z: 300 });
  const g = foe(R.S, 'troll', -292, 300); g.maxHp = g.hp = 1e7; g.regen = 0; g.dmg = 0;
  assert.ok(R.S.heroCmd(R.u.seat, { t: 'cast', skill: 'thornring' }).ok);
  R.run(2);
  const one = formula('L3_1250', 20) * data.rules.counters.table.magic[g.armourType];         // (no armour against spells: the map's rule)
  assert.ok((1e7 - g.hp) / one > 5.5 && (1e7 - g.hp) / one < 7.05, `passed ${(1e7 - g.hp) / one} times (up to 7 at 8 m)`);
  // the Necromancer's servants: 3 a cast, at most 12
  const N = heroAt('necromancer', { level: 50, x: -300, z: 300 }); N.u.hd.mana = 1e6;
  for (let k = 0; k < 6; k++) { N.u.hd.cds.servants = 0; assert.ok(N.S.heroCmd(N.u.seat, { t: 'cast', skill: 'servants' }).ok); }
  const sv = N.S.units.filter(o => !o.dead && o.kind === 'servant');
  assert.equal(sv.length, 12); assert.equal(sv[0].maxHp, 3300); assert.equal(sv[0].dmg, 660);
});

test('Soul Drain, Death Quake, Light Ray, Gold Strike, Hunter\'s Mark and Shield of Fear do what the map says', () => {
  const N = heroAt('necromancer', { level: 90, x: -300, z: 300 });
  const f = foe(N.S, 'troll', -292, 300); f.armour = 0; f.maxHp = f.hp = 10000; f.regen = 0;
  N.u.hp = N.u.maxHp * 0.2;
  assert.ok(N.S.heroCmd(N.u.seat, { t: 'cast', skill: 'souldrain' }).ok);
  assert.ok(Math.abs(f.hp - 5000) < 1, `drained to ${f.hp}`); assert.ok(N.u.hp > N.u.maxHp * 0.69);
  assert.ok(N.S.heroCmd(N.u.seat, { t: 'cast', skill: 'deathquake' }).ok);
  N.run(0.1); assert.ok(f.dead || f.hp <= 1, 'half its life a pulse');
  const C = heroAt('cleric', { level: 90, x: -300, z: 300 });
  const g = foe(C.S, 'troll', -295, 300); g.armour = 0; g.maxHp = g.hp = 1e7; g.regen = 0;
  assert.ok(C.S.heroCmd(C.u.seat, { t: 'cast', skill: 'lightray' }).ok);
  C.run(1.0); assert.equal(g.hp, 1e7, 'not yet'); C.run(0.4);
  assert.ok(Math.abs((1e7 - g.hp) - formula('L3_500', 90) * data.rules.counters.table.magic[g.armourType]) < 1);
  const T = heroAt('trader', { level: 30, x: -300, z: 300 });
  const h = foe(T.S, 'troll', -295, 300); h.maxHp = h.hp = 1e7;
  assert.ok(T.S.heroCmd(T.u.seat, { t: 'cast', skill: 'goldstrike' }).ok); assert.ok(h.stunUntil > T.S.time + 2.9);
  const Rg = heroAt('ranger', { level: 30, x: -300, z: 300 });
  const k = foe(Rg.S, 'troll', -290, 300); const a0 = k.armour;
  assert.ok(Rg.S.heroCmd(Rg.u.seat, { t: 'cast', skill: 'mark' }).ok);
  assert.equal(Rg.S.heroes.skills.armourOf(k), Math.max(0, a0 - 50));
  const Mk = heroAt('monk', { level: 90, x: -300, z: 300 });
  const m = foe(Mk.S, 'troll', -290, 300); const a1 = m.armour; Mk.run(0.6);
  assert.ok(Math.abs(Mk.S.heroes.skills.armourOf(m) - a1 * 0.5) < 1e-6, 'Shield of Fear −50%');
});

test('Mana Shield pays blows from mana; Vanish hides; the Cleric heals by himself; Trade Flow pays every minute', () => {
  const W = heroAt('wizard', { level: 10, x: -300, z: 300 });
  for (let k = 0; k < 9; k++) assert.ok(W.S.heroCmd(W.u.seat, { t: 'spend', skill: 'magic' }).ok || k > 8);
  assert.ok(W.u.hd.manaShieldOn, 'on with the first Magic point');
  W.u.hd.mana = 100; const hp0 = W.u.hp;
  W.S.combat.damage(W.u, 50, { by: -1, seat: -3 });
  assert.equal(W.u.hp, hp0); assert.ok(Math.abs(W.u.hd.mana - (100 - 50 / W.u.hd.P.manaShield)) < 1e-6);
  const M = heroAt('monk', { x: -300, z: 300 });
  const f = foe(M.S, 'troll', -296, 300); f.mode = 'idle'; f.reach = 60;
  assert.ok(M.S.heroCmd(M.u.seat, { t: 'cast', skill: 'vanish' }).ok);
  M.run(1); assert.notEqual(f.target, M.u.id, 'foes cannot pick him out');
  const C = heroAt('cleric', { level: 30, x: -300, z: 300 });
  const sw = C.S.spawn('swordsman', -298, 300, C.seat); const s = C.S.unit(sw); C.S.tuning.grace = 0; s.hp = 10; C.u.hd.mana = 100;
  C.run(1); assert.ok(s.hp > 10, 'healed');
  const Tr = heroAt('trader', { x: -300, z: 300 });
  Tr.run(121); assert.ok(Tr.S.seats[Tr.seat].tp >= 10, 'trade points every minute');
});

// ---------------------------------------------------------------- items
test('the slot rule, bag stats, shops in the towns (price, half back), potions, kits never sold', () => {
  const bag = Array(6).fill(null); bag[0] = { id: 'armour1' };
  assert.match(slotRefusal(I, bag, 'armour5'), /armour/i);
  bag[1] = { id: 'wand2' }; assert.match(slotRefusal(I, bag, 'weapon3'), /weapon/i, 'a wand is a weapon');
  assert.equal(slotRefusal(I, bag, 'helm1'), null);
  assert.deepEqual(bagStats(I, [{ id: 'armour15' }, { id: 'helm15' }, { id: 'claymore5' }, { id: 'iron' }, null, null]), { armour: 505, life: 60000, dmg: 33000, all: 400, mana: 0, manaRegen: 0, seeHidden: 0 });
  const { S, u } = heroAt('warrior', { x: town()[0], z: town()[1] });
  S.seats[u.seat].tp = 1000;
  assert.ok(S.heroCmd(u.seat, { t: 'buy', shop: 'armour', item: 'armour1' }).ok);
  assert.equal(S.seats[u.seat].tp, 1000 - 180);
  assert.match(S.heroCmd(u.seat, { t: 'buy', shop: 'armour', item: 'armour3' }).reason, /armour/i);
  assert.match(S.heroCmd(u.seat, { t: 'buy', shop: 'weapons', item: 'armour3' }).reason, /does not sell/);
  assert.ok(S.heroCmd(u.seat, { t: 'buy', shop: 'priestess', item: 'heal2' }).ok);
  const k = u.hd.bag.findIndex(s => s?.id === 'heal2'); assert.equal(u.hd.bag[k].charges, 3);
  u.hp = u.maxHp * 0.3; assert.ok(S.heroCmd(u.seat, { t: 'use', slot: k }).ok); assert.ok(Math.abs(u.hp - u.maxHp * 0.8) < 1); assert.equal(u.hd.bag[k].charges, 2);
  const lives = u.hd.lives; S.seats[u.seat].tp += 60; assert.ok(S.heroCmd(u.seat, { t: 'buy', shop: 'priestess', item: 'life' }).ok);
  assert.ok(S.heroCmd(u.seat, { t: 'use', slot: u.hd.bag.findIndex(s => s?.id === 'life') }).ok); assert.equal(u.hd.lives, lives + 1);
  const tp = S.seats[u.seat].tp; const sr = S.heroCmd(u.seat, { t: 'sell', slot: u.hd.bag.findIndex(s => s?.id === 'armour1') }); assert.ok(sr.ok, sr.reason + ` at ${u.x},${u.z}`);
  assert.equal(S.seats[u.seat].tp, tp + 90, 'sold for half');
  u.x = u.px = 0; u.z = u.pz = 0; assert.match(S.heroCmd(u.seat, { t: 'buy', shop: 'priestess', item: 'heal1' }).reason, /trader towns/);
  u.hd.bag[5] = { id: 'kit_hideout' }; u.x = u.px = town()[0]; u.z = u.pz = town()[1];
  assert.match(S.heroCmd(u.seat, { t: 'sell', slot: 5 }).reason, /cannot be sold/);
  // every shop sells only real items with a price; the Captain only mercenaries
  for (const [id, sh] of Object.entries(I.shops)) for (const it of sh.sells || []) assert.ok(I.items[it]?.price > 0, `${id}: ${it}`);
  for (const k2 of I.shops.captain.mercs) assert.ok(data.kinds[k2]?.merc && data.kinds[k2].price > 0, k2);
});

test('drops: 40 in 175 from creeps, 40 in 300 from the Keep and the Rebels, by the map\'s table; picked up walking past', () => {
  let s = 7; const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const n = 200000, got = { creeps: {}, foes: {} };
  for (const side of ['creeps', 'foes']) for (let k = 0; k < n; k++) { const d = rollDrop(H, rand, side); if (d) got[side][d] = (got[side][d] || 0) + 1; }
  const tot = o => Object.values(o).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(tot(got.creeps) / n - 40 / 175) < 0.005, `${tot(got.creeps) / n}`);
  assert.ok(Math.abs(tot(got.foes) / n - 40 / 300) < 0.005);
  assert.ok(Math.abs(got.creeps.rock / n - 10 / 175) < 0.003 && Math.abs(got.creeps.gem / n - 3 / 175) < 0.002 && Math.abs(got.creeps.iron / n - 7 / 175) < 0.002);
  const { S, u, run } = heroAt('warrior', { x: -300, z: 300 });
  S.heroes.items.dropAt('gem', -300.5, 300.5); run(0.2);
  assert.ok(u.hd.bag.some(b => b?.id === 'gem'), 'picked up');
});

// ---------------------------------------------------------------- forging, brewing
test('every forging recipe reproduces the map: each chain from nothing to its best, the totals, the lowest first', () => {
  const totals = { armour: { iron: 32, firestone: 16, gem: 16 }, weapon: { iron: 32, firestone: 16, gem: 16 }, helm: { iron: 31, firestone: 16, gem: 2 }, wand: { wood: 31, herb: 16, gem: 17 }, claymore: { gem: 28, firestone: 2 } };
  for (const chain of I.forging.order) {
    const C = I.forging.chains[chain], inv = Array(6).fill(null), used = {};
    if (chain === 'claymore') inv[5] = { id: 'weapon15' };
    assert.equal(forgeCheck(I, inv, chain).ok, false, 'nothing without materials');
    for (let step = 0; step <= C.steps; step++) {
      const need = step === 0 ? C.basic : C.step;
      let k = 0; for (const [m, n] of Object.entries(need)) { if (m.startsWith('weapon')) continue; for (let j = 0; j < n; j++) { while (inv[k]) k++; inv[k] = { id: m }; used[m] = (used[m] || 0) + 1; } }
      const r = forgeCheck(I, inv, chain); assert.ok(r.ok, `${chain} step ${step}: ${r.reason}`);
      assert.equal(forgeApply(I, inv, chain), `${chain}${step}`);
      assert.equal(inv.filter(Boolean).length, 1, 'only the new piece is left');
    }
    assert.deepEqual(used, totals[chain], chain);
    assert.match(forgeCheck(I, inv, chain).reason, /best/);
    const top = I.items[`${chain}${C.steps}`];
    if (chain === 'armour') assert.deepEqual(top.stats, { armour: 500, life: 60000 });
    if (chain === 'weapon') assert.deepEqual(top.stats, { dmg: 6500 });
    if (chain === 'helm') assert.deepEqual(top.stats, { all: 400 });
    if (chain === 'wand') assert.deepEqual(top.stats, { mana: 10000, manaRegen: 1.6 });
    if (chain === 'claymore') assert.deepEqual(top.stats, { dmg: 33000 });
  }
  // the lowest piece is improved first; a refusal uses nothing up
  const inv = [{ id: 'armour4' }, { id: 'armour1' }, { id: 'iron' }, { id: 'iron' }, { id: 'firestone' }, null];
  const before = JSON.stringify(inv); const r = forgeCheck(I, inv, 'armour'); assert.equal(r.ok, false); assert.equal(JSON.stringify(inv), before);
  inv[5] = { id: 'gem' }; assert.equal(forgeApply(I, inv, 'armour'), 'armour2'); assert.ok(inv.some(s => s?.id === 'armour4'));
  // prices: the map's 90 × (step + 1) for armour and swords
  assert.deepEqual([0, 7, 15].map(n => I.items['armour' + n].price), [90, 720, 1440]);
});

test('brewing: herbs in the library become the map\'s potions', () => {
  for (const [p, n] of Object.entries(I.brewing.recipes)) {
    const inv = Array(5).fill(null); for (let k = 0; k < n; k++) inv[k] = { id: 'herb' };
    assert.ok(brewCheck(I, inv, p).ok, p); assert.equal(brewApply(I, inv, p), p);
    assert.equal(inv.filter(Boolean).length, 1); assert.equal(inv.find(Boolean).charges, I.items[p].charges ?? 1);
    if (n > 1) { const short = Array(5).fill(null); for (let k = 0; k < n - 1; k++) short[k] = { id: 'herb' }; assert.equal(brewCheck(I, short, p).ok, false); }
  }
  assert.deepEqual([I.brewing.recipes.heal3, I.brewing.recipes.speed1, I.brewing.recipes.life], [5, 2, 3]);
});

// ---------------------------------------------------------------- the Builder's camp
test('the Builder: kits from his bag, the hideout first, a forge that forges, a temple, a trap, the tower to level 10', () => {
  const { S, u, run } = heroAt('warrior', { type: 'builder', x: -420, z: 200 });
  const put = (...ids) => { let k = 0; for (const id of ids) { while (u.hd.bag[k]) k++; u.hd.bag[k] = { id, charges: null }; } };
  const cmd = m => S.heroCmd(u.seat, m);
  assert.equal(u.hd.bag[0].id, 'manual');
  assert.match(cmd({ t: 'combine', item: 'kit_forge' }).reason, /Hideout first/);
  put('rock', 'rock', 'wood', 'wood', 'iron');
  assert.ok(cmd({ t: 'combine', item: 'kit_hideout' }).ok);
  assert.deepEqual(u.hd.bag.filter(Boolean).map(s => s.id).sort(), ['kit_hideout', 'manual']);
  assert.ok(cmd({ t: 'pitch', slot: u.hd.bag.findIndex(s => s?.id === 'kit_hideout') }).ok);
  const hide = [...S.works.town.buildings.values()].find(b => b.kind === 'camp_hideout');
  assert.ok(hide && hide.seat === u.seat && !hide.site);
  u.hp = u.maxHp * 0.2; assert.ok(cmd({ t: 'enter', b: hide.id }).ok); run(4.1); assert.ok(u.hp > u.maxHp * 0.65, 'healed 12.5% a second'); assert.ok(cmd({ t: 'leave' }).ok);
  put('rock', 'wood', 'iron', 'iron'); assert.ok(cmd({ t: 'combine', item: 'kit_forge' }).ok); assert.ok(cmd({ t: 'pitch', slot: u.hd.bag.findIndex(s => s?.id === 'kit_forge') }).ok);
  const forge = [...S.works.town.buildings.values()].find(b => b.kind === 'camp_forge');
  put('iron', 'iron', 'firestone', 'gem');
  for (const id of ['iron', 'iron', 'firestone', 'gem']) assert.ok(cmd({ t: 'put', slot: u.hd.bag.findIndex(s => s?.id === id), b: forge.id }).ok);
  const r = cmd({ t: 'forge', b: forge.id, chain: 'armour' }); assert.ok(r.ok, r.reason); assert.equal(r.item, 'armour0');
  assert.ok(cmd({ t: 'take', b: forge.id, k: forge.inv.findIndex(s => s?.id === 'armour0') }).ok); assert.ok(u.hd.bag.some(s => s?.id === 'armour0'));
  // the temple needs a library standing; materials burnt for power; a gift
  put('rock', 'rock', 'iron', 'iron'); assert.ok(cmd({ t: 'combine', item: 'kit_temple' }).ok);
  assert.match(cmd({ t: 'pitch', slot: u.hd.bag.findIndex(s => s?.id === 'kit_temple') }).reason, /Library/);
  u.hd.bag = u.hd.bag.map(s => (s?.id === 'kit_temple' ? null : s)); put('kit_library', 'kit_temple');
  assert.ok(cmd({ t: 'pitch', slot: u.hd.bag.findIndex(s => s?.id === 'kit_library') }).ok);
  assert.ok(cmd({ t: 'pitch', slot: u.hd.bag.findIndex(s => s?.id === 'kit_temple') }).ok);
  const tem = [...S.works.town.buildings.values()].find(b => b.kind === 'camp_temple');
  put('gem'); assert.ok(cmd({ t: 'put', slot: u.hd.bag.findIndex(s => s?.id === 'gem'), b: tem.id }).ok);
  assert.ok(cmd({ t: 'sacrifice', b: tem.id }).ok); assert.ok(Math.abs(tem.power - 15) < 0.1);
  tem.power = 30; assert.ok(cmd({ t: 'gift', b: tem.id, item: 'gift_str' }).ok);
  const str = u.hd.str; assert.ok(cmd({ t: 'use', slot: u.hd.bag.findIndex(s => s?.id === 'gift_str') }).ok); assert.equal(u.hd.str, str + 10);
  tem.power = 100; const f = foe(S, 'troll', tem.x + 20, tem.z); f.maxHp = f.hp = 1e6; f.armour = 0;
  assert.ok(cmd({ t: 'temple', b: tem.id, spell: 'firerain', at: [f.x, f.z] }).ok); run(4.2);
  assert.ok(1e6 - f.hp >= 2500 * 5 * 0.9, 'five waves');
  // the tower: from its kit, then 4 rocks + 1 wood in it a level, to 10 (40 rocks and 10 wood in all)
  u.hd.bag = [{ id: 'manual' }, null, null, null, null, null];
  let rocks = 0, wood = 0;
  put('rock', 'rock', 'rock', 'rock', 'wood'); rocks += 4; wood += 1;
  assert.ok(cmd({ t: 'combine', item: 'kit_tower1' }).ok); assert.ok(cmd({ t: 'pitch', slot: u.hd.bag.findIndex(s => s?.id === 'kit_tower1') }).ok);
  const tw = [...S.works.town.buildings.values()].find(b => b.kind === 'camp_tower1');
  for (let L = 2; L <= 10; L++) {
    put('rock', 'rock', 'rock', 'rock', 'wood'); rocks += 4; wood += 1;
    for (const id of ['rock', 'rock', 'rock', 'rock', 'wood']) assert.ok(cmd({ t: 'put', slot: u.hd.bag.findIndex(s => s?.id === id), b: tw.id }).ok);
    const up = cmd({ t: 'up', b: tw.id }); assert.ok(up.ok, up.reason); assert.equal(up.level, L);
  }
  assert.equal(tw.kind, 'camp_tower10'); assert.equal(tw.maxLife, 40000); assert.deepEqual([rocks, wood], [40, 10]);
  assert.match(cmd({ t: 'up', b: tw.id }).reason, /best/);
  // a spike trap waits hidden and goes off on the first foe within 5 m once set
  put('kit_spiketrap'); u.x = u.px = -300; u.z = u.pz = 300;
  assert.ok(cmd({ t: 'pitch', slot: u.hd.bag.findIndex(s => s?.id === 'kit_spiketrap') }).ok);
  const tr = [...S.works.town.buildings.values()].find(b => b.kind === 'camp_spiketrap');
  assert.ok(S.combat.buildingUntouchable(tr), 'foes cannot see it');
  run(5.5); const g = foe(S, 'troll', tr.x + 1, tr.z); g.maxHp = g.hp = 1e5; g.armour = 0; run(0.6);
  assert.ok(tr.removed, 'sprung'); assert.ok(g.hp <= 1e5 - 25000 * 0.99, `${g.hp}`);
});

// ---------------------------------------------------------------- the General's mercenaries
test('mercenaries: only a General, 15 rations, the price in trade points, growth with his level, Call to Arms, they die with him', () => {
  const W = heroAt('warrior', { x: town()[0], z: town()[1] });
  W.S.seats[W.u.seat].tp = 1e4;
  assert.match(W.S.heroCmd(W.u.seat, { t: 'hire', kind: 'merc_warrior' }).reason, /General/);
  const { S, u, run } = heroAt('warrior', { type: 'general', x: town()[0], z: town()[1], level: 30 });
  S.seats[u.seat].tp = 1e4;
  assert.equal(u.hd.bag[0].id, 'calltoarms');
  for (let k = 0; k < 4; k++) assert.ok(S.heroCmd(u.seat, { t: 'hire', kind: 'merc_nightrider' }).ok);       // 12 rations (3 each)
  assert.equal(S.seats[u.seat].tp, 1e4 - 4 * 120);
  for (let k = 0; k < 3; k++) assert.ok(S.heroCmd(u.seat, { t: 'hire', kind: 'merc_warrior' }).ok);
  assert.match(S.heroCmd(u.seat, { t: 'hire', kind: 'merc_warrior' }).reason, /15 of 15/);
  assert.match(S.heroCmd(u.seat, { t: 'hire', kind: 'merc_nightrider' }).reason, /15 of 15/);
  const g = mercGrowth(H, 30), m = S.units.find(o => o.kind === 'merc_warrior' && !o.dead);
  assert.ok(Math.abs(m.maxHp - 75 * (1 + g.life)) < 1e-6); assert.ok(Math.abs(m.dmg - (12 + g.dmg)) < 1e-6);
  assert.deepEqual([g.life, g.dmg], [0.3 * 25 + 1.25 * 5, 25 + 5]);
  // research and an empire's supply leave them alone
  assert.equal(S.works.supply(u.seat), 0 + S.units.filter(o => o.seat === u.seat && !o.dead && !o.hd && !o.merc && o.kind !== 'wagon').length);
  // Call to Arms (his item and his skill) sets them down beside him
  u.x = u.px = -300; u.z = u.pz = 300;
  assert.ok(S.heroCmd(u.seat, { t: 'use', slot: 0 }).ok);
  assert.ok(S.units.filter(o => o.merc && !o.dead).every(o => Math.hypot(o.x - u.x, o.z - u.z) < 12));
  // his death: every one of them with him (a life spent, the map's rule)
  u.hd.safeUntil = 0; S.tuning.grace = 0; S.combat.die(u, { seat: -3 }, 'killed');
  assert.equal(S.units.filter(o => o.merc && !o.dead).length, 0);
  assert.ok(u.hd.reviving > 0 && !u.hd.fallen);
});

// ---------------------------------------------------------------- types, research, saving
test('the ways: a Freelancer gets 75% more kill experience; research never touches heroes, mercenaries or servants', () => {
  const F = heroAt('warrior', { type: 'freelancer', x: -300, z: 300 }), P = heroAt('warrior', { type: 'builder', x: -300, z: 300 });
  for (const A of [F, P]) { const f = foe(A.S, 'troll', -298, 300); A.S.combat.die(f, A.u, 'killed'); }
  assert.ok(Math.abs(F.u.hd.xp / P.u.hd.xp - 1.75) < 1e-6 || F.u.hd.level > P.u.hd.level);
  const { S, u, seat } = heroAt('necromancer', { level: 20, x: -300, z: 300 });
  S.works.command(seat, { t: 'unpack' });
  u.hd.mana = 100; S.heroCmd(seat, { t: 'cast', skill: 'servants' });
  const sv = S.units.find(o => o.kind === 'servant'), before = [u.maxHp, u.dmg, sv.maxHp, sv.dmg];
  Object.assign(S.works.emp(seat).E.research.lv, { health: 5, weapons: 5 }); S.works.refreshSeat(seat);
  assert.deepEqual([u.maxHp, u.dmg, sv.maxHp, sv.dmg], before, 'heroes and their helpers are outside research (PLAN: no hero line)');
});

test('R6 state round-trips (bag, cooldowns, lasting effects, ground items, camp contents, mercenaries) and the R5 fixture loads', () => {
  const { S, u, run } = heroAt('wizard', { type: 'builder', level: 30, x: -300, z: 300 });
  S.heroes.items.dropAt('herb', -310, 310);
  u.hd.bag[1] = { id: 'heal2', charges: 2 }; u.hd.mana = 1e4;
  const f = foe(S, 'troll', -292, 300); f.maxHp = f.hp = 1e7;
  S.heroCmd(u.seat, { t: 'cast', skill: 'volcano', at: [f.x, f.z] });
  run(2.5);
  const blob = JSON.parse(JSON.stringify(S.saveState()));
  assert.equal(blob.format, SAVE_FORMAT);
  const S2 = createSim({ march: buildMarch(data.spec), kinds: data.kinds, tuning: { ...data.tuning, waves: 0, lairs: 0 }, seed: 5, data: data.buildings, ages: data.ages, foes: data.foes, rules: data.rules, research: data.research, heroes: data.heroes, items: data.items });
  S2.loadState(blob);
  for (let k = 0; k < 120; k++) { S.step(); S2.step(); }
  assert.deepEqual(Array.from(S2.snapshot()), Array.from(S.snapshot()), 'the same world a few seconds on');
  const u2 = S2.heroes.of(u.seat);
  assert.equal(u2.hd.cls, 'wizard'); assert.equal(u2.hd.type, 'builder'); assert.equal(u2.hd.bag[1].charges, 2);
  assert.equal(S2.heroes.items.ground.length, S.heroes.items.ground.length);
  // the R5 fixture: its Warrior keeps his class, gets an empty bag and chooses his way once
  const old = JSON.parse(readFileSync(new URL('./fixtures/save-format2.json', import.meta.url), 'utf8'));
  assert.equal(old.format, 2);
  const S3 = createSim({ march: buildMarch(data.spec), kinds: data.kinds, tuning: { ...data.tuning }, seed: 5, data: data.buildings, ages: data.ages, foes: data.foes, rules: data.rules, research: data.research, heroes: data.heroes, items: data.items });
  S3.loadState(old);
  const h3 = S3.heroes.heroes[0];
  assert.equal(h3.hd.cls, 'warrior'); assert.equal(h3.hd.type, null); assert.equal(h3.hd.bag.length, 6);
  assert.ok(h3.hd.level >= 5, 'his level kept');
  for (let k = 0; k < 200; k++) S3.step();
  assert.ok(S3.heroCmd(h3.seat, { t: 'type', type: 'general' }).ok);
  assert.equal(h3.hd.bag.find(Boolean).id, 'calltoarms');
  assert.equal(S3.saveState().format, SAVE_FORMAT);
});

test('protocol 3: the R6 hero orders pass, the events are routed, a new seat brings its class and way', async () => {
  const P = await import('../js/net/protocol.js');
  assert.ok(P.PROTOCOL >= 3);
  for (const t of ['cast', 'buy', 'sell', 'use', 'hire', 'forge', 'brew', 'temple', 'up', 'combine', 'pitch', 'type']) assert.equal(P.validate({ t: 'hero', msg: { t } }), null, t);
  assert.equal(P.validate({ t: 'hero', msg: { t: 'nonsense' } }), 'msg');
  assert.equal(P.validate({ t: 'join', code: 'ABCD', cls: 'wizard', way: 'builder' }), null);
  for (const t of ['bag', 'bought', 'forged', 'hiredMerc', 'tp']) assert.ok(P.EVENT_ROUTE.SEAT.has(t), t);
  for (const t of ['cast', 'wave', 'pulse', 'trap']) assert.ok(P.EVENT_ROUTE.NEAR.has(t), t);
  assert.ok(P.EVENT_ROUTE.ALL.has('item+') && P.EVENT_ROUTE.ALL.has('item-'));
  assert.deepEqual(P.HERO_CLASSES, H.classOrder); assert.deepEqual(P.HERO_WAYS, H.typeOrder);
  const { S } = makeSim({ empire: false });
  const s = S.addSeat({ hero: true, heroClass: 'cleric', heroType: 'general' });
  assert.equal(S.heroes.of(s).hd.cls, 'cleric'); assert.equal(S.heroes.of(s).kind, 'cleric'); assert.equal(S.heroes.of(s).hd.bag[0].id, 'calltoarms');
});
