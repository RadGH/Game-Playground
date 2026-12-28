// Realm Kit H0 — small realms for games (README "Small realms (H0)"): 8 km, provinces by rings from the middle, a
// start-town slot near the middle, town counts for 64 km², two fantasy provinces only past 3 km.
//   node --test realmkit/tests/h0.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm, realmFromData } from '../js/realm.js';
import { fillBrief, SMALL_REALM } from '../js/layout.js';
import { PROVINCES } from '../js/provinces.js';

const SEEDS = [1, 2, 3];
const realms = SEEDS.map(s => generateRealm({ size: 8192 }, s));
const FANTASY = ['crystal-fields', 'glowroot-wilds'];
const FANTASY_BIOMES = ['crystal_fields'];        // biomes only the fantasy provinces wear (the others share theirs)
const pts = r => { const o = []; for (let i = 0; i < r.pts.length; i += 4) o.push({ x: r.pts[i], z: r.pts[i + 1] }); return o; };

test('a small realm gets the small defaults; bigger realms never do', () => {
  const b = fillBrief({ size: 8192 });
  for (const k of ['zones', 'start', 'towns', 'calm']) assert.ok(b[k], 'small brief has ' + k);
  assert.equal(b.regionSize, SMALL_REALM.regionSize);
  for (const size of [16384, 32768, 65536]) {
    const B = fillBrief({ size });
    for (const k of ['zones', 'start', 'towns', 'calm', 'townGap']) assert.equal(B[k], undefined, `${size}: ${k}`);
    assert.equal(B.regionSize, 6500);
  }
  assert.equal(fillBrief({ size: 8192, small: false }).zones, undefined);
  // the fantasy provinces are registered but never chosen without zones
  for (const id of FANTASY) { assert.ok(PROVINCES[id]?.zoneOnly, id); assert.ok(PROVINCES[id].holds.length, id + ' holds'); }
  for (const p of Object.values(PROVINCES)) assert.ok(Array.isArray(p.holds) && p.holds.length, p.id + ' says what it may hold');
});

test('same seed, same realm (and through its data)', () => {
  const again = generateRealm({ size: 8192 }, 1), r = realms[0];
  for (let k = 0; k < 300; k++) { const x = (k * 7919) % 8192, z = (k * 104729) % 8192; assert.equal(again.heightAt(x, z), r.heightAt(x, z)); }
  assert.deepEqual(again.L.seeds.map(s => s.prov), r.L.seeds.map(s => s.prov));
  assert.equal(JSON.stringify(again.net.towns), JSON.stringify(r.net.towns));
  const back = realmFromData(structuredClone(r.data()));
  assert.deepEqual(back.startTown(), r.startTown());
  assert.equal(back.zoneAt(100, 100).id, 'outer');
  assert.equal(back.provinceAt(4096, 4096).id, r.provinceAt(4096, 4096).id);
});

for (const [n, seed] of SEEDS.entries()) {
  test(`seed ${seed}: start town near the middle, outpost outer, fantasy only past 3 km, one road network`, () => {
    const r = realms[n], mid = r.size / 2, dist = (x, z) => Math.hypot(x - mid, z - mid);
    const st = r.startTown();
    assert.ok(st, 'a start town');
    assert.ok(dist(st.x, st.z) <= 300, `start town ${dist(st.x, st.z).toFixed(0)} m from the middle`);
    assert.ok(r.features.some(f => f.kind === 'town' && f.start), 'the start town is a place');
    const outposts = r.net.towns.filter(t => t.preset === 'frontier-outpost');
    assert.equal(outposts.length, 1, 'one outpost');
    for (const t of outposts) { assert.ok(dist(t.x, t.z) >= 3000, `outpost ${dist(t.x, t.z).toFixed(0)} m out`); assert.equal(r.zoneAt(t.x, t.z).id, 'outer'); }
    const villages = r.net.towns.filter(t => t.preset === 'farming-village' && !t.start);
    assert.equal(villages.length, 2, 'two villages');
    for (const t of villages) assert.equal(r.zoneAt(t.x, t.z).id, 'middle', 'villages in the middle ring');
    assert.equal(r.net.towns.filter(t => t.preset === 'farmstead').length, 4, 'four farmsteads');
    assert.equal(r.net.towns.filter(t => t.preset === 'market-town').length, 0, 'no market town');

    // fantasy: the province at every 48 m, its biome, and any share of its look (the blend) — only past 3 km
    const so = r.newSurfaceOut(), seen = new Set(), lk = r.shape.lookup(), pw = { n: 0, prov: [], w: new Float64Array(4) };
    let nearest = Infinity;
    for (let z = 24; z < r.size; z += 48) for (let x = 24; x < r.size; x += 48) {
      r.surfaceAt(x, z, r.heightAt(x, z, 32), 0, so);
      r.shape.regionAt(x, z, lk); const P = r.shape.provWeights(x, z, pw, lk);
      let fan = FANTASY.includes(so.prov) || FANTASY_BIOMES.includes(so.biome);
      for (let k = 0; k < P.n; k++) if (FANTASY.includes(P.prov[k]) && P.w[k] > 0) { fan = true; seen.add(P.prov[k]); }
      if (fan) nearest = Math.min(nearest, dist(x, z));
    }
    for (const id of FANTASY) assert.ok(seen.has(id), `${id} is in the realm`);
    assert.ok(nearest >= 3000, `fantasy land ${nearest.toFixed(0)} m from the middle`);
    console.log(`seed ${seed}: start ${dist(st.x, st.z).toFixed(0)} m, outpost ${dist(outposts[0].x, outposts[0].z).toFixed(0)} m, fantasy from ${nearest.toFixed(0)} m, towns ${r.net.towns.length}, roads ${r.net.stats.roadKm} km`);

    // every town on one road network (roads join where their ends meet; a town's gates are joined through it)
    const net = r.net, ends = []; net.roads.forEach((rd, i) => { const p = pts(rd); ends.push([i, p[0]], [i, p[p.length - 1]]); });
    const parent = net.roads.map((_, i) => i), find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let a = 0; a < ends.length; a++) for (let b = a + 1; b < ends.length; b++) if (Math.hypot(ends[a][1].x - ends[b][1].x, ends[a][1].z - ends[b][1].z) < 1) parent[find(ends[a][0])] = find(ends[b][0]);
    const atGates = t => ends.filter(([, p]) => t.gates.some(g => Math.hypot(p.x - g.x, p.z - g.z) < 1)).map(([i]) => i);
    for (const t of net.towns) { const rs = atGates(t); assert.ok(rs.length > 0, `${t.id} (${t.preset}) has a road at a gate`); for (const i of rs) parent[find(i)] = find(rs[0]); }
    const groups = new Set(net.towns.map(t => find(atGates(t)[0])));
    assert.equal(groups.size, 1, 'one road network');
  });
}

test('every town gate has a road out (no paved street stopping in the grass)', () => {
  // Farhaul H0 look: the Landing's third street ended at the plateau's edge with no road beyond, so it read as a paved
  // square lying on the grass. brief.gateRoads (small default) lays a track from every gate no road reached.
  realms.forEach((r, s) => {
    for (const t of r.net.towns) {
      if (t.preset === 'farmstead') continue;
      for (const g of t.gates) {
        const ok = r.net.roads.some(rd => { for (let i = 0; i < rd.pts.length; i += 4) if (Math.hypot(rd.pts[i] - g.x, rd.pts[i + 1] - g.z) < 3) return true; return false; });
        assert.ok(ok, `seed ${SEEDS[s]} ${t.id} gate at ${g.x}, ${g.z} has no road`);
      }
    }
  });
  // and the check catches the old realms (gateRoads off): some gate there had none
  const old = generateRealm({ size: 8192, gateRoads: false }, 1);
  const openOld = old.net.towns.filter(t => t.preset !== 'farmstead').flatMap(t => t.gates).filter(g => !old.net.roads.some(rd => { for (let i = 0; i < rd.pts.length; i += 4) if (Math.hypot(rd.pts[i] - g.x, rd.pts[i + 1] - g.z) < 3) return true; return false; }));
  assert.ok(openOld.length > 0);
});

// (2026-12-28, Far Wilds C1) a zone with `alone` wears only its own provinces: the fantasy lands of the zones before it
// (their `only`) never reach into it; the two new fantasy lands (Salt Barrens, Gloamwood) are zone-only too
test('a zone marked alone wears only its own provinces (no earlier zone\'s fantasy lands)', () => {
  for (const id of ['salt-barrens', 'gloamwood']) { assert.ok(PROVINCES[id]?.zoneOnly, id); assert.ok(PROVINCES[id].holds.length, id); }
  const zones = [
    { id: 'home', to: 1500, provinces: ['green-lowlands'] },
    { id: 'mid', to: 2800, provinces: ['old-forest', 'taiga'], only: ['crystal-fields', 'glowroot-wilds'] },
    { id: 'far', provinces: ['salt-barrens'], alone: true },
  ];
  const r = generateRealm({ size: 8192, zones }, 2);
  const far = r.L.seeds.filter(s => s.inside && s.zone === 'far' && s.prov !== 'ocean');
  assert.ok(far.length > 4);
  for (const s of far) assert.equal(s.prov, 'salt-barrens', `seed ${s.id} in the far zone wears ${s.prov}`);
});
