// Tabard portraits (round G, G12, 2026-12-03): a character in a picture frame — a dialog portrait, a party-frame
// square, a nameplate — drawn from the real Tabard model with a fixed light set, framed so tall helmets (crests, horns,
// wings) and wide shoulder guards fit.
//
//   import { createPortraitRig, renderPortrait, PORTRAIT_PRESETS } from '.../tabard/js/portrait.js';
//   const rig = createPortraitRig({ THREE, renderer });      // renderer: the game's own WebGLRenderer (no second
//                                                            // context); omitted = one small shared offscreen one
//   const canvas = rig.render(tabard, { preset: 'dialog' });  // tabard = createTabard(...) result, posed as it is now
//   const canvas = await renderPortrait(look, { preset: 'party', THREE, renderer })   // a preset look (js/preset.js)
//                                                            // or a tabard; builds and frees its own character
// Options (all optional, a preset fills the rest): w, h (CSS px of the picture), scale (pixel density, default 2),
//   crop: 'face' | 'head' | 'bust', yaw (degrees: + = the camera to the character's left), tilt (degrees: + = from
//   above), fov (degrees), zoom (1 = the crop fits; 1.2 = 20% closer), lift (metres: frame centre up/down),
//   frame: 'gilded' | 'round' | 'plate' | 'none', background: [top, bottom] colours, out: a canvas to draw into,
//   expression: 'smile' | 'angry' | 'surprised' | 'sad' | 'closed' | 'neutral' (js/face.js EXPRESSIONS; the face shows
//   it for this picture only), mouthOpen: 0–1 (a talking frame).
//   rig.measure(tabard, opts) → the frame it uses ({ top, bottom, height, width, centre }, metres) — tests check helmets fit.
//   Any posed model (2026-12-06, Deepmark's monster frames): pass { group } — a monster's fal body, a critter, a library
//   model. With no Tabard Head bone the frame is measured from the model's drawn box: 'face' / 'head' = the top 22 / 30 %
//   of its height (a beast's head is at the front: the front-top of the box), 'bust' = the top 55 %. Same options, same frames.
//
// The character is drawn where it stands (its own scene for the moment of the picture: the group is lent to it and put
// back), at the pose it has now; call it after tabard.update(). Taken from Larkfield's talk portrait (key + fill + rim
// light only the portrait sees, a narrow lens from slightly off the front, eye level) without its pixel-art pass.
const DEG = Math.PI / 180;

export const PORTRAIT_PRESETS = {
  dialog:    { w: 300, h: 380, crop: 'bust', yaw: 18, tilt: 5, fov: 24, zoom: 1, lift: 0, frame: 'gilded' },
  party:     { w: 128, h: 128, crop: 'head', yaw: 14, tilt: 4, fov: 22, zoom: 1, lift: 0, frame: 'round' },
  nameplate: { w: 260, h: 76, crop: 'face', yaw: 10, tilt: 3, fov: 20, zoom: 1, lift: 0, frame: 'plate' },
};
export const PORTRAIT_FRAMES = { gilded: 'Gilded', round: 'Round', plate: 'Plate', none: 'None' };
export const PORTRAIT_CROPS = { face: 'Face', head: 'Head', bust: 'Head and shoulders' };

// bones whose props belong in a head-and-shoulders picture (helmets, hoods, masks, shoulder guards, collars, quivers)
const UPPER = /^(Head|neck_01|clavicle_[lr]|upperarm_[lr]|spine_03)$/;
const headVerts = new WeakMap();    // body geometry -> indices of the vertices the Head bone moves

export function createPortraitRig({ THREE, renderer = null } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.02, 20);
  const amb = new THREE.AmbientLight(0xfff4e6, 0.85);
  const key = new THREE.DirectionalLight(0xffe6c8, 1.55), rim = new THREE.DirectionalLight(0xb8ccff, 1.1);
  const fill = new THREE.HemisphereLight(0xe8eeff, 0x5a4a3c, 0.55);
  scene.add(amb, key, key.target, rim, rim.target, fill);
  let own = null, target = null;
  const w = new THREE.Vector3(), q = new THREE.Quaternion(), tmpV = new THREE.Vector3();

  function gl() {
    if (renderer) return renderer;
    if (!own) {
      own = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      own.outputColorSpace = THREE.SRGBColorSpace; own.toneMapping = THREE.NoToneMapping;
    }
    return own;
  }
  function opts(o = {}) {
    const P = PORTRAIT_PRESETS[o.preset] || PORTRAIT_PRESETS.dialog;
    return { ...P, scale: 2, background: null, ...Object.fromEntries(Object.entries(o).filter(([, x]) => x != null)) };
  }
  function bodyOf(t) { let m = null; t.group.traverse(o => { if (o.isSkinnedMesh && !o.name.startsWith('geo_') && (!m || o.geometry.attributes.position.count > m.geometry.attributes.position.count)) m = o; }); return m; }

  /** Where the camera looks from, for this pose and these options: the way the character faces, turned by `yaw`,
   *  tilted down by `tilt`. Returns { dir (toward the camera), right, up } (world, unit). */
  function basis(t, O) {
    t.group.getWorldQuaternion(q);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q).setY(0).normalize();
    const yaw = O.yaw * DEG, tilt = O.tilt * DEG;
    const dir = new THREE.Vector3(fwd.x * Math.cos(yaw) + fwd.z * Math.sin(yaw), 0, fwd.z * Math.cos(yaw) - fwd.x * Math.sin(yaw));
    dir.multiplyScalar(Math.cos(tilt)).setY(Math.sin(tilt)).normalize();
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
    const up = new THREE.Vector3().crossVectors(dir, right).normalize();
    return { dir, right, up };
  }
  /** Points that must be in the picture, in world space: the head (the body's vertices the Head bone moves, as
   *  posed), what is worn on the head (helmets, hair) and on the shoulders (guards, collars, quivers) — up to 400 of
   *  each piece's vertices — and the shoulders themselves. */
  /** A model without Tabard's bones: points from its drawn box (the top share of it; a long, low body's front end). */
  function boxPoints(t) {
    const g = t.group; g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g), sz = box.getSize(new THREE.Vector3());
    g.getWorldQuaternion(q);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q).setY(0).normalize();
    const long = Math.max(sz.x, sz.z) > sz.y * 1.15;                       // a beast: the head is at the front, not the top
    const c = box.getCenter(new THREE.Vector3());
    const top = box.max.y, h = sz.y, w = Math.max(sz.x, sz.z);
    const head = [], sh = [];
    const hc = long ? c.clone().addScaledVector(fwd, w * 0.32).setY(top - h * 0.22) : c.clone().setY(top - h * 0.14);
    const hr = long ? Math.min(w, h) * 0.24 : Math.min(h * 0.14, w * 0.3);
    for (const d of [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) head.push(hc.clone().add(new THREE.Vector3(...d).multiplyScalar(hr)));
    const sy = top - h * 0.32, half = w * 0.32;
    for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) sh.push(new THREE.Vector3(c.x + d[0] * half, sy, c.z + d[1] * half));
    return { head, headGear: [], gear: [], sh };
  }
  function points(t) {
    if (!t.bones?.Head) return boxPoints(t);
    const g = t.group; g.updateMatrixWorld(true);
    const bm = bodyOf(t), head = [], headGear = [], gear = [], sh = [];
    if (bm) {
      let idx = headVerts.get(bm.geometry);
      if (!idx) {
        const hi = bm.skeleton.bones.findIndex(b => b.name === 'Head'), si = bm.geometry.attributes.skinIndex, sw = bm.geometry.attributes.skinWeight; idx = [];
        for (let i = 0; i < si.count; i++) { let k = 0; for (let c = 0; c < 4; c++) if (si.getComponent(i, c) === hi) k += sw.getComponent(i, c); if (k > 0.5) idx.push(i); }
        headVerts.set(bm.geometry, idx);
      }
      for (let n = 0; n < idx.length; n += 2) { const p = new THREE.Vector3(); bm.getVertexPosition(idx[n], p); bm.applyBoneTransform(idx[n], p); head.push(p.applyMatrix4(bm.matrixWorld)); }
    }
    if (!head.length) { const c = t.bones.Head.getWorldPosition(new THREE.Vector3()); for (const d of [[0, 0.24, 0], [0.1, 0.1, 0], [-0.1, 0.1, 0], [0, 0, 0.1]]) head.push(c.clone().add(new THREE.Vector3(...d))); }
    g.traverse(o => {
      const m = /@(.+)$/.exec(o.name), hair = o.name.startsWith('hair:');
      if (!(m && UPPER.test(m[1])) && !hair) return;
      if (!o.visible || /^cape/.test(o.name)) return;     // capes hang behind: never what decides the frame
      o.traverseVisible(c => {                          // the drawn vertices (a box's corners overshoot a turned piece)
        if (!c.isMesh) return;
        const pos = c.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 400));
        for (let k = 0; k < pos.count; k += step) (hair || m[1] === 'Head' ? headGear : gear).push(new THREE.Vector3().fromBufferAttribute(pos, k).applyMatrix4(c.matrixWorld));
      });
    });
    for (const n of ['upperarm_l', 'upperarm_r', 'clavicle_l', 'clavicle_r']) if (t.bones[n]) sh.push(t.bones[n].getWorldPosition(new THREE.Vector3()));
    return { head, headGear, gear, sh };
  }

  /** The frame for this pose: what the camera centres on and the picture's size there, measured across the picture
   *  (along `right` and `up`, so a turned camera still fits wide shoulder guards). */
  function measure(t, o = {}) {
    const O = opts(o), B = basis(t, O), P = points(t);
    const c0 = P.head.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / P.head.length);
    const X = p => tmpV.subVectors(p, c0).dot(B.right), Y = p => tmpV.subVectors(p, c0).dot(B.up);
    const ext = (list, f) => list.reduce((m, p) => { const x = f(p); return [Math.min(m[0], x), Math.max(m[1], x)]; }, [Infinity, -Infinity]);
    const hy = ext(P.head, Y), hx = ext(P.head, X), fh = hy[1] - hy[0];
    let x, y;
    if (O.crop === 'face') {
      y = [hy[0] - fh * 0.03, hy[1] - fh * 0.14]; x = [hx[0] + (hx[1] - hx[0]) * 0.04, hx[1] - (hx[1] - hx[0]) * 0.04];
    } else if (O.crop === 'head') {
      const all = P.head.concat(P.headGear.filter(p => Y(p) > hy[0] - 0.05));
      const gy = ext(all, Y), gx = ext(all, X);
      y = [hy[0] - 0.06, gy[1] + 0.02]; x = [Math.max(gx[0], hx[0] - 0.2) - 0.02, Math.min(gx[1], hx[1] + 0.2) + 0.02];   // horns and wings, not a shoulder guard
    } else {
      const bottom = hy[0] - 0.3;
      const sh = P.sh.flatMap(p => [p.clone().addScaledVector(B.right, 0.08), p.clone().addScaledVector(B.right, -0.08)]);
      const all = P.head.concat(P.headGear, P.gear.filter(p => Y(p) > bottom), sh);
      const gy = ext(all, Y), gx = ext(all, X);
      y = [bottom, gy[1] + 0.03]; x = [gx[0] - 0.03, gx[1] + 0.03];
    }
    const at = c0.clone().addScaledVector(B.right, (x[0] + x[1]) / 2).addScaledVector(B.up, (y[0] + y[1]) / 2);
    return { top: at.y + (y[1] - y[0]) / 2, bottom: at.y - (y[1] - y[0]) / 2, height: y[1] - y[0], width: x[1] - x[0], centre: at.toArray(), basis: B };
  }

  function render(t, o = {}) {
    const O = opts(o), R = gl();
    const W = Math.max(8, Math.round(O.w * O.scale)), H = Math.max(8, Math.round(O.h * O.scale));
    const parent = t.group.parent, idx = parent ? parent.children.indexOf(t.group) : -1;
    // P1c: a face for this picture only (expression + mouth open 0–1), put back after
    const undoFace = (O.expression || O.mouthOpen) && t.layers?.face?.freeze ? t.layers.face.freeze(O.expression || t.expression || 'neutral', O.mouthOpen || 0) : null;
    scene.add(t.group);
    try {
      const C = measure(t, O), { dir } = C.basis;
      const aspect = W / H, tanV = Math.tan(O.fov * DEG / 2), tanH = tanV * aspect;
      // fit both ways, 6% to spare (perspective: the near parts of the frame look a little bigger than measured)
      // a round frame shows only the circle inside the square: its corners need ~15% more room
      const span = (O.frame === 'round' ? 1.2 : 1.06) * Math.max(C.height / 2 / tanV, C.width / 2 / tanH) / (O.zoom || 1);
      // the top stays where the frame wants it (a crest just inside the frame); room left over, or a zoom past the fit,
      // goes to / comes off the bottom, so a narrow picture of wide shoulders shows more chest, not sky
      const visH = 2 * span * tanV, face = O.crop === 'face';
      const drop = face ? 0 : visH / 2 - C.height / 2 - 0.015 * visH;       // + a sliver more room over the top
      const at = new THREE.Vector3(...C.centre).addScaledVector(C.basis.up, (O.lift || 0) - drop);
      camera.fov = O.fov; camera.aspect = aspect; camera.near = Math.max(0.02, span * 0.2); camera.far = span * 4 + 2;
      camera.position.copy(at).addScaledVector(dir, span);
      camera.up.copy(C.basis.up); camera.lookAt(at); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      // fixed lights, relative to the camera: warm key from its left and above, cool rim from behind, soft fill
      const side = new THREE.Vector3().crossVectors(dir, w.set(0, 1, 0)).normalize();
      key.position.copy(at).addScaledVector(dir, 2).addScaledVector(side, -1.6).add(w.set(0, 1.6, 0)); key.target.position.copy(at);
      rim.position.copy(at).addScaledVector(dir, -2.5).addScaledVector(side, 1.2).add(w.set(0, 1.2, 0)); rim.target.position.copy(at);
      key.target.updateMatrixWorld(); rim.target.updateMatrixWorld();
      // draw: into a target of our own (never the game's screen), read back into a 2D canvas
      if (!target || target.width !== W || target.height !== H) {
        target?.dispose();
        target = new THREE.WebGLRenderTarget(W, H, { samples: 4 }); target.texture.colorSpace = THREE.SRGBColorSpace;
      }
      const was = { rt: R.getRenderTarget(), clear: R.getClearColor(new THREE.Color()), alpha: R.getClearAlpha(), auto: R.autoClear, xr: R.xr?.enabled };
      if (R.xr) R.xr.enabled = false;
      R.setRenderTarget(target); R.setClearColor(0x000000, 0); R.autoClear = true; R.clear(); R.render(scene, camera);
      const px = new Uint8Array(W * H * 4); R.readRenderTargetPixels(target, 0, 0, W, H, px);
      R.setRenderTarget(was.rt); R.setClearColor(was.clear, was.alpha); R.autoClear = was.auto; if (R.xr) R.xr.enabled = was.xr;
      return compose(px, W, H, O);
    } finally {
      undoFace?.();
      if (parent) { parent.add(t.group); const a = parent.children; a.splice(a.indexOf(t.group), 1); a.splice(idx, 0, t.group); }
      else scene.remove(t.group);
    }
  }

  /** The finished picture: background, the character (read back bottom-up), the frame. */
  function compose(px, W, H, O) {
    const pic = document.createElement('canvas'); pic.width = W; pic.height = H;
    const pg = pic.getContext('2d'), im = pg.createImageData(W, H);
    for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    pg.putImageData(im, 0, 0);
    const out = O.out || document.createElement('canvas'); out.width = W; out.height = H;
    const g = out.getContext('2d'), s = O.scale, f = O.frame;
    g.clearRect(0, 0, W, H);
    const [c0, c1] = O.background || (f === 'plate' ? ['#2c2a33', '#16151b'] : ['#3a4252', '#171a22']);
    g.save();
    const r = Math.min(W, H);
    if (f === 'round') { g.beginPath(); g.arc(W / 2, H / 2, r / 2 - 1, 0, Math.PI * 2); g.clip(); }
    else if (f === 'plate') { g.beginPath(); g.roundRect(1, 1, W - 2, H - 2, Math.min(H / 2, 14 * s)); g.clip(); }
    const bg = g.createRadialGradient(W / 2, H * 0.38, r * 0.05, W / 2, H * 0.45, Math.max(W, H) * 0.75);
    bg.addColorStop(0, c0); bg.addColorStop(1, c1); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.drawImage(pic, 0, 0);
    const vg = g.createRadialGradient(W / 2, H / 2, r * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72);   // soft dark edges
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.35)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    g.restore();
    const gold = (x0, y0, x1, y1) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, '#f6dc94'); gr.addColorStop(0.45, '#b8862f'); gr.addColorStop(0.55, '#d9ad55'); gr.addColorStop(1, '#7a5320'); return gr; };
    if (f === 'gilded') {
      const b = Math.max(4, Math.round(5 * s));
      g.lineWidth = b; g.strokeStyle = gold(0, 0, W, H); g.strokeRect(b / 2, b / 2, W - b, H - b);
      g.lineWidth = Math.max(1, s); g.strokeStyle = '#2a1c0a'; g.strokeRect(b + 0.5, b + 0.5, W - 2 * b - 1, H - 2 * b - 1);
      g.strokeStyle = 'rgba(255,236,180,0.55)'; g.strokeRect(b * 1.8, b * 1.8, W - b * 3.6, H - b * 3.6);
      for (const [x, y] of [[b, b], [W - b, b], [b, H - b], [W - b, H - b]]) {   // corner studs
        g.fillStyle = gold(x - b, y - b, x + b, y + b); g.beginPath(); g.arc(x, y, b * 1.35, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#3b2708'; g.lineWidth = Math.max(1, s * 0.75); g.stroke();
      }
    } else if (f === 'round') {
      const b = Math.max(3, Math.round(4 * s));
      g.lineWidth = b; g.strokeStyle = gold(0, 0, W, H); g.beginPath(); g.arc(W / 2, H / 2, r / 2 - b / 2, 0, Math.PI * 2); g.stroke();
      g.lineWidth = Math.max(1, s * 0.75); g.strokeStyle = '#2a1c0a'; g.beginPath(); g.arc(W / 2, H / 2, r / 2 - b, 0, Math.PI * 2); g.stroke();
    } else if (f === 'plate') {
      const b = Math.max(3, Math.round(3 * s));
      g.lineWidth = b; g.strokeStyle = gold(0, 0, 0, H); g.beginPath(); g.roundRect(b / 2, b / 2, W - b, H - b, Math.min(H / 2, 14 * s)); g.stroke();
    }
    return out;
  }

  return {
    render, measure,
    dispose() { target?.dispose(); target = null; own?.dispose(); own = null; },
  };
}

let shared = null;
/** One picture of a tabard (as posed) or of a look (a preset — js/preset.js — built, posed at idle, freed after). */
export async function renderPortrait(src, o = {}) {
  const THREE = o.THREE || await import('three');
  if (!shared || (o.renderer && shared.renderer !== o.renderer)) shared = { rig: createPortraitRig({ THREE, renderer: o.renderer || null }), renderer: o.renderer || null };
  if (src && src.group) return shared.rig.render(src, o);   // a tabard, or any posed model ({ group })
  const [{ createTabard, loadTabardData }, { resolvePreset, migratePreset }] = await Promise.all([import('./tabard.js'), import('./preset.js')]);
  const D = await loadTabardData();
  const r = resolvePreset(migratePreset(src, D), { data: D });
  const t = await createTabard({ body: r.body || src?.body || 'male', items: r.items, look: r.look, clip: 'idle', calm: 0.6, banner: r.banner, bannerOn: r.bannerOn, showHelm: r.showHelm, showCape: r.showCape, faceOpen: r.faceOpen });
  try {
    t.play('idle', 0); for (let i = 0; i < 30; i++) t.update(1 / 30);
    return shared.rig.render(t, o);
  } finally { t.dispose?.(); }
}
