// shared/lighting.js + lighting-math.js (2026-12-27, the kit-wide lighting round): the AgX look lands where ACES put
// darks / mid grey / colours (nothing goes grey or dim), bright lights roll off instead of clipping, the shadow bias
// follows the texel size, phones get the light defaults, and every kit page + Eugene Drive use the shared module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agxLook, agxInverse, fitShadow, lightingDefaults, TONE } from '../shared/lighting-math.js';

const ROOT = new URL('../', import.meta.url);
const srgb = v => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
const aces = c => {
  c = c.map(v => v / 0.6);
  const I = [[0.59719, 0.07600, 0.02840], [0.35458, 0.90834, 0.13383], [0.04823, 0.01566, 0.83777]], O = [[1.60475, -0.10208, -0.00327], [-0.53108, 1.10813, -0.07276], [-0.07367, -0.00605, 1.07602]];
  const mul = (m, v) => [0, 1, 2].map(r => m[0][r] * v[0] + m[1][r] * v[1] + m[2][r] * v[2]);
  const x = mul(I, c).map(v => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081));
  return mul(O, x).map(v => Math.min(1, Math.max(0, v)));
};
const ON = { ...TONE, w: 1 };
const shown = c => agxLook(c, 1, ON).map(srgb);

test('AgX + look: darks, mid grey and everyday colours within a few steps of what ACES showed', () => {
  const samples = { dark: [0.05, 0.05, 0.05], grey: [0.18, 0.18, 0.18], grass: [0.08, 0.16, 0.04], brick: [0.6, 0.08, 0.05], road: [0.12, 0.12, 0.13], skin: [0.5, 0.3, 0.2] };
  for (const [k, c] of Object.entries(samples)) {
    const a = aces(c).map(srgb), b = shown(c);
    const lumA = a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722, lumB = b[0] * 0.2126 + b[1] * 0.7152 + b[2] * 0.0722;
    assert.ok(Math.abs(lumA - lumB) < 14, `${k}: brightness ${lumB.toFixed(0)} vs ACES ${lumA.toFixed(0)}`);
    // saturation (max - min) at least 75 % of ACES's: nothing washes out grey
    const sa = Math.max(...a) - Math.min(...a), sb = Math.max(...b) - Math.min(...b);
    assert.ok(sa < 4 || sb >= sa * 0.75, `${k}: colour ${sb.toFixed(0)} vs ACES ${sa.toFixed(0)}`);
  }
});

test('AgX + look: bright lamps keep their colour (no flat yellow-white), sunlit white stays bright', () => {
  const lamp = shown([3, 2.2, 1.2]);
  assert.ok(lamp[0] - lamp[2] > 15, `a warm lamp stays warm: ${lamp.map(Math.round)}`);
  assert.ok(shown([1, 1, 1])[0] > 200, 'white in sunlight stays bright');
  assert.ok(shown([0.002, 0.002, 0.002])[0] < 20, 'night darks stay dark');
});

test('unTone (agxInverse): a sky painted as it should show comes out of the curve exactly, night blues included', () => {
  for (const c of [[0.0033, 0.006, 0.0296], [0.011, 0.0176, 0.0648], [0.0782, 0.2384, 0.5647], [0.768, 0.807, 0.791], [0.871, 0.434, 0.216]]) for (const ex of [1, 1.25, 0.5]) {
    const back = agxLook(agxInverse(c, ex, ON), ex, ON);
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(back[k] - c[k]) < 2e-3, `${c} at ${ex}: ${back}`);
  }
});

test('fitShadow: the bias follows the texel size (twice the map = half the offsets)', () => {
  const light = s => ({ shadow: { camera: { left: -100, right: 100, near: 1, far: 801 }, mapSize: { x: s }, bias: 0, normalBias: 0 } });
  const a = light(1024), b = light(2048);
  fitShadow(a); fitShadow(b);
  assert.ok(Math.abs(a.shadow.normalBias / b.shadow.normalBias - 2) < 1e-9);
  assert.ok(a.shadow.bias < 0 && Math.abs(a.shadow.bias / b.shadow.bias - 2) < 1e-9);
  // a 0.15 m pole is wider than the normal offset at 2048 over 200 m: its shadow stays attached
  assert.ok(b.shadow.normalBias < 0.15, `normal bias ${b.shadow.normalBias}`);
  const leaves = light(2048); fitShadow(leaves, { k: 2.5 }); assert.ok(leaves.shadow.normalBias > b.shadow.normalBias * 2);
});

test('defaults: phones get no AO, at most two cascades and smaller maps; desktop High gets AO and three', () => {
  const p = lightingDefaults('high', true), d = lightingDefaults('high', false), m = lightingDefaults('medium', false), l = lightingDefaults('low', false);
  assert.equal(p.ao, false); assert.ok(p.cascades <= 2); assert.equal(p.mapSize, 1024);
  assert.equal(d.ao, true); assert.equal(d.cascades, 3); assert.equal(d.mapSize, 2048);
  assert.equal(m.ao, false); assert.equal(l.cascades, 0);
});

test('the shader parts: AgX look, height fog and cascades are in the module, and the kits use it (no ACES left)', () => {
  const src = readFileSync(new URL('shared/lighting.js', ROOT), 'utf8');
  for (const s of ['CustomToneMapping', 'lookTone', 'lookFog', 'vFogWorld', 'CSM_CASCADES', 'GTAOPass', 'setGBuffer']) assert.ok(src.includes(s), s);
  const pages = ['roadkit/js/view.js', 'drivekit/js/page.js', 'realmkit/js/view.js', 'realmkit/js/page.js', 'treekit/js/page.js', 'biomekit/js/page.js', 'waterkit/js/page.js', 'transitkit/js/view.js', 'planetkit/js/page.js', 'prototypes/eugene/js/render/view.js'];
  for (const p of pages) {
    const s = readFileSync(new URL(p, ROOT), 'utf8');
    assert.ok(/shared\/lighting\.js/.test(s), `${p} imports shared/lighting.js`);
    assert.ok(!/ACESFilmicToneMapping/.test(s), `${p} has no ACES left`);
  }
});
