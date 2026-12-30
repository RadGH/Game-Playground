// Girderfall R5 — a quick check of Act 2's sites straight from tools/act2.mjs (before they go into levels.json): every
// building's parts reach the ground through joints, and every site stands when left alone with every part awake (the
// same test as tests/jobs-suite.mjs). Prints parts / joints / panes and what broke.
//   node prototypes/girderfall/tools/check-act2.mjs [id ...]
import { JOBS2 } from './act2.mjs';
import { expandBuilding, floating, partBox } from '../js/rules/blueprint.js';
import { VEHICLES } from '../js/rules/vehicles.js';
import { newSim, run, siteOf } from '../tests/helpers.mjs';
import { judge } from '../js/rules/goals.js';
const only = process.argv.slice(2);
let bad = 0;
for (const job of JOBS2.filter(j => !only.length || only.includes(j.id))) {
  const notes = []; let parts = 0, joints = 0, panes = 0;
  for (const def of job.site.buildings) { const b = expandBuilding(def), f = floating(b); parts += b.parts.length; joints += b.joints.length; panes += b.panes.length; if (f.length && !def.rests) notes.push(`${def.id}: ${f.length} parts float (${[...new Set(f.map(i => b.parts[i].tag))].join(', ')})`); }
  // parts of different buildings (or a machine) that sit inside each other push apart at the first step
  const all = job.site.buildings.map(def => ({ id: def.id, boxes: expandBuilding(def).parts.map(partBox) }));
  for (const v of job.site.vehicles || []) { const D = VEHICLES[v.kind], r = Math.hypot(D.size[0], D.size[2]) / 2 + 0.3; all.push({ id: v.id, boxes: [{ min: [v.at[0] - r, 0, v.at[1] - r], max: [v.at[0] + r, D.size[1], v.at[1] + r] }] }); }
  for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) { let n = 0; for (const A of all[a].boxes) for (const B of all[b].boxes) if ([0, 1, 2].every(d => Math.min(A.max[d], B.max[d]) - Math.max(A.min[d], B.min[d]) > 0.05)) n++; if (n) notes.push(`${all[a].id} and ${all[b].id} overlap (${n})`); }
  const sim = await newSim(); sim.load(siteOf({ ...job, budget: 1e6, par: [1, 1] })); sim.drain(); run(sim, 2);
  const asleep = sim.counts.awake;
  for (const pc of sim.state.pieces.values()) if (pc.kind === 'part') sim.wake(pc.id);
  const was = [...sim.state.joints];
  run(sim, 7);
  const lost = {}; for (const j of was) if (!sim.state.joints.has(j) || j.state === 'plastic') { const k = `${j.a.bid}:${j.a.tag}|${j.b ? j.b.tag : 'ground'}@${Math.round(j.a.home?.[1] ?? 0)}${j.state === 'plastic' ? ' bent' : ''}`; lost[k] = (lost[k] || 0) + 1; }
  const c = sim.counts, st = sim.stats(), v = judge(job, st), zones = new Set((job.site.zones || []).map(z => z.id));
  if (asleep) notes.push(`${asleep} awake after 2 s`);
  if (c.breaks || c.bends > 2) notes.push(`${c.breaks} joints broke [${Object.entries(lost).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${k} x${n}`).join(', ')}]`); if (c.fractures) notes.push(`${c.fractures} fractures`); if (c.shatters) notes.push(`${c.shatters} panes`); if (c.bends > 2) notes.push(`${c.bends} bends`);
  for (const [id, s] of Object.entries(st)) if (!zones.has(id) && s.standing <= 0.99) notes.push(`${id} ${Math.round(s.standing * 100)}% standing`);
  if (v.won || v.lost) notes.push(`idle ${v.won ? 'wins' : 'loses'}`);
  sim.destroy();
  if (notes.length) bad++;
  console.log(`${job.id.padEnd(15)} ${String(parts).padStart(4)} parts ${String(joints).padStart(5)} joints ${String(panes).padStart(4)} panes  ${notes.length ? 'FAIL ' + notes.join('; ') : 'ok'}`);
}
process.exit(bad ? 1 : 0);
