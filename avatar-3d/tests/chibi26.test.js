import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('./three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { SkinBuilder } = await import('../js/chibi2-geometry.js');
const { createChibi2Character } = await import('../js/chibi2.js');
const { createChibi26Character } = await import('../js/chibi26.js');
const { CHIBI26_ALL_ANIMS } = await import('../js/chibi26-motion.js');
const { normalizeForChibi26 } = await import('../js/chibi26-adapter.js');
const { svgPortrait } = await import('../js/chibi26-portrait.js');
const { createMount, mountSpecFor, seatRider } = await import('../js/mounts.js');
const { createVehicle } = await import('../js/vehicles.js');
const { metrics } = await import('../js/chibi26-metrics.js');
const { CHIBI2_RACE_IDS } = await import('../js/chibi2-races.js');
const { CHIBI25_OPTIONS } = await import('../js/chibi25-options.js');
const { PARTS } = await import('../../avatar-2d/js/parts/index.js');
const { dressAs } = await import('../js/class-outfits.js');
const { G5_SLOT_IDS } = await import('../js/chibi2-gear5-ids.js');
const { v2Looks, hashActor } = await import('../../tools/chibi2-v2-baseline.mjs');

test('M0 2.5 hashes remain stable', async () => {
  const expected = JSON.parse(readFileSync(new URL('./fixtures/chibi25-hashes.json', import.meta.url)));
  const looks = await v2Looks();
  assert.equal(Object.keys(expected).length, Object.keys(looks).length);
  for (const [key, look] of Object.entries(looks)) {
    const a = await createChibi2Character(look, { v25: true });
    assert.equal(hashActor(a), expected[key], key);
    const b = await createChibi26Character(look);
    assert.equal(b.stats().meshes, 2, `2.6 merged meshes: ${key}`);
    assert.ok(b.stats().triangles <= 8306 * 1.5, `2.6 budget: ${key}: ${b.stats().triangles}`);
    a.dispose(); b.dispose();
  }
});

test('M1 body builds all races near five heads tall within the top-detail triangle budget', async () => {
  const maxTriangles = 8306 * 1.5;
  for (const race of CHIBI2_RACE_IDS) {
    const actor = await createChibi26Character({ body: { race, form: 'masc', height: 0.5, width: 0.5, headSize: 0.5 } });
    const m = metrics(actor);
    assert.ok(m.height / m.headHeight >= 4.5 && m.height / m.headHeight <= 5.5, `${race}: ${(m.height / m.headHeight).toFixed(2)}`);
    assert.ok(actor.stats().triangles <= maxTriangles, `${race}: ${actor.stats().triangles}`);
    assert.equal(actor.stats().meshes, 2, `${race}: 2 merged skinned meshes`);
    const top = actor.stats().triangles;
    actor.setLod(1); assert.ok(actor.stats().triangles / top >= 0.45 && actor.stats().triangles / top <= 0.55, `${race} LOD1`);
    actor.setLod(2); assert.ok(actor.stats().triangles / top >= 0.16 && actor.stats().triangles / top <= 0.24, `${race} LOD2`);
    actor.setLod(0);
    actor.dispose();
  }
});

test('M1 default human proportions fall inside adult fit target ranges', async () => {
  const actor = await createChibi26Character({ body: { race: 'human', form: 'masc', height: 0.5, width: 0.5, headSize: 0.5 } });
  const m = metrics(actor);
  assert.ok(m.height >= 1.70 && m.height <= 1.80, `height ${m.height}`);
  assert.ok(m.hipHeight >= 0.83 && m.hipHeight <= 0.98, `hip ${m.hipHeight}`);
  assert.ok(m.eyeHeight >= 1.55 && m.eyeHeight <= 1.75, `eye ${m.eyeHeight}`);
  assert.ok(m.shoulderWidth >= 0.36 && m.shoulderWidth <= 0.48, `shoulders ${m.shoulderWidth}`);
  assert.ok(m.armReach >= 0.60 && m.armReach <= 0.76, `reach ${m.armReach}`);
  assert.ok(m.legLength >= 0.78 && m.legLength <= 0.98, `leg ${m.legLength}`);
  actor.dispose();
});

test('M1 masc/fem forms keep the height and change shoulder proportion', async () => {
  const build = async form => createChibi26Character({ body: { race: 'human', form, height: 0.5, width: 0.5, headSize: 0.5, round: 0.4, cheeks: true } });
  const masc = await build('masc'), fem = await build('fem');
  assert.equal(masc.metrics().totalHeight, fem.metrics().totalHeight);
  assert.ok(metrics(fem).shoulderWidth < metrics(masc).shoulderWidth);
  const fallback = await createChibi26Character({ body: { race: 'human' } });
  assert.equal(fallback.parts.hips.name, 'hips');
  masc.dispose(); fem.dispose(); fallback.dispose();
});

test('M2 every 2.5 face and hair id builds in 2.6 with the same two-mesh budget', async () => {
  const base = { body: { race: 'human', form: 'masc' }, top: { id: 'tshirt' }, bottom: { id: 'pants' }, shoes: { id: 'boots' } };
  for (const [slot, options] of Object.entries(CHIBI25_OPTIONS.face)) for (const id of options.ids) {
    assert.ok(PARTS[slot]?.[id], `unregistered ${slot}.${id}`);
    const actor = await createChibi26Character({ ...base, [slot]: { id } });
    assert.equal(actor.stats().meshes, 2, `${slot}.${id}`);
    assert.ok(actor.stats().triangles <= 8306 * 1.5, `${slot}.${id}: ${actor.stats().triangles}`);
    actor.dispose();
  }
  for (const pupil of CHIBI25_OPTIONS.fields.eyes.pupil.ids) for (const iris of CHIBI25_OPTIONS.fields.eyes.iris.ids) {
    const actor = await createChibi26Character({ ...base, eyes: { id: 'round', pupil, iris } }); actor.dispose();
  }
});

test('M2 blinking and look-at remain bone driven on the new head', async () => {
  const actor = await createChibi26Character({ body: { race: 'human', form: 'fem' }, eyes: { id: 'round' } });
  actor.setBlink(1); actor.update(0.016); assert.equal(actor.eyes.blink, 1);
  actor.setBlink(0); actor.lookAt(new THREE.Vector3(4, 1.55, 1), { head: 0.25 });
  for (let i = 0; i < 12; i++) actor.update(1 / 60);
  assert.ok(Number.isFinite(actor.parts.head.rotation.y));
  actor.dispose();
});

test('M3 every registered top, bottom, shoe and class outfit builds on the 2.6 body', async () => {
  const data = JSON.parse(readFileSync(new URL('../../avatar-2d/data/presets.json', import.meta.url)));
  const base = data.presets[0].avatar;
  for (const slot of ['top', 'bottom', 'shoes']) for (const id of Object.keys(PARTS[slot])) {
    const actor = await createChibi26Character({ ...base, [slot]: { ...(base[slot] || {}), id } });
    assert.equal(actor.stats().meshes, 2, `${slot}.${id}`);
    assert.ok(actor.stats().triangles <= 8306 * 1.5, `${slot}.${id}: ${actor.stats().triangles}`);
    actor.dispose();
  }
  const classes = JSON.parse(readFileSync(new URL('../data/class-outfits.json', import.meta.url))).classes;
  for (const [id, outfit] of Object.entries(classes)) {
    const actor = await createChibi26Character(dressAs(base, outfit));
    assert.equal(actor.stats().meshes, 2, `class outfit ${id}`);
    assert.ok(actor.stats().triangles <= 8306 * 1.5, `class outfit ${id}: ${actor.stats().triangles}`);
    actor.dispose();
  }
});

test('M4 every hat, held item, off-hand item, cape, pack, decor and accessory builds on the 2.6 rig', async () => {
  const base = JSON.parse(readFileSync(new URL('../../avatar-2d/data/presets.json', import.meta.url))).presets[0].avatar;
  for (const slot of ['hat', 'held', 'offhand', 'cape', 'decor', 'accessory']) {
    const ids = [...new Set([...Object.keys(PARTS[slot] || {}), ...(G5_SLOT_IDS[slot] || [])])];
    for (const id of ids) {
      const look = { ...base, [slot]: { ...(base[slot] || {}), id } };
      if (slot === 'held') look.offhand = { id: 'shield' };
      if (slot === 'offhand') look.held = { id: 'sword' };
      const actor = await createChibi26Character(look);
      assert.equal(actor.stats().meshes, 2, `${slot}.${id}`);
      assert.ok(actor.stats().triangles <= 8306 * 1.5, `${slot}.${id}: ${actor.stats().triangles}`);
      for (const clip of ['idle', 'attack', 'guard', 'cast']) { actor.setAnim(clip, 0, true); actor.update(0.08); }
      actor.skeleton.bones.forEach(b => assert.ok(Number.isFinite(b.position.x + b.position.y + b.position.z), `${slot}.${id}: ${b.name}`));
      actor.dispose();
    }
  }
});

test('M5 2.6 catalog registers every legacy optional clip plus metric seated and drive poses', async () => {
  const actor = await createChibi26Character({ body: { race: 'human', form: 'masc' } }, { anims: CHIBI26_ALL_ANIMS });
  assert.ok(CHIBI26_ALL_ANIMS.includes('walk'));
  assert.ok(CHIBI26_ALL_ANIMS.includes('dualSlashR'));
  assert.ok(CHIBI26_ALL_ANIMS.includes('profMine'));
  assert.ok(CHIBI26_ALL_ANIMS.includes('sitHold'));
  for (const name of CHIBI26_ALL_ANIMS) {
    actor.setAnim(name, 0, true);
    actor.update(0.12);
    actor.skeleton.bones.forEach(b => assert.ok(Number.isFinite(b.position.x + b.position.y + b.position.z), `${name}: ${b.name}`));
  }
  actor.setAnim('seated', 0, true);
  actor.update(0.01);
  assert.ok(Math.abs(metrics(actor).hipHeight - 0.45) < 0.025, `seat hip ${metrics(actor).hipHeight}`);
  actor.setAnim('drive', 0, true);
  actor.update(0.01);
  assert.ok(Math.abs(metrics(actor).hipHeight - 0.45) < 0.025, `drive hip ${metrics(actor).hipHeight}`);
  actor.group.updateMatrixWorld(true);
  // The foot landmark is the ankle pivot, not the floor contact. Verify the skinned sole
  // vertices themselves so the test measures contact accurately for the taller 2.6 foot.
  const point = new THREE.Vector3();
  for (const side of ['L', 'R']) {
    let soleY = Infinity;
    actor.group.traverse(mesh => {
      if (!mesh.isSkinnedMesh) return;
      const indices = mesh.geometry.attributes.skinIndex, weights = mesh.geometry.attributes.skinWeight;
      for (let i = 0; i < indices.count; i++) {
        let best = 0;
        for (let k = 1; k < 4; k++) if (weights.getComponent(i, k) > weights.getComponent(i, best)) best = k;
        if (mesh.skeleton.bones[indices.getComponent(i, best)]?.name !== 'foot' + side) continue;
        mesh.getVertexPosition(i, point);
        mesh.localToWorld(point);
        soleY = Math.min(soleY, point.y);
      }
    });
    assert.ok(soleY >= -1e-5 && soleY <= 0.015, `drive sole contact ${side}: ${soleY}`);
  }
  actor.dispose();
});

test('M0 fit metrics are finite, in metres, and keep contact points at the feet', async () => {
  const actor = await createChibi2Character({ body: { v: 2.5 } });
  const m = metrics(actor);
  assert.ok(m.height > 0);
  for (const key of ['hipHeight', 'eyeHeight', 'shoulderWidth', 'armReach', 'legLength']) assert.ok(Number.isFinite(m[key]), key);
  assert.equal(m.footSoles.left[1], 0);
  assert.equal(m.footSoles.right[1], 0);
  actor.dispose();
});

test('M6 adapters preserve future look fields and support mannequin portraits', async () => {
  const look = normalizeForChibi26({ body: { race: 'human', form: 'fem' }, futureSlot: { id: 'future-part' } });
  assert.equal(look.body.v, 2.6);
  assert.equal(look.futureSlot.id, 'future-part');
  assert.match(svgPortrait(look), /<svg/);
  const actor = await createChibi26Character(look, { mannequin: true });
  assert.equal(actor.stats().meshes, 2);
  actor.dispose();
  const byBodyFlag = await createChibi2Character({ body: { race: 'human', v: 2.6 } });
  const byOption = await createChibi26Character({ body: { race: 'human' } });
  assert.equal(byBodyFlag.stats().triangles, byOption.stats().triangles);
  byBodyFlag.dispose(); byOption.dispose();
});

test('M6 2.6 rider can use seatRider and existing metric mount/vehicle APIs', async () => {
  const actor = await createChibi26Character({ body: { race: 'human' } }, { anims: CHIBI26_ALL_ANIMS });
  const mount = await createMount(mountSpecFor('horse'));
  const unseat = seatRider(mount, actor);
  assert.equal(actor.group.parent, mount.seat);
  assert.equal(actor.anim, 'ride');
  mount.update(0.016, 0.016);
  unseat(); assert.equal(actor.group.parent, null);
  mount.dispose(); actor.dispose();
  const vehicle = await createVehicle('wagon');
  const m = vehicle.metrics();
  assert.ok(m.length > 2 && Number.isFinite(m.seat?.y));
  vehicle.dispose();
});

test('M7 head-size dial changes the head and 2.6 texture/chest options stay opt-in', async () => {
  const build = (headSize, chestSize = 'flat', graphics = 'high') => createChibi26Character({
    body: { race: 'human', form: 'fem', headSize, chestSize },
  }, { graphics });
  const small = await build(0), large = await build(1);
  assert.ok(metrics(large).headHeight > metrics(small).headHeight * 1.15);
  assert.ok(Math.abs(large.metrics().totalHeight - small.metrics().totalHeight) < 1e-8, 'head-size dial leaves overall height unchanged');
  const mid = await build(.5);
  for (const actor of [small, mid, large]) assert.ok(Math.abs(actor.metrics().totalHeight - 1.74) < 1e-8, `head-size height is fixed: ${actor.metrics().totalHeight}`);
  const maps = actor => { const found = []; actor.group.traverse(o => { if (o.isSkinnedMesh) found.push({ map: !!o.material.map, uv: !!o.geometry.attributes.uv }); }); return found; };
  const low = await build(.5, 'round', 'low'), round = await build(.5, 'round', 'high'), flat = await build(.5, 'flat', 'high');
  assert.ok(maps(round).every(x => x.map && x.uv));
  const masks = [];
  round.group.traverse(o => { if (o.isSkinnedMesh) masks.push(Array.from(o.geometry.attributes.skinMask.array)); });
  assert.ok(masks.some(a => a.includes(1) && a.includes(0)), 'cloth bucket separates smooth skin vertices from textured non-skin vertices');
  assert.ok(maps(low).every(x => !x.map && !x.uv));
  assert.ok(round.stats().triangles > flat.stats().triangles);
  for (const actor of [small, mid, large, low, round, flat]) actor.dispose();
});

test('M9 explicit surface tags keep skin-colored cloth textured and skin smooth in one mesh', () => {
  const bone = new THREE.Bone(); bone.userData.index = 0; bone.updateMatrixWorld(true);
  const builder = new SkinBuilder({ v26: true, textures: true, byName: { root: bone } });
  builder.add(new THREE.BoxGeometry(), 'root', '#f1c27d', { surface: 'cloth' });
  builder.add(new THREE.BoxGeometry(), 'root', '#f1c27d', { surface: 'skin' });
  const parts = builder.finish(); assert.equal(parts.length, 1, 'surfaces stay merged into one non-metal draw call');
  const mask = parts[0].geometry.attributes.skinMask.array;
  assert.ok(mask.slice(0, 24).every(v => v === 0), 'skin-colored cloth keeps its map');
  assert.ok(mask.slice(24).every(v => v === 1), 'skin opts out of the cloth map');
  parts[0].geometry.dispose(); parts[0].material.map?.dispose(); parts[0].material.dispose();
});

test('M9 every face substage tags its skin vertices while leaving face-colored gear textured', async () => {
  const trace = [], actor = await createChibi2Character({ body: { race: 'human', form: 'masc', v: 2.6 } }, { v25: true, v26: true, trace });
  const head = trace.filter(part => part.tag === 'face:head');
  assert.ok(head.some(part => part.surface === 'skin'), 'the base head bypasses the cloth map');
  assert.ok(trace.some(part => part.tag.startsWith('body') && part.surface == null), 'unmarked clothing stays in the textured cloth bucket');
  actor.dispose();
});

