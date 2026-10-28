// M3 ground rules (§0.10): outcrops are limited and only the surface ones the scope has seen are known at the start;
// an outcrop's total IS its cells (drawn == measured); worked out means zero, for good.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../tools/lib-data.mjs';
import { createSim } from '../js/sim/index.js';
import { flat, paintOre, run, put } from './m3-helpers.js';

const data = loadData();

test('drawn == measured: an outcrop\'s total is the sum of its ore cells, and every one of them is inside the ring the ORE chart draws', () => {
  for (const seed of [3, 11, 29]) {
    const sim = createSim(data, { seed, size: 'small' });
    const { g, M } = sim.world;
    for (const o of sim.survey.outcrops) {
      const mats = sim.survey.matsOf[o.res];
      let units = 0, outside = 0;
      const R = Math.ceil(o.r * 1.5) + 1;
      for (let y = o.y - R; y <= o.y + R; y++) for (let x = o.x - R; x <= o.x + R; x++) {
        if (!g.inside(x, y)) continue;
        const c = g.cells[g.idx(x, y)];
        if (!mats.has(c & 255)) continue;
        units += ((c >>> 16) & 255) * data.resources.unitsPerAmt;
        if (Math.hypot(x + 0.5 - (o.x + 0.5), y + 0.5 - (o.y + 0.5)) > o.r * 1.5 + 1) outside++;
      }
      assert.equal(o.remaining, units, `seed ${seed} outcrop ${o.id} (${o.res})`);
      assert.equal(outside, 0, `seed ${seed} outcrop ${o.id}: ore cells outside the drawn ring`);
      assert.ok(units > 0 && units < 20000, `limited: ${units}`);
      void M;
    }
  }
});

test('only surface outcrops the scope has seen are known at the start, and no deposit is', () => {
  const sim = createSim(data, { seed: 17, size: 'small' });
  const { g } = sim.world;
  const known = sim.survey.known();
  assert.ok(known.outcrops.length >= 3, 'the HQ sees the outcrops near it');
  assert.equal(known.deposits.length, 0, 'deposits need a thumper');
  for (const o of sim.survey.outcrops) assert.equal(o.known, g.fog[g.qIdx(o.x, o.y)] !== 0, `outcrop ${o.id} known iff seen`);
  assert.ok(sim.survey.outcrops.some((o) => !o.known), 'most of the map is still unknown');
});

test('an outcrop worked by a camp falls to zero and stays there; its cells become scar; the camp says so', () => {
  const sim = flat({ stock: { timber: 100 } });
  const n = paintOre(sim, 300, 256, 3, 'ore_copper', 1);
  const o = sim.survey.outcrops[sim.survey.outcrops.length - 1];
  assert.equal(o.remaining, n * 8);
  const camp = put(sim, 'camp', 292, 256, { instant: true });
  camp.keep = { copper_ore: null }; // dig everything
  run(sim, 20000, () => camp.lamps.input === 'nothing left to dig in reach');
  run(sim, 200);
  assert.equal(o.remaining, 0);
  assert.equal(sim.produced.copper_ore, n * 8, 'exactly what was in the ground came out');
  const { g, M } = sim.world;
  let scars = 0;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (dx * dx + dy * dy <= 9) { const m = g.cells[g.idx(300 + dx, 256 + dy)] & 255; assert.notEqual(m, M.id.ore_copper); if (m === M.id.scar || m === M.id.grass) scars++; }
  assert.equal(scars, n, 'worked-out ground is scar (a few may already be greening over)');
  const ev = sim.drainEvents();
  assert.ok(ev.some((e) => e.e === 'depleted' && e.id === o.id), 'a depleted event for the outcrop');
  run(sim, 3000);
  assert.equal(o.remaining, 0, 'and it stays at zero');
  assert.equal(sim.produced.copper_ore, n * 8);
});

test('odd knob: unitsPerAmt 5 — a lump is 5 units and the outcrop total follows', () => {
  const sim = flat({ edit: (d) => { d.resources.unitsPerAmt = 5; } });
  const n = paintOre(sim, 300, 256, 2, 'ore_iron', 3);
  const o = sim.survey.outcrops[sim.survey.outcrops.length - 1];
  assert.equal(o.remaining, n * 3 * 5);
});
