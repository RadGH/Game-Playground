// Folk 3D — crowds of townsfolk drawn in 3D for any page (T4, tools overhaul 2026-12-15: the Crowd Kit's and the Schedule
// Kit's review pages; the owner: "Show their simulation as Tabard townsfolk … Use instancing or a shared-material budget so
// hundreds of agents stay smooth … far agents can be simpler").
//
// Two tiers, the way Planet Kit draws its towns' people (planetkit/js/towns.js, M4):
//   * everyone: ONE instanced, GPU-animated figure (legs, tunic, sleeves, hands, head, hair — ~1.75 m, its legs and arms
//     swung in the vertex shader while it walks): one draw for hundreds, each person's own clothes, skin and hair colours
//     (folkLook: by job / role and seed, the same everywhere);
//   * the few nearest the camera's target: a real Tabard body dressed by their job (Tabard's town & trades wardrobe,
//     trades.js dressFor), built one at a time and faded in (dithered) as the simple figure fades out; bodies are kept for
//     people who come back. Phones get fewer.
//
//   const folk = createFolk3D({ THREE, parent: scene, quality, groundAt, renderer, camera })
//   folk.setPeople([{ id, seed, role, job, label, small? }])    // once per crowd (or when it changes)
//   folk.update(dt, poses, focus)   // every frame; poses[i] = { x, z, heading, moving, speed?, hidden? } for people[i];
//                                   // focus = [x, z]: who wears a Tabard body (the camera's target)
//   folk.stats() → { people, shown, tabard, building, draws }   folk.dispose()
//
// Pure helpers (node tests: tests/folk3d.test.js): folkLook(person), pickNear(poses, focus, max, inR, outR, current),
// folkPose(pose, groundAt) → { x, y, z, yaw, scale }.

/** Clothes by job / role (tunic colours, sRGB) — the Tabard trades wardrobe's colours, roughly (as Planet Kit's towns). */
export const FOLK_CLOTHES = {
  smith: ['#4a3a2e', '#5a4636'], groom: ['#7a5a36', '#6a5a3a'], carpenter: ['#8a6a3a', '#6e5a40'], innkeeper: ['#7a2e2a', '#8a5a2e'],
  watch: ['#3a4e7a', '#7a2e2e'], priest: ['#d8d4c8', '#5a5a62'], healer: ['#4e7a5a', '#e0dccf'], clerk: ['#3e4a5e', '#5e4a6e'],
  farmer: ['#6e7a3a', '#8a7a4a'], shopkeeper: ['#5e3e6e', '#2e5e6a', '#8a4a2e'], trader: ['#8a3a4a', '#2e5e6a', '#9a7a3a'],
  villager: ['#a0522d', '#4e6e9a', '#6a8a4a', '#9a7a3a', '#8a3a4a', '#5a7a7a', '#c8b48a'], labourer: ['#6a5a40', '#5a6a4a', '#7a6a5a'],
  elder: ['#4a4a5a', '#5a3a4a', '#3e5a4a'], child: ['#c06a3a', '#4a8ac0', '#c0a03a', '#6ac07a'],
  hero: ['#b8892e'], companion: ['#2e7a6e', '#3a6a8a', '#6a4a8a'],
};
const SKINS = ['#f1c6a8', '#d9a07a', '#b07850', '#7a4e32'], HAIRS = ['#2a1e16', '#5a3a22', '#a87a3a', '#d8c08a', '#8a8a8a', '#7a2e1a'];
/** A person's look from their roster entry: { cloth, skin, hair, small (a child) } — same seed, same look everywhere. */
export function folkLook(p) {
  const s = (p.seed >>> 0) || 1, list = FOLK_CLOTHES[p.job] || FOLK_CLOTHES[p.role] || FOLK_CLOTHES.villager;
  return { cloth: list[s % list.length], skin: SKINS[(s >>> 5) % SKINS.length], hair: HAIRS[(s >>> 9) % HAIRS.length], small: p.role === 'child' || !!p.small };
}
/** A pose on the ground: feet at groundAt(x, z), turned to its heading (facing +z at 0), a child at 0.72×. */
export function folkPose(pose, groundAt = () => 0, small = false) {
  return { x: pose.x, y: groundAt(pose.x, pose.z), z: pose.z, yaw: pose.heading || 0, scale: small ? 0.72 : 1 };
}
/**
 * Who wears a Tabard body: the up-to-`max` people nearest `focus` within `inR` metres (a person already wearing one keeps
 * it out to `outR`, so it doesn't flicker at the edge). Hidden people never do. → Set of indices.
 */
export function pickNear(poses, focus, max, inR, outR = inR, current = new Set()) {
  if (!focus || max <= 0) return new Set();
  const near = [];
  for (let i = 0; i < poses.length; i++) {
    const p = poses[i]; if (!p || p.hidden) continue;
    const d = Math.hypot(p.x - focus[0], p.z - focus[1]);
    if (d < (current.has(i) ? outR : inR)) near.push([d, i]);
  }
  near.sort((a, b) => a[0] - b[0]);
  return new Set(near.slice(0, max).map(n => n[1]));
}
/** How many Tabard bodies, and how near, by quality (phones: Low / Medium). */
// (F3, phone frame check: a body is built over several frames but still spikes a slow phone — Low swaps bodies less often:
// a wider gap between taking one on and letting it go, and more spare bodies kept for people who come back)
export const FOLK_TABARD = { low: { max: 3, in: 14, out: 24, spare: 10 }, medium: { max: 6, in: 22, out: 26, spare: 4 }, high: { max: 10, in: 28, out: 32, spare: 4 } };

const FADE_S = 0.45;
const DITHER = 'if (FADE < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= FADE) discard;';

export function createFolk3D({ THREE, parent, quality = 'medium', groundAt = () => 0, renderer = null, camera = null, tabard = null, shadows = true } = {}) {
  const TAB = { ...(FOLK_TABARD[quality] || FOLK_TABARD.medium), ...(tabard || {}) };
  const group = new THREE.Group(); group.name = 'folk'; parent.add(group);
  // ---------------- the simple figure: per vertex its role (0 cloth, 1 skin, 2 hair, 3 legs, 4 leather) and limb
  // (1 / 2 legs from the hip, 3 / 4 arms from the shoulder), facing +z
  const geo = (() => {
    const pos = [], nrm = [], role = [], limb = [];
    const add = (g, [x, y, z], r, l) => { const ng = g.index ? g.toNonIndexed() : g; ng.translate(x, y, z); const P = ng.attributes.position.array, N = ng.attributes.normal.array; for (let i = 0; i < P.length / 3; i++) { pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); nrm.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); role.push(r); limb.push(l); } ng.dispose(); };
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const C = (rt, rb, h) => new THREE.CylinderGeometry(rt, rb, h, 8);
    for (const [sx, l] of [[-1, 1], [1, 2]]) { add(C(0.075, 0.065, 0.82), [sx * 0.1, 0.47, 0], 3, l); add(B(0.15, 0.08, 0.27), [sx * 0.1, 0.04, 0.04], 4, l); }
    add(C(0.2, 0.23, 0.6), [0, 1.18, 0], 0, 0); add(C(0.24, 0.29, 0.28), [0, 0.86, 0], 0, 0); add(C(0.215, 0.215, 0.05), [0, 0.98, 0], 4, 0);
    for (const [sx, l] of [[-1, 3], [1, 4]]) { add(C(0.055, 0.05, 0.56), [sx * 0.27, 1.19, 0], 0, l); add(new THREE.SphereGeometry(0.05, 6, 4), [sx * 0.27, 0.87, 0.01], 1, l); }
    add(new THREE.IcosahedronGeometry(0.13, 1), [0, 1.62, 0], 1, 0);
    add(new THREE.SphereGeometry(0.14, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), [0, 1.645, -0.012], 2, 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('aRole', new THREE.Float32BufferAttribute(role, 1)); g.setAttribute('aLimb', new THREE.Float32BufferAttribute(limb, 1));
    return g;
  })();
  const U = { uTime: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ name: 'folk', roughness: 0.85, metalness: 0 });
  const VERT = `
attribute float aRole; attribute float aLimb; attribute vec3 aCloth; attribute vec3 aSkin; attribute vec3 aHair; attribute vec3 aAnim;
uniform float uTime; varying vec3 vFolkCol; varying float vFolkFade;
vec3 folkSwing(vec3 p, float a, float pivot) { float c = cos(a), s = sin(a); float y = p.y - pivot; return vec3(p.x, pivot + y * c - p.z * s, y * s + p.z * c); }
float folkAngle() {
  float t = uTime * 6.5 + aAnim.x, w = sin(t) * 0.55 * aAnim.y + sin(uTime * 1.3 + aAnim.x) * 0.04 * (1.0 - aAnim.y);
  return aLimb < 0.5 ? 0.0 : aLimb < 1.5 ? w : aLimb < 2.5 ? -w : aLimb < 3.5 ? -w * 0.9 : w * 0.9;
}`;
  const patchVert = (sh, normals = true) => sh.vertexShader
    .replace('#include <common>', '#include <common>\n' + VERT)
    .replace('#include <beginnormal_vertex>', normals ? '#include <beginnormal_vertex>\nobjectNormal = folkSwing(objectNormal, folkAngle(), 0.0);' : '#include <beginnormal_vertex>')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
float fa = folkAngle();
transformed = folkSwing(transformed, fa, aLimb < 2.5 ? 0.88 : 1.46);
transformed.y += abs(sin(uTime * 6.5 + aAnim.x)) * 0.035 * aAnim.y;
vFolkFade = aAnim.z;
vFolkCol = aRole < 0.5 ? aCloth : aRole < 1.5 ? aSkin : aRole < 2.5 ? aHair : aRole < 3.5 ? aCloth * 0.45 + vec3(0.03) : vec3(0.09, 0.06, 0.04);`);
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = patchVert(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFolkCol; varying float vFolkFade;')
      .replace('#include <clipping_planes_fragment>', DITHER.split('FADE').join('vFolkFade') + '\n#include <clipping_planes_fragment>')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vFolkCol;');
  };
  mat.customProgramCacheKey = () => 'folk3d-v1';
  // the shadow: the same swing (a depth material with the patch), so shadows walk too
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = sh => { sh.uniforms.uTime = U.uTime; sh.vertexShader = patchVert(sh, false); };
  depth.customProgramCacheKey = () => 'folk3d-depth-v1';

  let mesh = null, people = [], looks = [], cols = [], phase = [];
  const tab = new Map();             // person index → { body, u, fade, clip, failed, dropped }
  let kit = null, kitLoading = null, building = 0, current = new Set();
  const stats = { people: 0, shown: 0, tabard: 0, building: 0, draws: 1 };
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();

  function setPeople(list) {
    for (const e of tab.values()) drop(e);
    tab.clear(); current = new Set();
    people = list; looks = list.map(folkLook);
    cols = looks.map(L => [L.cloth, L.skin, L.hair].map(hex => { _c.set(hex); return [_c.r, _c.g, _c.b]; }));
    phase = list.map(p => ((p.seed >>> 0) % 628) / 100);
    if (mesh) { group.remove(mesh); mesh.geometry.dispose(); }
    const g = geo.clone(), n = Math.max(1, list.length);
    for (const [k, sz] of [['aCloth', 3], ['aSkin', 3], ['aHair', 3], ['aAnim', 3]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * sz), sz));
    mesh = new THREE.InstancedMesh(g, mat, n); mesh.frustumCulled = false; mesh.name = 'folk figures'; mesh.count = 0;
    mesh.castShadow = shadows; mesh.receiveShadow = true; mesh.customDepthMaterial = depth;
    group.add(mesh);
    stats.people = list.length;
  }

  // ---------------- Tabard bodies
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
  function loadKit() {
    kitLoading ||= Promise.all([import('../avatar-3d/tabard/js/tabard.js'), import('../avatar-3d/tabard/js/trades.js')])
      .then(async ([T, TR]) => { const [D, W] = await Promise.all([T.loadTabardData(), TR.loadTrades()]); kit = { T, TR, D, W }; return kit; })
      .catch(e => { console.warn('folk3d: Tabard bodies not available —', e?.message || e); kit = false; return null; });
    return kitLoading;
  }
  function fadeMaterials(root, u) {
    root.traverse(o => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m || m.userData.folkFade) continue;
        m.userData.folkFade = u;
        const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
        m.onBeforeCompile = (sh, r) => {
          prev?.call(m, sh, r);
          sh.uniforms.uFolkFade = u;
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFolkFade;')
            .replace('#include <clipping_planes_fragment>', DITHER.split('FADE').join('uFolkFade') + '\n#include <clipping_planes_fragment>');
        };
        const base = prevKey && prevKey !== THREE.Material.prototype.customProgramCacheKey ? prevKey.call(m) : '';
        m.customProgramCacheKey = () => base + '|folk3d-fade-v1';
        m.needsUpdate = true;
      }
    });
  }
  async function build(e, p) {
    building++;
    try {
      const K = kit || await loadKit(); if (!K) { e.failed = true; return; }
      const sex = p.sex || ((p.seed >>> 3) % 2 ? 'female' : 'male');
      const d = p.items ? { items: p.items } : K.TR.dressFor({ id: p.id, seed: p.seed, role: p.role === 'hero' || p.role === 'companion' ? 'villager' : p.role, job: p.job, label: p.label, work: p.work }, K.W, K.D.items, { sex, tools: false });
      const body = await K.T.createTabard({ body: sex, items: d.items, clip: 'idle', clothDetail: 'low', texSize: quality === 'high' ? 'auto' : 512, pace: nextFrame });
      const u = { value: 0 };
      fadeMaterials(body.group, u);
      body.group.traverse(o => { if (o.isMesh) { o.castShadow = shadows; o.receiveShadow = true; } });
      body.group.visible = false;
      if (renderer && camera) { try { const { warmShaders } = await import('./shader-warm.js'); body.group.visible = true; group.add(body.group); await warmShaders(renderer, body.group, { camera, into: ['screen'], shadows: false }); } catch { /* warm is a nicety */ } body.group.visible = false; }
      if (e.dropped) { body.group.removeFromParent(); body.dispose?.(); return; }
      e.body = body; e.u = u; e.clip = 'idle';
      group.add(body.group);
    } catch (err) { console.warn('folk3d: a Tabard body failed —', err?.message || err); e.failed = true; }
    finally { building--; }
  }
  function drop(e) { e.dropped = true; if (e.body) { e.body.group.removeFromParent(); e.body.dispose?.(); e.body = null; } }

  function update(dt, poses, focus = null) {
    if (!mesh) return;
    U.uTime.value = (U.uTime.value + dt) % 1000;
    // who wears a body (built one at a time), fades, placing, clips
    const want = TAB.max > 0 ? pickNear(poses, focus, TAB.max, TAB.in, TAB.out, current) : new Set();
    current = want;
    if (want.size && kit === null) loadKit();
    if (!building && kit) for (const i of want) if (!tab.has(i)) { const e = { fade: 0 }; tab.set(i, e); build(e, people[i]); break; }
    let shownTab = 0;
    for (const [i, e] of tab) {
      const on = want.has(i) && !!e.body;
      e.fade = Math.max(0, Math.min(1, e.fade + (on ? 1 : -1) * dt / FADE_S));
      if (!e.body) { if (!want.has(i) && !building) tab.delete(i); continue; }
      e.u.value = e.fade;
      const P = poses[i];
      e.body.group.visible = e.fade > 0.002 && !!P && !P.hidden;
      if (!e.body.group.visible) continue;
      shownTab++;
      const F = folkPose(P, groundAt, looks[i].small);
      e.body.group.position.set(F.x, F.y, F.z); e.body.group.rotation.y = F.yaw; e.body.group.scale.setScalar(F.scale);
      const clip = P.moving ? 'walk' : (P.clip && P.clip !== 'walk' ? P.clip : 'idle');
      if (e.clip !== clip) { try { e.body.play(clip, 0.25); } catch { e.body.play('idle', 0.25); } e.clip = clip; }
      if (e.body._mixer) e.body._mixer.timeScale = P.moving ? Math.max(0.6, Math.min(1.6, (P.speed || 1.35) / 1.35)) : 1;
      e.body.update(dt);
    }
    // keep a few spare bodies for people who come back; drop the oldest beyond that
    const spare = [...tab].filter(([i, e]) => e.body && e.fade === 0 && !want.has(i));
    const keep = TAB.spare ?? 4;
    if (tab.size > TAB.max + keep) for (const [i, e] of spare.slice(0, tab.size - TAB.max - keep)) { drop(e); tab.delete(i); }
    // everyone else: the simple figure (fading out under a body)
    const A = mesh.geometry.attributes;
    let k = 0;
    for (let i = 0; i < people.length; i++) {
      const P = poses[i]; if (!P || P.hidden) continue;
      const cheap = 1 - (tab.get(i)?.body ? tab.get(i).fade : 0); if (cheap <= 0.002) continue;
      const F = folkPose(P, groundAt, looks[i].small);
      mesh.setMatrixAt(k, _m.compose(_p.set(F.x, F.y, F.z), _q.setFromAxisAngle(UP, F.yaw), _s.setScalar(F.scale)));
      const C = cols[i]; A.aCloth.setXYZ(k, ...C[0]); A.aSkin.setXYZ(k, ...C[1]); A.aHair.setXYZ(k, ...C[2]);
      A.aAnim.setXYZ(k, phase[i], P.moving ? Math.min(1.3, (P.speed || 1.35) / 1.35) : 0, cheap);
      k++;
    }
    mesh.count = k; mesh.instanceMatrix.needsUpdate = true;
    for (const key of ['aCloth', 'aSkin', 'aHair', 'aAnim']) A[key].needsUpdate = true;
    Object.assign(stats, { shown: k + shownTab, tabard: shownTab, building, bodies: [...tab.values()].filter(e => e.body).length });
  }
  return {
    group, setPeople, update, stats: () => ({ ...stats }), get tabard() { return TAB; },
    bodyOf: i => tab.get(i)?.body || null,
    dispose() { for (const e of tab.values()) drop(e); tab.clear(); group.removeFromParent(); mesh?.geometry.dispose(); geo.dispose(); mat.dispose(); depth.dispose(); },
  };
}
