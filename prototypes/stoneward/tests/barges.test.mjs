// Barges: a far dock's goods go home over water to a dock in town.
import test from 'node:test';
import assert from 'node:assert/strict';
import { townSim, M } from './helpers.mjs';

function shoreSpots(sim, t) {
  // land cells right beside water, with the water side noted, in rings out from the town
  const out = [];
  for (let r = 10; r < 400; r += 6) for (let k = 0; k < 64; k++) {
    const a = k / 64 * Math.PI * 2, x = Math.round(t.x + Math.cos(a) * r), y = Math.round(t.y + Math.sin(a) * r);
    const at = sim.cell(x, y); if (!at || at.c.mat[at.i] === M.id.water || !M.walk[at.c.ground[at.i]]) continue;
    for (const [ox, oy] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) { const w = sim.cell(x + ox, y + oy); if (w && w.c.mat[w.i] === M.id.water) { out.push({ x, y, r }); break; } }
  }
  return out;
}

test('a far dock ships its goods home by barge to a dock in town', () => {
  for (const seed of [7, 8, 9, 10, 11, 12]) {
    const { sim } = townSim({ seed });
    sim.settings = { rivals: 0, raids: 'off', monsters: 'off' };
    const t = sim.state.town.towns[0];
    const spots = shoreSpots(sim, t);
    const home = spots.find(s => s.r < 60), far = spots.filter(s => s.r > 160).pop();
    if (!home || !far) continue;
    const a = sim.town.addBuilding('dock', home.x - 3, home.y - 2, t.id, { instant: true });
    const b = sim.town.addBuilding('dock', far.x - 3, far.y - 2, t.id, { instant: true });
    b.store.iron_ore = 60;
    let route = null;
    for (let k = 0; k < sim.dayTicks * 2 && !(route && route.delivered > 0); k++) { sim.step(); route = sim.state.routes.list.find(r => r.from === b.id) || null; }
    if (!route || route.vehicle !== 'barge') continue;        // water did not join them on this seed
    assert.ok(route.delivered > 0, 'goods arrived by barge');
    assert.equal(route.to, a.id);
    return;
  }
  assert.fail('no seed had two docks on joined water');
});
