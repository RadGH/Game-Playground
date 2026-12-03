// Larkfield — the weather drawn (PLAN §5.3 "Weather visuals"; Lead L3) on the Biome Kit's createSceneWeather: ONE
// conditions object drives the Tree Kit wind (bend, snow on crowns, wet / dry leaves), the Biome Kit ground / props /
// grass (wet, snow, drought — BK_WEATHER, which Larkfield's own ground and farm tiles read too, so rain visibly waters
// the field), rain and snow round the camera, and lightning. The ortho-top view: no sky dome, fog as a world-tied
// drifting ground layer (atmos.js), rain streaks at least a cell wide and ~5 cells long, the Tree Kit's eye-level
// sheets hidden (the kit does that for any flat view once setPixelScale gets a cell size). Sun and sky light stay in
// sky-light.js, which takes the weather's light multipliers from here.
//
//   const wx = createWeather(scene, { wind, quality, heightAt })
//   wx.set('rain', { seconds })           a smooth change (0 = now)
//   wx.warm()                             build every weather shader during loading (rule 29)
//   wx.update(dt, { camera, snap, layout }) → { cond, targets, flash, bump, fogAmount }   once a frame, after the camera
//                                         moved; fogAmount 0..1 is drawn by the pixel pass by distance (pixel.js fogAt)
import * as THREE from 'three';
import { createSceneWeather } from '../../../../../biomekit/js/kit.js';
import { ATMOS } from './atmos.js';

export function createWeather(scene, { wind = null, quality = 'medium', heightAt = () => 0, kind = 'clear', seed = 7 } = {}) {
  if (!scene.fog) scene.fog = new THREE.Fog('#b8c4cc', 1e6, 2e6);      // the hook atmos.js rides on; no distance fog
  const wx = createSceneWeather(scene, { wind, sun: null, hemi: null, heightAt, quality, kind, seconds: 6, seed });
  wx.captureBase();
  const rainCam = new THREE.PerspectiveCamera(50, 1, 0.3, 600), fwd = new THREE.Vector3();
  let lastCell = 0, t = 0;
  return {
    wx,
    get kind() { return wx.kind; },
    set(k, { seconds = 6 } = {}) { wx.set(k, { seconds }); },
    warm() { wx.warm(); },
    update(dt, { camera, snap, layout }) {
      t += dt;
      // drops a cell and a half wide, ~8 cells long: they must read from above
      if (snap && layout && snap.cell !== lastCell) { wx.setPixelScale(layout.pix, snap.cell * 1.6); lastCell = snap.cell; }
      // the rain is drawn round a stand-in perspective camera ~18 m in front of the ground the ortho camera looks at
      rainCam.aspect = layout ? layout.lowW / layout.lowH : 1; rainCam.updateProjectionMatrix();
      rainCam.quaternion.copy(camera.quaternion);
      fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
      rainCam.position.set(...snap.pos).addScaledVector(fwd, -18);
      rainCam.updateMatrixWorld();
      const out = wx.update(dt, { camera: rainCam, viewHeight: 18 });
      const T = out.targets, c = out.cond;
      // the kit's fog number is also distance haze in rain and snow; from above only real fog shows (fog > 0.4). It is
      // drawn by the pixel pass by distance from the farmer (pixel.js fogAt, fog twins) — not mixed into every material,
      // which washed the whole picture flat (rule 75); the materials' own fog layer stays off
      out.fogAmount = Math.max(0, ((c.fog ?? 0) - 0.4) / 0.6);
      ATMOS.set({ cloud: Math.min(0.32, T.sky.clouds * 0.3) * (1 - T.sky.gloom * 0.4), fog: 0, wet: T.ground.wet * 0.6, wind: [Math.cos(0.6), Math.sin(0.6)] });
      ATMOS.tick(t);
      return out;
    },
    dispose() { wx.dispose(); },
  };
}
