// House Kit — the pure describe step: same input = same house; every knob in data/styles.json changes something
// (lessons rule 32: move it to an odd value and look); decorations stay out of the street; every look and texture the
// parts name exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describeHouse, describeFence, describeProp, describeTerraceWall, describeBridge, houseFromKnobs, houseLook, propKinds } from '../js/describe.js';
import { describeLayout } from '../js/layout.js';
import { industryList } from '../js/trades.js';
import { planTown } from '../js/town.js';
import { siteParts } from '../js/frontier.js';
import { planSettlement } from '../js/settlement.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const STYLES = J('../data/styles.json'), ATLAS = J('../data/atlas.json');
const clone = o => JSON.parse(JSON.stringify(o));

/** A wide sample: every style × seeds × qualities × shop/jetty, every landmark, every decoration switched on, yards and props. */
function sample(S) {
  const out = [];
  const allOn = Object.fromEntries(Object.keys(S.styles.fisher.deco).map(k => [k, k !== 'hipRoof']));
  const ctx = (q, force) => ({ quality: q, streetY: -1.1, yard: { d: 5, y: -0.6 }, force });
  for (const style of Object.keys(S.styles)) for (const seed of [3, 11, 4127]) for (const q of ['low', 'medium', 'high']) {
    for (const roof of [0, 1, 2, 3]) {
      const h = houseFromKnobs({ style, wc: 3, dc: 2 + (seed % 2), storeys: 1 + (seed % 3), roof, plaster: (seed + roof) % 4, seed: seed * 7 + roof, shop: seed % 2 === 1, jetty: seed % 3 !== 0, slope: 0.2 }, S);
      out.push(describeHouse(h, S, ctx(q)));
    }
    const big = houseFromKnobs({ style, wc: 4, dc: 3, storeys: 3, seed, shop: true, trade: 'baker', jetty: true, slope: 0.3 }, S);
    out.push(describeHouse(big, S, ctx(q, allOn)));
    const shopless = houseFromKnobs({ style, wc: 3, dc: 3, storeys: 2, seed: seed + 1, jetty: false, slope: 0.1 }, S);
    out.push(describeHouse(shopless, S, ctx(q, allOn)));
  }
  for (const style of Object.keys(S.styles)) for (const [wc, dc] of [[4, 2], [2, 2], [2, 3]]) {
    // flat ground (door pots stand at street level), a hipped roof, a culture's colours
    const flat = houseFromKnobs({ style, wc, dc, storeys: 2, seed: 9 + wc, slope: 0 }, S);
    out.push(describeHouse(flat, S, { streetY: flat.floorY - 0.12, yard: { d: 5, y: 0 }, force: { ...allOn, hipRoof: true } }));
    out.push(describeHouse({ ...flat, culture: Object.keys(S.cultures).filter(k => !k.startsWith('_'))[wc % 4] }, S, { streetY: flat.floorY - 0.12 }));
  }
  for (const trade of Object.keys(S.trades)) if (!trade.startsWith('_')) {
    out.push(describeHouse(houseFromKnobs({ style: 'timber', wc: 3, dc: 2, storeys: 2, seed: 5, trade }, S), S, ctx('medium')));
    // round 4: shop fronts (counters with the trade's goods, striped awnings), two storeys and one
    for (const storeys of [1, 2]) out.push(describeHouse({ ...houseFromKnobs({ style: 'stone', wc: 3, dc: 2, storeys, seed: 7 + storeys, trade, doorCell: 1 }, S), shopFront: true }, S, ctx('medium')));
    // a one-storey shop with a front yard hangs its sign from a post
    out.push(describeHouse({ ...houseFromKnobs({ style: 'wood', wc: 3, dc: 2, storeys: 1, seed: 5, trade }, S), front: 3 }, S, ctx('medium')));
  }
  for (const kind of Object.keys(S.landmarks)) if (!kind.startsWith('_')) for (const seed of [1, 2]) out.push(describeHouse(houseFromKnobs({ kind, seed }, S), S, ctx('medium')));
  // one-storey types on every family's styles, and a landmark in another style (a wooden tower)
  for (const type of Object.keys(S.types)) if (!type.startsWith('_')) for (const style of ['timber', 'stone', 'plaster', 'wood']) for (const wc of [2, 3, 4]) {
    const h = houseFromKnobs({ type, style, wc, dc: 2, storeys: 2, seed: wc * 13 + style.length, doorCell: 0, slope: 0.1 }, S);
    out.push(describeHouse(h, S, { streetY: h.floorY - 0.3, yard: { d: 5, y: 0 }, quality: 'medium' }));
  }
  out.push(describeHouse(houseFromKnobs({ kind: 'tower', style: 'wood', ownStyle: true, roofKind: 'shingles', seed: 4 }, S), S, ctx('medium')));
  // stone styles (2026-11-30): a stone house and a plastered one (stone base, quoins, lintels) in every stone
  for (const stone of Object.keys(S.stones || {})) if (!stone.startsWith('_')) for (const style of ['stone', 'plaster']) out.push(describeHouse({ ...houseFromKnobs({ style, wc: 3, dc: 2, storeys: 2, seed: 21 }, S), stone }, S, ctx('medium', allOn)));
  // roof shapes and the new roof kinds (2026-11-30, js/roofs.js): every shape x kind, a terrace house, a flat roof's patio at several seeds
  for (const roofShape of Object.keys(S.roofShapes || {}).filter(k => !k.startsWith('_'))) for (const roofKind of ['clay', 'barrel', 'barrel-worn', 'sod', 'leadslate']) for (const seed of [1, 2]) {
    const h = houseFromKnobs({ style: seed % 2 ? 'plaster' : 'timber', wc: 3 + seed % 2, dc: 2 + seed % 2, storeys: seed, seed: seed * 11 + roofKind.length, roofKind }, S);
    out.push(describeHouse({ ...h, roofShape }, S, ctx(roofKind.startsWith('barrel') && seed === 2 ? 'low' : 'medium')));
    if (seed === 1) out.push(describeHouse({ ...h, roofShape, party: [1] }, S, ctx('medium')));
  }
  for (let seed = 3; seed < 21; seed++) out.push(describeHouse({ ...houseFromKnobs({ style: 'stone', wc: 2 + seed % 3, dc: 2 + seed % 2, storeys: 2, seed, roofKind: 'barrel' }, S), roofShape: 'flat' }, S, ctx('medium')));
  // R9 (2026-12-18): a late-age landmark's storeys are its building site's scaffold height (js/frontier.js siteParts)
  for (const kind of Object.keys(S.landmarks)) if (S.landmarks[kind]?.late) out.push(siteParts(houseFromKnobs({ kind, seed: 1 }, S), S));
  // H9 (2026-12-12): every frontier building (styles.json frontier.buildings, js/frontier.js) at two seeds, a metal roof on a timber house
  for (const frontier of Object.keys(S.frontier?.buildings || {})) for (const seed of [1, 2]) out.push(describeHouse({ ...houseFromKnobs({ style: 'prefab', wc: S.frontier.buildings[frontier].cells[0], dc: S.frontier.buildings[frontier].cells[1], storeys: S.frontier.buildings[frontier].storeys, seed, doorCell: S.frontier.buildings[frontier].bays || 1 }, S), frontier }, S, ctx('medium')));
  out.push(describeHouse(houseFromKnobs({ style: 'timber', wc: 3, dc: 2, storeys: 2, seed: 5, roofKind: 'metal' }, S), S, ctx('medium', allOn)));
  const g = { groundAt: () => 0 };
  for (const kind of ['wood', 'hedge', 'stone', 'picket']) out.push(describeFence({ a: [0, 0], b: [0, 7], kind }, S, g));
  for (const kind of propKinds(S)) out.push(describeProp({ kind, at: [1, 2], facing: 0.3, y: 0, colour: kind === 'stall' ? 'red' : undefined }, S));
  out.push(describeProp({ kind: 'stall', at: [1, 2], facing: 0.3, y: 0, colour: 'green' }, S));
  out.push(describeTerraceWall({ a: [0, 0], b: [5, 1], y0: 0, y1: 1.5 }, S));
  return JSON.stringify(out);
}
/** Villages (js/layout.js): every culture's street with yards and props, both bridge kinds — the knobs only they read. */
function layoutSample(S) {
  const out = [], g = (x, z) => x * 0.03 + Math.abs(z) * 0.05;
  for (const culture of Object.keys(S.cultures).filter(k => !k.startsWith('_'))) for (const seed of [1, 2, 3, 4, 5, 6]) {
    const L = describeLayout({ seed, culture, quality: 'low', streets: [{ from: [-45, 0], to: [45, 0] }], props: seed === 1 ? propKinds(S).map((kind, i) => ({ kind, at: [i * 4, 40] })) : [] }, S, { groundAt: g });
    out.push(L.houses.map(h => [h.house, h.look]), L.world.filter(p => p.tag === 'lane' || p.tag === 'fence' || p.s === 'kit' || p.tag === 'lantern').map(p => [p.tag, p.p, p.top]), L.boxes);
  }
  out.push(industryList(S), describeLayout({ seed: 2, quality: 'low', workyards: industryList(S).map((w, i) => ({ kind: w.id, at: [(i % 4) * 25, Math.floor(i / 4) * 20], facing: 0.2 })) }, S, { groundAt: g }).boxes);
  // C5 (2026-12-28): a culture restyles a preset's plain lots and the landmarks its landmarkStyles names (js/settlement.js)
  const lots = [{ id: 'a', at: [0, 0], building: { kind: 'drillyard' } }, { id: 'b', at: [14, 0], building: { kind: 'markethall' } }, ...[1, 2, 3, 4].map(i => ({ id: 'c' + i, at: [-14 * i, 0], building: { cells: [3, 2] } }))];
  for (const culture of Object.keys(S.cultures).filter(k => !k.startsWith('_'))) out.push(planSettlement({ cultureStyles: true, culture, bounds: [-70, -20, 30, 20], lots }, S, { vehicles: {} }, { seed: 3, walls: false }).layout.houses.map(h => [h.house.style, h.look]));
  for (const kind of ['wood', 'stone']) for (const arch of [0, 0.9]) out.push(describeBridge({ a: [0, 0], b: [16, 5], y: 1, kind, arch }, S), describeBridge({ a: [0, 0], b: [9, 0], y: 0.5, kind }, S));
  return JSON.stringify(out);
}
/** Round 4 (front yards, market streets, market squares, shop fronts): every part, house and box of a few places. */
function round4Sample(S) {
  const out = [], g = (x, z) => x * 0.03 + Math.abs(z) * 0.05, full = L => [L.houses.map(h => [h.house, h.parts]), L.world, L.boxes, L.markets];
  for (const culture of Object.keys(S.cultures).filter(k => !k.startsWith('_'))) for (const seed of [1, 2]) out.push(full(describeLayout({ seed, culture, quality: 'low', streets: [{ from: [-40, 0], to: [40, 0] }] }, S, { groundAt: g })));
  for (const seed of [1, 2]) out.push(full(describeLayout({ seed, culture: seed === 1 ? 'market-town' : 'vale-town', quality: 'low', streets: [{ from: [-36, 0], to: [36, 0], market: true }] }, S, { groundAt: g })));
  out.push(full(describeLayout({ seed: 3, culture: 'stone-town', quality: 'low', markets: [{ at: [0, 0], shops: ['back', 'left', 'right'] }, { at: [60, 0], yaw: 0.4, size: [30, 24], surface: 'cobbles', centre: 'well', shops: ['front'] }, { at: [-60, 0], size: [18, 14], centre: 'fountain' }], streets: [{ from: [-40, -14], to: [40, -14], sides: 'right' }] }, S, { groundAt: g })));
  // the road network (roads.*): a town with every tier, a crossing, a dead end, a stray end that becomes a connector
  out.push(full(describeLayout(planTown({ size: 2, density: 0.8, seed: 2, culture: 'stone-town' }, S).desc, S, { groundAt: g })));
  out.push(full(describeLayout({ seed: 4, culture: 'vale-town', quality: 'low', houses: [{ at: [40, 0], cells: [2, 2] }], streets: [{ from: [-30, 0], to: [30, 0] }, { from: [0, -20], to: [0, 20], tier: 'lane' }, { from: [10, 30], to: [20, 30], deadEnd: true }, { from: [-30, 50], to: [-20, 50], tier: 'alley' }, { from: [25, 0], to: [25, 30], tier: 'lane', deadEnd: true }] }, S, { groundAt: g })).slice(1, 2));
  for (const trade of Object.keys(S.trades)) if (!trade.startsWith('_')) for (const storeys of [1, 2]) out.push(describeHouse({ ...houseFromKnobs({ style: 'plaster', wc: 3, dc: 2, storeys, seed: 3 + storeys, trade, doorCell: 1 }, S), shopFront: true }, S, { quality: 'low', streetY: -0.4 }).parts);
  return JSON.stringify(out);
}
const LAYOUT_ONLY = new Set(['cultures', 'colliders', 'bridges', 'industry']), ROUND4 = new Set(['streetPlan', 'market', 'shopFront', 'roads']);

test('same input, same house — and the seed changes it', () => {
  const h = houseFromKnobs({ style: 'timber', wc: 3, dc: 2, storeys: 2, seed: 77, shop: true }, STYLES);
  assert.deepEqual(describeHouse(h, STYLES, {}), describeHouse(h, STYLES, {}));
  const h2 = houseFromKnobs({ style: 'timber', wc: 3, dc: 2, storeys: 2, seed: 78, shop: true }, STYLES);
  assert.notDeepEqual(describeHouse(h, STYLES, {}).parts, describeHouse(h2, STYLES, {}).parts);
});

// The knob sweep rebuilds the whole sample once per knob (minutes): it runs only with HOUSEKIT_FULL=1
// (`HOUSEKIT_FULL=1 node --test housekit/tests/`), so the root `npm run test:unit` stays fast. Run it after adding knobs.
test('every knob in styles.json has a reader (rule 32: each moved to an odd value changes the houses)', { skip: process.env.HOUSEKIT_FULL !== '1' && 'slow knob sweep: HOUSEKIT_FULL=1 runs it' }, () => {
  const base = sample(STYLES), baseL = layoutSample(STYLES), base4 = round4Sample(STYLES), dead = [];
  const walk = (o, path) => {
    for (const [k, v] of Object.entries(o)) {
      if (k.startsWith('_') || k === 'label' || (path.length === 0 && k === 'looks')) continue;   // notes, page names; looks are read by js/build.js
      const p = [...path, k];
      if (v && typeof v === 'object') { walk(v, p); continue; }
      const S = clone(STYLES); let t = S; for (const q of p.slice(0, -1)) t = t[q];
      const key = p[p.length - 1];
      const weight = (p[0] === 'cultures' && ['styles', 'roofs', 'roofShapes', 'fences', 'yard', 'street', 'frontFence', 'frontYard'].includes(p[2])) || (p[0] === 'market' && (p[1] === 'clutter' || (p[1] === 'stall' && p[2] === 'goods')));   // a weight: drop that option
      if (typeof v === 'number') t[key] = weight ? 0 : p.includes('deco') ? (v >= 0.5 ? 0.05 : v + 0.5) : v === 0 ? 0.37 : v * 1.37 + 0.11;
      else if (typeof v === 'boolean') t[key] = !v;
      else if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) t[key] = v === '#123456' ? '#654321' : '#123456';
      else if (typeof v === 'string') {
        // a name: swap it for another valid name of the same kind
        const alt = p[0] === 'families' && (p[2] === 'cells' || p[2] === 'pieceCells') ? (v === 'frame' ? 'wall' : 'frame') : { wall: 'fieldstone', frame: 'iron', quoin: 'iron', gable: 'cobbles', base: 'cobbles', look: 'cobbles', under: 'cobbles', ridgeLook: 'cobbles', ridge: { roll: 'board', board: 'roll', thick: 'board', long: 'front', front: 'pyramid', pyramid: 'long' }[v], family: v === 'wood' ? 'timber' : 'wood', style: v === 'wood' ? 'timber' : 'wood', doorPiece: 'wall-door', roof: v === 'slate' ? 'clay' : 'slate', trade: 'cobbler', sign: v === 'mug' ? 'boot' : 'mug', cap: 'cobbles', tex: 'cobbles' }[key];
        if (p[0] === 'looks') continue;                                       // looks are read by js/build.js (checked below)
        if (alt) t[key] = alt;
        else if (p[0] === 'props' || p[0] === 'families' || p[0] === 'lowSwap' || p[0] === 'styles') t[key] = 'wall-half';
        else t[key] = v + 'x';
      } else continue;
      try { if (ROUND4.has(p[0]) ? round4Sample(S) === base4 : LAYOUT_ONLY.has(p[0]) ? layoutSample(S) === baseL : sample(S) === base) dead.push(p.join('.')); } catch { /* a broken name changes the output too */ }
    }
  };
  walk(STYLES, []);
  assert.deepEqual(dead, [], 'knobs nothing reads: ' + dead.join(', '));
});

test('every look a part names exists, and every look is a square of the painted atlas', () => {
  const parts = JSON.parse(sample(STYLES)).flatMap(d => (Array.isArray(d) ? d : d?.parts || []));
  const named = new Set();
  for (const p of parts) {
    if (p.m) named.add(p.m);
    if (p.under) named.add(p.under);
    for (const v of Object.values(p.cells || {})) named.add(v[0]);
  }
  for (const m of named) assert.ok(STYLES.looks[m], `look ${m}`);
  for (const [id, L] of Object.entries(STYLES.looks)) if (!id.startsWith('_')) assert.ok(ATLAS.tiles[L.tex], `look ${id} → atlas ${L.tex}`);
  for (const [id, t] of Object.entries(ATLAS.tiles)) { assert.ok(t.rect.every(v => v >= 0 && v <= 1), id); assert.ok(t.metres > 0, id); }
});

test('decorations keep out of the street: below head height nothing stands more than a step out of the house front', () => {
  const S = STYLES, allOn = Object.fromEntries(Object.keys(S.styles.timber.deco).map(k => [k, true]));
  const LOW_OK = new Set(['step', 'door step', 'window box', 'flowers', 'base course', 'door frame']);   // a hand's width, or steps (planned)
  for (const style of Object.keys(S.styles)) for (const seed of [1, 2, 3, 4]) {
    const h = houseFromKnobs({ style, wc: 3, dc: 2, storeys: 3, seed, shop: seed % 2 === 0, jetty: true, slope: 0.2 }, S);
    const d = describeHouse(h, S, { streetY: -1, yard: { d: 5, y: -0.5 }, force: allOn });
    for (const p of d.parts) {
      if (p.s === 'tri' || p.s === 'kit' || LOW_OK.has(p.tag)) continue;   // (kit pieces: the walls themselves)
      const lowY = p.p[1] - (p.h || 0) / 2 - h.floorY;
      const front = p.p[2] - (p.d || 0) / 2;
      if (lowY < 2.0) assert.ok(front >= -h.d / 2 - 0.45, `${style} ${seed}: ${p.tag} reaches ${(-h.d / 2 - front).toFixed(2)} m into the street at ${lowY.toFixed(2)} m up`);
    }
  }
});

test('the decorations the owner asked for all exist and are drawn', () => {
  const S = STYLES, allOn = Object.fromEntries(Object.keys(S.styles.timber.deco).map(k => [k, true]));
  const tags = new Set();
  for (const style of ['timber', 'stone']) {
    const h = houseFromKnobs({ style, wc: 4, dc: 3, storeys: 3, seed: 5, trade: 'smith', jetty: true, slope: 0.3 }, S);
    for (const p of describeHouse(h, S, { streetY: -1.5, yard: { d: 5, y: -0.6 }, force: allOn }).parts) tags.add(p.tag);
    const h2 = houseFromKnobs({ style, wc: 3, dc: 2, storeys: 2, seed: 6, jetty: false, slope: 0 }, S);
    for (const p of describeHouse(h2, S, { streetY: -0.1, yard: { d: 5, y: 0 }, force: allOn }).parts) tags.add(p.tag);
  }
  for (const k of Object.keys(S.landmarks)) if (!k.startsWith('_')) for (const p of describeHouse(houseFromKnobs({ kind: k, seed: 3 }, S), S, {}).parts) tags.add(p.tag);
  const thatch = houseFromKnobs({ style: 'plaster', wc: 3, dc: 2, storeys: 2, seed: 4, roofKind: 'thatch' }, S);
  assert.equal(houseLook(thatch, S).roof, 'thatch');
  for (const want of ['window box', 'flowers', 'sign', 'porch post', 'balcony', 'dormer', 'jetty beam', 'corbel', 'corner beam', 'gable brace', 'ivy', 'lantern', 'rain barrel', 'woodpile',
    'chimney pot', 'ridge', 'finial', 'door frame', 'door canopy', 'base course', 'battlement', 'forge', 'bell cote', 'rose window', 'window glass'])
    assert.ok(tags.has(want), `decoration "${want}" is drawn`);
});

test('a shop sign shows its trade; shutters take the house colour', () => {
  const S = STYLES;
  for (const [trade, t] of Object.entries(S.trades)) {
    if (trade.startsWith('_')) continue;
    const h = houseFromKnobs({ style: 'timber', wc: 3, dc: 2, storeys: 2, seed: 9, trade }, S);
    const sign = describeHouse(h, S, {}).parts.find(p => p.tag === 'sign');
    // (the trades sheet, 2026-11-30: butcher, cooper, potter… are on signs2 — signCells.more)
    const sheet = S.signCells.items.includes(t.sign) ? 'signs' : 'signs2', M = sheet === 'signs' ? S.signCells : S.signCells.more;
    const cells = ATLAS.tiles[sheet].cells, items = J('../tools/textures.json').textures[sheet].items, i = items.indexOf(t.sign);
    assert.deepEqual(M.items, items); assert.deepEqual(M.grid, cells); assert.equal(sign.m, sheet === 'signs' ? 'sign' : M.look);
    assert.deepEqual(sign.fit, [i % cells[0], Math.floor(i / cells[0]), cells[0], cells[1]], trade);
  }
  const a = describeHouse(houseFromKnobs({ style: 'timber', wc: 3, dc: 2, storeys: 2, seed: 1 }, S), S, { force: { shutters: true } });
  const shutter = a.parts.find(p => p.s === 'kit' && p.cells?.trim)?.cells.trim;
  assert.deepEqual(shutter, ['paint', a.look.shutter]);
});

test('round 2 (2026-11-28): the new roofs and decorations are all drawn when switched on', () => {
  const S = STYLES, tags = new Set();
  const on = hip => Object.fromEntries(Object.keys(S.styles.fisher.deco).map(k => [k, k === 'hipRoof' ? hip : true]));
  for (const style of Object.keys(S.styles)) for (const hip of [false, true]) {
    const h = houseFromKnobs({ style, wc: 3, dc: 2, storeys: 2, seed: 21, slope: 0 }, S);
    for (const p of describeHouse(h, S, { streetY: h.floorY - 0.12, yard: { d: 5, y: 0 }, force: on(hip) }).parts) tags.add(p.tag);
  }
  for (const want of ['bargeboard', 'gablet window', 'hip', 'weather vane', 'lintel', 'door pot', 'net', 'net float', 'oar']) assert.ok(tags.has(want), `"${want}" is drawn`);
  // the stone & timber style really is stone below and plaster panels above
  const st = describeHouse(houseFromKnobs({ style: 'stonetimber', wc: 3, dc: 2, storeys: 2, seed: 3 }, S), S, {});
  const looks = k => new Set(st.parts.filter(p => p.s === 'kit' && Math.abs(p.p[1] - (st.parts.find(q => q.s === 'kit').p[1] + k * S.cell)) < 0.01).map(p => p.cells['3,2'][0]));
  assert.deepEqual([...looks(0)], ['stone']); assert.deepEqual([...looks(1)], ['plaster']);
});

// Oathwild #251 (2026-12-03): "a door frame is missing and the door floats" — an upper-floor door is only ever the
// balcony's (first floor up, the balcony's planks at its sill); a door piece never stands higher, opening onto nothing
test('#251 no door piece above the first upper floor; every upper door stands on its balcony', async () => {
  const { snapTown } = await import('../tools/snap-town.mjs');
  const S2 = JSON.parse(readFileSync(new URL('../data/styles.json', import.meta.url), 'utf8'));
  let upper = 0;
  for (const town of ['larkford', 'thornwatch']) for (const { house, ctx } of snapTown(town).houses) {
    const d = describeHouse(house, S2, { ...ctx, quality: 'high' });
    for (const p of d.parts.filter(q => q.s === 'kit' && /door/.test(q.id || ''))) {
      const k = Math.round((p.p[1] - house.floorY) / 3);               // (3 m storeys)
      assert.ok(k <= 1, `${house.id}: a door on floor ${k}`);
      if (k === 1) { upper++; assert.ok(d.parts.some(q => q.tag === 'balcony' && Math.abs(q.p[0] - p.p[0]) < 0.6), `${house.id}: the upper door at x ${p.p[0]} has no balcony`); }
    }
  }
  assert.ok(upper >= 1, 'some balcony doors were checked');
});
