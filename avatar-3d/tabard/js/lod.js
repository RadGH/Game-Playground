// Tabard far-away level of detail (P2, 2026-12-05 — Oathwild's P1 perf report: characters cost 2–4 ms of a Medium frame
// in town; a GTX 1070 needs Medium outdoors under ~5.5 ms on our RTX 3080 Ti).
//
// Past `far` metres from the camera a character is ONE skinned mesh with ONE material instead of 10–25 draws:
//   the body + every shown body piece (geosets) + the face layer + the hair (as it lies now: a still shell) + every
//   worn prop (helm, weapon, shield, pauldrons, cuffs, the cape as it hangs now) + anything else on a bone, all skinned
//   to the body's one skeleton (rigid pieces 100 % to their bone), drawn with a small ATLAS: a 512² picture with the
//   body's painting in one quarter and every other part's picture in a 128 px cell (64 px when there are more than 12),
//   the hair's colour baked into its cell, cut-outs (hair strand tips, cut-out holes) kept by alphaTest. Atlases are
//   shared between people wearing the same pictures (ATLAS cache, counted). Pieces smaller than `minProp` (m, bounding
//   radius: studs, buckles, the eyeballs) are left out. No hair or cloth physics, no flaps, no hold poses while far; the
//   clip steps every second frame.
//
// No pop: the switch is a short screen-door crossfade (`fade` s): near and far are drawn together, each keeping the
// pixels the other drops (an interleaved-noise dither, so no two pixels fight), plus a band (`band` m): far from `far`
// out, near again only inside `far - band`. A far mesh is rebuilt (gear, look, display, banner change) only when next
// needed; one is built per frame for all characters on the page (LOD_BUDGET).
//
//   createLod(ctx, opts) → { update(dt, dist), dirty(), warm(), mixerStep(dt), level, busy, meshes, stats(), dispose() }
//   opts: { far = 30, band = 3, fade = 0.3, minProp = 0.05 } — or a tier name: LOD_TIERS.low / medium / high
import * as THREE from 'three';
import { markPainted } from '../../../shared/texfilter.js';
import { simplify, LOD_TIERS, lodOptions } from './lod-core.js';
export { simplify, LOD_TIERS, lodOptions };

export const LOD_BUDGET = { perFrame: 1, frame: -1, used: 0 };   // far meshes built per frame, page-wide
// Kinds of near material already drawn once on this page, plain and dithered. Their copies are KEPT (never disposed):
// three.js frees a shader program as soon as no live material uses it, and a fade swaps a material between its plain and
// dithered program — without a keeper each swap would build the program again (a stall)
const WARMED = new Set(), KEEP = [];
// The dithered copy of a body's hair material is kept for the next fade instead of thrown away (Deepmark D2, 2026-12-06):
// disposing it freed its shader program (no other live material used that exact program), and the next fade — or
// another body's — built it again: 120-370 ms frames as Millbridge's people walked in and out of the near look.
const HAIR_COPY = new WeakMap();

// ---------------------------------------------------------------------------------------------------- the dither
// Keeps a fragment when lo <= noise < hi (tbDither = (lo, hi)). Near parts fade out with (0, 1 - t), far ones in with
// (1 - t, 2): every pixel is drawn by exactly one of them. (0, 2) = all pixels: the shader runs as before plus one noise
// sum. Patched on top of whatever the material already does (brand, hair, glow).
const DITHER = `{ float tbH = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
  if ( tbH < tbDither.x || tbH >= tbDither.y ) discard; }`;
export function ditherable(m) {
  if (!m || m.userData.tbDither) return m?.userData.tbDither;
  const U = { value: new THREE.Vector2(0, 2) };
  const prev = m.onBeforeCompile, pk = m.customProgramCacheKey;
  m.userData.tbUndo = { obc: Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') ? prev : undefined, key: Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? pk : undefined };
  m.onBeforeCompile = function (sh, r) {
    prev?.call(this, sh, r);
    sh.uniforms.tbDither = this.userData.tbDither || U;   // per material (a fading copy of a shared one has its own)
    if (sh.fragmentShader.includes('uniform vec2 tbDither')) return;   // never twice
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform vec2 tbDither;\nvoid main() {')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + DITHER);
  };
  const own = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');
  m.customProgramCacheKey = function () { return (own && pk ? pk.call(this) : '') + '|tbd'; };
  m.userData.tbDither = U;
  m.needsUpdate = true;
  return U;
}
/** The material as it was (its own shader program again: a `discard` in every near shader would cost the GPU its early
 *  depth test, so near parts carry the dither only while they fade). */
export function undither(m) {
  const u = m?.userData.tbUndo; if (!u) return;
  if (u.obc) m.onBeforeCompile = u.obc; else delete m.onBeforeCompile;
  if (u.key) m.customProgramCacheKey = u.key; else delete m.customProgramCacheKey;
  delete m.userData.tbDither; delete m.userData.tbUndo;
  m.needsUpdate = true;
}
/** A copy of a material with the same shader (its own uniforms): for a material shared between people, and for warming. */
function ownCopy(m) {
  const c = m.clone(), u = m.userData.tbUndo;   // a material fading now: copy it as it was before the dither
  const has = k => Object.prototype.hasOwnProperty.call(m, k);
  if (u) { if (u.obc) c.onBeforeCompile = u.obc; if (u.key) c.customProgramCacheKey = u.key; }
  else { if (has('onBeforeCompile')) c.onBeforeCompile = m.onBeforeCompile; if (has('customProgramCacheKey')) c.customProgramCacheKey = m.customProgramCacheKey; }
  c.userData = {};
  return c;
}

// ---------------------------------------------------------------------------------------------------- the atlas
export const ATLAS = { size: 512, cache: new Map() };   // key -> { tex, refs, cells }
const toSRGB = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const toLin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const imgOk = t => { const im = t?.image; return !!(im && im.width > 1 && im.height > 1); };
/** Draw a picture into a cell: stretched over the whole cell first (its edges bleed into the gutter), then into the inner
 *  rect the UVs point at. `hair`: the grey hair picture turned into this colour the way the hair shader does it. */
function drawCell(g, src, x, y, s, pad, hair) {
  const im = src.image;
  g.drawImage(im, x, y, s, s);
  g.drawImage(im, x + pad, y + pad, s - 2 * pad, s - 2 * pad);
  if (!hair) return;
  const d = g.getImageData(x, y, s, s), p = d.data, br = hair.r, bg = hair.g, bb = hair.b;
  for (let i = 0; i < p.length; i += 4) {
    const sh = p[i] / 255;                                   // sRGB ≈ the shader's pow(linear, 0.4545)
    const f = c => sh < 0.5 ? c * (0.2 + 0.8 * sh * 2) : c + (Math.min(1, (c * 1.7 + 0.03) * 0.88 + 0.12) - c) * (sh * 2 - 1);
    p[i] = toSRGB(f(br)) * 255; p[i + 1] = toSRGB(f(bg)) * 255; p[i + 2] = toSRGB(f(bb)) * 255;
  }
  g.putImageData(d, x, y);
}
/** The atlas for these pictures (body first), shared by key. → { key, tex, cells: Map(src key -> [u0, v0, size] in 0..1) } */
function atlasFor(body, others) {
  const key = [body.uuid, ...others.map(o => o.key)].join('|');
  let e = ATLAS.cache.get(key);
  if (!e) {
    const S = ATLAS.size, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S);       // the untextured parts use a white corner (their colour per vertex)
    const cells = new Map();
    drawCell(g, body, 0, 0, S / 2, 3);
    cells.set('body', [3 / S, 3 / S, (S / 2 - 6) / S]);
    const small = others.length > 11, cs = small ? S / 8 : S / 4, n = S / cs, pad = small ? 2 : 3;
    const free = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (i >= n / 2 || j >= n / 2) free.push([i * cs, j * cs]);
    const white = free.pop();                                  // the last cell stays white
    cells.set('white', [(white[0] + cs / 2) / S, (white[1] + cs / 2) / S, 0]);
    others.forEach((o, k) => {
      const at = free[k]; if (!at) return;                    // more than 47 pictures: the rest go white (never seen so far)
      drawCell(g, o.tex, at[0], at[1], cs, pad, o.hair);
      cells.set(o.key, [(at[0] + pad) / S, (at[1] + pad) / S, (cs - 2 * pad) / S]);
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 2; markPainted(tex);
    e = { key, tex, cells, refs: 0 };
    ATLAS.cache.set(key, e);
    // the drawing surface is not needed once the picture is on the graphics card
    tex.onUpdate = () => { tex.onUpdate = null; queueMicrotask(() => { cv.width = cv.height = 1; }); };
  }
  e.refs++;
  return e;
}
function releaseAtlas(e) {
  if (!e || --e.refs > 0) return;
  e.tex.dispose(); ATLAS.cache.delete(e.key);
}

// ---------------------------------------------------------------------------------------------------- the builder
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _q = new THREE.Vector3();
function visibleIn(o, top) { for (let p = o; p && p !== top; p = p.parent) if (!p.visible) return false; return true; }
function boneOf(o) { for (let p = o.parent; p; p = p.parent) if (p.isBone) return p; return null; }
const FACE_OUT = 0.003;   // the face layer lies 0.4 mm over the skin: 3 mm out in the far mesh, or one draw fights itself

export function createLod(ctx, opts0) {
  const opts = lodOptions(opts0); if (!opts) return null;
  const { group } = ctx;
  let level = 'near', t = 1, dirtyFlag = true, far = null, hidden = [], frameN = 0, mixerSkip = 0;
  const dithered = new Set();   // near materials carrying the dither while they fade
  let shared = null;         // { mesh, mat, copy }: the hair's shared material swapped for this person's copy while fading

  const farMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.5 });
  farMat.name = 'tabard-far';
  const UF = ditherable(farMat);

  /** The near parts now drawn (what far replaces). */
  function nearParts() {
    const out = [], body = ctx.bodyMesh();
    if (body) out.push(body);
    for (const g of Object.values(ctx.geosets)) if (g.visible) out.push(g);
    const face = ctx.faceMesh(); if (face && face.visible) out.push(face);
    const hair = ctx.hairMesh(); if (hair) out.push(hair);
    for (const list of Object.values(ctx.attached())) for (const h of list) if (h.visible && h.parent) out.push(h);
    for (const o of extras()) out.push(o);
    return out;
  }
  /** Anything else riding a bone (the eyeballs face.js puts on the Head bone: 6 draws, ~5k triangles). */
  function extras() {
    const known = new Set([ctx.hairMesh()]), out = [];
    for (const list of Object.values(ctx.attached())) for (const h of list) known.add(h);
    ctx.root.traverse(b => { if (!b.isBone) return; for (const c of b.children) if (!c.isBone && !known.has(c) && c.visible && !c.name.startsWith('tabard-far')) out.push(c); });
    return out;
  }

  function disposeFar() {
    if (!far) return;
    far.mesh.parent?.remove(far.mesh); far.mesh.geometry.dispose(); releaseAtlas(far.atlas);
    far = null;
  }

  /** Build the far mesh from what the character wears now (null: a picture is not ready yet — try again later). */
  function build() {
    const body = ctx.bodyMesh(), bodyMap = ctx.bodyMap();
    if (!body?.skeleton || !imgOk(bodyMap)) return null;
    group.updateMatrixWorld(true);
    const sk = body.skeleton, B = body.bindMatrix, Binv = B.clone().invert();
    const boneIx = new Map(sk.bones.map((b, i) => [b, i]));
    // the parts: { mesh, bone (rigid) | null (skinned), src: picture key, hair, colour, out (m along the normal) }
    const parts = [], srcs = new Map();
    const srcOf = (tex, hair) => {
      if (!tex || !imgOk(tex)) return 'white';
      const k = tex.uuid + (hair ? '#' + hair.getHexString() : '');
      if (!srcs.has(k)) srcs.set(k, { key: k, tex, hair: hair || null, flipY: !!tex.flipY });
      return k;
    };
    parts.push({ mesh: body, src: 'body' });
    for (const g of Object.values(ctx.geosets)) if (g.visible) parts.push({ mesh: g, src: 'body' });
    const face = ctx.faceMesh();
    if (face?.visible && face.skeleton) parts.push({ mesh: face, src: srcOf(face.material.map), out: FACE_OUT });
    const hair = ctx.hairMesh();
    if (hair && visibleIn(hair, group)) parts.push({ mesh: hair, bone: boneOf(hair), src: srcOf(hair.material.map, hair.material.color), hair: true });
    const sph = new THREE.Sphere();
    for (const h of [...Object.values(ctx.attached()).flat(), ...extras()]) {
      if (!h.parent || !visibleIn(h, group)) continue;
      h.traverse(m => {
        if (!m.isMesh || m.isSkinnedMesh || !visibleIn(m, group)) return;
        const bone = boneOf(m); if (!bone) return;
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        sph.copy(m.geometry.boundingSphere).applyMatrix4(m.matrixWorld);
        if (sph.radius < opts.minProp) return;                     // small pieces (studs, buckles, eyeballs) are left out
        const mat = Array.isArray(m.material) ? m.material[0] : m.material;
        parts.push({ mesh: m, bone, src: srcOf(mat.map), colour: mat.color });
      });
    }
    const atlas = atlasFor(bodyMap, [...srcs.values()]);
    const P = { pos: [], nor: [], uv: [], col: [], si: [], sw: [], idx: [], part: [] };
    for (const [pi, pt] of parts.entries()) {
      const m = pt.mesh, g = m.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
      if (!p) continue;
      const cell = atlas.cells.get(pt.src) || atlas.cells.get('white'), fy = pt.src !== 'body' && srcs.get(pt.src)?.flipY;
      const ao = pt.hair ? g.attributes.color : null, cc = pt.colour || null, base = P.pos.length / 3;
      // O15c: hair extras are dyed by their vertex colour (not the hair colour baked into the hair's cell): the white cell
      const dyed = pt.hair ? m.userData.dyed : null, white = atlas.cells.get('white');
      const isDyed = i => !!dyed && dyed.some(([a, b]) => i >= a && i < b);
      let T = null, N = null, bi = 0;
      if (pt.bone) {
        // rigid: skinned 100 % to its bone. Bind-space point v that lands where the mesh is now: v = B⁻¹ · boneInverse⁻¹ · (bone⁻¹ · mesh)
        bi = boneIx.get(pt.bone); if (bi == null) continue;
        const M = new THREE.Matrix4().copy(pt.bone.matrixWorld).invert().multiply(m.matrixWorld);
        T = new THREE.Matrix4().copy(Binv).multiply(new THREE.Matrix4().copy(sk.boneInverses[bi]).invert()).multiply(M);
      } else if (!m.bindMatrix.equals(B)) T = _m.copy(Binv).multiply(m.bindMatrix).clone();
      if (T) N = new THREE.Matrix3().getNormalMatrix(T);
      const a = g.attributes.skinIndex, w = g.attributes.skinWeight, bones = m.skeleton?.bones;
      for (let i = 0; i < p.count; i++) {
        _v.fromBufferAttribute(p, i); if (T) _v.applyMatrix4(T);
        let nx = 0, ny = 1, nz = 0;
        if (n) { const q = _q.fromBufferAttribute(n, i); if (N) q.applyMatrix3(N).normalize(); nx = q.x; ny = q.y; nz = q.z; }
        if (pt.out) { _v.x += nx * pt.out; _v.y += ny * pt.out; _v.z += nz * pt.out; }
        P.pos.push(_v.x, _v.y, _v.z); P.nor.push(nx, ny, nz);
        if (pt.bone) { P.si.push(bi, 0, 0, 0); P.sw.push(1, 0, 0, 0); }
        else for (let k = 0; k < 4; k++) { const b = bones[a.getComponent(i, k)]; P.si.push(boneIx.get(b) ?? 0); P.sw.push(boneIx.has(b) ? w.getComponent(i, k) : 0); }
        let uu = u ? u.getX(i) : 0, vv = u ? u.getY(i) : 0;
        uu = Math.min(1, Math.max(0, uu)); vv = Math.min(1, Math.max(0, vv)); if (fy) vv = 1 - vv;
        const s = ao ? ao.getX(i) : 1;
        if (isDyed(i)) { P.uv.push(white[0], white[1]); P.col.push(ao.getX(i), ao.getY(i), ao.getZ(i)); }
        else {
          P.uv.push(cell[0] + uu * cell[2], cell[1] + vv * cell[2]);
          P.col.push((cc ? cc.r : 1) * s, (cc ? cc.g : 1) * s, (cc ? cc.b : 1) * s);
        }
        P.part.push(pi);
      }
      const ix = g.index ? g.index.array : null;
      const nt = ix ? Math.min(ix.length, g.drawRange.count < Infinity ? g.drawRange.start + g.drawRange.count : ix.length) : p.count;
      for (let k = 0; k < nt; k += 3) {
        const i0 = ix ? ix[k] : k, i1 = ix ? ix[k + 1] : k + 1, i2 = ix ? ix[k + 2] : k + 2;
        if (i0 === i1 || i1 === i2) continue;                      // a blanked (trimmed) hair triangle
        P.idx.push(base + i0, base + i1, base + i2);
      }
    }
    if (opts.cell > 0) simplify(P, opts.cell);
    const nv = P.pos.length / 3, gm = new THREE.BufferGeometry();
    gm.setAttribute('position', new THREE.Float32BufferAttribute(P.pos, 3)); gm.setAttribute('normal', new THREE.Float32BufferAttribute(P.nor, 3));
    gm.setAttribute('uv', new THREE.Float32BufferAttribute(P.uv, 2)); gm.setAttribute('color', new THREE.Float32BufferAttribute(P.col, 3));
    gm.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(P.si, 4)); gm.setAttribute('skinWeight', new THREE.Float32BufferAttribute(P.sw, 4));
    gm.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(P.idx, 1) : new THREE.Uint16BufferAttribute(P.idx, 1));
    const mesh = new THREE.SkinnedMesh(gm, farMat); mesh.name = 'tabard-far';
    // shadows as the body has them now (Oathwild switches castShadow by distance, keeping the item's own wish in owCast)
    mesh.frustumCulled = false; mesh.castShadow = body.castShadow; mesh.receiveShadow = body.receiveShadow;
    if (body.userData.owCast != null) mesh.userData.owCast = body.userData.owCast;
    body.parent.add(mesh); mesh.bind(sk, B);
    mesh.visible = false;
    if (farMat.map !== atlas.tex) { farMat.map = atlas.tex; farMat.needsUpdate = true; }
    return { mesh, atlas, bodyMap };
  }

  /** The fade starts: the near materials get the dither (the hair's shared material: this person's own copy). */
  function startDither() {
    const hm = ctx.hairMesh();
    if (hm && !shared && hm.material?.name === 'tabard-hair') { shared = { mesh: hm, mat: hm.material, copy: HAIR_COPY.get(hm.material) || HAIR_COPY.set(hm.material, ownCopy(hm.material)).get(hm.material) }; hm.material = shared.copy; }
    for (const o of hidden.length ? hidden : nearParts()) o.traverse(m => {
      if (!m.isMesh || m.name.startsWith('tabard-far')) return;
      for (const mat of [].concat(m.material)) { ditherable(mat); dithered.add(mat); }
    });
  }
  function setNearDither(lo, hi) { for (const mat of dithered) mat.userData.tbDither?.value.set(lo, hi); }
  function showNear(on) {
    if (on) { for (const o of hidden) o.visible = true; hidden = []; }
    else { hidden = nearParts(); for (const o of hidden) o.visible = false; }
  }
  function showFar(on) { if (far) far.mesh.visible = on; }
  function resetDither() {
    for (const mat of dithered) undither(mat); dithered.clear(); UF.value.set(0, 2);
    if (shared) { if (shared.mesh.material === shared.copy) shared.mesh.material = shared.mat; shared = null; }   // the copy stays in HAIR_COPY
  }
  /** A one-triangle mesh with this material, drawn once (its shader compiled with the rest of the character), then gone. */
  function warmMesh(mat, skinTo, parent, colours = 0) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
    if (colours) g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(colours * 3).fill(1), colours));
    if (skinTo) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4)); }
    const w = skinTo ? new THREE.SkinnedMesh(g, mat) : new THREE.Mesh(g, mat);
    w.name = 'tabard-far-warm'; w.frustumCulled = false;
    (parent || skinTo.parent).add(w); if (skinTo) w.bind(skinTo.skeleton, skinTo.bindMatrix);
    w.onAfterRender = () => { queueMicrotask(() => { w.parent?.remove(w); g.dispose(); }); };   // the material stays (KEEP)
  }
  const budgetOk = () => {
    const f = Math.floor(performance.now() / 8);   // ~one bucket a frame, shared by every character on the page
    if (LOD_BUDGET.frame !== f) { LOD_BUDGET.frame = f; LOD_BUDGET.used = 0; }
    if (LOD_BUDGET.used >= LOD_BUDGET.perFrame) return false;
    LOD_BUDGET.used++; return true;
  };

  const api = {
    get level() { return level; },
    /** Make every near material dither-ready now and draw the far shader once (a game warming its shaders behind a
     *  loading screen then never compiles one at a switch). */
    warm() {
      const body = ctx.bodyMesh(); if (!body?.skeleton) return;
      // a dithered copy of each kind of near material, drawn once on a one-triangle mesh: the fade then finds its
      // shader program ready (same parameters + key) instead of compiling one mid-game
      const seen = WARMED;
      for (const o of nearParts()) o.traverse(m => {
        if (!m.isMesh || m.name.startsWith('tabard-far')) return;
        for (const mat of [].concat(m.material)) {
          const cs = m.geometry.attributes.color?.itemSize || 0;   // RGBA colours are another shader (vertexAlphas)
          const sig = [cs, m.isSkinnedMesh, mat.type, mat.name, !!mat.map, !!mat.emissiveMap, mat.alphaTest, mat.side, mat.vertexColors, mat.polygonOffset, mat.userData.tbUndo ? (mat.userData.tbUndo.key ? mat.userData.tbUndo.key.call(mat) : '') : Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey() : ''].join('|');
          if (seen.has(sig)) continue; seen.add(sig);
          const c = ownCopy(mat); ditherable(c);
          const plain = ownCopy(mat);
          KEEP.push(c, plain);
          warmMesh(c, m.isSkinnedMesh ? body : null, m.parent, cs);
          warmMesh(plain, m.isSkinnedMesh ? body : null, m.parent, cs);
        }
      });
      if (!WARMED.has('far')) { WARMED.add('far'); const fm = farMat.clone(); fm.onBeforeCompile = farMat.onBeforeCompile; fm.customProgramCacheKey = farMat.customProgramCacheKey; fm.userData = { tbDither: { value: new THREE.Vector2(0, 2) } }; fm.map = ctx.bodyMap(); KEEP.push(fm); warmMesh(fm, body, body.parent, 3); }   // the far shader (same as with the atlas)
    },
    /** The near parts are being swapped (gear, look, display): back to near now, far rebuilt when next needed. */
    dirty() {
      if (level !== 'near') { showNear(true); resetDither(); level = 'near'; t = 1; }
      disposeFar(); dirtyFlag = true;
    },
    /** Every frame, with the camera distance (m). Returns false when the rich per-frame work (hair, cloth, flaps, held
     *  poses) can be skipped (fully far). */
    update(dt, dist) {
      frameN++;
      const wantFar = level === 'near' || level === 'toNear' ? dist > opts.far : dist > opts.far - opts.band;
      // the body's shared painting arrived or changed after the far mesh was made: rebuilt in place (atlas)
      if (far && level === 'far' && ctx.bodyMap() !== far.bodyMap && imgOk(ctx.bodyMap()) && budgetOk()) {
        const old = far; far = build(); if (far) { far.mesh.visible = true; old.mesh.parent?.remove(old.mesh); old.mesh.geometry.dispose(); releaseAtlas(old.atlas); } else far = old;
      }
      if (wantFar && (level === 'near' || level === 'toNear')) {
        if (!far || dirtyFlag) {
          if (!budgetOk()) return true;                 // someone else built one this frame: next frame
          disposeFar(); far = build(); dirtyFlag = false;
          if (!far) { dirtyFlag = true; return true; }
        }
        if (level === 'near') { t = 0; startDither(); }
        else t = 1 - t;                                // turned round mid-fade: carry on from where it is
        level = 'toFar'; showFar(true);
      } else if (!wantFar && (level === 'far' || level === 'toFar')) {
        if (level === 'far') { showNear(true); t = 0; startDither(); } else t = 1 - t;
        level = 'toNear';
      }
      if (level === 'toFar' || level === 'toNear') {
        t = Math.min(1, t + dt / Math.max(0.01, opts.fade));
        const k = level === 'toFar' ? t : 1 - t;      // how far toward far (0 near … 1 far)
        setNearDither(0, 1 - k); UF.value.set(1 - k, 2);
        if (t >= 1) {
          if (level === 'toFar') { showNear(false); level = 'far'; } else { showFar(false); level = 'near'; }
          resetDither();
        }
      }
      return level !== 'far';
    },
    /** Far: the clip steps every second frame (with both frames' time). */
    mixerStep(dt) { if (level !== 'far') return dt; mixerSkip += dt; if (frameN % 2) return 0; const s = mixerSkip; mixerSkip = 0; return s; },
    get busy() { return level === 'toFar' || level === 'toNear'; },
    /** The far mesh now (tests). */
    get meshes() { return far ? [far.mesh] : []; },
    stats() { return { level, far: !!far, triangles: far ? far.mesh.geometry.index.count / 3 : 0, atlases: ATLAS.cache.size }; },
    dispose() { api.dirty(); farMat.dispose(); },
  };
  return api;
}
