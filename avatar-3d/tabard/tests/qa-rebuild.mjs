// Tabard QA (P3d, 2026-12-04): a REBUILD of a prop must come out as clean as its committed file. The committed boot
// cuffs with a strap were clean, but building them again (tb_prop.py with CLEAN) gave stacked faces: the strap sank a
// fixed 3.5 mm into a cuff shaft whose wall is only 3.5-5.5 mm thick there, so its inside lay on the cuff's inner wall,
// and the flat buckle's corners met the curved strap — tb_relayout's butt-joint pass then shoved cuff faces about. This
// rebuilds props from data/props.json (tb_relayout.py --dry: build + clean + unfold, no bake) into build/qa_rebuild/ and
// counts the mesh faults with tests/qa-mesh.mjs — the same rules as the committed files (no flat / stacked / sliver /
// degenerate / broken / flipped / repeated faces).
//   node avatar-3d/tabard/tests/qa-rebuild.mjs [ids…]   default: every prop built with a strap (boot cuffs, bracers) —
//                                                       the shapes whose rebuild broke; REBUILD_JSON=<file> writes the result
// Blender runs through tools/env.sh (the machine-wide heavy-job lock).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkProp, faultOf, fault } from './qa-mesh.mjs';

const T = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROPS = JSON.parse(fs.readFileSync(path.join(T, 'data/props.json'), 'utf8')).props;
const fwd = p => p.replace(/\\/g, '/');
let ids = process.argv.slice(2);
if (!ids.length) ids = Object.keys(PROPS).filter(id => !PROPS[id].reskinOf && (PROPS[id].build?.parts || []).includes('strap'));
const out = path.join(T, 'build/qa_rebuild');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
// one Blender run per prop, as tools/bake-props.sh does, all under ONE take of the machine-wide heavy lock
// (tools/browser-guard.cjs run: 17 separate takes queued behind other helpers' jobs for an hour)
const GUARD = fwd(path.resolve(T, '../../tools/browser-guard.cjs'));
const loop = `for p in ${ids.join(' ')}; do "$TB_BLENDER_EXE" -t 4 -b --python "${fwd(T)}/tools/blender/tb_relayout.py" -- --dry="${fwd(out)}" $p 2>&1 | grep -E "Error|Traceback"; done; true`;
const sh = `. "${fwd(T)}/tools/env.sh" && export TB_BLENDER_EXE && node "${GUARD}" run -- bash -c '${loop.replace(/'/g, "'\''")}'`;
const r = spawnSync('bash', ['-c', sh], { encoding: 'utf8', maxBuffer: 1 << 26 });
if (r.status !== 0) console.error((r.stderr || '').slice(-2000));
const rows = {}, bad = [];
for (const id of ids) {
  const f = path.join(out, id + '.glb');
  let res; try { res = checkProp(id, f); } catch (e) { res = { error: String(e.message || e) }; }
  rows[id] = faultOf(res); if (fault(res)) bad.push(id);
  console.log(`${id.padEnd(28)} ${fault(res) ? 'FAULT ' + JSON.stringify(rows[id]) : 'clean'}`);
}
const rep = { ok: !bad.length, ids, bad, faults: Object.fromEntries(bad.map(id => [id, rows[id]])) };
if (process.env.REBUILD_JSON) fs.writeFileSync(process.env.REBUILD_JSON, JSON.stringify(rep, null, 1));
console.log(`rebuildClean ${rep.ok ? 'OK' : 'FAIL'}: ${ids.length - bad.length}/${ids.length} rebuilt clean`);
process.exit(rep.ok ? 0 : 1);
