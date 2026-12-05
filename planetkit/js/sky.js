// Planet Kit — the sky pass (air, sun), the stars and the two cloud shells.
// Draw order: stars → moon → ground → sky (only where the ground left the far plane: adds the air's glow and dims the
// stars and moon behind it) → clouds.
import * as THREE from 'three';
import { SKY_VS, SKY_FS, CLOUD_VS, CLOUD_FS, CLOUD_COMP_VS, CLOUD_COMP_FS, STAR_VS, STAR_FS } from './shaders.js';
import { makeRng } from './noise.js';
import { faceDir } from './sphere.js';

export function createSky({ atmo, tier, half = false }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  const uniforms = { ...atmo, uInvProj: { value: new THREE.Matrix4() }, uCamRot: { value: new THREE.Matrix3() }, uMoon: { value: new THREE.Vector4(0, 0, 1e12, 1) }, uSunSize: { value: 0.0105 } };
  const mat = new THREE.ShaderMaterial({
    vertexShader: SKY_VS, fragmentShader: SKY_FS,
    defines: { ATMO_STEPS: tier.skySteps, ATMO_STEP_LEN: '1.0' },
    uniforms,
    // drawn with the solid things, AFTER the ground (renderOrder 5) on the far plane: only the pixels the ground left
    // empty pay for the air (on the ground that is most of the work saved); it blends over the stars and the moon
    depthTest: true, depthFunc: THREE.LessEqualDepth, depthWrite: false, transparent: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendEquation: THREE.AddEquation,
  });
  // half resolution (M3.5): the air is worked out on a picture half as wide and high (a quarter of the pixels) before
  // the frame, and the far-plane pass only looks it up — the sky is smooth, so nobody sees the difference
  let rt = null, rtScene = null, rtCam = null, comp = null;
  if (half) {
    const rmat = new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, defines: { ATMO_STEPS: tier.skySteps, ATMO_STEP_LEN: '1.0' }, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    rtScene = new THREE.Scene(); rtCam = new THREE.Camera();
    const rm = new THREE.Mesh(g, rmat); rm.frustumCulled = false; rtScene.add(rm);
    comp = new THREE.ShaderMaterial({
      uniforms: { uSky: { value: rt.texture }, uPix: { value: new THREE.Vector2(1, 1) } },
      vertexShader: 'void main() { vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0); gl_Position = vec4(p, 1.0, 1.0); }',
      fragmentShader: /* glsl */`
uniform sampler2D uSky; uniform vec2 uPix;
void main() {
  gl_FragColor = texture2D(uSky, gl_FragCoord.xy * uPix);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      depthTest: true, depthFunc: THREE.LessEqualDepth, depthWrite: false, transparent: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendEquation: THREE.AddEquation,
    });
  }
  const mesh = new THREE.Mesh(g, half ? comp : mat);
  mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.name = 'sky';
  return {
    mesh, material: mat,
    update(camera, moonRel, moonR) {
      mat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      mat.uniforms.uCamRot.value.setFromMatrix4(camera.matrixWorld);
      mat.uniforms.uMoon.value.set(moonRel[0], moonRel[1], moonRel[2], moonR);
      // (M6) the moon's direction and how much of it is lit (full when it stands opposite the sun)
      const ml = Math.hypot(moonRel[0], moonRel[1], moonRel[2]) || 1, U = mat.uniforms;
      if (U.uMoonDir) { U.uMoonDir.value.set(moonRel[0] / ml, moonRel[1] / ml, moonRel[2] / ml); U.uMoonL.value = 0.5 * (1 - U.uMoonDir.value.dot(U.uSun.value)); }
    },
    /** Before the frame: the half-size sky picture (nothing to do at full size). */
    prepare(renderer) {
      if (!half || !mesh.visible) return;
      const sz = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(1, Math.ceil(sz.x / 2)), h = Math.max(1, Math.ceil(sz.y / 2));
      if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      comp.uniforms.uPix.value.set(1 / sz.x, 1 / sz.y);
      const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(rtScene, rtCam); renderer.setRenderTarget(prev);
    },
  };
}

/** Stars: a fixed sphere of points (never moves with the camera: they are infinitely far). A faint band of many
 *  small stars makes a galaxy's disc across the sky. */
export function createStars({ count, seed = 11 }) {
  const rnd = makeRng(seed);
  const band = Math.round(count * 0.55), total = count + band;
  const pos = new Float32Array(total * 3), size = new Float32Array(total), tint = new Float32Array(total * 3);
  const D = 3.0e7;
  // the galaxy's plane: tilted against the planet's axis
  const bn = new THREE.Vector3(0.35, 0.8, 0.48).normalize(), b1 = new THREE.Vector3(1, 0, 0).cross(bn).normalize(), b2 = bn.clone().cross(b1);
  for (let i = 0; i < total; i++) {
    let v;
    if (i < count) {
      do { v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); } while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
    } else {
      const a = rnd() * Math.PI * 2, off = (rnd() + rnd() + rnd() - 1.5) * 0.12;
      v = b1.clone().multiplyScalar(Math.cos(a)).add(b2.clone().multiplyScalar(Math.sin(a))).add(bn.clone().multiplyScalar(off));
    }
    v.normalize().multiplyScalar(D);
    pos.set([v.x, v.y, v.z], i * 3);
    const m = rnd();
    const bright = i < count ? 0.25 + Math.pow(m, 7) * 4.5 : 0.08 + m * 0.18;
    size[i] = i < count ? 1.1 + Math.pow(m, 6) * 2.6 : 1.0;
    const t = rnd();                                        // star colour: blue-white … orange
    const c = t < 0.15 ? [0.75, 0.85, 1.25] : t < 0.7 ? [1, 1, 1] : t < 0.9 ? [1.15, 1.0, 0.8] : [1.25, 0.85, 0.6];
    tint.set([c[0] * bright, c[1] * bright, c[2] * bright], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  g.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  // with the solid things too (renderOrder −30: first), so the sky pass after them dims them by day
  const mat = new THREE.ShaderMaterial({ vertexShader: STAR_VS, fragmentShader: STAR_FS, uniforms: { uPx: { value: 1 } }, depthWrite: false, transparent: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false; pts.renderOrder = -30; pts.name = 'stars';
  return pts;
}

/** A cube-sphere shell of radius r (planet-centred positions; the mesh is moved to the camera each frame). */
function shellGeometry(r, n) {
  const pos = [], idx = [], d = [0, 0, 0];
  for (let f = 0; f < 6; f++) {
    const base = pos.length / 3;
    for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) { faceDir(f, -1 + 2 * a / n, -1 + 2 * b / n, d); pos.push(d[0] * r, d[1] * r, d[2] * r); }
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const i = base + b * (n + 1) + a;
      idx.push(i, i + 1, i + n + 2, i, i + n + 2, i + n + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r * 1.01);
  return g;
}

/**
 * The cloud shells. half (M6, default on): each shell is painted into its own half-size picture (a quarter of the
 * pixels pay for the noise) just before it is due in the frame, and a full-screen pass lays it back on the frame with
 * the shell's own depth worked out per pixel (the view ray met with the shell's sphere), so whatever stands in front
 * of a cloud — a mountain, a tree, the ship — still hides it pixel-sharp. half: false (or ?halfclouds=0) = the shells drawn straight in.
 */
export function createClouds({ atmo, tier, body, half = typeof location === 'undefined' || new URLSearchParams(location.search).get('halfclouds') !== '0' }) {
  const C = body.clouds, R = body.radius;
  const group = new THREE.Group(); group.name = 'clouds';
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  const _sz = new THREE.Vector2(), _cc = new THREE.Color();
  const shells = [], far = [];
  const minGrid = typeof location !== 'undefined' && new URLSearchParams(location.search).has('cloudGrid') ? 0 : 64;   // (?cloudGrid=N sets it exactly)
  const layers = C.layers.slice(0, tier.cloudLayers ?? 2).map((h, k) => {
    const mat = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VS, fragmentShader: CLOUD_FS,
      defines: { ATMO_STEPS: Math.max(3, tier.airSteps - 2), ATMO_STEP_LEN: '6000.0', CLOUD_OCT: tier.cloudOct, ...(half ? { CLOUD_PREMUL: 1 } : {}) },
      uniforms: { ...atmo, uShellR: { value: R + h }, uCover: { value: k === 0 ? C.cover : C.cover - 0.12 }, uTime: { value: 0 }, uSeed: { value: k * 7.31 + 1.7 }, uSunLight: { value: 6.0 }, uAmbL: { value: 0.55 }, uThick: { value: k === 0 ? 0.92 : 0.7 }, uCs: { value: 0 }, uSide: { value: 2 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      // premultiplied "over" in the half-size picture (a ray can meet a shell twice from above: both count)
      ...(half ? { depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } : {}),
    });
    mat.extensions = { derivatives: true };
    const grid = minGrid ? Math.max(tier.cloudGrid, minGrid) : tier.cloudGrid;
    // (M6) a little larger than the sphere, so its flat triangles never sag inside it (a sagging shell showed as steps
    // along the deck's far edge when flying just above it): the shader finds the true sphere per pixel. At least 64
    // cells a face, so the mesh stands at most ~150 m off the sphere
    const m = new THREE.Mesh(shellGeometry((R + h) / Math.cos(Math.SQRT2 / grid), grid), mat);
    m.renderOrder = 10 + (1 - k); m.name = `cloud-${k}`;
    shells.push(m);
    if (!half) { group.add(m); return m; }
    // ---- half size: the shell lives in its own little scene, drawn into half-size pictures by the composites'
    // onBeforeRender. From above a shell a ray can meet it twice — its near side and, past the planet's edge, its far
    // side — so there are two pictures, each laid back with its own depth (the far one never over the planet's disc):
    // one picture for both would paint far-side clouds onto the ground in half-size steps along the horizon
    const mkRt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const rtN = mkRt(), rtF = mkRt();
    const sc = new THREE.Scene(); sc.add(m); m.frustumCulled = false;
    const mkComp = (rt, far) => new THREE.ShaderMaterial({
      vertexShader: CLOUD_COMP_VS, fragmentShader: CLOUD_COMP_FS,
      uniforms: { uClouds: { value: rt.texture }, uPix: { value: new THREE.Vector2(1, 1) }, uCamP: atmo.uCamP, uCgnd: atmo.uCgnd, uCs: { value: 0 }, uFar: { value: far ? 1 : 0 }, uInvProj: { value: new THREE.Matrix4() }, uCamRot: { value: new THREE.Matrix3() } },
      transparent: true, depthTest: true, depthWrite: false, depthFunc: THREE.LessEqualDepth,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    const cm = new THREE.Mesh(tri, mkComp(rtN, false)); cm.frustumCulled = false; cm.renderOrder = m.renderOrder; cm.name = `cloud-${k} (half size)`;
    const cf = new THREE.Mesh(tri, mkComp(rtF, true)); cf.frustumCulled = false; cf.renderOrder = m.renderOrder - 0.5; cf.name = `cloud-${k} far side (half size)`; cf.visible = false;
    cm.userData.shellR = R + h; far.push(cf);   // (not in userData: page.js clones the layers, and a clone copies userData as JSON)
    const draw = (renderer, camera, rt, side) => { m.material.uniforms.uSide.value = side; renderer.setRenderTarget(rt); renderer.render(sc, camera); };
    const prepare = (renderer, camera) => {
      renderer.getDrawingBufferSize(_sz);
      const w = Math.max(1, Math.ceil(_sz.x / 2)), hh = Math.max(1, Math.ceil(_sz.y / 2));
      for (const rt of cf.visible ? [rtN, rtF] : [rtN]) if (rt.width !== w || rt.height !== hh) rt.setSize(w, hh);
      for (const c of [cm, cf]) { const u = c.material.uniforms; u.uPix.value.set(1 / _sz.x, 1 / _sz.y); u.uInvProj.value.copy(camera.projectionMatrixInverse); u.uCamRot.value.setFromMatrix4(camera.matrixWorld); }
      // a frame inside the frame (as three's Reflector does): keep the frame's counters and shadow maps as they are
      const prev = renderer.getRenderTarget(), auto = renderer.info.autoReset, sh = renderer.shadowMap.autoUpdate, ac = renderer.autoClear;
      const ca = renderer.getClearAlpha(); renderer.getClearColor(_cc);
      renderer.info.autoReset = false; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0x000000, 0); renderer.autoClear = true;
      draw(renderer, camera, rtN, cf.visible ? 0 : 2);
      if (cf.visible) draw(renderer, camera, rtF, 1);
      m.material.uniforms.uSide.value = 2;
      renderer.setRenderTarget(prev); renderer.setClearColor(_cc, ca); renderer.autoClear = ac;
      renderer.info.autoReset = auto; renderer.shadowMap.autoUpdate = sh;
    };
    // the far composite draws first (renderOrder − 0.5) when it is shown: it makes both pictures; else the near one does
    cf.onBeforeRender = (renderer, _s, camera) => prepare(renderer, camera);
    cm.onBeforeRender = (renderer, _s, camera) => { if (!cf.visible) prepare(renderer, camera); };
    group.add(cf, cm);
    return cm;
  });
  return {
    group, layers, shells, half,
    update(camP, t, cover) {
      const cr2 = camP[0] * camP[0] + camP[1] * camP[1] + camP[2] * camP[2], cr = Math.sqrt(cr2);
      for (let k = 0; k < shells.length; k++) {
        const m = shells[k];
        m.position.set(-camP[0], -camP[1], -camP[2]);
        m.material.uniforms.uTime.value = t * body.clouds.drift;
        if (cover != null) m.material.uniforms.uCover.value = cover - (k === 1 ? 0.12 : 0);
        const Rs = R + C.layers[k]; m.material.uniforms.uCs.value = (cr - Rs) * (cr + Rs);
        if (half) { layers[k].material.uniforms.uCs.value = far[k].material.uniforms.uCs.value = (cr - Rs) * (cr + Rs); far[k].visible = cr > Rs; }
      }
      // the higher shell draws first when you are below both, the lower first when above (fewer sorting mistakes)
      const alt = Math.hypot(...camP) - R;
      if (layers[1]) { layers[0].renderOrder = alt > C.layers[1] ? 10 : 11; layers[1].renderOrder = alt > C.layers[1] ? 11 : 10; }
      if (half) layers.forEach((cm, k) => { far[k].renderOrder = cm.renderOrder - 0.5; });
    },
  };
}
