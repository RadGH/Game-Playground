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
    if (f !== 'page.js') for (const m of src.matchAll(/^(?:import|export)[^;\n]*from\s+'([^']+)'/gm)) assert.ok(/^(three|three\/addons\/|\.\/)/.test(m[1]), `${f} imports ${m[1]} (only three.js and its own files)`);
  }
  const entry = readFileSync(new URL('housekit.js', dir), 'utf8');
  for (const name of ['export async function createHouseKit', 'export { describeLayout }', 'build,', 'house:', 'street:', 'bridge:']) assert.ok(entry.includes(name), name);
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /## Use it in another game/);
  assert.match(readme, /createHouseKit/);
});
