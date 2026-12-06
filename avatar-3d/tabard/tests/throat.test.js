// O17 (2026-12-06): the worn collar carried up the throat (js/throat.js paintThroat) — only a collar closed round the
// front of the neck climbs; bare necks and open necklines stay as painted. Plus the face-cover hole lists (item-traits).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { paintThroat } from '../js/throat.js';

const S = 4;   // a 4×4 atlas: row 0 = the throat (head box), row 3 = the torso just under the seam
const px = (fill) => { const a = new Uint8ClampedArray(S * S * 4); for (let i = 0; i < S * S; i++) a.set(fill(i), i * 4); return a; };
const SKIN = [230, 180, 143, 255], CLOTH = [235, 225, 200, 255];
const map = { n: 4, size: S, dst: Int32Array.from([0, 1, 2, 3]), src: Int32Array.from([12, 13, 14, 15]), a: Float32Array.from([1, 1, 1, 0.5]), probe: Int32Array.from([12, 13, 14, 15]) };

test('O17 throat: a closed collar climbs the throat (with the soft top edge), the skin painting is the reference', () => {
  const skin = px(() => SKIN), atlas = px(i => i >= 12 ? CLOTH : SKIN);
  assert.equal(paintThroat(atlas, skin, S, map), true);
  assert.deepEqual([...atlas.slice(0, 4)], CLOTH);                      // full strength
  assert.ok(atlas[3 * 4 + 2] > SKIN[2] && atlas[3 * 4 + 2] < CLOTH[2]); // the faded texel lies between
});

test('O17 throat: bare skin and open necklines (under 80% of the front probes clothed) stay as painted', () => {
  const skin = px(() => SKIN);
  const bare = px(() => SKIN);
  assert.equal(paintThroat(bare, skin, S, map), false);
  const open = px(i => i === 12 || i === 15 ? CLOTH : SKIN);   // only the sides of the neckline are cloth
  const before = open.slice();
  assert.equal(paintThroat(open, skin, S, map), false);
  assert.deepEqual([...open], [...before]);
});

test('O17 throat: no map / no skin picture = nothing done', () => {
  const a = px(() => CLOTH);
  assert.equal(paintThroat(a, null, S, map), false);
  assert.equal(paintThroat(a, px(() => SKIN), S, null), false);
});

test('O17 face covers: a hole is one cut or a list of cuts ({ below, within, by? })', () => {
  const T = JSON.parse(readFileSync(new URL('../data/item-traits.json', import.meta.url)));
  for (const [id, c] of Object.entries(T.faceCovers)) {
    if (!c.hole) continue;
    for (const h of [].concat(c.hole)) {
      assert.equal(typeof h.below, 'number', id); assert.equal(typeof h.within, 'number', id);
      if (h.by) assert.equal(h.by, 'centre', id);
    }
  }
  assert.ok([].concat(T.faceCovers.blackthorn_head.hole).length >= 2, 'the bascinet leaves off its lower side ends too');
});
