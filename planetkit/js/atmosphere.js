// Planet Kit — the air: a small table of how much sunlight survives to each height and sun angle (worked out once on
// the CPU), and the uniforms every air-aware shader shares. Single scattering + a soft fill for the rest, tuned by eye
// (painterly-real, not a physics lab): blue day sky, orange-pink sunsets, a thin blue rim seen from orbit.
import * as THREE from 'three';

export function transmittanceTable(body, W = 256, H = 64) {
  const A = body.atmosphere, R = body.radius, top = R + A.top;
  const data = new Uint16Array(W * H * 4);
  const ext = h => {
    const rR = Math.exp(-h / A.rayleighHeight), rM = Math.exp(-h / A.mieHeight);
    const oz = rR * 0.6 + Math.exp(-Math.abs(h - 25000) / 9000) * 0.4;
    return [A.rayleigh[0] * rR + A.mie * 1.11 * rM + A.ozone[0] * oz, A.rayleigh[1] * rR + A.mie * 1.11 * rM + A.ozone[1] * oz, A.rayleigh[2] * rR + A.mie * 1.11 * rM + A.ozone[2] * oz];
  };
  const STEPS = 80;
  for (let y = 0; y < H; y++) {
    const h = (y / (H - 1)) ** 2 * A.top, r = R + h;
    for (let x = 0; x < W; x++) {
      const s = (x / (W - 1)) * 2 - 1, mu = Math.sign(s) * s * s;
      const L = -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + top * top));
      const od = [0, 0, 0], ds = L / STEPS;
      for (let k = 0; k < STEPS; k++) {
        const t = (k + 0.5) * ds;
        const px = Math.sqrt(1 - mu * mu) * t, pz = r + mu * t;
        const e = ext(Math.max(0, Math.hypot(px, pz) - R));
        od[0] += e[0] * ds; od[1] += e[1] * ds; od[2] += e[2] * ds;
      }
      // the planet's own shadow: the sun below this spot's horizon (soft, the sun is a disc)
      const muH = -Math.sqrt(Math.max(0, 1 - (R / r) ** 2));
      const t = Math.min(1, Math.max(0, (mu - (muH - 0.012)) / 0.02)), shade = t * t * (3 - 2 * t);
      const i = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) data[i + c] = THREE.DataUtils.toHalfFloat(Math.exp(-od[c]) * shade);
      data[i + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** The uniforms every air-aware shader shares (one set of objects: change once, every material sees it). */
export function atmoUniforms(body) {
  const A = body.atmosphere, R = body.radius;
  return {
    uTrans: { value: transmittanceTable(body) },
    uCamP: { value: new THREE.Vector3() },
    uSun: { value: new THREE.Vector3(1, 0, 0) },
    uSunI: { value: A.sun },
    uR: { value: R }, uTop: { value: R + A.top },
    uHR: { value: A.rayleighHeight }, uHM: { value: A.mieHeight },
    uMieG: { value: A.mieG }, uBetaM: { value: A.mie }, uAmb: { value: A.ambient },
    uBetaR: { value: new THREE.Vector3(...A.rayleigh) }, uBetaO: { value: new THREE.Vector3(...A.ozone) },
    uCtop: { value: 0 }, uCgnd: { value: 0 },
    // (M6) the moon, for the night sky and moonlit cloud edges: its direction from the camera and its light (0 new … 1 full)
    uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonL: { value: 0 },
  };
}

/** Per frame: the camera (metres from the planet's centre, full precision) and the sun direction. */
export function updateAtmo(u, cam, sun) {
  const R = u.uR.value, top = u.uTop.value;
  const cr = Math.hypot(cam[0], cam[1], cam[2]);
  u.uCamP.value.set(cam[0], cam[1], cam[2]);
  u.uSun.value.copy(sun);
  u.uCtop.value = (cr - top) * (cr + top);
  u.uCgnd.value = (cr - R) * (cr + R);
}
