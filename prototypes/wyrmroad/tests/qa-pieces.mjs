// Wyrmroad R6b: the street's painted pieces (models/street-pieces.glb — the wyrm's plates, the bells; tools/blender/
// wr_pieces.py) pass the Tabard mesh rules, as the Dungeon Kit's pieces do (dungeonkit/tests/qa-props.mjs): 0 flat /
// stacked / sliver / degenerate / broken edges / flipped / repeated faces, per piece.
//   node prototypes/wyrmroad/tests/qa-pieces.mjs        (exit 1 on any fault)
import { loadGlb, checkMesh, faultOf } from '../../../avatar-3d/tabard/tests/qa-mesh.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'models', 'street-pieces.glb');
const M = loadGlb(FILE);
let bad = 0, n = 0;
for (const name of [...new Set(M.node)]) {
  const keep = [];
  for (let t = 0; t < M.node.length; t++) if (M.node[t] === name) keep.push(t);
  const tri = new Uint32Array(keep.length * 3);
  keep.forEach((t, i) => { for (let k = 0; k < 3; k++) tri[i * 3 + k] = M.tri[t * 3 + k]; });
  // a piece over 4 m is checked shrunk to 4 m (qa-mesh's 1 cm grid; its tolerances get stricter, not looser)
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const t of keep) for (let k = 0; k < 3; k++) { const v = M.tri[t * 3 + k]; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], M.pos[v * 3 + a]); hi[a] = Math.max(hi[a], M.pos[v * 3 + a]); } }
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), pos = span > 4 ? M.pos.map(v => v * 4 / span) : M.pos;
  let r; try { r = checkMesh({ ...M, pos, tri, node: keep.map(() => name) }, 512); } catch (e) { r = { error: String(e.message || e) }; }
  const f = faultOf(r), k = Object.keys(f).length; n++; if (k) bad++;
  console.log(`${k ? 'FAULT' : 'ok   '} ${name.padEnd(18)} ${String(keep.length).padStart(5)} tris ${k ? JSON.stringify(f) : ''}`);
}
console.log(`${n} pieces, ${bad} with faults`);
process.exit(bad ? 1 : 0);
