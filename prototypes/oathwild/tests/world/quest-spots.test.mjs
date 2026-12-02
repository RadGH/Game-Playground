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

// #224 (owner, phone): "arena looks weird on mobile" — the closed River Road's mist veil stood across the Grand Arena's
// gate. The arena and its forecourt are open from the start, and the veil keeps off it.
test('the Grand Arena, its gate and the walk to it are open land on a new world', async () => {
  const { readFileSync } = await import('node:fs');
  const { chapterLocks } = await import('../../js/world/chapters.js');
  const C = JSON.parse(readFileSync(new URL('../../data/chapters.json', import.meta.url), 'utf8'));
  const L = chapterLocks(C, W.data.map), open = L.openSet({ quests: {} });
  const A = W.data.map.places.larkford_arena;
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) for (const r of [0, 20, 33]) assert.equal(L.lockedAt(open, A.at[0] + Math.sin(a) * r, A.at[1] + Math.cos(a) * r), null, `arena ${r} m at ${a.toFixed(2)}`);
  for (let z = 95; z <= 120; z += 2.5) assert.equal(L.lockedAt(open, -265, z), null, `the walk to the gate at z ${z}`);
  assert.ok(L.lockedAt(open, -180, 150), 'the rest of the River Road stays closed');
});
