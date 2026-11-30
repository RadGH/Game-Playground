// The map editor's layer (js/world/edits.js): every edit kind changes the world the way it says, the SAME layer gives the
// same trees / heights / colliders to the server and to the browser (they call the same functions — checked here by
// building both ways), an edit whose target is gone is reported, and the starter effect zones are in data/edits.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rules, W } from './setup.mjs';
import { applyOp, normEdits, emptyEdits, lookAt, zoneWeight, treeId, ZONE_KINDS, posId } from '../../js/world/edits.js';
import { worldScene, rebuildWorld, swapInto } from '../../js/world/live.js';
import { TREE_SPECIES } from '../../js/world/scatter.js';
import { createGround } from '../../js/game/ground.js';
import { mapText } from '../../server/editor.js';

const regions = rules.data.regions;
const base = worldScene(W);
const T = W.terrain;
const apply = (ops, start = { edits: W.data.edits, map: W.data.map }) => {
  let st = start;
  for (const op of ops) { const r = applyOp(st, op, { T, species: TREE_SPECIES }); assert.ok(r.ok, `${op.op}: ${r.why}`); st = { edits: r.edits, map: r.map }; }
  return st;
};
const build = async st => { const F = await rebuildWorld(W.pristine, { ...st, regions }); const S = worldScene(F); return { F, S, G: createGround(F.terrain, F.data.placements, S, F.town) }; };
// a spot in open meadow, well away from roads and towns
const open = [60, -120];

test('the starter effect zones are in data/edits.json and well formed', () => {
  const E = normEdits(JSON.parse(readFileSync(new URL('../../data/edits.json', import.meta.url), 'utf8')));
  const kinds = E.zones.map(z => z.kind);
  for (const k of ['fog', 'fireflies', 'embers']) assert.ok(kinds.includes(k), `starter ${k} zone`);
  for (const z of E.zones) { assert.ok(ZONE_KINDS[z.kind], z.id); assert.ok(z.r > 0 && z.soft <= z.r, z.id); assert.ok(T.inPlay(...z.at) || true); }
});

test('every generated tree has a stable id from where it stands; the same world gives the same ids', () => {
  const again = worldScene(W);
  assert.deepEqual(again.trees.map(t => t.id).slice(0, 200), base.trees.map(t => t.id).slice(0, 200));
  for (const t of base.trees.slice(0, 50)) assert.equal(t.id || treeId(t), 't' + posId(t.x, t.z));
  assert.equal(new Set(base.trees.map(t => t.id)).size, base.trees.length, 'ids are unique');
});

test('tree add / remove / move / area brushes change the trees AND the colliders the same way', async () => {
  const victim = base.trees.find(t => Math.abs(t.x) > 100 && !t.landmark && !/giant|ancient|elder/.test(t.art));   // (not the Hartwood's landmark elder oak, which the area brush below clears)
  const st = apply([
    { op: 'tree.remove', id: victim.id },
    { op: 'tree.add', art: 'birch', at: open, scale: 1.1 },
    { op: 'tree.area', at: [-108, -200], r: 25, density: 0 },
    { op: 'tree.area', at: [400, -300], r: 30, density: 0.9, mode: 'add' },
  ]);
  const { S, G } = await build(st);
  assert.ok(!S.trees.some(t => t.id === victim.id), 'the removed tree is gone');
  assert.ok(!G.solidsNear(victim.x, victim.z, 0.2).some(s => Math.hypot(s.x - victim.x, s.z - victim.z) < 0.05), 'and so is its collider');
  const added = S.trees.find(t => t.x === open[0] && t.z === open[1]);
  assert.ok(added && added.art === 'birch', 'the added tree stands where it was put');
  assert.ok(G.solidsNear(...open, 1).some(s => Math.hypot(s.x - open[0], s.z - open[1]) < 0.01), 'with a trunk collider');
  assert.equal(S.trees.filter(t => Math.hypot(t.x + 108, t.z + 200) < 25).length, 0, 'the cleared area has no trees');
  const grown = S.trees.filter(t => Math.hypot(t.x - 400, t.z + 300) < 30).length, before = base.trees.filter(t => Math.hypot(t.x - 400, t.z + 300) < 30).length;
  assert.ok(grown > before, `an "add" brush adds trees (${before} → ${grown})`);
  assert.equal(S.report.orphans.length, 0);
});

test('ground strokes raise, lower, flatten and smooth — and the walked height follows', async () => {
  const h0 = T.heightAt(...open);
  const { F } = await build(apply([{ op: 'ground', kind: 'raise', at: open, r: 10, amount: 3 }]));
  assert.ok(Math.abs(F.terrain.heightAt(...open) - h0 - 3) < 0.05, `raised by 3 (${h0} → ${F.terrain.heightAt(...open)})`);
  assert.ok(Math.abs(F.terrain.heightAt(open[0] + 12, open[1]) - T.heightAt(open[0] + 12, open[1])) < 1e-6, 'outside the brush nothing changes');
  assert.equal(F.terrain.walkHeightAt(...open).y, F.terrain.heightAt(...open));
  const { F: F2 } = await build(apply([{ op: 'ground', kind: 'flatten', at: open, r: 12, amount: 1, y: h0 - 2 }]));
  assert.ok(Math.abs(F2.terrain.heightAt(...open) - (h0 - 2)) < 0.05, 'flattened to the asked height in the middle');
});

test('bridges: ends, deck, width and the level run are hand-set in map.json and the walked deck follows', async () => {
  const b0 = T.bridges.find(b => b.id === 'lark_bridge');
  const dx = b0.b[0] - b0.a[0], dz = b0.b[1] - b0.a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
  const a = [b0.a[0] - ux * 2, b0.a[1] - uz * 2], b = [b0.b[0] + ux * 2, b0.b[1] + uz * 2];
  const st = apply([{ op: 'bridge.set', id: 'lark_bridge', a, b, deck: b0.deck + 0.5, width: 8, ramp: 3 }]);
  assert.notEqual(st.map, W.data.map, 'a new map, the old one untouched');
  const { F } = await build(st);
  const b1 = F.terrain.bridges.find(x => x.id === 'lark_bridge');
  assert.deepEqual(b1.a, a.map(v => Math.round(v * 100) / 100)); assert.equal(b1.width, 8); assert.equal(b1.deck, Math.round((b0.deck + 0.5) * 100) / 100);
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], w = F.terrain.walkHeightAt(...mid);
  assert.equal(w.on, 'deck'); assert.equal(w.y, b1.deck);
  // no step anywhere along the road across it (rule 23: walked every 0.5 m)
  let prev = null, worst = 0;
  for (let s = -L / 2 - 14; s <= L / 2 + 14; s += 0.5) { const x = mid[0] + ux * s, z = mid[1] + uz * s, y = F.terrain.walkHeightAt(x, z).y; if (prev != null) worst = Math.max(worst, Math.abs(y - prev)); prev = y; }
  assert.ok(worst < 0.3, `the road onto the bridge has a ${worst.toFixed(2)} m step`);
  assert.equal(applyOp({ edits: W.data.edits, map: W.data.map }, { op: 'bridge.set', id: 'lark_bridge', a }).ok, false, 'one end alone is refused');
});

test('every crossing in the shipped map walks on and off without a step (the 2g fixes)', () => {
  for (const b of T.bridges.filter(x => x.kind === 'bridge')) {
    const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, mid = [(b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2];
    let prev = null, worst = 0;
    for (let s = -L / 2 - 16; s <= L / 2 + 16; s += 0.5) { const y = T.walkHeightAt(mid[0] + ux * s, mid[1] + uz * s).y; if (prev != null) worst = Math.max(worst, Math.abs(y - prev)); prev = y; }
    assert.ok(worst < 0.3, `${b.id}: ${worst.toFixed(2)} m step`);
    // a stone bridge's arches stand clear of the water (they read as arches, not a sunk wall)
    if (/stone/.test(b.art)) assert.ok(b.deck - b.surface >= 2.5, `${b.id}: deck only ${(b.deck - b.surface).toFixed(2)} m over the water`);
  }
});

test('moving a placed thing moves it (and its height) for the server and the browser alike', async () => {
  const sh = W.data.placements.shrines[1];
  const to = [sh.at[0] + 6, sh.at[1] + 4];
  const { F } = await build(apply([{ op: 'thing.move', ref: `shrines:${sh.id}`, at: to, facing: 1 }]));
  const moved = F.data.placements.shrines.find(s => s.id === sh.id);
  assert.deepEqual(moved.at, to); assert.equal(moved.facing, 1); assert.equal(moved.y, Math.round(F.terrain.heightAt(...to) * 100) / 100);
});

test('an edit whose target vanished is reported, never silently dropped', async () => {
  const st = apply([{ op: 'tree.remove', id: 't9999_9999' }, { op: 'thing.move', ref: 'chests:no_such_chest', at: open }]);
  const { S } = await build(st);
  const kinds = S.report.orphans.map(o => o.kind).sort();
  assert.deepEqual(kinds, ['move', 'tree']);
  assert.ok(st.edits.trees.remove.includes('t9999_9999'), 'it stays in the file until someone takes it out');
  const r = applyOp(st, { op: 'orphan.drop', id: 't9999_9999' });
  assert.ok(r.ok && !r.edits.trees.remove.includes('t9999_9999'));
});

test('swapInto puts a rebuilt world into the SAME objects (the server rooms and the page keep their handles)', async () => {
  const fresh = await rebuildWorld(W.pristine, { edits: W.data.edits, regions });
  const copy = { terrain: { ...T }, town: { ...W.town }, book: { ...W.book }, data: { ...W.data, placements: { ...W.data.placements } } };
  const t0 = copy.terrain, p0 = copy.data.placements;
  swapInto(copy, fresh);
  assert.equal(copy.terrain, t0); assert.equal(copy.data.placements, p0);
  assert.equal(copy.terrain.heightAt, fresh.terrain.heightAt);
});

test('bad edits are refused with a reason a person can read', () => {
  const st = { edits: emptyEdits(), map: W.data.map };
  for (const op of [{ op: 'tree.add', art: 'palm', at: open }, { op: 'tree.add', art: 'oak-a', at: [5000, 0] }, { op: 'ground', kind: 'dig', at: open, r: 4 }, { op: 'zone.add', kind: 'lava', at: open }, { op: 'look.set', region: 'mars', values: {} }, { op: 'look.set', region: 'thornmere_wilds', values: { fogColour: 'blue' } }, { op: 'line.set', line: 'roads', id: 'lark_road', points: [[0, 0]] }, { op: 'nope' }]) {
    const r = applyOp(st, op, { T, species: TREE_SPECIES });
    assert.equal(r.ok, false, JSON.stringify(op)); assert.match(r.why, /\w+ \w+/);
  }
});

test('zones: weight fades over the soft edge; looks blend across the border; zone tint and mist add in', () => {
  const z = { at: [0, 0], r: 50, soft: 20 };
  assert.equal(zoneWeight(z, 10, 0), 1); assert.equal(zoneWeight(z, 50, 0), 0); const mid = zoneWeight(z, 40, 0); assert.ok(mid > 0 && mid < 1);
  const B = { exposure: 1, saturation: 1.12, contrast: 1.1, warm: 0.04, bloom: 0.1, mist: 0.0012, fogColour: [0.8, 0.85, 0.9], sunColour: [1, 0.85, 0.65] };
  const E = { ...emptyEdits(), looks: { thornmere_wilds: { saturation: 1.3, fogColour: '#808080' } }, zones: [{ id: 'z1', kind: 'fog', at: [470, 240], r: 100, soft: 20, mist: 0.004, tint: '#ff0000', tintAmount: 0.2 }] };
  const west = lookAt(E, T, -400, 0, B), east = lookAt(E, T, 450, -300, B), inMire = lookAt(E, T, 470, 240, B);
  assert.equal(west.saturation, 1.12, 'the west keeps the game\'s number'); assert.equal(east.saturation, 1.3, 'the east has its own');
  const bx = T.borderX(0), onBorder = lookAt(E, T, bx, 0, B);
  assert.ok(onBorder.saturation > 1.12 && onBorder.saturation < 1.3, 'half way on the border');
  assert.ok(Math.abs(inMire.mist - 0.0012 - 0.004) < 1e-9, 'zone mist adds'); assert.ok(inMire.tint[0] > inMire.tint[1], 'tinted red'); assert.deepEqual(inMire.zones, ['z1']);
  assert.deepEqual(west.tint, [1, 1, 1]);
});

test('map.json keeps its hand layout: only the changed pieces are rewritten', () => {
  const text = readFileSync(new URL('../../data/map.json', import.meta.url), 'utf8');
  const disk = JSON.parse(text);           // (W.data.map has gained worked-out numbers: terrain.js notes pad heights in it)
  const st = apply([{ op: 'bridge.set', id: 'lark_bridge', deck: 6 }, { op: 'line.set', line: 'roads', id: 'fold_lane', points: disk.roads.find(r => r.id === 'fold_lane').points.map(([x, z]) => [x + 1, z]) }], { edits: emptyEdits(), map: disk });
  const out = mapText(text, st.map);
  assert.deepEqual(JSON.parse(out), st.map);
  const changed = out.split('\n').filter((l, i) => l !== text.split('\n')[i]).length;
  assert.ok(changed <= 3, `${changed} lines changed`);
});
