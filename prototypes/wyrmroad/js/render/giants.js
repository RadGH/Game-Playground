// THE GIANTS (R2, 2026-12-16): the bodies too big to walk the road, built from the kits instead of the old code shapes.
//   Ossmara — owner D4 ("Dragons would not go well"): a wingless STONE SERPENT of rock, moss and roots that is the land
//     itself. Her body breaks the ground behind the street in humps of Biome Kit boulders (mossy and split), a ridge of
//     rock shards down her back, roots hanging from her jaw and neck (Tree Kit bark), and eyes that burn with her mood:
//     wrath (orange), mad (green), ally (gold — the "flyer" that surges along behind the street when she sends fire up
//     through the road's cracks, fx-acts.js).
//   The Undermaw — a ring of huge roots (Tree Kit bark) arching out of the pit, rock teeth (Biome Kit shards), an eye
//     and a heart that come down to be hit in turn (sim `part`: root → eye → heart).
//   The Undermaw's Hand — a forearm, palm and five knuckled fingers of twisted root rising out of the lake.
// No paid models, no fal scenery (playground rule): Biome Kit rocks + Tree Kit bark, drawn instanced (a handful of draws
// each). Every body has the shape js/render/hd.js promises: { obj, kind: 'giant', h, mats, front, anim, play, loop,
// update, dispose } (+ setPart for the Undermaw). Feet (the ground line) at y = 0, facing +z (the street).
//
//   const body = await buildGiant({ giant: 'serpent' | 'undermaw' | 'roothand', mood }, { low })
//   flameAura(group, box, colour) → { update(dt), dispose() }   tongues of flame licking up round a body (the giant ghosts)
import * as THREE from 'three';
import { glowTex } from './kit.js';

const EYE = { wrath: '#ff7a2a', mad: '#7aff6a', ally: '#ffd25a' };
const CRACK = { wrath: '#ff5a1a', mad: '#3aff5a', ally: '#ffb030' };

let KITS = null;
/** Biome Kit (rocks, moss, painted stone) and Tree Kit (bark) — loaded the first time a giant is built. */
function kits(low) {
  if (!KITS) KITS = (async () => {
    const [bk, tk] = await Promise.all([import('../../../../biomekit/js/build.js'), import('../../../../treekit/js/materials.js')]);
    await bk.loadKitTextures();
    return { bk, tk };
  })();
  return KITS.then(async K => ({ ...K, bark: (await K.tk.treeMaterials({ cheap: !!low })) }));
}

/** A material of our own (one giant can flash / fade without touching the kit's shared one; same shader program). */
function own(m) {
  const ud = m.userData; m.userData = {};
  const c = m.clone(); m.userData = ud; c.userData = { ...ud };
  if (m.onBeforeCompile) c.onBeforeCompile = m.onBeforeCompile;
  if (m.customProgramCacheKey) c.customProgramCacheKey = m.customProgramCacheKey;
  c.alphaHash = true;
  return c;
}

/** n instances of one Biome Kit prop kind, centred on their middle (not their foot), moss and tone per piece. */
export function rockSet(bk, kind, n, { look = 0, quality = 'high', moss = 0.6, snow = 0, tone = null, stone = null, centre = true } = {}) {
  const proto = bk.makeProp(kind, { look, quality, stone, moss });
  const geo = proto.geometry.clone();
  const h = proto.userData.height || 1;
  if (centre) geo.translate(0, -h / 2, 0);
  const sm = new Float32Array(n * 2); for (let i = 0; i < n; i++) { sm[i * 2] = snow; sm[i * 2 + 1] = moss; }
  geo.setAttribute('aSM', new THREE.InstancedBufferAttribute(sm, 2));
  const mat = own(proto.material);
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const c = new THREE.Color(tone || '#ffffff');
  for (let i = 0; i < n; i++) mesh.setColorAt(i, c);
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'giant:' + kind;
  geo.computeBoundingBox();
  const bb = geo.boundingBox, size = new THREE.Vector3(); bb.getSize(size);
  return { mesh, mat, geo, size };
}

/** Bark tubes along curves (roots), one merged mesh on the Tree Kit bark (vertex colours tint it). */
function barkTubes(curves, mat, { radius = 0.3, taper = 0.25, tint = '#ffffff', seg = 14, radial = 7 } = {}) {
  const geos = [];
  for (const c of curves) {
    const pts = c.pts.map(p => new THREE.Vector3(...p));
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, c.r ?? radius, radial, false);
    // taper toward the tip: scale each ring about the curve
    const pos = g.attributes.position, curve = new THREE.CatmullRomCurve3(pts), P = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) {
      const u = i / seg, k = 1 - (1 - (c.taper ?? taper)) * u; curve.getPointAt(u, P);
      for (let j = 0; j <= radial; j++) { const v = i * (radial + 1) + j; pos.setXYZ(v, P.x + (pos.getX(v) - P.x) * k, P.y + (pos.getY(v) - P.y) * k, P.z + (pos.getZ(v) - P.z) * k); }
    }
    g.computeVertexNormals();
    const col = new THREE.Color(c.tint || tint), cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { cols[i * 3] = col.r; cols[i * 3 + 1] = col.g; cols[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    // the bark picture runs along the root: stretch the tube's v (round) and u (along) to bark-sized repeats
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 1.5);
    geos.push(g);
  }
  const merged = mergeAll(geos);
  const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function mergeAll(geos) {
  // a small merge (position, normal, uv, color): no BufferGeometryUtils import for one call
  let nv = 0, ni = 0; for (const g of geos) { nv += g.attributes.position.count; ni += g.index.count; }
  const out = new THREE.BufferGeometry(), A = { position: new Float32Array(nv * 3), normal: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), color: new Float32Array(nv * 3) };
  const idx = new Uint32Array(ni); let ov = 0, oi = 0;
  for (const g of geos) {
    for (const k of Object.keys(A)) A[k].set(g.attributes[k].array, ov * (k === 'uv' ? 2 : 3));
    const I = g.index.array; for (let i = 0; i < I.length; i++) idx[oi + i] = I[i] + ov;
    ov += g.attributes.position.count; oi += I.length; g.dispose();
  }
  out.setAttribute('position', new THREE.BufferAttribute(A.position, 3)); out.setAttribute('normal', new THREE.BufferAttribute(A.normal, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(A.uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(A.color, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere();
  return out;
}
function glowSprite(color, size) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  sp.scale.setScalar(size); return sp;
}

// ------------------------------------------------------------------------------------------------ Ossmara
// The body's centreline from the tail (far left, under the ground) to the head (front, high). Humps break the ground
// behind the street; where the line dips under y = 0 the rock pieces sink out of sight (the land closes over her).
const SPINE = [
  [-11, -2.2, -7.2], [-9.2, 0.6, -6.8], [-7.2, 1.9, -6.4], [-5.2, 0.6, -6.0], [-3.6, -1.8, -5.6],
  [-1.2, -2.4, -5.4], [1.4, -0.9, -5.6], [3.2, 2.0, -5.8], [5.4, 3.0, -5.4], [7.4, 1.6, -4.8], [8.4, -1.6, -4.2],
  [6.6, -2.6, -3.4], [3.2, -2.2, -2.8], [1.2, -0.6, -2.4], [0.3, 1.8, -1.8], [0, 3.9, -0.9], [0, 5.3, 0.1], [0, 5.7, 0.9],
];
const RADIUS = u => 0.45 + 1.05 * Math.sin(Math.min(1, u * 1.35) * Math.PI * 0.62) * (u > 0.82 ? 1 - (u - 0.82) * 1.6 : 1);

async function buildSerpent(spec, { low = false } = {}) {
  const { bk, bark } = await kits(low);
  const mood = EYE[spec.mood] ? spec.mood : 'wrath';
  const quality = low ? 'medium' : 'high';
  const N = low ? 24 : 34;
  const root = new THREE.Group(); root.name = 'ossmara';
  const mats = [];
  // the body: boulders along the spine, every other one split (her stone cracks), mossy on top
  const bodyA = rockSet(bk, 'mossy_boulder', Math.ceil(N / 2), { look: 1, quality, moss: 0.75, tone: '#8a8a7c' });
  const bodyB = rockSet(bk, 'cracked_boulder', Math.floor(N / 2), { look: 2, quality, moss: 0.45, tone: '#7c7a70' });
  const ridge = rockSet(bk, 'shard', Math.floor(N / 2), { look: 0, quality, moss: 0.25, tone: '#6e6a62' });
  for (const s of [bodyA, bodyB, ridge]) { root.add(s.mesh); mats.push(s.mat); }
  // (her mood shows in her eyes; the kit's rock shader takes an emissive very strongly, so the stone itself stays stone)
  void CRACK;
  // the head: a split boulder for the skull, a jaw of slab, shard horns and teeth, two burning eyes
  const head = new THREE.Group(); root.add(head);
  const skull = rockSet(bk, 'cracked_boulder', 1, { look: 0, quality, moss: 0.55, tone: '#868276' });
  const brow = rockSet(bk, 'shard', 4, { look: 1, quality, moss: 0.2, tone: '#6a665e' });
  const jawG = new THREE.Group(); head.add(jawG);
  const jaw = rockSet(bk, 'slab', 1, { look: 0, quality, moss: 0.35, tone: '#7a766c' });
  const teeth = rockSet(bk, 'shard', 8, { look: 2, quality, moss: 0, tone: '#d8cdb4' });
  head.add(skull.mesh, brow.mesh); jawG.add(jaw.mesh, teeth.mesh);
  mats.push(skull.mat, brow.mat, jaw.mat, teeth.mat);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler();
  const put = (set, i, pos, rot, scl) => { set.mesh.setMatrixAt(i, M.compose(P.set(...pos), Q.setFromEuler(E.set(...rot)), S.set(...scl))); };
  // skull ~2.6 m long, 1.5 m tall: the boulder (≈2.4 × 1.4) stretched along +z
  const sk = skull.size;
  put(skull, 0, [0, 0, 0.2], [0, Math.PI / 2, 0], [2.7 / sk.x, 1.55 / sk.y, 1.9 / sk.z]);
  [[-0.55, 0.75, -0.4, -0.5], [0.55, 0.75, -0.4, 0.5], [-0.35, 0.55, 0.5, -0.3], [0.35, 0.55, 0.5, 0.3]].forEach(([x, y, z, r], i) => put(brow, i, [x, y, z], [-0.9, 0, r], [0.5, i < 2 ? 0.9 : 0.5, 0.5]));
  jawG.position.set(0, -0.45, 0.1);
  const js = jaw.size; put(jaw, 0, [0, -0.2, 0.6], [0, Math.PI / 2, 0], [2.2 / Math.max(0.1, js.x), 0.4 / Math.max(0.1, js.y), 1.5 / Math.max(0.1, js.z)]);
  for (let i = 0; i < 8; i++) { const side = i % 2 ? 1 : -1, k = Math.floor(i / 2); put(teeth, i, [side * (0.55 - k * 0.07), 0.12, 1.45 - k * 0.38], [Math.PI, 0, side * 0.15], [0.32, 0.38, 0.32]); }
  const eyeMat = new THREE.MeshStandardMaterial({ color: EYE[mood], emissive: EYE[mood], emissiveIntensity: 1.6, roughness: 0.3 });
  mats.push(eyeMat);
  const eyes = [];
  for (const side of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), eyeMat); e.position.set(side * 0.62, 0.32, 0.95); e.scale.set(1, 0.7, 0.8); head.add(e);
    const g = glowSprite(EYE[mood], 1.4); g.position.copy(e.position); g.position.z += 0.1; head.add(g); eyes.push(g);
  }
  // roots hanging from her jaw and the underside of her neck (the land's roots torn up with her)
  const barkMat = own(bark.barkFor('dead')); mats.push(barkMat);
  const rootCurves = [];
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.32, z = 0.9 - (i % 3) * 0.5, L = 1.4 + (i % 3) * 0.7;
    rootCurves.push({ pts: [[x, -0.6, z], [x + 0.15, -0.6 - L * 0.45, z + 0.12], [x - 0.12, -0.6 - L, z - 0.05]], r: 0.09 + (i % 2) * 0.04, taper: 0.15, tint: '#c8b090' });
  }
  const roots = barkTubes(rootCurves, barkMat, { seg: 8, radial: 5 });
  head.add(roots);

  // ---- the pose, every frame: the centreline sways, the neck lunges / rears, pieces sit along it
  const ctrl = SPINE.map(p => new THREE.Vector3(...p));
  const curve = new THREE.CatmullRomCurve3(ctrl.map(p => p.clone()), false, 'centripetal');
  const T = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(), nrm = new THREE.Vector3(), basis = new THREE.Matrix4();
  let t = 0, cur = 'idle', one = null, sink = 0, rear = 0, talk = 0;
  function pose(dt) {
    t += dt;
    // one-shots: lunge (attack), recoil (hit), roar (head up, jaw wide), dead (sinks into the ground)
    let lunge = 0, recoil = 0, roar = 0;
    if (one) {
      one.t += dt; const k = Math.min(1, one.t / one.dur);
      if (one.name === 'attack') lunge = k < 0.45 ? -0.35 * (k / 0.45) : k < 0.62 ? -0.35 + 1.35 * ((k - 0.45) / 0.17) : 1 - (k - 0.62) / 0.38;
      else if (one.name === 'hit') recoil = Math.sin(k * Math.PI);
      else if (one.name === 'roar') roar = Math.sin(k * Math.PI);
      if (k >= 1 && one.name !== 'dead') one = null;
    }
    if (cur === 'dead') sink = Math.min(9, sink + dt * 1.6); else sink = Math.max(0, sink - dt * 3);
    rear += ((cur === 'talk' ? 0.35 : 0) - rear) * Math.min(1, dt * 3);
    for (let i = 0; i < ctrl.length; i++) {
      const u = i / (ctrl.length - 1), b = SPINE[i];
      const neck = Math.max(0, (u - 0.72) / 0.28);
      curve.points[i].set(
        b[0] + Math.sin(t * 0.7 + u * 7) * 0.22 * (1 - neck),
        b[1] + Math.sin(t * 0.9 + u * 9) * 0.25 + neck * (rear * 0.8 + roar * 0.9 - lunge * 2.6 - recoil * 0.4) - sink,
        b[2] + Math.cos(t * 0.6 + u * 5) * 0.15 + neck * (lunge * 3.2 - recoil * 0.9 - roar * 0.5),
      );
    }
    curve.updateArcLengths?.();
    let a = 0, b2 = 0, r = 0;
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1) * 0.94;                        // the last stretch is the head's own
      curve.getPointAt(u, P); curve.getTangentAt(u, T);
      const rad = RADIUS(u) * (low ? 1.12 : 1);
      side.crossVectors(up, T).normalize(); if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      nrm.crossVectors(T, side).normalize();
      basis.makeBasis(side, nrm, T); Q.setFromRotationMatrix(basis);
      const hidden = P.y + rad < -0.2;                     // under the ground: not drawn
      const set = i % 2 ? bodyB : bodyA, j = i % 2 ? b2++ : a++;
      const sz = set.size, s = hidden ? 0 : 1;
      M.compose(P, Q, S.set(rad * 2.1 / sz.x * s, rad * 1.7 / sz.y * s, rad * 2.4 / sz.z * s));
      set.mesh.setMatrixAt(j, M);
      if (i % 2 === 0 && r < ridge.mesh.count) {
        const top = P.clone().addScaledVector(nrm, rad * 0.75);
        const rs = hidden || top.y < 0 ? 0 : 0.45 + rad * 0.4;
        M.compose(top, Q.clone().multiply(new THREE.Quaternion().setFromEuler(E.set(-1.2, 0, 0))), S.set(rs, rs * 1.3, rs));
        ridge.mesh.setMatrixAt(r++, M);
      }
    }
    for (const s of [bodyA, bodyB, ridge]) s.mesh.instanceMatrix.needsUpdate = true;
    // the head rides the end of the line, looking along it (down toward the street when it strikes)
    curve.getPointAt(0.965, P); curve.getTangentAt(0.98, T);
    head.position.copy(P);
    const pitch = Math.atan2(-T.y, Math.hypot(T.x, T.z)) * 0.6 + 0.25 + lunge * 0.35 - roar * 0.5;
    head.rotation.set(pitch, Math.atan2(T.x, T.z) * 0.3, Math.sin(t * 0.5) * 0.05);
    talk = cur === 'talk' ? Math.abs(Math.sin(t * 6)) : 0;
    jawG.rotation.x = 0.08 + talk * 0.45 + roar * 0.7 + Math.max(0, lunge) * 0.4;
    const glow = 1.2 + 0.25 * Math.sin(t * 2.2) + roar * 0.8;
    for (const g of eyes) g.scale.setScalar(glow);
  }
  pose(0);
  return {
    obj: root, kind: 'giant', h: 7, mats, front: 2.6,
    get anim() { return cur; },
    play(name, { dur = 0 } = {}) {
      const n = name === 'dead' ? 'dead' : name === 'hit' ? 'hit' : /roar|cast|channel|point|cheer/.test(name) ? 'roar' : name === 'talk' ? 'talk' : 'attack';
      if (n === 'dead') { cur = 'dead'; one = null; return; }
      if (n === 'talk') { cur = 'talk'; return; }
      one = { name: n, t: 0, dur: Math.max(0.4, dur || (n === 'attack' ? 0.9 : 0.7)) }; cur = n;
    },
    loop(name) { if (cur === 'dead' && name === 'dead') return; if (!one) cur = name === 'dead' ? 'dead' : name === 'talk' ? 'talk' : 'idle'; },
    update(dt) { pose(dt); },
    dispose() {
      for (const m of mats) m.dispose();
      root.traverse(o => { if (o.isMesh || o.isInstancedMesh) o.geometry?.dispose(); if (o.isSprite) o.material.dispose(); });
    },
  };
}

// ------------------------------------------------------------------------------------------------ the Undermaw's Hand
async function buildRootHand({ low = false } = {}) {
  const { bk, bark } = await kits(low);
  const barkMat = own(bark.barkFor('dead')), tipMat = new THREE.MeshStandardMaterial({ color: '#9ad8ff', emissive: '#5ab8ff', emissiveIntensity: 1.1, roughness: 0.35 });
  const mats = [barkMat, tipMat];
  const tint = (g, c) => { const col = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = col.r; a[i + 1] = col.g; a[i + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const root = new THREE.Group(), arm = new THREE.Group(); root.add(arm);
  const seg = (parent, r0, r1, len, c = '#c8aa90') => {
    const g = new THREE.Group(); const geo = tint(new THREE.CylinderGeometry(r1, r0, len, 9, 3), c);
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * len * 0.8);
    const m = new THREE.Mesh(geo, barkMat); m.position.y = len / 2; m.castShadow = true; g.add(m); parent.add(g); return { g, len };
  };
  const fore = seg(arm, 0.8, 0.58, 5.2); fore.g.position.y = -1.6;
  // knots of moss-grown stone grown into the forearm (Biome Kit boulders, one draw)
  const knots = rockSet(bk, 'mossy_boulder', 9, { look: 0, quality: low ? 'medium' : 'high', moss: 0.8, tone: '#6e6a5e' }); mats.push(knots.mat);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
  for (let i = 0; i < 9; i++) { const a = i * 1.7, s = 0.32 + (i % 3) * 0.08; knots.mesh.setMatrixAt(i, M.compose(P.set(Math.cos(a) * 0.62, 0.4 + i * 0.55, Math.sin(a) * 0.62), Q.identity(), S.set(s / knots.size.x * 1.6, s / knots.size.y * 1.4, s / knots.size.z * 1.6))); }
  fore.g.add(knots.mesh);
  const palm = new THREE.Group(); palm.position.y = fore.len; fore.g.add(palm);
  const pg = tint(new THREE.SphereGeometry(1, 14, 10), '#b49a80'); const pm = new THREE.Mesh(pg, barkMat); pm.scale.set(1.15, 0.9, 0.5); pm.position.y = 0.6; pm.castShadow = true; palm.add(pm);
  const fingers = [];
  for (let f = 0; f < 5; f++) {
    const thumb = f === 4, base = new THREE.Group();
    base.position.set(thumb ? -1.05 : -0.75 + f * 0.5, thumb ? 0.4 : 1.35, 0.05); base.rotation.z = thumb ? 0.9 : (f - 1.5) * -0.12; palm.add(base);
    let parent = base; const knuckles = [];
    for (let k = 0; k < 3; k++) { const L = (thumb ? 0.55 : 0.75) * (1 - k * 0.15); const s = seg(parent, 0.22 - k * 0.04, 0.18 - k * 0.04, L, k % 2 ? '#b8987e' : '#c8aa90'); s.g.position.y = k ? parent.userData.len : 0; s.g.userData.len = L; knuckles.push(s.g); parent = s.g; }
    const tp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), tipMat); tp.position.y = parent.userData.len; parent.add(tp);
    const gl = glowSprite('#7ac8ff', 0.7); gl.position.copy(tp.position); parent.add(gl);
    fingers.push(knuckles);
  }
  // rootlets trailing from the palm and wrist
  const lets = [];
  for (let i = 0; i < 8; i++) { const x = (i - 3.5) * 0.24, z = (i % 2 ? 0.2 : -0.2); lets.push({ pts: [[x, 0.3, z], [x + 0.1, -0.5, z + 0.1], [x - 0.05, -1.4 - (i % 3) * 0.3, z]], r: 0.05, taper: 0.2, tint: '#9a8470' }); }
  palm.add(barkTubes(lets, barkMat, { seg: 6, radial: 4 }));
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  let cur = 'idle', t = 0, slam = 0, slamDur = 0.8;
  return {
    obj: root, kind: 'giant', h: box.max.y, mats, front: Math.max(box.max.z, 1.5),
    get anim() { return cur; },
    play(name, { dur = 0 } = {}) { cur = name === 'dead' ? 'dead' : name === 'talk' || name === 'hit' ? 'talk' : 'attack'; if (cur === 'attack') { slam = 0.0001; slamDur = dur || 0.8; } },
    loop(name) { if (cur !== 'attack' || slam <= 0) cur = name === 'dead' ? 'dead' : 'idle'; },
    update(dt) {
      t += dt;
      let pitch = Math.sin(t * 0.7) * 0.06, curl = 0.25 + Math.sin(t * 1.1) * 0.08;
      if (slam > 0) { slam += dt; const k = Math.min(1, slam / slamDur), u = k < 0.45 ? -0.3 * (k / 0.45) : k < 0.6 ? -0.3 + 1.3 * ((k - 0.45) / 0.15) : 1 - (k - 0.6) / 0.4; pitch = u; curl = k < 0.5 ? 0.1 : 0.7; if (k >= 1) slam = 0; }
      if (cur === 'talk') curl = 0.3 + Math.abs(Math.sin(t * 5)) * 0.5;
      if (cur === 'dead') { pitch = Math.min(1.3, (arm.rotation.x || 0) + dt * 0.8); curl = 0.9; }
      arm.rotation.x = pitch; arm.rotation.z = Math.sin(t * 0.5) * 0.05;
      fingers.forEach((kn, f) => kn.forEach((g, k) => { g.rotation.x = curl * (k ? 0.9 : 0.5) + Math.sin(t * 1.3 + f) * 0.04; }));
    },
    dispose() { for (const m of mats) m.dispose(); root.traverse(o => { if (o.isMesh || o.isInstancedMesh) o.geometry?.dispose(); if (o.isSprite) o.material.dispose(); }); },
  };
}

// ------------------------------------------------------------------------------------------------ the Undermaw
async function buildUndermaw({ low = false } = {}) {
  const { bk, bark } = await kits(low);
  const quality = low ? 'medium' : 'high';
  const barkA = own(bark.barkFor('dead')), barkB = own(bark.barkFor('oak'));
  const eyeW = new THREE.MeshStandardMaterial({ color: '#f0e0c0', emissive: '#ff6a5a', emissiveIntensity: 0.25, roughness: 0.25 });
  const pupil = new THREE.MeshStandardMaterial({ color: '#1a0406', roughness: 0.2 });
  const lidM = new THREE.MeshStandardMaterial({ color: '#4a2e2a', roughness: 0.8 });
  const heartM = new THREE.MeshStandardMaterial({ color: '#b8303a', emissive: '#ff3a4a', emissiveIntensity: 0.5, roughness: 0.35 });
  const mats = [barkA, barkB, eyeW, pupil, lidM, heartM];
  const root = new THREE.Group(), roots = [];
  // nine roots arching up out of the pit, each its own group (the near ones lash down to the street)
  for (let i = 0; i < 9; i++) {
    const a = -1.25 + i * (2.5 / 8), x = Math.sin(a) * 6.5, z = -Math.cos(a) * 2.2, h = 6 + (i % 3) * 1.4, sx = Math.sign(-x || 1), sx2 = Math.sign(x || 1);
    const g = new THREE.Group(); g.position.set(x, 0, z); root.add(g);
    const curve = { pts: [[0, -1, 0], [0.4 * sx, h * 0.45, 0.6], [-0.2 * sx2, h * 0.85, 1.6], [-0.9 * sx2, h, 2.6]], r: 0.62 - (i % 2) * 0.12, taper: 0.3, tint: i % 2 ? '#b89a80' : '#c8a88c' };
    // side rootlets
    const twigs = [0.35, 0.6, 0.8].map((k, j) => ({ pts: [[0.2 * sx * j, h * k, 0.6 + k], [0.9 * (j % 2 ? 1 : -1), h * k + 0.4, 1 + k], [1.6 * (j % 2 ? 1 : -1), h * k - 0.6, 1.2 + k]], r: 0.12, taper: 0.2, tint: '#a88a70' }));
    g.add(barkTubes([curve, ...twigs], i % 2 ? barkA : barkB, { seg: low ? 10 : 16, radial: low ? 6 : 8 }));
    roots.push({ g, base: x, i, h });
  }
  // teeth: pale rock shards along the inner face of every root (one draw)
  const teeth = rockSet(bk, 'shard', 9 * 4, { look: 2, quality, moss: 0, tone: '#e0d2b4' }); mats.push(teeth.mat); root.add(teeth.mesh);
  // the pit's lip: moss-grown boulders round the roots' feet (one draw)
  const lip = rockSet(bk, 'mossy_boulder', 10, { look: 0, quality, moss: 0.7, tone: '#5e5a50', centre: false }); mats.push(lip.mat); root.add(lip.mesh);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler();
  for (let i = 0; i < 10; i++) { const a = -1.4 + i * 0.31, s = 1 + (i % 3) * 0.4; lip.mesh.setMatrixAt(i, M.compose(P.set(Math.sin(a) * 7.4, -0.4, -Math.cos(a) * 2.6 - 0.6), Q.setFromEuler(E.set(0, i, 0)), S.setScalar(s / Math.max(0.5, lip.size.x) * 2))); }
  const eye = new THREE.Group(); eye.position.set(0, 5.2, 0.2); root.add(eye);
  const eb = new THREE.Mesh(new THREE.SphereGeometry(1.5, 24, 18), eyeW); eye.add(eb);
  const pu = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12), pupil); pu.scale.set(0.45, 1, 0.4); pu.position.z = 1.3; eye.add(pu);
  const lid = new THREE.Mesh(new THREE.SphereGeometry(1.62, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), lidM); eye.add(lid);
  const eyeGlow = glowSprite('#ff7a5a', 5); eye.add(eyeGlow);
  const heart = new THREE.Mesh(new THREE.SphereGeometry(1.3, 20, 14), heartM); heart.position.set(0, 1.6, 0.4); heart.scale.set(1, 1.2, 0.9); root.add(heart);
  const veins = [];
  for (let k = 0; k < 6; k++) veins.push({ pts: [[0, 0, 0], [Math.cos(k) * 1.6, 0.8, Math.sin(k)], [Math.cos(k) * 3, -0.6, Math.sin(k) * 1.5]], r: 0.15, taper: 0.4, tint: '#9a5448' });
  const vm = barkTubes(veins, barkA, { seg: 8, radial: 5 }); vm.position.copy(heart.position); root.add(vm);
  const heartGlow = glowSprite('#ff4a5a', 4); heartGlow.position.copy(heart.position); heartGlow.position.z += 0.8; root.add(heartGlow);
  root.updateMatrixWorld(true);
  let cur = 'idle', t = 0, strike = 0, part = null;
  function placeTeeth() {
    let n = 0;
    for (const r of roots) for (let k = 0; k < 4; k++) {
      P.set(0, r.h * (0.3 + k * 0.17), 0.7); r.g.localToWorld(P); root.worldToLocal(P);
      Q.setFromEuler(E.set(Math.PI / 2 + r.g.rotation.x, 0, r.g.rotation.z));
      teeth.mesh.setMatrixAt(n++, M.compose(P, Q, S.setScalar(0.42)));
    }
    teeth.mesh.instanceMatrix.needsUpdate = true;
  }
  return {
    obj: root, kind: 'giant', h: 9, mats, front: 3.5,
    get anim() { return cur; },
    /** The part the sim has down (root | eye | heart): it drives which piece comes forward. */
    setPart(p) { part = p; },
    play(name) { cur = name === 'dead' ? 'dead' : name === 'talk' || name === 'hit' ? 'talk' : 'attack'; if (cur === 'attack') strike = 0.0001; },
    loop(name) { if (cur !== 'attack' || strike <= 0) cur = name === 'dead' ? 'dead' : 'idle'; },
    update(dt) {
      t += dt;
      if (strike > 0) { strike += dt; if (strike > 0.9) strike = 0; }
      const lash = strike > 0 ? Math.sin(Math.min(1, strike / 0.9) * Math.PI) : 0;
      for (const r of roots) {
        const near = Math.abs(r.base) < 2.5;
        r.g.rotation.x = Math.sin(t * 0.8 + r.i) * 0.06 + (near ? lash * 0.9 : lash * 0.15) + (part === 'root' && near ? 0.75 : 0);
        r.g.rotation.z = Math.sin(t * 0.6 + r.i * 1.3) * 0.05;
      }
      root.updateMatrixWorld(true); placeTeeth();
      const look = cur === 'talk' || part === 'eye';
      eye.position.y += ((part === 'eye' ? 2.4 : 5.2) - eye.position.y) * Math.min(1, dt * 4);
      eye.position.z += ((part === 'eye' ? 2.2 : 0.2) - eye.position.z) * Math.min(1, dt * 4);
      lid.rotation.x = look ? -0.9 : -0.35 + Math.max(0, Math.sin(t * 0.4)) ** 20 * 1.2;
      pu.position.x = Math.sin(t * 0.7) * 0.35; eyeW.emissiveIntensity = part === 'eye' ? 0.8 : 0.25; eyeGlow.material.opacity = part === 'eye' ? 0.9 : 0.35;
      const beat = Math.pow(Math.max(0, Math.sin(t * (part === 'heart' ? 5 : 2.6))), 8);
      const hs = (part === 'heart' ? 1.45 : 1) * (1 + beat * 0.12);
      heart.scale.set(hs, hs * 1.2, hs * 0.9); heart.position.z += ((part === 'heart' ? 2.4 : 0.4) - heart.position.z) * Math.min(1, dt * 3);
      vm.position.copy(heart.position); heartGlow.position.set(heart.position.x, heart.position.y, heart.position.z + 0.8);
      heartM.emissiveIntensity = (part === 'heart' ? 1.1 : 0.45) + beat * 0.6; heartGlow.material.opacity = 0.35 + beat * 0.5 + (part === 'heart' ? 0.3 : 0);
      if (cur === 'dead') { root.position.y = Math.max(-9, root.position.y - dt * 1.5); }
    },
    dispose() { for (const m of mats) m.dispose(); root.traverse(o => { if (o.isMesh || o.isInstancedMesh) o.geometry?.dispose(); if (o.isSprite) o.material.dispose(); }); },
  };
}

// ------------------------------------------------------------------------------------------------ flame aura
/** Tongues of flame licking up round a body (a giant ghost: Aldric Eternal, the Lantern Wraith). */
export function flameAura(group, box, color) {
  const m = new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 });
  const n = 24, list = [], H = box.max.y - box.min.y, Wd = Math.max(box.max.x - box.min.x, 0.5);
  for (let i = 0; i < n; i++) { const sp = new THREE.Sprite(m); sp.userData = { x: (Math.random() - 0.5) * Wd * 0.7, z: (Math.random() - 0.5) * Wd * 0.4, y0: box.min.y + Math.random() * H * 0.6, p: Math.random() }; group.add(sp); list.push(sp); }
  let t = 0;
  return {
    update(dt) { t += dt; for (const sp of list) { const u = sp.userData, k = (t * 0.6 + u.p) % 1; sp.position.set(u.x * (1 - k * 0.5), u.y0 + k * H * 0.7, u.z); sp.scale.setScalar(H * 0.42 * (1 - k) + 0.05); } },
    dispose() { m.dispose(); },
  };
}

/** Build a giant (hd.js buildHd for `type: 'giant'`). */
export async function buildGiant(spec, opts = {}) {
  if (spec.giant === 'serpent') return buildSerpent(spec, opts);
  if (spec.giant === 'undermaw') return buildUndermaw(opts);
  if (spec.giant === 'roothand') return buildRootHand(opts);
  throw new Error('no giant ' + spec.giant);
}
