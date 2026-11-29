// Every quest sends you somewhere of its own level (owner report #185, 2026-11-29: "rook varrow, entry level quest, is
// guarded by a lv 8 wraith guard boss"). For each quest: its target camps sit within 2 levels of the quest, and no camp
// of the SAME map within the target's area (its radius + 60 m, the walk in) is more than 2 levels above the quest.
// Both maps with camps: Brightwater Vale / Thornmere (data/regions.json) and Ashfield (built by its generator).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootGraveyard, loadRegionData, loadNameForge } from '../../js/world/regions/graveyard.js';

const here = p => new URL(p, import.meta.url);
const json = p => JSON.parse(readFileSync(here(p), 'utf8'));
const GAP = 2, WALK = 60;

function check(quests, camps, where) {
  const bad = [];
  for (const [id, q] of Object.entries(quests)) {
    if (!q.level) continue;
    for (const s of q.steps || []) for (const t of s.targets || []) {
      if (!t.camp) continue;
      const c = camps[t.camp];
      if (!c) { bad.push(`${where} ${id}: camp ${t.camp} missing`); continue; }
      if (Math.abs(c.levels[0] - q.level) > GAP || c.levels[1] - q.level > GAP) bad.push(`${where} ${id} (lv ${q.level}): its camp ${t.camp} is lv ${c.levels.join('-')}`);
      for (const [oid, o] of Object.entries(camps)) {
        if (oid === t.camp || !o.at || !c.at) continue;
        const d = Math.hypot(o.at[0] - c.at[0], o.at[1] - c.at[1]);
        if (d < (c.radius || 30) + WALK && o.levels[1] - q.level > GAP) bad.push(`${where} ${id} (lv ${q.level}): ${oid} lv ${o.levels.join('-')} is ${Math.round(d)} m from ${t.camp}`);
      }
    }
  }
  return bad;
}

test('Brightwater Vale and Thornmere: every quest\'s camp and its neighbours are within 2 levels of the quest', () => {
  const R = json('../../data/regions.json').regions, Q = json('../../data/quests.json').quests;
  const camps = {}; for (const r of Object.values(R)) Object.assign(camps, r.camps || {});
  assert.deepEqual(check(Q, camps, 'vale'), []);
  assert.deepEqual(camps.rook_hideout.levels, [2, 2], 'Rook Varrow\'s hideout is an entry-level camp');
});

test('Ashfield: every quest\'s camp and its neighbours are within 2 levels of the quest', async () => {
  const W = await bootGraveyard({ data: await loadRegionData('ashfield'), names: await loadNameForge() });
  assert.deepEqual(check(W.data.quests.quests, W.regionInfo.rules.camps, 'ashfield'), []);
});
