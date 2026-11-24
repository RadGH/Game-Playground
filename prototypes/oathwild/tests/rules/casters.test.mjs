// node --test prototypes/oathwild/tests/rules/casters.test.mjs
//
// Magic weapons (owner 2026-11-24: "wands and tomes having special attacks or other effects"): every wand, tome and
// staff style, the sceptre's swing and every off-hand rider, fought in the world sim against still targets — and each
// test checks the attack hits WHAT ITS CARD SAYS (reach, width, angle, radius, number of bolts, jumps, shards, ground,
// shields, mana) and for the numbers the card prints. The card and the sim read one plan (js/rules/casters.js), so
// these are the "a card cannot promise what the code does not do" checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { createWorld, addPlayer, spawnMonster, step } from '../../js/rules/combat.js';
import { readFileSync } from 'node:fs';
import { makeRng, hasLongDecimal } from '../../js/rules/farhold.js';
import { finishCaster, attackCard, casterKind, makeNamed, namedDrop, STYLE_NAME } from '../../js/rules/casters.js';
import { describeItem } from '../../js/rules/describe.js';
import { equipRefusal, slotFor } from '../../js/game/gear.js';
import { rollShare } from '../../js/rules/loot.js';

const DT = 1 / rules.data.combat.tickHz;
const mage = () => buildCharacter(rules, PLANS.mage.slice(0, 3), { seed: 9 });

/** A magic item of `base` with a fixed element and style (a staff's Farhold spell goes in `spell`). */
function caster(base, { style = null, spell = null, el = 'arcane', id = null } = {}) {
  const it = rules.rpg.loot.generate(base, 'magic', 'high', { rng: makeRng(4), ilvl: 3, level: 3, raw: true });
  if (id) it.id = id;
  it.attune = el;
  if (style) it.castStyle = style;
  if (spell) it.staffSpell = spell;
  return finishCaster(rules, it);
}

/** A world with the hero at the origin holding `weapon` (and `off`), crits off, nothing can hurt them. */
function arena(weapon, { off = null } = {}) {
  const char = mage();
  char.gear.weapon = weapon;
  if (off) char.gear.offhand = off; else delete char.gear.offhand;
  const world = createWorld(rules, { seed: 3 });
  const u = addPlayer(world, char, { at: [0, 0] });
  u.safeUntil = 1e9;
  u.derived.critChance = 0;
  const plan = u.sheet.caster;
  const card = attackCard(rules, plan, u.sheet.spell.int, { sheet: u.sheet });
  return { world, u, plan, card };
}
/** A target that never moves, never notices, cannot die, with no armour or resistance (the card's numbers are before them). */
function dummy(world, x, z) {
  const m = spawnMonster(world, 'vale_wolf', 3, [x, z]);
  m.hp = m.maxHp = 1e7; m.armor = 0; m.magicResist = 0; m.speed = 0; m.aggroRange = 0;
  if (m.derived) { m.derived.armor = 0; m.derived.magicResist = 0; m.derived.dodge = 0; m.derived.resistAll = 0; }
  m.attackEvery = 1e6;
  return m;
}
/**
 * Attack `attacks` times (each as soon as the weapon is ready) along `dir` (and at `at`), then let `seconds` pass.
 * Returns every event, each stamped with `time` (the world clock after its step; an event's own `at` may be a point).
 */
function fire(A, { dir = [0, 1], at = null, seconds = 2, attacks = 1 } = {}) {
  const ev = [];
  const input = { aim: { origin: [0, 1.5, 0], dir: [dir[0], 0, dir[1]] }, attack: true, ...(at ? { attackAt: at } : {}) };
  const t0 = A.world.t;
  let fired = 0, last = t0;
  // the button is held (as a player would) until the weapon has gone off `attacks` times
  for (let n = 0; n < 2000; n++) {
    const out = step(A.world, DT, { [A.u.id]: fired < attacks ? input : {} });
    for (const e of out) {
      ev.push({ ...e, time: Math.round((A.world.t - t0) * 1000) / 1000 });
      if (e.t === 'attack' && e.who === A.u.id && !e.echo && e.shape !== 'pool' && e.shape !== 'burst') { fired++; last = A.world.t; }
    }
    if (fired >= attacks && A.world.t - last >= seconds) break;
  }
  return ev;
}
const hitsOn = (ev, m) => ev.filter(e => e.t === 'hit' && e.to === m.id);
/** A hit's amount is inside the card's range (rounded the way the card prints it, before armour, no crit). */
const inCard = (amount, [lo, hi], k = 1) => amount >= Math.floor(lo * k) - 1 && amount <= Math.ceil(hi * k) + 1;

// ------------------------------------------------------------------ items

test('every magic base comes out of the item maker with an element and a style (wand, tome, staff), a rider (orb, focus)', () => {
  const rng = makeRng(21);
  for (const base of ['wand', 'tome', 'staff', 'scepter', 'orb', 'warded_focus', 'rune_aegis', 'spellguard_orb', 'arcane_bulwark']) {
    for (let i = 0; i < 6; i++) {
      const it = rules.rpg.loot.generate(base, 'magic', 'high', { rng, ilvl: 4, level: 4 });
      const k = casterKind(it);
      assert.ok(k, base);
      if (k !== 'focus') assert.ok(it.castElement, `${base} has an element`);
      if (k === 'wand' || k === 'tome') assert.ok(rules.data.casterForms.styles[it.castStyle], `${base} style ${it.castStyle}`);
      if (k === 'tome') assert.ok(rules.data.casterForms.styles[it.castStyle].tome, 'a tome rolls a tome form');
      if (k === 'wand') assert.ok(!rules.data.casterForms.styles[it.castStyle].tome, 'a wand never rolls a tome form');
      if (k === 'staff') assert.ok(it.castStyle || it.staffSpell, 'a staff has a style or an element spell');
      if (k === 'orb' || k === 'focus') assert.ok(rules.data.casterForms.focusRiders[it.focusRider], `${base} rider ${it.focusRider}`);
      assert.ok(it.ranged !== true, 'a caster is never a bow on the sheet');
    }
  }
});

test('wand styles drop weighted like Thousandvale (all 13 seen; bolt the most common), the same id always gives the same style', () => {
  const count = {};
  const rng = makeRng(5);
  for (let i = 0; i < 1500; i++) { const it = rules.rpg.loot.generate('wand', 'normal', 'medium', { rng, ilvl: 2, level: 2 }); count[it.castStyle] = (count[it.castStyle] || 0) + 1; }
  const wandStyles = Object.entries(rules.data.casterForms.styles).filter(([, s]) => !s.tome).map(([k]) => k);
  assert.deepEqual(Object.keys(count).sort(), wandStyles.sort());
  assert.equal(Object.entries(count).sort((a, b) => b[1] - a[1])[0][0], 'bolt');
  const a = caster('wand', { id: 'same-id' }), b = { ...caster('wand', { id: 'other' }), id: 'same-id', castStyle: null, castElement: null, affixes: [] };
  finishCaster(rules, b);
  assert.equal(a.castStyle, b.castStyle);
});

test('a new hero\'s first staff casts the Lance (a readable ranged style), never a random one', () => {
  for (let s = 1; s < 6; s++) {
    const ch = buildCharacter(rules, ['mage'], { seed: s });
    assert.equal(ch.gear.weapon.castStyle, 'beam');
  }
});

test('an orb is an off-hand implement: it goes to the off hand and is refused in the main hand', () => {
  const ch = mage();
  ch.gear.weapon = caster('wand');
  const orb = caster('orb');
  assert.equal(slotFor(orb, ch), 'offhand');
  assert.match(equipRefusal(rules, ch, orb, 'weapon'), /off-hand implement/);
  assert.equal(equipRefusal(rules, ch, orb, 'offhand'), null);
});

test('named casters keep their name, element and style; a boss can drop one; The Lost Tome gives the Barrow-Lantern Tome', () => {
  for (const [id, spec] of Object.entries(rules.data.casters.named)) {
    const it = makeNamed(rules, id, { rng: makeRng(2), ilvl: 6, level: 6 });
    assert.equal(it.name, spec.name);
    assert.equal(it.castElement, spec.attune);
    if (spec.castStyle) assert.equal(it.castStyle, spec.castStyle);
    if (spec.staffSpell) { assert.equal(it.staffSpell, spec.staffSpell); assert.ok(!it.castStyle); }
    const d = describeItem(rules, mage(), it);
    assert.equal(d.title, spec.name);
  }
  let dropped = 0;
  for (let i = 0; i < 300; i++) if (rollShare(rules, 'boss', 6, makeRng(1000 + i)).items.some(it => it.named)) dropped++;
  assert.ok(dropped > 10 && dropped < 90, `named drops from 300 boss corpses: ${dropped}`);
  const quests = JSON.parse(readFileSync(new URL('../../data/quests.json', import.meta.url), 'utf8'));
  const lostTome = Object.values(quests.quests || quests).find(q => q?.title === 'The Lost Tome');
  assert.ok(lostTome.rewards.items.some(i => i.named === 'barrow_lantern'));
});

test('every caster card has real numbers: no NaN, no long decimals, an attack line with a damage range', () => {
  const ch = mage();
  const rng = makeRng(8);
  for (const base of ['wand', 'tome', 'staff', 'scepter', 'orb', 'rune_aegis']) {
    for (let i = 0; i < 25; i++) {
      const it = rules.rpg.loot.generate(base, 'magic', 'high', { rng, ilvl: 5, level: 5 });
      const d = describeItem(rules, ch, it);
      const text = JSON.stringify(d);
      assert.ok(!/NaN|undefined|Infinity/.test(text), `${it.name}: ${text}`);
      assert.ok(!hasLongDecimal(text), `${it.name}: long decimal`);
      if (['wand', 'tome', 'staff', 'scepter'].includes(base)) assert.ok(d.lines.some(l => /^Basic attack \(.+\): .*\d+–\d+/.test(l)), `${it.name}: ${d.lines[0]}`);
      if (base === 'orb' || base === 'rune_aegis') assert.ok(d.lines.some(l => /off hand/.test(l)), `${it.name} says its rider`);
    }
  }
});

// ------------------------------------------------------------------ wand styles (one test each)

test('bolt: one bolt, the first enemy it hits for the card\'s numbers, half that within its splash', () => {
  const A = arena(caster('wand', { style: 'bolt' }));
  const t = dummy(A.world, 0, 10), side = dummy(A.world, A.plan.splash - 0.4, 10.3), far = dummy(A.world, 0, A.plan.range + 4);
  const ev = fire(A);
  assert.equal(ev.find(e => e.t === 'projectile' && e.who === A.u.id).n, 1);
  const h = hitsOn(ev, t);
  assert.equal(h.length, 1);
  assert.ok(inCard(h[0].amount, A.card.hit), `${h[0].amount} vs ${A.card.hit}`);
  assert.ok(inCard(hitsOn(ev, side)[0]?.amount ?? -9, A.card.hit, 0.5), 'the splash is half');
  assert.equal(hitsOn(ev, far).length, 0);
});

test('burst: the same bolt bursting wider (3.2 m)', () => {
  const A = arena(caster('wand', { style: 'burst' }));
  assert.equal(A.plan.splash, 3.2);
  const t = dummy(A.world, 0, 10), near = dummy(A.world, 2.9, 10), out = dummy(A.world, 4.5, 10);
  const ev = fire(A);
  assert.equal(hitsOn(ev, t).length, 1);
  assert.equal(hitsOn(ev, near).length, 1);
  assert.equal(hitsOn(ev, out).length, 0);
  assert.match(A.card.lines[0], /within 3\.2 m/);
});

test('fan: three bolts, each its own hit (45% each)', () => {
  const A = arena(caster('wand', { style: 'fan' }));
  const t = dummy(A.world, 0, 3);
  const ev = fire(A);
  assert.equal(ev.find(e => e.t === 'projectile' && e.who === A.u.id).n, 3);
  const h = hitsOn(ev, t);
  assert.equal(h.length, 3);
  for (const x of h) assert.ok(inCard(x.amount, A.card.hit), `${x.amount} vs ${A.card.hit}`);
  assert.match(A.card.lines[0], /3 arcane bolts in a fan/);
});

test('chain: it jumps to 2 more enemies within 8 m, each 65% of the hit before', () => {
  const A = arena(caster('wand', { style: 'chain' }));
  const a = dummy(A.world, 0, 8), b = dummy(A.world, 5, 9), c = dummy(A.world, 9, 10), d = dummy(A.world, 22, 10);
  const ev = fire(A, { seconds: 3 });
  assert.equal(hitsOn(ev, a).length, 1);
  assert.equal(hitsOn(ev, b).length, 1);
  assert.equal(hitsOn(ev, c).length, 1);
  assert.equal(hitsOn(ev, d).length, 0, 'only 2 jumps');
  assert.equal(ev.filter(e => e.t === 'hop').length, 2);
  assert.ok(inCard(hitsOn(ev, b)[0].amount, A.card.hit, 0.65));
  assert.match(A.card.lines.join(' '), /jumps up to 2 more times.*within 8 m, at 65%/);
});

test('seeking: it turns toward an enemy ahead that a straight bolt would miss', () => {
  const S = arena(caster('wand', { style: 'seeking' }));
  const t = dummy(S.world, 3.2, 9);                   // 20° off the aim
  assert.equal(hitsOn(fire(S), t).length, 1, 'the seeking bolt finds it');
  const P = arena(caster('wand', { style: 'bolt' }));
  const t2 = dummy(P.world, 3.2, 9);
  assert.equal(hitsOn(fire(P), t2).length, 0, 'a plain bolt flies past');
  assert.match(S.card.lines.join(' '), /turns toward the nearest enemy ahead of it \(within 14 m\)/);
});

test('heavy: slow (the card\'s speed), shorter reach, hits harder', () => {
  const A = arena(caster('wand', { style: 'heavy' }));
  const P = arena(caster('wand', { style: 'bolt' }));
  assert.ok(A.plan.speed < P.plan.speed && A.plan.range < P.plan.range && A.plan.mult > P.plan.mult);
  const t = dummy(A.world, 0, 12);
  const ev = fire(A, { seconds: 2 });
  const h = hitsOn(ev, t)[0];
  assert.ok(h);
  assert.ok(Math.abs(h.time - (12 - 1.1) / A.plan.speed) < 0.15, `landed at ${h.at}s, card speed ${A.plan.speed}`);
  assert.match(A.card.lines.join(' '), new RegExp(`flies ${A.plan.speed} m a second`));
});

test('cone: everything inside the card\'s angle and length, nothing outside', () => {
  const A = arena(caster('wand', { style: 'cone' }));
  const half = A.plan.arc / 2;
  const inA = dummy(A.world, Math.sin(half * 0.7) * 6, Math.cos(half * 0.7) * 6);
  const inB = dummy(A.world, 0, A.plan.reach - 0.2);
  const wide = dummy(A.world, Math.sin(half + 0.5) * 5, Math.cos(half + 0.5) * 5);
  const long = dummy(A.world, 0, A.plan.reach + 1.5);
  const ev = fire(A);
  assert.equal(hitsOn(ev, inA).length, 1); assert.equal(hitsOn(ev, inB).length, 1);
  assert.equal(hitsOn(ev, wide).length, 0); assert.equal(hitsOn(ev, long).length, 0);
  assert.ok(inCard(hitsOn(ev, inB)[0].amount, A.card.hit));
  assert.match(A.card.lines[0], /52° cone of arcane 9 m long/);
});

test('beam: everything along the line (18 m long, 1.2 m wide) at once, nothing beside or beyond', () => {
  const A = arena(caster('wand', { style: 'beam' }));
  const a = dummy(A.world, 0, 4), b = dummy(A.world, 0.4, 17), beside = dummy(A.world, 2.2, 8), beyond = dummy(A.world, 0, 20);
  const ev = fire(A, { seconds: 0.3 });
  assert.equal(hitsOn(ev, a).length, 1); assert.equal(hitsOn(ev, b).length, 1);
  assert.equal(hitsOn(ev, beside).length, 0); assert.equal(hitsOn(ev, beyond).length, 0);
  assert.ok(hitsOn(ev, b)[0].time < 0.1, 'instant');
  assert.match(A.card.lines[0], /18 m long and 1\.2 m wide/);
});

test('ring (nova): everything within 5 m of you, behind you too', () => {
  const A = arena(caster('wand', { style: 'nova' }));
  const front = dummy(A.world, 0, 3), behind = dummy(A.world, 0, -4.6), out = dummy(A.world, 6, 0);
  const ev = fire(A, { seconds: 0.3 });
  assert.equal(hitsOn(ev, front).length, 1); assert.equal(hitsOn(ev, behind).length, 1); assert.equal(hitsOn(ev, out).length, 0);
  assert.match(A.card.lines[0], /within 5 m of you/);
});

test('lob: lands where you aim (clamped to 16 m) after its flight, hitting everything within 3 m there', () => {
  const A = arena(caster('wand', { style: 'lob' }));
  const at = dummy(A.world, 4, 10), near = dummy(A.world, 6.2, 10), far = dummy(A.world, 4, 14.5), me = dummy(A.world, 0, 1);
  const ev = fire(A, { at: [4, 0, 10], seconds: 1.5 });
  const h = hitsOn(ev, at)[0];
  assert.ok(h, 'hit where aimed');
  assert.ok(Math.abs(h.time - Math.hypot(4, 10) / A.plan.speed) < 0.1, `flight ${h.at}`);
  assert.equal(hitsOn(ev, near).length, 1); assert.equal(hitsOn(ev, far).length, 0); assert.equal(hitsOn(ev, me).length, 0);
  // aimed past its reach: it lands at 16 m along the aim
  const B = arena(caster('wand', { style: 'lob' }));
  const edge = dummy(B.world, 0, 16);
  assert.equal(hitsOn(fire(B, { at: [0, 0, 30], seconds: 1.5 }), edge).length, 1);
});

test('fork: on a hit it splits into 2 shards that strike other enemies within 8 m for 50%', () => {
  const A = arena(caster('wand', { style: 'fork' }));
  const t = dummy(A.world, 0, 8), s1 = dummy(A.world, 4, 9), s2 = dummy(A.world, -5, 8), s3 = dummy(A.world, 0, 15), far = dummy(A.world, 12, 8);
  const ev = fire(A);
  const shardHits = [s1, s2, s3].map(m => hitsOn(ev, m).length);
  assert.equal(shardHits.reduce((a, b) => a + b, 0), 2, 'two shards');
  assert.equal(hitsOn(ev, far).length, 0);
  assert.equal(ev.filter(e => e.t === 'hop').length, 2);
  const one = [s1, s2, s3].find(m => hitsOn(ev, m).length);
  assert.ok(inCard(hitsOn(ev, one)[0].amount, A.card.hit, 0.5));
});

test('ward: each attack that hits adds 2% of maximum health as a shield, never past 10%', () => {
  const A = arena(caster('wand', { style: 'ward' }));
  dummy(A.world, 0, 6);
  fire(A);
  assert.equal(A.u.barrier, Math.round(A.u.maxHp * 0.02));
  fire(A, { attacks: 8, seconds: 0.2 });
  assert.equal(A.u.barrier, Math.round(A.u.maxHp * 0.1));
  assert.match(A.card.lines.join(' '), /shields you for 2% of maximum health.*up to 10%.*4s/);
});

test('pool (lingering bolt): the ground where it hits strikes every 0.75 s, 4 times, for 20%', () => {
  const A = arena(caster('wand', { style: 'pool' }));
  const t = dummy(A.world, 0, 8), inPool = dummy(A.world, 2.3, 8.3);      // outside the bolt's 1.6 m splash, inside the 2.4 m ground
  const ev = fire(A, { seconds: 4 });
  const h = hitsOn(ev, t);
  assert.equal(h.length, 1 + 4);
  const ticks = h.slice(1).map(x => x.time - h[0].time);
  ticks.forEach((dt, i) => assert.ok(Math.abs(dt - 0.75 * (i + 1)) < 0.06, `tick ${i + 1} at ${dt}`));
  for (const x of h.slice(1)) assert.ok(inCard(x.amount, A.card.hit, 0.2));
  assert.equal(hitsOn(ev, inPool).length, 4, 'everything inside the ground');
  assert.match(A.card.lines.join(' '), /every 0\.75s \(4 times\)/);
});

// ------------------------------------------------------------------ tome forms

test('tome Rune: a slower, heavier lob (3.6 m) on the tome clock (1.5x a wand\'s)', () => {
  const A = arena(caster('tome', { style: 'tome_rune' }));
  const W = arena(caster('wand', { style: 'lob' }));
  assert.equal(A.plan.shape, 'lob'); assert.equal(A.plan.radius, 3.6);
  assert.ok(Math.abs(A.plan.attackEvery / W.plan.attackEvery - 1.5) < 0.05);
  const t = dummy(A.world, 0, 10), side = dummy(A.world, 3.2, 10);
  const ev = fire(A, { at: [0, 0, 10], seconds: 1.5 });
  assert.equal(hitsOn(ev, t).length, 1); assert.equal(hitsOn(ev, side).length, 1);
  // two attacks are the card's interval apart
  const B = arena(caster('tome', { style: 'tome_rune' }));
  dummy(B.world, 0, 8);
  const ev2 = fire(B, { at: [0, 0, 8], attacks: 2, seconds: 1 }).filter(e => e.t === 'attack');
  assert.ok(Math.abs(ev2[1].time - ev2[0].time - B.plan.attackEvery) < 0.06, `${JSON.stringify(ev2)} vs ${B.plan.attackEvery}`);
});

test('tome Column: a lance 22 m long and 1.8 m wide', () => {
  const A = arena(caster('tome', { style: 'tome_column' }));
  const a = dummy(A.world, 0.8, 21), out = dummy(A.world, 2.2, 10);
  const ev = fire(A, { seconds: 0.3 });
  assert.equal(hitsOn(ev, a).length, 1); assert.equal(hitsOn(ev, out).length, 0);
  assert.match(A.card.lines[0], /22 m long and 1\.8 m wide/);
});

test('tome Gale: a 72° cone 11 m long', () => {
  const A = arena(caster('tome', { style: 'tome_gale' }));
  const a = dummy(A.world, Math.sin(0.5) * 10, Math.cos(0.5) * 10), out = dummy(A.world, Math.sin(0.8) * 6, Math.cos(0.8) * 6);
  const ev = fire(A, { seconds: 0.3 });
  assert.equal(hitsOn(ev, a).length, 1); assert.equal(hitsOn(ev, out).length, 0);
  assert.match(A.card.lines[0], /72° cone/);
});

test('tome Brand: a heavy bolt that leaves burning ground for 4 s (5 strikes)', () => {
  const A = arena(caster('tome', { style: 'tome_brand', el: 'fire' }));
  const t = dummy(A.world, 0, 8);
  const ev = fire(A, { seconds: 5 });
  const ticks = ev.filter(e => e.t === 'hit' && e.to === t.id).length - 1;
  assert.equal(ticks, 5);
  assert.match(A.card.lines.join(' '), /for 4s.*\(5 times\)/);
});

// ------------------------------------------------------------------ staves

test('staff Lance and Aegis Ring (Thousandvale\'s staff styles)', () => {
  const L = arena(caster('staff', { style: 'beam' }));
  const a = dummy(L.world, 0, 15), out = dummy(L.world, 0, 18);
  let ev = fire(L, { seconds: 0.3 });
  assert.equal(hitsOn(ev, a).length, 1); assert.equal(hitsOn(ev, out).length, 0);
  assert.equal(L.plan.name, 'Lance');
  const R = arena(caster('staff', { style: 'ward' }));
  const near = dummy(R.world, 0, -4.5);
  ev = fire(R, { seconds: 0.3 });
  assert.equal(hitsOn(ev, near).length, 1);
  assert.equal(R.u.barrier, Math.round(R.u.maxHp * 0.03), 'a 3% shield for a hit');
  assert.match(R.card.lines.join(' '), /you and every ally inside it/);
});

test('staff element spells (Farhold): cone, nova, wave, lob, chain, ground each hit what the card says', () => {
  const cases = [
    ['fire', 'cone', (A, w) => { const a = dummy(w, 0, A.plan.reach - 0.5), b = dummy(w, 0, A.plan.reach + 1.5); return [[a, 1], [b, 0]]; }],
    ['ice', 'nova', (A, w) => { const a = dummy(w, 0, -(A.plan.radius - 0.3)), b = dummy(w, A.plan.radius + 1.2, 0); return [[a, 1], [b, 0]]; }],
    ['fire', 'wave', (A, w) => { const a = dummy(w, A.plan.width / 2 - 0.3, A.plan.range - 1), b = dummy(w, A.plan.width / 2 + 1.2, 5); return [[a, 1], [b, 0]]; }],
    ['poison', 'lob', (A, w) => { const a = dummy(w, 0, 10), b = dummy(w, A.plan.radius + 1.2, 10); return [[a, 1], [b, 0]]; }],
    ['lightning', 'arc', (A, w) => { const a = dummy(w, 0, 8), b = dummy(w, 4, 10), c = dummy(w, 8, 12), d = dummy(w, 12, 14), e = dummy(w, 16, 16); return [[a, 1], [b, 1], [c, 1], [d, 1], [e, 0]]; }],
    ['poison', 'ground', (A, w) => { const a = dummy(w, 0, 10), b = dummy(w, A.plan.radius + 1.5, 10); return [[a, 3], [b, 0]]; }],
  ];
  for (const [el, key, place] of cases) {
    const A = arena(caster('staff', { spell: key, el }));
    assert.equal(A.u.char.gear.weapon.staffSpell, key, `${el} ${key}`);
    const want = place(A, A.world);
    const ev = fire(A, { at: [0, 0, 10], seconds: 3.5 });
    for (const [m, n] of want) assert.equal(hitsOn(ev, m).length, n, `${el} ${key} (${A.plan.name}): ${m.x},${m.z} hit ${hitsOn(ev, m).length}, card: ${A.card.lines[0]}`);
  }
});

// ------------------------------------------------------------------ sceptre

test('sceptre: a melee swing in its element (Overhead then Slash), nothing beyond its reach', () => {
  const A = arena(caster('scepter', { el: 'lightning' }));
  assert.equal(A.plan.shape, 'melee');
  const a = dummy(A.world, 0, 2.6), b = dummy(A.world, 0, 4.2);
  const ev = fire(A, { attacks: 2, seconds: 1.2 });
  const h = hitsOn(ev, a);
  assert.equal(h.length, 2);
  assert.ok(h.every(x => x.element === 'lightning'));
  assert.equal(hitsOn(ev, b).length, 0);
  assert.match(A.card.lines[0], /melee swing that deals Lightning damage instead of physical: Overhead reaching 2\.9 m.*then Slash/);
  assert.ok(ev.some(e => e.t === 'aura' && e.id === 'shock'), 'hits leave Shocked, as the card says');
});

// ------------------------------------------------------------------ off-hand riders

test('Echo (a tome in the off hand): every fourth basic attack repeats 0.25 s later at 60%', () => {
  const A = arena(caster('wand', { style: 'beam' }), { off: caster('tome', { style: 'tome_rune' }) });
  assert.equal(A.plan.rider.key, 'echo');
  const t = dummy(A.world, 0, 6);
  const ev = fire(A, { attacks: 4, seconds: 1 });
  const atk = ev.filter(e => e.t === 'attack' && e.who === A.u.id);
  assert.equal(atk.length, 5);
  assert.equal(atk[4].echo, 1);
  assert.ok(Math.abs(atk[4].time - atk[3].time - 0.25) < 0.06);
  const h = hitsOn(ev, t);
  assert.ok(inCard(h[4].amount, A.card.hit, 0.6), `${h[4].amount}`);
  assert.match(A.card.lines.join(' '), /every fourth basic attack repeats itself 0\.25s later at 60%/);
});

test('Burst (an orb): a hit bursts 2.5 m round the first enemy struck for 35%', () => {
  const orb = caster('orb'); orb.focusRider = 'burst';
  const A = arena(caster('wand', { style: 'bolt' }), { off: orb });
  const t = dummy(A.world, 0, 8), near = dummy(A.world, 2.2, 9), far = dummy(A.world, 4, 9.5);
  const ev = fire(A);
  assert.equal(hitsOn(ev, t).length, 2, 'the bolt and the burst');
  assert.equal(hitsOn(ev, near).length, 1);
  assert.equal(hitsOn(ev, far).length, 0);
  assert.ok(inCard(hitsOn(ev, near)[0].amount, A.card.hit, 0.35));
});

test('Ward (a focus): a hit adds a 2% shield; Siphon (an orb): a hit gives 2 mana back', () => {
  const W = arena(caster('wand', { style: 'beam' }), { off: caster('rune_aegis') });
  assert.equal(W.plan.rider.key, 'ward');
  dummy(W.world, 0, 6);
  fire(W);
  assert.equal(W.u.barrier, Math.round(W.u.maxHp * 0.02));
  const orb = caster('orb'); orb.focusRider = 'siphon';
  const S = arena(caster('wand', { style: 'beam' }), { off: orb });
  dummy(S.world, 0, 6);
  S.u.mp = 0;
  const ev = fire(S, { seconds: 0.2 });
  assert.ok(ev.some(e => e.t === 'rider' && e.rider === 'siphon' && e.amt === 2));
  assert.ok(S.u.mp >= 2);
});

test('the item card names every wand style the sim can fight', () => {
  for (const key of Object.keys(rules.data.casterForms.styles)) {
    const A = arena(caster(key.startsWith('tome') ? 'tome' : 'wand', { style: key }));
    assert.equal(A.plan.key, key);
    assert.ok(A.card.lines[0].startsWith(`Basic attack (${A.plan.name}):`));
    if (!key.startsWith('tome')) assert.equal(A.plan.name, STYLE_NAME[key]);
  }
});
