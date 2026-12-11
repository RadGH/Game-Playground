// Realm Kit W4 — the maps (README "Maps (W4)"; docs/realmkit-research.md §6): the name placer and the map pieces.
// The default realm size (32 km, seed 1) on a 1024² world grid to keep it quick (~40 s).
//   node --test realmkit/tests/w4.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateRealm } from '../js/realm.js';
import { nameFeatures } from '../js/features.js';
import { labelItems, placeLabels, quadsOverlap, STYLES } from '../js/labels.js';
import { renderTile, tileRect, levelFor, maxLevelFor, TILE_PX } from '../js/maptile.js';
import { NameGen } from '../../namegen/js/namegen.js';

const realm = generateRealm({ grid: 1024 }, 1);
const nd = f => JSON.parse(readFileSync(new URL('../../namegen/data/' + f + '.json', import.meta.url), 'utf8'));
nameFeatures(realm.features, new NameGen({ languages: nd('languages'), concepts: nd('concepts'), patterns: nd('patterns') }), 1);
const S = realm.size, WD = realm.world;
const isWater = (x, z) => {
  const i = Math.floor(x / WD.cell), j = Math.floor(z / WD.cell);
  if (i < 0 || j < 0 || i >= WD.N || j >= WD.N) return false;
  const k = j * WD.N + i; return !!WD.sea[k] || (WD.lake[k] >= 0 && !realm.water.lakes[WD.lake[k]]?.dry);
};
const items = labelItems(realm);
// zooms from the whole realm on a phone (~84 m a pixel) to the closest region map (~2 m)
const ZOOMS = [84, 40, 20, 10, 5, 2];

test('names never overlap, stay on the map and land names keep off the water, at every zoom', () => {
  for (const mpp of ZOOMS) {
    const { labels, markers } = placeLabels(items, { size: S, mpp, isWater });
    const W = S / mpp;
    for (let a = 0; a < labels.length; a++) {
      const [x0, y0, x1, y1] = labels[a].bb;
      assert.ok(x0 >= 0 && y0 >= 0 && x1 <= W && y1 <= W, `${mpp} m/px: "${labels[a].text}" leaves the map`);
      for (let b = a + 1; b < labels.length; b++) assert.ok(!quadsOverlap(labels[a].q, labels[b].q), `${mpp} m/px: "${labels[a].text}" overlaps "${labels[b].text}"`);
      if (labels[a].kind === 'land') {
        let wet = 0; for (let v = 0; v <= 4; v++) for (let u = 0; u <= 4; u++) { const x = (x0 + (x1 - x0) * u / 4) * mpp, z = (y0 + (y1 - y0) * v / 4) * mpp; if (isWater(x, z)) wet++; }
        assert.ok(wet / 25 <= 0.5, `${mpp} m/px: land name "${labels[a].text}" ${wet}/25 over water`);
      }
    }
    // no two signs on top of each other
    for (let a = 0; a < markers.length; a++) for (let b = a + 1; b < markers.length; b++) assert.ok(Math.hypot(markers[a].x - markers[b].x, markers[a].z - markers[b].z) / mpp >= markers[a].r * 2, `${mpp} m/px: signs ${markers[a].id} and ${markers[b].id} overlap`);
  }
});

test('few names far out, more close in; the whole realm shows only the big lands and rivers', () => {
  const counts = ZOOMS.map(mpp => placeLabels(items, { size: S, mpp, isWater }).labels);
  const world = counts[0];
  // a phone-sized whole-realm map (390 pixels across): a handful of names, all lands, big rivers or lakes
  assert.ok(world.length >= 3 && world.length <= 16, `whole realm (84 m/px): ${world.length} names`);
  assert.ok(world.every(l => ['land', 'river', 'lake'].includes(l.kind)), 'whole realm: only lands, rivers and lakes');
  // a desktop whole-realm map (~40 m/px): still under one name per 20 000 pixels²
  assert.ok(counts[1].length <= (S / 40) ** 2 / 20000, `40 m/px: ${counts[1].length} names`);
  // more names (in the realm) as the zoom closes in; signs (summits, falls…) only close in
  assert.ok(counts[3].length > world.length, `10 m/px ${counts[3].length} vs ${world.length}`);
  assert.equal(placeLabels(items, { size: S, mpp: 84, isWater }).markers.length, 0, 'no signs on the whole-realm map');
  assert.ok(placeLabels(items, { size: S, mpp: 5, isWater }).markers.length > 0, 'signs at the region zoom');
  // a land's name only where it fits inside its land
  for (const l of counts[1].filter(l => l.kind === 'land')) { const it = items.find(i => i.id === l.id); assert.ok(l.w * 40 <= it.r * 2.2 + 1, `"${l.text}" bigger than its land`); }
});

test('the same names in the same places every time, whatever order they come in', () => {
  for (const mpp of [40, 5]) {
    const a = JSON.stringify(placeLabels(items, { size: S, mpp, isWater }));
    const shuffled = [...items].reverse();
    const b = JSON.stringify(placeLabels(shuffled, { size: S, mpp, isWater }));
    assert.equal(a, b, `${mpp} m/px`);
  }
});

test('name colours: dark coloured ink on a pale halo (readable on snow, sand and forest; no black)', () => {
  const lum = hex => { const c = hex.match(/\w\w/g).map(h => parseInt(h, 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const rgba = s => { const m = s.match(/[\d.]+/g).map(Number); return '#' + m.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join(''); };
  for (const [k, st] of Object.entries(STYLES)) {
    const ink = lum(st.ink), halo = lum(rgba(st.halo)), contrast = (halo + 0.05) / (ink + 0.05);
    assert.ok(contrast >= 7, `${k}: ink on halo ${contrast.toFixed(1)}:1`);
    const c = st.ink.match(/\w\w/g).map(h => parseInt(h, 16));
    assert.ok(Math.max(...c) - Math.min(...c) >= 20 && Math.max(...c) >= 50, `${k}: ink ${st.ink} is a colour, not black / grey`);
    assert.ok(st.haloW >= 3, `${k}: halo ${st.haloW} px`);
  }
});

// ------------------------------------------------------------------ the map pieces
const Wl = realm.waterLevel();
const lake = realm.water.lakes.filter(l => !l.dry).sort((a, b) => b.area - a.area)[0];
const mouth = realm.water.rivers.filter(r => r.wet && r.end === 'sea').sort((a, b) => b.pts.at(-1).w - a.pts.at(-1).w)[0].pts.at(-1);

test('a map piece is wet exactly where the world is under water (the water level above the ground)', () => {
  let n = 0, bad = 0;
  for (const [cx, cz] of [[lake.x, lake.z], [mouth.x, mouth.z], [S / 2, S / 2]]) for (const L of [2, 4, 6]) {
    const span = S / 2 ** L, x0 = Math.max(0, Math.min(S - span, cx - span / 2)), z0 = Math.max(0, Math.min(S - span, cz - span / 2));
    const { wet } = renderTile(realm, { x0, z0, span, px: 128, mask: true, rivers: false });
    const mpp = span / 128;
    for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
      const x = x0 + (i + 0.5) * mpp, z = z0 + (j + 0.5) * mpp, ci = Math.floor(x / WD.cell), cj = Math.floor(z / WD.cell);
      // only where the world grid is clearly one or the other: every cell round it wet by ≥ 0.5 m, or every one dry
      let allWet = true, allDry = true;
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
        const ii = Math.min(WD.N - 1, Math.max(0, ci + a)), jj = Math.min(WD.N - 1, Math.max(0, cj + b)), k = jj * WD.N + ii;
        const w = Wl[k]; if (w === w && w > WD.G[k] + 0.5) allDry = false; else allWet = false;
        if (w === w) allDry = false;
      }
      if (!allWet && !allDry) continue;
      n++;
      if (allWet !== !!wet[j * 128 + i]) bad++;
    }
  }
  assert.ok(n > 20000, `${n} pixels checked`);
  assert.ok(bad / n < 0.01, `${bad} of ${n} pixels wet / dry against the water level`);
});

test('pieces join without seams, repeat exactly, and keep the painter\'s rule (no black)', () => {
  const L = 3, span = S / 2 ** L, i = 3, j = 4;
  const A = renderTile(realm, { ...tileRect(S, L, i, j), px: TILE_PX }).img, B = renderTile(realm, { ...tileRect(S, L, i + 1, j), px: TILE_PX }).img;
  const px = (img, x, y) => (y * TILE_PX + x) * 4;
  let across = 0, inside = 0;
  for (let y = 0; y < TILE_PX; y++) for (let c = 0; c < 3; c++) {
    across += Math.abs(A[px(A, TILE_PX - 1, y) + c] - B[px(B, 0, y) + c]);
    inside += Math.abs(A[px(A, TILE_PX - 2, y) + c] - A[px(A, TILE_PX - 1, y) + c]);
  }
  assert.ok(across <= inside * 1.35 + TILE_PX, `the join differs by ${across}, the columns beside it by ${inside}`);
  assert.deepEqual(renderTile(realm, { ...tileRect(S, L, i, j), px: TILE_PX }).img, A, 'same piece twice');
  let dark = 0; for (let k = 0; k < A.length; k += 4) if (Math.max(A[k], A[k + 1], A[k + 2]) < 34) dark++;
  assert.equal(dark, 0, `${dark} near-black pixels`);
  assert.ok(span > 0);
});

test('the pyramid: the level asked for is never coarser than the screen, the deepest is ~1 m a pixel', () => {
  for (const mpp of [200, 64, 30, 8, 2, 0.5]) {
    const L = levelFor(S, mpp, maxLevelFor(S)), tileMpp = S / 2 ** L / TILE_PX;
    if (L < maxLevelFor(S)) assert.ok(tileMpp <= mpp + 1e-9, `${mpp} m/px → level ${L} (${tileMpp} m/px)`);
    if (L > 0) assert.ok(S / 2 ** (L - 1) / TILE_PX > mpp, `${mpp} m/px: level ${L} finer than needed`);
  }
  assert.ok(S / 2 ** maxLevelFor(S) / TILE_PX <= 1);
});
