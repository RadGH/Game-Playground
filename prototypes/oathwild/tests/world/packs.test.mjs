// One at a time (owner 2026-11-26: "For some reason every enemy I have seen has been in a pack of 5 or more. I don't
// know where you picked that idea up from, but get rid of it. I can barely fight 1v1."). Counted as ENCOUNTERS — the
// monsters a hero pulls together, because one stands inside another's noticing distance — over every camp and roam
// zone, filled the way the server fills them (tools/pack-sizes.mjs prints the same table). Before: 13% were one monster,
// 19% five or more (the barrow 18). Kill quests must stay finishable (lessons rule 41).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules, W } from './setup.mjs';
import { createWorld } from '../../js/rules/combat.js';
import { spawnCampFor, spawnZone, packSize } from '../../js/world/encounters.js';
import { encounterSizes } from '../../tools/pack-sizes.mjs';

const P = W.data.placements, R = rules.data.regions.regions, MON = rules.data.monsters.monsters;
const camps = Object.values(R).flatMap(r => Object.entries(r.camps).map(([id, c]) => ({ id, ...c })));
const hostile = id => (MON[id]?.temper || 'hostile') === 'hostile';

test('most encounters are one monster, some two, rarely three, never more', () => {
  const { sizes, worst } = encounterSizes(rules, P, { seeds: 12 });
  const total = Object.values(sizes).reduce((a, b) => a + b, 0), share = n => (sizes[n] || 0) / total;
  assert.ok(share(1) >= 0.7, `only ${(share(1) * 100).toFixed(0)}% are a single monster`);
  assert.ok(share(3) <= 0.05, `${(share(3) * 100).toFixed(1)}% are three`);
  const big = worst.filter(w => w.n > 3);
  assert.deepEqual(big.map(w => `${w.n} at ${w.where}: ${w.ids}`), [], 'four or more pulled together');
});

test('a boss stands alone or with at most two guards; camp groups are far apart and notice late', () => {
  const world = createWorld(rules, { seed: 3 });
  for (const c of camps) {
    assert.ok(c.notice && c.notice <= 14, `${c.id}: camp notice ${c.notice}`);
    const us = spawnCampFor(world, P, c.id, { heroes: 1 });
    for (const b of us.filter(u => u.rank === 'boss')) {
      const guards = us.filter(u => u !== b && Math.hypot(u.x - b.x, u.z - b.z) < c.notice + 8);
      assert.ok(guards.length <= 2, `${c.id}: the boss has ${guards.length} guards close by`);
    }
  }
});

test('roam packs: fighters roll mostly 1 and never more than 3; peaceful herds keep their range', () => {
  let rolls = 0, ones = 0, max = 0, seed = 1;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const z of P.roam) for (const row of z.roster) {
    if (hostile(row.id)) assert.ok(row.pack[1] <= 3, `${z.id} ${row.id} pack ${row.pack}`);
    for (let i = 0; i < 200; i++) {
      const n = packSize(rules, row, rng);
      assert.ok(n >= row.pack[0] && n <= row.pack[1], `${row.id}: ${n} outside ${row.pack}`);
      if (hostile(row.id)) { rolls++; if (n === 1) ones++; max = Math.max(max, n); }
    }
  }
  assert.ok(ones / rolls >= 0.6, `fighters roll 1 only ${(ones / rolls * 100).toFixed(0)}% of the time`);
  assert.ok(max <= 3);
});

test('kill quests stay finishable: every kill target has at least that many alive in one fill', () => {
  const world = createWorld(rules, { seed: 9 });
  const inCamp = {}, everywhere = {};
  for (const c of camps) for (const u of spawnCampFor(world, P, c.id, { heroes: 1 })) { (inCamp[c.id] ||= {})[u.defId] = (inCamp[c.id][u.defId] || 0) + 1; everywhere[u.defId] = (everywhere[u.defId] || 0) + 1; }
  // zones: the smallest fill (every pack rolls its lowest) — the quest must still be finishable then
  for (const z of P.roam) for (const u of spawnZone(world, { ...z, roster: z.roster.map(r => ({ ...r, pack: [r.pack[0], r.pack[0]] })) })) everywhere[u.defId] = (everywhere[u.defId] || 0) + 1;
  const bad = [];
  for (const q of Object.values(W.data.quests.quests)) for (const s of q.steps || []) for (const t of s.targets || []) {
    if (!t.monster) continue;
    if (t.region) continue;               // a target in another place (a dungeon's boss): that place's own tests check it (tests/net/glowroot.test.mjs)
    const have = t.camp ? inCamp[t.camp]?.[t.monster] || 0 : everywhere[t.monster] || 0;
    if (have < t.count) bad.push(`${q.id}: ${t.count} × ${t.monster}${t.camp ? ' at ' + t.camp : ''}, only ${have}`);
  }
  assert.deepEqual(bad, []);
});
