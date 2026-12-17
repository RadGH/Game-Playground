// R6.7: flat-colour enemies. actors.js tints bodies with an emissive colour (hit flash, wind-up tell, burn, calm, ice);
// three.js adds that as ONE flat colour, and over the dark fal / Model Library / Tabard paintings it hid the painting
// (R5's burning Rook Thug drew as a flat tan figure). js/render/glow.js makes the emissive light the painting instead.
// These check the patch lands in every body material kind (and chains with a recolour), and — in plain maths — that
// every tint the game uses keeps a painting's light / dark contrast on a night street, where the flat add lost it.
//   node --test prototypes/wyrmroad/tests/render/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('../../../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { paintedGlow, glowRgb, GLOW } = await import('../../js/render/glow.js');
const { recolourBody } = await import('../../../../model-library/js/recolour.js');
const { prepMats } = await import('../../js/render/hd.js');

/** Run a material's onBeforeCompile on its own built-in shader text; → the fragment shader three would compile. */
function compiled(m, lib) {
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib[lib].vertexShader, fragmentShader: THREE.ShaderLib[lib].fragmentShader };
  m.onBeforeCompile(sh, null);
  return sh.fragmentShader;
}

test('every lit body material gets the painted glow, once, with its own program key', () => {
  for (const [Mat, lib] of [[THREE.MeshLambertMaterial, 'lambert'], [THREE.MeshStandardMaterial, 'standard'], [THREE.MeshToonMaterial, 'toon'], [THREE.MeshPhongMaterial, 'phong']]) {
    const m = new Mat({ map: new THREE.Texture() });
    const before = m.customProgramCacheKey();
    paintedGlow(m); paintedGlow(m);
    const fs = compiled(m, lib);
    assert.equal(fs.split('wr painted glow').length - 1, 1, `${lib}: patched exactly once`);
    assert.ok(fs.indexOf('wr painted glow') > fs.indexOf('#include <map_fragment>'), `${lib}: after the painting is read`);
    assert.match(fs, /totalEmissiveRadiance \*= [\d.]+ \+ [\d.]+ \* diffuseColor\.rgb/);
    assert.notEqual(m.customProgramCacheKey(), before, `${lib}: its own program (no clash with an unpatched one)`);
    assert.ok(m.userData.wrGlow);
  }
  // left alone: no emissive (basic, outlines), a picture already in the emissive slot, shader materials
  const basic = new THREE.MeshBasicMaterial(); paintedGlow(basic); assert.ok(!basic.userData.wrGlow);
  const own = new THREE.MeshLambertMaterial({ emissiveMap: new THREE.Texture() }); paintedGlow(own); assert.ok(!own.userData.wrGlow);
  const sm = new THREE.ShaderMaterial(); paintedGlow(sm); assert.ok(!sm.userData.wrGlow);
});

test('the glow chains with a recolour: the recoloured painting is what glows', () => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial({ map: new THREE.Texture() }));
  const g = new THREE.Group(); g.add(mesh);
  recolourBody(g, { hue: '#5a78a8', mix: 0.55 });
  const m = mesh.material; paintedGlow(m);
  const fs = compiled(m, 'lambert');
  assert.ok(fs.includes('dmRcHue') && fs.includes('wr painted glow'), 'both patches');
  assert.ok(fs.indexOf('diffuseColor.rgb = mix(dmC') < fs.indexOf('wr painted glow'), 'recolour first, then the glow reads it');
  assert.match(m.customProgramCacheKey(), /dmRecol.*\|wrGlow$/);
});

test('hd.js prepMats patches every body material (fal, Model Library, Tabard, held props) but not the outline', () => {
  const obj = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial({ map: new THREE.Texture() }));
  const prop = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }));
  const hull = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ side: THREE.BackSide })); hull.userData.outline = true;
  obj.add(body, prop, hull);
  const mats = prepMats(obj);
  assert.equal(mats.length, 2);
  for (const m of mats) { assert.ok(m.userData.wrGlow, m.type); assert.ok(m.alphaHash); }
  assert.ok(!hull.material.userData.wrGlow);
});

test('every tint keeps the painting readable on a night street (the flat add did not)', () => {
  // the tints actors.js uses at their strongest (linear emissive × intensity)
  const lin = (hex, k) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };
  const TINTS = {
    'hit flash': lin('#ffffff', 0.26), 'hero hurt': lin('#ff5a4a', 0.26), 'wind-up tell': lin('#ff6a3a', 0.42), 'ally tell': lin('#ffd36a', 0.42),
    burn: [0.5, 0.225, 0.05], calm: lin('#fff0c8', 0.18), ice: lin('#1a4a8a', 0.35), 'hit-me pulse': lin('#ffe08a', 0.2),
  };
  // a fal painting's dark coat and its skin (linear), lit as on a night street (Saltmere) and in daylight (Millbrook)
  const dark = [0.035, 0.028, 0.022], light = [0.45, 0.3, 0.22];
  const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  for (const [where, L] of [['night', 0.9], ['day', 2.6]]) {
    const plain = lum(glowRgb(light, [0, 0, 0], L)) / lum(glowRgb(dark, [0, 0, 0], L));
    for (const [name, e] of Object.entries(TINTS)) {
      const now = lum(glowRgb(light, e, L)) / lum(glowRgb(dark, e, L));
      const flat = lum(glowRgb(light, e, L, false)) / lum(glowRgb(dark, e, L, false));
      // the painting keeps at least 60 % of its own light / dark contrast under any tint
      assert.ok(now >= plain * 0.6, `${where} ${name}: contrast ${now.toFixed(1)} of ${plain.toFixed(1)}`);
      // and the tint still shows: the light parts brighten by at least 8 %
      assert.ok(lum(glowRgb(light, e, L)) >= lum(glowRgb(light, [0, 0, 0], L)) * 1.08 || name === 'ice', `${where} ${name}: visible`);
      if (where === 'night' && name !== 'ice' && name !== 'calm' && name !== 'hit-me pulse') assert.ok(flat < plain * 0.45, `${where} ${name}: the old flat add flattened it (${flat.toFixed(1)} of ${plain.toFixed(1)})`);
    }
  }
  assert.ok(GLOW.floor > 0 && GLOW.floor < 0.3, 'a little of the colour stays on black paint');
});
