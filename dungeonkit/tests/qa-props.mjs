// Dungeon Kit K4: the painted pieces pass the Tabard mesh rules (avatar-3d/tabard/WORKFLOW.md "Every new prop", qa-mesh):
// 0 flat / stacked / sliver / degenerate / broken edges / flipped / repeated faces, per piece.
//   node dungeonkit/tests/qa-props.mjs [<id>…]        (exit 1 on any fault)
// The pieces are built clean in Blender (tools/blender/dk_props.py: closed parts sunk into each other, UVs made per
// part at build time — the projection-paint relayout the Tabard gear needs does not apply: these are painted by
// material sheets, not by a projected painting).
import { loadGlb, checkMesh, faultOf } from '../../avatar-3d/tabard/tests/qa-mesh.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "models", process.env.DK_TRIAL ? "_trial.glb" : "props.glb");
export function qaPieces(ids = null) {
  const M = loadGlb(FILE), out = {};
  const nodes = [...new Set(M.node)];
  for (const name of nodes) {
    if (ids?.length && !ids.includes(name)) continue;
    const keep = [];
    for (let t = 0; t < M.node.length; t++) if (M.node[t] === name) keep.push(t);
    const tri = new Uint32Array(keep.length * 3);
    keep.forEach((t, i) => { tri[i * 3] = M.tri[t * 3]; tri[i * 3 + 1] = M.tri[t * 3 + 1]; tri[i * 3 + 2] = M.tri[t * 3 + 2]; });
    // a very big piece (the cave mouth, 10 m) is checked shrunk to 4 m: qa-mesh's 1 cm grid fits, and its 0.5 mm
    // tolerances get stricter, not looser
    let pos = M.pos, span = 0;
    { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const t of keep) for (let k = 0; k < 3; k++) { const v = M.tri[t * 3 + k]; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], M.pos[v * 3 + a]); hi[a] = Math.max(hi[a], M.pos[v * 3 + a]); } } span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); }
    if (span > 4) pos = M.pos.map(v => v * 4 / span);
    let r; try { r = checkMesh({ ...M, pos, tri, node: keep.map(() => name) }, 512); } catch (e) { r = { error: String(e.message || e) }; }
    out[name] = { triangles: keep.length, faults: faultOf(r) };
  }
  return out;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = qaPieces(process.argv.slice(2));
  let bad = 0;
  for (const [id, r] of Object.entries(res)) { const f = Object.keys(r.faults).length; if (f) bad++; console.log(`${f ? 'FAULT' : 'ok   '} ${id.padEnd(18)} ${String(r.triangles).padStart(5)} tris ${f ? JSON.stringify(r.faults) : ''}`); }
  console.log(`${Object.keys(res).length} pieces, ${bad} with faults`);
  process.exit(bad ? 1 : 0);
}
