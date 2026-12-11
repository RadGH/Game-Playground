// Chapters (owner 2026-11-30: "make it more linear, besides the arena bit … one clear way forward, and everything else
// off limits"): data/chapters.json + js/world/chapters.js. The rules that keep it honest: the start is open and small,
// each main quest opens the land of the next, the Arena is always open, the road to Ashfield waits for the Vale's story,
// and NO quest can send you into closed land (every target of a quest is open by the time the quest is offered).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chapterLocks } from '../../js/world/chapters.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const map = J('../../data/map.json'), C = J('../../data/chapters.json'), Q = J('../../data/quests.json').quests, pl = J('../../data/placements.json'), npcs = J('../../data/npcs.json').npcs;
const idx = J('../../data/regions/index.json');
const L = chapterLocks(C, map);
const ws = done => ({ quests: Object.fromEntries(done.map(id => [id, { done: true }])) });
const closed = (done, [x, z]) => !!L.lockedAt(L.openSet(ws(done)), x, z);

test('the data hangs together: every area, every quest named, the main chain in order', () => {
  const areaIds = new Set(map.areas.map(a => a.id)), seen = new Set();
  for (const ch of C.chapters) {
    for (const a of ch.areas) { assert.ok(areaIds.has(a), `${ch.id}: no area ${a}`); assert.ok(!seen.has(a), `${a} is in two chapters`); seen.add(a); }
    if (ch.opensAfter) assert.ok(Q[ch.opensAfter], `${ch.id}: no quest ${ch.opensAfter}`);
    if (ch.n > 1) assert.ok(ch.closed, `${ch.id} says why it is closed`);
  }
  for (const a of map.areas) assert.ok(seen.has(a.id), `area ${a.id} belongs to no chapter`);
  assert.deepEqual(C.chapters.map(c => c.n), C.chapters.map((_, i) => i + 1));
});

test('a new world: Larkford, its farms, the Hartwood, the Arena Court and the Grand Arena are open; the rest is closed', () => {
  for (const id of ['larkford', 'larkford_mill', 'ada_fold', 'hartwood', 'tansy_field']) assert.ok(!closed([], map.places[id].at), `${id} open`);
  assert.ok(!closed([], map.spawn.at), 'the spawn point');
  // #296: the arena stands in Larkford's open land — the court, its gate passage and the sand are open from the start
  const A = map.places.larkford_arena;
  for (const at of [map.places.arena_court.at, A.at, [A.at[0], A.at[1] - 30], [A.at[0] + 20, A.at[1]]]) assert.ok(!closed([], at), `the arena is always reachable at ${at}`);
  for (const id of ['riverbank', 'thornmere', 'goblin_warren', 'old_shrine']) if (map.places[id]) assert.ok(closed([], map.places[id].at), `${id} closed at the start`);
  assert.ok(closed([], [150, -30]), 'the Thornmere Gate');
});

test('each main quest opens the next stretch, in order, and the road to Ashfield waits for the Barrow King', () => {
  const chain = [];
  for (const ch of C.chapters) if (ch.opensAfter) chain.push(ch.opensAfter);
  const done = [];
  for (const ch of C.chapters) {
    if (ch.opensAfter) done.push(ch.opensAfter);
    const a = map.areas.find(x => x.id === ch.areas[0]);
    assert.ok(!closed(done, a.at), `${ch.title} is open once ${ch.opensAfter || 'the game starts'}`);
    const later = C.chapters.find(c => c.n === ch.n + 1);
    if (later) assert.ok(closed(done, map.areas.find(x => x.id === later.areas[0]).at), `${later.title} is still closed`);
  }
  assert.ok(L.pointClosed(ws(done), 'vale-east-road'), 'the East Road waits');
  assert.equal(L.pointClosed(ws([...done, 'the_barrow_king']), 'vale-east-road'), null);
});

test('no quest sends you into closed land: every target is open once the quest can be taken', () => {
  const where = id => {
    const out = [];
    const q = Q[id];
    for (const s of q.steps) {
      for (const t of s.targets || []) { if (t.camp) out.push(pl.camps.find(c => c.id === t.camp)?.at); if (t.near && map.places[t.near]) out.push(map.places[t.near].at); }
      for (const o of s.objects || []) out.push(pl.objects.find(x => x.id === o)?.at);
      if (s.place && map.places[s.place]) out.push(map.places[s.place].at);
      if (s.npc && npcs[s.npc]?.at) out.push(npcs[s.npc].at);
    }
    if (npcs[q.giver]?.at) out.push(npcs[q.giver].at);
    return out.filter(Boolean);
  };
  // the quests done before this one can be offered: its requirements, and theirs
  const before = id => { const out = new Set(); const walk = q => { for (const r of Q[q].requires?.quests || []) { if (!out.has(r)) { out.add(r); walk(r); } } }; walk(id); return [...out]; };
  const bad = [];
  for (const id of Object.keys(Q)) {
    if (Q[id].region && Q[id].region !== 'brightwater_vale') continue;
    for (const at of where(id)) if (closed(before(id), at)) bad.push(`${id} → ${at}`);
  }
  assert.deepEqual(bad, [], 'quests whose work lies in land still closed when they are offered');
});
