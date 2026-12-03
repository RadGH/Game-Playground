// The baked valley (tools/bake-world.mjs, PLAN §7 A3) as committed: every file hash.json lists is there with that hash
// (nothing edited by hand since the bake), all 100 tiles read back as World Build WBT1 tiles, the data stays under 20 MB,
// roads keep their grades, places / state layer / towns have the shapes the sim reads. The bake itself is a heavy job and
// is NOT run here: `node prototypes/larkfield/tools/bake-world.mjs --check` re-bakes in memory and compares bytes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { readTile } from '../../../../worldbuild/js/export.js';

const D = new URL('../../data/world/', import.meta.url);
const J = f => JSON.parse(readFileSync(new URL(f, D), 'utf8'));
const HASH = J('hash.json'), MAP = J('map.json');

test('every baked file is there, unedited since the bake (hash.json), and the bake is under 20 MB', () => {
  let bytes = 0;
  for (const [f, h] of Object.entries(HASH)) {
    if (f.startsWith('_')) continue;
    const buf = readFileSync(new URL(f, D));
    bytes += buf.length;
    assert.equal(createHash('sha1').update(buf).digest('hex').slice(0, 10), h, `${f} changed since the bake — re-run tools/bake-world.mjs`);
  }
  assert.ok(bytes < 20e6, `${(bytes / 1e6).toFixed(2)} MB`);
  for (const d of ['tiles', 'scatter', 'nav']) for (const f of readdirSync(new URL(d + '/', D))) assert.ok(HASH[`${d}/${f}`], `${d}/${f} is not from the bake`);
});

test('100 tiles of 256 m read back as WBT1 with 129² heights, biome and region layers', () => {
  assert.equal(MAP.baked.tiles.length, 100);
  for (const [tx, tz] of MAP.baked.tiles) {
    const buf = readFileSync(new URL(`tiles/${tx}_${tz}.wbt`, D));
    const t = readTile(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    assert.equal(t.n, 129); assert.equal(t.height.length, 129 * 129); assert.equal(t.biome.length, 64 * 64);
    assert.ok(t.height.every(Number.isFinite));
    assert.equal(statSync(new URL(`nav/${tx}_${tz}.bin`, D)).size, 128 * 128);
  }
});

test('roads: graded within their tier (1.1× slack at pins), era surfaces, ends at the right heights', () => {
  const G = { highway: 0.07, road: 0.1, track: 0.14, path: 0.22 };
  for (const r of MAP.roads) {
    for (let i = 1; i < r.y.length; i++) {
      const d = Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
      assert.ok(Math.abs(r.y[i] - r.y[i - 1]) / d <= G[r.tier] * 1.1 + 1e-6, `${r.id} at ${r.pts[i]}`);
    }
    assert.ok(['tarmac', 'gravel', 'dirt', 'footpath'].includes(r.surface), r.id);
  }
  assert.ok(MAP.roads.find(r => r.id === 'county_road').centreLine, 'the county road has a centre line');
  const beacon = MAP.roads.find(r => r.id === 'beacon_track');
  assert.ok(Math.abs(beacon.y[beacon.y.length - 1] - MAP.settlements.beacon.y) < 0.01, 'the track climbs all the way to the radio shack');
});

test('places, towns and the state layer have the shapes the sim reads', () => {
  const P = J('places.json'), T = J('towns.json'), L = J('state-layer.json');
  for (const id of ['post_office', 'kettle', 'general_store', 'feed_seed', 'square', 'market', 'council', 'chapel', 'library', 'inn', 'coldwell', 'lark_hollow', 'farmhouse']) {
    assert.ok(P[id], id);
    for (const [spot, sv] of Object.entries(P[id].spots)) { const ref = sv.ref; assert.ok(typeof ref === 'string' && (ref.startsWith('interior:') || P[id].anchors[ref] || Object.values(P).some(q => q?.anchors?.[ref])), `${id}:${spot} → ${ref}`); assert.ok(Array.isArray(sv.at) && sv.at.length === 3 && sv.kind, `${id}:${spot} has a baked position`); }
    assert.ok(Array.isArray(P[id].at), `${id}: its door position`);
  }
  for (const s of ['town', 'lark_hollow', 'coldwell']) { assert.ok(T[s].boxes.length > 10, s); assert.ok(T[s].houses.every(h => h.door), `${s}: doors`); }
  for (const id of ['mill_road_trees', 'bridge_east', 'upper_road_washout']) assert.ok(L.sites[id].blocks.walk && L.sites[id].boxes.length, id);
  assert.equal(L.locked.length, 4);
  // every lamp the House Kit draws is listed (street lanterns + house-front lanterns in every settlement)
  assert.ok(MAP.lamps.length > 40, `${MAP.lamps.length} lamps`);
  for (const s of ['town', 'lark_hollow', 'coldwell']) assert.ok(MAP.lamps.some(l => l.settlement === s), s + ' lamps');
  assert.ok(MAP.crossings[0].bridge.y > MAP.crossings[0].surface + 1, 'the bridge clears the river');
});

test('the road graph is ONE piece: the farm lane, the town streets, the lake path and every settlement join (round-1 note: it came in 3)', () => {
  const g = J('nav/roads.json'), adj = g.nodes.map(() => []);
  for (const [a, b] of g.edges) { adj[a].push(b); adj[b].push(a); }
  const seen = new Uint8Array(g.nodes.length), st = [0]; seen[0] = 1;
  while (st.length) { const u = st.pop(); for (const v of adj[u]) if (!seen[v]) { seen[v] = 1; st.push(v); } }
  assert.equal(seen.reduce((a, b) => a + b, 0), g.nodes.length, 'every node reached from the first');
  assert.equal(g.edges.filter(e => e[3] === 'join').length, 0, 'joined by real streets, not by stitched-in paths');
});
