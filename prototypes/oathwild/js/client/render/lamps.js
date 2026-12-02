// Street lamps that light the street when it is dark (owner report #190, 2026-11-29: "Both style of lights should
// light up and illuminate the area at night"). Every town lamp (the House Kit's iron lantern post — the one lamp style
// the towns and the arena use; data/placements `lamp-post` draws the same piece, render/shared-props.js) gets:
//   * a glow round its glass — one THREE.Points draw for every lamp in the world, always faintly lit
//   * a warm pool of light on the ground under it — one instanced, additive disc draw for every lamp (the cheap,
//     phone-safe "light": nothing per pixel on anything else)
//   * on Medium / High only, a few REAL point lights (2 / 3) that jump to the lamps nearest you, so walls, people and
//     the street round you take the lamp's light. The lights are made once, here, before anything compiles, and never
//     added or removed (a change in the number of lights would rebuild every shader in the game — rule 29).
// How dark it is: `dark` 0..1 from the caller each frame (the weather's gloom today; a night clock can feed the same
// number later — Oathwild has no night yet). In daylight the pools and lights are off and only the glass glows a little.
//
//   const lamps = createLamps(view, { spots: [{ x, y, z }], quality })    spots = lamp feet (ground level)
//   lamps.update(dt, at, dark)       at = { x, z } the hero
//   lamps.stats                      { lamps, lights }
import * as THREE from 'three';

export const LAMP_LOOK = {
  head: 2.35,                 // the lantern glass above the lamp's foot (House Kit lantern at its street scale)
  colour: '#ffbe6e',
  pool: 6.5,                  // the ground pool's radius (m)
  poolDay: 0, poolDark: 0.38, // the pool's strength by day / fully dark
  glowDay: 0.18, glowDark: 1,
  light: { medium: 2, high: 3, low: 0 },
  lightIntensity: 9, lightReach: 13,
};

function radial(size = 128, stops) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [t, a] of stops) g.addColorStop(t, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createLamps(view, { spots = [], quality = 'medium' } = {}) {
  const scene = view.scene, L = LAMP_LOOK, col = new THREE.Color(L.colour);
  const group = new THREE.Group(); group.name = 'street lamps'; scene.add(group);
  const n = spots.length;
  // ---- the pools: flat warm discs on the ground, added onto what is drawn there
  const poolTex = radial(128, [[0, 0.9], [0.35, 0.55], [0.7, 0.18], [1, 0]]);
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: col, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  poolMat.name = 'lamp pools';
  const poolGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, Math.max(1, n));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(L.pool, 1, L.pool), v = new THREE.Vector3();
  spots.forEach((p, i) => pools.setMatrixAt(i, m4.compose(v.set(p.x, p.y + 0.08, p.z), q, s)));
  pools.count = n; pools.renderOrder = 4; pools.frustumCulled = n > 0; pools.computeBoundingSphere?.(); pools.name = 'lamp pools';
  group.add(pools);
  // ---- the glow round each lamp's glass
  const glowTex = radial(64, [[0, 1], [0.25, 0.65], [0.6, 0.15], [1, 0]]);
  const gpos = new Float32Array(Math.max(1, n) * 3);
  spots.forEach((p, i) => { gpos[i * 3] = p.x; gpos[i * 3 + 1] = p.y + L.head; gpos[i * 3 + 2] = p.z; });
  const glowGeo = new THREE.BufferGeometry(); glowGeo.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
  glowGeo.setDrawRange(0, n);
  const glowMat = new THREE.PointsMaterial({ map: glowTex, color: col, size: 1.5, sizeAttenuation: true, transparent: true, opacity: L.glowDay, depthWrite: false, blending: THREE.AdditiveBlending });
  glowMat.name = 'lamp glow';
  const glow = new THREE.Points(glowGeo, glowMat); glow.name = 'lamp glow'; glow.frustumCulled = false; glow.renderOrder = 7;
  group.add(glow);
  // ---- a few real lights, always in the scene (their number never changes), parked under the world until needed
  const lights = [];
  for (let i = 0; i < (n ? L.light[quality] ?? 2 : 0); i++) {
    const l = new THREE.PointLight(col, 0, L.lightReach, 2); l.castShadow = false; l.position.set(0, -500, 0); l.name = 'street lamp light ' + i;
    group.add(l); lights.push(l);
  }
  let pick = 0, near = [];
  return {
    group, spots,
    stats: { lamps: n, lights: lights.length },
    update(dt, at, dark = 0) {
      const d = Math.max(0, Math.min(1, dark));
      poolMat.opacity = L.poolDay + (L.poolDark - L.poolDay) * d;
      glowMat.opacity = L.glowDay + (L.glowDark - L.glowDay) * d;
      if (!lights.length || !at) return;
      // the nearest lamps, re-picked twice a second (a sort of a few hundred numbers)
      pick -= dt;
      if (pick <= 0) {
        pick = 0.5;
        near = spots.map(p => [p, (p.x - at.x) ** 2 + (p.z - at.z) ** 2]).filter(e => e[1] < 60 * 60).sort((a, b) => a[1] - b[1]).slice(0, lights.length).map(e => e[0]);
      }
      lights.forEach((l, i) => {
        const p = near[i];
        if (!p || d < 0.02) { l.intensity = 0; return; }
        l.position.set(p.x, p.y + L.head - 0.1, p.z);
        l.intensity = L.lightIntensity * d * (0.96 + 0.04 * Math.sin(performance.now() / 140 + i * 2.1));
      });
    },
    dispose() { scene.remove(group); poolGeo.dispose(); poolMat.dispose(); poolTex.dispose(); glowGeo.dispose(); glowMat.dispose(); glowTex.dispose(); },
  };
}
