// People on the pavements (PLAN §2): 10 full Chibi 2.5 bodies nearest what the camera is centred on, 60 instanced
// stand-ins after them, everyone else not drawn. Placeholders until the sim's L0/L1 arrive in M1; the budget test only
// needs the right number of the right things on screen. Bodies are built one at a time, in slices, after the world is up.
import { createChibi2Character, prepareChibi2 } from '../../../../avatar-3d/js/chibi2.js';
import { randomChibi2 } from '../../../../avatar-3d/js/chibi2-races.js';
import { randomAvatar, makeRng } from '../../../../avatar-2d/js/random.js';
import { partIds } from '../../../../avatar-2d/js/parts/index.js';
import { tidyFace } from '../../../tumblefair/js/client/look-tidy.js';
import { paintMaterial } from './vehicle-bake.js';
import { TIERS } from './gfx-tier.js';

const ANIMS = ['idle', 'walk'];
const CASUAL = {
  top: ['tshirt', 'hoodie', 'vest', 'coat'], bottom: ['pants', 'leggings', 'baggy', 'skirt'], shoes: ['sneakers', 'boots', 'shoes'],
};
const SHIRT = ['#c2493d', '#3f78b5', '#e0b93c', '#4e9a6a', '#8d5aa8', '#e8e2d4', '#2f3d55', '#d97e36'], LEGS = ['#2d3a55', '#3a3a40', '#6a5a44', '#50606e'];
const RACES = ['human', 'human', 'human', 'elf', 'dwarf', 'orc', 'goblin', 'halfling', 'beast', 'undead'];

function lookFor(i, presets) {
  const seed = 4100 + i * 37, race = RACES[i % RACES.length];
  const known = (slot, id) => partIds(slot).includes(id);
  const a = tidyFace(randomChibi2(randomAvatar, presets, { race, seed, makeRng, known }), seed);
  a.held = { id: 'none' }; a.offhand = { id: 'none' }; a.hat = { id: 'none' }; a.cape = { id: 'none' }; a.decor = { id: 'none' };
  const pick = (l, k) => l[(seed >> k) % l.length];
  a.top = { id: pick(CASUAL.top, 1), color: SHIRT[i % SHIRT.length] }; a.bottom = { id: pick(CASUAL.bottom, 2), color: LEGS[i % LEGS.length] }; a.shoes = { id: pick(CASUAL.shoes, 3), color: '#3a3430' };
  return a;
}

export function createCrowdView({ THREE, scene, walkers, fullMax = 10, standInMax = 60 }) {
  const group = new THREE.Group(); group.name = 'crowd'; scene.add(group);
  const uniforms = { uTime: { value: 0 } };
  // ---- stand-ins: two draws for any number of people
  const part = (g, x, y, z) => { g.translate(x, y, z); return g; };
  function build(list) {
    const pos = [], nor = [], col = [], pa = [], leg = [];
    for (const [g0, hex, paint, l] of list) {
      const g = g0.index ? g0.toNonIndexed() : g0, c = new THREE.Color(hex), p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(c.r, c.g, c.b); pa.push(paint); leg.push(l); }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); out.setAttribute('aPaint', new THREE.Float32BufferAttribute(pa, 1)); out.setAttribute('aLeg', new THREE.Float32BufferAttribute(leg, 1));
    return out;
  }
  const C = THREE.CylinderGeometry, S = THREE.SphereGeometry;
  const bodyGeo = build([
    [part(new C(0.2, 0.27, 0.52, 8), 0, 0.62, 0), '#ffffff', 1, 0],
    [part(new C(0.075, 0.08, 0.38, 6), -0.11, 0.2, 0), '#3a4050', 0, 1], [part(new C(0.075, 0.08, 0.38, 6), 0.11, 0.2, 0), '#3a4050', 0, -1],
    [part(new C(0.06, 0.055, 0.46, 6).rotateZ(0.26), -0.28, 0.64, 0), '#ffffff', 1, -0.6], [part(new C(0.06, 0.055, 0.46, 6).rotateZ(-0.26), 0.28, 0.64, 0), '#ffffff', 1, 0.6],
  ]);
  const headGeo = build([
    [part(new S(0.32, 10, 8), 0, 1.13, 0), '#ffffff', 1, 0], [part(new S(0.34, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.52), 0, 1.15, -0.03), '#3c2a1e', 0, 0],
    [part(new S(0.04, 5, 4), -0.11, 1.12, 0.29), '#1a1410', 0, 0], [part(new S(0.04, 5, 4), 0.11, 1.12, 0.29), '#1a1410', 0, 0],
  ]);
  const wiggle = `vec3 transformed = vec3(position);
    #ifdef USE_INSTANCING
    float ph = uTime * 7.5 + instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 2.3;
    float amp = length(instanceMatrix[0].xyz) > 1.0 ? 1.0 : 0.0;
    transformed.z += aLeg * sin(ph) * 0.13 * (1.0 - min(position.y, 0.8)) * amp;
    #endif`;
  const mat = paintMaterial(THREE, { fade: false, extraVertex: wiggle, uniforms });
  const body = new THREE.InstancedMesh(bodyGeo, mat, standInMax), head = new THREE.InstancedMesh(headGeo, mat, standInMax);
  for (const m of [body, head]) { m.frustumCulled = false; m.count = 0; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(standInMax * 3).fill(1), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); group.add(m); }

  // ---- full bodies
  const bodies = [];        // { actor, walker }
  let building = false;
  async function buildBodies(presets) {
    building = true;
    for (let i = 0; i < fullMax; i++) {
      const look = lookFor(i, presets);
      await prepareChibi2(look, { anims: ANIMS, v25: true, slice: () => new Promise(r => setTimeout(r, 0)), budget: 10 });
      const actor = await createChibi2Character(look, { anims: ANIMS, v25: true });
      actor.group.visible = false; group.add(actor.group);
      bodies.push({ actor, walker: null, tick: 0 });
      await new Promise(r => setTimeout(r, 30));     // never two builds in one frame
    }
    building = false;
  }

  const m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const near = [], stats = { bodies: 0, standIns: 0 };
  let clock = 1, standIns = [];
  const self = {
    group, stats, buildBodies, pile: false, get ready() { return !building && bodies.length === fullMax; }, bodies,
    update(focus, camera, dt, tier, t) {
      uniforms.uTime.value = t;
      clock += dt;
      const reach = self.pile ? 1000 : Math.min(135, TIERS[tier].fogFar - 20);
      if (clock >= 0.25) {
        clock = 0;
        near.length = 0;
        for (const w of walkers.list) { const d = (w.x - focus.x) ** 2 + (w.z - focus.z) ** 2; if (d < reach * reach) near.push([d, w]); }
        near.sort((a, b) => a[0] - b[0]);
        // the nearest keep their body; a body only moves to someone closer
        const want = near.slice(0, bodies.length).map(n => n[1]), set = new Set(want);
        const free = bodies.filter(b => !b.walker || !set.has(b.walker));
        for (const w of want) { if (bodies.some(b => b.walker === w)) continue; const b = free.pop(); if (b) { b.walker = w; b.actor.group.visible = true; } }
        for (const b of free) { b.walker = null; b.actor.group.visible = false; }
        const held = new Set(bodies.map(b => b.walker));
        standIns = near.filter(n => !held.has(n[1])).slice(0, standInMax).map(n => n[1]);
        stats.bodies = bodies.filter(b => b.walker).length; stats.standIns = standIns.length;
      }
      for (const b of bodies) {
        const w = b.walker; if (!w) continue;
        b.actor.group.position.set(w.x, w.y, w.z); b.actor.group.rotation.y = w.yaw;
        b.actor.setAnim(w.walking ? 'walk' : 'idle');
        // beyond 25 m a body animates at 10 Hz (PLAN recon): nobody can tell, and it saves a phone real time
        const d = camera.position.distanceTo(b.actor.group.position);
        b.tick += dt;
        if (d < 25 || b.tick > 0.1) { b.actor.update(b.tick); b.tick = 0; }
      }
      let n = 0;
      for (const w of standIns) {
        q.setFromAxisAngle(Y, w.yaw);
        m4.compose(p.set(w.x, w.y, w.z), q, s.setScalar(w.walking ? 1.001 : 1));
        body.setMatrixAt(n, m4); head.setMatrixAt(n, m4);
        body.setColorAt(n, col.set(w.shirt)); head.setColorAt(n, col.set(w.skin)); n++;
      }
      body.count = head.count = n; body.visible = head.visible = n > 0;
      for (const m of [body, head]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
      void m5;
    },
  };
  return self;
}
