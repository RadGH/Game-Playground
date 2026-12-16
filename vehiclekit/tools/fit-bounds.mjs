// Vehicle Kit (T6): a NEW model's footprint in data/contract.json from what Blender built (build/<id>.json "box"),
// rounded to the centimetre, and its dims from that. Frozen models (tests/kit.test.mjs FROZEN) are refused.
//   node vehiclekit/tools/fit-bounds.mjs <id…>      (after vk_build.py, before vk_views.py)
import { readFileSync, writeFileSync } from 'node:fs';
const KIT = new URL('..', import.meta.url);
const file = new URL('data/contract.json', KIT), C = JSON.parse(readFileSync(file, 'utf8'));
const frozen = readFileSync(new URL('tests/kit.test.mjs', KIT), 'utf8').match(/const FROZEN = (\{[^}]*\})/)[1];
const FROZEN = JSON.parse(frozen);
const r2 = x => Math.round(x * 100) / 100;
for (const id of process.argv.slice(2)) {
  if (FROZEN[id] || ['motorbike', 'bicycle_frontier', 'jeep_frontier', 'boxtruck_frontier'].includes(id)) { console.error(`${id}: frozen, not changed`); continue; }
  const B = JSON.parse(readFileSync(new URL(`build/${id}.json`, KIT), 'utf8')).box;
  const min = [r2(B.min[0]), 0, r2(B.min[2])], max = [r2(B.max[0]), r2(B.max[1]), r2(B.max[2])];
  C[id].bounds = { min, max };
  C[id].dims = { length: r2(max[2] - min[2]), width: r2(max[0] - min[0]), height: max[1] };
  console.log(id, JSON.stringify(C[id].bounds), JSON.stringify(C[id].dims));
}
writeFileSync(file, JSON.stringify(C, null, 1) + '\n');
