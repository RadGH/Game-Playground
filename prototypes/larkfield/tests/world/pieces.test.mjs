// Every Larkfield building, placeable, trellis crop and carried good has a House Kit piece that draws it (helper A,
// round 3: data/world/pieces.json → housekit/js/farm-pieces.js + styles.json workyards), so the renderer never falls
// back to a box (rule 77: nothing untextured).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRADE_PROPS, industryList } from '../../../../housekit/js/trades.js';
const J = u => JSON.parse(readFileSync(new URL(u, import.meta.url), 'utf8'));
const P = J('../../data/world/pieces.json'), B = J('../../data/buildings.json'), I = J('../../data/items.json'), C = J('../../data/crops.json');
const S = J('../../../../housekit/data/styles.json'), W = new Set(industryList(S).map(w => w.id));
const items = I.items || I, crops = C.crops || C;
const ok = (row, what) => { if (row.workyard) assert.ok(W.has(row.workyard), `${what}: workyard ${row.workyard}`); else if (row.prop) assert.ok(TRADE_PROPS[row.prop], `${what}: prop ${row.prop}`); else if (row.fence) assert.ok(S.fences[row.fence], `${what}: fence ${row.fence}`); else if (row.furniture) assert.ok(TRADE_PROPS[row.furniture], `${what}: furniture ${row.furniture}`); else assert.fail(`${what}: nothing draws it`); };

test('every farm building in data/buildings.json has its House Kit look', () => {
  for (const id of Object.keys(B).filter(k => !k.startsWith('_'))) { assert.ok(P.buildings[id], id); ok(P.buildings[id], id); }
});
test('every placeable item has a piece; every fence kind and gate is in the kit', () => {
  for (const [id, it] of Object.entries(items)) if (it?.kind === 'placeable') { assert.ok(P.placeables[id], id); ok(P.placeables[id], id); }
  for (const k of ['post_and_rail', 'picket', 'wire']) assert.ok(S.fences[P.fences[k]], k);
  for (const g of Object.values(P.fences.gates)) assert.ok(TRADE_PROPS[g], g);
});
test('every crop that climbs (crops.json trellis) is on the trellis list; the trellis piece exists', () => {
  const climb = Object.entries(crops).filter(([k, c]) => !k.startsWith('_') && c?.trellis).map(([k]) => k).sort();
  assert.deepEqual([...P.trellis.crops].sort(), climb);
  assert.ok(TRADE_PROPS[P.trellis.prop]);
});
test('goods and farm fixtures resolve', () => {
  for (const [id, row] of Object.entries(P.goods)) if (!id.startsWith('_')) { assert.ok(items[id], `${id} is an item`); ok(row, id); }
  for (const [id, row] of Object.entries(P.farm)) ok(row, id);
});
