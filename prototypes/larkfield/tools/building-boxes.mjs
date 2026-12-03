// Larkfield — the farm buildings' walk colliders, written from the House Kit itself (lessons rule 22: what is drawn is what
// is walked). Each data/buildings.json building is drawn as a House Kit workyard or a single prop (data/world/pieces.json);
// this asks the kit for the collision boxes of exactly that piece, built at [0, 0] facing 0, and writes them to
// data/building-boxes.json as { kind: [{ kind, at: [x, z], w, d, yaw }] } in the piece's own metres. The sim
// (js/sim/world.js → ground.setBuildings) turns them to each building's place (js/sim/farm-places.js buildingPlace).
//
//   node prototypes/larkfield/tools/building-boxes.mjs          write the file
//   node prototypes/larkfield/tools/building-boxes.mjs --check  exit 1 when the file is not what the kit says now
// tests/world/building-boxes.test.mjs runs the same check.
import { readFileSync, writeFileSync } from 'node:fs';
import { describeLayout } from '../../../housekit/js/layout.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const r3 = v => Math.round(v * 1000) / 1000;

/** the boxes for every building with a House Kit piece (pure apart from reading the kit's styles) */
export function buildingBoxes() {
  const S = J('../../../housekit/data/styles.json'), B = J('../data/buildings.json'), P = J('../data/world/pieces.json');
  const out = { _doc: 'Written by tools/building-boxes.mjs from the House Kit (do not edit): each farm building\'s collision boxes, in its piece\'s own metres (at [0, 0], facing 0). js/sim/world.js turns them to the building\'s place (js/sim/farm-places.js) and hands them to the walk (players, townsfolk and vehicles stop at them).' };
  for (const id of Object.keys(B)) {
    if (id.startsWith('_')) continue;
    const look = P.buildings?.[id]; if (!look) continue;
    const desc = look.workyard ? { seed: 7, workyards: [{ kind: look.workyard, at: [0, 0], facing: 0, seed: 7 }] } : { seed: 7, props: [{ kind: look.prop, at: [0, 0], facing: 0 }] };
    const L = describeLayout(desc, S, { groundAt: () => 0 });
    out[id] = L.boxes.map(b => ({ kind: b.kind, at: [r3(b.at[0]), r3(b.at[1])], w: r3(b.w), d: r3(b.d), yaw: r3(b.yaw || 0) }));
  }
  return out;
}

const FILE = new URL('../data/building-boxes.json', import.meta.url);
export const fileText = obj => JSON.stringify(obj, null, 1).replace(/\{\n\s+"kind": ("[^"]*"),\n\s+"at": \[\n\s+([^,\n]+),\n\s+([^\n]+)\n\s+\],\n\s+"w": ([^,\n]+),\n\s+"d": ([^,\n]+),\n\s+"yaw": ([^\n]+)\n\s+\}/g, '{ "kind": $1, "at": [$2, $3], "w": $4, "d": $5, "yaw": $6 }') + '\n';

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const want = fileText(buildingBoxes());
  if (process.argv.includes('--check')) {
    let have = ''; try { have = readFileSync(FILE, 'utf8'); } catch { /* none yet */ }
    if (have !== want) { console.error('data/building-boxes.json is out of date: run tools/building-boxes.mjs'); process.exit(1); }
    console.log('building-boxes.json matches the House Kit');
  } else { writeFileSync(FILE, want); console.log('wrote data/building-boxes.json'); }
}
