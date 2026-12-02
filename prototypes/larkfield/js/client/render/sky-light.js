// Larkfield — sun, moon and sky light (PLAN §5.3 "Day and night", owner ruling 21; Lead L3). ONE shadow light (the sun
// by day, the moon by night, switched where both are ~0 so it never pops) and one hemisphere light, coloured from the
// table in data/sky.json (sky-maths.js), times the weather's multipliers (Biome Kit sceneTargets(cond).light). Never
// added, removed or hidden (a light count change would rebuild every shader, rule 29). The shadow box follows the
// snapped camera in whole shadow texels, so shadow edges don't crawl.
//
//   const sky = createSkyLight(scene, skyData, { shadows: true, mapSize: 1024 })
//   sky.update(clock | simSky, { weather: targets.light, flash, snap, viewRadius }) → state (skyState + litRef)
//   sky.sun (DirectionalLight) · sky.hemi · sky.state
import * as THREE from 'three';
import { skyState } from './sky-maths.js';

const WARM = new THREE.Color('#ffc27a'), COOL = new THREE.Color('#c9d8ff'), GREY = new THREE.Color('#7d868f');

export function createSkyLight(scene, skyData, { shadows = true, mapSize = 1024 } = {}) {
  const hemi = new THREE.HemisphereLight('#dfeeff', '#4a5a30', 1.2);
  const sun = new THREE.DirectionalLight('#fff0d0', 2.6);
  sun.name = 'sun / moon'; hemi.name = 'sky light';
  sun.castShadow = shadows;
  sun.shadow.mapSize.set(mapSize, mapSize); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  scene.add(hemi, sun, sun.target);
  const dir = new THREE.Vector3(), centre = new THREE.Vector3(), lr = new THREE.Vector3(), lu = new THREE.Vector3();
  let state = null;
  // the clear day's full light on a sun-facing surface (the cel bands' "full"): noon, so dusk and night are darker
  const litRef = (2.7 + 1.3 * 0.9) / Math.PI;

  return {
    sun, hemi,
    get state() { return state; },
    update(clock, { weather = null, flash = 0, snap = null, viewRadius = 30, sim = null } = {}) {
      state = skyState(clock, skyData);
      // the sim's own sun (js/sim/sky.js sunDirection().dir) wins when the client has it. The MOON keeps the renderer's
      // art-directed arc through the north sky (PLAN §5.3: so it crosses the water's reflection band); the sim only
      // needs its phase and whether it is dark
      if (sim?.sunDir) state.sunDir = sim.sunDir;
      const L = state.light, W = weather || { sun: 1, hemi: 1, warmth: 0, shadow: 1 };
      dir.set(...(L.moon ? state.moonDir : state.sunDir)).normalize();
      if (dir.y < 0.08) dir.y = 0.08, dir.normalize();          // a light below the horizon would light the ground's underside
      sun.color.setRGB(...L.colour);
      if (!L.moon) { if (W.warmth > 0) sun.color.lerp(WARM, W.warmth * 0.45); else if (W.warmth < 0) sun.color.lerp(COOL, -W.warmth * 0.4); }
      sun.intensity = L.intensity * (L.moon ? Math.max(0.35, W.sun) : W.sun);
      if ('intensity' in sun.shadow) sun.shadow.intensity = (W.shadow ?? 1) * (L.moon ? 0.7 : 1);
      hemi.color.setRGB(...state.hemiSky).lerp(GREY, Math.max(0, 1 - W.hemi) * 0.5);
      hemi.groundColor.setRGB(...state.hemiGround);
      hemi.intensity = state.hemiI * (0.6 + 0.4 * W.hemi) + flash * 2.2;
      // the shadow box: round what the camera sees, + 12 m, moved in whole shadow texels along the light's own axes
      if (snap) {
        const r = viewRadius + 12, texel = 2 * r / sun.shadow.mapSize.x;
        lr.set(0, 1, 0).cross(dir).normalize(); lu.copy(dir).cross(lr).normalize();
        centre.set(...snap.pos);
        const a = Math.round(centre.dot(lr) / texel) * texel, b = Math.round(centre.dot(lu) / texel) * texel, c = centre.dot(dir);
        centre.copy(lr).multiplyScalar(a).addScaledVector(lu, b).addScaledVector(dir, c);
        const sc = sun.shadow.camera;
        if (sc.right !== r) { Object.assign(sc, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 260 }); sc.updateProjectionMatrix(); }
        sun.target.position.copy(centre); sun.position.copy(centre).addScaledVector(dir, 120);
        sun.target.updateMatrixWorld();
      }
      state.litRef = litRef;
      return state;
    },
  };
}
