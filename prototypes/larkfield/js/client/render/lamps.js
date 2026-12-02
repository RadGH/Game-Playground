// Larkfield — street lamps and lit windows (PLAN §5.3; Lead L3). Copied from Oathwild render/lamps.js and reshaped:
//   * the glass of every lamp — one THREE.Points draw, brighter than the pixel pass's threshold when it is dark, so the
//     glass lands on the reserved lamp amber (data/palettes.json)
//   * a warm pool on the ground under each — one instanced, additive disc draw; the palette steps it into rings
//   * 0 / 2 / 3 real point lights (Low / Medium / High) jumping to the lamps nearest you — made once, never added or
//     removed (rule 29)
//   * windows: the House Kit's night-window mask (`uHkNight`, helper A, A2) — this file only sets its number; until the
//     kit has it, nothing happens
//
//   const lamps = createLamps(scene, { spots: [{ x, y (the glass), z }], quality })
//   lamps.update(dt, at, dark, windows)      dark / windows 0..1 from the sky state; at = the farmer { x, z }
import * as THREE from 'three';

export const LAMP_LOOK = { head: 2.6, colour: '#ffbe6e', pool: 4, poolDark: 0.16, glowDay: 0, glowDark: 6, light: { low: 0, medium: 2, high: 3 }, lightIntensity: 7, lightReach: 11 };

function radial(size, stops) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [t, a] of stops) g.addColorStop(t, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createLamps(scene, { spots = [], quality = 'medium', windowUniform = null } = {}) {
  const L = LAMP_LOOK, col = new THREE.Color(L.colour), n = spots.length;
  const group = new THREE.Group(); group.name = 'street lamps'; scene.add(group);
  const poolTex = radial(64, [[0, 1], [0.45, 0.6], [0.8, 0.15], [1, 0]]);
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: col, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, fog: false });
  poolMat.userData.bsSkip = true;
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), poolMat, Math.max(1, n));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(L.pool, 1, L.pool), v = new THREE.Vector3();
  spots.forEach((p, i) => pools.setMatrixAt(i, m4.compose(v.set(p.x, p.y + 0.06, p.z), q, s)));
  pools.count = n; pools.renderOrder = 4; pools.name = 'lamp pools'; pools.computeBoundingSphere();
  group.add(pools);
  // the lamp-light mask (pixel.js): the same pools alone, white, into a small picture — what they cover keeps its day
  // colours at night. Shares the geometry and the instance matrices: one extra draw.
  const maskMat = new THREE.MeshBasicMaterial({ map: poolTex, color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, depthTest: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, blending: THREE.AdditiveBlending, fog: false });   // depth-tested against the scene (pixel.js shares its depth)
  const maskPools = new THREE.InstancedMesh(pools.geometry, maskMat, Math.max(1, n));
  maskPools.instanceMatrix = pools.instanceMatrix; maskPools.count = n; maskPools.frustumCulled = false;
  const mask = new THREE.Scene(); mask.add(maskPools);
  const gpos = new Float32Array(Math.max(1, n) * 3);
  spots.forEach((p, i) => gpos.set([p.x, p.y, p.z + 0.35], i * 3));   // spot y = the glass itself (bake-world lampsOf, farm-dressing lamps); a little toward the camera, in front of the cage
  const glowGeo = new THREE.BufferGeometry(); glowGeo.setAttribute('position', new THREE.BufferAttribute(gpos, 3)); glowGeo.setDrawRange(0, n);
  const glowMat = new THREE.PointsMaterial({ color: col.clone(), size: 4, sizeAttenuation: false, transparent: false, depthWrite: true, fog: false });
  glowMat.userData.bsSkip = true;
  const glow = new THREE.Points(glowGeo, glowMat); glow.name = 'lamp glass'; glow.frustumCulled = false;
  group.add(glow);
  const lights = [];
  for (let i = 0; i < (n ? L.light[quality] ?? 2 : 0); i++) {
    const l = new THREE.PointLight(col, 0, L.lightReach, 2); l.position.set(0, -500, 0); l.name = 'lamp light ' + i;
    group.add(l); lights.push(l);
  }
  let pick = 0, near = [];
  return {
    group, spots, mask, stats: { lamps: n, lights: lights.length },
    update(dt, at, dark = 0, windows = 0) {
      const d = Math.max(0, Math.min(1, dark));
      poolMat.opacity = L.poolDark * d; maskMat.opacity = d;
      glowMat.color.copy(col).multiplyScalar(0.3 + (L.glowDark - 0.3) * d);   // unlit glass by day, past the threshold at night
      if (windowUniform) windowUniform.value = windows;
      if (!lights.length || !at) return;
      pick -= dt;
      if (pick <= 0) {
        pick = 0.5;
        near = spots.map(p => [p, (p.x - at.x) ** 2 + (p.z - at.z) ** 2]).filter(e => e[1] < 50 * 50).sort((a, b) => a[1] - b[1]).slice(0, lights.length).map(e => e[0]);
      }
      lights.forEach((l, i) => {
        const p = near[i];
        if (!p || d < 0.02) { l.intensity = 0; return; }
        l.position.set(p.x, p.y - 0.1, p.z);
        l.intensity = L.lightIntensity * d;
      });
    },
    dispose() { scene.remove(group); poolTex.dispose(); poolMat.dispose(); glowGeo.dispose(); glowMat.dispose(); },
  };
}
