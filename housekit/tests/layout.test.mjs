// House Kit — the public entry point for other games (js/housekit.js → js/layout.js describeLayout): a JSON
// description + a seed always gives the same place; the collision boxes match what is drawn (houses never overlap each
// other, the lane or their yard clutter); bridges keep their ends where asked; nothing in the kit reaches into a game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describeLayout, houseRecord, houseBox, insideBox, toWorld } from '../js/layout.js';
import { describeBridge } from '../js/describe.js';

const S = JSON.parse(readFileSync(new URL('../data/styles.json', import.meta.url), 'utf8'));
const CULTURES = Object.keys(S.cultures).filter(k => !k.startsWith('_'));
const hill = (x, z) => x * 0.035 + Math.max(0, Math.abs(z) - 3) * 0.09;

/** corners of an oriented box (layout box format) */
function corners(b) { return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => toWorld(b.at, b.yaw, sx * b.w / 2, sz * b.d / 2)); }
/** do two oriented boxes overlap on the ground by more than `slack` metres? (separating axis test) */
function overlap(a, b, slack = 0.02) {
  const A = corners(a), B = corners(b);
  for (const P of [A, B]) for (let i = 0; i < 4; i++) {
    const [x1, z1] = P[i], [x2, z2] = P[(i + 1) % 4], nx = z2 - z1, nz = x1 - x2, l = Math.hypot(nx, nz);
    const pa = A.map(([x, z]) => (x * nx + z * nz) / l), pb = B.map(([x, z]) => (x * nx + z * nz) / l);
    if (Math.max(...pa) <= Math.min(...pb) + slack || Math.max(...pb) <= Math.min(...pa) + slack) return false;
  }
  return true;
}

test('same description + seed = the same place; another seed = another place; the description is plain JSON', () => {
  const desc = { seed: 5, culture: 'stone-town', streets: [{ from: [-30, 0], to: [30, 4] }], houses: [{ at: [0, 30], cells: [3, 2], style: 'fisher' }], bridges: [{ a: [32, 4], b: [44, 4], y: 1, kind: 'stone' }] };
  const a = describeLayout(desc, S, { groundAt: hill }), b = describeLayout(JSON.parse(JSON.stringify(desc)), S, { groundAt: hill });
  assert.deepEqual(a, b);
  const c = describeLayout({ ...desc, seed: 6 }, S, { groundAt: hill });
  assert.notDeepEqual(c.houses.map(h => h.house), a.houses.map(h => h.house));
  assert.ok(a.houses.length >= 10, `${a.houses.length} houses`);
});

test('every culture: houses never overlap each other, the lane, or their yard props; doors open onto the lane side', () => {
  for (const culture of CULTURES) for (const seed of [1, 2, 3, 4]) {
    const width = 5, L = describeLayout({ seed, culture, streets: [{ from: [-36, 0], to: [36, 0], width }] }, S, { groundAt: hill });
    const houses = L.boxes.filter(b => b.kind === 'house');
    assert.equal(houses.length, L.houses.length);
    for (let i = 0; i < houses.length; i++) for (let j = i + 1; j < houses.length; j++) assert.ok(!overlap(houses[i], houses[j]), `${culture} ${seed}: ${houses[i].id} overlaps ${houses[j].id}`);
    const lane = { at: [0, 0], w: width, d: 72, yaw: Math.PI / 2 };
    for (const h of houses) assert.ok(!overlap(h, lane), `${culture} ${seed}: ${h.id} stands in the lane`);
    for (const b of L.boxes.filter(b => b.kind !== 'house' && b.kind !== 'fence')) for (const h of houses) assert.ok(!overlap(b, h, 0.05), `${culture} ${seed}: a ${b.kind} stands inside ${h.id}`);
    for (const { house } of L.houses) {
      assert.ok(Math.abs(house.door.at[1]) < Math.abs(house.at[1]), `${culture} ${seed}: ${house.id} door faces away from the lane`);
      assert.ok(!houses.some(b => insideBox(b, house.door.at[0], house.door.at[1])), `${culture} ${seed}: ${house.id} door spot is blocked`);
    }
    // the culture's own palette: only its styles
    for (const { look } of L.houses) assert.ok(S.cultures[culture].styles[look.style], `${culture}: ${look.style}`);
  }
});

test('a house box covers the drawn walls and roof (rule 22: what blocks you is what is drawn)', () => {
  for (const style of Object.keys(S.styles)) {
    const { house, ctx } = houseRecord({ at: [5, 7], facing: 0.6, cells: [3, 2], storeys: 2, style, seed: 4 }, S, { groundAt: hill });
    const box = houseBox(house, S);
    for (const [lx, lz] of [[-house.w / 2 + 0.05, -house.d / 2 + 0.05], [house.w / 2 - 0.05, house.d / 2 - 0.05]]) { const [x, z] = toWorld(house.at, house.facing, lx, lz); assert.ok(insideBox(box, x, z, house.floorY + 1), `${style} wall corner inside its box`); }
    const d = describeLayout({ houses: [{ at: [5, 7], facing: 0.6, cells: [3, 2], storeys: 2, style, seed: 4 }] }, S, { groundAt: hill }).houses[0];
    const roofTop = Math.max(...d.parts.filter(p => p.tag === 'ridge' || p.tag === 'roof').map(p => p.p[1]));
    assert.ok(box.y1 >= roofTop, `${style}: box top ${box.y1} under the roof ${roofTop}`);
    assert.ok(ctx.streetY <= house.floorY);
  }
});

test('bridges: the deck starts and ends where asked; rails can be left off; arches stay above the water', () => {
  for (const kind of ['wood', 'stone']) {
    const b = describeBridge({ a: [0, 0], b: [12, 9], ya: 1, yb: 2, kind, arch: 0.6, base: -2 }, S);
    assert.deepEqual(b.deck[0], [0, 1, 0]); assert.deepEqual(b.deck[b.deck.length - 1], [12, 2, 9]);
    assert.equal(b.length, 15);
    const mid = b.deck[Math.floor(b.deck.length / 2)][1]; assert.ok(mid > 1.5 + 0.5, `${kind}: the hump rises (${mid})`);
    assert.ok(b.boxes.length > 4, `${kind} colliders`);
    const bare = describeBridge({ a: [0, 0], b: [12, 9], y: 1, kind, rails: false }, S);
    assert.ok(!bare.parts.some(p => /rail|parapet/.test(p.tag)), `${kind}: no rails when rails is false`);
    for (const p of b.parts) if (p.s === 'prism') for (const [, v] of p.pts) assert.ok(v >= -2 - 1e-6, `${kind} ${p.tag} goes below its base`);
  }
  const stone = describeBridge({ a: [0, 0], b: [30, 0], y: 3, kind: 'stone', spans: 3, base: -2 }, S);
  const body = stone.parts.find(p => p.tag === 'bridge');
  assert.ok(body.pts.length > 40, 'three arches cut out of the body');
});

test('the kit stands on its own: no file in housekit/js reaches into a game, the public entry point exports what the README shows', () => {
  const dir = new URL('../js/', import.meta.url);
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.js')) continue;
    const src = readFileSync(new URL(f, dir), 'utf8');
    for (const m of src.matchAll(/^(?:import|export)[^;\n]*from\s+'([^']+)'/gm)) assert.ok(!/prototypes\//.test(m[1]), `${f} imports ${m[1]}`);
    if (f !== 'page.js') for (const m of src.matchAll(/^(?:import|export)[^;\n]*from\s+'([^']+)'/gm)) assert.ok(/^(three|three\/addons\/|\.\/)/.test(m[1]) || m[1] === '../../shared/texfilter.js', `${f} imports ${m[1]} (only three.js, its own files and the shared Crisp / Smooth setting)`);
  }
  const entry = readFileSync(new URL('housekit.js', dir), 'utf8');
  for (const name of ['export async function createHouseKit', 'export { describeLayout }', 'build,', 'house:', 'street:', 'bridge:']) assert.ok(entry.includes(name), name);
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /## Use it in another game/);
  assert.match(readme, /createHouseKit/);
});

// ---- 2026-11-29 (Oathwild owner rounds): landmarks as a game's town buildings, one-storey types, farms, cultures
import { houseBoxes, oneStoreyType, planFarm } from '../js/layout.js';
import { describeHouse as dh, houseLook as hl } from '../js/describe.js';

test('every landmark and one-storey type: one record, colliders that match the drawn walls, the door never in an open bay', () => {
  for (const kind of Object.keys(S.landmarks).filter(k => !k.startsWith('_'))) {
    const { house } = houseRecord({ kind, at: [3, 4], facing: 0.7, door: 0 }, S, { groundAt: hill });
    const boxes = houseBoxes(house, S), F = S.landmarks[kind];
    assert.ok(boxes.length >= 1, kind);
    // the main box is the footprint (an open bay with a rail is one box; a mill adds its wheel and race)
    // (a bay with no rail — a barn, a garage — is walked / driven into: its walls, posts and what stands in it instead)
    if (F.openFront && !S.bayRails?.[F.bayRail]) assert.ok(boxes.some(b => b.kind === 'house wall') && boxes.some(b => b.kind === 'post'), `${kind}: the open bay's walls and posts are solid`);
    // (a late-age landmark — js/late.js — is solid where it is drawn: its slab and what stands on it, tests/late.test.mjs)
    else if (F.late) assert.ok(boxes.some(b => b.kind === 'slab' && b.w > house.w - 0.5 && b.d > house.d - 0.5), `${kind}: its slab is solid`);
    else assert.ok(boxes.some(b => b.w === house.w && b.d === house.d), `${kind}: its footprint is solid`);
    if (F.wheel) assert.ok(boxes.some(b => b.kind === 'mill wheel'), `${kind}: the wheel and race are solid`);
    if (F.openFront && F.openFront < house.cells[0]) assert.ok(house.door.cell >= F.openFront, `${kind}: door in the bay`);
    const tags = new Set(dh(house, S, {}).parts.map(p => p.tag));
    if (F.bayRail) assert.ok(tags.has(F.bayRail === 'stone' ? 'bay counter' : 'bay rail'), `${kind}: the rail that closes its bay is drawn`);
    if (F.hay) assert.ok(tags.has('hay bale'), `${kind}: hay`);
    if (F.wheel) assert.ok(tags.has('wheel paddle') && tags.has('mill race water'), `${kind}: the wheel`);
  }
  for (const type of Object.keys(S.types).filter(k => !k.startsWith('_'))) {
    const { house } = houseRecord({ type, cells: [3, 2], storeys: 3, jetty: true, door: 0, style: 'timber' }, S, {});
    assert.equal(house.storeys, 1, `${type} is one storey`);
    assert.equal(house.jetty, false, `${type}: no jetty`);
    assert.ok(house.door.cell >= (S.types[type].openFront || 0), `${type}: door out of the bay`);
    assert.equal(hl(house, S).type, type);
  }
  // a landmark's style is a default: a wooden watch tower draws wooden walls
  const { house: tw } = houseRecord({ kind: 'tower', style: 'wood', roofKind: 'shingles' }, S, {});
  assert.equal(hl(tw, S).style, 'wood'); assert.equal(hl(tw, S).roof, 'shingles');
});

test('an open bay with no rail is walkable: its boxes are the closed cells, the bay walls, posts and what stands in it', () => {
  const S2 = JSON.parse(JSON.stringify(S)); delete S2.landmarks.smithy.bayRail;
  const { house } = houseRecord({ kind: 'smithy', at: [0, 0], facing: 0 }, S2, {});
  const boxes = houseBoxes(house, S2);
  assert.ok(boxes.length > 4, `${boxes.length} boxes`);
  const bayMid = toWorld(house.at, house.facing, -house.w / 2 + S.cell, -house.d / 2 + 1.0);   // just inside the open front
  assert.ok(!boxes.some(b => insideBox(b, ...bayMid)), 'the bay mouth is open');
  assert.ok(boxes.some(b => b.kind === 'forge'), 'the forge is solid');
});

test('one-storey rule: about `share` of houses, picked from each house\'s own seed (cottage 2 wide, workshop 3, long house 4+)', () => {
  let n = 0; const by = {};
  for (let seed = 1; seed <= 2000; seed++) { const t = oneStoreyType(2 + (seed % 3), seed * 7919, 0.3); if (t) { n++; by[t] = (by[t] || 0) + 1; } }
  assert.ok(n / 2000 > 0.25 && n / 2000 < 0.35, `${n / 20}%`);
  assert.deepEqual(Object.keys(by).sort(), ['cottage', 'longhouse', 'workshop']);
  assert.equal(oneStoreyType(2, 5, 0), null);
  // a culture's streets use it
  const L = describeLayout({ seed: 3, culture: 'forest-hold', streets: [{ from: [-40, 0], to: [40, 0] }] }, S);
  assert.ok(L.houses.some(h => h.house.type && h.house.storeys === 1), 'a forest hold has one-storey houses');
});

test('farms: the gate is where the fence comes nearest a road, a track runs to it, the store stands outside the field', () => {
  const road = { pts: [[-60, 30], [60, 34]], width: 5 };
  for (const yaw of [0, 0.4, -1.1, 2.5]) {
    const field = { at: [5, -4], size: [30, 18], yaw };
    const F = planFarm(field, { roads: [road] }, S);
    assert.ok(F.gate && F.track && F.store?.ok, `yaw ${yaw}`);
    // the track's far end is on the road
    const [ex, ez] = F.track.pts[F.track.pts.length - 1], t = (ex + 60) / 120, rz = 30 + 4 * t;
    assert.ok(Math.abs(ez - rz) * Math.cos(Math.atan2(4, 120)) < road.width / 2 + 0.01, `yaw ${yaw}: the track ends ${(ez - rz).toFixed(2)} m off the road`);
    // there is a gap in the fence at the gate, and no fence crosses the track
    for (const f of F.fences) { const mx = (f.a[0] + f.b[0]) / 2, mz = (f.a[1] + f.b[1]) / 2; assert.ok(Math.hypot(mx - F.gate.at[0], mz - F.gate.at[1]) > 1.2, `yaw ${yaw}: a fence run in the gateway`); }
    // the store is outside the field and clear of the track
    const { house } = houseRecord(F.store.spec, S, {});
    const inField = (x, z) => { const c = Math.cos(yaw), s = Math.sin(yaw), dx = x - field.at[0], dz = z - field.at[1], lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) < field.size[0] / 2 + 0.6 && Math.abs(lz) < field.size[1] / 2 + 0.6; };
    const hb = houseBox(house, S);
    for (const [x, z] of corners(hb)) assert.ok(!inField(x, z), `yaw ${yaw}: the store stands in the field`);
    for (const [x, z] of F.track.pts) assert.ok(!insideBox({ ...hb, w: hb.w + 1, d: hb.d + 1 }, x, z), `yaw ${yaw}: the store stands on the track`);
  }
  // and through the public door
  const L = describeLayout({ seed: 1, streets: [{ from: [-30, 0], to: [30, 0] }], farms: [{ at: [0, -30], size: [24, 12] }] }, S);
  assert.ok(L.world.some(p => p.tag === 'track') && L.houses.some(h => h.house.kind === 'haystore'));
});

test('cultures: every culture builds a street; the new ones are on the list', () => {
  for (const c of ['vale-town', 'forest-hold']) assert.ok(CULTURES.includes(c), c);
  for (const culture of CULTURES) assert.ok(describeLayout({ seed: 2, culture, streets: [{ from: [-30, 0], to: [30, 0] }] }, S).houses.length >= 6, culture);
});

// ---------------------------------------------------------------- round 4 (owner 2026-11-30): front yards, signs, markets
// "Our house kit and town planner makes cramped alleyways with no front yards, houses right up next to the road, signs
// are present but they don't reach out from the house very far. And there is not a good indicator between houses and
// marketplaces."
const SP = S.streetPlan;
const frontCorners = h => [toWorld(h.at, h.facing, -h.w / 2, -h.d / 2), toWorld(h.at, h.facing, h.w / 2, -h.d / 2)];
const doorX = h => -h.w / 2 + S.cell * (h.door.cell + 0.5);

test('front yards: no home within its front yard of the lane edge, and every door is reachable from the lane through its gate', () => {
  for (const culture of CULTURES) for (const seed of [1, 2, 3, 4]) {
    const lw = 5.5, L = describeLayout({ seed, culture, streets: [{ from: [-40, 0], to: [40, 0], width: lw }] }, S, { groundAt: hill });
    const front = (S.cultures[culture].front || SP.front).map(v => Math.max(SP.frontMin, v));
    for (const { house: h } of L.houses) {
      for (const [, z] of frontCorners(h)) assert.ok(Math.abs(z) >= lw / 2 + front[0] - 0.01, `${culture} ${seed}: ${h.id} stands ${(Math.abs(z) - lw / 2).toFixed(2)} m from the lane edge`);
      // walk from the lane edge straight to the door, a person's width (three lines), through every collider
      for (const off of [-0.4, 0, 0.4]) {
        const [x0, z0] = toWorld(h.at, h.facing, doorX(h) + off, -h.d / 2 - 0.25), z1 = Math.sign(z0) * (lw / 2 - 0.1);
        for (let t = 0; t <= 1; t += 0.05) {
          const z = z0 + (z1 - z0) * t, x = x0;
          const hit = L.boxes.find(b => insideBox(b, x, z));
          assert.ok(!hit, `${culture} ${seed}: the way to ${h.id} door is blocked by a ${hit?.kind} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        }
      }
    }
    // a path for every home and a gate on it
    assert.equal(L.world.filter(p => p.tag === 'path').length, L.houses.length, `${culture} ${seed}: paths`);
    assert.ok(L.world.some(p => p.tag === 'gate post'), `${culture} ${seed}: gates`);
  }
});

test('alleys a cart wide: two houses side by side either share a wall (a terrace) or stand at least alleyMin apart; every house keeps a back yard', () => {
  for (const culture of CULTURES) for (const seed of [1, 2, 3, 4, 5]) {
    const L = describeLayout({ seed, culture, streets: [{ from: [-40, 0], to: [40, 0] }] }, S, { groundAt: hill });
    for (const side of [1, -1]) {
      const row = L.houses.map(h => h.house).filter(h => Math.sign(h.at[1]) === side).map(h => [h.at[0] - h.w / 2, h.at[0] + h.w / 2]).sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < row.length; i++) {
        const gap = row[i][0] - row[i - 1][1];
        assert.ok(gap < 0.05 || gap >= SP.alleyMin - 0.01, `${culture} ${seed}: a ${gap.toFixed(2)} m gap between houses`);
      }
    }
    assert.equal(L.houses.filter(h => h.ctx.yard).length, L.houses.length, `${culture} ${seed}: every house keeps a back yard`);
  }
});

test('market street: shops with shop fronts right behind a paved apron, stalls down the middle clear of both sides', () => {
  for (const [culture, seed] of [['market-town', 1], ['vale-town', 2], ['stone-town', 3]]) {
    const MS = SP.marketStreet, L = describeLayout({ seed, culture, streets: [{ from: [-36, 0], to: [36, 0], market: true }] }, S, { groundAt: hill });
    assert.ok(L.houses.length >= 10);
    const shops = L.houses.filter(h => h.house.shop);
    assert.ok(shops.length >= L.houses.length * 0.6, `${culture}: mostly shops`);
    for (const { house: h, parts } of shops) {
      assert.ok(h.shopFront && h.storeys >= MS.minStoreys, h.id);
      for (const [, z] of frontCorners(h)) assert.ok(Math.abs(Math.abs(z) - (MS.width / 2 + MS.apron)) < 0.01, `${h.id} on the apron line`);
      assert.ok(parts.some(p => p.tag === 'shop counter') && parts.some(p => p.tag === 'shop awning cloth'), `${h.id} has counters and awnings`);
    }
    const stalls = L.boxes.filter(b => b.kind === 'marketstall');
    assert.ok(stalls.length >= 4, `${culture}: stalls`);
    for (const st of stalls) {
      const reach = Math.max(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => Math.abs(toWorld(st.at, st.yaw, a * st.w / 2, b * st.d / 2)[1])));
      assert.ok(MS.width / 2 - reach >= 2.4, `a stall leaves ${(MS.width / 2 - reach).toFixed(2)} m of lane beside it`);
    }
    assert.ok(L.world.some(p => p.tag === 'apron'));
  }
});

test('market square: paving with a kerb, a centre piece, stalls in rows that overlap nothing, shops facing in; streets keep off it', () => {
  for (const [culture, seed, centre, surface] of [['market-town', 1, 'cross', 'flagstone'], ['stone-town', 2, 'well', 'cobbles'], ['timber-village', 3, 'fountain', 'flagstone']]) {
    const m = { at: [0, -12], size: [24, 18], yaw: Math.PI, centre, surface, shops: ['back', 'left', 'right'] };
    const L = describeLayout({ seed, culture, markets: [m], streets: [{ from: [-40, 0], to: [40, 0] }] }, S, { groundAt: hill });
    const info = L.markets[0], kind = S.market.centres[centre];
    assert.equal(info.centre, kind);
    assert.ok(L.world.filter(p => p.tag === 'market square').length >= 10 && L.world.filter(p => p.tag === 'kerb').length === 4);
    const solid = L.boxes.filter(b => b.kind !== 'fence');
    const stalls = solid.filter(b => b.kind === 'marketstall');
    assert.ok(stalls.length >= 8, `${culture}: ${stalls.length} stalls`);
    for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i], b = solid[j];
      if (a.kind !== 'marketstall' && b.kind !== 'marketstall' && a.kind !== kind && b.kind !== kind) continue;
      assert.ok(!overlap(a, b, 0.05), `${culture}: a ${a.kind} overlaps a ${b.kind}`);
    }
    // the shops face into the square, with shop fronts; no street house stands on the square or its shop rows
    const shops = L.houses.filter(h => h.house.id.startsWith('market1'));
    // (2026-11-30: rows are terraces of one depth and no shop's eaves may reach another row's at a corner: 5+ on a 24 x 18 square)
    assert.ok(shops.length >= 5, `${culture}: ${shops.length} shops round the square`);
    for (const { house: h, parts } of shops) {
      assert.ok(Math.hypot(h.door.at[0] - m.at[0], h.door.at[1] - m.at[1]) < Math.hypot(h.at[0] - m.at[0], h.at[1] - m.at[1]), `${h.id} faces the square`);
      assert.ok(parts.some(p => p.tag === 'shop counter'), `${h.id} shop front`);
    }
    const square = { at: m.at, w: m.size[0], d: m.size[1], yaw: m.yaw };
    for (const { house: h } of L.houses.filter(h => !h.house.id.startsWith('market1'))) {
      const box = houseBox(h, S);
      assert.ok(!overlap(box, square), `${culture}: ${h.id} stands on the square`);
      for (const s of shops) assert.ok(!overlap(box, houseBox(s.house, S)), `${culture}: ${h.id} overlaps ${s.house.id}`);
    }
  }
});

test('a market stall and a market cross: their colliders are what is drawn (everything below head height inside, nothing to spare)', async () => {
  const { describeProp } = await import('../js/describe.js');
  for (const kind of ['marketstall', 'marketcross']) for (const facing of [0, 0.7, 2.4]) {
    const at = [3, -2], L = describeLayout({ props: [{ kind, at, facing }] }, S, {}), box = L.boxes[0];
    assert.equal(box.kind, kind);
    const parts = describeProp({ kind, at, facing, y: 0 }, S);
    let reach = 0;
    for (const p of parts) {
      const bottom = p.p[1] - (p.s === 'blob' ? p.rad : (p.h || 0) / 2);
      if (bottom >= 2.0) continue;                                   // a canopy overhead does not block walking
      const half = p.s === 'box' ? [p.w / 2, p.d / 2] : p.s === 'cyl' ? [p.rt, p.rt] : p.s === 'blob' ? [p.rad, p.rad] : [0, 0];
      const yaw = p.r?.[1] || 0;
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const [x, z] = toWorld([p.p[0], p.p[2]], yaw, sx * half[0], sz * half[1]);
        assert.ok(insideBox({ ...box, w: box.w + 0.08, d: box.d + 0.08 }, x, z), `${kind} ${facing}: ${p.tag} pokes out of its collider`);
        const c = Math.cos(box.yaw), s = Math.sin(box.yaw), ox = x - box.at[0], oz = z - box.at[1];
        reach = Math.max(reach, Math.abs(ox * c - oz * s) / (box.w / 2), Math.abs(ox * s + oz * c) / (box.d / 2));
      }
    }
    assert.ok(reach > 0.9, `${kind}: the collider is no bigger than what is drawn (${reach.toFixed(2)})`);
  }
});

test('shop signs reach out: the arm and the board stand well clear of the wall, above head height, on every trade and shape', async () => {
  const { describeHouse, houseFromKnobs } = await import('../js/describe.js');
  const sz = S.decoSizes.sign;
  for (const trade of Object.keys(S.trades).filter(k => !k.startsWith('_'))) for (const storeys of [1, 2, 3]) for (const jetty of [false, true]) for (const shopFront of [false, true]) for (const front of [0, 3]) {
    const h = { ...houseFromKnobs({ style: 'timber', wc: 3, dc: 2, storeys, seed: 4, trade, jetty, doorCell: 1 }, S), shopFront, front };
    const d = describeHouse(h, S, { streetY: h.floorY - 0.12 });
    const wallZ = -h.d / 2 - (h.jetty && storeys > 1 ? S.jetty.depth : 0);
    const arm = d.parts.filter(p => p.tag === 'sign arm' && p.s === 'box')[0], board = d.parts.find(p => p.tag === 'sign board');
    assert.ok(arm && board, trade);
    assert.ok(wallZ - (arm.p[2] - arm.d / 2) >= 1.0, `${trade}: the arm reaches ${(wallZ - (arm.p[2] - arm.d / 2)).toFixed(2)} m out`);
    const out = wallZ - board.p[2];
    assert.ok(out >= sz.inset + 0.2 && out <= sz.arm + (storeys === 1 && front ? sz.post + sz.postW : 0), `${trade}: the board hangs ${out.toFixed(2)} m out`);
    const half = board.s === 'cyl' ? board.rt : board.s === 'box' ? board.h / 2 : Math.max(...board.pts.map(q => -q[0]));
    assert.ok(board.p[1] - half - h.floorY >= 2.0, `${trade} ${storeys} storeys: the board's bottom is ${(board.p[1] - half - h.floorY).toFixed(2)} m up`);
    assert.equal(d.parts.filter(p => p.tag === 'sign').length, 2, 'the emblem on both faces');
    // a one-storey shop with a front yard hangs it from a post: the post is drawn and is a collider (rule 22)
    const post = d.parts.find(p => p.tag === 'sign post' && p.s === 'box'), pb = houseBoxes(h, S).find(b => b.kind === 'sign post');
    assert.equal(!!post, storeys === 1 && front > 0, `${trade} ${storeys} ${front}: sign post`); assert.equal(!!pb, !!post);
    if (post) { const [x, z] = toWorld(h.at, h.facing, post.p[0], post.p[2]); assert.ok(Math.hypot(x - pb.at[0], z - pb.at[1]) < 0.01 && Math.abs(pb.w - post.w) < 0.01); }
    // a sign never cuts through a shop's awning: the board is above it, or that cell has none
    for (const a of d.parts.filter(p => p.tag === 'shop awning cloth')) if (Math.abs(a.p[0] - board.p[0]) < a.w / 2 + 0.05) assert.ok(board.p[1] - half > a.p[1] + 0.12, `${trade} ${storeys}: the sign hangs into the awning`);
  }
});
