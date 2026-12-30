// Joints are found from upright bounding boxes, so a turned part can count as joined while it visibly hangs in the air
// (owner 2026-12-30: the hull's bilge bars, turned the wrong way). This measures the real gap between the two boxes of every
// joint with a turned part.   node tools/check-gaps.mjs [metres, 0.12] [job ids]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expandBuilding, gap } from '../js/rules/blueprint.js';
export { gap };
/** Turned parts of a building and how they really meet: joints over `limit`, parts whose every end hangs free. */
export function openJoints(def, limit = 0.12) {
  const b = expandBuilding(def), out = [], real = new Map();
  for (const j of b.joints) { if (j.b < 0) { real.set(j.a, 9); continue; } const p = b.parts[j.a], q = b.parts[j.b]; if (!p.rot && !q.rot) continue; const g = gap(p, q); for (const i of [j.a, j.b]) if (g <= limit) real.set(i, (real.get(i) || 0) + 1); if (g > limit) out.push({ a: p.tag, b: q.tag, gap: g, at: p.rot ? p.at : q.at }); }
  const loose = b.parts.map((p, i) => i).filter(i => b.parts[i].rot && b.joints.some(j => j.a === i || j.b === i) && !real.get(i));
  return { open: out, loose: loose.map(i => b.parts[i]) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const limit = Number(process.argv[2]) || 0.12, ids = process.argv.slice(3), book = JSON.parse(readFileSync(new URL('../data/levels.json', import.meta.url)));
  for (const s of [...book.jobs, ...(book.sandbox || []).map(x => ({ ...x, id: 'sandbox ' + x.id }))]) { if (ids.length && !ids.includes(s.id)) continue; for (const def of (s.site?.buildings || [])) { const { open, loose } = openJoints(def, limit), k = {}; for (const o of open) { const n = `${o.a}-${o.b}`; (k[n] ||= []).push(o.gap); } if (open.length) console.log(`${s.id} / ${def.id}:`, Object.entries(k).map(([n, g]) => `${n} x${g.length} ${Math.min(...g).toFixed(2)}-${Math.max(...g).toFixed(2)} m`).join(', '), loose.length ? `| touching nothing: ${loose.length} ${[...new Set(loose.map(p => p.tag))]}` : ''); } }
}
