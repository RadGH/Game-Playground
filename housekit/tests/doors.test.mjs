// House Kit — front doors fill their openings (2026-12-29, Far Wilds report 343: "This door is missing a door frame, the
// door is floating"). The inn's wide doorway was a piece the kit never loaded, so the whole wall round the door leaf was
// left out. Checked for every landmark, every one-storey type, every style and every settlement preset:
//   • every wall piece a building asks for is one the kit loads (js/pieces.js) and exists on disk;
//   • the opening in the front door's piece, measured on the model itself, is covered by the door leaf: no gap at a side
//     or over it wider than 2 cm, and the frame's posts stand at the opening's edge.
//   node --test housekit/tests/doors.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { piecesOf } from '../js/pieces.js';
import { describeHouse } from '../js/describe.js';
import { planSettlement } from '../js/settlement.js';

const json = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const S = json('styles.json'), PRE = json('settlements.json'), want = piecesOf(S), C = S.cell;
const file = id => new URL(`../../assets/kenney/fantasy-town/${id}.glb`, import.meta.url);

/** A piece's triangles seen from its front ([[z, y] × 3]). */
function faces(id) {
  const b = readFileSync(file(id)), jl = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + jl)), bin = b.subarray(28 + jl), out = [];
  const read = i => {
    const a = J.accessors[i], v = J.bufferViews[a.bufferView], n = a.type === 'SCALAR' ? 1 : +a.type[3], sz = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType], st = v.byteStride || n * sz, o = (v.byteOffset || 0) + (a.byteOffset || 0), r = [];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) { const q = o + k * st + c * sz; r.push(a.componentType === 5126 ? bin.readFloatLE(q) : sz === 4 ? bin.readUInt32LE(q) : sz === 2 ? bin.readUInt16LE(q) : bin[q]); }
    return r;
  };
  const walk = (k, off) => {
    const N = J.nodes[k], t = (N.translation || [0, 0, 0]).map((v, i) => v + off[i]);
    if (N.mesh != null) for (const p of J.meshes[N.mesh].primitives) { const P = read(p.attributes.POSITION), I = read(p.indices); for (let i = 0; i < I.length; i += 3) out.push([0, 1, 2].map(q => [P[I[i + q] * 3 + 2] + t[2], P[I[i + q] * 3 + 1] + t[1]])); }
    for (const c of N.children || []) walk(c, t);
  };
  for (const n of J.scenes[J.scene || 0].nodes) walk(n, [0, 0, 0]);
  return out;
}
const covered = (T, z, y) => T.some(([a, b, c]) => { const s = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (z - p[0]), d = [s(a, b), s(b, c), s(c, a)]; return d.every(v => v > 1e-9) || d.every(v => v < -1e-9); });
const cache = new Map();
/** The see-through part of a piece: [[z, y] …] sampled every 1 / 100 of a cell. */
const holes = id => { if (!cache.has(id)) { const T = faces(id), H = []; for (let y = 0.0051; y < 1; y += 0.01) for (let z = -0.4949; z < 0.5; z += 0.01) if (!covered(T, z, y)) H.push([z, y]); cache.set(id, H); } return cache.get(id); };

const kitParts = h => h.parts.filter(p => p.s === 'kit');
function checkHouse(h, name) {
  for (const p of kitParts(h)) assert.ok(want.has(p.kit + ':' + p.id), `${name}: the kit never loads ${p.kit}:${p.id}, so its wall would be a hole`);
  // the front door's cell: the ground-floor front piece at the door
  const H = h.house, fronts = h.parts.filter(p => p.tag === 'front wall' && Math.abs(p.p[1] - H.floorY) < 0.01 && /door/.test(p.id));
  let open = 0;
  for (const f of fronts) {
    const x = f.p[0], hole = holes(f.id);
    if (!hole.some(([, y]) => y < 0.2)) continue;                                   // the plain door pieces carry their own leaf (the wooden one with an arched light in it)
    const leaf = h.parts.find(p => p.tag === 'double door' && Math.abs(p.p[0] - x) < 0.3);
    assert.ok(leaf, `${name}: ${f.id} is an open doorway with no door in it`);
    for (const [z, y] of hole) {
      const wx = x + z * f.sc[2], wy = H.floorY + y * f.sc[1];
      const gx = Math.abs(wx - leaf.p[0]) - leaf.w / 2, gy = Math.max(wy - (leaf.p[1] + leaf.h / 2), leaf.p[1] - leaf.h / 2 - wy);
      if (gx > 0.02 || (gy > 0.02 && y > 0.05)) open++;
    }
    assert.equal(open, 0, `${name}: ${open} spots of ${f.id}'s opening are not covered by the door`);
    const posts = h.parts.filter(p => p.tag === 'door frame' && p.h > 1), half = Math.max(...hole.map(([z]) => Math.abs(z))) * f.sc[2];
    for (const p of posts) assert.ok(Math.abs(p.p[0] - x) - p.w / 2 < half + 0.02, `${name}: the frame's posts leave the opening's edge bare`);
  }
  return fronts.length;
}

test('every piece the kit loads exists, wide doorways too', () => {
  for (const k of want) if (k.startsWith('town:')) assert.ok(existsSync(file(k.slice(5))), k);
  for (const f of Object.values(S.families)) if (f.wideDoor) assert.ok(want.has('town:' + f.wideDoor), f.wideDoor);
});

test('landmarks and house types in every style: the front door fills its opening', () => {
  let doors = 0, n = 0;
  const styles = Object.keys(S.styles).filter(k => !k.startsWith('_') && S.families[S.styles[k].family]?.ground);
  const list = [...Object.keys(S.landmarks).filter(k => !k.startsWith('_')).map(kind => ({ kind })), ...Object.keys(S.types).filter(k => !k.startsWith('_')).map(type => ({ type })), {}];
  for (const o of list) for (const style of [null, ...styles]) for (const seed of [1, 2, 3, 4]) {
    const land = o.kind ? S.landmarks[o.kind] : null, cells = land?.cells || [3, 2];
    const rec = { ...o, ...(style ? { style } : {}), id: 'h', seed: seed * 977, at: [0, 0], facing: 0, cells, w: cells[0] * C, d: cells[1] * C, storeys: land?.storeys || S.types[o.type]?.storeys || 2, door: { cell: seed % cells[0] }, floorY: 0.3, baseY: 0 }, h = { house: rec, ...describeHouse(rec, S, {}) };
    doors += checkHouse(h, `${o.kind || o.type || 'house'} ${style || 'own style'} seed ${seed}`); n++;
  }
  assert.ok(n > 500 && doors > 400, `${n} houses, ${doors} doors`);
});

test('every settlement preset at every tier: no wall piece left out, every door fills its opening', () => {
  for (const id of Object.keys(PRE.presets)) for (let tier = 1; tier <= (PRE.presets[id].tiers || 1); tier++) for (const quality of ['low', 'medium']) {
    const P = planSettlement(id, S, PRE, { seed: 7, groundAt: () => 0, tier, quality });
    for (const h of P.layout.houses) checkHouse(h, `${id} tier ${tier} ${quality} ${h.house.id}`);
    for (const p of P.layout.world) if (p.s === 'kit') assert.ok(want.has(p.kit + ':' + p.id), `${id}: ${p.kit}:${p.id}`);
  }
});
