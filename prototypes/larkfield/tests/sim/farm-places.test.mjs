// The farm's build plots and pastures (PLAN §2.8; round 3, B): plots and pastures stay bare grass on a new farm and are
// cleared when a building is ordered / goes up in an older save; the pasture fence the renderer draws
// (data/farm-dressing.json) is the fence the sim walks and the fence the Fauna Kit herds through (drawn == walked ==
// herded); every building stands on its plot with the House Kit workyard's size; the snapshot carries what the Fauna
// Kit's farm door needs and a real herd day on Larkfield's own barn plot works with it. Also: the five townsfolk who
// moved house (Hugo, Pilar, Hollis, Delphine, Fergus) are found at every schedule block.
//   node --test prototypes/larkfield/tests/sim/farm-places.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { data } from './helpers.mjs';
import { createFarmWorld } from '../../js/sim/world.js';
import { createFarm, idx, GROUND, DEBRIS } from '../../js/sim/farm.js';
import { farmPlaces, buildingPlace, pastureOf, tileRect } from '../../js/sim/farm-places.js';
import { pathAt } from '../../js/sim/schedule.js';
import { createFarmAnimals, pastureFence } from '../../../../faunakit/js/farm.js';

const STYLES = JSON.parse(readFileSync(new URL('../../../../housekit/data/styles.json', import.meta.url), 'utf8'));
const PIECES = JSON.parse(readFileSync(new URL('../../data/world/pieces.json', import.meta.url), 'utf8'));
const inR = (r, x, z, m = 0) => x > r[0] + m && x < r[2] - m && z > r[1] + m && z < r[3] - m;
const tilesOf = (f, r) => { const out = []; for (let j = r[1]; j < r[1] + r[3]; j++) for (let i = r[0]; i < r[0] + r[2]; i++) out.push(idx(f, i, j)); return out; };

test('a new farm leaves its build plots and pastures bare grass (no scrub, stones, stumps or logs)', () => {
  for (const seed of [1, 7, 42]) {
    const f = createFarm({ seed, data }), P = farmPlaces(data, f);
    const rects = [...Object.values(f.layout.plots), ...Object.values(P.pastures).map(p => tileRect(f, p.rect))];
    assert.ok(rects.length >= 6, 'coop, barn, silo, stable + 2 pastures');
    for (const r of rects) for (const k of tilesOf(f, r)) assert.equal(f.debris[k], 0, `seed ${seed}: debris on a plot / pasture`);
    // and the rest of the farm still has its scrub
    assert.ok(f.debris.some(Boolean));
  }
});

test('an older farm with scrub on the barn plot: the plot and its pasture are cleared when the barn goes up (and at load for a barn it has)', () => {
  const w = createFarmWorld({ seed: 2, data }); w.join('p1', { name: 'Robin' });
  const f = w.farm, plot = f.layout.plots.barn, past = tileRect(f, farmPlaces(data, f).pastures.barn.rect);
  const scrub = [...tilesOf(f, plot).slice(0, 40), ...tilesOf(f, past).slice(0, 40)];
  for (const k of scrub) { f.debris[k] = DEBRIS.indexOf('stump_small'); f.ground[k] = GROUND.debris; }
  const save = w.export();
  w.save.buildOrders = [{ type: 'building', kind: 'barn', player: 'p1', day: 0 }];
  w.apply('p1', { type: 'ui', op: 'sleep' }); w.endDay();
  for (const k of scrub) assert.equal(f.debris[k], 0, 'cleared the night it was built');
  // a save that already has a barn standing on scrub: cleared when it loads
  save.buildings = [{ id: 'barn_1', kind: 'barn', plot: 'barn', built: 0, out: false, raise: false, hopper: 0, water: -1 }];
  const w2 = createFarmWorld({ save, data });
  for (const k of scrub) assert.equal(w2.farm.debris[k], 0);
});

test('drawn == walked == herded: the pasture fences in farm-dressing.json are the pasture rect with its gate gap; the walk blocks the fence and passes the gate; nothing stands in the pasture', () => {
  const dress = data['farm-dressing'], F = data.world.map.farm;
  const w = createFarmWorld({ seed: 3, data }), walk = w.ground.walk(), f = w.farm, P = farmPlaces(data, f);
  for (const [plot, p] of Object.entries(F.pastures).filter(([k]) => !k.startsWith('_'))) {
    // fence runs of this pasture == the Fauna Kit's fence boxes for the same rect + gate (farm-local)
    const runs = dress.fences.filter(r => r.pasture === plot);
    const boxes = pastureFence(p.rect, p.gate, 0.1).map(b => (b.maxX - b.minX > b.maxZ - b.minZ ? { minX: b.minX, maxX: b.maxX, minZ: (b.minZ + b.maxZ) / 2, maxZ: (b.minZ + b.maxZ) / 2 } : { minZ: b.minZ, maxZ: b.maxZ, minX: (b.minX + b.maxX) / 2, maxX: (b.minX + b.maxX) / 2 }));
    const norm = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])].map(v => Math.round(v * 100) / 100).join();
    assert.deepEqual(runs.map(r => norm(r.a, r.b)).sort(), boxes.map(b => norm([b.minX, b.minZ], [b.maxX, b.maxZ])).sort(), `${plot}: fence runs`);
    const W = P.pastures[plot], [x0, z0, x1, z1] = W.rect, g = W.gate.at;
    // the walk: blocked on the fence line, free through the gate, free all over the grass inside
    assert.ok(walk.blockedAt((x0 + x1) / 2, z0, 0.35), `${plot}: fence blocks`);
    assert.ok(walk.blockedAt(x0, (z0 + z1) / 2, 0.35), `${plot}: fence blocks`);
    assert.equal(walk.blockedAt(g[0], g[1], 0.35), null, `${plot}: the gate gap walks`);
    for (let x = x0 + 1.5; x < x1 - 1; x += 2) for (let z = z0 + 1.5; z < z1 - 1; z += 2) assert.equal(walk.blockedAt(x, z, 0.5), null, `${plot}: ${x},${z} inside the pasture`);
    // grass to graze: every tile inside is plain grass (no field, path, building, water)
    for (const k of tilesOf(f, tileRect(f, W.rect))) assert.ok([GROUND.grass, GROUND.debris].includes(f.ground[k]), `${plot}: ground ${f.ground[k]}`);
    // not over a plot
    for (const r of Object.values(P.plots)) assert.ok(r[2] <= x0 || r[0] >= x1 || r[3] <= z0 || r[1] >= z1, `${plot}: pasture clear of the build plots`);
  }
});

test('every building stands on its plot at the House Kit workyard\'s size, front to the farm lane, its door outside it and clear of the pasture', () => {
  const f = createFarm({ seed: 1, data }), P = farmPlaces(data, f);
  for (const [kind, row] of Object.entries(data.buildings)) {
    if (kind.startsWith('_')) continue;
    const wy = PIECES.buildings[kind]?.workyard;
    if (wy) assert.deepEqual(row.yard, STYLES.industry[wy].size, `${kind}: yard = House Kit ${wy}`);
    assert.ok(Array.isArray(row.yard), kind);
    const pl = buildingPlace(data, f, { id: kind, kind, plot: row.plot }, 0);
    if (row.plot) {
      const r = P.plots[row.plot], [a, b, c, d] = pl.footprint;
      assert.ok(a >= r[0] && b >= r[1] && c <= r[2] && d <= r[3], `${kind}: on its plot`);
    }
    assert.ok(!inR(pl.footprint, pl.door[0], pl.door[1]), `${kind}: door outside the footprint`);
    const towardLane = Math.sign(P.origin[1] - pl.at[1]);
    assert.equal(pl.front[1], towardLane, `${kind}: front to the lane`);
    const ps = pastureOf(data, f, { id: 'b', kind, plot: row.plot });
    if (row.holds?.some(k => data.animals[k]?.grazes) && ['barn', 'stable'].includes(row.plot)) assert.ok(ps, `${kind}: has a pasture`);
    if (ps) assert.ok(!inR(ps.rect, pl.door[0], pl.door[1]), `${kind}: door outside the pasture`);
  }
});

test('the snapshot carries what the Fauna Kit farm door needs, and a herd day on Larkfield\'s own barn plot works with it: out through the gate, back in at dusk', () => {
  const w = createFarmWorld({ seed: 11, data }); w.join('p1', { name: 'Robin' });
  const S = w.save;
  S.buildings.push({ id: 'barn_1', kind: 'barn', plot: 'barn', built: 0, out: true, raise: false, hopper: 0, water: -1 });
  S.animals.push(...['a', 'b', 'c'].map((n, i) => ({ id: 'cow_' + (i + 1), kind: 'cow', name: null, born: -30, adult: true, content: 60, home: 'barn_1', today: {}, ready: [], last: null })));
  S.animals.push({ id: 'cow_4', kind: 'cow', name: null, born: 0, adult: false, content: 60, home: 'barn_1', today: {}, ready: [], last: null, mother: 'cow_1' });
  w.dev({ op: 'weather', kind: 'clear', when: 'today' }); w.dev({ op: 'minute', minute: 8 * 60 });
  const s = w.snapshot('p1');
  const b = s.buildings.find(x => x.id === 'barn_1');
  for (const k of ['at', 'facing', 'front', 'footprint', 'door']) assert.ok(k in b.place, 'place.' + k);
  assert.ok(b.pasture && b.pasture.rect && b.pasture.gate.side, 'pasture');
  assert.equal(s.animals.find(a => a.id === 'cow_4').mother, 'cow_1');
  assert.ok(s.animals.every(a => a.goes === 'pasture'));
  const fair = s.farmDay.fair;
  assert.equal(s.animals[0].inside, !fair, 'out on a fair morning with the doors open');
  assert.equal(s.farmDay.dusk, data.tuning['animals.dusk'].value * 60);
  // the client only draws: build the Fauna Kit farm from the snapshot as it comes
  const farm = createFarmAnimals({
    seed: 3,
    buildings: s.buildings.map(x => ({ id: x.id, kind: x.kind, at: x.place.at, footprint: x.place.footprint, door: x.place.door })),
    pastures: s.buildings.filter(x => x.pasture).map(x => x.pasture),
  });
  farm.sync(s.animals.map(a => ({ id: a.id, kind: a.kind, home: a.home, adult: a.adult, mother: a.mother })));
  for (const x of s.buildings) farm.setDoors(x.id, x.out);
  const rect = b.pasture.rect, H = 1 / 30;
  let allOut = -1, allIn = -1;
  for (let t = 0; t < 150 && allOut < 0; t += H) { farm.update(H, { minute: 8 * 60, weather: 'clear' }); if (farm.animals.every(a => !a.inside && inR(rect, a.x, a.z))) allOut = t; }
  assert.ok(allOut > 0, 'every cow (and the calf) out in the pasture');
  for (let t = 0; t < 200 && allIn < 0; t += H) { farm.update(H, { minute: s.farmDay.dusk + 10, weather: 'clear' }); if (farm.animals.every(a => a.inside)) allIn = t; }
  assert.ok(allIn > 0, 'all back inside at dusk');
  // rain: the sim says inside
  w.dev({ op: 'weather', kind: 'rain', when: 'today' });
  assert.ok(w.snapshot('p1').animals.every(a => a.inside));
});

test('Hugo and Pilar, Hollis, Delphine and Fergus live in their new homes, and every schedule block of theirs finds a spot', () => {
  const want = { hugo: 'brennick_house', pilar: 'brennick_house', hollis: 'ranger_cottage', delphine: 'holloway_rooms', fergus: 'fergus_rooms' };
  const w = createFarmWorld({ seed: 1, data }), town = w.ground.town;
  for (const [pid, place] of Object.entries(want)) {
    const person = data.people[pid];
    assert.equal(person.home.split('.')[0], place, pid);
    assert.ok(town.resolve(place, person.home.split('.')[1]).at, `${pid}: home resolves`);
    for (const day of [0, 1, 2, 3, 4, 5, 6]) for (const weather of ['clear', 'rain']) for (let m = 360; m < 1560; m += 30) {
      const at = pathAt(person, day, m, { data, world: town, weather, mood: 'fine' });
      assert.ok(at.pos && at.pos.every(Number.isFinite), `${pid} day ${day} ${weather} ${m}: ${at.place}`);
    }
  }
});
