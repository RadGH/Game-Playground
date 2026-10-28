// Kestrel kit, Thousandvale batch 5 (2026-10-28): the icon mannequin, two-handed pick / axe swings, LOD 1 by distance,
// sitting cross-legged, capes off the ground and the seat. Every check is measured (positions, distances, counts).
//   node --import ./avatar-3d/tests/three-register.mjs --test avatar-3d/kestrel/kit/tests/batch5.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createKestrelCharacter } from '../js/kestrel.js';
import { kestrelLookFromChibi } from '../js/from-chibi.js';
import { KESTREL_ICON_FRAMES, KESTREL_ICON_VERSION } from '../js/icon-frames.js';
import { TOOL_SWING, toolSwingKey } from '../js/retarget.js';
import { TOOL_SCALE } from '../js/hold-scale.js';
import { seatDrop, seatedness, CAPE_DRIVEN } from '../js/cape.js';
import { PROF_TOOL_MOUNT } from '../../../js/chibi2-motion-prof.js';
import { toolGeometry } from '../../../../prototypes/thousandvale/js/client/prof-models.js';
import { kestrelLodFor, KESTREL_LOD } from '../../../../prototypes/thousandvale/js/client/actors.js';
import { createKestrelTvBody } from '../../../../prototypes/thousandvale/js/client/kestrel-body.js';
import { mannequin, mannequinAvatar, posed, itemVertices, iconFill, legsThrough, segDist, MANNEQUIN } from './batch5-check.js';
import { skin } from './clothes-check.js';
import { wardrobeLooks } from './clothes-looks.js';

const base = (extra = {}) => ({ body: { height: 0.5, width: 0.5, skin: '#e0b090', race: 'human' }, hair: { id: 'short', color: '#553322' }, top: { id: 'tshirt', color: '#6a5a3a' }, bottom: { id: 'pants', color: '#3a3a3a' }, shoes: { id: 'boots', color: '#3a2a1a' }, ...extra });
const look = extra => kestrelLookFromChibi(base(extra));
const at = (a, n) => a.group.getObjectByName(n).getWorldPosition(new THREE.Vector3());
const BODIES = [['human', 'masc'], ['human', 'fem'], ['dwarf', 'masc'], ['halfling', 'fem'], ['elf', 'masc']];

// ------------------------------------------------------------------------------------------------ 1. icon mannequin
// the parts Thousandvale's iconSpec gives these items in the browser (gear-look.js wornPart with the look data loaded)
const ICON_ITEMS = [
  ['War Helm', 'bust', { hat: { id: 'horned_helm', color: '#8a9098' } }],
  ['Cloth Hood', 'bust', { hat: { id: 'hood', color: '#7a6a8a' } }, 'long'],
  ['Leather Cap', 'bust', { hat: { id: 'leather_cap', color: '#7a5a3a' } }],
  ['Cloth Robe', 'torso', { top: { id: 'robe', color: '#7a6a8a' } }, 'long'],
  ['Plate Cuirass', 'torso', { top: { id: 'plate', color: '#a0a8b2' } }],
  ['Leather Jerkin', 'torso', { top: { id: 'leather', color: '#7a5a3a' } }],
  ['Greaves', 'legs', { bottom: { id: 'greaves', color: '#8a9098' } }],
  ['Trousers', 'legs', { bottom: { id: 'pants', color: '#7a5a3a' } }],
  ['Boots', 'feet', { shoes: { id: 'boots', color: '#7a5a3a' } }],
  ['Sabatons', 'feet', { shoes: { id: 'heavy', color: '#8a9098' } }],
  ['Sandals', 'feet', { shoes: { id: 'sandals', color: '#7a6a8a' } }],
  ['Leather Gloves', 'hands', { top: { id: 'tshirt', color: '#cdbf9f', gloves: { id: 'g5_leather_gloves', color: '#5a3a24', color2: '#b8a070', quality: 0 } } }],
  ['Gauntlets', 'hands', { top: { id: 'tshirt', color: '#cdbf9f', gloves: { id: 'g5_plate_gauntlets', color: '#a0a8b2', color2: '#d8b040', quality: 0 } } }],
  ['Travel Cloak', 'back', { cape: { id: 'travel_cloak', color: '#4a3a2a' } }],
  ['Trail Rucksack', 'back', { cape: { id: 'g5_pack_rucksack', color: '#6a6a44', color2: '#7fa8e8' } }],
  ['Belt', 'waist', { decor: { id: 'belt_pouches', color: '#6a4a2a' } }],
];

test('icon mannequin: one colour, no eyes, the Thousandvale path builds it', async () => {
  const a = await mannequin({});
  const s = a.stats();
  for (const p of ['eyeWhite', 'iris', 'pupil', 'lash', 'brow', 'catch', 'teeth']) assert.ok(!s.pieces[p], `a mannequin has no ${p} (${s.pieces[p]})`);
  assert.ok(Object.keys(s.pieces).some(k => /^ear/.test(k)), 'it keeps its ears (a carved head)');
  assert.equal(s.drawCalls, 1);
  // the head is all one colour: no painted eyes, brows or lips (shading changes its brightness, not its hue)
  const g = a.group.getObjectByName('kestrel-lod0').geometry, c = g.attributes.color.array, p = g.attributes.position.array;
  const neckY = a.group.getObjectByName('neck').userData.world[1] + 0.03;
  let ref = null, worst = 0, n = 0;
  for (let i = 0; i < c.length; i += 3) {
    if (p[i + 1] < neckY) continue;
    const sum = c[i] + c[i + 1] + c[i + 2] || 1, h = [c[i] / sum, c[i + 2] / sum];
    if (!ref) ref = h;
    worst = Math.max(worst, Math.abs(h[0] - ref[0]), Math.abs(h[1] - ref[1])); n++;
  }
  assert.ok(n > 500 && worst < 0.02, `the mannequin's head colours differ in hue by up to ${worst.toFixed(3)} over ${n} vertices`);
  a.dispose();
  // the game's own path: createKestrelTvBody(…, { mannequin: true }) (chibi-version.js sends the icon body there under the switch)
  const b = await createKestrelTvBody(mannequinAvatar({}), { mannequin: true, anims: ['idle', 'walk'] });
  assert.ok(b.kestrel && !b.stats().pieces.iris, 'the game mannequin is a Kestrel one with no eyes');
  b.dispose();
  assert.equal(typeof KESTREL_ICON_VERSION, 'string');
  for (const f of ['bust', 'torso', 'legs', 'feet', 'hands', 'back', 'waist', 'neck', 'ring', 'carry']) assert.ok(KESTREL_ICON_FRAMES[f], f + ' frame');
});

test('icon framing: every worn item fills its icon and is not cut off (measured through the icon camera)', async () => {
  const plain = await mannequin({}), Pp = posed(plain);
  const report = [];
  for (const [name, frame, parts, kind] of ICON_ITEMS) {
    let b = plain, Pb = Pp;
    if (parts.top?.gloves) { const { gloves, ...rest } = parts.top; void gloves; b = await mannequin({ top: rest }); Pb = posed(b); }
    const a = await mannequin(parts);
    let v = itemVertices(a, posed(a), b, Pb);
    if (frame === 'hands') v = v.filter(p => p.x > 0);          // the icon shows the right hand (the left is behind the body)
    assert.ok(v.length > 50, `${name}: found its vertices (${v.length})`);
    const f = iconFill(a, v, frame);
    report.push(`${name}: span ${f.span.toFixed(2)} centre ${f.centre.map(x => x.toFixed(2))} clipped ${(f.clipped * 100).toFixed(0)}%`);
    assert.ok(f.span >= 0.5 && f.span <= 1.0001, `${name} (${frame}) fills ${f.span.toFixed(2)} of the icon`);
    assert.ok(Math.abs(f.centre[0]) <= 0.45 && Math.abs(f.centre[1]) <= 0.45, `${name} is centred (${f.centre.map(x => x.toFixed(2))})`);
    // a hood's mantle and a floor-length robe hang out of a head / chest frame by design; nothing else is cut
    assert.ok(f.clipped <= (kind === 'long' ? 0.3 : 0.1), `${name}: ${(f.clipped * 100).toFixed(0)}% of it outside the icon`);
    a.dispose(); if (b !== plain) b.dispose();
  }
  plain.dispose();
  console.log('icons:\n  ' + report.join('\n  '));
});

// ------------------------------------------------------------------------------------------------ 2. two-handed tools
test('pick and axe: both fists on the haft every frame, the off hand slides, the edge leads the blow', async () => {
  for (const [race, form] of BODIES) {
    const a = await createKestrelCharacter(look({ body: { ...base().body, race, form } }), { anims: ['idle', 'profMine', 'profChop'] });
    for (const [clip, tool] of [['profMine', 'pick'], ['profChop', 'hatchet']]) {
      const M = PROF_TOOL_MOUNT[tool], mesh = new THREE.Mesh(toolGeometry(tool));
      mesh.position.set(...M.position); mesh.rotation.set(...M.rotation); a.parts.handR.add(mesh);
      a.setAnim(clip, 0, true); a.update(0.001);
      const dur = a.clipDuration(), scale = a.group.getObjectByName('kestrel-body').scale.x;
      let maxOff = 0, minAlong = Infinity, maxAlong = -Infinity, alongTop = 0, alongHit = 0, lowest = Infinity, lead = -1, grip = Infinity;
      let prevHead = null;
      for (const t of a.clipTimes()) {
        const u = t / dur;
        a.freeze(t); a.update(0.001); a.group.updateMatrixWorld(true);
        const o = new THREE.Vector3().applyMatrix4(mesh.matrixWorld), h = new THREE.Vector3(0, 0.5, 0).applyMatrix4(mesh.matrixWorld);
        const axis = h.clone().sub(o).normalize();
        // the left fist's own grip point (the same point of the left hand frame the right one holds the tool by)
        const lp = new THREE.Vector3(...M.position).applyMatrix4(a.parts.handL.matrixWorld);
        const rel = lp.clone().sub(o), along = rel.dot(axis) / (TOOL_SCALE * scale), off = rel.addScaledVector(axis, -rel.dot(axis)).length() / scale;
        maxOff = Math.max(maxOff, off); minAlong = Math.min(minAlong, along); maxAlong = Math.max(maxAlong, along);
        const key = toolSwingKey(clip, u), rho = TOOL_SWING[clip].rho(u);
        if (rho > 0.99) alongTop = Math.max(alongTop, along);
        if (rho < 0.01) alongHit = Math.max(alongHit, along);
        // the tool never goes into the ground
        const p = mesh.geometry.attributes.position, v = new THREE.Vector3();
        for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(mesh.matrixWorld); lowest = Math.min(lowest, v.y); }
        // on the down-swing the edge (the tool's +x) faces the way the head moves
        if (prevHead && u > 0.47 && u < (clip === 'profMine' ? 0.56 : 0.52)) {
          const vel = h.clone().sub(prevHead).normalize(), edge = new THREE.Vector3(1, 0.5, 0).applyMatrix4(mesh.matrixWorld).sub(h).normalize();
          lead = Math.max(lead, edge.dot(vel));
        }
        prevHead = h;
        // both hands grip (the fingers curled round the haft)
        for (const s of ['L', 'R']) grip = Math.min(grip, 2 * Math.acos(Math.min(1, Math.abs(a.group.getObjectByName('index1' + s).quaternion.w))));
        void key;
      }
      const tag = `${race} ${form} ${clip}`;
      assert.ok(maxOff < 0.015, `${tag}: the left fist ${(maxOff * 100).toFixed(1)} cm off the haft`);
      assert.ok(minAlong >= TOOL_SWING[clip].sMin - 0.005 && maxAlong <= 0.45, `${tag}: the left fist stays on the haft (${minAlong.toFixed(2)}..${maxAlong.toFixed(2)})`);
      assert.ok(alongTop - alongHit >= 0.07, `${tag}: the off hand slides down the haft into the blow (${alongTop.toFixed(2)} at the top, ${alongHit.toFixed(2)} at the blow)`);
      assert.ok(lowest > 0, `${tag}: the tool reaches ${lowest.toFixed(3)} m (never under the ground)`);
      assert.ok(lead > 0.5, `${tag}: the edge leads the blow (${lead.toFixed(2)})`);
      assert.ok(grip > 0.8, `${tag}: both hands curled round the haft (${grip.toFixed(2)} rad)`);
      for (const f of ['footL', 'footR']) assert.ok(at(a, f).y > 0.03 * scale, `${tag}: ${f} above the ground`);
      a.parts.handR.remove(mesh); a.freeze(null);
    }
    a.dispose();
  }
});

// ------------------------------------------------------------------------------------------------ 3. LOD by distance
test('LOD rule: 16 m out, 13 m back in, no flicker in between', () => {
  assert.deepEqual(KESTREL_LOD, { far: 16, near: 13 });
  assert.equal(kestrelLodFor(null, 5), 0); assert.equal(kestrelLodFor(null, 30), 1); assert.equal(kestrelLodFor(null, 14), 0); assert.equal(kestrelLodFor(null, 15), 1);
  assert.equal(kestrelLodFor(0, 15.9), 0); assert.equal(kestrelLodFor(0, 16.1), 1);
  assert.equal(kestrelLodFor(1, 13.1), 1); assert.equal(kestrelLodFor(1, 12.9), 0);
  // walking back and forth across one line never switches more than once per crossing of the whole band
  let cur = 0, switches = 0;
  for (let i = 0; i < 400; i++) { const d = 14.5 + Math.sin(i / 7) * 1.4; const n = kestrelLodFor(cur, d); if (n !== cur) switches++; cur = n; }
  assert.equal(switches, 0, 'a body hovering between 13.1 and 15.9 m keeps its LOD');
  assert.equal(kestrelLodFor(1, NaN), 1);
});

test('LOD switch: the other mesh is built in slices in the background, then shown; budgets hold', async () => {
  const L = wardrobeLooks({ tiers: [1, 2], forms: ['masc', 'fem'], classes: ['mage', 'knight', 'ranger'] });
  for (const { label, look: lk } of L) {
    const a = await createKestrelCharacter(lk, { lod: 1, anims: ['idle', 'walk'] });
    assert.equal(a.lod, 1, label);
    const s1 = a.stats();
    assert.ok(s1.triangles <= 4000, `${label}: LOD 1 ${s1.triangles} triangles`);
    let slices = 0;
    const p = a.wantLod(0, { slice: () => { slices++; return new Promise(r => setTimeout(r, 0)); }, budget: 4 });
    assert.equal(a.lodPending, 0, `${label}: LOD 0 is being built`);
    assert.equal(a.lod, 1, `${label}: still showing LOD 1 meanwhile`);
    assert.equal(await p, 0);
    assert.ok(slices >= 3, `${label}: built in ${slices} slices (never one long task)`);
    const s0 = a.stats();
    assert.ok(s0.triangles <= 15000, `${label}: LOD 0 ${s0.triangles}`);
    assert.equal(s0.drawCalls, 1); assert.ok(s0.bones <= 70);
    const vis = a.group.children[0].children.filter(o => o.isSkinnedMesh && o.visible).map(o => o.name);
    assert.deepEqual(vis, ['kestrel-lod0'], `${label}: one mesh drawn`);
    // and back: the template has both now, so it is immediate
    assert.equal(await a.wantLod(1, { slice: () => new Promise(r => setTimeout(r, 0)) }), 1);
    a.dispose();
  }
});

// ------------------------------------------------------------------------------------------------ 4. cross-legged
test('sitting cross-legged: knees on their own sides, the legs never through each other (all races, both forms)', async () => {
  const report = [];
  for (const [race, form] of [...BODIES, ['dwarf', 'fem'], ['halfling', 'masc'], ['elf', 'fem']]) for (const [bottom, shoes] of [['pants', 'boots'], ['greaves', 'heavy']]) {
    const a = await createKestrelCharacter(look({ body: { ...base().body, race, form }, bottom: { id: bottom, color: '#3a3a3a' }, shoes: { id: shoes, color: '#3a2a1a' } }), { anims: ['idle', 'sitGround', 'sitHold'] });
    const scale = a.group.getObjectByName('kestrel-body').scale.x, H = a.metrics().height;
    let worst = 0, count = 0, kneeOut = Infinity, feet = Infinity, toes = Infinity, segMin = Infinity;
    for (const clip of ['sitGround', 'sitHold']) {
      a.setAnim(clip, 0, true); a.update(0.001);
      const dur = a.clipDuration();
      for (let f = 0; f <= 1.0001; f += 1 / 24) {
        a.freeze(f * dur); a.update(0.001); a.group.updateMatrixWorld(true);
        const r = legsThrough(a, posed(a));
        worst = Math.max(worst, r.worst); count = Math.max(count, r.count);
        const seated = clip === 'sitHold' || f > 0.4;
        if (seated) {
          kneeOut = Math.min(kneeOut, -at(a, 'kneeL').x, at(a, 'kneeR').x);
          // the bone lines of the two shins (and feet) are apart
          const seg = s => [at(a, 'knee' + s), at(a, 'foot' + s), at(a, 'toe' + s)];
          const Ls = seg('L'), Rs = seg('R');
          segMin = Math.min(segMin, segDist(Ls[0], Ls[1], Rs[0], Rs[1]));
        }
        feet = Math.min(feet, at(a, 'footL').y, at(a, 'footR').y); toes = Math.min(toes, at(a, 'toeL').y, at(a, 'toeR').y);
      }
      a.freeze(null);
    }
    const tag = `${race} ${form} ${bottom}`;
    report.push(`${tag}: through ${(worst * 100).toFixed(1)} cm (${count} vertices), knees ${(kneeOut / scale).toFixed(2)} m out, shins ${(segMin / H).toFixed(3)} H apart`);
    assert.ok(kneeOut > 0.15 * scale, `${tag}: each knee on its own side (${kneeOut.toFixed(3)})`);
    assert.ok(worst <= 0.02 * scale + 1e-9, `${tag}: one leg ${(worst * 100).toFixed(1)} cm into the other`);
    assert.ok(segMin > 0.06 * H, `${tag}: the shins' bone lines ${(segMin / H).toFixed(3)} H apart`);
    assert.ok(feet > 0.03 * scale && toes > 0, `${tag}: feet ${feet.toFixed(3)} / toes ${toes.toFixed(3)} above the ground`);
    a.dispose();
  }
  console.log('cross-legged:\n  ' + report.join('\n  '));
});

// ------------------------------------------------------------------------------------------------ 5. capes
test('capes never go into the ground or through the seat when sitting or riding', async () => {
  const report = [];
  const clips = [...CAPE_DRIVEN].filter(c => c !== 'boat');
  for (const cape of ['cape', 'travel_cloak', 'long_cloak', 'tattered_cape', 'half_cape', 'g5_swallowtail']) for (const top of ['tshirt', 'tunic', 'trim_robe']) for (const race of cape === 'travel_cloak' ? ['human', 'dwarf', 'halfling'] : ['human']) {
    const a = await createKestrelCharacter(look({ body: { ...base().body, race }, top: { id: top, color: '#6a5a3a' }, cape: { id: cape, color: '#7a2a2a' } }), { anims: ['idle', 'walk', ...clips] });
    const mesh = a.group.getObjectByName('kestrel-lod0'), g = mesh.geometry, cv = g.userData.capeVerts;
    assert.ok(cv && cv.length > 100, `${cape}: the cape's vertices are known`);
    const st = a.stats();
    assert.ok(st.bones <= 70 && st.drawCalls === 1, `${cape} ${top}: ${st.bones} bones`);
    const S = new Float32Array(g.attributes.position.count * 3), P = a.group.getObjectByName('kestrel-body');
    const scale = P.scale.x;
    let lowG = Infinity, lowS = Infinity;
    for (const clip of clips) {
      a.setAnim(clip, 0, true); a.update(0.001);
      const dur = a.clipDuration();
      for (let f = 0; f <= 1.0001; f += 1 / 20) {
        a.freeze(f * dur); a.update(0.001); a.group.updateMatrixWorld(true); skin(mesh, S);
        const hips = a.group.getObjectByName('hips'), hp = hips.getWorldPosition(new THREE.Vector3());
        const fw = new THREE.Vector3(0, 0, 1).applyQuaternion(hips.getWorldQuaternion(new THREE.Quaternion())); fw.y = 0; fw.normalize();
        // the seat: the bottom of the buttocks (cape.js seatDrop, at this body's size)
        const seat = hp.y - seatDrop(a.proportions) * scale;
        // (the seat rule holds once the body is down: standing up, a cape hangs below the seat as a cape does)
        const hipY = (at(a, 'legL').y + at(a, 'legR').y) / 2, sat = seatedness(clip, hipY, a.group.getObjectByName('legL').userData.world[1] * scale);
        for (const v of cv) {
          const y = S[v * 3 + 1];
          if (clip !== 'ride' && clip !== 'rideGallop') lowG = Math.min(lowG, y);
          if (sat >= 0.999 && (S[v * 3] - hp.x) * fw.x + (S[v * 3 + 2] - hp.z) * fw.z < -0.03 * scale) lowS = Math.min(lowS, y - seat);
        }
      }
      a.freeze(null);
    }
    report.push(`${cape} on ${top} (${race}, ${st.bones} bones): lowest ${(lowG * 100).toFixed(1)} cm over the ground, ${(lowS * 100).toFixed(1)} cm over the seat`);
    assert.ok(lowG >= 0, `${cape} on ${top} (${race}): ${(lowG * 100).toFixed(1)} cm into the ground`);
    assert.ok(lowS >= -0.025 * scale, `${cape} on ${top} (${race}): ${(lowS * 100).toFixed(1)} cm under the seat behind the body`);
    // a clip that is not a seated one leaves the cape bones at rest (walking looks exactly as before)
    if (a.group.getObjectByName('capeA')) {
      a.setAnim('walk', 0, true); a.update(0.3);
      for (const b of ['capeA', 'capeB']) assert.ok(Math.abs(a.group.getObjectByName(b).quaternion.w) > 0.99999, `${b} at rest in walk`);
    }
    a.dispose();
  }
  console.log('capes:\n  ' + report.join('\n  '));
});

test('a look with no long cape keeps its bones (64 / 70 with a skirt) — cape bones only for long capes over no skirt', async () => {
  const bones = async extra => { const a = await createKestrelCharacter(look(extra), { anims: ['idle'] }); const n = a.stats().bones; a.dispose(); return n; };
  assert.equal(await bones({}), 64);
  assert.equal(await bones({ cape: { id: 'shoulder_cape', color: '#7a2a2a' } }), 64);
  assert.equal(await bones({ cape: { id: 'travel_cloak', color: '#7a2a2a' } }), 66);
  assert.equal(await bones({ top: { id: 'trim_robe', color: '#2a3a8a' }, cape: { id: 'travel_cloak', color: '#7a2a2a' } }), 70);
  void MANNEQUIN;
});
