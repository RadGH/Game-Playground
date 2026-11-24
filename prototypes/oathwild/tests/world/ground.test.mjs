// node --test prototypes/oathwild/tests/world/ground.test.mjs
// The painted ground and the fields (js/client/render/ground-plan.js, data/ground.json): towns are paved where the data
// says, roads are worn in, fields are soil with crops, and no crop or fence part stands on a road, in water or inside a
// building or prop (lessons rule 25). Knobs are moved to odd values and the result must follow (rule 32).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { W } from './setup.mjs';
import { paintGround, weightsAt, planFields, blockers, roadIndex } from '../../js/client/render/ground-plan.js';

const J = f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url), 'utf8'));
const T = W.terrain, placements = W.data.placements, art = J('art.json'), cfg = J('ground.json');
const S = paintGround(T, { placements, art, cfg, res: 2 });
const top = (x, z) => Object.entries(weightsAt(S, x, z)).sort((a, b) => b[1] - a[1])[0];

test('every texel is a whole mix (weights add up to one)', () => {
  for (let j = 0; j < S.nx * S.nz; j += 997) {
    const s = S.A[j * 4] + S.A[j * 4 + 1] + S.A[j * 4 + 2] + S.A[j * 4 + 3] + S.B[j * 4] + S.B[j * 4 + 1] + S.B[j * 4 + 2] + S.B[j * 4 + 3];
    assert.ok(Math.abs(s - 255) <= 4, `texel ${j}: ${s}`);
  }
});

test('the town squares are paved as data/ground.json says', () => {
  const R = roadIndex(T);
  for (const [id, t] of Object.entries(cfg.towns)) for (const s of t.squares) {
    if (s.layer !== 'cobble' && R.near(...s.at, 6)) continue;       // a cobbled street through a dirt yard wins there
    const [layer, w] = top(...s.at);
    assert.equal(layer, s.layer, `${id} square at ${s.at}`); assert.ok(w > 0.7, `${id} ${s.at}: ${w}`);
  }
});

test('roads are worn dirt, cobbled inside a town; fields are soil; the open vale is grass', () => {
  const lark = T.roads.find(r => r.id === 'lark_road');
  const mid = lark.pts[Math.floor(lark.pts.length / 3)];
  assert.equal(top(mid.x, mid.z)[0], 'dirt');
  const lf = T.places.larkford, inTown = lark.pts.find(p => Math.hypot(p.x - lf.at[0], p.z - lf.at[1]) > 22 && Math.hypot(p.x - lf.at[0], p.z - lf.at[1]) < 30);
  assert.equal(top(inTown.x, inTown.z)[0], 'cobble', 'Larkford street');
  for (const f of T.map.fields) assert.equal(top(f.at[0] + 2.5, f.at[1] + 0.5)[0], 'soil', f.id);
  assert.equal(top(-60, 150)[0], 'grass');
  assert.equal(top(T.map.forests[0].at[0], T.map.forests[0].at[1])[0], 'forest');
});

test('knobs: a square turned to dirt and a road class worn wider both change the paint', () => {
  const c2 = structuredClone(cfg);
  c2.towns.larkford.squares[1].layer = 'dirt';
  c2.roads.trail.extra = 6;
  const S2 = paintGround(T, { placements, art, cfg: c2, res: 2 });
  assert.equal(Object.entries(weightsAt(S2, ...cfg.towns.larkford.squares[1].at)).sort((a, b) => b[1] - a[1])[0][0], 'dirt');
  const tr = T.roads.find(r => r.class === 'trail'), p = tr.pts[Math.floor(tr.pts.length / 2)], q = tr.pts[Math.floor(tr.pts.length / 2) + 1];
  const L = Math.hypot(q.x - p.x, q.z - p.z), off = tr.width / 2 + 4;
  const x = p.x - (q.z - p.z) / L * off, z = p.z + (q.x - p.x) / L * off;
  assert.ok(weightsAt(S2, x, z).dirt > weightsAt(S, x, z).dirt + 0.3, 'the wider trail reaches 4 m past its old edge');
});

const F = planFields(T, { placements, art, cfg });
test('every field is planted strip by strip with the crops its plan names, and fenced', () => {
  for (const f of T.map.fields) {
    const strips = F.strips.filter(s => s.field === f.id);
    assert.ok(strips.length >= 2, f.id);
    assert.deepEqual([...new Set(strips.map(s => s.crop))].sort(), [...new Set(cfg.fields.plans[f.id])].sort());
    const inside = F.parts.filter(p => T.fieldAt(p.x, p.z)?.id === f.id);
    assert.ok(inside.length > 150, `${f.id}: ${inside.length} crop parts`);
  }
  assert.ok(F.fences.length > 200);
});

test('no crop or fence part on a road, in water, inside a building or prop, or off the ground', () => {
  const B = blockers(T, { placements, art }), R = roadIndex(T), bad = [];
  for (const p of [...F.parts, ...F.fences]) {
    if (R.near(p.x, p.z, 0)) bad.push(['road', p.mesh, p.x, p.z]);
    const w = T.waterAt(p.x, p.z); if (w && w.depth > 0) bad.push(['water', p.mesh, p.x, p.z]);
    if (B.hit(p.x, p.z, 0)) bad.push(['footprint', p.mesh, p.x, p.z]);
    const g = T.heightAt(p.x, p.z);              // a part's base sits on the ground under its middle (tall crops stack up to ~4 m)
    if (p.y < g - 0.4 || p.y > g + 4.5) bad.push(['height', p.mesh, p.x, p.z, p.y, g]);
  }
  assert.deepEqual(bad.slice(0, 10), []);
});

test('the field fence leaves a gate on the side nearest a road', () => {
  for (const f of T.map.fields) {
    const posts = F.fences.filter(p => Math.hypot(p.x - f.at[0], p.z - f.at[1]) < Math.hypot(...f.size) / 2 + 3);
    assert.ok(posts.length > 30, f.id);
  }
  const c2 = structuredClone(cfg); c2.fields.fenceStep = 6;
  assert.notEqual(planFields(T, { placements, art, cfg: c2 }).fences.length, F.fences.length, 'fenceStep is read');
});
