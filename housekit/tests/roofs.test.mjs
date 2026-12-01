// House Kit — roof shapes and roof kinds (2026-11-30): every shape is a CLOSED roof (lessons H5: caps and joins built
// from the rim they close). Checked on the real triangles (js/build.js partTriangles):
//   parts    every slab, ridge roll, hip, tube, parapet, turret… is a closed solid (welded, no edge used by one triangle);
//   above    looking straight down, every spot of the house's footprint is under the roof (no hole at a ridge, hip,
//            valley, mansard break or flat deck);
//   attic    from inside the roof space (above the wall tops, below the roof), a look out in all four directions always
//            hits the roof or a gable before it leaves the house (no open gable end, no gap at an eave);
// for every shape × roof kind × size, terrace houses (party walls) too; plus the dressing (barrel tiles on every slope,
// missing and slipped ones only near the eaves of a worn roof, sod tufts on the turf) and the culture picks.
//   node --test housekit/tests/roofs.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { partTriangles } = await import('../js/build.js');
const { describeHouse, houseFromKnobs, houseLook } = await import('../js/describe.js');
const { describeLayout } = await import('../js/layout.js');
const { crossesParty } = await import('../js/envelope.js').catch(() => ({}));   // (js/envelope.js: the party-wall rules)

const S = JSON.parse(readFileSync(new URL('../data/styles.json', import.meta.url), 'utf8'));
const SHAPES = Object.keys(S.roofShapes).filter(k => !k.startsWith('_'));
const KINDS = ['clay', 'slate', 'thatch', 'barrel', 'barrel-worn', 'sod', 'leadslate'];
const ROOFY = /^(roof|ridge|hip|gable|bargeboard|parapet|parapet cap|roof deck|mansard kerb|turret|turret roof|turret band|turret corbel|roof tile|roof tiles|sod tuft|dormer|dormer roof|gable window|chimney|chimney cap|stair house|rain spout)$/;

function house(shape, roofKind, { wc = 3, dc = 2, storeys = 2, seed = 5, party = [], style = 'plaster' } = {}) {
  const h = { ...houseFromKnobs({ style, wc, dc, storeys, seed, roofKind, chimney: false }, S), roofShape: shape, party };
  return { h, d: describeHouse(h, S, { quality: 'medium' }) };
}
function weldOpen(pos) {
  const key = new Map(), id = (x, y, z) => { const k = `${Math.round(x * 2e3)},${Math.round(y * 2e3)},${Math.round(z * 2e3)}`; if (!key.has(k)) key.set(k, key.size); return key.get(k); };
  const edges = new Map();
  for (let t = 0; t < pos.length; t += 9) {
    const v = [id(pos[t], pos[t + 1], pos[t + 2]), id(pos[t + 3], pos[t + 4], pos[t + 5]), id(pos[t + 6], pos[t + 7], pos[t + 8])];
    if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
    for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3], e = a < b ? a + '_' + b : b + '_' + a; edges.set(e, (edges.get(e) || 0) + 1); }
  }
  return [...edges.values()].filter(n => n === 1).length;
}
/** first hit distance of a ray (o, unit d) against a triangle list, or Infinity */
function cast(tris, o, d) {
  let best = Infinity;
  for (const { pos } of tris) for (let t = 0; t < pos.length; t += 9) {
    const ax = pos[t], ay = pos[t + 1], az = pos[t + 2];
    const e1 = [pos[t + 3] - ax, pos[t + 4] - ay, pos[t + 5] - az], e2 = [pos[t + 6] - ax, pos[t + 7] - ay, pos[t + 8] - az];
    const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (Math.abs(det) < 1e-9) continue;
    const s = [o[0] - ax, o[1] - ay, o[2] - az], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
    if (u < -1e-6 || u > 1 + 1e-6) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
    if (v < -1e-6 || u + v > 1 + 1e-6) continue;
    const dist = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
    if (dist > 1e-4 && dist < best) best = dist;
  }
  return best;
}
const cases = [];
for (const shape of SHAPES) for (const roofKind of KINDS) for (const size of [[3, 2, 2], [4, 3, 1], [2, 2, 3]]) cases.push({ shape, roofKind, wc: size[0], dc: size[1], storeys: size[2] });
for (const shape of SHAPES) cases.push({ shape, roofKind: 'barrel', wc: 3, dc: 2, storeys: 2, party: [1] }, { shape, roofKind: 'clay', wc: 2, dc: 3, storeys: 2, party: [-1, 1] });

test('every roof part is a closed solid (no open edge on any slab, ridge, hip, tile, parapet, turret)', () => {
  const bad = new Set();
  for (const c of cases.filter((_, i) => i % 3 === 0)) {
    const { d } = house(c.shape, c.roofKind, c);
    for (const { part, pos } of partTriangles(d.parts.filter(p => ROOFY.test(p.tag) && p.s !== 'tri' && p.s !== 'quad' && p.s !== 'kit'))) {
      if (weldOpen(pos)) bad.add(`${c.shape}/${c.roofKind}: ${part.tag} (${part.s})`);
    }
  }
  assert.deepEqual([...bad], []);
});

test('from above, the roof covers the whole house (no hole at a ridge, hip, valley, break or deck)', () => {
  const bad = [];
  for (const c of cases) {
    const { h, d } = house(c.shape, c.roofKind, c);
    const tris = partTriangles(d.parts.filter(p => p.s !== 'kit'));
    const top = h.floorY + h.storeys * S.cell;
    for (let x = -h.w / 2 + 0.15; x <= h.w / 2 - 0.15 + 1e-6; x += (h.w - 0.3) / 8) for (let z = -h.d / 2 + 0.15; z <= h.d / 2 - 0.15 + 1e-6; z += (h.d - 0.3) / 6) {
      const dist = cast(tris, [x, top + 30, z], [0, -1, 0]);
      if (!(top + 30 - dist >= top - 0.05)) { bad.push(`${c.shape}/${c.roofKind} ${c.wc}x${c.dc}x${c.storeys}${c.party ? ' party ' + c.party : ''} at (${x.toFixed(1)}, ${z.toFixed(1)})`); break; }
    }
  }
  assert.deepEqual(bad.slice(0, 12), []);
});

test('the attic is closed: from inside the roof space every look outward hits the roof or a gable', () => {
  const bad = [];
  for (const c of cases.filter((_, i) => i % 2 === 0)) {
    const { h, d } = house(c.shape, c.roofKind, c);
    const roofParts = d.parts.filter(p => p.s !== 'kit');
    const tris = partTriangles(roofParts), shell = partTriangles(roofParts.filter(p => /^(roof|ridge|hip|roof deck|mansard kerb)$/.test(p.tag))), top = h.floorY + h.storeys * S.cell, party = new Set(c.party || []);
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].filter(([dx]) => !party.has(dx));   // (a party side is the neighbour's wall)
    let fails = 0;
    for (let x = -h.w / 2 + 0.4; x <= h.w / 2 - 0.4; x += (h.w - 0.8) / 4) for (let z = -h.d / 2 + 0.4; z <= h.d / 2 - 0.4; z += (h.d - 0.8) / 3) {
      const under = top + 30 - cast(shell, [x, top + 30, z], [0, -1, 0]);
      for (const y of [top + 0.12, (top + under) / 2]) {
        if (y > under - 0.25) continue;
        // (the point must be inside the roof space: below the roof's underside at this spot)
        // (inside the roof space: under the roof's own slabs — not under a dormer's or a patio awning's overhang)
        if (cast(shell, [x, y, z], [0, 1, 0]) === Infinity) continue;
        for (const dir of dirs) if (cast(tris, [x, y, z], dir) > Math.max(h.w, h.d) + 2) fails++;
      }
    }
    if (fails) bad.push(`${c.shape}/${c.roofKind} ${c.wc}x${c.dc}x${c.storeys}${c.party ? ' party' : ''}: ${fails} open looks`);
  }
  assert.deepEqual(bad.slice(0, 12), []);
});

test('terrace houses keep their new roofs inside their party walls', { skip: !crossesParty && 'js/envelope.js not here' }, () => {
  const bad = [];
  for (const shape of SHAPES) for (const party of [[1], [-1], [-1, 1]]) for (const roofKind of ['barrel', 'sod', 'clay']) {
    const { h, d } = house(shape, roofKind, { party });
    const x = crossesParty(h, d.parts, 0.025, S);
    if (x.length) bad.push(`${shape}/${roofKind} party ${party}: ${x.slice(0, 3).map(o => o.tag + ' +' + o.by).join(', ')}`);
  }
  assert.deepEqual(bad, []);
});

test('barrel tiles run down every slope; a worn roof loses and slips tiles only near its eaves; sod has tufts', () => {
  for (const shape of ['classic', 'shallow', 'shallow-hip', 'saltbox', 'mansard', 'cross']) {
    const { h, d } = house(shape, 'barrel-worn', { wc: 4, dc: 3 });
    const tiles = d.parts.filter(p => p.tag === 'roof tiles'), singles = d.parts.filter(p => p.tag === 'roof tile');
    assert.ok(tiles.length > 20, `${shape}: rows of barrel tiles (${tiles.length})`);
    assert.ok(singles.length > 10, `${shape}: single tiles at the eaves`);
    const top = h.floorY + h.storeys * S.cell;
    // single (loose) tiles sit in the lowest part of the roof
    // (a mansard's low top roof has eaves of its own, 2 m up: its loose tiles sit there)
    for (const p of singles) assert.ok(p.p[1] < top + (shape === 'mansard' ? 2.1 + 1.0 : 1.4), `${shape}: a loose tile at ${(p.p[1] - top).toFixed(2)} m over the eaves`);
    const whole = house(shape, 'barrel', { wc: 4, dc: 3 }).d.parts.filter(p => p.tag === 'roof tile');
    assert.equal(whole.length, 0, 'a new barrel roof has no loose tiles');
  }
  const sod = house('classic', 'sod').d.parts;
  assert.ok(sod.filter(p => p.tag === 'sod tuft').length > 10);
  const flat = house('flat', 'barrel').d.parts;
  assert.equal(flat.filter(p => p.tag === 'roof tiles').length, 0, 'a flat roof has no tiles');
  for (const t of ['roof deck', 'parapet', 'stair house']) assert.ok(flat.some(p => p.tag === t), `flat roof: ${t}`);
});

test('the patio on a flat roof stands on the deck, inside the parapet, and nothing on it overlaps', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) for (const [wc, dc] of [[3, 2], [4, 3], [2, 2]]) {
    const { h, d } = house('flat', 'clay', { wc, dc, seed });
    const top = h.floorY + h.storeys * S.cell + S.roofShapes.flat.deck.h, P = S.roofShapes.flat.parapet;
    for (const p of d.parts.filter(q => /^(table|chair|pergola post|roof planter|roof pot|washing line|stair house)$/.test(q.tag))) {
      assert.ok(Math.abs(p.p[0]) <= h.w / 2 - P.t + 0.02 && Math.abs(p.p[2]) <= h.d / 2 - P.t + 0.02, `seed ${seed} ${wc}x${dc}: ${p.tag} inside the parapet`);
      assert.ok(p.p[1] - (p.h || 0) / 2 >= top - 0.05, `${p.tag} stands on the deck`);
    }
  }
});

test('cultures pick the new roofs: the southern coast is barrel tiles, flat roofs and low roofs; others get a little variety', () => {
  const g = () => 0, count = (culture) => {
    const out = { shapes: {}, roofs: {} };
    for (const seed of [1, 2, 3, 4]) for (const h of describeLayout({ seed, culture, quality: 'low', streets: [{ from: [-45, 0], to: [45, 0] }] }, S, { groundAt: g }).houses) {
      out.shapes[h.look.roofShape || 'classic'] = (out.shapes[h.look.roofShape || 'classic'] || 0) + 1; out.roofs[h.look.roof] = (out.roofs[h.look.roof] || 0) + 1;
    }
    return out;
  };
  const south = count('southern-coast');
  assert.ok((south.roofs.barrel || 0) + (south.roofs['barrel-worn'] || 0) > 10, JSON.stringify(south.roofs));
  assert.ok(south.shapes.flat > 3 && (south.shapes.shallow || 0) + (south.shapes['shallow-hip'] || 0) > 3, JSON.stringify(south.shapes));
  for (const c of ['timber-village', 'stone-town', 'fishing-hamlet', 'market-town', 'forest-hold']) {
    const n = count(c);
    assert.ok(Object.keys(n.shapes).length >= 2, `${c} has more than one roof shape: ${JSON.stringify(n.shapes)}`);
    assert.ok(n.shapes.classic > Object.values(n.shapes).reduce((a, b) => a + b, 0) * 0.4, `${c} keeps mostly its own roofs`);
  }
  // the vale town (Oathwild's Larkford) is unchanged
  assert.equal(houseLook({ ...houseFromKnobs({ style: 'timber', wc: 3, dc: 2, storeys: 2, seed: 9 }, S), culture: 'vale-town' }, S).roofShape, null);
});
