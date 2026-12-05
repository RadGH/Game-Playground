// Fellhost — the FAR tier: impostor cards. Each troop type's MID mesh (the same baked soldier) is rendered at load into
// an atlas: 8 view directions (rows) × the frames of idle / walk / run / attack / lying dead (columns), plus a second
// atlas with only the livery mask, so a side's colour still shows far away. Far soldiers are one InstancedMesh of
// upright cards per troop type that turn to the camera (around y only) and pick the cell for the angle they are
// seen from and the frame of what they are doing. Same dither as the mid tier, complementary, for the hand-over.
import * as THREE from 'three';
import { createMidTier, DITHER_GLSL } from './army-mid.js';

export const DIRS = 8;
// which frames of which clip become columns (frame counts are spread over each clip)
export const FAR_ANIMS = [['idle', 1], ['walk', 6], ['run', 6], ['attack', 4], ['die', 1]];

/** Render the impostor atlases for one baked troop type. */
export function bakeImpostors(renderer, vat, { cellW = 56, cellH = 96, light } = {}) {
  const cols = FAR_ANIMS.reduce((a, [, n]) => a + n, 0);
  const W = cols * cellW, H = DIRS * cellH;
  const time = { value: 0 };
  const mid = createMidTier(vat, 1, time);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x5a4a38, 1.6));
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.5); sun.position.set(2, 6, 4); scene.add(sun);
  if (light) light(scene);
  scene.add(mid.mesh);
  const h = Math.max(1.9, vat.height + 0.15), wide = h * cellW / cellH;
  const cam = new THREE.OrthographicCamera(-wide / 2, wide / 2, h, 0, 0.1, 50);
  const colour = new THREE.WebGLRenderTarget(W, H, { colorSpace: THREE.SRGBColorSpace });
  const mask = new THREE.WebGLRenderTarget(W, H);
  const white = new THREE.Color(1, 1, 1);
  const prev = { viewport: renderer.getViewport(new THREE.Vector4()), scissorBox: renderer.getScissor(new THREE.Vector4()), target: renderer.getRenderTarget(), clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), scissor: renderer.getScissorTest() };
  renderer.setClearColor(0x000000, 0);
  const columns = {};
  for (const [target, teamOnly] of [[colour, 0], [mask, 1]]) {
    mid.mesh.material.userData.vatUniforms.uTeamOnly.value = teamOnly;
    renderer.setRenderTarget(target); renderer.setScissorTest(false); renderer.clear();
    renderer.setScissorTest(true);
    let col = 0;
    for (const [name, n] of FAR_ANIMS) {
      const row = vat.clips[name] || vat.clips.idle;
      columns[name] = { start: col, frames: n, seconds: row.seconds, loop: row.loop };
      for (let f = 0; f < n; f++, col++) {
        // the frame: spread over a loop; the last frame of a one-shot (lying dead) when n = 1 and it does not loop
        const fr = row.loop ? (f / n) * row.frames : name === 'die' ? row.frames - 1 : Math.min(row.frames - 1, Math.round((f + 0.5) / n * (row.frames - 1)));
        time.value = fr / (row.fps || 15) + 0.0001;
        for (let d = 0; d < DIRS; d++) {
          const yaw = d / DIRS * Math.PI * 2;          // the soldier turned by yaw, seen from +z
          mid.begin(); mid.add(0, 0, 0, yaw, row, 0, white, 0, 1); mid.end();
          cam.position.set(0, h * 0.18, 20); cam.lookAt(0, h * 0.18, 0); cam.updateMatrixWorld();
          // cells are counted from the bottom of the render target; row d from the top of the atlas
          const x = col * cellW, y = H - (d + 1) * cellH;
          renderer.setViewport(x, y, cellW, cellH); renderer.setScissor(x, y, cellW, cellH);
          renderer.render(scene, cam);
        }
      }
    }
  }
  mid.mesh.material.userData.vatUniforms.uTeamOnly.value = 0;
  renderer.setScissorTest(prev.scissor); renderer.setRenderTarget(prev.target); renderer.setViewport(prev.viewport); renderer.setScissor(prev.scissorBox); renderer.setClearColor(prev.clear, prev.alpha);
  mid.dispose();
  // copy both atlases off the graphics card into plain data textures: a render target's picture is lost when a battle
  // disposes its scene, a data texture is simply uploaded again (so a baked troop type can serve the next battle)
  const copy = (rt, srgb) => {
    const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
    const t = new THREE.DataTexture(px, W, H, THREE.RGBAFormat); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    rt.dispose(); return { texture: t };
  };
  return { colour: copy(colour, true), mask: copy(mask, false), cols, cellW, cellH, width: W, height: H, worldW: wide, worldH: h, columns };
}

/** One troop type's far soldiers: upright cards that face the camera. */
export function createFarTier(imp, capacity, time) {
  const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0);
  const geo = new THREE.InstancedBufferGeometry().copy(quad); geo.instanceCount = 0;
  const iPos = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iAnim = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iTint = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iPos', iPos); geo.setAttribute('iAnim', iAnim); geo.setAttribute('iTint', iTint);
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uColour: { value: imp.colour.texture }, uMask: { value: imp.mask.texture }, uCols: { value: imp.cols }, uDirs: { value: DIRS },
      uSize: { value: new THREE.Vector2(imp.worldW, imp.worldH) }, uTime: time, uLight: { value: 1 },
    }]),
    fog: true, transparent: false,
    vertexShader: /* glsl */`
      attribute vec4 iPos; attribute vec4 iAnim; attribute vec4 iTint;
      uniform float uCols; uniform float uDirs; uniform vec2 uSize; uniform float uTime;
      varying vec2 vUv; varying vec4 vTint;
      #include <fog_pars_vertex>
      void main() {
        vec3 c = iPos.xyz;
        vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
        vec3 wp = c + right * position.x * uSize.x * iAnim.w + vec3(0.0, position.y * uSize.y * iAnim.w, 0.0);
        // which way we see it: the camera's bearing from the soldier, against the soldier's own facing
        vec3 toCam = cameraPosition - c;
        float rel = atan(toCam.x, toCam.z) - iPos.w;
        float d = mod(floor(rel / (6.2831853 / uDirs) + 0.5), uDirs);
        // which frame: iAnim = (first column, columns, start time, scale)
        float n = iAnim.y;
        float f = n > 1.0 ? mod(floor((uTime - iAnim.z) * 10.0), n) : 0.0;
        float col = iAnim.x + f;
        vUv = vec2((col + position.x + 0.5) / uCols, 1.0 - (d + 1.0 - position.y) / uDirs);
        vTint = iTint;
        vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uColour; uniform sampler2D uMask; uniform float uLight;
      varying vec2 vUv; varying vec4 vTint;
      #include <fog_pars_fragment>
      ${DITHER_GLSL}
      void main() {
        float fade = fract(vTint.a);                    // far fade lives in the fractional part (0..0.999 → 0 = gone, ~1 = full)
        float charOrFire = floor(vTint.a) / 8.0;         // integer part: char 0..8
        if (fade < 0.998 && fhHash(gl_FragCoord.xy) < 1.0 - fade) discard;
        vec4 c = texture2D(uColour, vUv);
        if (c.a < 0.5) discard;
        float m = texture2D(uMask, vUv).r;
        float L = dot(c.rgb, vec3(0.299, 0.587, 0.114));
        vec3 col = mix(c.rgb, vTint.rgb * (0.45 + L * 2.1), m * 0.9);
        col = mix(col, vec3(0.07, 0.055, 0.05), clamp(charOrFire, 0.0, 1.0) * 0.85);
        gl_FragColor = vec4(col * uLight, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const P = iPos.array, A = iAnim.array, T = iTint.array;
  let n = 0;
  return {
    mesh, capacity,
    begin() { n = 0; },
    /** anim = imp.columns[name]; fade 0..1; char 0..1 */
    add(x, y, z, yaw, anim, t0, team, char, fade, scale = 1) {
      if (n >= capacity) return false;
      const o = n * 4;
      P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = yaw;
      A[o] = anim.start; A[o + 1] = anim.frames; A[o + 2] = t0; A[o + 3] = scale;
      T[o] = team.r; T[o + 1] = team.g; T[o + 2] = team.b; T[o + 3] = Math.round(Math.min(1, char) * 8) + Math.min(0.998, fade);
      n++; return true;
    },
    end() {
      geo.instanceCount = n;
      for (const att of [iPos, iAnim, iTint]) { att.clearUpdateRanges(); att.addUpdateRange(0, n * 4); att.needsUpdate = true; }
    },
    get count() { return n; },
  };
}
