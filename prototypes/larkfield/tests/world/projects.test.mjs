// Town projects in the world (PLAN §2.16, §7 round 3 A10): every project that changes the valley has a state-layer site
// with its three looks — before, the scaffold of the 3 build days, after — drawn by House Kit pieces; the current look's
// own colliders block (a barrier and its scaffold block the road, the after look never does); with EVERY after-look
// applied every road, street, bridge and door still walks (walk.test / layout.test run on world({ open: 'all' })).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRADE_PROPS } from '../../../../housekit/js/trades.js';
import { createStateLayer } from '../../js/world/state-layer.js';
import { MAP, TOWNS, LAYER, world } from './load.mjs';

// PLAN §2.16's 21 projects: those that change the world outside a vehicle (school_bus = Calvin's bus, a vehicle; the
// Valley Fair's site is the valley sign)
const WORLD = ['mill_road', 'saturday_market', 'radio_mast', 'river_bridge', 'flower_clock', 'kettle_kitchen', 'glasshouse', 'rail_halt', 'creamery', 'library_shelf',
  'fire_lookout', 'street_lamps', 'upper_road', 'lake_ferry', 'market_hall', 'dance_hall', 'crier_press', 'animal_clinic', 'glasshouse_bay2', 'valley_fair'];
const S = LAYER.sites;
const segD = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t); };
const corners = b => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); return [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([sx, sz]) => [b.at[0] + sx * b.w / 2 * c + sz * b.d / 2 * s, b.at[1] - sx * b.w / 2 * s + sz * b.d / 2 * c]); };
const lines = [...MAP.roads.map(r => ({ id: r.id, pts: r.pts, half: r.width / 2 })), ...Object.entries(TOWNS).filter(([k]) => !k.startsWith('_')).flatMap(([sid, t]) => t.streets.map(s => ({ id: sid + '.' + s.id, pts: s.pts, half: s.width / 2 })))];

test('every project that changes the valley has a site with its looks, drawn by House Kit pieces', () => {
  const projects = new Set(Object.values(S).map(s => s.project));
  for (const p of WORLD) assert.ok(projects.has(p), `${p}: no site`);
  for (const [id, s] of Object.entries(S)) {
    assert.ok(s.pieces && s.boxesBy, id);
    for (const look of ['before', 'scaffold', 'after']) { const q = s.pieces[look]; if (q) assert.ok(TRADE_PROPS[q.piece], `${id} ${look}: ${q.piece}`); }
    const hasLook = s.pieces.before || s.pieces.after || s.houseLook || s.interior || s.kind === 'crossing';
    assert.ok(hasLook, `${id}: nothing changes`);
    // a building's or a piece's build days raise scaffolding (an inside job or pieces set out need none; a barrier is cleared)
    if (!s.interior && s.kind === 'look' && !['street_lamps', 'saturday_market'].includes(id)) assert.equal(s.pieces.scaffold?.piece, 'scaffold', `${id}: scaffold`);
  }
  // looks that change: before and after differ for every look site that has both
  for (const [id, s] of Object.entries(S)) if (s.pieces.before && s.pieces.after) assert.notDeepEqual(s.pieces.before, s.pieces.after, id);
});

test('no after look and no look site\'s piece stands on a road, a street or a bridge deck (barriers block only before)', () => {
  const bad = [];
  for (const [id, s] of Object.entries(S)) for (const look of ['before', 'scaffold', 'after']) {
    if (s.kind === 'barrier' && look !== 'after') continue;                    // that is what a barrier is for
    if (s.kind === 'crossing') continue;
    for (const b of s.boxesBy[look]) for (const p of corners(b)) {
      const L = lines.find(l => l.pts.some((q, i) => i && segD(p, l.pts[i - 1], q) < l.half - 0.3));
      if (L) { bad.push(`${id} ${look}: ${b.kind} on ${L.id} at ${p.map(v => v.toFixed(1))}`); break; }
    }
  }
  assert.deepEqual(bad.slice(0, 10), []);
});

test('the state layer: before by default, the scaffold blocks its footprint for the build days, after on opening; pieces() lists what to draw', () => {
  const L = createStateLayer(LAYER);
  const kinds = () => Object.fromEntries(L.pieces().map(p => [p.site, p.kind]));
  assert.equal(kinds().glasshouse, 'glasshouse-ruin'); assert.equal(kinds().mill_road_trees, 'fallen-trees'); assert.equal(kinds().fire_lookout, 'timber-pile');
  assert.equal(kinds().kettle_kitchen, undefined);
  L.setLook('kettle_kitchen', 'scaffold');
  assert.equal(kinds().kettle_kitchen, 'scaffold');
  assert.ok(L.blockers().some(b => b.site === 'kettle_kitchen' && b.kind === 'scaffold'));
  for (const p of new Set(Object.values(S).map(s => s.project))) L.openProject(p);
  const k = kinds();
  assert.equal(k.glasshouse, 'glasshouse'); assert.equal(k.mill_road_trees, 'log-pile'); assert.equal(k.fire_lookout, 'lookout-tower'); assert.equal(k.kettle_kitchen, 'kitchen-annex');
  assert.equal(k.halt_boarded, 'halt-platform'); assert.equal(k.ferry_beached, 'ferry-moored'); assert.equal(k.creamery_shut, undefined, 'the boards come off');
  const lit = L.pieces().find(p => p.site === 'street_lamps'); assert.equal(lit.stage, 'after'); assert.equal(lit.kind, 'square-lamps'); assert.equal(lit.look, 'lit');
  assert.equal(L.pieces().find(p => p.site === 'flower_clock').look, 'planted');
  assert.deepEqual(L.houseLooks().find(h => h.site === 'market_hall_leaky').look, { roofKind: 'barrel' });
  assert.equal(L.interiorLooks().crier_press, 'after');
  assert.ok(!L.blockers().some(b => b.site === 'mill_road_trees' && b.kind === 'fallen-trees'), 'the trees are gone');
});

test('with every after-look applied: the new pieces collide where drawn, the cleared Mill Road is open', () => {
  const W = world({ open: 'all' }).walk;
  for (const id of ['halt_boarded', 'fire_lookout', 'animal_clinic', 'kettle_kitchen', 'glasshouse_bay2', 'valley_sign']) {
    const q = S[id].pieces.after, b = S[id].boxesBy.after[0];
    assert.ok(b && W.thingAt(b.at[0], b.at[1], 0.05), `${id}: its after piece is solid`);
    assert.ok(q, id);
  }
  // the Mill Road where the trees lay: walked straight through
  const t = S.mill_road_trees.at;
  for (let dz = -8; dz <= 8; dz += 1) assert.equal(W.blockedAt(t[0], t[1] + dz, 0.35), null, `Mill Road at ${dz}`);
});

test('Orchard Rise is planted in Tree Kit rows (apple, pear, cherry, plum, peach, walnut + a berry hedge), with trunk colliders, nothing else in the block', async () => {
  const { scatterOf } = await import('./load.mjs');
  const B = JSON.parse(readFileSync(new URL('../../data/world/brief.json', import.meta.url), 'utf8')).orchards[0];
  const [cx, cz] = B.at, half = [B.length / 2 + 1, (B.rows.length - 1) * B.rowGap / 2 + B.rowGap];
  const inside = (x, z) => Math.abs(x - cx) < half[0] && Math.abs(z - cz) < half[1];
  const trees = [], cols = [];
  for (const [tx, tz] of MAP.baked.tiles) { const s = scatterOf(tx, tz); for (const t of s.trees) if (inside(t[1], t[2])) trees.push(t); for (const t of s.shrubs) if (inside(t[1], t[2])) trees.push(t); for (const c of s.colliders) if (inside(c[0], c[1])) cols.push(c); }
  const ids = new Set(trees.map(t => t[0]));
  for (const id of ['apple', 'pear', 'cherry', 'plum', 'peach', 'walnut', 'berry_bush']) assert.ok(ids.has(id), id);
  assert.ok(trees.every(t => ['apple', 'pear', 'cherry', 'plum', 'peach', 'walnut', 'berry_bush'].includes(t[0])), 'only the orchard in its block');
  assert.ok(trees.length > 80 && cols.length >= trees.length - 2, `${trees.length} trees, ${cols.length} colliders`);
});
