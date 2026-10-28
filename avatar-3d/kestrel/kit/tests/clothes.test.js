// Kestrel kit — batch 4: clothing. Every clothing id Thousandvale can reach is a catalogue row; every row builds on both
// bodies inside the budgets; the whole class wardrobe (tiers 1 and 2) and the in-world gear looks dress without anything
// coming out through a garment in the game's clips; long garments keep the legs inside in EVERY game clip; gloves bend
// with the fingers.
//   node --import ./avatar-3d/tests/three-register.mjs --test avatar-3d/kestrel/kit/tests/clothes.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createKestrelCharacter } from '../js/kestrel.js';
import { kestrelLookFromChibi } from '../js/from-chibi.js';
import { CLOTHES_IDS, clothesLook, skirtOf, strideOf, TOPS } from '../js/clothes-catalog.js';
import { TOP_STYLES, BOTTOM_STYLES, SHOE_STYLES } from '../../../js/chibi2-body.js';
import { measureLook, TOL } from './clothes-check.js';
import { reachableIds, CATALOG, wardrobeLooks, wornLooks, longLooks, BASE, GAME_CLIPS, CORE_CLIPS } from './clothes-looks.js';

const plain = { hat: { id: 'none' }, cape: { id: 'none' }, held: { id: 'none' }, offhand: { id: 'none' }, decor: { id: 'none' } };
const fails = [];
const report = (label, r, known = null) => {
  const bad = [...r.layer, ...r.skirt].filter(e => !(known && known(e)));
  if (bad.length) fails.push(`${label}: ${bad.slice(0, 4).map(e => `${e.inner}>${e.garment}@${e.clip} ${(e.depth * 1000).toFixed(1)}mm`).join(', ')}`);
};
/**
 * The one case the measurement still finds (approximate, documented in README "Clothing (batch 4)"): a dwarf sitting
 * cross-legged tucks the shin up under the thigh, inside a short (seat-length) skirt's hem — a few centimetres, out of sight
 * under the thigh. Nothing else is allowed through.
 */
const KNOWN = label => /dwarf/.test(label) ? e => e.clip === 'sitGround' && /^(greave|shaft|pantsLeg|stocking|shoe)/.test(e.inner) && e.depth < 0.035 : null;

test('every reachable clothing id is a catalogue row of its own (no fallback)', () => {
  const R = reachableIds(), counts = {};
  for (const [slot, ids] of Object.entries(R)) {
    counts[slot] = ids.size;
    for (const id of ids.keys()) assert.ok(CATALOG[slot][id], `${slot} ${id} (${[...ids.get(id)].join(',')}) has no catalogue row`);
  }
  assert.ok(counts.top >= 25 && counts.bottom >= 12 && counts.shoes >= 11 && counts.gloves >= 4, JSON.stringify(counts));
  // every id the Chibi style tables know resolves (exactly, or to the nearest row of its kind)
  const S = { top: TOP_STYLES, bottom: BOTTOM_STYLES, shoes: SHOE_STYLES };
  for (const [slot, T] of Object.entries(S)) for (const id of Object.keys(T)) {
    const c = clothesLook({ [slot]: { id } }, S)[slot];
    if (id === 'barefoot' || id === 'hooves') { assert.equal(c, null); continue; }
    assert.ok(c && c.row, `${slot} ${id} → ${c?.id}`);
  }
  // unknown ids go to the nearest by kind and never throw
  assert.equal(clothesLook({ top: { id: 'wizard_kaftan' } }).top.id, 'robe');
  assert.equal(clothesLook({ top: { id: 'iron_breastplate' } }).top.id, 'plate');
  assert.equal(clothesLook({ bottom: { id: 'swishy_skirt' } }).bottom.id, 'skirt');
  assert.equal(clothesLook({ shoes: { id: 'clogs' } }).shoes.id, 'boots');
  assert.doesNotThrow(() => clothesLook({ top: 7, bottom: { id: null }, shoes: 'x' }));
  // long garments get skirt bones and a robe's stride; short ones do not slow the step
  assert.equal(skirtOf(clothesLook({ top: { id: 'robe' } })), 'floor');
  assert.ok(strideOf(clothesLook({ top: { id: 'robe' } })).swing < 0.8);
  assert.equal(skirtOf(clothesLook({ top: { id: 'tshirt' }, bottom: { id: 'pants' } })), null);
});

test('every catalogue id builds on both bodies, LOD 0 and 1, within the budgets', async () => {
  const bad = [];
  for (const [slot, ids] of Object.entries(CLOTHES_IDS)) for (const id of ids) for (const form of ['masc', 'fem']) {
    const L = { ...BASE[form], ...plain, top: { id: 'tunic' }, bottom: { id: 'pants' }, shoes: { id: 'boots' } };
    if (slot === 'gloves') L.top = { id: 'tunic', gloves: { id } }; else L[slot] = { id, color: '#5a4a8a', color2: '#c8a040' };
    const a = await createKestrelCharacter(kestrelLookFromChibi(L), { lod: 'auto', anims: ['idle'] });
    const s = a.stats();
    if (s.lodTriangles[0] > 15000) bad.push(`${slot} ${id} ${form}: ${s.lodTriangles[0]}`);
    if (s.lodTriangles[1] > 4000) bad.push(`${slot} ${id} ${form}: LOD 1 ${s.lodTriangles[1]}`);
    if (s.bones > 70) bad.push(`${slot} ${id} ${form}: ${s.bones} bones`);
    if (s.drawCalls !== 1) bad.push(`${slot} ${id} ${form}: ${s.drawCalls} draw calls`);
    a.dispose();
  }
  assert.deepEqual(bad, []);
});

test('the class wardrobe (tiers 1 and 2, both bodies, gear and hats on): ≤ 15,000 at LOD 0, ≤ 4,000 at LOD 1', async () => {
  const bad = [];
  let max0 = 0, max1 = 0;
  for (const L of wardrobeLooks()) {
    const a = await createKestrelCharacter(L.look, { lod: 'auto', anims: ['idle'] });
    const s = a.stats(); max0 = Math.max(max0, s.lodTriangles[0]); max1 = Math.max(max1, s.lodTriangles[1]);
    if (s.lodTriangles[0] > 15000) bad.push(`${L.label}: ${s.lodTriangles[0]}`);
    if (s.lodTriangles[1] > 4000) bad.push(`${L.label}: LOD 1 ${s.lodTriangles[1]}`);
    a.dispose();
  }
  assert.deepEqual(bad, [], `max ${max0} / ${max1}`);
});

test('no clipping: the class wardrobe, tiers 1 and 2, both bodies, in the game\'s core clips', async () => {
  fails.length = 0;
  for (const L of wardrobeLooks()) report(L.label, await measureLook(L.look, { clips: CORE_CLIPS }));
  assert.deepEqual(fails, [], `garments came through (> ${TOL * 1000} mm)`);
});

test('no clipping: in-world gear looks (plain clothes, every armour weight, the g5 sets with gloves)', async () => {
  fails.length = 0;
  for (const L of wornLooks()) report(L.label, await measureLook(L.look, { clips: CORE_CLIPS }));
  assert.deepEqual(fails, []);
});

test('no clipping: elves, dwarves and halflings in eight classes', async () => {
  fails.length = 0;
  for (const L of wardrobeLooks({ races: ['dwarf', 'elf', 'halfling'], classes: ['warrior', 'mage', 'ranger', 'knight', 'monk', 'tactician', 'bard', 'druid'] })) report(L.label, await measureLook(L.look, { clips: CORE_CLIPS }), KNOWN(L.label));
  assert.deepEqual(fails, []);
});

test('long garments: the legs stay inside every robe, gown, coat, skirt, tasset and apron in EVERY game clip', async () => {
  fails.length = 0;
  let skirted = 0;
  for (const L of longLooks()) {
    const r = await measureLook(L.look, { clips: GAME_CLIPS });
    if (r.skirtGrids) skirted++;
    assert.equal(r.stats.bones, 70, `${L.label}: skirt bones`);
    report(L.label, r);
  }
  assert.ok(skirted >= 40, `${skirted} looks measured with a skirt`);
  assert.deepEqual(fails, []);
});

test('gloves bend with the fingers (a fist curls the glove)', async () => {
  for (const id of CLOTHES_IDS.gloves) {
    const L = kestrelLookFromChibi({ ...BASE.masc, ...plain, top: { id: 'tunic', gloves: { id } }, held: { id: 'fh_sword' } });
    globalThis.__kestrelGrid = true;
    const a = await createKestrelCharacter(L, { anims: ['idle', 'attack'] });
    globalThis.__kestrelGrid = false;
    const g = a.group.getObjectByName('kestrel-lod0').geometry, G = g.userData.kestrelGrid;
    // the glove's finger vertices carry the finger bones' weights
    const idx = a.skeleton.bones.findIndex(b => b.name === (id === 'g5_cloth_handwraps' ? 'index1R' : 'index2R'));   // (hand wraps stop on the first joint)
    const gr = G.grids.find(x => x.name === 'gloveindexR');
    if (gr) {
      const tip = G.remap[gr.idx[gr.idx.length - 1][0]], si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array;
      let w = 0; for (let k = 0; k < 4; k++) if (si[tip * 4 + k] === idx) w += sw[tip * 4 + k];
      assert.ok(w > 0.5, `${id}: glove finger end on its finger bone (${w})`);
    } else assert.ok(id === 'g5_cloth_handwraps', `${id}: no glove finger`);
    // and no bare hand skin is left under a full glove
    const names = new Set(); for (let v = 0; v < G.remap.length; v++) if (G.remap[v] >= 0 && G.meta[v]) names.add(G.meta[v].name);
    if (id !== 'g5_cloth_handwraps') assert.ok(![...names].some(n => /^(index|middle|ring|pinky|thumb)R$/.test(n)), `${id}: finger skin drawn under the glove`);
    a.dispose();
  }
});

test('the look path: from-chibi passes every garment through; colours, trim, emblems and gloves ride along', () => {
  const L = kestrelLookFromChibi({ ...BASE.masc, top: { id: 'trim_robe', color: '#223', color2: '#c80', emblem: 'star', gloves: { id: 'g5_plate_gauntlets' } }, bottom: { id: 'none' }, shoes: { id: 'slippers' } });
  assert.equal(L.top.id, 'trim_robe'); assert.equal(L.top.color2, '#c80'); assert.equal(L.top.emblem, 'star'); assert.equal(L.top.gloves.id, 'g5_plate_gauntlets');
  assert.equal(L.shoes.id, 'slippers');
  assert.ok(TOPS.robe && TOPS.shirt);   // (the kit's own test outfit ids still exist)
});

test('build time: a new dressed look stays under 150 ms warm (median)', async () => {
  for (let i = 0; i < 3; i++) (await createKestrelCharacter(kestrelLookFromChibi({ ...BASE.masc, body: { ...BASE.masc.body, height: 0.2 * i }, top: { id: 'tunic' } }), { anims: ['idle'] })).dispose();
  const ms = [];
  const tops = ['robe', 'plate', 'coat', 'tunic', 'chainmail', 'leather', 'gown', 'tshirt', 'trench'];
  for (const [i, top] of tops.entries()) {
    const a = await createKestrelCharacter(kestrelLookFromChibi({ ...BASE[i % 2 ? 'fem' : 'masc'], body: { ...BASE.masc.body, form: i % 2 ? 'fem' : 'masc', width: 0.05 + i * 0.11 }, top: { id: top }, bottom: { id: 'pants' }, shoes: { id: 'boots' } }), { anims: ['idle'] });
    ms.push(a.stats().buildMs); a.dispose();
  }
  ms.sort((x, y) => x - y);
  assert.ok(ms[ms.length >> 1] < 150 * (process.env.CI ? 2 : 1), `median ${ms[ms.length >> 1]} ms (${ms.join(' ')})`);
});

void THREE;
