// Owner report 2026-11-16: "Vehicles aren't aligned to roads properly and look like they are drifting at an angle" and
// "residential is spilling into the road and the mid-gray ones are clipping into the light and darker gray ones".
//   Traffic: every move is along a lane (straight runs, square corners), and the picture picked for it is baked in the
//            grid's own steps, so its body lies exactly along the road on screen at every view turn.
//   Lots:    a zoned lot laid sideways (1×2 instead of 2×1) turns its building to match, its front faces a road, and
//            old saves (no `face`) get one on load.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startCity } from './arcline-setup.mjs';
import { Traffic } from '../js/render/traffic.js';
import { groundDirOfHeading, headingOfGroundDir, turnXZ } from '../../../citykit/js/iso.js';
import { buildRoad, lineTiles, paintZone, rectTiles } from '../js/sim/build.js';
import { grow, tick } from '../js/sim/city.js';
import { rng } from '../../../citykit/js/kit/rng.js';
import { lotFace } from '../js/sim/networks.js';
import { saveRegion, loadRegion, ZONE } from '../js/sim/region.js';
import { cat } from '../js/sim/catalog.js';
import { plots } from '../js/sim/plots.js';

const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

test('traffic: every move runs along a road lane, headings are exact road directions, and the picture matches', () => {
  const { r, x0, z0 } = startCity();
  // a loop with corners, a crossing and a dead end
  buildRoad(r, lineTiles(x0 + 10, z0 + 3, x0 + 10, z0 + 15));
  buildRoad(r, lineTiles(x0 + 10, z0 + 15, x0 + 25, z0 + 15));
  buildRoad(r, lineTiles(x0 + 25, z0 + 3, x0 + 25, z0 + 15));
  buildRoad(r, lineTiles(x0 + 17, z0 + 9, x0 + 17, z0 + 12));
  r.people.total = 900;
  const tr = new Traffic(); tr.seed = 7;
  let moves = 0, corners = 0;
  for (let step = 0; step < 1500; step++) {
    const before = new Map(tr.list.map(v => [v, [v.x, v.z, v.heading]]));
    tr.update(r, 1 / 30);
    for (const v of tr.list) {
      const b = before.get(v); if (!b || !v.dir) continue;
      // on a road tile, and the heading is one of the four road directions
      const tx = Math.floor(v.x), tz = Math.floor(v.z);
      assert.ok(r.tiles.road[tz * r.size + tx] || r.tiles.road[v.tz * r.size + v.tx], `off the road at ${v.x.toFixed(2)},${v.z.toFixed(2)}`);
      const q = v.heading / (Math.PI / 2);
      assert.ok(near(q, Math.round(q), 1e-6), `heading ${(v.heading * 180 / Math.PI).toFixed(2)}° is not along a road`);
      if (b[2] !== v.heading) corners++;
      moves++;
      // the sprite picked for it (map.js _vehicle) is baked at exactly that heading, seen from each view turn
      for (let rot = 0; rot < 4; rot++) {
        const hb = headingOfGroundDir(groundDirOfHeading(v.heading, 8, rot), 8), want = v.heading + rot * Math.PI / 2;
        assert.ok(near(Math.cos(hb), Math.cos(want), 1e-9) && near(Math.sin(hb), Math.sin(want), 1e-9), 'picture off its road');
      }
    }
  }
  assert.ok(moves > 5000, `vehicles drove (${moves})`);
  assert.ok(corners > 20, `vehicles turned corners (${corners})`);
});

test('traffic: a straight run keeps to the right-hand lane line', () => {
  const { r, x0, z0 } = startCity();
  r.people.total = 600;
  const tr = new Traffic(); tr.seed = 3;
  for (let step = 0; step < 300; step++) {
    tr.update(r, 1 / 30);
    for (const v of tr.list) {
      if (!v.dir || v.path?.length !== 1 || v.dir[0] !== v.out?.[0] || v.dir[1] !== v.out?.[1]) continue;   // straight runs only
      // the main road runs along x at z0+3: lane is 0.18 to the right of travel (+x → z +0.18, −x → z −0.18)
      if (v.tz !== z0 + 3) continue;
      assert.ok(near(v.z, z0 + 3.5 + v.dir[0] * 0.18, 1e-6), `lane z ${v.z} for dir ${v.dir}`);
    }
  }
});

/** The zoned growth cases: streets both ways round so terrace homes grow upright (2×1) and sideways (1×2). Land value
 *  and water are set by hand so the test is about the lot shapes, not the economy. */
function grownCity() {
  const { r, x0, z0 } = startCity();
  for (let k = 0; k < 4; k++) buildRoad(r, lineTiles(x0 + 9 + k * 6, z0 + 4, x0 + 9 + k * 6, z0 + 30));   // streets along z
  for (const zz of [z0 + 12, z0 + 20]) buildRoad(r, lineTiles(x0 + 5, zz, x0 + 8, zz));                   // stubs along x
  paintZone(r, rectTiles(x0 + 5, z0 + 4, x0 + 30, z0 + 29), ZONE.R);
  tick(r, 1);
  const R = rng(5);
  for (let k = 0; k < 20; k++) {
    r.tiles.value.fill(0.4); r.waterNet.reach.fill(1); r.people.arriving = 5000;
    grow(r, R);
  }
  return r;
}
function sizeOf(recipe) { for (const t of Object.values(cat().zones)) for (const e of t) if (e.recipe === recipe) return e.size; return null; }
/** The model's footprint (size[0] along x, size[1] along z) turned by the lot's face — what the map draws. */
function drawnFootprint(l) {
  const [w, d] = sizeOf(l.recipe); const [a, b] = turnXZ(w, d, l.face || 0); return [Math.abs(a), Math.abs(b)];
}

test('zoned lots: the building is turned to fit its lot, faces a road, and old saves get the same', () => {
  const r = grownCity();
  const zoned = r.lots.filter(l => l.kind === 'zoned');
  const sideways = zoned.filter(l => l.w !== l.d && l.w === Math.min(...sizeOf(l.recipe)));
  const upright = zoned.filter(l => l.w !== l.d && l.w !== Math.min(...sizeOf(l.recipe)));
  assert.ok(sideways.length >= 2 && upright.length >= 2, `both ways round grew (sideways ${sideways.length}, upright ${upright.length})`);
  for (const l of zoned) {
    assert.deepEqual(drawnFootprint(l), [l.w, l.d], `${l.recipe} ${l.w}×${l.d} face ${l.face} draws outside its lot`);
    // the front side (model +z turned by face) touches a road — or, for a building inside a block (2026-11-17: zoned
    // land fills its middle), faces the way out: no allowed side is closer to a road than its front
    const P = plots(r), N = r.size, at = (tx, tz) => (r.tiles.road[tz * N + tx] ? 0 : P.dist[tz * N + tx]);
    const sideMin = q => { let m = 999; const [sx, sz] = turnXZ(0, 1, q);
      if (sz) { const tz = sz > 0 ? l.z + l.d : l.z - 1; for (let j = 0; j < l.w; j++) m = Math.min(m, at(l.x + j, tz)); }
      else { const tx = sx > 0 ? l.x + l.w : l.x - 1; for (let k = 0; k < l.d; k++) m = Math.min(m, at(tx, l.z + k)); }
      return m; };
    const size = sizeOf(l.recipe), allowed = size[0] === size[1] ? [0, 1, 2, 3] : l.w === size[0] ? [0, 2] : [1, 3];
    const front = sideMin(l.face);
    if (lotFace(r, l.x, l.z, l.w, l.d, size).road) assert.equal(front, 0, `${l.recipe} at ${l.x},${l.z} (${l.w}×${l.d}) faces ${l.face} but there is no road on that side`);
    else assert.ok(allowed.every(q => sideMin(q) >= front), `${l.recipe} at ${l.x},${l.z} inside its block faces ${l.face}, away from the way out`);
  }
  // an old save: no faces stored → loading picks the same footprint rule
  const json = JSON.parse(JSON.stringify(saveRegion(r)));
  for (const l of json.lots) delete l.face;
  const back = loadRegion(json);
  for (const l of back.lots.filter(l => l.kind === 'zoned')) assert.deepEqual(drawnFootprint(l), [l.w, l.d], `old save: ${l.recipe} ${l.w}×${l.d} face ${l.face}`);
});

test('lotFace: sideways lots can only face along x, upright ones along z, square ones any side with road', () => {
  const N = 10, r = { size: N, tiles: { road: new Uint8Array(N * N) } };
  const road = (x, z) => { r.tiles.road[z * N + x] = 1; };
  road(3, 2); road(4, 2);                 // a road above (−z) a 2×1 lot at (3,3)
  assert.deepEqual(lotFace(r, 3, 3, 2, 1, [2, 1]), { face: 2, road: 2 });
  r.tiles.road.fill(0); road(5, 3); road(5, 4);   // road to the +x side of a 1×2 lot at (4,3)
  assert.deepEqual(lotFace(r, 4, 3, 1, 2, [2, 1]), { face: 3, road: 2 });
  r.tiles.road.fill(0); road(3, 5);               // a 1×2 lot whose only road is at its short end can't face it
  assert.equal(lotFace(r, 3, 3, 1, 2, [2, 1]).road, 0);
  r.tiles.road.fill(0); road(2, 3);               // square: any side
  assert.deepEqual(lotFace(r, 3, 3, 2, 2, [2, 2]), { face: 1, road: 1 });
});
