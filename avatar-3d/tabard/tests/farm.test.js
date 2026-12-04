// Farm & town wardrobe (2026-12-03, checklist item 10; Larkfield round-2 T3 / T4 / T5 / T7): data checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXTRA, TOOL_CLIPS, TOOL_STANCES, toolOf, weaponKind, attacksFor, stanceFor } from '../js/anims-catalog.js';
import { STRIKES } from '../js/anims-strike.js';
import { WORK } from '../js/anims-work.js';
import { dyePixels, oklab, rgb, hexRgb } from '../js/dye.js';

const T = join(dirname(fileURLToPath(import.meta.url)), '..');
const J = f => JSON.parse(readFileSync(join(T, f), 'utf8'));
const I = J('data/items.json'), P = J('data/props.json').props, R = J('data/regions.json'), O = J('data/outfits.json').outfits;
const S = J('models/props/sockets.json'), DY = J('data/dye.json');
const FARM = Object.entries(I.sets).filter(([, s]) => s.category === 'farm');

test('about 20 farm & town outfits, each a full set of everyday pieces painted on both bodies', () => {
  assert.ok(FARM.length >= 20, `${FARM.length} outfits`);
  for (const [id, s] of FARM) {
    assert.ok(O[id] && O[id].style === 'farm', `${id}: its painting text`);
    const slots = s.items.map(x => I.items[x].slot);
    for (const sl of ['chest', 'feet']) assert.ok(slots.includes(sl), `${id} has ${sl}`);
    for (const x of s.items) {
      const it = I.items[x]; assert.ok(it, x);
      assert.ok(!['shoulders', 'bracers', 'offhand', 'tabard', 'back'].includes(it.slot), `${x}: no armour pieces in a farm outfit`);
      if (it.paint && !it.wip) for (const b of ['male', 'female']) assert.ok(existsSync(join(T, 'models', b, it.paint + '.webp')), `${x}: models/${b}/${it.paint}.webp`);
      for (const box of it.boxes || []) assert.ok(R.regions[box], `${x}: unknown box ${box}`);
    }
  }
});

test('weather wear, farm hats, glasses, scarf, belts: all present and seated', () => {
  const of = (slot, g) => Object.entries(I.items).filter(([, it]) => it.slot === slot && it.farm && (!g || it.farm === g) && !it.reskinOf);
  assert.ok(of('head').length >= 5, 'five farm hats'); assert.ok(of('eyes').length >= 3, 'glasses'); assert.ok(of('neck').length >= 1, 'a scarf');
  assert.ok(Object.values(I.items).some(it => /slicker/i.test(it.name)), 'a rain slicker');
  assert.ok(Object.values(I.items).some(it => /wellies/i.test(it.name)), 'wellies');
  assert.ok(Object.values(I.items).some(it => /winter coat/i.test(it.name)), 'a winter coat');
  assert.ok(Object.values(I.items).some(it => it.farm && it.slot === 'hands'), 'gloves');
  for (const [id, it] of Object.entries(I.items)) {
    if (!it.farm || !it.attach) continue;
    for (const a of [].concat(it.attach)) { assert.ok(P[a], `${id}: prop ${a}`); for (const b of ['male', 'female']) assert.ok(S[b][a], `${id}: ${a} has a place on ${b}`); }
  }
  assert.ok(I.slots.eyes && I.slots.neck, 'the glasses and neck slots');
});

test('tools: hoe, can, axe, maul, scythe, rod (+ seed bag), each in four tiers, with their clips and idles', () => {
  for (const t of ['hoe', 'can', 'axe', 'maul', 'scythe', 'rod']) {
    const id = 'tool_' + t;
    assert.equal(weaponKind(id, I.items[id].name), 'tool');
    assert.equal(toolOf(id + '_gold'), t);
    for (const tier of ['copper', 'iron', 'gold']) { assert.ok(I.items[`${id}_${tier}`], `${id}_${tier}`); assert.ok(P[`${id}_${tier}`].reskinOf === id); }
    for (const c of TOOL_CLIPS[t]) assert.ok(EXTRA[c] && (STRIKES[c] || EXTRA[c].kit), `${t}: clip ${c}`);
    assert.deepEqual(attacksFor(id, null, I.items), TOOL_CLIPS[t]);
    assert.equal(stanceFor(id, null, I.items), TOOL_STANCES[t] || null);
  }
  assert.ok(I.items.seedbag_farm, 'the seed bag');
  for (const c of ['hoeChop', 'axeChop', 'splitMaul', 'scytheSweep', 'rodReel']) assert.equal(STRIKES[c].hands, 'two', c + ': both hands on the handle');
  assert.ok(STRIKES.hoeChop.gap > 0.3 && STRIKES.scytheSweep.gap < -0.3, 'the off hand up the hoe, down the snath');
});

test('farm & home clips: carry, eat, read (standing and sitting) are work poses, all in the Clips group', () => {
  for (const c of ['carryBox', 'carryBoxWalk', 'carrySack', 'carrySackWalk', 'eat', 'sitEat', 'read', 'sitRead']) {
    assert.ok(WORK[c], c); assert.equal(EXTRA[c].group, 'Farm & home clips'); assert.equal(EXTRA[c].hands, 'free', c + ': hands free (tools hidden)');
  }
  for (const [c, w] of Object.entries(WORK)) { const k = w.from ? WORK[w.from].keys : w.keys; assert.ok(k.length >= 1 && ['idle', 'walk', 'seated'].includes(w.base), c); }
});

test('dye test: the recolour keeps unmasked pixels, lands the anchor on the dye, keeps light and shade', () => {
  const px = new Uint8ClampedArray([168, 50, 42, 255, 168, 50, 42, 255, 84, 25, 21, 255]);
  const anchor = oklab(168, 50, 42), target = oklab(...hexRgb('#2f5a3a'));
  dyePixels(px, new Uint8Array([0, 255, 255]), anchor, target);
  assert.deepEqual([...px.slice(0, 3)], [168, 50, 42], 'mask 0: as painted');
  const got = [...px.slice(4, 7)], want = rgb(...target);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(got[i] - want[i]) <= 2, `anchor -> dye ${got} vs ${want}`);
  assert.ok(px[8] + px[9] + px[10] < got[0] + got[1] + got[2], 'a darker painted pixel stays darker');
  for (const [o, s] of Object.entries(DY.outfits)) {
    assert.ok(I.sets[o]?.dyeTest, `${o} is a dye-test outfit`);
    for (const b of ['male', 'female']) { assert.equal(s.anchor[b].length, 3); assert.ok(existsSync(join(T, 'models', b, o + '_dye.png')), `${o} mask on ${b}`); }
    for (const c of s.variants) assert.ok(DY.palette.some(p => p.id === c) && I.items[s.item + '_' + c], `${o}: variant ${c}`);
  }
  assert.equal(DY.palette.length, 16, 'sixteen named dyes');
});
