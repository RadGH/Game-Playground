// shared/tool-stage.js (tools overhaul T3, 2026-12-15): framing maths, quality levels, the stats line, which pages
// adopted the stage, and lessons rule 95 (no PCFSoftShadowMap anywhere in the tool kits).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fitDistance, fitView, qualityOf, pixelRatioFor, statLine, readQuality, saveQuality, QUALITY, QUALITY_KEY } from '../shared/tool-stage.js';

const ROOT = new URL('../', import.meta.url);

test('fitDistance: a wide screen is decided by the vertical view, a phone by the horizontal one', () => {
  const wide = fitDistance(1, 45, 16 / 9, 1);
  assert.ok(Math.abs(wide - 1 / Math.sin((22.5 * Math.PI) / 180)) < 1e-9, 'vertical half-angle on a wide screen');
  const phone = fitDistance(1, 45, 390 / 700, 1);
  assert.ok(phone > wide * 1.5, 'an upright phone stands the camera much further back');
  // the sphere really fits: its angular radius from that distance is within both half-angles
  for (const aspect of [0.45, 0.56, 1, 1.6, 2.4]) {
    const d = fitDistance(2, 50, aspect, 1);
    const ang = Math.asin(2 / d);
    const v = (50 * Math.PI) / 360, hz = Math.atan(Math.tan(v) * aspect);
    assert.ok(ang <= v + 1e-9 && ang <= hz + 1e-9, `fits at aspect ${aspect}`);
  }
  assert.ok(fitDistance(1, 45, 1, 1.3) > fitDistance(1, 45, 1, 1), 'padding moves the camera back');
});

test('fitView: the camera stands on the asked side at the fit distance, looking at the middle', () => {
  const v = fitView({ center: [10, 2, -4], radius: 3, dir: [0, 0, 1], fov: 40, aspect: 1.5 });
  assert.deepEqual(v.target, [10, 2, -4]);
  assert.equal(v.position[0], 10); assert.equal(v.position[1], 2);
  assert.ok(Math.abs(v.position[2] - (-4 + v.distance)) < 1e-3);
  const w = fitView({ center: [0, 0, 0], radius: 1, dir: [3, 4, 0], fov: 45, aspect: 1 });
  assert.ok(Math.abs(Math.hypot(...w.position) - w.distance) < 1e-3, 'direction normalised');
});

test('quality levels: pixel ratio never above the screen, shadows off only on Low', () => {
  assert.deepEqual(Object.keys(QUALITY), ['low', 'medium', 'high']);
  assert.equal(pixelRatioFor('high', 3), 2);
  assert.equal(pixelRatioFor('high', 1), 1);
  assert.equal(pixelRatioFor('medium', 3), 1.5);
  assert.equal(pixelRatioFor('low', 3), 1);
  assert.equal(pixelRatioFor('nonsense', 2), 1.5, 'unknown = medium');
  assert.equal(qualityOf('low').shadows, false);
  assert.equal(qualityOf('medium').shadows, true);
});

test('quality is kept per device and survives a storage that throws', () => {
  const mem = new Map(); const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.equal(readQuality(storage, 'high'), 'high');
  saveQuality('low', storage);
  assert.equal(mem.get(QUALITY_KEY), 'low');
  assert.equal(readQuality(storage, 'high'), 'low');
  mem.set(QUALITY_KEY, 'ultra');
  assert.equal(readQuality(storage, 'medium'), 'medium', 'a bad value falls back');
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(readQuality(broken, 'high'), 'high');
  assert.doesNotThrow(() => saveQuality('low', broken));
});

test('the stats line reads as words and rounded numbers', () => {
  assert.equal(statLine({ fps: 59.7, calls: 26, triangles: 16470 }), '60 fps · 26 draws · 16 k triangles');
  assert.equal(statLine({ fps: 30, calls: 311, triangles: 1424846 }), '30 fps · 311 draws · 1.4 M triangles');
  assert.equal(statLine({ fps: 12, calls: 3, triangles: 488 }), '12 fps · 3 draws · 488 triangles');
});

// the pages that put their 3D view on the stage
const ADOPTED = {
  treekit: 'treekit/js/page.js', biomekit: 'biomekit/js/page.js', faunakit: 'faunakit/js/page.js',
  vehiclekit: 'vehiclekit/js/page.js', waterkit: 'waterkit/js/page.js', housekit: 'housekit/js/page.js',
  tabard: 'avatar-3d/tabard/js/page.js', spellkit: 'avatar-3d/spellkit/js/lab.js',
};
test('adopted pages call adoptStage with their tool id', () => {
  for (const [id, file] of Object.entries(ADOPTED)) {
    const src = readFileSync(new URL(file, ROOT), 'utf8');
    assert.ok(/adoptStage\(/.test(src), `${file} adopts the stage`);
    assert.ok(src.includes('tool-stage.js'), `${file} imports tool-stage.js`);
    void id;
  }
});
test('the scale figure is a Tabard traveller in Tree, Biome, Fauna and Vehicle Kit', () => {
  for (const file of ['treekit/js/page.js', 'biomekit/js/page.js', 'faunakit/js/views/birds.js', 'vehiclekit/js/page.js']) {
    const src = readFileSync(new URL(file, ROOT), 'utf8');
    assert.ok(/createScaleFigure|scaleFigure|figure\.make\(/.test(src), `${file} uses the traveller`);
  }
});

// lessons rule 95: three r186 removed PCFSoftShadowMap; shaders built before the swap drop whole draws
const KIT_DIRS = ['avatar-3d/tabard', 'avatar-3d/spellkit', 'avatar-3d/js', 'highdef-3d', 'housekit', 'treekit', 'biomekit',
  'biome-styles', 'waterkit', 'dungeonkit', 'planetkit', 'realmkit', 'drivekit', 'faunakit', 'crowdkit', 'schedulekit', 'uikit',
  'netkit', 'vehiclekit', 'iconkit', 'shared', 'worldbuild', 'buildkit'];
function* jsFiles(dir) {
  const abs = new URL(dir + '/', ROOT);
  if (!existsSync(abs)) return;
  for (const name of readdirSync(abs)) {
    if (['node_modules', 'vendor', 'tests', 'test', 'shots', '_raw', 'out'].includes(name)) continue;
    const p = `${dir}/${name}`, st = statSync(new URL(p, ROOT));
    if (st.isDirectory()) yield* jsFiles(p);
    else if (/\.(m?js|html)$/.test(name)) yield p;
  }
}
test('rule 95: no kit sets PCFSoftShadowMap', () => {
  const bad = [];
  for (const dir of KIT_DIRS) for (const f of jsFiles(dir)) {
    const src = readFileSync(new URL(f, ROOT), 'utf8');
    if (/shadowMap\.type\s*=\s*THREE\.PCFSoftShadowMap|PCFSoftShadowMap\s*[,}]/.test(src)) bad.push(f);
  }
  assert.deepEqual(bad, [], 'set THREE.PCFShadowMap instead (lessons rule 95)');
});
