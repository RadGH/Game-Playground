// No stray roads in Oathwild's towns (owner 2026-11-30, on the House Kit: "No stray roads. There should be a
// connection made."). Every road end inside a town meets another road, a market square, or leads to a place (a
// landmark, a cabin, the mill) — checked with the House Kit's roadIssues (housekit/js/roads.js), the same rule the kit's
// own planner keeps. Oathwild passes its own road graph (data/map.json roads), so this test is how it keeps the rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roadIssues } from '../../../../housekit/js/roads.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const map = J('../../data/map.json'), towns = J('../../data/towns.json'), placements = J('../../data/placements.json');

test('every road end in a town meets a road, a square or a place (no stray roads)', () => {
  const streets = map.roads.map(r => ({ id: r.id, pts: r.points, width: r.width }));
  const stops = [
    ...Object.entries(map.places).filter(([k, p]) => !k.startsWith('_') && p.at && p.kind !== 'town').map(([id, p]) => ({ id, at: p.at, r: Math.max(8, (p.flat || 0) + 2) })),
    ...(placements.buildings || []).map(b => ({ id: b.id || b.art, at: b.at, r: (b.footprint || 6) / 2 + 6 })),
  ];
  let checked = 0;
  for (const [id, def] of Object.entries(towns)) {
    const place = map.places[id];
    if (id.startsWith('_') || !place || place.kind !== 'town') continue;
    const R = (def.radius || place.radius) + 6;
    const squares = (place.pads || []).map((p, i) => ({ id: `${id}-pad${i}`, at: p.at, size: p.size, yaw: p.angle || 0 }));
    const issues = roadIssues({ streets, squares, stops, bridges: [], gates: [], exits: [] })
      .filter(x => x.what === 'stray end' && Math.hypot(x.at[0] - place.at[0], x.at[1] - place.at[1]) < R);
    assert.deepEqual(issues, [], `${id}: stray road ends ${JSON.stringify(issues)}`);
    checked++;
  }
  assert.ok(checked >= 4, `${checked} towns checked`);
});
