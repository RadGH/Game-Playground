// node --test prototypes/oathwild/tests/world/quest-spots.test.mjs
// Owner #202 (2026-12-01, at Chestnut the mare's marker near Watch Knoll): "That's a lot of goblins! Which I wouldn't
// mind on their own as would be fun to do a big fight. But for a quest marker it's too much. Can they be moved further
// away". The wildlife packs that crowded the mare's spot moved off (tools/place-world.mjs knoll_wildlife, ford_meadow);
// the quest's own spot and the people on the roads (#211 field contacts) keep clear of roaming packs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { W } from './setup.mjs';

const P = W.data.placements;
const spotsNear = (at, r) => P.roam.flatMap(z => z.spots.filter(s => Math.hypot(s[0] - at[0], s[1] - at[1]) < r).map(s => `${z.id} ${s}`));

test('no roaming pack waits at the runaway mare (a calm-the-horse quest, not a fight)', () => {
  const mare = P.objects.find(o => o.id === 'runaway_mare');
  assert.deepEqual(spotsNear(mare.at, 70), []);
});

test('the road contacts who hand out the story (#211) stand clear of roaming packs', () => {
  for (const id of ['ford_sergeant', 'oldhill_sister', 'gate_warden', 'barrow_scout']) {
    const n = W.book.npcs[id];
    assert.deepEqual(spotsNear(n.at, 35), [], `${id}`);
  }
});
