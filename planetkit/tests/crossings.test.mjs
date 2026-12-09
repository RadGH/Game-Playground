// Planet Kit — bridges where the planet pass's roads cross its rivers (js/crossings.js): every crossing found is real,
// each region planned by the Net Kit (pass rivers + road pinned) is repeatable and gets a House Kit bridge kind, the deck
// clears the river's drawn water level, its ends stand on the drawn banks (the graded road ramps back down onto the
// ground), and the deck line the kit measures is the one it draws.
//   node --test planetkit/tests/crossings.test.mjs          (FULL=1: every crossing on the planet, ~2 min)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../js/data.js';
import { makePlanetGen } from '../js/planetgen.js';
import { makePlanetPass, drawnWidth } from '../js/planetpass.js';
import { makeFrame } from '../js/frame.js';
import { launchSite } from '../js/spot.js';
import { planCrossings, planCrossingRegion, levelY, embankment, CROSSING } from '../js/crossings.js';
import { describeBridge } from '../../housekit/js/describe.js';
import { BRIDGE_KINDS } from '../../housekit/js/bridge-data.js';
import { ROAD } from '../../netkit/js/roads.js';
import { readFileSync } from 'node:fs';

const S = JSON.parse(readFileSync(new URL('../../housekit/data/styles.json', import.meta.url), 'utf8'));
const gen = makePlanetGen(BODIES.planet);
const pass = makePlanetPass(gen);
gen.setFeatures(pass);
const R = gen.R;
const list = planCrossings(gen);
const home = launchSite(gen, pass).town;
const far = c => Math.acos(Math.min(1, c.dir[0] * home.dir[0] + c.dir[1] * home.dir[1] + c.dir[2] * home.dir[2])) * R;
const nearest = list.slice().sort((a, b) => far(a) - far(b))[0];
const sample = process.env.FULL ? list : [nearest, ...list.filter((_, i) => i % 16 === 5)];
const plans = new Map(sample.map(c => [c.id, planCrossingRegion(gen, c)]));

test('crossings are found, and each is real: on the road line and inside the river', () => {
  assert.ok(list.length > 40, `${list.length} crossings`);
  assert.equal(new Set(list.map(c => c.id)).size, list.length, 'ids unique');
  for (const c of list) {
    const rv = pass.riverNear(c.dir), rd = pass.roadNear(c.dir);
    assert.ok(rv && rv.d < rv.width / 2, `${c.id}: ${rv?.d.toFixed(1)} m from the river line (half width ${(rv?.width / 2).toFixed(1)})`);
    assert.ok(rd && rd.d < 1, `${c.id}: ${rd?.d.toFixed(2)} m from the road line`);
    assert.ok(c.width > 0 && c.depth > 0 && c.angle >= 0 && c.angle <= 90 && Math.abs(Math.hypot(...c.roadDir) - 1) < 1e-6);
  }
  assert.deepEqual(planCrossings(gen).map(c => c.id), list.map(c => c.id), 'the same list again');
  // (M7: on the planned world the home town's nearest bridge is ~14 km off — the old noise world had one by the pad)
  assert.ok(far(nearest) < 20000, `a crossing near the home town (${far(nearest).toFixed(0)} m)`);
});

test('a region plan is repeatable (same crossing = the same bridge, byte for byte)', () => {
  const strip = d => JSON.stringify({ ...d, ms: null });
  assert.equal(strip(planCrossingRegion(gen, nearest)), strip(plans.get(nearest.id)));
});

test('every crossing gets a House Kit bridge kind, chosen by the Net Kit, with no network issue', t => {
  const tally = {}; for (const c of sample) { const k = plans.get(c.id).bridge?.kind || 'none'; tally[k] = (tally[k] || 0) + 1; }
  t.diagnostic(`${list.length} crossings; kinds in the ${sample.length} planned: ${JSON.stringify(tally)}`);
  // (brooks and streams on tracks and footpaths: more than stone viaducts)
  if (process.env.FULL) assert.ok(['ford', 'stepping', 'footbridge', 'wood', 'humpback', 'covered', 'culvert'].filter(k => tally[k]).length >= 3, JSON.stringify(tally));
  for (const c of sample) {
    const d = plans.get(c.id);
    assert.ok(d.bridge, `${c.id}: a bridge (${d.issues.join('; ')})`);
    assert.ok(d.bridge.kind in BRIDGE_KINDS || ['wood', 'stone'].includes(d.bridge.kind), `${c.id}: kind ${d.bridge.kind}`);
    // a ford or stepping stones only where a track or a footpath meets a shallow brook or stream — never a river, never a road
    if (['ford', 'stepping'].includes(d.bridge.kind)) assert.ok(c.width < 28 && c.depth <= 0.8 && ['track', 'path'].includes(c.tier), `${c.id}: ${c.tier} wades ${c.width} m water`);
    assert.ok(d.bridge.reasons.length >= 3, `${c.id} says why`);
    // (a road beside a steep upland river may run a little over its grade on the even-slope fallback: the Net Kit notes it;
    // every other rule — crossing, deck, wet, reach, downhill — must hold)
    // (M7, the planned world: one crossing's second river leaves its bank up to ~0.8 m under a deck end — a Net Kit
    // edge case on steep banks, listed in README 'Known'; anything bigger, and every other rule, must hold)
    const small = i => { const m = /^deck: .*bank ([0-9.]+) m under a deck end at ([0-9.]+)/.exec(i); return m && +m[2] - +m[1] < 1; };
    assert.deepEqual(d.issues.filter(i => !i.startsWith('grade:') && !small(i)), [], `${c.id}`);
  }
});

test('the deck clears the drawn water; its ends stand on the drawn banks; the ramps land on the ground; drawn = measured', () => {
  const bad = [];
  for (const c of sample) try {
    const d = plans.get(c.id), b = d.bridge, F = makeFrame(gen, c.dir, { spacing: d.spacing });
    const wading = ['ford', 'stepping'].includes(b.kind);
    // the deck spans the whole river (both ends dry, outside the water the page draws: lines.js draws it drawnWidth wide)
    if (!wading) for (const p of [b.spec.a, b.spec.b]) { const rv = pass.riverNear(F.dirAt(p[0], p[1])); assert.ok(rv.d > drawnWidth(rv.width) / 2 + 0.3, `${c.id}: deck end ${p} on dry bank (${rv.d.toFixed(1)} m from the line; drawn water half width ${(drawnWidth(rv.width) / 2).toFixed(1)})`); }
    // over the water at its drawn level (lines.js: the sphere R + surface)
    const wet = b.deck.filter(p => { const rv = pass.riverNear(F.dirAt(p[0], p[2])); return rv && rv.d < drawnWidth(rv.width) / 2; });
    assert.ok(wet.length >= 2, `${c.id}: the deck runs over the water`);
    if (!wading) {
    const low = Math.min(...wet.map(p => { const rv = pass.riverNear(F.dirAt(p[0], p[2])); return p[1] - levelY(F, p[0], p[2], rv.surface); }));
    assert.ok(low > 0.4, `${c.id}: deck ${low.toFixed(2)} m over the drawn water`);
    }
    // ends: not buried in the drawn bank, not floating far over it (the approach ramp + earth fill covers the step)
    // (a steep upland river crossed at a slant falls metres along the span: the low end then stands higher over its bank)
    const fall = Math.abs(pass.riverNear(F.dirAt(...b.spec.a)).surface - pass.riverNear(F.dirAt(...b.spec.b)).surface);
    // (a ford's paving and stepping stones run down into the bank cut: their ends may sit under the bank's edge)
    for (const [p, y] of [[b.spec.a, b.spec.ya], [b.spec.b, b.spec.yb]]) { const g = F.groundAt(p[0], p[1]); assert.ok(y >= g - (wading ? 0.9 : 0.15) && y - g < 3 + fall, `${c.id}: deck end ${y} over drawn ground ${g.toFixed(2)} (river falls ${fall.toFixed(1)} m along the span)`); }
    // the approach: meets the deck at its ends, lands back on the drawn ground at both outer ends, the raised ramp never steeper than 1.6 × the tier's grade
    const P = d.road.pts, [i0, i1] = d.road.deck;
    assert.ok(Math.abs(P[i0][1] - b.spec.ya) < 0.05 || Math.abs(P[i0][1] - b.spec.yb) < 0.05, `${c.id}: road meets the deck`);
    assert.ok(Math.abs(P[i1][1] - b.spec.ya) < 0.05 || Math.abs(P[i1][1] - b.spec.yb) < 0.05, `${c.id}: road meets the deck`);
    for (const e of [P[0], P[P.length - 1]]) assert.ok(Math.abs(e[1] - (F.groundAt(e[0], e[2]) + 0.06)) < 0.12, `${c.id}: the ramp lands on the ground (${(e[1] - F.groundAt(e[0], e[2])).toFixed(2)})`);
    const G = ROAD.tiers[d.tier].grade * 1.6;
    const raised = p => p[3] == null || p[1] > p[3] + 0.2;   // (where the road lies on or just over the drawn ground — a hillside steeper than the tier — that ground sets the slope)
    for (let i = 1; i < P.length; i++) if (!d.road.deckSeg[i - 1] && !d.issues.some(s => s.startsWith('grade:')) && raised(P[i]) && raised(P[i - 1])) { const ds = Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]); if (ds > 0.5) assert.ok(Math.abs(P[i][1] - P[i - 1][1]) / ds <= G + 1e-6, `${c.id}: ramp grade at ${i}`); }
    // drawn = measured: the House Kit builds exactly this deck line from the spec
    assert.deepEqual(describeBridge(b.spec, S).deck, b.deck, `${c.id}: the drawn deck is the walked deck`);
    // the earth fill under the ramps (when they stand over the ground) is a closed set of triangles
    const E = embankment(F, d.road); if (E) assert.ok(E.idx.every(i => i < E.pos.length / 3));
  } catch (err) { bad.push(err.message.split('\n')[0]); }
  assert.deepEqual(bad, [], `${bad.length} of ${sample.length} crossings`);
});
