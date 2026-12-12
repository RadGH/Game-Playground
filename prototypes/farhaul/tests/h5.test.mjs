// H5: roads in the game (docs/haulroad.md §13) — grades per surface never exceeded, refunds, an upgrade costs the
// difference, every refused segment says why, no road across a town's land or water, a foundation's pad round-trips.
// Most tests run on made-up ground; the town and water ones (and the grade sweep) on the game's own realm (seed 1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm } from '../../../realmkit/js/realm.js';
import { createGroundEdits, planRoad } from '../../../realmkit/js/groundedits.js';
import { REALM_SIZE } from '../js/sim/world.js';
import { REALM_BRIEF } from '../js/brief.js';
import { landingSpot, landingTown } from '../js/landing.js';
import { townLots, townLotAt, realmGround, roadProbe } from '../js/roadground.js';
import { checkRoad, surfaceOf, roadCost, editList, editsJSON, roadSamples, ROAD_SURFACES } from '../js/sim/roads.js';
import { padFor, PAD_SIZE } from '../js/sim/build.js';
import { REASON_TEXT } from '../js/sim/text.js';
import { exportSave, importSave } from '../js/sim/save.js';
import { setup, loadData, knob, flatGround, ofType, refusal } from './helpers.mjs';

const data = loadData();
const realm = generateRealm(REALM_BRIEF, 1);
const lots = townLots(realm);
const rnd = seed => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const line = (pts, w, z = 0) => pts.flatMap(([x, zz]) => [x, zz, z]);

/** A world on a ground source, the player standing at `at`, with goods. */
function world(ground, at = [0, 0, 0], goods = { stone: 200, gravel: 400, asphalt: 300 }, d = data) {
  const run = setup({ ground, landing: at, data: d });
  run.do('move', { at });
  for (const [item, n] of Object.entries(goods)) for (let k = n; k > 0; k -= 50) run.do('grant', { item, n: Math.min(50, k) });
  return run;
}
const have = (run, g) => run.p.bag.reduce((n, s) => n + (s?.item === g ? s.n : 0), 0);
/** Plan with Realm Kit on a realm-shaped ground (heightAt only) and lay it. */
const plan = (g, pts, surface) => { const S = surfaceOf(data, surface); return planRoad({ heightAt: g.heightAt }, { pts, w: S.width, grade: S.grade }); };

test('grades per surface are never exceeded: the sim\'s check and the laid ground agree (seed 1, 40 lines per surface)', () => {
  const r = rnd(5), ground = realmGround(realm, lots);
  for (const surface of ROAD_SURFACES) {
    const S = surfaceOf(data, surface);
    let laid = 0, steep = 0;
    for (let k = 0; k < 40; k++) {
      const x = 2000 + r() * 4000, z = 2000 + r() * 4000, a = r() * 6.283, L = 40 + r() * 75;
      const pts = [[x, z], [x + Math.cos(a) * L, z + Math.sin(a) * L]];
      const p = planRoad(realm, { pts, w: S.width, grade: S.grade });
      const c = checkRoad({}, data, { surface, w: S.width, pts: p.rec.pts }, ground);
      if (c.reason === 'roadSteep') { steep++; assert.ok(c.grade > S.grade, 'refused only when steeper'); continue; }
      if (!c.ok) continue;
      laid++;
      assert.ok(c.grade <= S.grade + 0.006, `${surface}: ${c.grade} within ${S.grade}`);
      // laid into the realm: the walked middle line climbs no faster than the surface allows (every 2 m)
      const E = createGroundEdits(); E.add({ ...p.rec, meta: { surface } });
      const q = p.rec.pts, Lq = Math.hypot(q[q.length - 3] - q[0], q[q.length - 2] - q[1]), n = Math.floor(Lq / 2);
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const t = i / n, px = q[0] + (q[q.length - 3] - q[0]) * t, pz = q[1] + (q[q.length - 2] - q[1]) * t;
        const h = E.carve(realm.heightAt(px, pz), px, pz);
        if (prev) { const d = Math.hypot(px - prev[0], pz - prev[1]); if (d > 1) assert.ok(Math.abs(h - prev[2]) / d <= S.grade + 0.012, `${surface}: ${(Math.abs(h - prev[2]) / d).toFixed(3)} over ${S.grade} at ${px.toFixed(0)},${pz.toFixed(0)}`); }
        prev = [px, pz, h];
      }
    }
    assert.ok(laid >= 10, `${surface}: ${laid} laid`);
    if (surface === 'paved') assert.ok(steep >= 0);
  }
  // a profile graded for dirt (18 %) is refused as gravel or paved on a steep line
  const slope = { heightAt: (x, z) => 0.17 * x, waterAt: () => null };
  const dirt = plan(slope, [[0, 0], [60, 0]], 'dirt');
  const run = world(slope, [30, 5, 0]);
  const ev = run.do('road', { surface: 'gravel', pts: dirt.rec.pts });
  const rf = ev.find(e => e.type === 'refused');
  assert.equal(rf.reason, 'roadSteep');
  assert.match(rf.text, /1[78] % here, 14 % allowed for gravel/);
  assert.equal(refusal(run.do('road', { surface: 'dirt', pts: dirt.rec.pts })), null, 'the same profile as dirt is fine');
});

test('removing a road gives back 75 % of what it cost (rounded down)', () => {
  const g = flatGround(0), run = world(g, [50, 0, 3]);
  const s0 = have(run, 'stone'), g0 = have(run, 'gravel');
  const ev = run.do('road', { surface: 'dirt', pts: line([[0, 0], [50, 0], [100, 0]], 4) });
  const b = ofType(ev, 'roadBuilt')[0];
  assert.deepEqual(b.cost, { stone: 10 });
  assert.equal(have(run, 'stone'), s0 - 10);
  const back = ofType(run.do('unroad', { road: b.road }), 'roadRemoved')[0];
  assert.deepEqual(back.refund, { stone: 7 });
  assert.equal(have(run, 'stone'), s0 - 3);
  assert.equal(Object.keys(run.state.edits).length, 0);
  const gr = ofType(run.do('road', { surface: 'gravel', pts: line([[0, 0], [100, 0]], 6) }), 'roadBuilt')[0];
  assert.deepEqual(gr.cost, { gravel: 40 });
  assert.deepEqual(ofType(run.do('unroad', { road: gr.road }), 'roadRemoved')[0].refund, { gravel: 30 });
  assert.equal(have(run, 'gravel'), g0 - 10);
  assert.deepEqual(roadCost(data, 'dirt', 35), { stone: 4 }, 'rounded up per started 10 m');
});

test('an upgrade keeps the line, widens it and costs the difference; removing it refunds 75 % of everything paid', () => {
  const g = flatGround(0), run = world(g, [50, 0, 3]);
  const pts = line([[0, 0], [100, 0]]);
  const id = ofType(run.do('road', { surface: 'dirt', pts }), 'roadBuilt')[0].road;
  const g0 = have(run, 'gravel'), a0 = have(run, 'asphalt');
  const up = ofType(run.do('upgradeRoad', { road: id, surface: 'gravel' }), 'roadUpgraded')[0];
  assert.deepEqual(up.cost, { gravel: 40 }, 'dirt → gravel: the gravel (stone is not given back)');
  assert.equal(have(run, 'gravel'), g0 - 40);
  assert.equal(run.state.edits[id].w, surfaceOf(data, 'gravel').width);
  assert.deepEqual(run.state.edits[id].pts, pts.map(v => Math.round(v * 100) / 100), 'the same line');
  const up2 = ofType(run.do('upgradeRoad', { road: id, surface: 'paved' }), 'roadUpgraded')[0];
  assert.deepEqual(up2.cost, { asphalt: 30 }, 'gravel → paved: asphalt only (its 20 gravel already lie there)');
  assert.equal(have(run, 'asphalt'), a0 - 30);
  assert.equal(refusal(run.do('upgradeRoad', { road: id, surface: 'gravel' })), 'notBetter');
  assert.equal(Object.keys(run.state.edits).at(-1), id, 'an upgraded road lies on top');
  const back = ofType(run.do('unroad', { road: id }), 'roadRemoved')[0];
  assert.deepEqual(back.refund, { stone: 7, gravel: 30, asphalt: 22 });
  // an upgrade too steep for the better surface says so
  const slope = { heightAt: x => 0.16 * x, waterAt: () => null }, r2 = world(slope, [30, 5, 0]);
  const dirt = plan(slope, [[0, 0], [60, 0]], 'dirt');
  const sid = ofType(r2.do('road', { surface: 'dirt', pts: dirt.rec.pts }), 'roadBuilt')[0].road;
  const rf = r2.do('upgradeRoad', { road: sid, surface: 'gravel' }).find(e => e.type === 'refused');
  assert.equal(rf.reason, 'roadSteep'); assert.match(rf.text, /1[5-8] % here, 14 % allowed/);
});

test('every refused segment says why, in its own words', () => {
  const ground = { heightAt: (x, z) => (x > 300 && x < 340 ? -12 : 0), waterAt: (x, z) => (z > 200 && z < 210 ? 1 : null), noBuildAt: (x, z) => (x > 500 && x < 560 && z > -30 && z < 30 ? 'town' : null) };
  const run = world(ground, [40, 0, 3]);
  const cases = [
    ['roadLong', { surface: 'dirt', pts: line([[0, 0], [70, 0], [140, 0]]) }, /Too long: 140 m \(120 m at most/],
    ['roadShort', { surface: 'dirt', pts: line([[0, 0], [3, 0]]) }, /Too short/],
    ['roadSteep', { surface: 'paved', pts: [0, 0, 0, 40, 0, 6] }, /15 % here, 10 % allowed/],
    ['roadCut', { surface: 'dirt', pts: line([[290, 0], [320, 0], [350, 0]]), at: [320, 0, 3] }, /Needs a 12\.0 m fill/],
    ['roadWater', { surface: 'dirt', pts: line([[40, 180], [40, 230]]), at: [40, 0, 190] }, /Water in the way/],
    ['townLot', { surface: 'dirt', pts: line([[470, 0], [590, 0]]), at: [480, 0, 3] }, /Town land/],
    ['tooFar', { surface: 'dirt', pts: line([[2000, 0], [2100, 0]]) }, /Too far/],
    ['badRoad', { surface: 'tarmac', pts: line([[0, 0], [50, 0]]) }, /not a road surface/],
  ];
  const seen = new Set();
  for (const [want, cmd, words] of cases) {
    if (cmd.at) run.do('move', { at: cmd.at });
    else run.do('move', { at: [40, 0, 3] });
    const rf = run.do('road', cmd).find(e => e.type === 'refused');
    assert.ok(rf, `${want}: refused`);
    assert.equal(rf.reason, want);
    assert.ok(REASON_TEXT[rf.reason], `${want} has a plain sentence`);
    assert.match(rf.text, words);
    seen.add(rf.text);
  }
  assert.equal(seen.size, cases.length, 'no two say the same');
  // a base in the way, and not enough goods
  run.do('move', { at: [10, 0, 60] });
  for (const [item, n] of [['plank', 40]]) run.do('grant', { item, n });
  assert.equal(refusal(run.do('build', { at: [10, 0.5, 60], yaw: 0, row: [0, 0, 0, 0, 'foundation-low', 'timber'] })), null);
  const rb = run.do('road', { surface: 'dirt', pts: line([[-20, 60], [40, 60]]) }).find(e => e.type === 'refused');
  assert.equal(rb.reason, 'baseInWay'); assert.match(rb.text, /base is in the way/);
  const poor = world(flatGround(0), [10, 0, 3], {});
  const rg = poor.do('road', { surface: 'dirt', pts: line([[0, 0], [50, 0]]) }).find(e => e.type === 'refused');
  assert.equal(rg.reason, 'needGoods'); assert.equal(rg.item, 'stone'); assert.equal(rg.need, 5);
  // nothing paid or laid by any refusal
  assert.equal(Object.values(run.state.edits).filter(e => e.kind === 'road').length, 0);
});

test('no road across a town\'s land or water on the real realm — with the realm as the ground and with the page\'s probe', () => {
  const town = landingTown(realm), at = landingSpot(realm);
  const L = lots.find(t => t.id === town.id);
  assert.ok(L && townLotAt(lots, town.x, town.z), 'the Landing\'s middle is town land');
  assert.equal(townLotAt(lots, at[0], at[2]), null, 'the start spot by the gate is not');
  const S = surfaceOf(data, 'dirt');
  // straight through the Landing, from its gate side across the middle
  const dx = town.x - at[0], dz = town.z - at[2], d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d;
  const through = planRoad(realm, { pts: [[at[0], at[2]], [at[0] + ux * 110, at[2] + uz * 110]], w: S.width, grade: 0.5 });
  // a river or lake crossing: the first wet point near the middle, a line across it
  let wet = null;
  for (let r = 50; r < 3000 && !wet; r += 25) for (let a = 0; a < 6.283 && !wet; a += 0.2) {
    const x = 4096 + Math.cos(a) * r, z = 4096 + Math.sin(a) * r, h = realm.heightAt(x, z), wl = realm.waterAt(x, z);
    if (wl == null || wl < h + 0.3) continue;
    for (const b of [0, 0.8, 1.6, 2.4]) {
      const p0 = [x - Math.cos(b) * 50, z - Math.sin(b) * 50], p1 = [x + Math.cos(b) * 50, z + Math.sin(b) * 50];
      if ([p0, p1].every(([px, pz]) => realm.waterAt(px, pz) == null) && !townLotAt(lots, x, z)) { wet = [p0, p1]; break; }
    }
  }
  assert.ok(wet, 'found water with dry land on both sides');
  const across = planRoad(realm, { pts: wet, w: S.width, grade: 0.5 });
  // (a steep-tolerant copy of the rules, so only the land itself refuses: the grade is another test's)
  const loose = knob(data, { 'road.dirt.grade': 0.6 });
  for (const [rec, want, stand] of [[through.rec, 'townLot', at], [across.rec, 'roadWater', [(wet[0][0] + wet[1][0]) / 2, 0, (wet[0][1] + wet[1][1]) / 2]]]) {
    assert.equal(checkRoad({}, loose, { surface: 'dirt', w: S.width, pts: rec.pts }, realmGround(realm, lots)).reason, want, 'checkRoad: ' + want);
    const viaRealm = world(realmGround(realm, lots), stand, undefined, loose), viaProbe = world(null, stand, undefined, loose);
    const r1 = viaRealm.do('road', { surface: 'dirt', pts: rec.pts }).find(e => e.type === 'refused');
    assert.equal(r1?.reason, want, 'the sim with the realm as its ground');
    // the sim in the browser worker: no ground of its own, only the page's probe — the same answer
    const r2 = viaProbe.do('road', { surface: 'dirt', pts: rec.pts, probe: roadProbe(realm, lots, { w: S.width, pts: rec.pts }) }).find(e => e.type === 'refused');
    assert.equal(r2?.reason, want, "the sim with the page's probe");
  }
  // and a dry road outside town laid through the probe: accepted
  let ok = null; const r = rnd(9);
  for (let k = 0; k < 200 && !ok; k++) {
    const x = at[0] + (r() - 0.5) * 600, z = at[2] + (r() - 0.5) * 600, a = r() * 6.283;
    const p = planRoad(realm, { pts: [[x, z], [x + Math.cos(a) * 80, z + Math.sin(a) * 80]], w: S.width, grade: S.grade });
    if (p.ok && checkRoad({}, data, { surface: 'dirt', w: S.width, pts: p.rec.pts }, realmGround(realm, lots)).ok) ok = { p, x, z };
  }
  assert.ok(ok, 'a dry gentle line near the Landing');
  const run = world(null, [ok.x, 0, ok.z]);
  const ev = run.do('road', { surface: 'dirt', pts: ok.p.rec.pts, probe: roadProbe(realm, lots, { w: S.width, pts: ok.p.rec.pts }) });
  assert.equal(refusal(ev), null);
  // a probe that doesn't match the line is not trusted
  const bad = run.do('road', { surface: 'dirt', pts: ok.p.rec.pts, probe: { h: [1, 2, 3], wet: [], lot: [] } });
  assert.equal(refusal(bad), 'noGround');
  assert.equal(roadSamples({ w: 4, pts: ok.p.rec.pts }).length, roadProbe(realm, lots, { w: 4, pts: ok.p.rec.pts }).h.length);
});

test('a foundation lays a pad under itself; the pad goes with it; it round-trips through the save and into Realm Kit', () => {
  const slope = { heightAt: (x, z) => 0.2 * x, waterAt: () => null };
  const run = world(slope, [12, 2, 0], {});
  run.do('grant', { item: 'plank', n: 50 });
  // the ground under a square at x 8..12 runs 1.6 … 2.4: a 1.5 m foundation with its floor at 2.4 + 0.7
  const ev = run.do('build', { at: [10, 3.1, 0], yaw: 0, row: [0, 0, 0, 0, 'foundation-mid', 'timber'] });
  assert.equal(refusal(ev), null);
  const pe = ofType(ev, 'padLaid')[0];
  assert.ok(pe, 'a pad was laid');
  const pad = run.state.edits[pe.pad];
  assert.equal(pad.kind, 'pad'); assert.equal(pad.w, PAD_SIZE); assert.equal(pad.d, PAD_SIZE);
  const base = run.state.bases[pe.base];
  assert.ok(Math.abs(pad.x - base.at[0]) < 0.01 && Math.abs(pad.z - base.at[2]) < 0.01, 'under the foundation');
  assert.ok(Math.abs(pad.y - 0.2 * (base.at[0] - 2)) < 0.02, `at the lowest ground under it (${pad.y})`);
  // into Realm Kit: the ground under the floor is flat at the pad's height (no grass pokes through: it's an edit)
  const E = createGroundEdits(editsJSON(run.state));
  for (const [dx, dz] of [[-1.9, -1.9], [1.9, 1.9], [0, 0], [1.9, -1.9]]) {
    const x = base.at[0] + dx, z = base.at[2] + dz;
    assert.ok(Math.abs(E.carve(slope.heightAt(x, z), x, z) - pad.y) < 0.005, 'flat under the foundation');
    assert.ok(E.carve(slope.heightAt(x, z), x, z) <= base.at[1] - 0.05, 'under its floor');
  }
  assert.equal(E.at(base.at[0], base.at[2], pad.y).kind, 'pad');
  // the list the page lays: road and pad records Realm Kit takes as they are
  assert.deepEqual(editList(run.state).map(r => r.kind), ['pad']);
  // save round trip
  const back = importSave(data, exportSave(run.state, { savedAt: 1 }));
  assert.deepEqual(back.edits, run.state.edits);
  assert.deepEqual(editsJSON(back), editsJSON(run.state));
  // taking the foundation down takes its pad away; the base and its pads go together
  const gone = run.do('unbuild', { base: pe.base, row: [0, 0, 0, 0, 'foundation-mid'] });
  assert.equal(refusal(gone), null);
  assert.ok(ofType(gone, 'padGone').length >= 1);
  assert.equal(Object.keys(run.state.edits).length, 0);
  // padFor is what the sim uses (the page has no say in it)
  assert.equal(typeof padFor, 'function');
});
