// Biome Kit — fish (js/fish.js, 2026-12-02, Larkfield A7): every game fish has a look and builds under 200 triangles,
// as long as the game says (the middle of its size range ±30 %), textured on the shared atlas (rule 77), no two alike.
//   node --test biomekit/tests/fish.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const F = await import('../js/fish.js');
const S = await import('../js/smallprops.js');
const { gameData, ids, checkGeometry } = await import('./small-props-check.mjs');
const fishData = gameData('fish.json');

test('every fish in the game has a look row, and every row builds', () => {
  if (fishData) for (const id of ids(fishData).filter(k => k !== 'junk_ids')) assert.ok(F.fishList().includes(id), `no look for fish "${id}"`);
  assert.ok(F.fishList().length >= 29);
  assert.throws(() => F.fishGeometry('no_such_fish'));
});

test('≤ 200 triangles, finite, uv in the atlas, as long as the game says', () => {
  for (const id of F.fishList()) {
    const s = checkGeometry(F.fishGeometry(id), id, 200);
    const len = F.FISH_LOOKS.fish[id].len;
    assert.ok(s.x > len * 0.7 && s.x < len * 1.3, `${id}: ${s.x.toFixed(3)} m vs look ${len}`);
    if (fishData?.[id]?.size) {
      const mid = (fishData[id].size[0] + fishData[id].size[1]) / 200;
      assert.ok(s.x > mid * 0.7 && s.x < mid * 1.3, `${id}: ${s.x.toFixed(3)} m vs the game's ${mid} m`);
    }
    assert.ok(s.y < s.x, `${id}: longer than tall`);
  }
  const big = F.fishGeometry('perch', { scale: 2 });
  assert.ok(Math.abs(big.boundingBox.max.x - big.boundingBox.min.x - 0.5) < 0.02, 'scale option');
});

test('no two fish share a look row; each fish shows several tones (back → belly, marks, fins, eyes)', () => {
  const rows = F.fishList().map(id => JSON.stringify(F.FISH_LOOKS.fish[id]));
  assert.equal(new Set(rows).size, rows.length);
  for (const id of F.fishList()) {
    const c = F.fishGeometry(id).getAttribute('color').array, tones = new Set();
    for (let i = 0; i < c.length; i += 3) tones.add([c[i], c[i + 1], c[i + 2]].map(v => Math.round(v * 50)).join());
    assert.ok(tones.size >= 3, `${id}: ${tones.size} tones`);
  }
});

test('the shared atlas is a real picture with see-through fin / leaf edges, the same bytes every time; one material', () => {
  const a = S.paintSmallAtlas(), b = S.paintSmallAtlas();
  assert.deepEqual(a.data, b.data);
  for (const [name, cell] of Object.entries(S.SMALL_CELLS)) {
    const cx = cell % 4, cy = Math.floor(cell / 4), tones = new Set();
    let clear = 0;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const o = ((cy * 64 + y) * 256 + cx * 64 + x) * 4;
      if (a.data[o + 3] === 0) clear++; else tones.add(a.data[o] << 16 | a.data[o + 1] << 8 | a.data[o + 2]);
    }
    assert.ok(tones.size > 12, `${name}: ${tones.size} tones`);
    if (S.ALPHA_CELLS.includes(name)) assert.ok(clear > 200, `${name}: see-through edges`); else assert.equal(clear, 0, `${name}: solid`);
  }
  const m = F.fishMaterial();
  assert.ok(m.map && m.map.image.data.length === 256 * 256 * 4 && m.vertexColors && m.alphaTest > 0);
  assert.equal(m, S.smallMaterial(), 'fish, forage and food share one material');
  assert.equal(m.userData.kind, 'prop');
});
