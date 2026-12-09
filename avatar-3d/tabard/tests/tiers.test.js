// Civilian clothing tiers (O20, 2026-12-08): five tiers (Plain, Common, Fine, Rich, Splendid), tier + value on every outfit
// and piece, dressFor({ wealth }) and the Schedule Kit role -> tier mapping (js/trades.js; tools/civil-wardrobe.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dressFor, tierFor, tierOutfits } from '../js/trades.js';

const T = join(dirname(fileURLToPath(import.meta.url)), '..');
const J = f => JSON.parse(readFileSync(join(T, f), 'utf8'));
const I = J('data/items.json'), P = J('data/props.json').props, O = J('data/outfits.json').outfits, W = J('data/trades.json');
const CIVIL = Object.entries(I.sets).filter(([, s]) => s.category === 'civil');
const tierOfOutfit = items => { const chest = items.find(x => I.items[x]?.slot === 'chest'); return I.items[chest]?.tier; };

test('five tiers, each worth clearly more than the last; every outfit has a tier and a value', () => {
  const L = W.tiers.levels;
  assert.deepEqual(L.map(l => l.name), ['Plain', 'Common', 'Fine', 'Rich', 'Splendid']);
  for (let i = 1; i < L.length; i++) assert.ok(L[i].value >= L[i - 1].value * 3, `${L[i].name} worth 3x ${L[i - 1].name}`);
  for (const [id, o] of Object.entries(W.outfits)) {
    assert.ok(o.tier >= 1 && o.tier <= 5, `${id}: tier`);
    assert.equal(o.value, L[o.tier - 1].value, `${id}: value`);
  }
});

test('every tier has 3-4 outfits per body counting the new ones; 14+ new paintings with design guides', () => {
  for (let t = 1; t <= 5; t++) for (const body of ['male', 'female']) {
    const all = Object.entries(W.outfits).filter(([, o]) => o.tier === t && (body === 'female' || !o.dress) && (o.category !== 'trade' || t >= 4));
    assert.ok(all.length >= 3, `tier ${t} ${body}: ${all.length} outfits (made or queued)`);
  }
  const painted = CIVIL.filter(([id]) => O[id].all);
  assert.ok(painted.length >= 14, `${painted.length} new paintings`);
  for (const [id] of painted) assert.ok(existsSync(join(T, 'data/guides', id + '.json')), `${id}: guide`);
});

test('civil pieces carry tier and value; colours 3+ per outfit; every piece and extra exists', () => {
  for (const [id, s] of CIVIL) {
    assert.ok((W.outfits[id].colours || []).length >= 3 || W.outfits[id].wip, `${id}: 3+ colours`);
    for (const x of s.items) {
      const it = I.items[x]; assert.ok(it, `${id}: ${x}`);
      if (it.round === 'civil-2026-12-08') { assert.ok(it.tier >= 1 && it.value > 0, `${x}: tier + value`); }
    }
    const slots = s.items.map(x => I.items[x].slot);
    assert.ok(slots.includes('chest') && slots.includes('feet'), `${id}: chest + feet`);
  }
  for (const [t, ex] of Object.entries(W.tiers.extras)) for (const slot of ['head', 'neck', 'belt', 'back'])
    for (const x of ex[slot] || []) { assert.ok(I.items[x], `tier ${t} extra ${x}`); assert.equal(I.items[x].slot, slot, `${x} slot`); }
  // decorations climb: the richest extras are worth more than the plainest
  const worth = t => Math.max(...['neck', 'belt', 'back'].flatMap(s => W.tiers.extras[t][s] || []).map(x => I.items[x].value || 0));
  for (let t = 2; t <= 5; t++) assert.ok(worth(t) >= worth(t - 1), `tier ${t} extras worth at least tier ${t - 1}'s`);
});

test('new props: hats, neck pieces and belts are our own data, recoloured capes point at real capes', () => {
  for (const [id, p] of Object.entries(P).filter(([, p]) => p.round === 'civil-2026-12-08')) {
    if (p.reskinOf) { assert.ok(P[p.reskinOf], `${id}: ${p.reskinOf}`); continue; }
    assert.ok(['cap', 'scarf', 'belt'].includes(p.build.shape), `${id}: ${p.build.shape}`);
    assert.ok(p.look.length > 40, `${id}: a look`);
  }
});

test('wealth words and numbers pick the tier; auto follows the Schedule Kit job / role', () => {
  assert.equal(tierFor({}, W, 'beggar'), 1); assert.equal(tierFor({}, W, 'merchant'), 3);
  assert.equal(tierFor({}, W, 'noble'), 4); assert.equal(tierFor({}, W, 'royal'), 5); assert.equal(tierFor({}, W, 9), 5);
  assert.equal(tierFor({ job: 'shopkeeper', role: 'worker' }, W, 'auto'), 3);
  assert.equal(tierFor({ job: 'farmer', role: 'worker' }, W, 'auto'), 1);
  assert.equal(tierFor({}, W, undefined), null);
  // residents wobble round their role's tier by seed, never more than one step
  const seen = new Set(); for (let i = 0; i < 200; i++) { const t = tierFor({ id: 'r' + i, role: 'villager', seed: i * 31 + 7 }, W, 'auto'); seen.add(t); assert.ok(Math.abs(t - 2) <= 1); }
  assert.ok(seen.size >= 2, 'a street is not one tier');
});

test('dressFor with a wealth dresses at that tier (or the nearest finished one); a beggar is plain, a noble rich', () => {
  const finished = t => tierOutfits(W, t).length > 0;
  for (const [w, want] of [['beggar', 1], ['common', 2], ['merchant', 3], ['noble', 4], ['royal', 5]]) for (const sex of ['male', 'female']) for (let s = 0; s < 12; s++) {
    const d = dressFor({ id: `p${s}`, role: 'villager', seed: 1000 + s * 17 }, W, I, { sex, wealth: w });
    assert.ok(d.items.length, `${w}: dressed`);
    if (finished(want)) assert.equal(d.tier, want, `${w} ${sex}: tier ${d.tier}`);
    else assert.ok(Math.abs(d.tier - want) <= 2, `${w}: nearest tier`);
    assert.equal(tierOfOutfit(d.items) ?? d.tier, d.tier, `${w}: the clothes are of tier ${d.tier}`);
    assert.ok(d.value > 0, 'a value');
    if (sex === 'male') assert.ok(!W.outfits[d.outfit].dress, 'no gown on the man');
    for (const x of d.items) assert.ok(I.items[x] && !I.items[x].wip, `${x} finished`);
  }
  // richer = worth more on average
  const avg = w => { let v = 0; for (let s = 0; s < 40; s++) v += dressFor({ id: 'v' + s, role: 'villager', seed: s * 13 }, W, I, { wealth: w }).value; return v / 40; };
  assert.ok(avg('beggar') < avg('common') && avg('common') < avg('merchant') && avg('merchant') < avg('noble'), 'values climb');
});

test('without a wealth dressFor is unchanged in kind: a job still wears its trade; tiers do not override a hand-picked outfit', () => {
  const smith = dressFor({ id: 's', job: 'smith', role: 'worker', label: 'Smith (Forge)', seed: 3 }, W, I, {});
  assert.equal(smith.outfit, 'trade_smith');
  const auto = dressFor({ id: 's', job: 'smith', role: 'worker', label: 'Smith (Forge)', seed: 3 }, W, I, { wealth: 'auto' });
  assert.equal(auto.outfit, 'trade_smith', 'a job keeps its work clothes at its own tier');
  const forced = dressFor({ id: 'n', role: 'villager', seed: 4 }, W, I, { outfit: 'trade_noble', wealth: 'beggar' });
  assert.equal(forced.outfit, 'trade_noble');
  const none = dressFor({ id: 'x', role: 'villager', seed: 9 }, W, I, { wealth: 'noble', extras: false });
  const own = new Set(I.sets[none.outfit].items);
  for (const x of none.items) assert.ok(own.has(x) || own.has(I.items[x]?.reskinOf), `extras: false adds none (${x} is the outfit's own)`);
});
