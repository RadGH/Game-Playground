// The whole farm day through step() on helper A's baked valley (L6 request): walk out to the field, till a row by
// holding the button, plant it, water it (hold-to-row), sleep night after night (watering each morning) until the crop
// is ripe, harvest the row, walk to the shipping bin along the farm (walls and fences in the way), ship everything —
// and the coins that arrive the next morning are exactly what the bin quoted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFarmWorld } from '../../js/sim/world.js';
import { tileCentre, tileAt, idx, GROUND } from '../../js/sim/farm.js';
import { count } from '../../js/sim/items.js';
import { data } from './helpers.mjs';

const DT = 0.05;
function rig(seed) {
  const w = createFarmWorld({ seed, data });
  w.join('p1', { name: 'Robin Ash' });
  let seq = 0;
  const tick = (mx = 0, mz = 0, act = false, held = false) => w.step(DT, [{ player: 'p1', seq: ++seq, mx, mz, act, held }]);
  const me = () => w.snapshot('p1').me;
  /** steer to a point with the stick only (no teleports): the sim's own walk check decides where the farmer ends up */
  function walkTo(x, z, near = 0.15, maxS = 120) {
    for (let k = 0; k < maxS / DT; k++) {
      const p = me().pos, dx = x - p[0], dz = z - p[2], d = Math.hypot(dx, dz);
      if (d < near) return true;
      const s = Math.min(1, d / (5 * DT));                           // ease in so the last step lands on the point
      tick(dx / d * Math.max(0.06, s), dz / d * Math.max(0.06, s));
    }
    return false;
  }
  /** walk a nav route (js/world/nav.js over the baked 2 m grid and roads) */
  function walkRoute(to) {
    const p = me().pos, path = w.ground.nav().path([p[0], p[2]], to);
    assert.ok(path, `a route to ${to}`);
    for (const q of path.slice(1)) assert.ok(walkTo(q[0], q[1], 0.6), `reached ${q.map(v => v.toFixed(1))} from ${me().pos.map(v => v.toFixed(1))}`);
    return walkTo(to[0], to[1], 0.3);
  }
  /** stand west of the row's first tile facing east, then hold the button until the row stops (or `ticks` pass) */
  function holdRow(i, j, ticks = 200) {
    const c = tileCentre(w.farm, i - 1, j);
    assert.ok(walkTo(c[0] - 0.2, c[2]), 'reached the row start');
    tick(1, 0);                                                      // face east
    const label = me().act.label;
    for (let k = 0; k < ticks; k++) tick(0, 0, true, true);
    tick(0, 0, false, false);
    return label;
  }
  const sleepToMorning = () => {
    let k = 0; while (w.save.clock.minute < 18 * 60 && k++ < 3000) w.step(5, []);
    const r = w.apply('p1', { type: 'ui', op: 'sleep' });
    assert.equal(r.ok, true, r.why);
    assert.equal(w.dayOver(), true);
    return w.endDay();
  };
  return { w, tick, me, walkTo, walkRoute, holdRow, sleepToMorning };
}

test('a full day loop: till, plant, water a row by holding, sleep until ripe, harvest, ship, paid what the bin quoted', () => {
  const R = rig(11), { w, me } = R, F = w.farm, L = F.layout;
  // a fresh row in the home field, just south of the tilled square (grass on day 1)
  const j = L.tilled[1] + L.tilled[3] + 2, i0 = L.tilled[0], N = 4;
  const tiles = Array.from({ length: N }, (_, k) => idx(F, i0 + k, j));
  for (const k of tiles) assert.equal(F.ground[k], GROUND.grass);

  // ---- till: hold the button, it hoes along the row; let go after N tiles
  assert.match(R.holdRow(i0, j, Math.round((N - 0.5) * 0.45 / DT)), /till|hoe/i);
  const tilled = tiles.filter(k => F.ground[k] === GROUND.tilled).length;
  assert.equal(tilled, N, `tilled ${tilled}`);

  // ---- plant the row (the context button picks the radish seeds), stops at the row end
  const seeds0 = count(me().bag, 'radish_seed');
  assert.match(R.holdRow(i0, j), /Plant Radish/);
  assert.equal(seeds0 - count(me().bag, 'radish_seed'), N, 'one seed a tile, stopped at the row end');
  for (const k of tiles) assert.ok(F.crop[k] > 0);

  // ---- water the row by holding; sleep; repeat each morning until ripe
  let nights = 0, label = '';
  for (; nights < 12; nights++) {
    label = R.holdRow(i0, j);
    if (/harvest|pick/i.test(label)) break;
    if (nights === 0) assert.match(label, /water/i);
    for (const k of tiles) assert.ok(F.watered[k] & 1, `tile ${k} watered on day ${nights + 1}`);
    R.sleepToMorning();
  }
  assert.ok(/harvest|pick/i.test(label), `ripe after ${nights} nights (${label})`);
  assert.ok(nights >= (data.crops.radish.days || 4), `${nights} nights for a ${data.crops.radish.days}-day radish`);
  const radishes = count(me().bag, 'radish');
  assert.ok(radishes >= N, `harvested ${radishes} radishes along the row`);
  for (const k of tiles) assert.equal(F.crop[k], 0, `harvested ${radishes}; crops ${tiles.map(q => F.crop[q] + "/" + F.growth[q])}`);

  // ---- walk to the shipping bin (round the farmhouse and its fences: the sim's walk check), open it, ship
  const bin = data.world.places.lark_hollow.spots.shipping_bin.at;
  const stand = w.ground.standAt(bin[0], bin[2] + 1.6);
  assert.ok(R.walkRoute(stand), `at the bin: ${me().pos}`);
  assert.ok(Math.hypot(me().pos[0] - bin[0], me().pos[2] - bin[2]) < 3);
  const open = w.apply('p1', { type: 'use', thing: 'bin', verb: 'open' });
  assert.equal(open.ok, true);
  const stacks = me().bag.filter(s => s?.item === 'radish');
  let view = null;
  for (const s of stacks) { const r = w.apply('p1', { type: 'ui', op: 'ship', item: 'radish', q: s.q, n: s.n }); assert.equal(r.ok, true, r.why); view = r.events[0].view; }
  assert.equal(count(me().bag, 'radish'), 0);
  const quoted = view.total;
  assert.ok(quoted >= N * data.crops.radish.sell * 0.5, `quoted ${quoted}`);
  w.apply('p1', { type: 'ui', op: 'close' });

  // ---- sleep: the bin is paid overnight, at the price it quoted
  const before = w.save.purse;
  const end = R.sleepToMorning();
  assert.equal(w.save.purse - before, quoted, 'paid what the bin quoted');
  const sum = end.summaries.p1;
  assert.ok(JSON.stringify(sum).includes(String(quoted)), 'the summary shows the same coins');
  assert.equal(w.save.clock.minute, 360, 'next morning, 06:00');
});
