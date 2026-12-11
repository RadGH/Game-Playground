// No two faces of a scenery prop in one plane (owner report #294, 2026-12-10: "Tent and boxes here have z-fighting
// issue. Tent is on the entrance flap (it's also misaligned). Boxes are on the top."; lessons rule on House Kit faces
// never sharing a plane). For every kit prop (js/client/render/kit-props.js), every pair of upright boxes / gables
// turned a whole quarter: two faces pointing the same way in the same plane, overlapping, in different colours, would
// flicker against each other. (Faces back to back — two boxes touching — hide each other and are fine.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kitModel, KIT_IDS } from '../../js/client/render/kit-props.js';

const ROW = new Map(JSON.parse(readFileSync(new URL('../../data/art.json', import.meta.url), 'utf8')).scenery.map(a => [a.id, a]));

const EPS = 0.004, MIN = 0.02;   // same plane within 4 mm; an overlap of 2 cm or more counts
const quarter = a => { const q = a / (Math.PI / 2); return Math.abs(q - Math.round(q)) < 1e-3 ? ((Math.round(q) % 4) + 4) % 4 : -1; };
/** the faces of an upright box / gable as { axis, sign, at, rect:[a0,a1,b0,b1] } in the model frame */
function faces(p) {
  if ((p.mesh !== 'box' && p.mesh !== 'gable') || Math.abs(p.rx) > 1e-3 || Math.abs(p.rz) > 1e-3) return [];
  const q = quarter(p.yaw); if (q < 0) return [];
  const [hw, hd] = q % 2 ? [p.d / 2, p.w / 2] : [p.w / 2, p.d / 2];
  const x0 = p.x - hw, x1 = p.x + hw, z0 = p.z - hd, z1 = p.z + hd, y0 = p.y, y1 = p.y + p.h;
  const out = [
    { axis: 'y', sign: -1, at: y0, rect: [x0, x1, z0, z1] },
    { axis: 'x', sign: -1, at: x0, rect: [z0, z1, y0, p.mesh === 'gable' && q % 2 === 0 ? y0 + 0.001 : y1] },
    { axis: 'x', sign: 1, at: x1, rect: [z0, z1, y0, p.mesh === 'gable' && q % 2 === 0 ? y0 + 0.001 : y1] },
    { axis: 'z', sign: -1, at: z0, rect: [x0, x1, y0, p.mesh === 'gable' && q % 2 === 1 ? y0 + 0.001 : y1] },
    { axis: 'z', sign: 1, at: z1, rect: [x0, x1, y0, p.mesh === 'gable' && q % 2 === 1 ? y0 + 0.001 : y1] },
  ];
  if (p.mesh === 'box') out.push({ axis: 'y', sign: 1, at: y1, rect: [x0, x1, z0, z1] });
  return out;
}
const overlap = (a, b) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > MIN && Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > MIN;
const meet = (a, b) => [Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.min(a[3], b[3])];
const covers = (c, r) => c[0] <= r[0] + EPS && c[1] >= r[1] - EPS && c[2] <= r[2] + EPS && c[3] >= r[3] - EPS;
/** a third part lying flat against that plane (face to face) hides the shared patch: a lid on two posts */
const hidden = (F, a, r, skip) => F.some((fs, k) => !skip.includes(k) && fs.some(c => c.axis === a.axis && c.sign === -a.sign && Math.abs(c.at - a.at) <= EPS && covers(c.rect, r)));

test('#294: no kit prop has two faces in one plane (the tent\'s door and flap, the bedroll\'s pack lid)', () => {
  const bad = [];
  // the premade smithy and water mill are not placed since the towns became House Kit buildings (2026-11-29; their rows
  // stay for the kit-props gallery) — the House Kit's own faces are checked in housekit/
  const UNPLACED = new Set(['smithy', 'watermill']);
  for (const id of KIT_IDS.filter(x => !UNPLACED.has(x))) for (const seed of [1, 2]) {
    const m = kitModel(id, { seed, size: ROW.get(id)?.size }); if (!m) continue;   // (at the size the world places it)
    const F = m.parts.map(p => faces(p));
    for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
      if (m.parts[i].colour === m.parts[j].colour) continue;
      for (const a of F[i]) for (const b of F[j]) {
        if (a.axis !== b.axis || a.sign !== b.sign || Math.abs(a.at - b.at) > EPS) continue;
        if (a.axis === 'y' && a.sign === -1) continue;   // undersides: seen only from below the ground or under a sill — never in play
        if (overlap(a.rect, b.rect) && !hidden(F, a, meet(a.rect, b.rect), [i, j])) { bad.push(`${id}: parts ${i} (${m.parts[i].mesh}) and ${j} (${m.parts[j].mesh}) share a ${a.sign > 0 ? '+' : '-'}${a.axis} face at ${a.at.toFixed(3)}`); break; }
      }
    }
  }
  const unique = [...new Set(bad.map(s => s.replace(/parts \d+ \((\w+)\) and \d+ \((\w+)\)/, '$1 / $2')))];
  assert.deepEqual(unique, []);
});
