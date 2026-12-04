// Trade skills through the real server (owner 2026-11-25: "the player does trade skills, not the shrine"): enchanting
// works away from every shrine, and is refused — with the reason in plain words — in the middle of a fight. Also the
// shop's buy / sell round trip the look-then-buy window commits with.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';
import { makeRng } from '../../js/rules/farhold.js';
import { learnable, enchantRefusal } from '../../js/rules/inventory.js';
import { sheetOf } from '../../js/rules/sheet.js';

const meOf = (env, c) => { const R = env.room(c.code); const P = [...R.players.values()].find(p => p.char.id === c.charId); return R._test.unitOf(P); };

/** A walkable spot at least `min` metres from every shrine. */
function awayFromShrines(env, from, min = 60) {
  const shrines = env.W.data.placements.shrines;
  for (let r = min; r < 400; r += 10) for (let a = 0; a < 12; a++) {
    const x = from.x + Math.sin(a / 12 * Math.PI * 2) * r, z = from.z + Math.cos(a / 12 * Math.PI * 2) * r;
    if (!env.W.terrain.walkable(x, z)) continue;
    if (shrines.every(s => Math.hypot(s.at[0] - x, s.at[1] - z) > min)) return { x, z };
  }
  throw new Error('no spot away from the shrines');
}

/** A magic item of `base` that teaches `char` something new, every enchantment of which can go on `target`. */
function teacher(env, char, base, target) {
  for (let i = 1; i < 400; i++) {
    const it = env.rules.rpg.loot.generate(base, 'magic', 'medium', { rng: makeRng(i), ilvl: 3, level: 3 });
    if (!it) continue;
    const L = learnable(env.rules, char, it);
    if (!L.fresh.length) continue;
    const probe = { ...char, gold: 1e6, enchant: { known: L.fresh } };
    if (L.fresh.some(id => enchantRefusal(env.rules, probe, target, id, { sheet: sheetOf(env.rules, char) }))) continue;
    it.id = `teach${i}`;
    return { it };
  }
  throw new Error('no teaching item for ' + base);
}

test('enchanting works away from every shrine, and is refused in the middle of a fight', async () => {
  const env = await setup();
  const a = await env.player('Ena');
  const R = env.room(a.code);
  const u = meOf(env, a), c = u.char;
  const spot = awayFromShrines(env, u);
  u.x = spot.x; u.z = spot.z;
  env.run(0.2);
  const weapon = c.gear.weapon;
  assert.ok(weapon, 'a worn weapon to enchant');
  const { it } = teacher(env, c, weapon.baseKey, weapon);
  c.bag.push(it);
  c.gold = 5000;

  // break the magic item to learn its enchantment — no shrine near
  const knew = [...(c.enchant?.known || [])];
  await a.send({ t: 'act', a: 'disenchant', item: it.id });
  const affix = c.enchant.known.find(id => !knew.includes(id));
  assert.ok(affix, `learned an enchantment away from a shrine (${a.last('err')?.msg || 'no error'})`);
  assert.ok(!c.bag.includes(it), 'the item was broken');

  // in a fight: refused with the reason, nothing spent
  u.lastFight = R.world.t;
  a.clear();
  const before = c.gold, affixesBefore = (weapon.affixes || []).length;
  await a.send({ t: 'act', a: 'enchant', item: weapon.id, affix });
  assert.match(a.last('err')?.msg || '', /fight/i, 'the refusal says it is the fight');
  assert.equal(c.gold, before, 'no gold spent');
  assert.equal((weapon.affixes || []).length, affixesBefore, 'the weapon is unchanged');

  // the fight ends (data/combat.json combatState.seconds): now it works, still far from any shrine
  env.run(env.rules.data.combat.combatState.seconds + 0.5);
  a.clear();
  await a.send({ t: 'act', a: 'enchant', item: weapon.id, affix });
  assert.ok(!a.last('err'), 'no refusal: ' + a.last('err')?.msg);
  assert.ok(weapon.affixes.some(x => x.id === affix && x.enchanted), 'the weapon carries the enchantment');
  assert.ok(c.gold < before, 'it cost gold');
  assert.ok(c.skills.enchanting.xp > 0 || c.skills.enchanting.v > 0, 'Enchanting was trained');
});

test('breaking an item in the middle of a fight is refused too', async () => {
  const env = await setup();
  const a = await env.player('Fen');
  const R = env.room(a.code);
  const u = meOf(env, a), c = u.char;
  const { it } = teacher(env, c, c.gear.weapon.baseKey, c.gear.weapon);
  c.bag.push(it);
  u.lastFight = R.world.t;
  await a.send({ t: 'act', a: 'disenchant', item: it.id });
  assert.match(a.last('err')?.msg || '', /fight/i);
  assert.ok(c.bag.includes(it), 'the item is still there');
});

test('the shop: a sale gives the sell price; a buy takes the price and puts the item in the bag', async () => {
  const env = await setup();
  const a = await env.player('Gus');
  const u = meOf(env, a), c = u.char;
  const npcId = Object.keys(env.W.book.npcs).find(id => (env.W.book.npcs[id].services || []).some(s => s.kind === 'shop'));
  const at = env.W.book.npcs[npcId].at;
  u.x = at[0] + 1.5; u.z = at[1];
  env.run(0.2);
  const junk = env.rules.rpg.loot.generate(c.gear.weapon.baseKey, 'normal', 'medium', { rng: makeRng(3), ilvl: 1, level: 1 });
  junk.id = 'junk1'; c.bag.push(junk);
  c.gold = 5000;
  await a.send({ t: 'act', a: 'sell', npc: npcId, item: 'junk1' });
  assert.ok(!a.last('err'), 'sold: ' + a.last('err')?.msg);
  assert.ok(c.gold > 5000, 'the sale paid');
  assert.ok(!c.bag.includes(junk), 'the item left the bag');
  const shop = a.last('win');
  assert.equal(shop?.kind, 'shop', 'the shop window came back');
  const s = shop.stock[0];
  assert.ok(s, 'the shop has something for sale');
  const gold = c.gold, n = c.bag.length;
  await a.send({ t: 'act', a: 'buy', npc: npcId, item: s.item.id });
  assert.ok(!a.last('err') || a.last('err') === null, 'bought');
  assert.equal(c.gold, gold - s.price, 'the price was taken');
  assert.equal(c.bag.length, n + 1, 'one more item in the bag');
  assert.equal(c.bag.at(-1).name, s.item.name, 'the item bought');
  assert.ok(!a.last('win').stock.some(x => x.item.id === s.item.id), 'it left the stock');
});

// Buy back (owner report #175, 2026-11-28: "Add buyback with 100% refund until window is closed")
async function atShop(env, name) {
  const a = await env.player(name);
  const u = meOf(env, a), c = u.char;
  const npcId = Object.keys(env.W.book.npcs).find(id => (env.W.book.npcs[id].services || []).some(s => s.kind === 'shop'));
  const at = env.W.book.npcs[npcId].at;
  u.x = at[0] + 1.5; u.z = at[1];
  env.run(0.2);
  const it = env.rules.rpg.loot.generate(c.gear.weapon.baseKey, 'magic', 'medium', { rng: makeRng(5), ilvl: 2, level: 2 });
  it.id = 'sold1'; c.bag.push(it);
  c.gold = 1000;
  return { a, u, c, npcId, it };
}

test('the shop: buy back what you sold for exactly what you were paid; the item comes back whole', async () => {
  const env = await setup();
  const { a, c, npcId, it } = await atShop(env, 'Hal');
  const before = structuredClone(it);
  await a.send({ t: 'act', a: 'sell', npc: npcId, item: 'sold1' });
  assert.ok(!a.last('err'), 'sold: ' + a.last('err')?.msg);
  const paid = c.gold - 1000;
  assert.ok(paid > 0, 'the sale paid');
  const shop = a.last('win');
  assert.equal(shop.sold.length, 1, 'the shop window lists it under sold this visit');
  assert.equal(shop.sold[0].item.id, 'sold1');
  assert.equal(shop.sold[0].price, paid, 'the buy-back price is what you were paid');
  a.clear();
  await a.send({ t: 'act', a: 'buyback', npc: npcId, item: 'sold1' });
  assert.ok(!a.last('err'), 'bought back: ' + a.last('err')?.msg);
  assert.equal(c.gold, 1000, 'gold back to where it was (a 100% refund)');
  const back = c.bag.find(x => x.id === 'sold1');
  assert.deepEqual(back, before, 'the same item, unchanged');
  assert.equal(a.last('win').sold.length, 0, 'it left the sold list');
  // twice is refused
  a.clear();
  await a.send({ t: 'act', a: 'buyback', npc: npcId, item: 'sold1' });
  assert.match(a.last('err')?.msg || '', /no longer/i);
  assert.equal(c.bag.filter(x => x.id === 'sold1').length, 1, 'no copy');
});

test('the shop: not enough gold to buy back is refused; closing the shop clears the list', async () => {
  const env = await setup();
  const { a, c, npcId } = await atShop(env, 'Ivo');
  await a.send({ t: 'act', a: 'sell', npc: npcId, item: 'sold1' });
  c.gold = 0;
  a.clear();
  await a.send({ t: 'act', a: 'buyback', npc: npcId, item: 'sold1' });
  assert.match(a.last('err')?.msg || '', /costs/i, 'refused for the gold');
  assert.ok(!c.bag.some(x => x.id === 'sold1'), 'not handed back');
  c.gold = 1e5;
  await a.send({ t: 'act', a: 'shop-close', npc: npcId });
  a.clear();
  await a.send({ t: 'act', a: 'buyback', npc: npcId, item: 'sold1' });
  assert.match(a.last('err')?.msg || '', /no longer/i, 'gone after the window closed');
  assert.ok(!c.bag.some(x => x.id === 'sold1'));
});

test('the shop: walking away clears the buy-back list and closes the shop window', async () => {
  const env = await setup();
  const { a, u, npcId } = await atShop(env, 'Jory');
  await a.send({ t: 'act', a: 'sell', npc: npcId, item: 'sold1' });
  assert.equal(a.last('win').sold.length, 1);
  a.clear();
  u.x += 30;
  env.run(1);
  assert.ok(a.all('win').some(w => w.kind === 'close' && w.which === 'shop'), 'the shop window was told to close');
  u.x -= 30;
  env.run(0.2);
  await a.send({ t: 'act', a: 'buyback', npc: npcId, item: 'sold1' });
  assert.match(a.last('err')?.msg || '', /no longer/i, 'the list went with the walk');
});

test('the shop: a dropped connection clears the buy-back list', async () => {
  const env = await setup();
  const { a, npcId, c } = await atShop(env, 'Kell');
  await a.send({ t: 'act', a: 'sell', npc: npcId, item: 'sold1' });
  const R = env.room(a.code);
  const P = [...R.players.values()].find(p => p.char === c);
  assert.ok(P?.sold?.items.length, 'listed before the drop');
  R.away(P.key);
  assert.equal(P.sold, null, 'cleared on the drop');
});

// #243 (owner 2026-12-02): sell by rarity — the shop window names the items (js/game/shop-sort.js sellBatch); quest goods
// are never sold; everything sold waits under "Sold this visit"; one line for the lot
test('#243 the shop sells many at once (sell all of a rarity); quest goods stay', async () => {
  const env = await setup();
  const { a, c, npcId, it } = await atShop(env, 'Ivo');
  const more = env.rules.rpg.loot.generate(c.gear.weapon.baseKey, 'magic', 'medium', { rng: makeRng(9), ilvl: 2, level: 2 });
  more.id = 'sold2'; c.bag.push(more);
  c.bag.push({ id: 'q1', name: 'The Elder\'s letter', type: 'quest', quest: true });
  const { sellBatch } = await import('../../js/game/shop-sort.js');
  const pick = sellBatch(c.bag, 'magic').map(x => x.id);
  assert.deepEqual(pick.sort(), ['sold1', 'sold2']);
  await a.send({ t: 'act', a: 'sell', npc: npcId, items: [...pick, 'q1', 'nope'] });
  assert.ok(!a.last('err'), 'sold: ' + a.last('err')?.msg);
  assert.ok(!c.bag.some(x => x.id === 'sold1' || x.id === 'sold2'), 'both magic items left the bag');
  assert.ok(c.bag.some(x => x.id === 'q1'), 'the quest letter stays');
  assert.ok(c.gold > 1000, 'it paid');
  assert.equal(a.last('win').sold.length, 2, 'both wait to be bought back');
  assert.ok(it);
});
