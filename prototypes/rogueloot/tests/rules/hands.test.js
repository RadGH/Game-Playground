// The loot-game hand rules (game standards §5b): how each weapon is held, the off hand (shields, foci, quivers),
// dual wielding, the Doubled Grasp keystone, and the compare slots. Rules asserted, not sentences.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, addPlayer, act, step, DT } from '../../js/sim/world.js';
import { loadContent } from '../../js/sim/content.js';
import { makeFoe } from '../../js/sim/actors.js';
import { FALLBACK } from '../../js/sim/spawn.js';
import { newCharacter } from '../../js/rules/character.js';
import { makeItem, profOf, canEquip } from '../../js/rules/items.js';
import { handOf, handText, HAND_TEXT, gripOf, handRefusal, handsBumped, compareSlots, firstCompareSlot } from '../../js/rules/hands.js';
import { makeRng } from '../../js/sim/rng.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const D = content.items, rng = makeRng(7);
const area = () => ({ id: 'flat', name: 'Flat', level: 1, bounds: { x0: -60, z0: -60, x1: 60, z1: 60 }, spawn: { x: 0, z: 0 }, props: [], spawns: [], blockers: [] });
const item = (base, at = { x: 0, y: 0 }) => ({ ...makeItem(D, rng, 20, { base }), pos: at });
const strong = { str: 80, agi: 80, int: 80, vit: 20, spi: 80 };
const hero = (o = {}) => ({ ...newCharacter({ name: 'H' }), level: 20, attrs: strong, ...o });
const run = (w, secs) => { for (let i = 0; i < secs / DT; i++) step(w); };
const NONE = { dualWield: false, classes: null, doubleGrip: false };

test('every weapon and off-hand base says how it is held, from its own data field, and it agrees with `hands`', () => {
  for (const b of Object.values(D.bases)) {
    if (b.slot !== 'weapon' && b.slot !== 'offhand') { assert.equal(handOf(D, b), null, b.id); continue; }
    assert.ok(['one', 'two', 'main', 'off'].includes(b.hand), `${b.id} has a hand field`);
    assert.equal(handOf(D, b), b.hand);
    assert.equal(b.hand === 'two', b.hands === 2 || D.kinds[b.kind]?.hands === 2, `${b.id}: hand two <=> two hands`);
    if (b.slot === 'offhand') assert.equal(b.hand, 'off', b.id);
    assert.ok(handText(D, b));
  }
  // the field drives the words, not the name: a renamed base keeps its hand
  assert.equal(handText(D, { ...D.bases.footman_sword, name: 'Greatsword of Two Hands' }), HAND_TEXT.one);
  assert.equal(handText(D, { ...D.bases.footman_sword, hand: 'main' }), 'Main hand only');
});

test('the data has shields, foci and quivers, and quivers pair with bows and crossbows', () => {
  const kinds = k => Object.values(D.bases).filter(b => b.kind === k);
  assert.ok(kinds('shield').length >= 4 && kinds('focus').length >= 4 && kinds('quiver').length >= 3);
  for (const q of kinds('quiver')) { assert.deepEqual(q.pairsWith.sort(), ['bow', 'crossbow']); assert.ok(q.implicit, 'a quiver gives something'); }
  assert.ok(content.items.affixRules.prefixes.some(a => a.kinds?.includes('quiver')), 'affixes roll on quivers');
});

test('a quiver goes beside a bow (a two-hander), never beside a sword; a shield beside a one-hander bumps a bow', () => {
  const w = createWorld({ seed: 1, content, area: area() });
  const bow = item('hunting_bow', { x: 0, y: 0 }), quiver = item('hip_quiver', { x: 2, y: 0 }), shield = item('buckler', { x: 3, y: 0 }), sword = item('footman_sword', { x: 5, y: 0 });
  const p = addPlayer(w, 'p', hero({ path: 'rogue', bag: [bow, quiver, shield, sword] }));
  assert.ok(act(w, 'p', { do: 'equip', uid: sword.uid }).ok);
  assert.match(act(w, 'p', { do: 'equip', uid: quiver.uid, slot: 'offhand' }).err, /quiver/i, 'no quiver beside a sword');
  assert.ok(act(w, 'p', { do: 'equip', uid: bow.uid }).ok);
  assert.ok(act(w, 'p', { do: 'equip', uid: quiver.uid }).ok, 'quiver beside the bow');
  assert.equal(p.char.equip.weapon.base, 'hunting_bow'); assert.equal(p.char.equip.offhand.base, 'hip_quiver');
  // the bow keeps its quiver when another bow comes in
  const bow2 = item('hunting_bow', { x: 7, y: 0 }); p.char = { ...p.char, bag: [...p.char.bag, bow2] };
  assert.ok(act(w, 'p', { do: 'equip', uid: bow2.uid }).ok); assert.equal(p.char.equip.offhand?.base, 'hip_quiver');
  // a sword in the main hand sends the quiver to the bag
  const sw = p.char.bag.find(i => i.base === 'footman_sword');
  assert.ok(act(w, 'p', { do: 'equip', uid: sw.uid }).ok); assert.equal(p.char.equip.offhand, undefined); assert.ok(p.char.bag.some(i => i.base === 'hip_quiver'));
  // a shield beside a bow sends the bow to the bag
  const b = p.char.bag.find(i => i.base === 'hunting_bow'); assert.ok(act(w, 'p', { do: 'equip', uid: b.uid }).ok);
  const sh = p.char.bag.find(i => i.base === 'buckler'); assert.ok(act(w, 'p', { do: 'equip', uid: sh.uid }).ok);
  assert.equal(p.char.equip.offhand.base, 'buckler'); assert.equal(p.char.equip.weapon, undefined);
  // an off-hand item never goes in the main hand; a main-hand-only wand never in the off hand
  assert.ok(handRefusal(D, shield, 'weapon', {}, NONE));
  assert.ok(handRefusal(D, item('willow_wand'), 'offhand', {}, { dualWield: true, classes: null, doubleGrip: false }));
});

test('dual wielding is data: the Rogue Path and the Weaponmaster spec, with their own weapon classes', () => {
  assert.equal(gripOf(D, { path: 'fighter' }).dualWield, false);
  assert.equal(gripOf(D, { path: 'rogue' }).dualWield, true);
  assert.equal(gripOf(D, { path: 'fighter', spec: 'weaponmaster' }).dualWield, true);
  assert.equal(gripOf(D, { path: 'fighter', spec: 'spellblade' }).dualWield, false);
  const mace = item('cudgel');
  assert.ok(handRefusal(D, mace, 'offhand', {}, gripOf(D, { path: 'rogue' })), 'rogues do not dual-wield maces');
  assert.equal(handRefusal(D, mace, 'offhand', {}, gripOf(D, { path: 'fighter', spec: 'weaponmaster' })), null);
  assert.ok(handRefusal(D, item('footman_sword'), 'offhand', {}, gripOf(D, { path: 'mage' })));
  // a spec adds to its Path (ruling 2): every Fighter spec gets plate, the Paladin hybrid too
  assert.ok(profOf(D, { path: 'fighter', spec: 'vanguard' }).armour.includes('plate'));
  assert.ok(profOf(D, { path: 'healer', spec: 'paladin' }).armour.includes('plate'));
  assert.ok(!profOf(D, { path: 'fighter' }).armour.includes('plate'));
});

test('both weapons really swing: a dual-wielding rogue lands off-hand blows, a one-weapon rogue does not', () => {
  const swings = offhand => {
    const w = createWorld({ seed: 3, content, area: area() });
    const a = item('skinning_knife', { x: 0, y: 0 }), b = item('skinning_knife', { x: 1, y: 0 });
    const p = addPlayer(w, 'p', hero({ path: 'rogue', bag: [a, b] }));
    assert.ok(act(w, 'p', { do: 'equip', uid: a.uid, slot: 'weapon' }).ok);
    if (offhand) { const r = act(w, 'p', { do: 'equip', uid: b.uid, slot: 'offhand' }); assert.ok(r.ok, r.err); assert.ok(p.offWeapon, 'the hero carries an off-hand weapon'); }
    const f = makeFoe(w, FALLBACK.test_raider, 20, 1.5, 0); f.hp = f.maxHp = 1e6;
    assert.ok(act(w, 'p', { do: 'use', skill: 'attack', target: f.id }).ok);
    const ev = []; for (let i = 0; i < 10 / DT; i++) { step(w); ev.push(...w.events); w.events = []; }
    return { main: ev.filter(e => e.k === 'swing' && e.s === 'p' && !e.off).length, off: ev.filter(e => e.k === 'swing' && e.s === 'p' && e.off).length, dealt: 1e6 - f.hp };
  };
  const one = swings(false), two = swings(true);
  assert.equal(one.off, 0);
  assert.ok(two.off >= 10, `off-hand blows landed: ${two.off}`);
  assert.ok(two.dealt > one.dealt * 1.2, `two daggers out-damage one (${two.dealt} vs ${one.dealt})`);
});

test('Doubled Grasp (a Vanguard keystone) lets a two-hander go in each hand; without it the off hand is refused', () => {
  const ks = Object.values(content.skills).filter(s => s.passive?.stat === 'doubleGrip');
  assert.equal(ks.length, 1, 'one keystone'); assert.equal(ks[0].owner, 'vanguard'); assert.equal(ks[0].maxRank, 1);
  const w = createWorld({ seed: 4, content, area: area() });
  const g1 = item('bastard_sword', { x: 0, y: 0 }), g2 = item('bastard_sword', { x: 2, y: 0 }), bow = item('hunting_bow', { x: 4, y: 0 });
  const p = addPlayer(w, 'p', hero({ path: 'fighter', spec: 'vanguard', bag: [g1, g2, bow] }));
  assert.ok(act(w, 'p', { do: 'equip', uid: g1.uid, slot: 'weapon' }).ok);
  assert.ok(act(w, 'p', { do: 'equip', uid: g2.uid, slot: 'offhand' }).err, 'refused without the keystone');
  p.char = { ...p.char, skills: { ...p.char.skills, [ks[0].id]: 1 } };
  assert.equal(gripOf(D, p.char, content.skills).doubleGrip, true);
  const r = act(w, 'p', { do: 'equip', uid: g2.uid, slot: 'offhand' }); assert.ok(r.ok, r.err);
  assert.equal(p.char.equip.weapon.uid, g1.uid, 'the main two-hander stays'); assert.equal(p.char.equip.offhand.uid, g2.uid);
  assert.ok(p.offWeapon, 'and swings');
  assert.ok(handRefusal(D, bow, 'offhand', p.char.equip, gripOf(D, p.char, content.skills)), 'not a bow');
  assert.deepEqual(compareSlots(D, g1, gripOf(D, p.char, content.skills)), ['weapon', 'offhand']);
});

test('compare slots: rings 1/2, main/off hand for a dual-wielder, one slot otherwise; a free slot is compared first', () => {
  const ring = Object.values(D.bases).find(b => b.slot === 'ring');
  assert.deepEqual(compareSlots(D, ring, NONE), ['ring1', 'ring2']);
  assert.deepEqual(compareSlots(D, D.bases.skinning_knife, gripOf(D, { path: 'rogue' })), ['weapon', 'offhand']);
  assert.deepEqual(compareSlots(D, D.bases.skinning_knife, gripOf(D, { path: 'mage' })), ['weapon']);
  assert.deepEqual(compareSlots(D, D.bases.buckler, NONE), ['offhand']);
  assert.deepEqual(compareSlots(D, D.bases.hunting_bow, gripOf(D, { path: 'rogue' })), ['weapon']);
  assert.equal(firstCompareSlot(['ring1', 'ring2'], { ring1: {} }), 'ring2');
  assert.equal(firstCompareSlot(['ring1', 'ring2'], { ring1: {}, ring2: {} }), 'ring1');
  // equip honours the slot being compared
  const w = createWorld({ seed: 5, content, area: area() });
  const r1 = { ...makeItem(D, rng, 5, { base: ring.id, rarity: 'magic' }), pos: { x: 0, y: 0 } }, r2 = { ...makeItem(D, rng, 5, { base: ring.id, rarity: 'magic' }), pos: { x: 1, y: 0 } };
  const p = addPlayer(w, 'p', hero({ bag: [r1, r2] }));
  assert.ok(act(w, 'p', { do: 'equip', uid: r1.uid, slot: 'ring2' }).ok); assert.equal(p.char.equip.ring2.uid, r1.uid);
  assert.ok(act(w, 'p', { do: 'equip', uid: r2.uid }).ok); assert.equal(p.char.equip.ring1.uid, r2.uid, 'no slot asked: the free finger');
});

test('canEquip and the sim agree on the hands (one rule, two readers)', () => {
  const ch = hero({ path: 'mage', equip: {} });
  assert.equal(canEquip(D, ch, item('footman_sword'), 'offhand', strong).ok, false);
  assert.equal(canEquip(D, hero({ path: 'rogue' }), item('footman_sword'), 'offhand', strong).ok, true);
  assert.deepEqual(handsBumped(D, item('claymore'), 'weapon', { offhand: item('buckler') }, NONE), ['offhand']);
  assert.deepEqual(handsBumped(D, item('hunting_bow'), 'weapon', { offhand: item('hip_quiver') }, NONE), []);
});
