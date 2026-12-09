// Town & trades wardrobe (O6, 2026-12-04): data checks + the Schedule Kit job → outfit mapping (js/trades.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dressFor, outfitsFor, outfitItems } from '../js/trades.js';
import DATA from '../../../shared/schedule-data.js';

const T = join(dirname(fileURLToPath(import.meta.url)), '..');
const J = f => JSON.parse(readFileSync(join(T, f), 'utf8'));
const I = J('data/items.json'), P = J('data/props.json').props, O = J('data/outfits.json').outfits, W = J('data/trades.json');
const S = J('models/props/sockets.json');
const TRADE = Object.entries(I.sets).filter(([, s]) => s.category === 'trade'), TOWN = Object.entries(I.sets).filter(([, s]) => s.category === 'town');

test('about 20 profession outfits and about 15 town outfits, both new paintings and reskins', () => {
  assert.ok(TRADE.length >= 20, `${TRADE.length} professions`);
  assert.ok(TOWN.length >= 12, `${TOWN.length} town outfits`);
  for (const list of [TRADE, TOWN]) {
    const made = list.map(([id]) => W.outfits[id].made);
    assert.ok(made.includes('painted') && made.includes('reskin'), 'some painted, some recoloured');
  }
});

test('every outfit is a complete everyday look on both bodies (no armour), painted or recoloured', () => {
  for (const [id, s] of [...TRADE, ...TOWN]) {
    const slots = s.items.map(x => I.items[x]?.slot);
    assert.ok(slots.includes('chest') && slots.includes('feet'), `${id}: chest + feet`);
    assert.ok(O[id], `${id}: its painting entry`);
    for (const x of s.items) {
      const it = I.items[x]; assert.ok(it, `${id}: item ${x}`);
      assert.ok(!['shoulders', 'bracers', 'tabard'].includes(it.slot), `${x}: no armour pieces`);
      if (it.paint && !s.wip) for (const b of ['male', 'female']) assert.ok(existsSync(join(T, 'models', b, it.paint + '.webp')), `${x}: models/${b}/${it.paint}.webp`);
      if (it.attach && !s.wip) for (const a of [].concat(it.attach)) { assert.ok(P[a], `${x}: prop ${a}`); for (const b of ['male', 'female']) assert.ok(S[b][a], `${x}: ${a} placed on ${b}`); }
    }
  }
});

test('professions have a hat or headwear and most a hand prop; the new props are clean held tools and hats', () => {
  const withHat = TRADE.filter(([, s]) => s.items.some(x => ['head', 'eyes'].includes(I.items[x].slot)));
  assert.equal(withHat.length, TRADE.length, 'every profession has headwear (or glasses)');
  const withTool = TRADE.filter(([, s]) => s.items.some(x => ['mainhand', 'offhand'].includes(I.items[x].slot)));
  assert.ok(withTool.length >= TRADE.length * 0.7, `${withTool.length} with a hand prop`);
  for (const t of ['hammer', 'ladle', 'quill', 'lute', 'pick', 'net', 'crook', 'fork', 'shears', 'scroll', 'stick', 'basket', 'pin'])
    assert.ok(I.items['tool_' + t] && P['tool_' + t], `tool_${t}`);
});

test('colour variants: each outfit has colours made ahead for every painted piece', () => {
  for (const [id, o] of Object.entries(W.outfits)) {
    if (o.wip) continue;
    assert.ok(o.colours.length >= 1, `${id}: at least one colour`);
    for (const c of o.colours) for (const x of I.sets[id].items) {
      const it = I.items[x]; if (it.round !== W.round || !it.paint) continue;
      assert.ok(I.items[x + '_' + c], `${x}_${c}`);
      for (const b of ['male', 'female']) assert.ok(existsSync(join(T, 'models', b, I.items[x + '_' + c].paint + '.webp')), `${b} ${x}_${c}`);
    }
  }
});

test('every Schedule Kit job and resident role dresses in something of its own', () => {
  for (const j of DATA.jobs) assert.ok(W.dress.jobs[j.id]?.length, `job ${j.id}`);
  for (const [r] of DATA.residents) assert.ok(W.dress.roles[r]?.length, `role ${r}`);
  const npc = (job, label, role = 'worker', seed = 7) => ({ id: label, job, label, role, seed });
  const pick = (n, sex) => dressFor(n, W, I, { sex });
  assert.equal(pick(npc('smith', 'Smith (Forge)')).outfit, 'trade_smith');
  assert.equal(pick(npc('shopkeeper', 'Shopkeeper (Bakery)')).outfit, 'trade_baker');
  assert.equal(pick(npc('shopkeeper', 'Shopkeeper (Tailor)')).outfit, 'trade_tailor');
  assert.equal(pick(npc('guard', 'Guard (East gate)')).outfit, 'trade_guard');
  assert.ok(['trade_priest', 'trade_monk'].includes(pick(npc('priest', 'Priest (Chapel)')).outfit));
  assert.ok(['trade_cook', 'trade_innkeeper'].includes(pick(npc('innkeeper', 'Innkeeper (Inn)')).outfit));
  // the same person always the same clothes; a crowd of villagers is varied; no dresses on men when sex is given
  const a = pick(npc(null, 'Villager', 'villager', 42), 'male'), b = pick(npc(null, 'Villager', 'villager', 42), 'male');
  assert.deepEqual(a, b);
  const many = new Set(), cols = new Set();
  for (let s = 0; s < 60; s++) { const d = pick(npc(null, 'Villager', 'villager', s), 'male'); many.add(d.outfit); cols.add(d.outfit + d.colour); assert.ok(!W.outfits[d.outfit].dress, `${d.outfit} on a man`); }
  assert.ok(many.size >= 4 && cols.size >= 8, `${many.size} outfits, ${cols.size} outfit + colour pairs among 60 villagers`);
  for (const d of [pick(npc(null, 'x', 'labourer', 3)), pick(npc('trader', 'Trader (Fish stall)'))]) for (const x of d.items) assert.ok(I.items[x], x);
  assert.equal(outfitsFor({ role: 'nobody' }, W).why, 'any');
});

test('O14a: a job per profession (a game names its people by trade), a hand-picked outfit, the pieces of one outfit', () => {
  const want = { blacksmith: 'trade_smith', miller: 'trade_baker', cook: 'trade_cook', merchant: 'trade_merchant', scholar: 'trade_scholar', mage: 'trade_scholar', minstrel: 'trade_bard', bard: 'trade_bard', sailor: 'trade_sailor', miner: 'trade_miner', hunter: 'trade_hunter', courier: 'trade_courier', vagabond: 'trade_beggar', monk: 'trade_monk', herbalist: 'trade_healer', fisher: 'trade_fisher', woodcutter: 'trade_woodcutter', stablemaster: 'trade_groom', weaver: 'trade_tailor', tailor: 'trade_tailor', shepherd: 'trade_shepherd' };
  for (const [job, outfit] of Object.entries(want)) assert.equal(dressFor({ id: 'x-' + job, job }, W, I, { sex: 'male' }).outfit, outfit, job);
  // noble: the gown only for a woman
  // (O20: the noble's list also holds the Rich / Splendid civil outfits — never a gown on the man)
  for (let i = 0; i < 20; i++) { const o = dressFor({ id: 'lord' + i, job: 'noble' }, W, I, { sex: 'male' }).outfit; assert.ok(W.outfits[o].tier >= 4 && !W.outfits[o].dress, o); }
  // the same person is the same every time
  assert.deepEqual(dressFor({ id: 'smith_ulla', job: 'smith' }, W, I, { sex: 'female' }), dressFor({ id: 'smith_ulla', job: 'smith' }, W, I, { sex: 'female' }));
  // forced outfit
  const d = dressFor({ id: 'witch', job: 'smith' }, W, I, { outfit: 'town_longcoat' });
  assert.equal(d.outfit, 'town_longcoat'); assert.equal(d.why, 'outfit');
  // one outfit by hand: colour, its own hat / none / another hat, hands empty
  const own = outfitItems('trade_smith', W, I, { colour: 'charcoal' });
  assert.ok(own.items.includes('hat_trade_smith') || own.items.some(x => x.startsWith('hat_trade_smith')), 'own hat');
  assert.ok(own.items.some(x => x.endsWith('_charcoal')), 'colour copies');
  const bare = outfitItems('trade_smith', W, I, { hat: false, tools: false });
  assert.ok(!bare.items.some(x => ['head', 'mainhand', 'offhand'].includes(I.items[x].slot)), 'no hat, no tools');
  const other = outfitItems('trade_smith', W, I, { hat: 'hat_town_felt', tools: false });
  assert.equal(other.items.filter(x => I.items[x].slot === 'head').join(), 'hat_town_felt');
  assert.deepEqual(outfitItems('nope', W, I).items, []);
  assert.equal(outfitItems('trade_smith', W, I, { colour: 'not-a-colour' }).items.some(x => x.includes('not-a-colour')), false);
});
