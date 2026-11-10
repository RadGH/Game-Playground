// The Moon (generateWorld({ map: 'moon' })) and Lantern Station (map 'station') — node tests.
// Run: node --test prototypes/roverlands/tests/moon.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, worldHash, worldGravity, worldSky } from '../js/world/worldgen.js';
import { insideStation, solidAt } from '../js/world/station/stationgen.js';
import { SURFACES, SURF, BIOMES, KINDS } from '../js/world/world-data.js';
import { attachWorldFns } from '../js/world/world-async.js';
import { mapOfPlace } from '../js/net/places.js';

// MOON_SEED=1234 node --test ... checks another seed (the hashes and determinism tests always use 7 too)
const SEED = Number(process.env.MOON_SEED || 7);
const t0 = performance.now();
const M7 = generateWorld({ seed: SEED, map: 'moon' });
const GEN_MS = performance.now() - t0;
const t1 = performance.now();
const ST = generateWorld({ seed: 7, map: 'station' });
const ST_MS = performance.now() - t1;

/** Ground steepness (rise over run) at sample k. */
function gradAt(w, k) {
  const { heights, dim, cell } = w;
  const gx = (heights[k + 1] - heights[k - 1]) / (2 * cell), gz = (heights[k + dim] - heights[k - dim]) / (2 * cell);
  return Math.sqrt(gx * gx + gz * gz);
}
const flatness = (w, x, z, r) => {
  let lo = Infinity, hi = -Infinity;
  for (let dz = -r; dz <= r; dz += 2) for (let dx = -r; dx <= r; dx += 2) { if (dx * dx + dz * dz > r * r) continue; const h = w.heightAt(x + dx, z + dz); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  return hi - lo;
};

test('classic and county hashes did not move (the Moon and the station only append to the tables)', () => {
  assert.equal(worldHash(generateWorld({ seed: 7 })), '7ddb12eb');
  assert.equal(worldHash(generateWorld({ seed: 1234 })), '2ef6b2b2');
  assert.equal(worldGravity(generateWorld({ seed: 7 })), 9.81);
  assert.equal(worldSky(generateWorld({ seed: 7 })), 'day');
});

test('the same seed gives the same Moon, another seed another one', () => {
  const again = generateWorld({ seed: SEED, map: 'moon' });
  assert.equal(worldHash(M7), worldHash(again));
  assert.deepEqual(M7.sites.samples, again.sites.samples);
  assert.notEqual(worldHash(M7), worldHash(generateWorld({ seed: SEED + 1227, map: 'moon' })));
  // the station is fixed: every seed gives the same rooms
  assert.equal(worldHash(ST), worldHash(generateWorld({ seed: 99, map: 'station' })));
});

test(`generation time (node, this machine): Moon ${Math.round(GEN_MS)} ms, station ${Math.round(ST_MS)} ms — budget 2.5 s / 50 ms`, () => {
  assert.ok(GEN_MS < 2500, `the Moon took ${GEN_MS} ms`);
  assert.ok(ST_MS < 50, `the station took ${ST_MS} ms`);
});

test('the Moon: gravity 1.62, a black sky, a sun and a planet in it, places map to it', () => {
  assert.equal(M7.map, 'moon');
  assert.equal(worldGravity(M7), 1.62);
  assert.equal(worldSky(M7), 'black');
  const len = (v) => Math.hypot(...v);
  assert.ok(Math.abs(len(M7.space.sunDir) - 1) < 0.02 && M7.space.sunDir[1] > 0.15, 'the sun is above the horizon');
  assert.ok(M7.space.planet.dir[1] > 0.1, 'the planet hangs above the horizon');
  assert.equal(mapOfPlace('moon'), 'moon');
  assert.equal(mapOfPlace('station'), 'station');
  assert.equal(M7.size, 2048);
  assert.equal(M7.dim, 1025);
});

test('the Moon: every sample is dry, regolith or rock (or the concrete pads), on a moon biome', () => {
  for (let k = 0; k < M7.water.length; k++) assert.ok(Number.isNaN(M7.water[k]));
  const surf = new Set(M7.surface), bio = new Set(M7.biome);
  for (const s of surf) assert.ok([SURF.regolith, SURF.moonrock, SURF.concrete].includes(s), 'surface ' + SURFACES[s].name);
  for (const b of bio) assert.ok(BIOMES[b].key.startsWith('m_'), 'biome ' + BIOMES[b].key);
  for (const k of ['m_mare', 'm_highland', 'm_crater', 'm_rille', 'm_base']) assert.ok([...bio].some(b => BIOMES[b].key === k), k + ' is on the map');
  assert.equal(M7.waterAt(0, 0), null);
  assert.equal(M7.roads.length, 0);
});

test('craters: three named giants, a crowd of medium ones (some steep), hundreds of small; rims raised, floors sunk', () => {
  const cr = M7.sites.craters;
  const big = cr.filter(c => c.size === 'big'), med = cr.filter(c => c.size === 'medium');
  assert.equal(big.length, 3);
  assert.ok(med.length >= 12, 'medium ' + med.length);
  assert.ok(M7.stats.craters.small >= 120, 'small ' + M7.stats.craters.small);
  assert.ok(M7.stats.craters.tiny >= 800, 'tiny ' + M7.stats.craters.tiny);
  assert.ok(med.filter(c => c.steep).length >= 3, 'some medium craters are steep');
  for (const c of [...big, ...med]) {
    // the rim stands above the land a crater-width out, the floor below it
    let outside = 0;
    for (let a = 0; a < 16; a++) outside += M7.heightAt(c.x + Math.cos(a * Math.PI / 8) * c.R * 2.1, c.z + Math.sin(a * Math.PI / 8) * c.R * 2.1) / 16;
    let rimMax = -Infinity;
    for (let a = 0; a < 16; a++) rimMax = Math.max(rimMax, M7.heightAt(c.x + Math.cos(a * Math.PI / 8) * c.R, c.z + Math.sin(a * Math.PI / 8) * c.R));
    const floor = M7.heightAt(c.x + (c.size === 'big' ? c.R * 0.3 : 0), c.z);
    assert.ok(rimMax > floor + c.depth * 0.7, `${c.id}: rim ${rimMax.toFixed(1)} vs floor ${floor.toFixed(1)}`);
    assert.ok(floor < outside, `${c.id}: floor ${floor.toFixed(1)} below the land outside ${outside.toFixed(1)}`);
  }
  for (const c of big) {
    assert.ok(c.name && c.breach, c.id + ' has a name and a way in');
    // the breach: walk from the floor out through it in 2 m steps, no step steeper than ~25 degrees
    const dx = c.breach.x - c.x, dz = c.breach.z - c.z, L = Math.hypot(dx, dz);
    let worst = 0;
    for (let s = c.R * 0.45; s < c.R * 1.1; s += 2) {
      const a = M7.heightAt(c.x + dx / L * s, c.z + dz / L * s), b = M7.heightAt(c.x + dx / L * (s + 2), c.z + dz / L * (s + 2));
      worst = Math.max(worst, Math.abs(b - a) / 2);
    }
    assert.ok(worst < 0.5, `${c.id}: the breach is drivable (worst grade ${worst.toFixed(2)})`);
  }
});

test('slopes: mostly drivable, real walls where the craters are, the ridge is the high ground', () => {
  const { dim } = M7;
  let land = 0, s30 = 0, s45 = 0, s63 = 0, maxH = -Infinity, minH = Infinity;
  for (let j = 1; j < dim - 1; j++) for (let i = 1; i < dim - 1; i++) {
    const k = j * dim + i, g = gradAt(M7, k);
    land++;
    if (g > 0.577) s30++;
    if (g > 1) s45++;
    if (g > 1.9626) s63++;
    maxH = Math.max(maxH, M7.heights[k]); minH = Math.min(minH, M7.heights[k]);
  }
  const p30 = 100 * s30 / land, p45 = 100 * s45 / land, p63 = 100 * s63 / land;
  console.log(`moon slopes: past 30 deg ${p30.toFixed(2)} %, past 45 ${p45.toFixed(2)} %, past 63 ${p63.toFixed(3)} %; heights ${minH.toFixed(1)}..${maxH.toFixed(1)} m`);
  assert.ok(p30 > 0.5 && p30 < 12, 'some steep ground, not much');
  assert.ok(p45 < 2.5, 'little that cannot be driven');
  assert.ok(p63 < 0.3, 'almost no cliffs');
  assert.ok(Math.abs(M7.ridge.crest.y - maxH) < 25, 'the ridge crest is near the highest ground');
  assert.ok(maxH - minH > 100, 'real relief');
});

test('the rille: a long winding channel, below the land on both sides, its floor drivable end to end', () => {
  const r = M7.rille;
  assert.ok(r.length > 1200, 'length ' + r.length);
  const p = r.pts;
  let below = 0, worst = 0, turn = 0;
  for (let i = 4; i < p.length - 4; i++) {
    const a = p[i - 1], b = p[i], c = p[i + 1];
    const tx = c[0] - a[0], tz = c[1] - a[1], l = Math.hypot(tx, tz), nx = -tz / l, nz = tx / l;
    const side = Math.min(M7.heightAt(b[0] + nx * (r.floorHalf + r.wall + 8), b[1] + nz * (r.floorHalf + r.wall + 8)), M7.heightAt(b[0] - nx * (r.floorHalf + r.wall + 8), b[1] - nz * (r.floorHalf + r.wall + 8)));
    if (side > M7.heightAt(b[0], b[1]) + r.depth * 0.6) below++;
    worst = Math.max(worst, Math.abs(M7.heightAt(c[0], c[1]) - M7.heightAt(b[0], b[1])) / Math.hypot(c[0] - b[0], c[1] - b[1]));
    const ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1];
    turn += Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz));
  }
  assert.ok(below / (p.length - 8) > 0.7, `the channel is sunk most of its length (${(100 * below / (p.length - 8)).toFixed(0)} %)`);
  assert.ok(worst < 0.3, 'the floor never steeper than 30 % along: ' + worst.toFixed(2));
  assert.ok(turn > 3, 'it winds (total turn ' + turn.toFixed(1) + ' rad)');
  // the floor is a road: no boulders in the middle of it
  const inFloor = M7.objects.filter(o => o.kind === 'boulder' || o.kind === 'rock_l').filter(o => p.some(q => Math.hypot(q[0] - o.x, q[1] - o.z) < r.floorHalf * 0.6));
  assert.ok(inFloor.length < 6, 'big rocks in the rille floor: ' + inFloor.length);
});

test('the base, the landing pad and the depot sit on flat ground with what jobs need', () => {
  const s = M7.sites;
  for (const f of [s.base, s.landing, s.depot]) {
    const fl = flatness(M7, f.x, f.z, f.r - 8);
    assert.ok(fl < 0.25, `${f.name} is flat (${fl.toFixed(2)} m)`);
    assert.equal(M7.surfaceAt(f.x, f.z).name, 'concrete');
  }
  const bld = (id) => M7.objects[id];
  const roles = s.base.buildings.map(id => bld(id).role);
  for (const r of ['hab_dome', 'lab_dome', 'command', 'garage', 'sample_drop']) assert.ok(roles.includes(r), 'base has a ' + r);
  assert.equal(bld(s.sampleDrop.building).role, 'sample_drop');
  assert.ok(s.garage.pads.length >= 4 && s.garage.pads.every(i => s.pads[i].vehicle === 'moon_rover'));
  assert.ok(s.depot.pads.length >= 2);
  // the depot is on the far side: far from the base
  assert.ok(Math.hypot(s.depot.x - s.base.x, s.depot.z - s.base.z) > 1200, 'the depot is a long drive');
  assert.ok(Math.hypot(s.landing.x - s.base.x, s.landing.z - s.base.z) > 120, 'the landing pad is clear of the base');
  for (const kind of ['garage', 'sample_drop', 'landing_pad', 'depot']) assert.ok(s.places.some(p => p.kind === kind), 'place ' + kind);
  assert.ok(Number.isFinite(s.home.x) && s.home.r > 0);
  // nothing sits on the pads
  for (const o of M7.objects) {
    if (o.kind === 'building' || o.kind === 'ramp') continue;
    for (const f of [s.base, s.landing, s.depot]) assert.ok(Math.hypot(o.x - f.x, o.z - f.z) > f.r, `${o.kind} ${o.id} on ${f.name}`);
  }
});

test('named sites: 5+ sample sites, 3+ survey spots, jump ramps, labels', () => {
  const s = M7.sites;
  assert.ok(s.samples.length >= 5);
  assert.ok(s.survey.length >= 3);
  assert.ok(new Set(s.samples.map(q => q.id)).size === s.samples.length);
  for (const q of [...s.samples, ...s.survey]) {
    assert.ok(Math.abs(q.x) < 1000 && Math.abs(q.z) < 1000, q.id + ' on the map');
    assert.ok(Math.abs(q.y - M7.heightAt(q.x, q.z)) < 0.05, q.id + ' y is the ground');
  }
  // samples are spread out: no two within 150 m
  for (let i = 0; i < s.samples.length; i++) for (let j = i + 1; j < s.samples.length; j++)
    assert.ok(Math.hypot(s.samples[i].x - s.samples[j].x, s.samples[i].z - s.samples[j].z) > 150, s.samples[i].id + ' / ' + s.samples[j].id);
  const kinds = new Set(s.survey.map(q => q.kind));
  assert.ok(kinds.has('summit') && kinds.has('rim') && kinds.has('flat'));
  assert.ok(s.ramps.length >= 5);
  for (const r of s.ramps) { const o = M7.objects[r.id]; assert.equal(o.kind, 'ramp'); assert.equal(o.shape.t, 'wedge'); }
  assert.ok(s.ramps.filter(r => !r.ramp.startsWith('practice')).length >= 3, 'crater jumps');
  for (const name of ['Hush Sea', 'Lumen Ridge', 'Silverthread Rille', 'Orrin Crater', 'Greywatch Base', 'Farside Depot']) assert.ok(M7.labels.some(l => l.text === name), 'label ' + name);
});

test('boulder fields and objects: grey rocks sitting on the ground, ids are indices, a physics-sized count', () => {
  const o = M7.objects;
  o.forEach((q, i) => assert.equal(q.id, i));
  const rocks = o.filter(q => q.kind.startsWith('rock') || q.kind === 'boulder');
  assert.ok(rocks.length > 800 && rocks.length < 6000, 'rocks ' + rocks.length);
  assert.ok(o.length < 7000);
  for (const r of rocks) {
    assert.ok(r.tint && Math.abs(r.tint[0] - r.tint[2]) < 0.06, 'a grey tint');
    assert.ok(r.y < M7.heightAt(r.x, r.z) && r.y > M7.heightAt(r.x, r.z) - r.shape.h * 0.4, 'sits on the ground');
    assert.ok(KINDS[r.kind]);
  }
  for (const f of M7.sites.fields) {
    const n = rocks.filter(r => Math.hypot(r.x - f.x, r.z - f.z) < f.r).length;
    const area = Math.PI * f.r * f.r / 10000;
    assert.ok(n / area > 15, `${f.name}: ${n} rocks (${(n / area).toFixed(0)} a hectare)`);
  }
});

test('through the worker path: accessors rebuilt from the arrays give the same answers', () => {
  const copy = {};
  for (const k of Object.keys(M7)) if (typeof M7[k] !== 'function') copy[k] = M7[k];
  const w = attachWorldFns(structuredClone(copy));
  for (const [x, z] of [[0, 0], [-120, 640], [333.3, -777.7], [900, 900]]) {
    assert.equal(w.heightAt(x, z), M7.heightAt(x, z));
    assert.equal(w.surfaceIdAt(x, z), M7.surfaceIdAt(x, z));
    assert.equal(w.waterAt(x, z), null);
  }
  assert.equal(w.gravity, 1.62);
  const s = attachWorldFns(structuredClone(Object.fromEntries(Object.entries(ST).filter(([, v]) => typeof v !== 'function'))));
  assert.equal(s.station.rooms.length, ST.station.rooms.length);
});

// ---------------------------------------------------------------------------------------------------------------------
// Lantern Station

test('the station: zero gravity, a black sky, every module there and joined into one piece', () => {
  assert.equal(ST.map, 'station');
  assert.equal(worldGravity(ST), 0);
  assert.equal(worldSky(ST), 'black');
  const st = ST.station;
  const kinds = new Set(st.rooms.map(r => r.kind));
  for (const k of ['hub', 'dock', 'cupola', 'lab', 'greenhouse', 'sleep', 'airlock']) assert.ok(kinds.has(k), 'module ' + k);
  // the tunnel graph reaches every room from the hub
  const adj = new Map(st.rooms.map(r => [r.id, []]));
  for (const t of st.tunnels) { adj.get(t.a).push(t.b); adj.get(t.b).push(t.a); }
  const seen = new Set(['hub']), todo = ['hub'];
  while (todo.length) for (const n of adj.get(todo.pop())) if (!seen.has(n)) { seen.add(n); todo.push(n); }
  assert.equal(seen.size, st.rooms.length);
  // and you can actually float it: from each room's middle to its door, down the tunnel, into the next room's middle,
  // nothing solid within 0.4 m of the line (a player is ~0.3 m round)
  const clear = (a, b) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.25);
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
      const hit = solidAt(ST, x, y, z, 0.4);
      if (hit) return `${hit.room} panel ${hit.id} at ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`;
      if (!insideStation(ST, x, y, z)) return `outside at ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`;
    }
    return null;
  };
  const room = Object.fromEntries(st.rooms.map(r => [r.id, r]));
  for (const t of st.tunnels) {
    const why = clear(room[t.a].c, room[t.b].c);
    assert.equal(why, null, `${t.a} -> ${t.b}: ${why}`);
  }
});

test('the station: closed hull (no way out except the hatches), windows, handholds on every wall', () => {
  const st = ST.station;
  // from each room's middle, straight out along the six axes: the line must hit a panel before it leaves the bounds
  for (const r of st.rooms) {
    for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      let hit = false;
      for (let s = 0; s < 80 && !hit; s += 0.1) hit = !!solidAt(ST, r.c[0] + d[0] * s, r.c[1] + d[1] * s, r.c[2] + d[2] * s);
      assert.ok(hit, `${r.id}: open to space along ${d}`);
    }
  }
  const glass = ST.objects.filter(o => o.glass), hatch = ST.objects.filter(o => o.hatch);
  assert.ok(glass.length >= 4, 'windows: ' + glass.length);
  assert.ok(hatch.length >= 2, 'hatches: ' + hatch.length);
  const cupola = st.rooms.find(r => r.kind === 'cupola');
  assert.ok(cupola.windows.includes('-y'), 'the cupola looks down');
  assert.ok(ST.space.planet.dir[1] < -0.5, 'the planet is below the station');
  assert.ok(st.rooms.find(r => r.kind === 'dock').hatches.length === 1, 'the dock has its docking hatch');
  assert.ok(st.rooms.find(r => r.kind === 'airlock').hatches.length === 1, 'the airlock has its outer hatch');
  for (const r of st.rooms) assert.ok(st.handholds.filter(h => h.room === r.id).length >= 3, r.id + ' handholds');
  for (const t of st.tunnels) if (t.h['xyz'.indexOf(t.axis)] > 1) assert.ok(st.handholds.some(h => h.room === t.id), t.id + ' handholds');
  // a handhold is inside its room, close to a wall, not inside a panel
  for (const h of st.handholds) {
    assert.ok(insideStation(ST, h.x, h.y, h.z), 'handhold inside');
    assert.equal(solidAt(ST, h.x, h.y, h.z), null, 'handhold not in a wall');
    assert.ok(solidAt(ST, h.x, h.y, h.z, 0.2), 'handhold near a wall');
  }
  // every panel is a box object with its base at o.y (the contract), unbreakable
  for (const o of ST.objects) { assert.equal(o.kind, 'hull'); assert.equal(o.shape.t, 'box'); assert.equal(o.breakAt, null); assert.equal(o.yaw, 0); }
  assert.ok(KINDS.hull);
});

test('the station: named spots inside and clear, the dock and the airlock where M11 needs them', () => {
  const st = ST.station;
  for (const id of ['dock_hatch', 'hub_centre', 'cupola_window', 'lab_bench', 'greenhouse_rows', 'airlock_inner', 'airlock_outer', 'bunk_1']) {
    const s = st.spots.find(q => q.id === id);
    assert.ok(s, id);
    assert.equal(insideStation(ST, s.x, s.y, s.z), s.room, id + ' in its room');
    assert.equal(solidAt(ST, s.x, s.y, s.z, 0.3), null, id + ' clear of the walls');
  }
  assert.equal(st.spawn.id, 'dock_hatch');
  assert.ok(ST.sites.dock && ST.sites.airlock.inner && ST.sites.airlock.outer);
  assert.equal(ST.sites.home.place, 'dock');
  // the docking hatch is the station's western end
  assert.ok(ST.sites.dock.x <= st.bounds.lo[0] + 0.01);
  assert.ok(ST.heightAt(0, 0) < st.bounds.lo[1] - 20, 'the contract ground is far below the station');
});
