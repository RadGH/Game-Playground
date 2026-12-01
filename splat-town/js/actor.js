// Splat Town — a Tabard character drawn as splats that move with its skeleton.
//
// The Pixel Splats post had one big limit: everything is static, because turning one part breaks its trained grid.
// Sampled splats don't have that problem. Each splat remembers the bones under it (the skin weights of the nearest
// corner of its triangle), and every frame the vertex shader moves it with them, exactly like a skinned mesh moves its
// corners — then it snaps to the pixel grid like any other splat. Props worn on bones (helm, sword, shield, hair
// pieces) are rigid: one "bone" each, their own place in the world.
//
//   const a = await splatActor(tabard, density)    // tabard = createTabard(...) result, posed once
//   scene.add(a.points, a.xray)                    // a.xray: the hero seen through walls (optional)
//   every frame, after tabard.update(dt) and moving tabard.group:  a.update()
//
// The palette: one 4×4 matrix per (skinned mesh, bone) and per rigid mesh, in a float picture 4 texels per matrix.
import * as THREE from 'three';
import { SplatBuf, sampleTriangles, materialFromColour, texel } from './splats.js';
import { actorMats } from './shade.js';

const pixelCache = new WeakMap();
function pixelsOf(img) {
  if (!img) return null;
  if (pixelCache.has(img)) return pixelCache.get(img);
  let px = null;
  try {
    if (img.data && img.width) px = img;                                  // already picture data (DataTexture)
    else {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      px = g.getImageData(0, 0, c.width, c.height);
    }
  } catch (e) { console.warn('splat-town: cannot read a picture', e.message); }
  pixelCache.set(img, px);
  return px;
}
const lin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const srgb = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

// a part counts when it and its parents up to (NOT including) the character's own group are shown: the group itself is
// hidden whenever the splats draw instead of the meshes ("Draw with" — owner 2026-11-30: after changing the camera
// distance the characters vanished, because re-sampling a hidden group skipped every part)
function shown(o, root) { for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return false; return true; }

export function splatActor(tabard, density, { seed = 5, xray = false } = {}) {
  const root = tabard.group;
  root.updateMatrixWorld(true);
  const buf = new SplatBuf({ skin: true });
  const slots = [];          // palette entries: { mesh, bone index | -1 for a rigid mesh }
  const meshes = [];
  root.traverse(o => { if (o.isMesh && o.geometry?.attributes.position && shown(o, root)) meshes.push(o); });
  for (const mesh of meshes) {
    const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color;
    if (!N) continue;
    if (P.isInterleavedBufferAttribute || N.isInterleavedBufferAttribute) continue;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const mat = mats[0];
    const px = pixelsOf(mat?.map?.image);
    const base = mat?.color ? [mat.color.r, mat.color.g, mat.color.b] : [1, 1, 1];      // linear (three's colour management)
    const useVC = !!(mat?.vertexColors && C);
    const skinned = mesh.isSkinnedMesh && g.attributes.skinIndex;
    const first = slots.length;
    if (skinned) for (let b = 0; b < mesh.skeleton.bones.length; b++) slots.push({ mesh, bone: b });
    else slots.push({ mesh, bone: -1 });
    const SI = skinned ? g.attributes.skinIndex : null, SW = skinned ? g.attributes.skinWeight : null;
    const pos = P.array, nrm = N.array;
    const colour = (t, a, b, c, i0, i1, i2) => {
      let r = 1, gg = 1, bb = 1, al = 1;
      if (px && U) {
        const u = U.getX(i0) * c + U.getX(i1) * a + U.getX(i2) * b, v = U.getY(i0) * c + U.getY(i1) * a + U.getY(i2) * b;
        const s = texel(px, u, v); r = s[0]; gg = s[1]; bb = s[2]; al = s[3];
        if (mat.alphaTest === 0 && !mat.transparent) al = 1;
      }
      // the material's colour and vertex colours are linear in three.js; the picture is sRGB: mix in linear, back to sRGB
      let R = lin(r) * base[0], G = lin(gg) * base[1], B = lin(bb) * base[2];
      if (useVC) { const k = c >= a && c >= b ? i0 : a >= b ? i1 : i2; R *= C.getX(k); G *= C.getY(k); B *= C.getZ(k); }
      r = srgb(R); gg = srgb(G); bb = srgb(B);
      const [metal, rough] = materialFromColour(r, gg, bb);
      return [r, gg, bb, al, metal, rough, 0];
    };
    const onSplat = skinned ? (i, t, a, b, c, i0, i1, i2) => {
      const k = c >= a && c >= b ? i0 : a >= b ? i1 : i2;       // the nearest corner's bones
      buf.setSkin(i, [first + SI.getX(k), first + SI.getY(k), first + SI.getZ(k), first + SI.getW(k)], [SW.getX(k), SW.getY(k), SW.getZ(k), SW.getW(k)]);
    } : (i) => buf.setSkin(i, [first, 0, 0, 0], [1, 0, 0, 0]);
    // the mesh's own size in the world (characters are scaled at the root): density is per world m²
    const sc = new THREE.Vector3(); mesh.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc);
    const k = sc.x * sc.x;
    sampleTriangles({ pos, nrm, index: g.index?.array }, density * k, buf, { seed: seed + meshes.indexOf(mesh), colour, onSplat });
  }
  const A = buf.arrays();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(A.position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(A.normal, 3, true));
  geo.setAttribute('aAlb', new THREE.BufferAttribute(A.albedo, 3, true));
  geo.setAttribute('aMat', new THREE.BufferAttribute(A.material, 3, true));
  geo.setAttribute('aSkinI', new THREE.BufferAttribute(A.skinIndex, 4));
  geo.setAttribute('aSkinW', new THREE.BufferAttribute(A.skinWeight, 4, true));

  const data = new Float32Array(slots.length * 16);
  const bones = new THREE.DataTexture(data, slots.length * 4, 1, THREE.RGBAFormat, THREE.FloatType);
  bones.minFilter = bones.magFilter = THREE.NearestFilter; bones.needsUpdate = true;
  const mats = actorMats(bones);
  const points = new THREE.Points(geo, mats.main);
  points.frustumCulled = false; points.userData.shadowMat = mats.shadow;
  points.renderOrder = 2;
  let ghost = null;
  if (xray) { ghost = new THREE.Points(geo, mats.xray); ghost.frustumCulled = false; ghost.renderOrder = 1; ghost.userData.noShadow = true; }

  const m = new THREE.Matrix4(), t = new THREE.Matrix4();
  function update() {
    for (let s = 0; s < slots.length; s++) {
      const { mesh, bone } = slots[s];
      if (bone < 0) m.copy(mesh.matrixWorld);
      else {
        // three.js skinning: world = matrixWorld · bindMatrixInverse · (bone.matrixWorld · boneInverse) · bindMatrix · p
        const sk = mesh.skeleton;
        t.multiplyMatrices(sk.bones[bone].matrixWorld, sk.boneInverses[bone]);
        m.multiplyMatrices(mesh.matrixWorld, mesh.bindMatrixInverse).multiply(t).multiply(mesh.bindMatrix);
      }
      m.toArray(data, s * 16);
    }
    bones.needsUpdate = true;
  }
  update();
  return {
    points, xray: ghost, count: A.count, slots: slots.length, update,
    dispose() { geo.dispose(); bones.dispose(); for (const x of Object.values(mats)) x.dispose(); },
  };
}
