// House Kit — era pieces, cutaway and night windows (2026-12-01, for Larkfield): the new town pieces and "before"
// looks are listed and drawn (colliders = drawn lives in trades.test.mjs, which runs every TRADE_PROPS piece); the broken
// bridge leaves a gap with a barrier on each stub and mends to one deck; every house vertex carries its cut tag, floor
// height and lights seed (glass flagged as a window, the back wall band flagged); the material's cutaway / night
// uniforms change values only (no shader rebuild); the lights-on schedule is the same in JS and in the shader.
//   node --test housekit/tests/era.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { TRADE_PROPS, tradePropBoxes } from '../js/trades.js';
import { describeBridge, describeProp, propKinds } from '../js/describe.js';
import { insideBox } from '../js/layout.js';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { Sink, addParts, atlasMaterial, setCutaway, setNight, setLit, lightsSchedule, windowsLit, partTriangles } = await import('../js/build.js');

const S = JSON.parse(readFileSync(new URL('../data/styles.json', import.meta.url), 'utf8'));
const ERA = ['phone-box', 'bus-stop', 'bandstand', 'flower-clock', 'chalkboard', 'lamp-post', 'fallen-trees', 'road-washout', 'ferry-beached', 'boarded', 'radio-mast', 'glasshouse-ruin'];

test('every era piece and "before" look is a kit prop with colliders, sized against a person', () => {
  const all = new Set(propKinds(S));
  const size = { 'phone-box': [2.5, 3.2], 'bus-stop': [2.3, 2.8], bandstand: [5, 7], 'lamp-post': [4, 5], 'fallen-trees': [2, 4.5], 'radio-mast': [14, 22] };
  for (const k of ERA) {
    assert.ok(all.has(k) && TRADE_PROPS[k], k);
    const parts = describeProp({ kind: k, at: [0, 0], facing: 0, y: 0 }, S);
    let top = 0; for (const t of partTriangles(parts)) for (let i = 1; i < t.pos.length; i += 3) top = Math.max(top, t.pos[i]);
    if (size[k]) assert.ok(top >= size[k][0] && top <= size[k][1], `${k}: ${top.toFixed(2)} m tall`);
    assert.ok(tradePropBoxes({ kind: k, at: [0, 0], facing: 0 }).length >= 1, k);
  }
  // looks that change with a project: the flower clock planted vs bare, the mast old vs new
  const bare = describeProp({ kind: 'flower-clock', at: [0, 0], y: 0 }, S), planted = describeProp({ kind: 'flower-clock', at: [0, 0], y: 0, look: 'planted' }, S);
  assert.ok(planted.filter(p => p.m === 'flowers').length > 20 && !bare.some(p => p.m === 'flowers'));
  const oldM = describeProp({ kind: 'radio-mast', at: [0, 0], y: 0 }, S), newM = describeProp({ kind: 'radio-mast', at: [0, 0], y: 0, look: 'new' }, S);
  assert.ok(oldM.some(p => p.tag === 'mast broken top') && newM.some(p => p.tag === 'mast lamp'));
});

test('the barriers block a road: fallen trees and the washout span a 7 m highway', () => {
  for (const k of ['fallen-trees', 'road-washout']) {
    const boxes = tradePropBoxes({ kind: k, at: [0, 0], facing: 0 });
    for (let x = -3.5; x <= 3.5; x += 0.5) assert.ok(boxes.some(b => insideBox({ ...b, w: b.w + 0.6, d: b.d + 0.6 }, x, 0) || [-1, 1].some(s => insideBox(b, x, s * 0.2))), `${k}: a gap at x ${x}`);
  }
});

test('a broken bridge: two stubs, a gap in the middle, a barrier at each open end; mended = one deck', () => {
  for (const kind of ['stone', 'wood', 'covered']) {
    const b = { a: [0, 0], b: [30, 0], y: 2, kind, width: 6, base: -1 };
    const B = describeBridge({ ...b, broken: true }, S), M = describeBridge(b, S);
    assert.equal(B.open, false); assert.equal(B.decks.length, 2);
    const [g0, g1] = B.gap;
    assert.ok(g0[0] > 5 && g1[0] < 25 && g1[0] - g0[0] > 6, `${kind}: gap ${g0} → ${g1}`);
    // nothing of the deck in the gap
    for (const d of B.decks) for (const p of d) assert.ok(p[0] <= g0[0] + 0.01 || p[0] >= g1[0] - 0.01, `${kind}: deck point in the gap`);
    const barriers = B.boxes.filter(x => x.kind === 'bridge barrier');
    assert.equal(barriers.length, 2);
    for (const x of barriers) assert.ok(x.w >= 6);
    // mended: one walked line from bank to bank
    assert.ok(M.deck[0][0] < 1 && M.deck[M.deck.length - 1][0] > 29, `${kind}: mended deck`);
    assert.ok(!M.broken);
  }
});

// a stand-in kit for addParts (no atlas picture in node: every look on one square)
const KIT = { looks: Object.fromEntries(Object.keys(S.looks).map(k => [k, { rect: [0, 0, 0.1, 0.1], metres: 1, mode: 'wrap' }])), pieces: {}, stats: { parts: 0, missing: new Set() } };

test('cutaway + windows: every house vertex carries its tag, floor height and lights seed; glass is a window; the back wall band is flagged', () => {
  const sink = new Sink();
  const house = [
    { s: 'box', m: 'plaster', t: '#ffffff', w: 9, h: 3, d: 0.3, p: [0, 1.5, -3], tag: 'front wall' },    // local −z = the front (south, facing π)
    { s: 'box', m: 'plaster', t: '#ffffff', w: 9, h: 3, d: 0.3, p: [0, 1.5, 3], tag: 'back wall' },
    { s: 'box', m: 'glass', t: '#ffffff', w: 1, h: 1, d: 0.05, p: [2, 1.5, -3.2], tag: 'window' },
    { s: 'box', m: 'shingles', t: '#ffffff', w: 10, h: 0.2, d: 7, p: [0, 4, 0], tag: 'roof' },
  ];
  addParts(KIT, sink, house, { at: [20, 30], facing: Math.PI, y0: 1.2, cut: { tag: 7, w: 9, d: 6, seed: 0.42 } });
  const nHouse = sink.n;
  addParts(KIT, sink, [{ s: 'box', m: 'stone', t: '#ffffff', w: 1, h: 1, d: 1, p: [0, 0.5, 0], tag: 'world rock' }], null);
  const g = sink.geometry(), C = g.getAttribute('hkCut');
  assert.equal(C.itemSize, 4);
  let glass = 0, back = 0;
  for (let v = 0; v < nHouse * 3; v++) {
    assert.equal(C.getX(v), 7); assert.ok(Math.abs(C.getZ(v) - 1.2) < 1e-6); assert.ok(Math.abs(C.getW(v) - 0.42) < 1e-6);
    const f = C.getY(v); assert.ok(f % 2 === 1, 'part of the house');
    if (f & 4) glass++; if (f & 2) back++;
  }
  assert.ok(glass >= 6 && glass < nHouse * 3 / 2, `window vertices ${glass}`);
  assert.ok(back > 0, 'the back (north) wall band');
  // facing π turns local +z (the back wall) to world −z = north: the flagged vertices are the north ones
  const P = g.getAttribute('position');
  for (let v = 0; v < nHouse * 3; v++) if (C.getY(v) & 2) assert.ok(P.getZ(v) < 30 - 2, `flagged back vertex at z ${P.getZ(v)}`);
  for (let v = nHouse * 3; v < sink.n * 3; v++) assert.equal(C.getX(v), 0, 'world parts carry no tag');
});

test('the material: cutaway, night and lit are uniforms (no shader rebuild), the shader reads hkCut', () => {
  const mat = atlasMaterial({}, 2048, { width: 2048, height: 3584, gutter: 32 });
  assert.equal(mat.userData.kind, 'building');
  const key = mat.customProgramCacheKey();
  const sh = { uniforms: {}, vertexShader: '#include <common>\n#include <uv_vertex>\n#include <begin_vertex>\n', fragmentShader: '#include <common>\n#include <map_fragment>\n#include <emissivemap_fragment>\n' };
  mat.onBeforeCompile(sh);
  assert.match(sh.vertexShader, /attribute vec4 hkCut/);
  assert.match(sh.vertexShader, /transformed\.y = min\(transformed\.y/);
  assert.match(sh.fragmentShader, /totalEmissiveRadiance \+= uHkWindow \* vHkWin \* uHkNight/);
  for (const u of ['uHkCut', 'uHkCutY', 'uHkCutBack', 'uHkNight', 'uHkHour', 'uHkLit', 'uHkWindow']) assert.ok(sh.uniforms[u], u);
  setCutaway(mat, 5); setNight(mat, 0.8, 21.5); setLit(mat, 3);
  assert.equal(sh.uniforms.uHkCut.value, 5); assert.equal(sh.uniforms.uHkNight.value, 0.8); assert.equal(sh.uniforms.uHkHour.value, 21.5); assert.equal(sh.uniforms.uHkLit.value, 3);
  assert.equal(mat.customProgramCacheKey(), key, 'same program');
  assert.equal('#' + sh.uniforms.uHkWindow.value.getHexString(), '#ffd890', 'the reserved window warm');
});

test('lights-on schedule: on after dusk, off by bedtime, never by day, some houses dark; seeds spread', () => {
  let dark = 0, litAt22 = 0;
  for (let i = 0; i < 400; i++) {
    const s = (i + 0.5) / 400, L = lightsSchedule(s);
    assert.ok(L.on >= 17.5 && L.on <= 19 && L.off >= 21 && L.off <= 24.5);
    assert.equal(windowsLit(s, 12), false); assert.equal(windowsLit(s, 3), false);
    if (L.dark) dark++; else { assert.equal(windowsLit(s, 20), true); }
    if (windowsLit(s, 22)) litAt22++;
  }
  assert.ok(dark > 20 && dark < 80, `dark houses ${dark}`);
  assert.ok(litAt22 > 100 && litAt22 < 360, `lit at 22:00 ${litAt22}`);
});
