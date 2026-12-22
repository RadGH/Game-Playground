// Fellhost — bake a dressed Tabard soldier (body + armour + weapon, or a rider on a horse) into a VERTEX-ANIMATION
// TEXTURE: every clip the army plays (idle, walk, run, attack, hit, die) is sampled frame by frame, every vertex's
// skinned position and normal written into two float textures. The GPU then plays any clip on thousands of copies in
// ONE draw call (js/render/army-mid.js) — no skeletons, no mixers.
//
//   const vat = await bakeTroop(character, { clips: [{ name, play, seconds, loop }], fps: 15, budget: 2400 });
//   character: { group, update(dt), play(name) }   (a Tabard api, or a horse + rider pair)
//   → { geometry (BufferGeometry: position, normal, uv, color, vid, team), pos (DataTexture), nrm (DataTexture),
//       atlas (CanvasTexture), clips: { name: { start, frames, fps, loop, seconds } }, frames, width, rows, stats }
//
// How it gets small enough for hundreds of copies:
//   * each visible mesh is SIMPLIFIED on its own (meshoptimizer, vendored) to a share of the triangle `budget` (the
//     body keeps the most), the eyes are dropped (sub-pixel at army distances), unused vertices compacted;
//   * every texture the soldier wears is drawn into ONE atlas (body paint 512², props 256²) so one material serves the
//     whole troop type — the texture-sharing idea of Tabard's TEXTURE_SHARING taken one step further;
//   * the cape / tabard / shield vertices carry `team` = 1 so a per-instance colour paints a side's livery on them.
// What is drawn is what the near tier shows: frames are read AFTER character.update(), so Tabard's calm pose, held-pole
// poses, cloth and hair are in the bake.
import * as THREE from 'three';
import { MeshoptSimplifier } from '../../../../vendor/meshopt/meshopt_simplifier.mjs';
import { markPainted } from '../../../../shared/texfilter.js';   // O9: the painted atlas follows Settings → Textures

const TEAM_RX = /cape|tabard|shield|banner|surcoat|mantle/i;
const DROP_RX = /^eye-[lr]$/;

/** Visible meshes of a character, with what we need to sample them. */
function collectMeshes(root) {
  const out = [];
  root.updateMatrixWorld(true);
  const visible = o => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === root) return true; } return true; };
  root.traverse(o => {
    if (!o.isMesh || !visible(o)) return;
    if (o.parent && DROP_RX.test(o.parent.name)) return;
    const g = o.geometry; if (!g?.attributes.position) return;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    // only the piece's own mesh name (cape_crimson, shield_round, tabard_stag…): Tabard's own wrapper group is called
    // 'tabard…' too, and testing parents painted the whole soldier in the side's colour
    // (2026-12-18, Crownmarch R9) or a Tabard piece flagged as livery (props.json `livery`: the future soldiers' blanket roll,
    // plate carrier, shoulder plates, hoods — the sets that wear no cape)
    const team = TEAM_RX.test(o.name) || !!o.userData?.livery;
    out.push({ mesh: o, mat, team, skinned: !!o.isSkinnedMesh });
  });
  return out;
}

// ------------------------------------------------------------------ the atlas
function sourceImage(tex) { const im = tex?.image; return im && (im.width || im.videoWidth) ? im : null; }
function packAtlas(entries) {
  // shelf packing: body-sized (512) first, then 256 cells, solid-colour 16 cells
  const S = 1024, rects = new Map();
  let x = 0, y = 0, shelf = 0, H = S;
  const place = (key, w, h) => {
    if (x + w > S) { x = 0; y += shelf; shelf = 0; }
    rects.set(key, { x, y, w, h }); x += w; shelf = Math.max(shelf, h); H = Math.max(H, y + h);
  };
  const sorted = [...entries].sort((a, b) => b.size - a.size);
  for (const e of sorted) place(e.key, e.size, e.size);
  const height = Math.pow(2, Math.ceil(Math.log2(Math.max(S, y + shelf))));
  return { rects, width: S, height };
}

function texKey(mat) { const im = sourceImage(mat.map); return im ? 'm' + (mat.map.uuid) : 'c' + (mat.color ? mat.color.getHexString() : 'ffffff'); }

function buildAtlas(meshes) {
  const entries = new Map();
  for (const m of meshes) {
    const k = texKey(m.mat);
    if (entries.has(k)) continue;
    const im = sourceImage(m.mat.map);
    entries.set(k, { key: k, size: im ? (/^Body$/.test(m.mesh.name) ? 512 : 256) : 16, mat: m.mat, im });
  }
  const { rects, width, height } = packAtlas(entries.values());
  const cv = document.createElement('canvas'); cv.width = width; cv.height = height;
  const ctx = cv.getContext('2d');
  for (const e of entries.values()) {
    const r = rects.get(e.key);
    if (e.im) {
      // glTF textures are flipY = false (v = 0 at the top); canvas-made ones flipY = true (v = 0 at the bottom)
      if (e.mat.map.flipY) { ctx.save(); ctx.translate(r.x, r.y + r.h); ctx.scale(1, -1); ctx.drawImage(e.im, 0, 0, r.w, r.h); ctx.restore(); }
      else ctx.drawImage(e.im, r.x, r.y, r.w, r.h);
      if (e.mat.color && e.mat.color.getHex() !== 0xffffff) { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#' + e.mat.color.getHexString(); ctx.fillRect(r.x, r.y, r.w, r.h); ctx.restore(); }
    } else { ctx.fillStyle = '#' + (e.mat.color ? e.mat.color.getHexString() : 'ffffff'); ctx.fillRect(r.x, r.y, r.w, r.h); }
  }
  const atlas = new THREE.CanvasTexture(cv);
  atlas.flipY = false; atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 2;
  atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter;
  markPainted(atlas);   // the soldiers' painted clothes (the pos / nrm data textures stay exact)
  return { atlas, rects, width, height };
}

/** a mesh's uv (u, v) → atlas uv, through the source texture's own transform and wrap */
function atlasUV(mat, rect, W, H, u, v, out) {
  const t = mat.map;
  if (t && sourceImage(t)) {
    if (t.matrixAutoUpdate) t.updateMatrix();
    const e = t.matrix.elements; const uu = e[0] * u + e[3] * v + e[6], vv = e[1] * u + e[4] * v + e[7];
    u = t.wrapS === THREE.RepeatWrapping ? uu - Math.floor(uu) : Math.min(1, Math.max(0, uu));
    v = t.wrapT === THREE.RepeatWrapping ? vv - Math.floor(vv) : Math.min(1, Math.max(0, vv));
    // a flipY cell was drawn upside down, so in both cases the cell row is v from the top
    out[0] = (rect.x + 0.5 + u * (rect.w - 1)) / W; out[1] = (rect.y + 0.5 + v * (rect.h - 1)) / H;
  } else { out[0] = (rect.x + rect.w / 2) / W; out[1] = (rect.y + rect.h / 2) / H; }
  return out;
}

// ------------------------------------------------------------------ skinning on the CPU (positions + normals)
const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4();
function skinMatrices(mesh, rel) {
  // M_k = rel · meshWorld · bindMatrixInverse · boneWorld_k · boneInverse_k · bindMatrix  (rel = character root inverse)
  const sk = mesh.skeleton; sk.update();
  const out = new Float32Array(sk.bones.length * 16);
  const pre = new THREE.Matrix4().multiplyMatrices(rel, mesh.matrixWorld).multiply(mesh.bindMatrixInverse);
  for (let k = 0; k < sk.bones.length; k++) {
    _m.multiplyMatrices(sk.bones[k].matrixWorld, sk.boneInverses[k]).multiply(mesh.bindMatrix);
    _m.premultiply(pre);
    out.set(_m.elements, k * 16);
  }
  return out;
}

/** Sample one frame of every kept vertex into P (xyz) and N (xyz) at row offset `base`. */
function sampleFrame(parts, root, P, N, base) {
  root.updateMatrixWorld(true);
  const rel = _inv.copy(root.matrixWorld).invert();
  for (const part of parts) {
    const { mesh, keep, skinned } = part, g = mesh.geometry, pos = g.attributes.position, nor = g.attributes.normal;
    if (skinned) {
      const M = skinMatrices(mesh, rel), si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
      for (let q = 0; q < keep.length; q++) {
        const i = keep[q], o = (base + part.offset + q) * 4;
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const nx = nor ? nor.getX(i) : 0, ny = nor ? nor.getY(i) : 1, nz = nor ? nor.getZ(i) : 0;
        let px = 0, py = 0, pz = 0, qx = 0, qy = 0, qz = 0;
        for (let c = 0; c < 4; c++) {
          const w = sw.getComponent(i, c); if (!w) continue;
          const e = M.subarray(si.getComponent(i, c) * 16, si.getComponent(i, c) * 16 + 16);
          px += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); py += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); pz += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
          qx += w * (e[0] * nx + e[4] * ny + e[8] * nz); qy += w * (e[1] * nx + e[5] * ny + e[9] * nz); qz += w * (e[2] * nx + e[6] * ny + e[10] * nz);
        }
        const l = Math.hypot(qx, qy, qz) || 1;
        P[o] = px; P[o + 1] = py; P[o + 2] = pz; P[o + 3] = 1; N[o] = qx / l; N[o + 1] = qy / l; N[o + 2] = qz / l; N[o + 3] = 0;
      }
    } else {
      const e = _m.multiplyMatrices(rel, mesh.matrixWorld).elements;
      for (let q = 0; q < keep.length; q++) {
        const i = keep[q], o = (base + part.offset + q) * 4;
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const nx = nor ? nor.getX(i) : 0, ny = nor ? nor.getY(i) : 1, nz = nor ? nor.getZ(i) : 0;
        P[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; P[o + 3] = 1;
        let qx = e[0] * nx + e[4] * ny + e[8] * nz, qy = e[1] * nx + e[5] * ny + e[9] * nz, qz = e[2] * nx + e[6] * ny + e[10] * nz; const l = Math.hypot(qx, qy, qz) || 1;
        N[o] = qx / l; N[o + 1] = qy / l; N[o + 2] = qz / l; N[o + 3] = 0;
      }
    }
  }
}

// ------------------------------------------------------------------ simplify + merge
async function simplifyParts(meshes, budget) {
  await MeshoptSimplifier.ready;
  const tris = m => (m.mesh.geometry.index ? m.mesh.geometry.index.count : m.mesh.geometry.attributes.position.count) / 3;
  const weight = m => (/^Body$/.test(m.mesh.name) ? 2.2 : /face/.test(m.mesh.name) ? 0.6 : 1) * tris(m);
  const total = meshes.reduce((a, m) => a + weight(m), 0), raw = meshes.reduce((a, m) => a + tris(m), 0);
  const ratio = Math.min(1, budget / raw);
  const parts = [];
  let offset = 0, outTris = 0;
  for (const m of meshes) {
    const g = m.mesh.geometry, pos = g.attributes.position;
    const idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: pos.count }, (_, i) => i);
    const P = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { P[i * 3] = pos.getX(i); P[i * 3 + 1] = pos.getY(i); P[i * 3 + 2] = pos.getZ(i); }
    const share = Math.min(1, ratio * weight(m) / tris(m) * raw / total);
    let target = Math.max(36, Math.floor(idx.length * share / 3) * 3);
    let out = idx;
    if (target < idx.length) {
      [out] = MeshoptSimplifier.simplify(idx, P, 3, target, 0.08, []);
      if (out.length > target * 1.6) [out] = MeshoptSimplifier.simplify(idx, P, 3, target, 0.25, ['Permissive']);
      if (!out.length) out = idx;
    }
    // compact: only the vertices the kept triangles use
    const remap = new Map(), keep = [];
    const local = new Uint32Array(out.length);
    for (let k = 0; k < out.length; k++) { let r = remap.get(out[k]); if (r === undefined) { r = keep.length; remap.set(out[k], r); keep.push(out[k]); } local[k] = r; }
    parts.push({ ...m, keep, local, offset });
    offset += keep.length; outTris += out.length / 3;
  }
  return { parts, verts: offset, tris: outTris, rawTris: raw };
}

/**
 * Bake. `clips`: [{ name, play: () => void (starts the clip at time 0), seconds, loop }]. The character is stepped with
 * its own update(dt) so everything its near-tier self does is in the bake.
 */
export async function bakeTroop(character, { clips, fps = 15, budget = 2400, preroll = 0.6, pace = null } = {}) {
  const t0 = performance.now();
  const root = character.group;
  root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.updateMatrixWorld(true);
  const meshes = collectMeshes(root);
  const { parts, verts, tris, rawTris } = await simplifyParts(meshes, budget);
  const { atlas, rects, width: AW, height: AH } = buildAtlas(meshes);

  // static attributes: uv (atlas), colour (vertex colours or white), team mask, vertex id; index
  const uv = new Float32Array(verts * 2), color = new Float32Array(verts * 3), team = new Float32Array(verts), vid = new Float32Array(verts);
  const index = [];
  const tmp = [0, 0];
  for (const part of parts) {
    const g = part.mesh.geometry, uvA = g.attributes.uv, col = g.attributes.color, rect = rects.get(texKey(part.mat));
    const useCol = part.mat.vertexColors && col;
    for (let q = 0; q < part.keep.length; q++) {
      const i = part.keep[q], o = part.offset + q;
      atlasUV(part.mat, rect, AW, AH, uvA ? uvA.getX(i) : 0.5, uvA ? uvA.getY(i) : 0.5, tmp);
      uv[o * 2] = tmp[0]; uv[o * 2 + 1] = tmp[1];
      color[o * 3] = useCol ? col.getX(i) : 1; color[o * 3 + 1] = useCol ? col.getY(i) : 1; color[o * 3 + 2] = useCol ? col.getZ(i) : 1;
      team[o] = part.team ? 1 : 0; vid[o] = o;
    }
    for (let k = 0; k < part.local.length; k++) index.push(part.local[k] + part.offset);
  }

  // the frames
  const W = Math.min(verts, 2048), rows = Math.ceil(verts / W);
  const table = {}; let frames = 0;
  const plan = clips.map(c => { const n = Math.max(2, Math.round(Math.min(c.seconds, 3) * fps) + (c.loop ? 0 : 1)); const row = { start: frames, frames: n, fps, loop: !!c.loop, seconds: c.seconds }; frames += n; table[c.name] = row; return { c, row }; });
  const P = new Float32Array(W * rows * frames * 4), N = new Float32Array(W * rows * frames * 4);
  for (const { c, row } of plan) {
    if (pace) await pace();               // (optional: a slice per clip — Crownmarch #326)
    c.play();
    character.update(0);
    if (c.loop && preroll) { for (let k = 0; k < Math.round(preroll * fps); k++) character.update(1 / fps); c.play(); character.update(0); }
    for (let f = 0; f < row.frames; f++) {
      if (pace && f && f % 8 === 0) await pace();          // (a slice every 8 frames: a slowed phone sampled a whole clip in ~0.4 s)
      if (f) character.update(c.loop ? c.seconds / row.frames : 1 / fps);
      sampleFrame(parts, root, P, N, (row.start + f) * W * rows);
    }
    if (c.after) c.after();
  }
  // #274/#275: how far the soldier reaches in every frame (the far cards are framed to hold spear tips and sword arcs),
  // and where the body lies at the end of its death (the far tier draws a dead soldier as a card lying on the ground)
  const reach = { top: 0, side: 0 }, deadBox = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (let fr = 0; fr < frames; fr++) for (let o = 0, b = fr * W * rows * 4; o < verts; o++) {
    const x = P[b + o * 4], y = P[b + o * 4 + 1], z = P[b + o * 4 + 2];
    if (y > reach.top) reach.top = y;
    const sd = Math.max(Math.abs(x), Math.abs(z)); if (sd > reach.side) reach.side = sd;
  }
  if (table.die) for (let o = 0, b = (table.die.start + table.die.frames - 1) * W * rows * 4; o < verts; o++) {
    const x = P[b + o * 4], z = P[b + o * 4 + 2];
    if (x < deadBox.x0) deadBox.x0 = x; if (x > deadBox.x1) deadBox.x1 = x; if (z < deadBox.z0) deadBox.z0 = z; if (z > deadBox.z1) deadBox.z1 = z;
  }
  const pos = new THREE.DataTexture(toHalf(P), W, rows * frames, THREE.RGBAFormat, THREE.HalfFloatType);
  const nrm = new THREE.DataTexture(toHalf(N), W, rows * frames, THREE.RGBAFormat, THREE.HalfFloatType);
  for (const t of [pos, nrm]) { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; }

  // the base geometry: rest = first idle frame (for bounds and for anyone reading positions)
  const geometry = new THREE.BufferGeometry();
  const restP = new Float32Array(verts * 3), restN = new Float32Array(verts * 3);
  for (let o = 0; o < verts; o++) { for (let a = 0; a < 3; a++) { restP[o * 3 + a] = P[o * 4 + a]; restN[o * 3 + a] = N[o * 4 + a]; } }
  geometry.setAttribute('position', new THREE.BufferAttribute(restP, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(restN, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.setAttribute('team', new THREE.BufferAttribute(team, 1));
  geometry.setAttribute('vid', new THREE.BufferAttribute(vid, 1));
  geometry.setIndex(verts > 65535 ? new THREE.Uint32BufferAttribute(index, 1) : new THREE.Uint16BufferAttribute(index, 1));
  geometry.computeBoundingBox();
  let top = 0; for (let o = 0; o < verts; o++) top = Math.max(top, restP[o * 3 + 1]);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3.5);

  return {
    geometry, pos, nrm, atlas, clips: table, frames, width: W, rows, height: top, reach, deadBox: Number.isFinite(deadBox.x0) ? deadBox : null,
    stats: { verts, tris, rawTris, meshes: meshes.length, frames, texBytes: W * rows * frames * 8 * 2, atlas: `${AW}×${AH}`, ms: Math.round(performance.now() - t0) },
  };
}

function toHalf(f32) {
  const out = new Uint16Array(f32.length);
  for (let i = 0; i < f32.length; i++) out[i] = THREE.DataUtils.toHalfFloat(f32[i]);
  return out;
}
