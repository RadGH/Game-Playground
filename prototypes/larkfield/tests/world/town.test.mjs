// Larkfield's settlements (data/world/town.json) through the House Kit's own checks (PLAN §7 A1): every anchor reachable
// on foot from a road and outside buildings, patrols walkable, vehicles fit their roads and bays, no stray road, nothing
// built on a road, no two buildings overlapping; every shop in data/shops.json has a lot with a door; the brief's
// settlements, flats, places and roads point at things that exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planSettlement, checkSettlement } from '../../../../housekit/js/settlement.js';
import { roadIssues, roadKeepOut } from '../../../../housekit/js/roads.js';
import { boxesOverlap } from '../../../../housekit/js/layout.js';
import { TRADE_PROPS } from '../../../../housekit/js/trades.js';

const J = u => JSON.parse(readFileSync(new URL(u, import.meta.url), 'utf8'));
const S = J('../../../../housekit/data/styles.json'), PRESETS = J('../../../../housekit/data/settlements.json');
const TOWN = J('../../data/world/town.json'), BRIEF = J('../../data/world/brief.json'), SHOPS = J('../../data/shops.json');
const IDS = Object.keys(TOWN.settlements);
const plans = Object.fromEntries(IDS.map(id => [id, planSettlement(TOWN.settlements[id].preset, S, PRESETS, { seed: BRIEF.seed })]));

test('the town, both farms and the outlying places are all there', () => {
  for (const id of ['town', 'lark_hollow', 'coldwell', 'lakeshore', 'millyard', 'halt', 'beacon']) assert.ok(TOWN.settlements[id], id);
});

test('checkSettlement: no issues anywhere (anchors reachable, nothing buried, vehicles fit), no stray roads', () => {
  const bad = [];
  for (const id of IDS) {
    const P = plans[id], c = checkSettlement(P, S);
    for (const i of c.issues) bad.push(`${id}: ${JSON.stringify(i)}`);
    for (const r of roadIssues(P.layout)) bad.push(`${id}: stray road ${JSON.stringify(r)}`);
  }
  assert.deepEqual(bad, []);
});

test('nothing built on a road; buildings never overlap; solid pieces stay out of buildings', () => {
  for (const id of IDS) {
    const P = plans[id], roads = roadKeepOut(P.layout.roads, 0, S), houses = P.layout.boxes.filter(b => b.kind === 'house');
    for (const b of houses) for (const r of roads) assert.ok(!boxesOverlap(b, r, 0.05), `${id}: house ${b.id} on ${r.street}`);
    for (let i = 0; i < houses.length; i++) for (let k = i + 1; k < houses.length; k++) assert.ok(houses[i].id === houses[k].id || !boxesOverlap(houses[i], houses[k], 0.02), `${id}: ${houses[i].id} / ${houses[k].id}`);
    for (const b of P.layout.boxes.filter(b => TRADE_PROPS[b.kind])) {
      for (const r of roads) assert.ok(!boxesOverlap(b, r, 0.05), `${id}: ${b.kind} on ${r.street}`);
      for (const h of houses) assert.ok(!boxesOverlap(b, h, 0.02), `${id}: ${b.kind} in ${h.id}`);
    }
  }
});

test('the fuel station is gone (owner ruling 10): the Kettle and a bus stop stand in its place', () => {
  const P = plans.town, kinds = new Set(P.desc.props.map(p => p.kind));
  assert.ok(!kinds.has('fuel-pump') && !kinds.has('fuel-canopy'));
  assert.ok(!P.anchors.some(a => a.type === 'fuel'));
  assert.ok(P.lots.some(l => l.id === 'kettle'));
  assert.ok(P.anchors.some(a => /bus stop/i.test(a.name)));
});

test('every shop in data/shops.json has a lot with a door (the market: a square with stalls)', () => {
  const lots = new Map();
  for (const id of IDS) for (const l of plans[id].lots) lots.set(l.id, { l, P: plans[id] });
  for (const [sid, shop] of Object.entries(SHOPS)) {
    if (sid.startsWith('_')) continue;
    // the market is a square (its stalls are its counters), every other shop a lot with a door
    const market = Object.values(plans).some(P => (P.desc.markets || []).some(m => m.id === shop.lot) && P.anchors.some(x => x.type === 'stall'));
    if (market) continue;
    const hit = lots.get(shop.lot);
    assert.ok(hit, `${sid}: lot ${shop.lot}`);
    assert.ok(hit.P.anchors.some(a => a.lot === shop.lot && (a.type === 'door' || a.type === 'home')), `${sid}: a door on ${shop.lot}`);
  }
});

test('the farms: Lark Hollow has its home field open, a shipping bin, mailbox, well and a drive for a truck', () => {
  const P = plans.lark_hollow, types = P.anchors.map(a => a.type);
  for (const t of ['ship', 'mail', 'water', 'field', 'parking', 'deliver']) assert.ok(types.includes(t), t);
  const f = P.anchors.find(a => a.type === 'field').plot;
  const inField = P.layout.boxes.filter(b => Math.abs(b.at[0] - f.at[0]) < f.size[0] / 2 && Math.abs(b.at[1] - f.at[1]) < f.size[1] / 2);
  assert.deepEqual(inField.map(b => b.kind), []);
  assert.ok(P.layout.houses.some(h => h.house.kind === 'barn'), "Abel's old barn");
  assert.ok(plans.coldwell.anchors.some(a => a.type === 'field'), 'Coldwell fields');
});

test('the brief: every settlement placed and levelled, places and sites name real things, roads meet roads', () => {
  const flats = BRIEF.flats.filter(f => f.id);
  for (const id of IDS) assert.ok(flats.some(f => f.settlement === id), `${id} levelled`);
  for (const [id, p] of Object.entries(BRIEF.places)) if (!id.startsWith('_') && p.settlement) assert.ok(TOWN.settlements[p.settlement], `${id} → ${p.settlement}`);
  const roads = BRIEF.roads.filter(r => r.id), rid = new Set(roads.map(r => r.id));
  for (const s of IDS) for (const r of TOWN.settlements[s].preset.roads) if (r.world) assert.ok(rid.has(r.world), `${s}.${r.id} → ${r.world}`);
  for (const c of BRIEF.crossings) assert.ok(rid.has(c.road), c.id);
  const projects = J('../../data/projects.json');
  for (const [id, s] of Object.entries(BRIEF.sites)) if (!id.startsWith('_')) {
    assert.ok(typeof s.project === 'string', id);
    if (projects[s.project]) assert.equal(projects[s.project].site, id, `${id}: projects.json names this site`);
    if (s.settlement) assert.ok(TOWN.settlements[s.settlement], `${id} → ${s.settlement}`);
    if (s.lot) assert.ok(plans[s.settlement].lots.some(l => l.id === s.lot), `${id} → ${s.lot}`);
  }
  // every road end meets a world edge, another road, a settlement road that names it, the farm, or the place it stops at
  const B = BRIEF.bounds, near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.5;
  const onRoad = (p, self) => roads.some(r => r.id !== self && r.pts.some((q, i) => i && segDist(p, r.pts[i - 1], q) < 1.5));
  const settlementEnds = IDS.flatMap(s => TOWN.settlements[s].preset.roads.flatMap(r => r.pts.map(q => [q[0] + TOWN.settlements[s].origin[0], q[1] + TOWN.settlements[s].origin[1]])));
  for (const r of roads) for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) {
    const edge = p[0] <= B.minX || p[0] >= B.maxX || p[1] <= B.minZ || p[1] >= B.maxZ;
    const inFarm = flats.some(f => { const o = TOWN.settlements[f.settlement].origin; return p[0] >= o[0] + f.pad[0] && p[0] <= o[0] + f.pad[2] && p[1] >= o[1] + f.pad[1] && p[1] <= o[1] + f.pad[3] && f.exact; });
    const stop = p === r.pts[r.pts.length - 1] && r.stop && BRIEF.places[r.stop];
    assert.ok(edge || inFarm || stop || onRoad(p, r.id) || settlementEnds.some(q => near(p, q)), `${r.id} end ${p} meets nothing`);
  }
});

function segDist(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t);
}
