// O14 (2026-12-06): clothes from Tabard's town & trades wardrobe (avatar-3d/tabard js/trades.js) in Oathwild.
// a) every named person of data/npcs.json (and the arena court) dresses by their job — the same outfit, colour and hat on
//    every visit and for every player; guards, rangers and fighters keep their armour (body.wear 'armour').
// b) a hero's town clothes (look.town + look.townOn) replace the drawn armour, keep their weapons in hand, and never
//    change a number on the character sheet.
// node --test prototypes/oathwild/tests/rules/town-clothes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rules } from './setup.mjs';
import { makeRng } from '../../js/rules/farhold.js';
import { sheetOf } from '../../js/rules/sheet.js';
import { createCharacter } from '../../js/rules/levels.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { tabardItems } from '../../js/game/gear.js';
import { npcClothes, npcPerson, heroItems, townWear, townOutfits, townHats, tierName, clothierStock } from '../../js/game/npc-dress.js';
import { cleanLook } from '../../js/net/protocol.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const I = J('../../../../avatar-3d/tabard/data/items.json'), W = J('../../../../avatar-3d/tabard/data/trades.json');
const NPCS = { ...J('../../data/npcs.json').npcs, ...J('../../data/arena/npcs.json').npcs };
const people = Object.entries(NPCS).filter(([, n]) => n.body?.kind === 'tabard').map(([id, n]) => ({ ...n, id }));
const slotOf = id => I.items[id]?.slot;

test('every named person says how they dress: a job, a role, an outfit by hand or their armour', () => {
  for (const n of people) {
    const b = n.body;
    assert.ok(b.job || b.role || b.wear, `${n.id}: body.job / role / wear`);
    if (b.wear && b.wear !== 'armour') assert.ok(W.outfits[b.wear], `${n.id}: ${b.wear} is an outfit`);
    if (b.job) assert.ok(W.dress.jobs[b.job], `${n.id}: job ${b.job} dresses someone`);
  }
});

test('named people are dressed by their job, the same every time; armour people keep their armour', () => {
  let dressed = 0;
  for (const n of people) {
    const a = npcClothes(n, W, I), b = npcClothes(JSON.parse(JSON.stringify(n)), W, I);
    assert.deepEqual(a, b, `${n.id}: same clothes every visit`);
    if (n.body.wear === 'armour') { assert.equal(a, null, `${n.id} keeps the armour`); continue; }
    assert.ok(a?.length, `${n.id}: dressed`);
    const slots = a.map(slotOf);
    assert.ok(slots.includes('chest') && slots.includes('feet'), `${n.id}: a whole outfit (${a.join(' ')})`);
    assert.ok(!slots.includes('mainhand') && !slots.includes('offhand'), `${n.id}: hands free (work routines)`);
    for (const id of a) assert.ok(I.items[id] && !I.items[id].wip, `${n.id}: ${id} exists`);
    dressed++;
  }
  assert.ok(dressed >= 25, `${dressed} named people in job clothes`);   // (#297: six trainer-only people gone)
  // a few by name: the trade shows
  const set = id => { const a = npcClothes({ ...NPCS[id], id }, W, I); return Object.keys(W.outfits).find(o => I.sets[o].items.some(p => a.some(x => x === p || x.startsWith(p + '_')) && slotOf(p) === 'chest')); };
  assert.equal(set('smith_ulla'), 'trade_smith');
  assert.match(set('innkeeper_josse'), /trade_(cook|innkeeper)/);
  assert.equal(set('arena_smith'), 'trade_smith');   // (the Minstrel was a trainer only: gone with #297; the Arena Smith is in the Vale now)
  assert.equal(set('fisher_wynn'), 'trade_fisher');
  assert.equal(set('hunter_sorrel'), 'town_longcoat');
  assert.equal(set('magister_oriel'), 'trade_scholar');
  // the seed is the person's id: two people with the same job may differ, the same person never does
  assert.notEqual(npcPerson({ id: 'a', body: {} }).seed, npcPerson({ id: 'b', body: {} }).seed);
  // a man is never put in a gown by his job
  for (const n of people.filter(p => p.body.sex === 'male')) assert.ok(!(npcClothes(n, W, I) || []).some(id => /noblegown|kirtle|dress|bodice/.test(id)), n.id);
  // no table yet → the old outfit (null)
  assert.equal(npcClothes(people[0], null, null), null);
});

test('town clothes: every outfit and hat a hero can pick is finished; the hero keeps the weapons; the sheet does not change', () => {
  const outfits = townOutfits(W);
  assert.ok(outfits.length >= 35, `${outfits.length} outfits`);
  const hats = townHats(W, I);
  assert.ok(hats.length >= 15 && hats.every(h => slotOf(h.id) === 'head' && !/helm/.test(h.id)), `${hats.length} hats`);
  const c = createCharacter(rules, { id: 't1', name: 'Tam', background: 'farmhand', attributes: suggestedSpread(rules, ['str', 'con', 'dex']), cls: 'warrior' }, makeRng(4)).char;
  const gear = tabardItems(rules, c);
  const before = JSON.stringify(sheetOf(rules, c));
  // off: the armour as it is
  assert.deepEqual(heroItems(gear, { town: { id: 'trade_smith' } }, W, I), gear);
  // on: the outfit (its own hat, a colour) + the hero's weapons, none of the armour
  const look = { townOn: true, town: { id: 'trade_smith', colour: 'charcoal' } };
  const worn = heroItems(gear, look, W, I);
  const hands = gear.filter(id => ['mainhand', 'offhand'].includes(slotOf(id)));
  assert.ok(hands.length && hands.every(id => worn.includes(id)), 'weapons kept');
  assert.ok(worn.some(id => id.startsWith('hat_trade_smith')), 'its hat');
  assert.ok(worn.some(id => id.endsWith('_charcoal')), 'its colour');
  assert.ok(!gear.filter(id => !hands.includes(id)).some(id => worn.includes(id)), 'no armour piece left');
  assert.ok(!worn.some(id => I.items[id]?.tool), 'no work tools');
  // another hat, no hat
  assert.deepEqual(townWear({ id: 'town_tunic', hat: 'none' }, W, I).filter(id => slotOf(id) === 'head'), []);
  assert.deepEqual(townWear({ id: 'town_tunic', hat: 'hat_town_felt' }, W, I).filter(id => slotOf(id) === 'head'), ['hat_town_felt']);
  // an unknown outfit (an older page, a removed id): the armour
  assert.deepEqual(heroItems(gear, { townOn: true, town: { id: 'nope' } }, W, I), gear);
  // stats: the same character with town clothes on has the same sheet (the look is not read by the rules)
  c.look = cleanLook({ body: 'male', ...look });
  assert.equal(JSON.stringify(sheetOf(rules, c)), before);
});

test('the look keeps town clothes clean: ids only, the switch only with an outfit', () => {
  const L = cleanLook({ body: 'female', town: { id: 'trade_bard', colour: 'teal', hat: 'own', x: 1 }, townOn: true });
  assert.deepEqual(L.town, { id: 'trade_bard', colour: 'teal' }); assert.equal(L.townOn, true);
  assert.deepEqual(cleanLook({ body: 'male', town: { id: 'x', hat: 'hat_town_felt' } }).town, { id: 'x', hat: 'hat_town_felt' });
  const bad = cleanLook({ body: 'male', town: { id: 'BAD id!', colour: '<b>' }, townOn: true });
  assert.ok(!('town' in bad) && !('townOn' in bad));
  assert.ok(!('townOn' in cleanLook({ body: 'male', townOn: true })), 'no switch without an outfit');
  assert.ok(!('townOn' in cleanLook({ body: 'male', town: { id: 'trade_bard' }, townOn: 'yes' })));
});

// O20 (2026-12-08): Tabard's civilian clothing tiers in the wardrobe, on named people (body.wealth) and in clothes shops
test('the wardrobe lists every tier, Plain first; finished civil outfits are in it', () => {
  const list = townOutfits(W);
  const tiers = list.filter(o => o.category !== 'trade').map(o => o.tier);
  assert.deepEqual(tiers, [...tiers].sort((a, b) => a - b), 'sorted Plain -> Splendid');
  for (let t = 1; t <= 5; t++) assert.ok(tierName(W, t), `tier ${t} has a name`);
  assert.ok(list.some(o => o.category === 'civil'), 'some civil outfit finished');
  for (const o of list.filter(x => x.category === 'civil')) assert.ok(I.sets[o.id] && !I.sets[o.id].wip, `${o.id} wearable`);
});
test('a named person with body.wealth dresses at that tier', () => {
  const base = { id: 'test_lord', body: { kind: 'tabard', sex: 'male', role: 'villager' } };
  const outfitOf = items => Object.keys(W.outfits).find(o => I.sets[o]?.items.some(p => items.some(x => x === p || x.startsWith(p + '_')) && slotOf(p) === 'chest'));
  const poor = npcClothes({ ...base, body: { ...base.body, wealth: 'beggar' } }, W, I), rich = npcClothes({ ...base, body: { ...base.body, wealth: 'noble' } }, W, I);
  assert.equal(W.outfits[outfitOf(poor)].tier, 1);
  assert.ok(W.outfits[outfitOf(rich)].tier >= 4);
});
test('clothes shops sell their tiers, priced from the outfit value', () => {
  const rag = clothierStock(W, 'ragpicker'), court = clothierStock(W, 'courtier');
  assert.ok(rag.length && rag.every(o => o.tier === 1 && o.price >= 1));
  assert.ok(court.every(o => o.tier >= 4));
  assert.ok(Math.max(...rag.map(o => o.price)) < Math.min(...clothierStock(W, 'tailor').map(o => o.price)) * 2);
  assert.deepEqual(clothierStock(W, 'nobody'), []);
});
