// The maps' pure helpers (js/client/map-core.js): world <-> map coordinates, the explored grid and its save round trip,
// and the places a zone puts on the map. The browser half is tests/browser-maps.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mapView, fitScale, clampCentre, compass, distText, levelText, createExplored, markSeen, isSeen, seenCount, encodeExplored, decodeExplored, exploredStore, EXPLORED_KEY, placesOf, foePin, nearestPin } from '../../js/client/map-core.js';
import { buildArea } from '../../js/world/zone.js';

const rd = f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url)));
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

test('map up is screen up: north (-z) is above the hero, east (+x) to the right (W = screen north)', () => {
  const v = mapView({ cx: 10, cz: 20, scale: 2, w: 200, h: 100 });
  assert.deepEqual(v.toScreen(10, 20), [100, 50]);
  const [nx, ny] = v.toScreen(10, 10), [ex, ey] = v.toScreen(20, 20);
  near(nx, 100); near(ny, 30); near(ex, 120); near(ey, 50);
  near(v.angle(0, -1), -Math.PI / 2);          // facing north points up the map
  near(v.angle(1, 0), 0);                      // facing east points right
});
test('toWorld undoes toScreen, and the canvas matrix agrees, at any camera yaw', () => {
  for (const yaw of [0, 0.7, -2.1]) {
    const v = mapView({ cx: -40, cz: 13, scale: 1.7, w: 320, h: 240, yaw });
    for (const [x, z] of [[0, 0], [-90, 44], [12.5, -160]]) {
      const [sx, sy] = v.toScreen(x, z), [wx, wz] = v.toWorld(sx, sy); near(wx, x, 1e-9); near(wz, z, 1e-9);
      const [a, b, c, d, e, f] = v.matrix(1); near(a * x + c * z + e, sx, 1e-9); near(b * x + d * z + f, sy, 1e-9);
      const [a2, , c2, , e2] = v.matrix(2); near(a2 * x + c2 * z + e2, sx * 2, 1e-9);
    }
    // the camera's forward is up the map whatever the yaw (scene.js: forward = (sin yaw, -cos yaw))
    near(v.angle(Math.sin(yaw), -Math.cos(yaw)), -Math.PI / 2, 1e-9);
  }
});
test('fitScale fits a whole zone; clampCentre keeps the centre inside; text helpers', () => {
  const b = { x0: -160, z0: -160, x1: 160, z1: 160 }, s = fitScale(b, 600, 400, 20);
  near(s, 360 / 320); assert.ok(320 * s <= 400 - 40 + 1e-9);
  assert.deepEqual(clampCentre(b, 500, -900), [160, -160]);
  assert.equal(compass(0, -50), 'north'); assert.equal(compass(30, 30), 'south-east'); assert.equal(compass(-40, 0), 'west'); assert.equal(compass(0, 0.2), '');
  assert.equal(distText(12.376), '12 m'); assert.equal(distText(1530), '1.5 km'); assert.equal(distText(NaN), '');
  assert.equal(levelText([4, 6]), 'Levels 4–6'); assert.equal(levelText([19, 19]), 'Level 19');
});
test('explored cells: marking, reading, and the save string round trip', () => {
  const b = { x0: -160, z0: -160, x1: 160, z1: 160 }, g = createExplored(b);
  assert.equal(seenCount(g), 0); assert.equal(isSeen(g, 0, 0), false);
  const fresh = markSeen(g, 0, 0, 24); assert.ok(fresh.length > 30 && fresh.length < 70, `${fresh.length} cells`);
  assert.equal(markSeen(g, 0, 0, 24).length, 0, 'the same spot again marks nothing new');
  assert.ok(isSeen(g, 0, 0) && isSeen(g, 20, 0) && !isSeen(g, 40, 0) && !isSeen(g, 999, 0));
  markSeen(g, -158, 158, 10);                                  // a corner: no cells off the grid
  const str = encodeExplored(g), back = decodeExplored(str, b);
  assert.match(str, /^54x54:/);
  assert.deepEqual([...back.bits], [...g.bits]); assert.equal(seenCount(back), seenCount(g));
  assert.equal(seenCount(decodeExplored(str, { x0: -60, z0: -60, x1: 60, z1: 60 })), 0, 'another zone size starts fresh');
  assert.equal(seenCount(decodeExplored('rubbish', b)), 0); assert.equal(seenCount(decodeExplored('54x54:@@@', b)), 0); assert.equal(seenCount(decodeExplored(undefined, b)), 0);
});
test('the explored save keeps each hero and each zone apart, through the real read/write calls', () => {
  const disk = new Map(), io = { read: k => disk.get(k) ?? null, write: (k, v) => disk.set(k, v) };
  const b = { x0: -60, z0: -60, x1: 60, z1: 60 };
  const st = exploredStore(io), g = st.get('hero-a', 'brightwater', b); markSeen(g, 10, 10);
  st.put('hero-a', 'brightwater', g);
  const h = st.get('hero-b', 'mirefen', b); markSeen(h, -30, 30); st.put('hero-b', 'mirefen', h);
  const st2 = exploredStore(io);                                // a reload: a fresh reader of the same storage
  assert.deepEqual([...st2.get('hero-a', 'brightwater', b).bits], [...g.bits]);
  assert.deepEqual([...st2.get('hero-b', 'mirefen', b).bits], [...h.bits]);
  assert.equal(seenCount(st2.get('hero-a', 'mirefen', b)), 0);
  assert.ok(JSON.parse(disk.get(EXPLORED_KEY))['hero-a'].brightwater);
  st2.forget('hero-a'); assert.equal(JSON.parse(disk.get(EXPLORED_KEY))['hero-a'], undefined);
  disk.set(EXPLORED_KEY, '[1,2'); assert.equal(seenCount(exploredStore(io).get('hero-a', 'brightwater', b)), 0, 'a broken save starts over');
});
test("King's Road on the map: named exits pointing out, the dungeon, the waypoint, quest spots — never an id", () => {
  const zones = Object.fromEntries(rd('zones/index.json').zones.map(id => [id, rd(`zones/${id}.json`)]));
  const zoneName = id => zones[id]?.name || 'somewhere';
  const P = placesOf(buildArea(zones.kings_road), { zoneName });
  const thorn = P.find(p => p.kind === 'exit' && p.to === 'thornwood');
  assert.equal(thorn.name, `To ${zones.thornwood.name}`);
  near(Math.cos(thorn.outAngle), -1, 1e-9);                     // it leads west, off the west edge
  assert.ok(P.some(p => p.kind === 'entrance' && p.name === zones.old_barrow.name && p.sub === 'Dungeon entrance'));
  assert.ok(P.some(p => p.kind === 'waypoint'));
  assert.equal(P.filter(p => p.kind === 'quest').length, 2);
  for (const p of P) { assert.doesNotMatch(p.name, /_/); assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z)); }
  // a stair in a dungeon says so
  const cat = placesOf(buildArea(zones.deep_catacomb), { zoneName });
  assert.equal(cat.find(p => p.to === 'deep_catacomb_2').sub, 'Stairs down');
  // town: people by name and job, every portal, and your own portal back out
  const town = placesOf(buildArea(zones.brightwater), { zoneName, isTown: true, recall: { area: 'mirefen', x: -3, z: -3 } });
  assert.equal(town.filter(p => p.kind === 'portal').length, 10);
  const elder = town.find(p => p.kind === 'npc' && /Maudry/.test(p.name)); assert.equal(elder.sub, 'Quests');
  assert.equal(town.find(p => p.kind === 'recall').sub, `Back to ${zones.mirefen.name}`);
});
test('enemy pins differ by rank and role; the pin under a point is found', () => {
  assert.equal(foePin(null, 'brute').ring, null); assert.ok(foePin('champion', 'brute').ring); assert.notEqual(foePin('rare').ring, foePin('champion').ring);
  assert.equal(foePin(null, 'caster').shape, 'diamond'); assert.equal(foePin(null, 'archer').shape, 'triangle'); assert.ok(foePin('boss').r > foePin(null).r);
  const v = mapView({ cx: 0, cz: 0, scale: 2, w: 100, h: 100 });
  const pins = [{ kind: 'me', x: 0, z: 0 }, { kind: 'exit', x: 1, z: 0 }, { kind: 'foe', x: 20, z: 0 }];
  assert.equal(nearestPin(pins, v, 52, 50, 10).kind, 'exit', 'a pin beside you wins over you');
  assert.equal(nearestPin(pins, v, 90, 50, 10).kind, 'foe'); assert.equal(nearestPin(pins, v, 70, 90, 10), null);
});
