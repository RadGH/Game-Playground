// Realm Kit — T1 tree spacing (owner 2026-12-10: "big trees spawn too close to each other"), checked in Node:
//   node --test realmkit/tests/t1.test.mjs
// Two trees never stand closer than CROWN_GAP × the sum of their crown radii (Tree Kit crown ÷ height), across tile
// edges too; giants keep their room; the wood stays a wood (most trees kept); the same tile plants the same trees.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm } from '../js/realm.js';
import { plantTile, crownRadius, CROWN_GAP, isShrub } from '../js/plant.js';

const realm = generateRealm({}, 1);
// W1: the woods are found in the realm (every world is laid out by its physics now): the thickest temperate wood
// (giants grow in thick temperate woods) and the thickest wood of any kind
const wood = ok => { const so = realm.newSurfaceOut(); let b = null; for (let j = 2; j < 78; j++) for (let i = 2; i < 78; i++) { const x = i * realm.size / 80, z = j * realm.size / 80; realm.surfaceAt(x, z, realm.heightAt(x, z, 8), 0.05, so); if (ok(so.biome) && (!b || so.trees > b.t)) b = { x, z, t: so.trees }; } return [Math.floor(b.x / 128) * 128 - 128, Math.floor(b.z / 128) * 128]; };
const FOREST = wood(b => /temperate|elder|rainforest|deciduous|mixed/.test(b));
const THICK = wood(() => true);
const trees = T => { const a = T.trees, out = []; for (let i = 0; i < a.length; i += 6) { const id = T.kinds[a[i + 5]].split('|')[0]; if (!isShrub(id)) out.push({ x: a[i], z: a[i + 2], h: a[i + 3], id }); } return out; };

test('no two trees closer than their crowns allow, inside a tile and across tile edges', () => {
  const all = [];
  for (const W of [FOREST, THICK]) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) all.push(...trees(plantTile(realm, W[0] + i * 128, W[1] + j * 128)));
  assert.ok(all.length > 300, `woods (${all.length} trees on 8 tiles)`);
  let bad = 0, worst = '';
  for (let p = 0; p < all.length; p++) for (let q = p + 1; q < all.length; q++) {
    const A = all[p], B = all[q], d = Math.hypot(A.x - B.x, A.z - B.z), need = (crownRadius(A.id, A.h) + crownRadius(B.id, B.h)) * CROWN_GAP;
    if (d < need - 1e-3) { bad++; worst ||= `${A.id} ${A.h.toFixed(0)} m and ${B.id} ${B.h.toFixed(0)} m ${d.toFixed(1)} m apart (need ${need.toFixed(1)})`; }
  }
  assert.equal(bad, 0, worst);
});

test('giants keep the room their crowns need, and the wood stays a wood', () => {
  let big = 0, n = 0;
  for (let i = 0; i < 6; i++) { const t = trees(plantTile(realm, FOREST[0] + i * 128, FOREST[1])); n += t.length; big += t.filter(x => x.h > 30).length; }
  assert.ok(big >= 3, `giants still grow (${big})`);
  let thick = 0; for (let i = 0; i < 3; i++) thick += trees(plantTile(realm, THICK[0] + i * 128, THICK[1])).length;
  // (before the spacing: ~138 a tile here; with it ~96 — a thick wood still, the crowding gone)
  // (W1: the thickest wood is whatever this world grows — a taiga here, ~60-65 a tile; the old seed-1 wood ~96)
  assert.ok(thick / 3 > 55, `a thick wood keeps ~${Math.round(thick / 3)} trees a 128 m tile`);
});

test('the same tile plants the same trees (spacing reads the neighbours, not the order)', () => {
  const a = plantTile(realm, FOREST[0], FOREST[1]), b = plantTile(realm, FOREST[0], FOREST[1]);
  assert.deepEqual(Array.from(a.trees), Array.from(b.trees));
});
