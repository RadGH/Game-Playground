// The renderer's memory of the sim's forest (js/client/render/forest-view.js): felled trees stay felled when the farmer
// walks out of the snapshot's 80 m, a cleared stump / a regrown tree inside it go away, and only the chunks whose trees
// changed are rebuilt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createForestView, keyPos } from '../../js/client/render/forest-view.js';
import { treeKey } from '../../js/sim/forest.js';

const row = (x, z) => ({ id: 'oak', x, z, y: 10, rot: 0, state: 'mature', h: 22 });

test('felled → gone, a stump drawn as the Tree Kit stump (its own height), a sapling as the sapling state', () => {
  const F = createForestView();
  const a = treeKey(-370.4, 30.2), b = treeKey(-372, 38), c = treeKey(-300, 30);
  assert.deepEqual(keyPos(a), [-370.4, 30.2]);
  const ch = F.merge({ felled: [a], stumps: [{ key: b, at: [-372, 38], size: 'big', wood: 'oak' }], regrowing: [{ key: c, at: [-300, 30], stage: 'sapling' }] }, [-366, 44]);
  assert.deepEqual([...ch].sort(), ['-5,0', '-6,0'].sort());
  assert.equal(F.tree(a, row(-370.4, 30.2)), null);
  const st = F.tree(b, row(-372, 38));
  assert.equal(st.state, 'stump'); assert.equal(st.h, undefined);
  assert.equal(F.tree(c, row(-300, 30)).state, 'sapling');
  assert.equal(F.tree(treeKey(1, 1), row(1, 1)).state, 'mature');     // anything else as it was
  assert.deepEqual(F.felled().sort(), [a, b].sort());
});

test('outside the 80 m the memory stays; inside it the snapshot wins; an unchanged snapshot rebuilds nothing', () => {
  const F = createForestView();
  const a = treeKey(-370, 30);
  F.merge({ felled: [a] }, [-366, 44]);
  assert.equal(F.merge({ felled: [a] }, [-366, 44]).size, 0);
  // walked to town: the snapshot no longer lists it — still felled
  assert.equal(F.merge({ felled: [] }, [150, 70]).size, 0);
  assert.equal(F.tree(a, row(-370, 30)), null);
  // back home, the sim says nothing about it any more (regrown): it stands again, its chunk rebuilt
  const ch = F.merge({ felled: [] }, [-366, 44]);
  assert.deepEqual([...ch], ['-6,0']);
  assert.equal(F.tree(a, row(-370, 30)).state, 'mature');
  // a seed planted shows nothing yet
  F.merge({ felled: [], planted: [{ key: treeKey(-360, 40), at: [-360, 40], wood: 'oak', stage: 'seed' }] }, [-366, 44]);
  assert.equal(F.tree(treeKey(-360, 40), row(-360, 40)), null);
});
