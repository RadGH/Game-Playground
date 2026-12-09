// Deepmark — the top-down camera (fixed high angle, Splat Town's feel with normal 3D models) and the see-through walls.
// The camera never turns: W is always up the screen (game-standards §1). It follows the DRAWN hero (lessons 51) with
// 1 - exp(-k dt) (lessons H3 c), moved after everything else in the frame. It leans a little toward the cursor.
//
//   const cam = createTopCamera(view, { tuning, phone, outdoor })   outdoor: x camOutdoor further back (town, fields)
//   cam.update(dt, hero {x,y,z}, lead {x,z} | null)   cam.snap(hero)
//   cam.screenDirs() → { up: {x,z}, right: {x,z} }    world directions of screen up / right (move input turns by these)
//   cam.groundAt(px, py, yAt) → {x,y,z} | null        the floor under a screen point (yAt(x, z) = the walked height)
//   cam.project(x, y, z) → {x, y, on}                 a world point on the screen (CSS px)
//   cam.state → { x, z, yaw, pitch, distance }        (window.deepmark.cam, for the smoothness check)
//   cam.span() → metres of floor seen side to side at the hero
// Portrait screens (owner 2026-12-06, iPhone: "I was killed by something either off screen or invisible"): the 34° lens
// on a 390 px wide portrait screen saw under 6 m side to side. A screen taller than wide is fitted by WIDTH: the camera
// steps back to camPortraitDistance and the lens widens until camPortraitWidth metres fit across at the hero.
// Landscape screens keep camDistance / camFov exactly.
// See-through walls (owner brief: "roofs/walls/trees between camera and hero fade"): seeThrough(root) patches every
// material under root once: fragments above the hero's feet, between the hero and the camera and inside `fadeRadius`
// of that line are dithered away (a soft round window, no sorting, no transparency). One shared uniform set; the
// program cache key carries the patch, so a patched and an unpatched copy never share a program.
import * as THREE from 'three';

const DEG = Math.PI / 180;

export function createTopCamera(view, { tuning, phone = false, outdoor = false }) {
  const T = k => tuning?.[k]?.value ?? tuning?.[k];
  const camera = view.camera;
  const portrait = () => camera.aspect > 0 && camera.aspect < 1;
  // outdoors (Millbridge, the Mill Fields) the camera stands further back (lead 2026-12-06: the town felt cramped); cellars keep theirs
  const baseDistance = () => T(phone ? 'camDistancePhone' : 'camDistance') * (outdoor ? T('camOutdoor') ?? 1 : 1);
  const portraitDistance = () => T('camPortraitDistance') * (outdoor ? T('camOutdoor') ?? 1 : 1);
  const distanceOf = () => (portrait() ? Math.max(portraitDistance(), baseDistance()) : baseDistance());
  const state = { x: 0, z: 0, y: 0, yaw: T('camYaw') * DEG, pitch: T('camPitch') * DEG, distance: distanceOf(), lx: 0, lz: 0 };
  /** The lens: camFov, or on a portrait screen wide enough that camPortraitWidth metres fit across at the hero. */
  function fovOf() {
    const base = T('camFov');
    if (!portrait()) return base;
    const d = distanceOf(), want = T('camPortraitWidth') * (outdoor ? T('camOutdoor') ?? 1 : 1) / 2;
    if (Math.tan(base * DEG / 2) * camera.aspect * d >= want) return base;
    return Math.min(72, 2 * Math.atan(want / d / camera.aspect) / DEG);
  }
  // the view's own resize sets its lens for the third-person game: keep ours
  const fit = () => { camera.fov = fovOf(); camera.near = 1; camera.far = 200; camera.updateProjectionMatrix(); state.distance = distanceOf(); };
  const baseResize = view.resize.bind(view);
  view.resize = () => { baseResize(); fit(); };
  fit();
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), v = new THREE.Vector3();

  function place() {
    state.yaw = T('camYaw') * DEG; state.pitch = T('camPitch') * DEG; state.distance = distanceOf();
    const f = fovOf(); if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
    const cx = state.x + state.lx, cz = state.z + state.lz;
    const h = Math.cos(state.pitch) * state.distance;
    camera.position.set(cx + Math.sin(state.yaw) * h, state.y + Math.sin(state.pitch) * state.distance, cz + Math.cos(state.yaw) * h);
    camera.lookAt(cx, state.y + 0.9, cz);
    camera.updateMatrixWorld();
  }
  return {
    state, camera,
    snap(p) { state.x = p.x; state.z = p.z; state.y = p.y; state.lx = state.lz = 0; place(); },
    update(dt, p, lead = null) {
      const k = 1 - Math.exp(-T('camFollow') * dt);
      state.x += (p.x - state.x) * k; state.z += (p.z - state.z) * k; state.y += (p.y - state.y) * k;
      // a small lean toward where the player points (never more than camLead metres)
      let tx = 0, tz = 0;
      if (lead) { const dx = lead.x - p.x, dz = lead.z - p.z, l = Math.hypot(dx, dz); if (l > 0.5) { const m = Math.min(T('camLead'), l * 0.12); tx = dx / l * m; tz = dz / l * m; } }
      const k2 = 1 - Math.exp(-3 * dt);
      state.lx += (tx - state.lx) * k2; state.lz += (tz - state.lz) * k2;
      place();
    },
    span() { return 2 * Math.tan(camera.fov * DEG / 2) * camera.aspect * state.distance; },
    screenDirs() {
      const y = T('camYaw') * DEG;
      return { up: { x: -Math.sin(y), z: -Math.cos(y) }, right: { x: Math.cos(y), z: -Math.sin(y) } };
    },
    groundAt(px, py, yAt) {
      const r = view.renderer.domElement.getBoundingClientRect();
      ndc.set(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      let y = state.y, out = null;
      for (let i = 0; i < 3; i++) {                   // the floor's height where the ray lands, twice more for ramps
        plane.constant = -y;
        if (!ray.ray.intersectPlane(plane, hit)) return out;
        out = { x: hit.x, y, z: hit.z };
        const ny = yAt ? yAt(hit.x, hit.z) : y;
        if (!Number.isFinite(ny) || Math.abs(ny - y) < 0.05) break;
        y = ny;
      }
      return out;
    },
    project(x, y, z) {
      v.set(x, y, z).project(camera);
      return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, on: v.z < 1 && v.z > -1 };
    },
  };
}

// ---------------------------------------------------------------- see-through walls
// canopy window (round D4, Rookwood: a wood seen from above is a roof of leaves): leaves higher than 2.4 m (anything else
// higher than uCanH) over the hero's feet are dithered away inside an ellipse on the SCREEN round the hero (uScr: hero NDC x, y;
// uCanR: the ellipse's half-width as a share of the screen, 0 = off) — the leaves still frame the edges of the picture
export const SEE = { uHero: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uR: { value: 3 }, uCanH: { value: 6 }, uCanR: { value: 0 }, uScr: { value: new THREE.Vector2() }, uViewInv: { value: new THREE.Matrix4() }, uFwd: { value: new THREE.Vector3(0, 0, -1) }, uHeroDepth: { value: 0 }, uBand: { value: 6 }, uViewProj: { value: new THREE.Matrix4() },
  // a ruin's cutaway (round D7, the Broken Keep: its walls and keep stood 6-10 m tall round the hero and the round window
  // left speckled stumps): inside the zone (uCutZone: x, z, radius; radius 0 = off) everything higher than uCutH over the
  // hero's feet is left out within uCutR of the hero, the cut rising uCutRise metres a metre beyond (low walls round you,
  // the keep standing tall further off) — clean, no dither, like the cellars' low walls
  uCutZone: { value: new THREE.Vector3(0, 0, 0) }, uCutH: { value: 3 }, uCutR: { value: 12 }, uCutRise: { value: 1.2 } };
const patched = new WeakSet();
export function seeThrough(root) {
  let n = 0;
  root.traverse(o => {
    if (!o.isMesh || !o.material || o.userData?.dmNoSee) return;   // (the ground itself never thins: Millbridge's stream banks)
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (patched.has(m) || m.isShaderMaterial || m.transparent || m.blending === THREE.AdditiveBlending) continue;
      patched.add(m); n++;
      const leaf = m.alphaTest > 0;                  // leaves (Tree Kit cut-outs): the canopy cut starts lower than for bark and stone
      const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m);
      m.onBeforeCompile = (s, r) => {
        prev?.call(m, s, r);
        Object.assign(s.uniforms, { dmHero: SEE.uHero, dmCam: SEE.uCam, dmR: SEE.uR, dmCanH: SEE.uCanH, dmCanR: SEE.uCanR, dmScr: SEE.uScr, dmViewInv: SEE.uViewInv, dmFwd: SEE.uFwd, dmHeroDepth: SEE.uHeroDepth, dmBand: SEE.uBand, dmViewProj: SEE.uViewProj, dmCutZone: SEE.uCutZone, dmCutH: SEE.uCutH, dmCutR: SEE.uCutR, dmCutRise: SEE.uCutRise });
        // the world position from the view-space one at the end of the vertex step: right for materials whose own patch
        // replaces three's projection too (Tree Kit's leaf tufts are billboards built in view space — round D4, Rookwood);
        // vDmTree: where the instance stands (a tree's base for Tree Kit's instanced parts) — a crown is kept or cut WHOLE
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDmW; varying vec4 vDmClip; varying vec3 vDmTree; uniform mat4 dmViewInv;')
          .replace('#include <fog_vertex>', `#include <fog_vertex>
  vDmW = (dmViewInv * vec4(mvPosition.xyz, 1.0)).xyz; vDmClip = gl_Position;
  #ifdef USE_INSTANCING
    vDmTree = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  #else
    vDmTree = vDmW;
  #endif`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDmW; varying vec4 vDmClip; varying vec3 vDmTree; uniform vec2 dmScr; uniform vec3 dmHero; uniform vec3 dmCam; uniform float dmR; uniform float dmCanH; uniform float dmCanR; uniform vec3 dmFwd; uniform float dmHeroDepth; uniform float dmBand; uniform mat4 dmViewProj; uniform vec3 dmCutZone; uniform float dmCutH; uniform float dmCutR; uniform float dmCutRise;')
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  bool dmInCut = dmCutZone.z > 0.0 && length(vDmW.xz - dmCutZone.xy) < dmCutZone.z;
  if (dmInCut) {
    float dh = length(vDmW.xz - dmHero.xz);
    if (vDmW.y > dmHero.y + dmCutH + max(0.0, dh - dmCutR) * dmCutRise) discard;
    // a cut wall is open at the top: its inside faces would show as black slabs, so inside the zone only front faces draw
    // (closed shapes hide their back faces anyway; the ground shows through where the wall was cut)
    if (!gl_FrontFacing) discard;
  }
  { vec3 toC = dmCam - dmHero; vec3 p = vDmW - dmHero; float t = dot(p, toC) / max(dot(toC, toC), 1e-3);
    // (#285: a hero at a stone bridge's foot saw a hole cut through the humped deck in front, water showing through)
    // ground you walk on is never cut: a face turned up (a deck, a step, a floor) less than 0.9 m over the feet stays
    vec3 dmN = cross(dFdx(vDmW), dFdy(vDmW));
    bool dmFloor = abs(dmN.y) > 0.75 * length(dmN) && vDmW.y < dmHero.y + 0.9;
    if (t > 0.015 && vDmW.y > dmHero.y + 0.35 && !dmFloor && !dmInCut) {     // (inside a ruin's cut the low walls need no window)
      float d = length(p - toC * t);
      float k = 1.0 - smoothstep(dmR * 0.7, dmR, d);
      float n = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
      if (k > n * 0.96 + 0.02) discard;
    }
    if (dmCanR > 0.0 && vDmW.y > dmHero.y + (${leaf ? "min(dmCanH, 2.4)" : "dmCanH"})) {
      // (lead review D4: no giant leaves in the player's face, no dither speckle) a crown is cut WHOLE and cleanly when its
      // tree stands nearer the camera than the hero's depth (+ dmBand), or its base sits inside the oval round the hero on
      // the screen; the crowns beyond frame the picture as canopy tops seen from above
      float depth = dot(vDmTree - dmCam, dmFwd);
      vec4 tc = dmViewProj * vec4(vDmTree, 1.0);
      vec2 q = (tc.xy / max(tc.w, 1e-3) - dmScr) / vec2(dmCanR, dmCanR * 1.15);
      if (depth < dmHeroDepth + dmBand || length(q) < 1.0) discard;
    } }`);
      };
      m.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|dmSee${leaf ? 'L' : ''}`;
      m.needsUpdate = true;
    }
  });
  return n;
}
