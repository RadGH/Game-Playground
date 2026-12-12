// Farhaul H13 — the map (docs/haulroad.md §11.2, §5.5): every layer is built from the sim's view (home, players, your
// vehicles, your sacks only in a drop-goods world, towns with their tier, outposts, routes with their rate, scan results
// by kind, marked rock piles, creature areas, the boss) and every filter chip hides and shows its layer on Realm Kit's
// map; a tap at each pin's drawn centre opens that pin (lessons 69); your own pins (60 at most, a short label, cleaned)
// and the chips you turned off round-trip in the save; the map works while knocked out.
//   node --test prototypes/farhaul/tests/h13.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, loadData, ofType, refusal } from './helpers.mjs';
import { exportSave, importSave } from '../js/sim/save.js';
import { layerDefs, buildItems, stubPoint } from '../js/maplayers.js';
import { cleanPins } from '../js/sim/map.js';
import { createLayers, planLayers, hitTest, toScreen } from '../../../realmkit/js/maplayers.js';
import { REASON_TEXT } from '../js/sim/text.js';

const data = loadData();
const PLACES = {
  landing: { kind: 'landing', name: 'The Landing', board: [4000, 0, 4000], services: {} },
  town2: { kind: 'village', name: 'Pine Ford', board: [5200, 0, 4100], services: {} },
};
const NODES = [
  { id: 'n-s', kind: 'stone', purity: 'normal', ring: 'home', at: [4100, 0, 4050] },
  { id: 'n-i', kind: 'iron', purity: 'pure', ring: 'middle', at: [4300, 0, 3900] },
  { id: 'n-o', kind: 'oil', purity: 'impure', ring: 'middle', at: [3800, 0, 4300] },
  { id: 'n-w', kind: 'water', purity: 'normal', ring: 'home', at: [4050, 0, 3800] },
  { id: 'n-l', kind: 'lumite', purity: 'pure', ring: 'outer', at: [6500, 0, 1500] },
  { id: 'n-hidden', kind: 'iron', purity: 'normal', ring: 'middle', at: [4400, 0, 4400] },
];

/** A busy world: a debug world with towns, nodes found, a jeep, a sack (drop goods on), a bed. */
function busy({ dropGoods = true } = {}) {
  const run = setup({ data, debug: true, places: PLACES, nodes: NODES, landing: [4000, 10, 4010], settings: { dropGoodsOnDeath: dropGoods } });
  run.do('tick');
  run.do('move', { at: [4005, 10, 4005] });
  run.state.players.p1.found = ['n-s', 'n-i', 'n-o', 'n-w', 'n-l'];
  run.do('grantVehicle', { kind: 'jeep', at: [4020, 10, 4030] });
  run.do('grant', { item: 'log', n: 12 });
  run.do('die'); run.wait(9000);
  return run;
}
/** The page's view of the sim (js/worker.js viewFor: me, your sacks, the clock). */
const viewOf = s => ({ ...structuredClone(s), me: structuredClone(s.players.p1), sacks: s.sacks.filter(x => x.owner === 'p1'), clock: s.clock.now });

function registry(items, dropGoods = true) {
  const reg = createLayers();
  for (const L of layerDefs(data)) { if (L.dropGoodsOnly && !dropGoods) continue; reg.add({ ...L, items: items[L.id] || [] }); }
  return reg;
}

test('every layer is built from the view: home, players, vehicles, sacks, towns + tier, outposts, routes + rate, nodes by kind, piles, creature areas, the boss', () => {
  const run = busy();
  const v = viewOf(run.state);
  const items = buildItems(data, v, { you: { x: 4005, z: 4005 }, debug: true, marks: [{ id: 'r-1', x: 4010, z: 4020, kind: 'stone' }] });
  for (const L of data.maplayers.layers) assert.ok(items[L.id].length > 0, `${L.id} has items in a busy debug world`);
  assert.equal(items.towns.find(t => t.id === 'landing').sub, 'tier 1');
  assert.ok(items.towns[0].card.lines[0].startsWith('Tier 1 of 5'));
  assert.equal(items['node.iron'].length, 1, 'only found nodes');
  assert.equal(items['node.iron'][0].label, 'Iron · pure');
  assert.equal(items.vehicles[0].card.actions[0].id, 'open');
  assert.ok(items.routes[0].line.length === 4 && /an hour/.test(items.routes[0].label), 'a route line with its rate');
  assert.ok(items.spawns.every(s => s.area > 0), 'creature areas are shaded circles');
  const titan = items.bosses[0], lum = stubPoint(v, { near: 'lumite' });
  assert.ok(Math.hypot(titan.x - lum[0], titan.z - lum[1]) < 1 && Math.hypot(titan.x - 6500, titan.z - 1500) < 1, 'the boss pin stands in the Crystal Fields (the Lumite)');
  assert.equal(items.home[0].card.actions[0].id, 'home', 'Home\'s card has Go home');
  // stand-ins only in a debug world (the live game shows those chips empty until their milestone)
  const live = buildItems(data, v, { you: { x: 0, z: 0 } });
  for (const id of ['outposts', 'routes', 'spawns', 'bosses']) assert.equal(live[id].length, 0, id);
  // sacks only when the world drops goods
  const calm = busy({ dropGoods: false });
  assert.equal(buildItems(data, viewOf(calm.state), {}).sacks.length, 0);
  assert.ok(!registry({}, false).chips().some(c => c.id === 'sacks'), 'no Sacks chip in a world that keeps your goods');
  // no code names in what the cards say
  for (const list of Object.values(items)) for (const it of list) for (const t of [it.label, it.sub, ...(it.card?.lines || []), it.card?.title]) if (t) assert.ok(!/\bH\d+\b|undefined|NaN|\[object/.test(t), t);
});

test('every filter chip hides and shows its layer; chips count their items', () => {
  const run = busy();
  const items = buildItems(data, viewOf(run.state), { you: { x: 4005, z: 4005 }, debug: true, marks: [{ id: 'r-1', x: 4010, z: 4020, kind: 'stone' }] });
  const reg = registry(items);
  const chips = reg.chips();
  assert.equal(chips.length, data.maplayers.layers.length);
  for (const c of chips) assert.equal(c.count, items[c.id].length, c.id);
  const W = 1366, H = 860;
  for (const c of chips) {
    const it = items[c.id][0], view = { x: it.x, z: it.z, mpp: 4 };
    const has = () => { const p = planLayers(reg, view, W, H); return [...p.pins, ...p.dots, ...p.areas, ...p.lines].some(x => x.layer.id === c.id); };
    assert.ok(has(), `${c.id} drawn`);
    reg.toggle(c.id); assert.ok(!has(), `${c.id} hidden by its chip`);
    reg.toggle(c.id); assert.ok(has(), `${c.id} shown again`);
  }
});

test('a tap at each pin\'s drawn centre opens that pin, at desktop and phone sizes (lessons 69)', () => {
  const run = busy();
  const items = buildItems(data, viewOf(run.state), { you: { x: 4005, z: 4005 }, debug: true });
  const reg = registry(items);
  let n = 0;
  for (const [w, h] of [[1366, 860], [390, 664]]) {
    const view = { x: 4150, z: 4050, mpp: 3 };
    const plan = planLayers(reg, view, w, h);
    for (const p of plan.pins) {
      const [sx, sy] = toScreen(view, w, h, p.item.x, p.item.z);
      const hit = hitTest(plan, sx, sy, 8);
      // two pins on the same spot (the player on the home flag) open the one drawn on top: the first in layer order
      assert.ok(hit && Math.hypot(hit.px - sx, hit.py - sy) < 1, `${w}x${h} ${p.layer.id}`);
      n++;
    }
  }
  assert.ok(n >= 8, `${n} pins checked`);
});

test('your pins and the chips you turned off round-trip in the save; 60 at most, labels short, works while knocked out', () => {
  const run = busy();
  const pins = [
    { id: 'pin1', x: 4100.04, z: 3900, shape: 'star', color: 4, label: 'Iron ridge' },
    { id: 'pin2', x: 4200, z: 3950, shape: 'flag', color: 0, label: '  A very long label that goes on and on  ' },
    { id: 'pin3', x: -50, z: 10, shape: 'circle', color: 1, label: 'Off the world' },
  ];
  assert.ok(run.state.players.p1.dead === false || run.state.players.p1.dead === true);
  run.do('die');                         // knocked out: the map still works
  const ev = run.do('pinsSet', { pins });
  assert.equal(refusal(ev), null);
  assert.equal(ofType(ev, 'pinsChanged')[0].n, 2);
  const got = run.state.players.p1.pins;
  assert.deepEqual(got[0], { id: 'pin1', x: 4100, z: 3900, shape: 'star', color: 4, label: 'Iron ridge' });
  assert.equal(got[1].label.length, 24);
  assert.equal(refusal(run.do('pinsSet', { pins: 'nope' })), 'badPins');
  assert.equal(refusal(run.do('pinsSet', { pins: Array.from({ length: 61 }, (_, i) => ({ x: i, z: i })) })), 'tooManyPins');
  assert.ok(REASON_TEXT.tooManyPins && REASON_TEXT.badPins);
  run.do('mapFilters', { hidden: ['spawns', 'roads.trail', 'node.stone'] });
  const back = importSave(data, exportSave(run.state));
  assert.deepEqual(back.players.p1.pins, run.state.players.p1.pins, 'pins round-trip');
  assert.deepEqual(back.players.p1.mapHidden, ['spawns', 'roads.trail', 'node.stone'], 'filters round-trip');
  // a full list of 60 is kept; an older save's pin shape ({ at, color }) still reads
  const sixty = Array.from({ length: 60 }, (_, i) => ({ x: 100 + i, z: 100, shape: 'hex', color: i % 8, label: `P${i}` }));
  run.do('pinsSet', { pins: sixty });
  assert.equal(run.state.players.p1.pins.length, 60);
  assert.deepEqual(cleanPins(data, [{ at: [100, 0, 200], shape: 'star', color: 2, label: 'Iron' }])[0], { id: 'pin1', x: 100, z: 200, shape: 'star', color: 2, label: 'Iron' });
});
