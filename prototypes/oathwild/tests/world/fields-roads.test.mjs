// No farm field on a road (owner #125, #179 and #255 — the same report three times: "I keep reporting it and nothing
// is done"). Every map field, its fence, its crops and the town's yard gardens keep clear of every road; checked over the
// whole field area (not a few spots), so a field moved or grown in data/map.json cannot slide onto a road unseen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { W } from './setup.mjs';
import { planFields } from '../../js/client/render/ground-plan.js';

const T = W.terrain, P = W.town;
const CLEAR = 2.5;                         // metres from a road's edge to a field's edge
const segD = (x, z, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2)); return Math.hypot(x - a.x - dx * t, z - a.z - dz * t); };
const roadGap = (x, z) => { let best = Infinity, id = null; for (const r of T.roads) for (let q = 0; q < r.pts.length - 1; q++) { const d = segD(x, z, r.pts[q], r.pts[q + 1]) - r.width / 2; if (d < best) { best = d; id = r.id; } } return { d: best, id }; };

/** The first spot of field `f` closer than CLEAR to a road (a 2 % grid over the whole rectangle), or null. */
function overRoad(f) {
  const a = f.angle || 0;
  for (let i = -0.5; i <= 0.5001; i += 0.02) for (let j = -0.5; j <= 0.5001; j += 0.02) {
    const lx = i * f.size[0], lz = j * f.size[1];
    const x = f.at[0] + lx * Math.cos(a) - lz * Math.sin(a), z = f.at[1] + lx * Math.sin(a) + lz * Math.cos(a);
    const g = roadGap(x, z);
    if (g.d < CLEAR) return `${f.id} at ${x.toFixed(0)},${z.toFixed(0)}: ${g.d.toFixed(1)} m from ${g.id}`;
  }
  return null;
}

test('every field stands at least 2.5 m clear of every road, all over its area (#255)', () => {
  assert.deepEqual(T.map.fields.map(overRoad).filter(Boolean), []);
  // the check itself catches the fields as they were before the fix (2-3 m onto a road)
  const was = [{ id: 'west_fields', at: [-342, -38], size: [70, 50], angle: 0.1 }, { id: 'south_fields', at: [-330, 42], size: [60, 60], angle: -0.05 }, { id: 'north_fields', at: [-318, -112], size: [50, 40], angle: -0.2 }];
  for (const f of was) assert.ok(overRoad(f), `the old ${f.id} is caught`);
});

test('no field fence run, crop or yard garden stands on a road (#255)', () => {
  const bad = [];
  for (const fe of P.fences.filter(r => r.farm)) for (let t = 0; t <= 1; t += 0.25) {
    const x = fe.a[0] + (fe.b[0] - fe.a[0]) * t, z = fe.a[1] + (fe.b[1] - fe.a[1]) * t;
    if (roadGap(x, z).d < 0.5) bad.push(`fence of ${fe.farm} at ${x.toFixed(0)},${z.toFixed(0)}`);
  }
  for (const p of P.props.filter(q => q.kind === 'garden' || q.kind === 'planter')) if (roadGap(...p.at).d < 0.5) bad.push(`${p.kind} at ${p.at}`);
  const J = f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url), 'utf8'));
  const crops = planFields(T, { placements: W.data.placements, art: J('art.json'), cfg: J('ground.json') });
  const parts = crops.parts || crops;
  for (const p of (Array.isArray(parts) ? parts : [])) if (p.x != null && roadGap(p.x, p.z).d < 0) bad.push(`crop at ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
  assert.deepEqual(bad.slice(0, 10), []);
});
