// The early-game ramp (owner 2026-11-13: "more 1v1 fights early; swarms and group fights a few levels later").
// The rule lives in data/balance.json `groups` and js/sim/spawn.js rampGroup / placeStray; these tests ask the sim,
// not the file (a knob moved to an odd value shows up here).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld } from '../../js/sim/world.js';
import { loadContent } from '../../js/sim/content.js';
import { rampGroup } from '../../js/sim/spawn.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const G = content.balance.groups;
const EARLY = ['proving_meadow', 'saltgrass_shore', 'tidecaves', 'tidecaves_2', 'windmill_fields', 'mill_cellars', 'thornwood'];
const SEEDS = 12;

/** Every group (foes sharing a pack id) in a session: { level, n, swarm, champion, strays }. Rares and bosses stand apart. */
function groups(w) {
  const by = new Map();
  for (const f of w.foes.values()) { if (f.rank === 'rare' || f.rank === 'boss') continue; (by.get(f.pack) || by.set(f.pack, []).get(f.pack)).push(f); }
  return [...by.values()].map(g => ({ level: g[0].spawnLevel, n: g.length, swarm: g.some(f => f.def.role === 'swarm') && g.length > 3, champion: g.some(f => f.rank === 'champion'), stray: g.every(f => f.stray) }));
}
const world = (zone, seed, c = content) => createWorld({ seed, content: c, zone });

test('the rule is set: a cap for every level up to the full-pack level, a swarm level past the pair levels', () => {
  assert.ok(G && G.maxSize && G.swarmMinLevel, 'balance.json groups');
  assert.equal(G.maxSize['1'], 1, 'level 1 is 1v1');
  assert.ok(G.maxSize['2'] <= 2 && G.maxSize['3'] <= 2, 'levels 2-3 are singles and the odd pair');
  assert.ok(G.maxSize['4'] >= 2 && G.maxSize['4'] <= 3, 'small groups begin at 4');
  assert.ok(G.swarmMinLevel >= 4 && G.swarmMinLevel <= 6, 'swarms a few levels in');
});

test('every level <= 3 group is at most a pair and never a swarm; level 4 at most 3; level 5+ may be a full pack', () => {
  let singlesEarly = 0, groupsEarly = 0, fullLater = 0;
  for (const zone of EARLY) for (let s = 1; s <= SEEDS; s++) for (const g of groups(world(zone, s))) {
    const cap = G.maxSize[g.level];
    if (!g.swarm && cap != null) assert.ok(g.n <= cap, `${zone} seed ${s}: a level-${g.level} group of ${g.n} (cap ${cap})`);
    if (g.level < G.swarmMinLevel) assert.ok(!g.swarm, `${zone} seed ${s}: a swarm at level ${g.level}`);
    if (g.level <= 3) { groupsEarly++; if (g.n === 1) singlesEarly++; }
    if (g.level >= 5 && g.n >= 3) fullLater++;
  }
  assert.ok(singlesEarly / groupsEarly > 0.7, `mostly 1v1 at levels 1-3: ${singlesEarly}/${groupsEarly}`);
  assert.ok(fullLater > 0, 'packs of 3+ come back from level 5');
});

test('swarms appear from the swarm level: a full rat swarm in the fields and the cellars, a taste of one below it', () => {
  let full = 0, taste = 0;
  for (const zone of ['windmill_fields', 'mill_cellars']) for (let s = 1; s <= SEEDS; s++) for (const g of groups(world(zone, s))) {
    if (g.swarm) { assert.ok(g.level >= G.swarmMinLevel); assert.ok(g.n >= 8, `a real swarm, not ${g.n}`); full++; }
  }
  // the level-4 crate marker near the Windmill Fields start spawns a few rats, not the lesson
  for (let s = 1; s <= SEEDS; s++) { const w = world('windmill_fields', s); for (const f of w.foes.values()) if (f.def.role === 'swarm' && f.spawnLevel === 4) { taste++; break; } }
  assert.ok(full >= SEEDS, `full swarms at level ${G.swarmMinLevel}+: ${full}`);
  assert.ok(taste > 0, 'a few rats at level 4');
});

test('what the cap trims off comes back as spread-out singles, so a zone keeps its monster count', () => {
  const off = { ...content, balance: { ...content.balance, groups: null } };
  for (const zone of ['saltgrass_shore', 'tidecaves', 'windmill_fields']) {
    let withRule = 0, without = 0, strays = 0;
    for (let s = 1; s <= SEEDS; s++) { withRule += world(zone, s).foes.size; without += world(zone, s, off).foes.size; }
    for (const g of groups(world(zone, 1))) if (g.stray) strays++;
    assert.ok(withRule / without > 0.85, `${zone}: ${withRule} with the rule vs ${without} without`);
    assert.ok(strays > 0, `${zone}: strays placed`);
  }
});

test('a stray stands in the open: well away from its marker, from other strays and from other markers, never on the start', () => {
  for (const zone of ['saltgrass_shore', 'tidecaves', 'windmill_fields']) for (let s = 1; s <= 4; s++) {
    const w = world(zone, s), strays = [...w.foes.values()].filter(f => f.stray), markers = w.area.spawns;
    assert.ok(strays.length > 0, zone);
    for (const f of strays) {
      assert.ok(Math.hypot(f.x - w.area.spawn.x, f.z - w.area.spawn.z) >= 18, `${zone}: a stray on the start`);
      const floor = Math.min(G.strays.near[0] - 1, G.strays.gap * 0.7);          // the closer second pass for tight rooms
      assert.ok(markers.every(m => Math.hypot(m.x - f.x, m.z - f.z) >= floor), `${zone}: a stray beside a marker`);
      for (const o of strays) if (o !== f && o.pack !== f.pack) assert.ok(Math.hypot(o.x - f.x, o.z - f.z) >= 1, `${zone}: two strays on one spot`);
    }
  }
});

test('rampGroup: a champion stands alone early, a pinned pack keeps its lesson monster and its size up to the cap, swarms are left whole', () => {
  const w = world('saltgrass_shore', 1);
  assert.equal(rampGroup(w, ['a', 'a', 'a'], { level: 2 }, { champion: true }).keep.length, 1, 'a champion at level 2 is alone');
  const pinned = rampGroup(w, ['crab', 'crab', 'brinewife', 'crab'], { level: 4 }, { pinned: true });
  assert.deepEqual(pinned.keep, ['crab', 'brinewife', 'crab'], 'one of each kind first, then the rest, cut at 3');
  assert.deepEqual(pinned.strays, ['crab']);
  for (let i = 0; i < 20; i++) assert.equal(rampGroup(w, ['x', 'x'], { level: 3 }, { pinned: true }).keep.length, 2, 'a pinned pair is never cut to one');
  assert.equal(rampGroup(w, Array(10).fill('rat'), { level: 5, tag: 'swarm' }).keep.length, 10, 'a swarm at the swarm level is whole');
  const taste = rampGroup(w, Array(10).fill('rat'), { level: 3, tag: 'swarm' });
  assert.equal(taste.keep.length, G.maxSize['3']); assert.equal(taste.strays.length, 0, 'a swarm below the level is a taste, no strays');
  assert.equal(rampGroup(w, Array(6).fill('x'), { level: 9 }).keep.length, 6, 'no cap past the ramp');
  const off = createWorld({ seed: 1, content: { ...content, balance: {} }, zone: 'saltgrass_shore' });
  assert.equal(rampGroup(off, ['a', 'a', 'a', 'a'], { level: 1 }).keep.length, 4, 'no rule, no cap');
});

test('kill-count quests in the early zones stay reachable with room to spare', () => {
  for (const [id, q] of Object.entries(content.quests?.steps || {})) {
    if (q.kind !== 'kill' || !content.zones[q.node]) continue;
    const n = world(q.node, 3).foes.size;
    assert.ok(n >= q.n * 1.5, `${id}: ${n} monsters in ${q.node} for a count of ${q.n}`);
  }
});
