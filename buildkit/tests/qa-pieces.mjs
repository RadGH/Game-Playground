// Build Kit: every piece × tier passes the Tabard mesh rules (avatar-3d/tabard/tests/qa-mesh.mjs): 0 flat / stacked /
// sliver / degenerate / broken edges / flipped / repeated faces. The pieces are code shapes (js/shapes.js), checked
// straight from the arrays the page draws — no export step in between.
//   node buildkit/tests/qa-pieces.mjs [<kind>…]        (exit 1 on any fault)
import { checkMesh, faultOf } from '../../avatar-3d/tabard/tests/qa-mesh.mjs';
import { shapeOf, KINDS, TIERS } from '../js/shapes.js';
import { fixtureShape, FIXTURES } from '../js/fixtures.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function qaPieces(kinds = null) {
  const out = {};
  const looks = [...KINDS.flatMap(kind => TIERS.map(tier => [kind, tier])), ...Object.keys(FIXTURES).map(kind => [kind, 'fixture'])];
  for (const [kind, tier] of looks) {
    if (kinds?.length && !kinds.includes(kind)) continue;
    {
      const { mesh, box } = tier === 'fixture' ? fixtureShape(kind) : shapeOf(kind, tier);
      // checked shrunk to 2 m across: the check's 1 cm grid fits (a 4 m sloped roof's triangles span 35 million grid
      // cells at full size) and its tolerances only get stricter (as Dungeon Kit's cave mouth)
      const span = Math.max(box[3] - box[0], box[4] - box[1], box[5] - box[2]);
      const pos = Float64Array.from(mesh.pos, v => (span > 2 ? v * 2 / span : v));
      let r; try { r = checkMesh({ pos, uv: Float64Array.from(mesh.uv), tri: mesh.idx, node: [] }, 512); } catch (e) { r = { error: String(e.message || e) }; }
      out[kind + ' · ' + tier] = { triangles: mesh.idx.length / 3, faults: faultOf(r), open: r.open };
    }
  }
  return out;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = qaPieces(process.argv.slice(2));
  let bad = 0, tris = 0;
  for (const [id, r] of Object.entries(res)) { const f = Object.keys(r.faults).length; if (f) bad++; tris += r.triangles; console.log(`${f ? 'FAULT' : 'ok   '} ${id.padEnd(24)} ${String(r.triangles).padStart(5)} tris  open ${r.open} ${f ? JSON.stringify(r.faults) : ''}`); }
  console.log(`${Object.keys(res).length} piece looks, ${bad} with faults, ${tris} triangles in all`);
  process.exit(bad ? 1 : 0);
}
