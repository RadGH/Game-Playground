// Bridges are built from one plan (js/world/bridge-plan.js) that the browser draws from: the drawn deck must be the
// walked deck (lessons rule 22) along the WHOLE span (rule 23), nothing may stand on the road's width, and every part
// must reach the ground or the bridge (owner report #129, 2026-11-25).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { W } from './setup.mjs';
import { bridgePlan, deckTopAt } from '../../js/world/bridge-plan.js';

const T = W.terrain;
const real = T.bridges.filter(b => b.kind === 'bridge');

test('there are bridges, and each says what it is built from', () => {
  assert.ok(real.length >= 3);
  for (const b of real) assert.match(b.art || '', /^bridge-(wood|stone)$/, b.id);
});

test('the drawn deck top equals the bridge deck every 0.25 m along the span and across the road', () => {
  for (const b of real) {
    const P = bridgePlan(T, b), L = P.frame.len, half = (b.width - 1) / 2;
    let n = 0;
    for (let z = -L / 2 + 0.02; z <= L / 2 - 0.02; z += 0.25) for (let x = -half; x <= half + 1e-9; x += half / 3) {
      // planks have 3 cm gaps: a sample in a gap looks 2 cm either way
      const top = deckTopAt(P, x, z) ?? deckTopAt(P, x, z - 0.02) ?? deckTopAt(P, x, z + 0.02);
      assert.ok(top != null, `${b.id}: no deck at x ${x.toFixed(2)}, z ${z.toFixed(2)}`);
      assert.ok(Math.abs(top - b.deck) < 1e-6, `${b.id}: deck drawn at ${top}, walked at ${b.deck}`);
      // and the walked surface there is that deck — or, at the ends, the road climbing over it (the deck then runs
      // under the road's surface, hidden, never floating above it)
      const w = T.walkHeightAt(...P.toWorld(x, z));
      if (w.on === 'deck') assert.ok(Math.abs(w.y - top) < 1e-6, `${b.id}: walk ${w.y} vs drawn deck ${top} at z ${z.toFixed(2)}`);
      else assert.ok(w.y >= top - 1e-6, `${b.id}: the deck floats over the ${w.on} (${w.y} < ${top}) at z ${z.toFixed(2)}`);
      n++;
    }
    assert.ok(n > 100, `${b.id}: only ${n} samples`);
  }
});

test('the deck stops at the ends (no ledge past a or b) and covers the walked rectangle', () => {
  for (const b of real) {
    const P = bridgePlan(T, b), L = P.frame.len;
    for (const q of P.parts.filter(q => q.role === 'deck')) {
      assert.ok(q.at[2] - q.size[2] / 2 >= -L / 2 - 1e-6 && q.at[2] + q.size[2] / 2 <= L / 2 + 1e-6, `${b.id}: deck part runs past an end`);
      assert.ok(Math.abs(q.at[0]) + q.size[0] / 2 <= b.width / 2 + 0.05, `${b.id}: deck part wider than the bridge`);
    }
  }
});

test('nothing stands on the road width above the deck (railings, parapets and kerbs stay at the edges)', () => {
  for (const b of real) {
    const P = bridgePlan(T, b), half = (b.width - 1) / 2;
    for (const q of P.parts) {
      if (q.role === 'deck' || q.rot) continue;
      const top = q.at[1] + q.size[1] / 2, inner = Math.abs(q.at[0]) - q.size[0] / 2;
      if (top > b.deck + 0.01) assert.ok(inner >= half - 1e-6, `${b.id}: ${q.role} stands on the road (inner edge ${inner.toFixed(2)} < ${half})`);
    }
    for (const k of P.kit) assert.ok(Math.abs(k.at[0]) >= half, `${b.id}: ${k.id} on the road`);
  }
});

test('wooden bridges stand on piles that reach the ground; stone bridges arch over the water', () => {
  for (const b of real) {
    const P = bridgePlan(T, b);
    if (P.kind === 'wood') {
      const piles = P.parts.filter(q => q.role === 'pile');
      assert.ok(piles.length >= 3, `${b.id}: ${piles.length} piles`);
      for (const q of piles) {
        const [x, z] = P.toWorld(q.at[0], q.at[2]), g = T.heightAt(x, z), bot = q.at[1] - q.size[1] / 2;
        assert.ok(bot < g, `${b.id}: a pile ends above the ground (${bot.toFixed(2)} vs ${g.toFixed(2)})`);
      }
      assert.ok(P.parts.some(q => q.role === 'post') && P.parts.some(q => q.role === 'rail'), `${b.id}: no railing`);
    } else {
      assert.ok(P.body && P.body.profile.length > 10, `${b.id}: no body`);
      assert.ok(P.arches.length >= 1, `${b.id}: no arch`);
      for (const A of P.arches) assert.ok(A.crown > (b.surface ?? -Infinity), `${b.id}: the arch's crown is under the water`);
      // the body's top stays under the paving, its underside under the top everywhere
      for (const [, y] of P.body.profile) assert.ok(y <= b.deck - 0.2 + 1e-6, `${b.id}: body pokes through the deck`);
      assert.ok(P.parts.some(q => q.role === 'parapet'), `${b.id}: no parapet`);
    }
  }
});

test('the plan is the same every time (same bridge, same boards)', () => {
  for (const b of real) assert.deepEqual(JSON.stringify(bridgePlan(T, b).parts), JSON.stringify(bridgePlan(T, b).parts));
});

// Owner report #178 (2026-11-29): "z fighting on this bridge in a few rectangular patterns on the ground". The road is
// graded up to the deck at both ends, so the ground ran under the last metres of planks / paving at the deck's own
// height (and 6 cm above it at the far end of Lark Bridge) and flickered through them plank by plank. Every map's
// ground now stays at least 0.1 m under every bridge deck (housekit bridgeGroundClear, js/world/terrain.js).
test('no ground in the plane of a bridge deck: under every deck the ground is at least 0.1 m lower (every map)', async () => {
  const { readFileSync } = await import('node:fs');
  const { createTerrain } = await import('../../js/world/terrain.js');
  const maps = { vale: T, ...Object.fromEntries(['regions/ashfield-map.json', 'arena/map.json'].map(p => [p, createTerrain(JSON.parse(readFileSync(new URL('../../data/' + p, import.meta.url), 'utf8')))])) };
  let checked = 0;
  for (const [name, TT] of Object.entries(maps)) for (const b of TT.bridges.filter(x => x.kind === 'bridge')) {
    const P = bridgePlan(TT, b), L = P.frame.len, half = b.width / 2;
    for (let z = -L / 2; z <= L / 2 + 1e-9; z += 0.25) for (let x = -half; x <= half + 1e-9; x += half / 4) {
      const g = TT.heightAt(...P.toWorld(x, z));
      assert.ok(g <= b.deck - 0.1 + 1e-6, `${name} ${b.id}: ground ${g.toFixed(3)} under the deck (${b.deck}) at x ${x.toFixed(2)}, z ${z.toFixed(2)}`);
      checked++;
    }
  }
  assert.ok(checked > 1000);
});

test('walking off the road onto a bridge is still a small step (never a ledge)', () => {
  for (const b of real) {
    const P = bridgePlan(T, b), L = P.frame.len;
    for (const e of [-1, 1]) for (const x of [-1.5, 0, 1.5]) {
      const off = T.walkHeightAt(...P.toWorld(x, e * (L / 2 + 0.3))), on = T.walkHeightAt(...P.toWorld(x, e * (L / 2 - 0.3)));
      assert.equal(on.on, 'deck', `${b.id}: on the deck at the end`);
      assert.ok(Math.abs(on.y - off.y) <= 0.3, `${b.id}: step onto the deck ${(on.y - off.y).toFixed(2)} m at end ${e}`);
    }
  }
});
