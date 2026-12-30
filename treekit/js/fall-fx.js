// Tree Kit — the fall drawn (V2 felling, 2026-12-10). The numbers are js/fell.js (pure); this file puts them on screen:
//   • the tree's OWN meshes (the same geometry and materials the game draws it with — no new shader programs), cut
//     exactly at the stump height with a face of growth rings over the cut (sliceBark), on a hinge
//     at the cut, tipping under gravity (θ'' = 3g/2L·sin θ), bouncing a little and settling on the game's ground;
//   • leaves shaken loose from the crown while it falls and a burst where it lands, in the species' own leaf colours,
//     drifting down and lying on the ground a few seconds (one instanced draw for every leaf);
//   • wood chips at each axe hit (one more draw) and a shake of the tree (the game applies the tilt to its own copy);
//   • then the crown shrinks away shedding its last leaves, and the game swaps in what lies there (a felled trunk, a
//     log) — or, with lie 'none', the trunk sinks out of sight.
//
//   const fx = createFallFx({ THREE, scene, groundAt(x, z), quality, shadows })
//   fx.fall({ id, parts: [[geometry, material, leafy]], scale, x, y, z, turn, tint?, cut, h, fallDir, push?, leaves,
//             lie, instanced?, onSettle?(f), onDone?(f) })   parts/scale/turn/tint: exactly what the game draws this tree
//             with (instanced: true (default) when the game draws it instanced — the same shader program, none new;
//             false for a game that draws plain meshes);
//             cut = the stump's cut height in the tree's own units (buildStoryTree → t.cut.cut / .broken); h = metres;
//             wood = the cut face's colours (t.cut.wood; else a plain brown wood);
//             leaves = [[r, g, b]] (fell.js leafColours); push = starting swing (rad/s, a car's hit)
//   fx.chips({ at: [x, y, z], toward: [dx, dz], colour?, n? }) · fx.shake(apply(angle), { amp?, time? })
//   fx.update(dt) every frame · fx.falling (Set of ids still moving) · fx.stats · await fx.warm(renderer, camera)
import { restAngle, fallState, fallStep } from './fell.js';
import { cutWood, CUT_RADII } from './build.js';

const QUAL = { low: { leaves: 220, chips: 48 }, medium: { leaves: 380, chips: 72 }, high: { leaves: 560, chips: 96 } };
const CHIP_COLOURS = [[0.82, 0.68, 0.46], [0.74, 0.58, 0.38], [0.9, 0.78, 0.56]];

const PLAIN_WOOD = cutWood({ barkPic: 'oak', bark: [0.62, 0.5, 0.4] });
/**
 * A trunk sliced level at height `cut` (the tree's own units): only what is above stays, and every opening the cut makes
 * is closed with a face of growth rings that shares the bark's own edge (2026-12-29, Far Wilds report 352 "cut trees have
 * a hole in the bottom that was cut": the falling tree was an open tube). Pure arrays: attributes = { name: { array,
 * itemSize, normalized } }, index → { attributes, index, faces (the caps' triangles start here), loops }.
 */
export function sliceBark(attributes, index, cut, wood = PLAIN_WOOD) {
  const names = Object.keys(attributes), P = attributes.position.array, n0 = P.length / 3;
  const more = Object.fromEntries(names.map(n => [n, []])), keep = [], onCut = new Map(), pts = [], links = new Map();
  let n1 = n0;
  const get = (n, v, k) => { const A = attributes[n], s = A.itemSize; return v < n0 ? A.array[v * s + k] : more[n][(v - n0) * s + k]; };
  const y = v => P[v * 3 + 1];
  /** the vertex where edge a → b crosses the cut (one per edge), every attribute between the two */
  const cross = (a, b) => {
    const key = a < b ? a * n0 + b : b * n0 + a; if (onCut.has(key)) return onCut.get(key);
    const f = (cut - y(a)) / (y(b) - y(a));
    for (const n of names) for (let k = 0; k < attributes[n].itemSize; k++) more[n].push(get(n, a, k) + (get(n, b, k) - get(n, a, k)) * f);
    onCut.set(key, n1); return n1++;
  };
  const spot = v => { const k = [0, 2].map(c => Math.round(get('position', v, c) * 1e4)).join(); let i = pts.findIndex(p => p.k === k); if (i < 0) { i = pts.length; pts.push({ k, v }); } return i; };
  for (let t = 0; t < index.length; t += 3) {
    const T = [index[t], index[t + 1], index[t + 2]], up = T.map(v => y(v) > cut), c = up.filter(Boolean).length;
    if (c === 3) { keep.push(...T); continue; }
    if (!c) continue;
    const poly = [], edge = [];
    for (let k = 0; k < 3; k++) {
      const a = T[k], b = T[(k + 1) % 3];
      if (up[k]) poly.push(a);
      if (up[k] !== up[(k + 1) % 3]) { const v = cross(a, b); poly.push(v); edge.push(v); }
    }
    for (let k = 1; k + 1 < poly.length; k++) keep.push(poly[0], poly[k], poly[k + 1]);
    const [a, b] = edge.map(spot);
    if (a !== b) { (links.get(a) || links.set(a, new Set()).get(a)).add(b); (links.get(b) || links.set(b, new Set()).get(b)).add(a); }
  }
  // the openings: the cut's edges joined end to end, each closed with rings of wood
  const faces = keep.length, seen = new Set(), found = [], loops = [];
  for (const start of links.keys()) {
    if (seen.has(start)) continue;
    const loop = []; let at = start;
    while (at !== undefined) { seen.add(at); loop.push(at); at = [...links.get(at)].find(q => !seen.has(q)); }
    if (loop.length < 3) continue;
    const R = loop.map(i => [get('position', pts[i].v, 0), get('position', pts[i].v, 2)]);
    let area = 0, cx = 0, cz = 0;
    R.forEach((a, i) => { const b = R[(i + 1) % R.length], q = a[0] * b[1] - b[0] * a[1]; area += q; cx += (a[0] + b[0]) * q; cz += (a[1] + b[1]) * q; });
    if (Math.abs(area) < 1e-9) continue;
    found.push({ loop, R, area, cx: cx / (3 * area), cz: cz / (3 * area), closed: links.get(loop[loop.length - 1]).has(loop[0]) });
  }
  // the trunk's own face first; a root's (it starts inside the trunk, where nobody sees it) a hair further in, so the two
  // never flicker in one plane
  found.sort((a, b) => Math.abs(b.area) - Math.abs(a.area));
  const lift = found.length ? Math.sqrt(Math.abs(found[0].area)) * 0.012 : 0;
  found.forEach(({ loop, R, area, cx, cz, closed }, rank) => {
    const put = (v, x, z, col, dy = 0) => {                          // a face vertex: like the bark's own at v, but wood, looking down
      for (const n of names) {
        const s = attributes[n].itemSize;
        const over = n === 'position' ? [x, cut + dy, z] : n === 'normal' ? [0, -1, 0] : n === 'uv' ? [0.5, 0.5] : n === 'color' ? col : [];
        for (let k = 0; k < s; k++) more[n].push(over[k] ?? get(n, v, k));
      }
      return n1++;
    };
    const m = R.length, rings = CUT_RADII.map((k, ri) => R.map(([x, z], i) => put(pts[loop[i]].v, cx + (x - cx) * k, cz + (z - cz) * k, wood.cols[ri], ri ? lift * Math.min(rank, 4) : 0)));
    const core = put(pts[loop[0]].v, cx, cz, wood.core, lift * Math.min(rank, 4));
    const tri = (a, b, c) => (area > 0 ? keep.push(a, b, c) : keep.push(a, c, b));       // seen from below
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m;
      for (let ri = 0; ri + 1 < rings.length; ri++) { tri(rings[ri][i], rings[ri][j], rings[ri + 1][j]); tri(rings[ri][i], rings[ri + 1][j], rings[ri + 1][i]); }
      tri(rings[rings.length - 1][i], rings[rings.length - 1][j], core);
    }
    loops.push({ n: m, area: Math.abs(area) / 2, closed, rim: R });
  });
  const out = {};
  for (const n of names) { const A = attributes[n], a = new A.array.constructor(n1 * A.itemSize); a.set(A.array.subarray ? A.array.subarray(0, n0 * A.itemSize) : A.array); a.set(more[n], n0 * A.itemSize); out[n] = { array: a, itemSize: A.itemSize, normalized: A.normalized }; }
  return { attributes: out, index: keep, faces, loops };
}

export function createFallFx({ THREE, scene, groundAt, quality = 'medium', shadows = false, maxFalls = 3 }) {
  const Q = QUAL[quality] || QUAL.medium;
  const group = new THREE.Group(); group.name = 'tree falls'; scene.add(group);
  const stats = { falls: 0, active: 0, leaves: 0, chips: 0, startMs: 0, worstMs: 0, frameMs: 0 };
  const falls = [], falling = new Set();
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpE = new THREE.Euler(), col = new THREE.Color();

  // ------------------------------------------------------------ particles: leaves and chips (CPU, one draw each)
  function leafGeo() {
    // a small leaf: a pointed oval of 4 triangles, bent a little along its middle so it catches the light
    const g = new THREE.BufferGeometry();
    const p = [0, 0, -0.13, 0.055, 0.012, -0.03, 0, 0.02, 0.02, -0.055, 0.012, -0.03, 0.045, 0.01, 0.06, -0.045, 0.01, 0.06, 0, 0, 0.13];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 4, 3, 5, 2, 2, 6, 4, 2, 5, 6]);
    g.computeVertexNormals(); return g;
  }
  function makePool(n, geo, mat, name) {
    const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.name = name; mesh.frustumCulled = false; mesh.count = 0;
    mesh.castShadow = false; mesh.receiveShadow = shadows;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, col.setRGB(1, 1, 1));
    group.add(mesh);
    return { mesh, n, live: 0, p: new Float32Array(n * 3), v: new Float32Array(n * 3), r: new Float32Array(n * 3), w: new Float32Array(n * 3), age: new Float32Array(n), life: new Float32Array(n), gy: new Float32Array(n), size: new Float32Array(n), k: new Uint8Array(n) };
  }
  const leafMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const chipMat = new THREE.MeshLambertMaterial();
  const leaves = makePool(Q.leaves, leafGeo(), leafMat, 'falling leaves');
  const chipGeo = new THREE.BoxGeometry(0.07, 0.025, 0.11);
  const chips = makePool(Q.chips, chipGeo, chipMat, 'wood chips');
  let frameN = 0;
  function spawn(P, x, y, z, vx, vy, vz, c, life, size, kind = 0) {
    let i;
    if (P.live < P.n) i = P.live++;
    else { // the pool is full: take the oldest one lying on the ground
      i = 0; let best = -1; for (let j = 0; j < P.live; j++) { const a = P.age[j] / P.life[j]; if (a > best) { best = a; i = j; } }
    }
    P.p[i * 3] = x; P.p[i * 3 + 1] = y; P.p[i * 3 + 2] = z;
    P.v[i * 3] = vx; P.v[i * 3 + 1] = vy; P.v[i * 3 + 2] = vz;
    for (let k = 0; k < 3; k++) { P.r[i * 3 + k] = Math.random() * 6.28; P.w[i * 3 + k] = (Math.random() - 0.5) * (kind ? 14 : 7); }
    P.age[i] = 0; P.life[i] = life; P.size[i] = size; P.k[i] = kind;
    P.gy[i] = groundAt(x, z);
    P.mesh.setColorAt(i, col.setRGB(c[0], c[1], c[2]));
    if (P.mesh.instanceColor) P.mesh.instanceColor.needsUpdate = true;
    return i;
  }
  function kill(P, i) {
    const j = --P.live;
    if (i === j) return;
    for (const a of ['p', 'v', 'r', 'w']) for (let k = 0; k < 3; k++) P[a][i * 3 + k] = P[a][j * 3 + k];
    for (const a of ['age', 'life', 'gy', 'size', 'k']) P[a][i] = P[a][j];
    P.mesh.getColorAt(j, col); P.mesh.setColorAt(i, col);
  }
  function stepPool(P, dt, leafy) {
    for (let i = P.live - 1; i >= 0; i--) {
      P.age[i] += dt;
      if (P.age[i] >= P.life[i]) { kill(P, i); continue; }
      const o = i * 3;
      if ((i + frameN) % 6 === 0) P.gy[i] = groundAt(P.p[o], P.p[o + 2]);
      const onGround = P.p[o + 1] <= P.gy[i] + 0.03;
      if (onGround) { P.p[o + 1] = P.gy[i] + 0.02; P.v[o] = P.v[o + 1] = P.v[o + 2] = 0; P.r[o] = 0; P.r[o + 2] = 0; continue; }
      if (leafy) {
        // a leaf: falls toward ~1 m/s, flutters sideways, spins
        const t = P.age[i] * 3.1 + i;
        P.v[o + 1] += (-1.6 - P.v[o + 1]) * Math.min(1, dt * 2.2);
        P.v[o] += (Math.sin(t) * 0.7 - P.v[o]) * Math.min(1, dt * 1.6);
        P.v[o + 2] += (Math.cos(t * 0.8) * 0.6 - P.v[o + 2]) * Math.min(1, dt * 1.6);
      } else {
        P.v[o + 1] -= 9.81 * dt;
        P.v[o] *= 1 - dt * 0.4; P.v[o + 2] *= 1 - dt * 0.4;
      }
      for (let k = 0; k < 3; k++) { P.p[o + k] += P.v[o + k] * dt; P.r[o + k] += P.w[o + k] * dt; }
    }
    for (let i = 0; i < P.live; i++) {
      const o = i * 3, left = P.life[i] - P.age[i];
      const s = P.size[i] * Math.min(1, left / 0.8) * Math.min(1, P.age[i] / 0.12 + 0.3);
      tmpE.set(P.r[o], P.r[o + 1], P.r[o + 2]); tmpQ.setFromEuler(tmpE);
      tmpM.compose(tmpV.set(P.p[o], P.p[o + 1], P.p[o + 2]), tmpQ, tmpS.setScalar(s));
      P.mesh.setMatrixAt(i, tmpM);
    }
    P.mesh.count = P.live; P.mesh.instanceMatrix.needsUpdate = true;
    if (P.mesh.instanceColor) P.mesh.instanceColor.needsUpdate = true;
  }

  // ------------------------------------------------------------ the falling tree
  const trimmed = new WeakMap();          // source geometry → Map(cut → trimmed copy)
  /** The part's geometry: bark sliced at the cut with its wood showing (sliceBark), leaves as they are — and
   *  with its own zero aDrawn (a game that slides instances onto its drawn ground reads 0 = stand where you are). */
  function partGeo(src, cut, wood) {
    let per = trimmed.get(src); if (!per) trimmed.set(src, per = new Map());
    const key = cut == null ? 'all' : cut.toFixed(3);
    if (per.has(key)) return per.get(key);
    const g = new THREE.BufferGeometry();
    const own = Object.entries(src.attributes).filter(([n]) => n !== 'aDrawn');
    if (src.index && cut != null) {
      const s = sliceBark(Object.fromEntries(own), src.index.array, cut, wood || PLAIN_WOOD);
      for (const [n, a] of Object.entries(s.attributes)) g.setAttribute(n, new THREE.BufferAttribute(a.array, a.itemSize, a.normalized));
      g.setIndex(s.index);
    } else { for (const [n, a] of own) g.setAttribute(n, a); if (src.index) g.setIndex(src.index); }
    g.setAttribute('aDrawn', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
    g.boundingSphere = src.boundingSphere; g.boundingBox = src.boundingBox;
    per.set(key, g);
    return g;
  }

  /** Start a tree falling. Returns the fall (its id, state, and the group drawn). */
  function fall(o) {
    const t0 = performance.now();
    // one tree at a time per maxFalls: the oldest jumps straight to its end
    while (falls.filter(f => !f.done).length >= maxFalls) finish(falls.find(f => !f.done));
    const scale = o.scale, cutY = (o.cut ?? 0) * scale;
    const dx = Math.sin(o.fallDir), dz = Math.cos(o.fallDir);
    const pivot = new THREE.Group(); pivot.name = 'falling ' + o.id;
    pivot.position.set(o.x, o.y + cutY, o.z);
    const holder = new THREE.Group(); holder.position.y = -cutY; holder.rotation.y = o.turn || 0; holder.scale.setScalar(scale);
    pivot.add(holder);
    const meshes = [];
    for (const [geo, mat, leafy] of o.parts) {
      if (!geo) continue;
      const g2 = partGeo(geo, leafy ? null : o.cut, o.wood);
      const m = o.instanced === false ? new THREE.Mesh(g2, mat) : new THREE.InstancedMesh(g2, mat, 1);
      if (m.isInstancedMesh) { m.setMatrixAt(0, tmpM.identity()); if (leafy && o.tint) m.setColorAt(0, col.setRGB(o.tint[0], o.tint[1], o.tint[2])); }
      if (o.depth?.[meshes.length]) m.customDepthMaterial = o.depth[meshes.length];
      m.frustumCulled = false; m.castShadow = shadows; m.receiveShadow = shadows; m.userData.leafy = !!leafy;
      holder.add(m); meshes.push(m);
    }
    group.add(pivot);
    const L = Math.max(1, o.h - cutY);
    const rest = restAngle(groundAt, o.x, o.y + cutY, o.z, dx, dz, L, Math.max(0.2, L * 0.03));
    const crown = (o.crownY ?? 0.65) * (o.h / scale);   // own units, for shrinking the crown about its middle
    const f = { id: o.id, o, pivot, holder, meshes, dx, dz, axis: new THREE.Vector3(dz, 0, -dx), st: fallState({ L, rest, push: o.push || 0, start: o.push ? 0.02 : 0.035 }), phase: 'fall', t: 0, crown, done: false, leafAcc: 0 };
    falls.push(f); falling.add(o.id);
    stats.falls++;
    const ms = performance.now() - t0; stats.startMs = ms;
    return f;
  }
  /** A point along the falling trunk, s metres from the hinge (world). */
  function along(f, s, out) {
    const th = f.st.th, sn = Math.sin(th), cs = Math.cos(th);
    return out.set(f.pivot.position.x + f.dx * s * sn, f.pivot.position.y + s * cs, f.pivot.position.z + f.dz * s * sn);
  }
  function shed(f, n, burst) {
    const cols = f.o.leaves || [[0.35, 0.5, 0.25]], L = f.st.L, R = Math.max(1.2, f.o.h * 0.22);
    for (let k = 0; k < n; k++) {
      along(f, L * (0.45 + Math.random() * 0.55), tmpV);
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R;
      const c = cols[(Math.random() * cols.length) | 0], j = 0.85 + Math.random() * 0.25;
      const up = burst ? 1 + Math.random() * 2.5 : 0;
      const y0 = tmpV.y + (Math.random() - 0.3) * R * 0.6;
      const i = spawn(leaves, tmpV.x + Math.cos(a) * r, y0, tmpV.z + Math.sin(a) * r,
        (Math.random() - 0.5) * (burst ? 3 : 0.6) + f.dx * f.st.w * 1.2, up, (Math.random() - 0.5) * (burst ? 3 : 0.6) + f.dz * f.st.w * 1.2,
        [c[0] * j, c[1] * j, c[2] * j], 9, 0.8 + Math.random() * 0.7, 0);
      // it lives until it has fluttered down (~1.6 m/s) and lain a few seconds on the ground: never vanishing in the air
      leaves.life[i] = Math.max(0, y0 - leaves.gy[i]) / 1.4 + 3 + Math.random() * 3;
    }
  }
  function setCrown(f, s) {
    // the crown shrinks about its own middle (not toward the trunk's foot)
    for (const m of f.meshes) if (m.userData.leafy) { m.scale.setScalar(Math.max(1e-3, s)); m.position.set(0, f.crown * (1 - s), 0); }
  }
  function finish(f) {
    if (f.done) return;
    if (!f.st.settled) { f.st.th = f.st.rest; f.st.settled = true; }
    if (!f.settledCalled) { f.settledCalled = true; f.o.onSettle?.(f); }
    f.done = true; falling.delete(f.id);
    f.pivot.removeFromParent();
    for (const m of f.meshes) m.dispose?.();
    f.o.onDone?.(f);
  }
  const hasLeaves = f => (f.o.leaves?.length ?? 0) > 0 && f.meshes.some(m => m.userData.leafy);
  function stepFall(f, dt) {
    f.t += dt;
    if (f.phase === 'fall') {
      const ev = fallStep(f.st, dt);
      // leaves shaken loose while it swings (more the faster it goes)
      if (hasLeaves(f)) { f.leafAcc += dt * (2 + Math.abs(f.st.w) * 30); const n = f.leafAcc | 0; if (n) { f.leafAcc -= n; shed(f, n, false); } }
      if (ev === 'hit' && hasLeaves(f)) shed(f, Math.round(leaves.n * 0.4), true);
      if (f.st.settled) { f.phase = 'shed'; f.t = 0; }
    } else if (f.phase === 'shed') {
      // the crown thins out (1.4 s), dropping its last leaves
      const k = Math.min(1, f.t / 1.4);
      setCrown(f, 1 - k);
      if (hasLeaves(f) && Math.random() < 0.6) shed(f, 2, false);
      if (k >= 1) {
        for (const m of f.meshes) if (m.userData.leafy) m.visible = false;
        if (!f.settledCalled) { f.settledCalled = true; f.o.onSettle?.(f); }
        if (f.o.lie && f.o.lie !== 'none') { finish(f); return; }
        f.phase = 'sink'; f.t = 0;
      }
    } else if (f.phase === 'sink') {
      // nothing left lying: the trunk sinks out of sight (2 s)
      const k = Math.min(1, f.t / 2);
      f.pivot.position.y -= dt * (f.o.h * 0.04 + 0.4);
      if (k >= 1) { finish(f); return; }
    }
    tmpQ.setFromAxisAngle(f.axis, f.st.th);
    f.pivot.quaternion.copy(tmpQ);
  }

  // ------------------------------------------------------------ per-hit feedback
  function chipsAt({ at, toward = [0, 1], colour = null, n = 9 }) {
    const l = Math.hypot(toward[0], toward[1]) || 1, tx = toward[0] / l, tz = toward[1] / l;
    for (let k = 0; k < n; k++) {
      const c = colour || CHIP_COLOURS[k % CHIP_COLOURS.length], sp = 2 + Math.random() * 2.5;
      spawn(chips, at[0], at[1], at[2], tx * sp + (Math.random() - 0.5) * 2, 1.5 + Math.random() * 2.5, tz * sp + (Math.random() - 0.5) * 2, c, 2.2 + Math.random(), 0.7 + Math.random() * 0.8, 1);
    }
  }
  const shakes = [];
  function shake(apply, { amp = 0.03, time = 0.45 } = {}) { shakes.push({ apply, amp, time, t: 0 }); }

  function update(dt) {
    const t0 = performance.now();
    frameN++;
    for (const f of falls) if (!f.done) stepFall(f, dt);
    for (let i = falls.length - 1; i >= 0; i--) if (falls[i].done) falls.splice(i, 1);
    for (let i = shakes.length - 1; i >= 0; i--) {
      const s = shakes[i]; s.t += dt;
      const a = s.t >= s.time ? 0 : s.amp * Math.sin(s.t * 38) * Math.exp(-s.t * 7);
      s.apply(a);
      if (s.t >= s.time) shakes.splice(i, 1);
    }
    if (leaves.live || leaves.mesh.count) stepPool(leaves, dt, true);
    if (chips.live || chips.mesh.count) stepPool(chips, dt, false);
    stats.active = falls.length; stats.leaves = leaves.live; stats.chips = chips.live;
    stats.frameMs = performance.now() - t0; stats.worstMs = Math.max(stats.worstMs, stats.frameMs);
  }
  /** Build the leaf and chip shaders now (behind a loading screen), not at the first fall. */
  async function warm(renderer, camera) {
    leaves.mesh.count = 1; chips.mesh.count = 1;
    try { if (renderer.compileAsync) await renderer.compileAsync(group, camera, scene); else renderer.compile(group, camera, scene); } catch (e) { console.warn('treekit fall warm', e); }
    leaves.mesh.count = leaves.live; chips.mesh.count = chips.live;
  }
  return {
    group, stats, falling, fall, chips: chipsAt, shake, update, warm, along,
    get active() { return falls.filter(f => !f.done); },
    /** Jump every fall to its end (a save, a page leaving). */
    finishAll() { for (const f of [...falls]) finish(f); },
    dispose() { for (const f of [...falls]) finish(f); group.removeFromParent(); leaves.mesh.dispose(); chips.mesh.dispose(); leafMat.dispose(); chipMat.dispose(); chipGeo.dispose(); },
  };
}
