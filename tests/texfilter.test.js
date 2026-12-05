// shared/texfilter.js — the Crisp / Smooth texture setting (owner O9 2026-12-05). Real three.js objects, no browser.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.js';
import {
  CRISP, SMOOTH, F, CRISP_MIN, getTextureFilter, setTextureFilter, onTextureFilter, applyTextureFilter, markPainted,
  markSmooth, isPaintedTexture, filterTexture, trackTextureFilter, textureFilterStats, _resetTextureFilter,
} from '../shared/texfilter.js';

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
beforeEach(() => { mem.clear(); _resetTextureFilter(); });

const pic = () => ({ width: 4, height: 4 });   // a stand-in picture (three only needs width / height here)
const tex = () => new THREE.Texture(pic());

test('the constants match three.js', () => {
  assert.equal(F.NEAREST, THREE.NearestFilter); assert.equal(F.LINEAR, THREE.LinearFilter);
  assert.equal(F.NEAREST_MIP_LINEAR, THREE.NearestMipmapLinearFilter); assert.equal(F.LINEAR_MIP_LINEAR, THREE.LinearMipmapLinearFilter);
  assert.equal(CRISP_MIN, THREE.LinearMipmapLinearFilter, 'far away stays mipmapped and blended (no shimmer)');
});

test('Crisp is the default, the choice is stored, junk is refused', () => {
  assert.equal(getTextureFilter(), CRISP);
  setTextureFilter(SMOOTH);
  _resetTextureFilter();                 // a new page load reads it back
  assert.equal(getTextureFilter(), SMOOTH);
  assert.throws(() => setTextureFilter('blurry'));
  mem.set('playground:texfilter:v1:mode', '"nonsense"'); _resetTextureFilter();
  assert.equal(getTextureFilter(), CRISP, 'an unreadable stored value falls back to Crisp');
});

test('a character model: colour pictures go crisp, normal / rough maps stay smooth, and back again', () => {
  const map = tex(), normal = tex(), rough = tex(), glow = tex();
  const mat = new THREE.MeshStandardMaterial({ map, normalMap: normal, roughnessMap: rough, emissiveMap: glow });
  const root = new THREE.Group(); root.add(new THREE.Mesh(new THREE.BoxGeometry(), mat));
  assert.equal(applyTextureFilter(root, CRISP), 2);
  assert.equal(map.magFilter, THREE.NearestFilter); assert.equal(glow.magFilter, THREE.NearestFilter);
  assert.equal(map.minFilter, THREE.LinearMipmapLinearFilter);
  assert.equal(normal.magFilter, THREE.LinearFilter); assert.equal(rough.magFilter, THREE.LinearFilter);
  assert.equal(applyTextureFilter(root, CRISP), 0, 'safe to run more than once');
  assert.deepEqual(textureFilterStats(), { mode: CRISP, textures: 2, crisp: 2, smooth: 0 }, 'swept textures are remembered');
  setTextureFilter(SMOOTH);
  assert.equal(map.magFilter, THREE.LinearFilter, 'a change reaches swept textures at once, before the next sweep');
  setTextureFilter(CRISP);
  assert.equal(applyTextureFilter(root, SMOOTH), 2);
  assert.equal(map.magFilter, THREE.LinearFilter); assert.equal(map.minFilter, THREE.LinearMipmapLinearFilter);
});

test('a texture already on the GPU is re-sent so the change shows live; one still loading is not', () => {
  const sent = tex(); sent.needsUpdate = true; const v = sent.version;
  filterTexture(sent, CRISP);
  assert.ok(sent.version > v, 'uploaded texture flagged for re-upload');
  const loading = new THREE.Texture();  // no picture yet
  filterTexture(loading, CRISP);
  assert.equal(loading.version, 0); assert.equal(loading.magFilter, THREE.NearestFilter, 'it uploads crisp when it arrives');
});

test('left smooth: shader materials, sprites, data / render-target textures, marked text, authored-nearest pictures', () => {
  const shader = new THREE.ShaderMaterial({ uniforms: {} }); shader.map = tex();
  const sprite = new THREE.SpriteMaterial({ map: tex() });
  const data = new THREE.DataTexture(new Uint8Array(16), 2, 2);
  const rt = new THREE.WebGLRenderTarget(4, 4).texture;
  const label = markSmooth(tex());
  const pixel = tex(); pixel.magFilter = THREE.NearestFilter;
  assert.equal(isPaintedTexture(shader.map, shader, 'map'), false);
  assert.equal(isPaintedTexture(sprite.map, sprite, 'map'), false);
  assert.equal(isPaintedTexture(data), false);
  assert.equal(isPaintedTexture(rt), false);
  assert.equal(isPaintedTexture(label), false);
  assert.equal(isPaintedTexture(pixel), false);
  const textMat = markSmooth(new THREE.MeshBasicMaterial({ map: tex() }));
  assert.equal(applyTextureFilter([shader, sprite, textMat, label, pixel], CRISP), 0);
  applyTextureFilter([shader, sprite, textMat, label, pixel], SMOOTH);
  assert.equal(pixel.magFilter, THREE.NearestFilter, 'an authored pixel-art texture keeps its choice in Smooth too');
});

test('markPainted: a kit atlas in its own shader (even a data texture) follows the setting live', () => {
  const atlas = new THREE.DataTexture(new Uint8Array(16), 2, 2); atlas.magFilter = THREE.NearestFilter;
  atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.generateMipmaps = true;
  markPainted(atlas);
  assert.equal(atlas.magFilter, THREE.NearestFilter);
  setTextureFilter(SMOOTH);
  assert.equal(atlas.magFilter, THREE.LinearFilter, 'a crisp-authored painted atlas blends in Smooth');
  setTextureFilter(CRISP);
  assert.equal(atlas.magFilter, THREE.NearestFilter);
});

test('a texture without mips keeps its own shrink filter', () => {
  const t = tex(); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  filterTexture(t, CRISP, true);
  assert.equal(t.minFilter, THREE.LinearFilter); assert.equal(t.magFilter, THREE.NearestFilter);
});

test('listeners hear a change once; trackTextureFilter picks up models that load later and sweeps after a change', () => {
  const heard = []; const off = onTextureFilter(m => heard.push(m));
  setTextureFilter(CRISP); setTextureFilter(SMOOTH); setTextureFilter(SMOOTH);
  assert.deepEqual(heard, [SMOOTH]); off();
  setTextureFilter(CRISP);
  const scene = new THREE.Scene(); const keep = trackTextureFilter(scene, { every: 1000 });
  keep.tick(0);
  const late = tex(); scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial({ map: late })));
  assert.equal(keep.tick(10), 0, 'not yet: sweeps are spaced out');
  assert.equal(keep.tick(1200), 1); assert.equal(late.magFilter, THREE.NearestFilter);
  setTextureFilter(SMOOTH);
  assert.equal(late.magFilter, THREE.LinearFilter, 'a swept texture changes with the setting at once');
  const later = tex(); scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial({ map: later })));
  setTextureFilter(CRISP);
  assert.equal(keep.tick(1201), 1, 'and a change sweeps at once (one not seen yet)'); assert.equal(later.magFilter, THREE.NearestFilter);
  keep.dispose();
});

test('left smooth unless marked: code-drawn canvases (glows, labels), additive flames, see-through decals', () => {
  const glow = new THREE.CanvasTexture({ width: 64, height: 64 });
  const flameMat = new THREE.MeshBasicMaterial({ map: tex(), blending: THREE.AdditiveBlending });
  const decalMat = new THREE.MeshBasicMaterial({ map: tex(), transparent: true, depthWrite: false });
  const solid = new THREE.MeshBasicMaterial({ map: glow });
  assert.equal(applyTextureFilter([flameMat, decalMat, solid], CRISP), 0);
  assert.equal(glow.magFilter, THREE.LinearFilter);
  const face = markPainted(new THREE.CanvasTexture({ width: 64, height: 64 }));   // Tabard's painted face canvas
  const faceMat = new THREE.MeshLambertMaterial({ map: face, transparent: true, depthWrite: false });
  assert.equal(isPaintedTexture(face, faceMat, 'map'), true, 'a marked painted canvas goes crisp even as a see-through layer');
  assert.equal(face.magFilter, THREE.NearestFilter);
});

test('materials in arrays and shared materials are handled once', () => {
  const map = tex(); const mat = new THREE.MeshBasicMaterial({ map });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(), [mat, mat]), new THREE.Mesh(new THREE.BoxGeometry(), mat));
  assert.equal(applyTextureFilter(g, CRISP), 1);
});
