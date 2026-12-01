// Biome Kit — the models (three.js in node): every kind builds for several seeds at every detail level without NaN,
// stands on its origin with its base at or below the ground, gets cheaper with lower detail, and its saved colliders
// (data/props.json looks, from tools/measure.mjs) are what is drawn (lessons rule 22).  node --test biomekit/tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { propGeometry, measureModel, bodyHeight } = await import('../js/props/index.js');
const { PROPS, LOOKS } = await import('../js/data.js');
const kit = await import('../js/kit.js');

const kinds = Object.entries(PROPS.kinds);
const tris = g => g.getAttribute('position').count / 3;

test('a wide catalogue: rocks first, then plants, remains and ground patches', () => {
  const by = g => kinds.filter(([, p]) => p.group === g).length;
  assert.ok(kinds.length >= 55, `${kinds.length} kinds`);
  assert.ok(by('rocks') >= 25, `${by('rocks')} rock kinds`);
  assert.ok(by('plants') >= 10 && by('remains') >= 10 && by('ground') >= 6);
  for (const [k, p] of kinds) {
    assert.ok(p.label && !p.label.includes('_'), `${k}: a plain label`);
    assert.ok(['rock', 'glowrock', 'ice', 'prop', 'glow', 'plant', 'soft'].includes(p.material), `${k}: material`);
    assert.ok(['upright', 'slope', 'decal'].includes(p.align), `${k}: align`);
    assert.equal(p.looks?.length, LOOKS, `${k}: measured looks (run tools/measure.mjs)`);
  }
});

test('every kind builds for several seeds at every level: no NaN, base at or below the ground, cheaper when lower', () => {
  for (const [kind, P] of kinds) {
    for (let look = 0; look < LOOKS + 2; look++) {
      const t = [];
      for (const lod of [0, 1, 2]) {
        const { geometry } = propGeometry(kind, { look, lod });
        const p = geometry.getAttribute('position').array;
        let minY = Infinity, maxY = -Infinity;
        for (let i = 0; i < p.length; i++) assert.ok(Number.isFinite(p[i]), `${kind} look ${look} lod ${lod}: a NaN`);
        for (let i = 1; i < p.length; i += 3) { minY = Math.min(minY, p[i]); maxY = Math.max(maxY, p[i]); }
        assert.ok(maxY > 0, `${kind}: stands above the ground`);
        // grows out of the ground, never set on top of it (a flat ground patch lies a hair above to avoid flicker)
        assert.ok(minY <= (P.align === 'decal' ? 0.03 : 1e-6), `${kind} look ${look} lod ${lod}: lowest point ${minY.toFixed(3)} is above the ground`);
        assert.ok(minY > -0.5 * maxY - 0.05, `${kind}: not mostly buried`);
        for (const k of ['normal', 'uv', 'color', 'aWind']) assert.ok(geometry.getAttribute(k), `${kind}: has ${k}`);
        t.push(tris(geometry));
      }
      assert.ok(t[0] >= t[2], `${kind} look ${look}: High (${t[0]}) is no cheaper than Low (${t[2]})`);
    }
  }
});

test('colliders = drawn: the saved colliders hold every part a walker meets, and are no bigger than it', () => {
  for (const [kind, P] of kinds) {
    if (!P.solid) continue;
    for (let look = 0; look < LOOKS; look++) {
      const saved = P.looks[look], cols = saved.cols.map(([x, z, r]) => [x * P.ref, z * P.ref, r * P.ref]);
      assert.ok(cols.length > 0, `${kind}: has colliders`);
      const { geometry } = propGeometry(kind, { look, lod: 0 });
      const fresh = measureModel([0, 1, 2].map(lod => propGeometry(kind, { look, lod }).geometry), P.ref);
      assert.ok(Math.abs(fresh.h - saved.h) < 0.01, `${kind} look ${look}: saved height is stale (run tools/measure.mjs)`);
      const p = geometry.getAttribute('position').array, by = bodyHeight(saved.h * P.ref), tol = 0.03 * P.ref + 0.02;
      let far = 0;
      for (let i = 0; i < p.length; i += 3) {
        if (p[i + 1] > by) continue;
        const inside = cols.some(([x, z, r]) => Math.hypot(p[i] - x, p[i + 2] - z) <= r + tol);
        assert.ok(inside, `${kind} look ${look}: a drawn part at ${p[i].toFixed(2)}, ${p[i + 2].toFixed(2)} is outside every collider`);
        far = Math.max(far, Math.hypot(p[i], p[i + 2]));
      }
      const reach = cols.reduce((m, [x, z, r]) => Math.max(m, Math.hypot(x, z) + r), 0);
      let farAll = far;
      for (const lod of [1, 2]) { const q = propGeometry(kind, { look, lod }).geometry.getAttribute('position').array; for (let i = 0; i < q.length; i += 3) if (q[i + 1] <= by) farAll = Math.max(farAll, Math.hypot(q[i], q[i + 2])); }
      far = farAll;
      assert.ok(reach <= far * 1.3 + tol, `${kind} look ${look}: colliders reach ${reach.toFixed(2)} m, the model only ${far.toFixed(2)} m`);
      // the lower levels draw the same thing with fewer faces: nothing outside the colliders, and not much smaller
      for (const lod of [1, 2]) {
        const q = propGeometry(kind, { look, lod }).geometry.getAttribute('position').array;
        let farL = 0, out = 0, low = 0;
        for (let i = 0; i < q.length; i += 3) {
          if (q[i + 1] > by) continue;
          low++; farL = Math.max(farL, Math.hypot(q[i], q[i + 2]));
          if (!cols.some(([x, z, r]) => Math.hypot(q[i] - x, q[i + 2] - z) <= r + tol * 2)) out++;
        }
        assert.ok(out <= low * 0.02, `${kind} look ${look} lod ${lod}: ${out} of ${low} low points outside the colliders`);
        assert.ok(farL >= far * 0.75 - tol, `${kind} look ${look} lod ${lod}: drawn ${farL.toFixed(2)} m, colliders made for ${far.toFixed(2)} m`);
      }
    }
  }
});

test('kit.js: the one door offers the whole API', () => {
  for (const fn of ['biomeList', 'getBiome', 'propKinds', 'planBiome', 'pickBiome', 'rankBiomes', 'planRegion', 'groundBlend', 'fromAlias', 'buildBiome', 'buildProps', 'makeProp', 'makeGround', 'QUALITY_LOD'])
    assert.ok(kit[fn] !== undefined, `kit.js exports ${fn}`);
  const plan = kit.planBiome('badlands', { size: 60, seed: 2 });
  assert.ok(plan.rocks.length > 0);
});
