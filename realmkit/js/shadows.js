// Realm Kit — sun shadows: two cascades that follow the camera, on Medium / High only (off on Low and phones by default).
//
//   const sh = createShadows({ THREE, renderer, scene, sky, look, realm, quality, coarse, force })   before createGround
//   sh.setGround(ground) once the ground exists (the far map follows its pieces)
//   sh.update(camera)    every frame, after sky.update (places both shadow boxes, snapped to their texels)
//   sh.on, sh.stats      { on, near: m, far: m, size: px, farUpdates }
//
// near   the sky's own sun light casts it: a box of ±450 m (Medium) / ±700 m (High) round the point in front of the
//        camera, a fresh map every frame. Trees and the traveller receive it through three.js's own shadows; the ground
//        shader (js/groundmat.js) samples the same map. Trees, the traveller and the ground cast into it.
// far    a second light of no brightness, only for its map: ±6 km / ±9 km, redrawn when the camera has moved a tenth of
//        the box or the sun has turned (every ~20 frames at most): mountains throw their shadows across the valleys.
//        Only the ground shader reads it.
// The ground casts with a depth material that slides its vertices exactly as the drawn ground does (the LOD morph), so
// a shadow never lands on ground that is not drawn there. ?shadows=0 / 1 forces them off / on.

import { note } from './lagnote.js';
import { fitShadow } from '../../shared/lighting-math.js';

// (2026-12-28, Far Wilds C2: "there are no shadows") a game may pick a level: 'off' | 'low' | 'medium' | 'high' —
// low = a 1024 map over ±90 m in front of the camera (sharp enough for people and trees near you, cheap on a phone),
// medium ±200 m at 2048, high ±320 m at 4096; the far mountain map at the same size (±3 / 6 / 9 km). No level: as before.
export const SHADOW_LEVELS = Object.freeze({ low: { size: 1024, near: 90, far: 3000 }, medium: { size: 2048, near: 200, far: 6000 }, high: { size: 4096, near: 320, far: 9000 } });
export function createShadows({ THREE, renderer, scene, sky, look, realm, quality = 'medium', coarse = false, force = null, level = null }) {
  const L = level && SHADOW_LEVELS[level];
  const on = level ? !!L : (force ?? (quality !== 'low' && !coarse));
  const U = look.uniforms;
  look.shadows = on;
  const stats = { on, near: 0, far: 0, size: 0, farUpdates: 0 };
  if (!on) { U.uShadowInfo.value.x = 0; return { on, stats, update() {} }; }
  look.material.defines = { ...(look.material.defines || {}), SUN_SHADOWS: 1 }; look.material.needsUpdate = true;    // the shadow code is compiled in only now
  // three.js draws the BACK faces of a one-sided material into shadow maps; a height field seen from the sun has
  // hardly any, so the ground draws its front faces (the normal offset + bias in the ground shader keep it off itself)
  look.material.shadowSide = THREE.FrontSide;

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const SIZE = L ? L.size : quality === 'high' ? 4096 : 2048, NR = L ? L.near : quality === 'high' ? 700 : 450, FR = L ? L.far : quality === 'high' ? 9000 : 6000;
  const DEPTH = 60000;                                  // the boxes run 30 km toward the sun and 30 km away from it
  Object.assign(stats, { near: NR, far: FR, size: SIZE });
  const setBox = (light, R) => {
    const c = light.shadow.camera;
    c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 1; c.far = DEPTH; c.updateProjectionMatrix();
    light.shadow.mapSize.set(SIZE, SIZE);
  };
  const near = sky.sun;
  near.castShadow = true; setBox(near, NR);
  fitShadow(near, { k: 1.1 });      // trees + the traveller (three's own shadows): the shared texel rule (was a fixed 0.6 m)
  const far = new THREE.DirectionalLight(0xffffff, 0); far.name = 'far sun shadow';
  far.castShadow = true; setBox(far, FR); far.shadow.autoUpdate = false;
  scene.add(far, far.target);
  U.uShadowInfo.value.set(1, 2 * NR / SIZE, 2 * FR / SIZE, 1);
  U.uShadowMatN.value = near.shadow.matrix; U.uShadowMatF.value = far.shadow.matrix;

  // a point snapped to whole texels of a light's view (the map does not crawl as the camera moves)
  const rot = new THREE.Matrix4(), inv = new THREE.Matrix4(), O = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0), eye = new THREE.Vector3();
  function snapped(dir, p, texel, out) {
    eye.copy(dir); rot.lookAt(eye, O, Math.abs(dir.y) > 0.99 ? new THREE.Vector3(0, 0, 1) : UPV); inv.copy(rot).invert();
    out.copy(p).applyMatrix4(inv);
    out.x = Math.round(out.x / texel) * texel; out.y = Math.round(out.y / texel) * texel;
    return out.applyMatrix4(rot);
  }
  const place = (light, c) => {
    light.position.copy(c).addScaledVector(sky.env.uSunDir, DEPTH / 2); light.target.position.copy(c);
    light.updateMatrixWorld(); light.target.updateMatrixWorld();
  };
  const fw = new THREE.Vector3(), cN = new THREE.Vector3(), cF = new THREE.Vector3(), lastF = new THREE.Vector3(1e9, 0, 0), lastSun = new THREE.Vector3();
  let sinceFar = 1e9, lastGv = -1, ground = null, frameN = 0, groundCasts = true, groundN = -1;
  // (Far Wilds C3, 2026-12-28, phone frame: the ground's ~20 pieces were drawn into the near map every time it was drawn,
  // ~1.9 ms of a phone's frame, CPU 4× slower). On Low the near map holds people, trees and buildings only; the hills'
  // own shadows come from the far map (the ground shader takes the darker of the two near you).
  function castGround(on) {
    if (!ground?.group) return;
    // (off: walked again only when the ground's pieces changed — new pieces are made casting)
    const n = ground.group.children.length + (ground.stats?.built || 0) * 7919;
    if (on === groundCasts && (on || n === groundN)) return;
    groundCasts = on; groundN = n;
    for (const m of ground.group.children) if (m.isMesh) m.castShadow = on;
  }
  return {
    on, stats,
    /** The ground (js/terrain3d.js): the far map is drawn again when its pieces change. */
    setGround(g) { ground = g; },
    update(camera) {
      const dir = sky.env.uSunDir;
      // the sun (or the moon, W5) is down: no shadow, the maps not drawn. (W5: castShadow is never switched off — that
      // changes every lit material's shader, a ~200 ms stop each dusk and dawn once the realm clock runs by itself)
      if (dir.y < 0.04) { U.uShadowInfo.value.x = 0; near.shadow.intensity = 0; near.shadow.autoUpdate = false; return; }
      near.shadow.intensity = sky.env.shadowK ?? 1; U.uShadowInfo.value.x = 1;      // (W5: soft under cloud)
      // (C2 Low: the near map is drawn every other frame — half its cost on a phone; nothing moves far in 1/30 s)
      const low = !!L && level === 'low';
      let nearDue = true;
      if (low) { near.shadow.autoUpdate = false; nearDue = (++frameN & 1) === 0 || !near.shadow.map; near.shadow.needsUpdate = nearDue; } else near.shadow.autoUpdate = true;
      sinceFar++;
      // near: the box centred a little in front of the camera, at the ground under it
      camera.getWorldDirection(fw); fw.y = 0; if (fw.lengthSq() < 1e-6) fw.set(0, 0, -1); fw.normalize();
      const p = camera.position;
      const gx = p.x + fw.x * NR * 0.45, gz = p.z + fw.z * NR * 0.45;
      cN.set(gx, Math.max(0, realm.planH(gx, gz)), gz);
      place(near, snapped(dir, cN, 2 * NR / SIZE, cN));
      // far: moved only when the camera has gone a tenth of the box or the sun has turned
      const gfx = p.x + fw.x * FR * 0.3, gfz = p.z + fw.z * FR * 0.3;
      cF.set(gfx, Math.max(0, realm.planH(gfx, gfz)), gfz);
      // (or when the ground pieces have changed: a map drawn from the coarse pieces of a moment ago, before the fine
      // ones arrived, stands tens of metres above the drawn ground in the mountains and throws blotches on it)
      const gv = ground ? ground.stats.built * 7919 + ground.stats.drawn : 0;
      const moved = Math.hypot(cF.x - lastF.x, cF.z - lastF.z) > FR * 0.1 || dir.angleTo(lastSun) > 0.004 || gv !== lastGv;
      // (C3 Low: the far map is drawn on a frame the near one is not — the ground casts only into the far map there)
      const farDue = (moved && sinceFar >= 20 && (!low || !nearDue)) || !far.shadow.map;
      if (low) castGround(farDue || !near.shadow.map);
      if (farDue) {
        lastF.copy(cF); lastSun.copy(dir); lastGv = gv; sinceFar = 0; stats.farUpdates++; note('far shadow map redrawn');
        place(far, snapped(dir, cF, 2 * FR / SIZE, cF)); far.shadow.needsUpdate = true;
      }
      // the depth maps exist after their first drawing
      if (near.shadow.map && U.uShadowNear.value !== near.shadow.map.depthTexture) U.uShadowNear.value = near.shadow.map.depthTexture;
      if (far.shadow.map && U.uShadowFar.value !== far.shadow.map.depthTexture) U.uShadowFar.value = far.shadow.map.depthTexture;
      U.uShadowInfo.value.w = near.shadow.map && far.shadow.map ? 1 : 0;
    },
  };
}
