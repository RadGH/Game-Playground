// js/world/places.js + data/world/places.json (PLAN §2.18, §7 A4): every place:spot the schedules and homes name resolves
// to a point in the world; every outdoor anchor is somewhere a body can stand (projects open) and the nav grid can reach
// from a road; the furnished interiors (farmhouse, General Store, Feed & Seed) have every spot reachable from their door.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { places, PLACES, INTERIORS, TOWNS, world, MAP } from './load.mjs';
import { planInterior, checkInterior } from '../../js/world/interior.js';
import { createPlaces } from '../../js/world/places.js';

const J = u => JSON.parse(readFileSync(new URL(u, import.meta.url), 'utf8'));
const SCHED = J('../../data/schedules.json'), PEOPLE = J('../../data/people.json');
const W = world({ open: 'all' });

function blocksOf(v, out = new Set()) {
  if (Array.isArray(v)) { if (v.length === 2 && typeof v[1] === 'string' && /^\d\d:\d\d$/.test(v[0])) out.add(v[1]); else v.forEach(x => blocksOf(x, out)); }
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k === 'replace') for (const [a, b] of Object.entries(x)) { out.add(a); out.add(b); } else blocksOf(x, out); }
  return out;
}

test('every place:spot in data/schedules.json resolves (home blocks: in each person\'s own home)', () => {
  const bad = [];
  for (const [pid, sched] of Object.entries(SCHED)) {
    if (pid.startsWith('_')) continue;
    const person = PEOPLE[pid], [hp] = (person?.home || '').split('.');
    for (const b of blocksOf(sched)) {
      let [place, spot] = b.split(':');
      if (place === 'home') place = hp;
      if (!places.resolve(place, spot || null)) bad.push(`${pid}: ${b} (${place}:${spot || 'door'})`);
    }
    if (person) { const [p, s] = person.home.split('.'); if (!places.resolve(p, s)) bad.push(`${pid}: home ${person.home}`); }
  }
  assert.deepEqual(bad, []);
});

test('the places shops and the sim name: every shop lot is a place with a door', () => {
  const shops = J('../../data/shops.json');
  for (const [id, s] of Object.entries(shops)) {
    if (id.startsWith('_')) continue;
    const p = Object.entries(PLACES).find(([k, q]) => !k.startsWith('_') && q.lot === s.lot);
    assert.ok(p, `${id}: a place on lot ${s.lot}`);
    if (s.lot !== 'square') assert.ok(places.resolve(p[0]), `${id}: its door`);
  }
});

test('every outdoor anchor: a body stands there (all projects open) and a path reaches it from the roads', () => {
  const bad = [], seen = new Set();
  for (const [pid, p] of Object.entries(PLACES)) {
    if (pid.startsWith('_') || p.aliasOf) continue;
    for (const [aid, a] of Object.entries(p.anchors)) {
      if (seen.has(aid + pid)) continue; seen.add(aid + pid);
      const r = a.vehicle ? 0.3 : 0.3, why = W.walk.blockedAt(a.at[0], a.at[1], r);
      if (why) { bad.push(`${pid} ${aid}: ${why}`); continue; }
      if (a.type === 'patrol') continue;
      // the nav grid: from the anchor to the nearest road node
      const node = W.nav.nearestNode(a.at), q = J('../../data/world/nav/roads.json').nodes[node];
      if (Math.hypot(q[0] - a.at[0], q[1] - a.at[1]) > 160) { bad.push(`${pid} ${aid}: far from any road`); continue; }
    }
  }
  assert.deepEqual(bad.slice(0, 10), []);
});

test('the furnished interiors: sized to their building, every spot reachable from the door, nothing in a doorway', () => {
  for (const [place, file] of [['farmhouse', 'farmhouse'], ['general_store', 'general_store'], ['feed_seed', 'feed_seed']]) {
    const I = places.interiorOf(place);
    assert.ok(I, place);
    const c = checkInterior(I);
    assert.deepEqual(c.issues, [], place);
    const sp = places.resolve(place, Object.keys(INTERIORS[file].spots)[0]);
    assert.ok(sp.inside && I.inside(sp.at[0], sp.at[2]), `${place}: spots stand inside`);
  }
  // the farmhouse bed is where the sim sends you to sleep
  const bed = places.resolve('farmhouse', 'bed');
  assert.ok(bed && bed.inside && INTERIORS.farmhouse.spots.bed.use.includes('sleep'));
  // a wrong size is refused (the building and its interior come from one footprint)
  const h = TOWNS.lark_hollow.houses.find(q => q.id === 'farmhouse');
  assert.throws(() => planInterior({ ...INTERIORS.farmhouse, size: [12, 6] }, h));
});

test('the same answer every time; an unknown place or spot is null, never a guess', () => {
  assert.deepEqual(places.resolve('post_office', 'counter'), places.resolve('post_office', 'counter'));
  assert.equal(places.resolve('nowhere'), null);
  assert.equal(places.resolve('post_office', 'no_such_spot'), null);
  // round 3: the Kettle is furnished — booth 1 is its own booth
  const k = places.resolve('kettle', 'booth_1');
  assert.ok(k && k.exact !== false && k.inside && k.kind === 'booth');
  // a building not furnished: a spot inside its footprint with the spot's kind, said so (exact: false)
  const bare = createPlaces({ places: { ...PLACES, kettle: { ...PLACES.kettle, interior: null } }, towns: TOWNS, interiors: INTERIORS });
  const kb = bare.resolve('kettle', 'booth_1');
  assert.ok(kb && kb.exact === false && kb.inside && kb.kind === 'booth');
  assert.ok(MAP.shopDoors.general_store && MAP.shopDoors.feed_seed);
});

test('Coldwell farmhouse has its own 12 m plan (round 1 borrowed the 9 m one and stayed solid): Ezra\'s bed, table and armchair inside', async () => {
  const { checkInterior } = await import('../../js/world/interior.js');
  const I = places.interiorOf('coldwell_farmhouse');
  assert.ok(I, 'planned'); assert.equal(I.w, 12);
  assert.ok(checkInterior(I).ok, JSON.stringify(checkInterior(I).issues));
  for (const s of ['bed', 'table', 'armchair']) { const r = places.resolve('coldwell', s); assert.ok(r.inside && r.exact !== false, s); }
});

test('round 3: every closed town building is furnished, every interior is reachable, and the places C asked for resolve inside', () => {
  const furnishedPlaces = Object.entries(PLACES).filter(([k, p]) => !k.startsWith('_') && p?.interior);
  assert.ok(furnishedPlaces.length >= 30, `${furnishedPlaces.length} furnished places`);
  for (const [id] of furnishedPlaces) { const I = places.interiorOf(id); assert.ok(I, id); const r = checkInterior(I); assert.ok(r.ok, `${id}: ${JSON.stringify(r.issues)}`); }
  for (const [pl, spot] of [['brennick_house', 'bed'], ['ranger_cottage', 'bed'], ['ranger_hut', 'bed'], ['holloway_rooms', 'bed'], ['holloway_rooms', 'armchair'], ['fergus_rooms', 'bed'], ['tackle', 'counter'], ['nursery', 'counter'], ['nursery', 'glasshouse'], ['bakery', 'ovens'], ['inn', 'darts'], ['otto_hut', 'radio'], ['otto_hut', 'bed'], ['post_office', 'flat'], ['kettle', 'kitchen'], ['council', 'chair'], ['chapel', 'choir'], ['library', 'tea']]) {
    const r = places.resolve(pl, spot); assert.ok(r && r.inside && r.exact !== false, `${pl}:${spot}`);
  }
  for (const [pl, spot] of [['pikes', 'counter'], ['building_yard', 'workshop'], ['ranger_hut', 'trail'], ['sawmill', 'marking']]) assert.ok(places.resolve(pl, spot), `${pl}:${spot}`);
});
