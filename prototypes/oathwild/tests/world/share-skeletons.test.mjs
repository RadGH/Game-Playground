// node --test prototypes/oathwild/tests/world/share-skeletons.test.mjs
// P1 2026-12-05: a body's skinned parts share ONE skeleton when their bones and bind matrices match (one bone upload a
// frame per body, not per part); parts over other bones or another bind pose keep their own (render/share-skeletons.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareSkeletons } from '../../js/client/render/share-skeletons.js';

const I = () => ({ elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] });
const skel = (bones, inv = bones.map(I)) => ({ bones, boneInverses: inv, disposed: 0, dispose() { this.disposed++; } });
const part = s => ({ isSkinnedMesh: true, skeleton: s, userData: {} });
const root = parts => ({ traverse(fn) { parts.forEach(fn); } });

test('parts over the same bones and bind pose end on one skeleton; the spare ones are disposed', () => {
  const bones = [{}, {}, {}];
  const parts = [part(skel(bones)), part(skel(bones)), part(skel(bones))];
  const spare = parts[1].skeleton;
  assert.equal(shareSkeletons(root(parts)), 2);
  assert.equal(new Set(parts.map(p => p.skeleton)).size, 1);
  assert.equal(spare.disposed, 1);
});
test('another bone set or another bind matrix keeps its own skeleton', () => {
  const a = [{}, {}], b = [{}, {}];
  const moved = [];
  const odd = a.map(I); odd[1].elements[12] = 0.5;               // the same bones bound in another pose
  const parts = [part(skel(a)), part(skel(b)), part(skel(a, odd)), part(skel(a))];
  assert.equal(shareSkeletons(root(parts)), 1);
  assert.equal(parts[3].skeleton, parts[0].skeleton);
  assert.notEqual(parts[1].skeleton, parts[0].skeleton);
  assert.notEqual(parts[2].skeleton, parts[0].skeleton);
});
test('again after a gear change: only the new part is looked at, and it joins the body', () => {
  const bones = [{}, {}];
  const parts = [part(skel(bones)), part(skel(bones))];
  shareSkeletons(root(parts));
  parts.push(part(skel(bones)));
  assert.equal(shareSkeletons(root(parts)), 1);
  assert.equal(new Set(parts.map(p => p.skeleton)).size, 1);
  assert.equal(shareSkeletons(root(parts)), 0);
});
