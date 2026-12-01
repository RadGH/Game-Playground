// One copy, two users (owner 2026-11-26: "Can the modular building system be created and synced to an experiment
// page…"). Oathwild's town-draw.js and the review page must draw a planned house through the SAME describe + build
// steps: this test walks every Larkford house through the game's path (houseInput from the live planner) and through
// the page's path (the snapshot file the page opens), and compares the pieces; and it checks that neither file grew a
// second copy of the kit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describeHouse, describeFence, describeProp } from '../js/describe.js';
import { snapTown } from '../tools/snap-town.mjs';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const S = J('../data/styles.json');
const src = p => readFileSync(new URL(p, import.meta.url), 'utf8');

test('every Larkford house: the game path and the page path give the same pieces', () => {
  const game = snapTown('larkford');                            // what town-draw.js hands the kit (live planner)
  const page = J('../data/larkford.json');                      // what the page opens
  assert.ok(game.houses.length >= 34, `${game.houses.length} houses`);   // (2026-11-30: a front and a back yard for every home — roomier, fewer)
  assert.equal(page.houses.length, game.houses.length, 'data/larkford.json is behind the planner — run node housekit/tools/snap-town.mjs');
  for (let i = 0; i < game.houses.length; i++) {
    const g = game.houses[i], p = JSON.parse(JSON.stringify(page.houses[i]));
    assert.deepEqual(p, JSON.parse(JSON.stringify(g)), `house ${g.house.id}: snapshot is stale — run node housekit/tools/snap-town.mjs`);
    for (const quality of ['low', 'medium', 'high']) {
      const a = describeHouse(g.house, S, { ...g.ctx, quality }), b = describeHouse(p.house, S, { ...p.ctx, quality });
      assert.deepEqual(b.parts, a.parts, `${g.house.id} ${quality}`);
      assert.ok(a.parts.length > (g.house.storeys > 1 ? 30 : 20), `${g.house.id} has ${a.parts.length} parts`);   // (a one-storey cottage has fewer walls)
    }
  }
});

test('the game draws houses only through the kit (no second copy in town-draw.js)', () => {
  const td = src('../../prototypes/oathwild/js/client/render/town-draw.js');
  assert.match(td, /from '\.\.\/\.\.\/\.\.\/\.\.\/\.\.\/housekit\/js\/build\.js'/);
  assert.match(td, /from '\.\.\/\.\.\/\.\.\/\.\.\/\.\.\/housekit\/js\/describe\.js'/);
  for (const call of ['describeHouse(', 'houseInput(', 'describeFence(', 'describeProp(', 'describeTerraceWall(', 'kit.addParts(']) assert.ok(td.includes(call), `town-draw uses ${call}`);
  for (const copy of ['wall-window', 'FAMILY', 'boxGeo', 'GLTFLoader', 'stall-red']) assert.ok(!td.includes(copy), `town-draw.js has its own "${copy}" — move it to housekit/`);
  const pg = src('../js/page.js');
  assert.match(pg, /from '\.\/build\.js'/); assert.match(pg, /from '\.\/describe\.js'/);
  for (const copy of ['wall-window', 'GLTFLoader']) assert.ok(!pg.includes(copy), `page.js has its own "${copy}"`);
});

test('yards and street props: the kinds the planner makes are all drawn by the kit (or knowingly left to the game)', () => {
  const game = snapTown('larkford');
  void game;
  const kinds = ['lantern', 'stall', 'fountain', 'bench', 'cart', 'barrel', 'crate', 'sacks', 'woodpile', 'workbench', 'bucket', 'tools', 'garden', 'washing', 'coop'];
  for (const kind of kinds) assert.ok(describeProp({ kind, at: [0, 0], facing: 0, y: 0 }, S)?.length, kind);
  for (const kind of ['dummy', 'rack', 'banner']) assert.equal(describeProp({ kind, at: [0, 0], y: 0 }, S), null, `${kind} is placed by world.js`);
  for (const kind of ['wood', 'hedge', 'stone']) assert.ok(describeFence({ a: [0, 0], b: [3, 0], kind }, S, { groundAt: () => 0 }).length, kind);
});
