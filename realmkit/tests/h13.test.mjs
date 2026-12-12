// Realm Kit H13 (2026-12-12, for Farhaul's map) — map layers (js/maplayers.js, README "Map layers (H13)"): the registry and
// its filter chips with counts, every chip hides and shows its layer, the player's own pins (8 shapes × 8 colours, a short
// label, 60 at most, a clean list for the save), where pins land on screen and what a tap there hits — the same box as
// the drawing at several window sizes (lessons 69) —, labels that never overlap, the cap of 60 pins in view (the rest as
// dots), the corner map's range and rim marks.
//   node --test realmkit/tests/h13.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayers, createPins, planLayers, hitTest, toScreen, toWorld, PIN_SHAPES, PIN_COLOURS, ROAD_SURFACE, ROAD_LAYERS } from '../js/maplayers.js';

function sample() {
  const reg = createLayers();
  reg.add({ id: 'towns', label: 'Towns', shape: 'square', items: [{ id: 'a', x: 100, z: 100, label: 'Amble', always: true }, { id: 'b', x: 900, z: 400, label: 'Brook' }] });
  let veh = [{ id: 'v1', x: 500, z: 500, label: 'Jeep' }];
  reg.add({ id: 'vehicles', label: 'Vehicles', items: () => veh, count: () => veh.length });
  reg.add({ id: 'spawn', label: 'Creature areas', group: 'Creatures', items: [{ id: 's1', x: 300, z: 700, area: 80, label: 'Tuskers' }] });
  reg.add({ id: 'routes', label: 'Routes', group: 'Routes', items: [{ id: 'r1', x: 100, z: 100, line: [100, 100, 500, 100, 500, 500], label: '40 logs / h' }] });
  return { reg, setVeh: v => { veh = v; } };
}
const V = { x: 500, z: 400, mpp: 2 };

test('the registry: chips with counts, grouped; every chip hides and shows its layer', () => {
  const { reg, setVeh } = sample();
  const chips = reg.chips();
  assert.deepEqual(chips.map(c => c.id), ['towns', 'vehicles', 'spawn', 'routes']);
  assert.equal(chips.find(c => c.id === 'towns').count, 2);
  setVeh([{ id: 'v1', x: 1, z: 1 }, { id: 'v2', x: 2, z: 2 }]);
  assert.equal(reg.chips().find(c => c.id === 'vehicles').count, 2, 'a live list is counted live');
  setVeh([{ id: 'v1', x: 500, z: 500, label: 'Jeep' }]);
  const seen = [];
  reg.onChange(off => seen.push(off.join(',')));
  for (const id of ['towns', 'vehicles', 'spawn', 'routes']) {
    const has = () => { const p = planLayers(reg, V, 1000, 800); return [...p.pins, ...p.areas, ...p.lines, ...p.dots].some(x => x.layer.id === id); };
    assert.ok(has(), `${id} drawn while on`);
    reg.toggle(id);
    assert.equal(reg.visible(id), false);
    assert.ok(!has(), `${id} hidden by its chip`);
    assert.deepEqual(reg.hidden(), [id]);
    reg.toggle(id);
    assert.ok(has(), `${id} back`);
  }
  assert.equal(seen.length, 8);
  reg.setHidden(['spawn', 'routes']);
  assert.deepEqual(reg.hidden().sort(), ['routes', 'spawn']);
  assert.equal(reg.chips().filter(c => !c.visible).length, 2);
  reg.add({ id: 'fx', chip: false, items: [], draw: () => {} });
  assert.ok(!reg.chips().some(c => c.id === 'fx'), 'a layer without a chip is not a filter');
});

test('a tap at a pin\'s drawn centre opens that pin — at every window size (lessons 69)', () => {
  const { reg } = sample();
  for (const [w, h] of [[1366, 860], [390, 664], [844, 390], [1920, 1080]]) {
    for (const mpp of [0.8, 2, 6]) {
      const view = { x: 480, z: 380, mpp };
      const plan = planLayers(reg, view, w, h);
      for (const p of plan.pins) {
        const [sx, sy] = toScreen(view, w, h, p.item.x, p.item.z);
        assert.ok(Math.abs(sx - p.px) < 1e-9 && Math.abs(sy - p.py) < 1e-9, 'the pin is drawn where the spot is');
        const hit = hitTest(plan, sx, sy, 8);
        assert.equal(hit?.item, p.item, `${w}x${h} at ${mpp} m/px: the tap hits the drawn pin`);
        const back = toWorld(view, w, h, sx, sy);
        assert.ok(Math.hypot(back[0] - p.item.x, back[1] - p.item.z) < 1e-6);
      }
      // nothing hit well away from every pin / line / area
      assert.equal(hitTest(plan, -500, -500, 8), null);
    }
  }
  // lines and areas are hit too (a route's card, a creature area's card)
  const plan = planLayers(reg, V, 1000, 800);
  const [lx, ly] = toScreen(V, 1000, 800, 300, 100);
  assert.equal(hitTest(plan, lx, ly + 3, 8)?.item.id, 'r1');
  const [ax, ay] = toScreen(V, 1000, 800, 300, 700);
  assert.equal(hitTest(plan, ax + 20, ay, 8)?.item.id, 's1');
});

test('labels never overlap each other, a pin or the page\'s buttons; up to 60 pins in view, the rest as dots', () => {
  const reg = createLayers();
  const many = [];
  for (let i = 0; i < 90; i++) many.push({ id: 'n' + i, x: 300 + (i % 10) * 40, z: 200 + Math.floor(i / 10) * 40, label: 'Iron · pure' });
  reg.add({ id: 'nodes', label: 'Nodes', items: many, labelMpp: 99 });
  const reserve = [[0, 0, 1366, 58], [900, 780, 1366, 860]];
  const plan = planLayers(reg, { x: 500, z: 400, mpp: 1 }, 1366, 860, { reserve });
  assert.equal(plan.pins.length, 60);
  assert.equal(plan.dots.length, 30);
  const boxes = plan.pins.filter(p => p.label).map(p => p.label.box);
  assert.ok(boxes.length > 5, 'some labels fit');
  const over = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) assert.ok(!over(boxes[i], boxes[j]), 'two labels overlap');
    for (const r of reserve) assert.ok(!over(boxes[i], r), 'a label under the page\'s buttons');
    for (const p of plan.pins) assert.ok(!over(boxes[i], [p.px - p.r, p.py - p.r, p.px + p.r, p.py + p.r]), 'a label over a pin');
  }
  // the most important layer is kept first when over the cap
  reg.add({ id: 'home', label: 'Home', order: -1, items: [{ id: 'h', x: 790, z: 590 }] });
  const p2 = planLayers(reg, { x: 500, z: 400, mpp: 1 }, 1366, 860);
  assert.ok(p2.pins.some(p => p.item.id === 'h'), 'home is never dropped for a node');
});

test('the corner map: only near creature areas, no labels, home on the rim when off it (lessons 67)', () => {
  const reg = createLayers();
  reg.add({ id: 'spawn', label: 'Creatures', miniRange: 400, items: [{ id: 'near', x: 120, z: 0, area: 50 }, { id: 'far', x: 2000, z: 0, area: 50 }] });
  reg.add({ id: 'home', label: 'Home', edge: true, items: [{ id: 'h', x: 0, z: 5000, label: 'Home' }] });
  reg.add({ id: 'big', label: 'Big', mini: false, items: [{ id: 'b', x: 10, z: 10 }] });
  const view = { x: 0, z: 0, mpp: 8 };
  const plan = planLayers(reg, view, 156, 156, { mini: true, you: { x: 0, z: 0 } });
  assert.deepEqual(plan.areas.map(a => a.item.id), ['near']);
  const rim = plan.pins.find(p => p.item.id === 'h');
  assert.ok(rim && rim.rim !== undefined, 'home on the rim');
  assert.ok(rim.py > 140 && rim.py <= 156 && Math.abs(rim.px - 78) < 1, 'on the south rim, the way it lies');
  assert.ok(!plan.pins.some(p => p.item.id === 'b'), 'a layer kept off the corner map');
  assert.ok(plan.pins.every(p => !p.label));
});

test('the player\'s pins: 8 shapes × 8 colours, a short label, 60 at most, a clean list both ways', () => {
  assert.equal(PIN_SHAPES.length, 8); assert.equal(PIN_COLOURS.length, 8);
  const pins = createPins({ max: 60, labelMax: 24 });
  const a = pins.add({ x: 10.04, z: -3, label: '  Iron   ridge camp with a very long name indeed ', shape: 'star', color: 4 });
  assert.equal(a.label, 'Iron ridge camp with a v'); assert.equal(a.label.length, 24);
  assert.equal(a.shape, 'star'); assert.equal(a.color, 4); assert.equal(a.x, 10);
  const b = pins.add({ x: 5, z: 5, shape: 'bogus', color: 99 });
  assert.equal(b.shape, 'circle'); assert.equal(b.color, 7); assert.equal(b.label, 'Pin 2');
  assert.equal(pins.add({ x: NaN, z: 0 }), null, 'a pin off the world is refused');
  pins.edit(a.id, { label: 'Camp', shape: 'hex' });
  assert.equal(pins.list[0].label, 'Camp'); assert.equal(pins.list[0].shape, 'hex'); assert.equal(pins.list[0].x, 10);
  for (let i = 0; i < 80; i++) pins.add({ x: i, z: i });
  assert.equal(pins.list.length, 60);
  assert.equal(pins.add({ x: 1, z: 1 }), null);
  const saved = JSON.parse(JSON.stringify(pins.list));
  const again = createPins(); again.set(saved);
  assert.deepEqual(again.list, saved, 'the saved list loads back exactly');
  const next = again.add !== null && again.remove(saved[0].id);
  assert.ok(next); assert.equal(again.list.length, 59);
  // an older pin shape { at: [x, y, z], color } reads too
  const old = createPins(); old.set([{ at: [100, 0, 200], shape: 'star', color: 2, label: 'Iron' }]);
  assert.deepEqual(old.list[0], { id: 'pin1', x: 100, z: 200, shape: 'star', color: 2, label: 'Iron' });
});

test('roads by surface: the four built-in chips and the generated classes\' surfaces', () => {
  assert.deepEqual(ROAD_LAYERS.map(r => r.surface), ['paved', 'gravel', 'dirt', 'trail']);
  assert.equal(ROAD_SURFACE.highway, 'gravel'); assert.equal(ROAD_SURFACE.road, 'dirt'); assert.equal(ROAD_SURFACE.trail, 'trail');
});
