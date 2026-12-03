// Rig report for a downloaded GLB (reads the glTF JSON chunk as data only — nothing in the file is run):
//   node faunakit/tools/glb-report.mjs <file.glb> …   → bones, skins, clips (+ length), triangles, pictures, materials
import { readFileSync } from 'node:fs';
for (const f of process.argv.slice(2)) {
  const b = readFileSync(f);
  if (b.readUInt32LE(0) !== 0x46546c67) { console.log(f, 'not a GLB'); continue; }
  const len = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + len).toString('utf8'));
  const joints = new Set((j.skins || []).flatMap(s => s.joints));
  let tris = 0;
  for (const m of j.meshes || []) for (const p of m.primitives) { const a = p.indices != null ? j.accessors[p.indices].count : j.accessors[p.attributes.POSITION].count; tris += a / 3; }
  const clips = (j.animations || []).map(a => { let t = 0; for (const s of a.samplers) { const mx = j.accessors[s.input].max; if (mx) t = Math.max(t, mx[0]); } return `${a.name} ${t.toFixed(2)}s`; });
  const bones = [...joints].map(i => j.nodes[i].name);
  console.log(JSON.stringify({ file: f.split(/[\/]/).slice(-2).join('/'), bones: bones.length, boneNames: bones.join(' '), skins: (j.skins || []).length, triangles: Math.round(tris), images: (j.images || []).length, materials: (j.materials || []).map(m => m.name + (m.pbrMetallicRoughness?.baseColorTexture ? '(tex)' : '')).join(', '), clips }, null, 0));
}
