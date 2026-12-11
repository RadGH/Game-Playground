// Realm Kit — the sky, the sun and the air for a time of day. One set of numbers ("env") lights the ground shader,
// the sky dome, the Tree Kit / Water Kit materials (through the scene's own lights and fog), so they all agree.
//
//   const sky = createSky({ THREE, scene })
//   sky.setTime(hours 0..24, { haze })   → sky.env (uSunDir, uSunCol, uSkyCol, uGroundCol, uHazeCol, uHazeSun, uHazeDensity, uHazeFall)
//   sky.update(camera)                    every frame (the dome follows the camera)
//   sky.sun (DirectionalLight), sky.hemi (HemisphereLight)
import { AIR_GLSL } from './groundmat.js';

const VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
  #include <logdepthbuf_vertex>
}`;
const FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR_GLSL}
uniform vec3 uZenith; uniform vec3 uHorizon; uniform float uSunSize;
varying vec3 vDir;
void main() {
  #include <logdepthbuf_fragment>
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uZenith, pow(up, 0.45));
  // the horizon band is the haze colour, so the far ground melts into the sky
  col = mix(col, hazeColour(d), exp(-max(d.y, 0.0) * 9.0));
  float s = dot(d, uSunDir);
  col += uSunCol * 0.07 * pow(max(s, 0.0), 24.0) + uHazeSun * 0.3 * pow(max(s, 0.0), 5.0);
  col += uSunCol * smoothstep(1.0 - uSunSize, 1.0 - uSunSize * 0.6, s) * 3.0;
  if (d.y < 0.0) col = mix(col, uHazeCol * 0.9, smoothstep(0.0, -0.25, d.y));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// key colours through the day: [hour, zenith, horizon, sun colour × strength, haze]
const KEYS = [
  [0, [0.01, 0.015, 0.035], [0.03, 0.04, 0.07], [0.15, 0.18, 0.3], [0.04, 0.05, 0.08]],
  [5.2, [0.05, 0.06, 0.12], [0.35, 0.22, 0.2], [0.9, 0.45, 0.25], [0.32, 0.26, 0.28]],
  [7, [0.16, 0.3, 0.55], [0.75, 0.6, 0.5], [2.6, 1.9, 1.3], [0.62, 0.6, 0.6]],
  [12, [0.17, 0.36, 0.72], [0.62, 0.74, 0.88], [3.3, 3.1, 2.8], [0.6, 0.7, 0.84]],
  [17, [0.16, 0.32, 0.62], [0.74, 0.66, 0.6], [2.9, 2.3, 1.6], [0.66, 0.65, 0.66]],
  [19, [0.08, 0.1, 0.22], [0.7, 0.36, 0.22], [1.6, 0.7, 0.3], [0.5, 0.35, 0.3]],
  [20.5, [0.02, 0.025, 0.06], [0.12, 0.1, 0.14], [0.2, 0.2, 0.35], [0.08, 0.08, 0.12]],
  [24, [0.01, 0.015, 0.035], [0.03, 0.04, 0.07], [0.15, 0.18, 0.3], [0.04, 0.05, 0.08]],
];

export function createSky({ THREE, scene }) {
  const env = {
    uSunDir: new THREE.Vector3(), uSunCol: new THREE.Color(), uSkyCol: new THREE.Color(), uGroundCol: new THREE.Color(),
    uHazeCol: new THREE.Color(), uHazeSun: new THREE.Color(), uHazeDensity: 0.00009, uHazeFall: 1 / 1400,
    uZenith: new THREE.Color(), uHorizon: new THREE.Color(),     // W2: the dome's own colours (water reflects the real sky)
  };
  const uniforms = {
    uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunSize: { value: 0.0009 },
    uCamPos: { value: new THREE.Vector3() },
    uSunDir: { value: env.uSunDir }, uSunCol: { value: env.uSunCol }, uSkyCol: { value: env.uSkyCol }, uGroundCol: { value: env.uGroundCol },
    uHazeCol: { value: env.uHazeCol }, uHazeSun: { value: env.uHazeSun }, uHazeDensity: { value: 0 }, uHazeFall: { value: 0 },
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms, side: THREE.BackSide, depthWrite: false, depthTest: false }));
  dome.frustumCulled = false; dome.renderOrder = -10; dome.name = 'sky';
  scene.add(dome);
  const sun = new THREE.DirectionalLight(0xffffff, 1); sun.name = 'sun';
  const hemi = new THREE.HemisphereLight(0x99bbff, 0x665544, 1); hemi.name = 'sky light';
  scene.add(sun, sun.target, hemi);
  scene.fog = new THREE.FogExp2(0xaabbcc, 0.00005);

  function setTime(hours, { haze = 1 } = {}) {
    const h = ((hours % 24) + 24) % 24;
    let k = 0; while (k < KEYS.length - 2 && KEYS[k + 1][0] <= h) k++;
    const A = KEYS[k], B = KEYS[k + 1], t = (h - A[0]) / (B[0] - A[0]);
    const zen = mix3(A[1], B[1], t), hor = mix3(A[2], B[2], t), sc = mix3(A[3], B[3], t), hz = mix3(A[4], B[4], t);
    // the sun's path: rises in the east (+x), highest to the south (+z), sets in the west
    const ang = ((h - 6) / 12) * Math.PI;
    const el = Math.sin(ang) * 1.05, az = Math.cos(ang);
    env.uSunDir.set(az * 0.9, Math.max(el, -0.2), 0.42).normalize();
    const day = Math.max(0, Math.min(1, (el + 0.12) / 0.3));
    env.uSunCol.setRGB(...sc).multiplyScalar((day * 0.95 + 0.05) * 0.55);
    env.uSkyCol.setRGB(zen[0] * 1.25 + hor[0] * 0.3, zen[1] * 1.25 + hor[1] * 0.3, zen[2] * 1.25 + hor[2] * 0.3);
    env.uGroundCol.setRGB(0.18 * day + 0.02, 0.16 * day + 0.02, 0.12 * day + 0.03);
    env.uHazeCol.setRGB(...hz);
    env.uHazeSun.setRGB(sc[0] * 0.12, sc[1] * 0.09, sc[2] * 0.06).multiplyScalar(day);
    env.uHazeDensity = 0.000045 * haze; env.uHazeFall = 1 / 1500;
    uniforms.uZenith.value.setRGB(...zen); uniforms.uHorizon.value.setRGB(...hor); env.uZenith.setRGB(...zen); env.uHorizon.setRGB(...hor);
    uniforms.uHazeDensity.value = env.uHazeDensity; uniforms.uHazeFall.value = env.uHazeFall;
    // the scene's lights for everything drawn with three.js materials (trees, water, the traveller)
    sun.color.copy(env.uSunCol); sun.intensity = 1;
    hemi.color.copy(env.uSkyCol); hemi.groundColor.copy(env.uGroundCol); hemi.intensity = 1;
    scene.fog.color.copy(env.uHazeCol); scene.fog.density = env.uHazeDensity * 0.9;
    return env;
  }
  return {
    env, setTime, sun, hemi, dome,
    update(camera) {
      dome.position.copy(camera.position); uniforms.uCamPos.value.copy(camera.position);
      sun.position.copy(camera.position).addScaledVector(env.uSunDir, 500); sun.target.position.copy(camera.position);
    },
  };
}
