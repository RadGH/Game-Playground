// Fellhost — the FAR tier: impostor cards. Each troop type's MID mesh (the same baked soldier) is rendered at load into
// an atlas: 8 view directions (rows) × the frames of idle / walk / run / attack / lying dead (columns). Far soldiers
// are one InstancedMesh of upright cards per troop type that turn to the camera (around y only) and pick the cell for
// the angle they are seen from and the frame of what they are doing. Same dither as the mid tier, complementary, for
// the hand-over.
//
// Report #274 (owner 2026-12-05: "The distance LOD for humans is unrecognizable"), what changed and why:
//   - the cell camera framed the soldier from 18 % of his height upward: feet and shins were cut off and every far
//     soldier stood sunk into the ground (stubby blobs) → framed from the ground, and wide / tall enough for the
//     soldier's reach in EVERY frame (spear tips, sword arcs: vat.reach);
//   - the cards were baked LIT by a fixed bake light and never lit again: flat, the wrong side bright, darker than the
//     mid soldiers next to them → the bake keeps the plain colour + the facing of every pixel (a normal atlas), and the
//     card shader lights them with the battle's own sun, sky and ground (lightUniforms, read from the scene);
//   - plain mip-maps averaged the cut-out edges with the black empty pixels: thin things (spears, helmet crests, legs)
//     dissolved into dark outlines a few metres in → our own mip chain (coverage kept: alpha ×2 per level, colour
//     averaged over the filled pixels only), stopped before a cell would bleed into its neighbour;
//   - a bigger cell on computers (72 × 112 instead of 56 × 96).
// Report #275 ("LOD corpses are still standing up"): a dead far soldier was an UPRIGHT card of the lying pose — seen
// from a battle camera above, a sliver standing on end. Now the lying body is also baked from straight above, and a
// dead far soldier is that picture laid FLAT on the ground, turned the way he fell (and it sinks away later: army.js).
import * as THREE from 'three';
import { createMidTier, DITHER_GLSL } from './army-mid.js';
import { cutoutMips, MIP_MIN } from './cutout-mips.js';

export const DIRS = 8;
// which frames of which clip become columns (frame counts are spread over each clip); + one column 'dead' (from above)
export const FAR_ANIMS = [['idle', 1], ['walk', 6], ['run', 6], ['attack', 4], ['die', 1]];
const TEAM_GREY = 0.4;        // the livery colour the bake paints cloth with (far shader puts the side's colour back)

/** The lights the cards are lit with: shared by every far tier of a battle; army.js reads them from the scene. */
export function lightUniforms() {
  return {
    uAmb: { value: new THREE.Color(0, 0, 0) }, uSky: { value: new THREE.Color(0.6, 0.65, 0.7) }, uGround: { value: new THREE.Color(0.3, 0.27, 0.22) },
    uSunCol: { value: new THREE.Color(2, 1.9, 1.75) }, uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.45).normalize() },
  };
}
/** Read a scene's ambient / hemisphere / first directional light into lightUniforms() (three's own units). */
export function readLights(scene, L) {
  L.uAmb.value.setRGB(0, 0, 0); L.uSky.value.setRGB(0, 0, 0); L.uGround.value.setRGB(0, 0, 0);
  let sun = null;
  scene.traverse(o => {
    if (!o.isLight || !o.visible) return;
    if (o.isAmbientLight) L.uAmb.value.add(o.color.clone().multiplyScalar(o.intensity));
    else if (o.isHemisphereLight) { L.uSky.value.add(o.color.clone().multiplyScalar(o.intensity)); L.uGround.value.add(o.groundColor.clone().multiplyScalar(o.intensity)); }
    else if (o.isDirectionalLight && !sun) sun = o;
  });
  if (sun) {
    sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    L.uSunDir.value.setFromMatrixPosition(sun.matrixWorld).sub(new THREE.Vector3().setFromMatrixPosition(sun.target.matrixWorld)).normalize();
    L.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity);
  } else L.uSunCol.value.setRGB(0, 0, 0);
}

/** Render the impostor atlases for one baked troop type. */
export function bakeImpostors(renderer, vat, opts = {}) { const it = impostorSteps(renderer, vat, opts); let r; while (!(r = it.next()).done); return r.value; }
/** The same bake in slices (2026-12-22, Crownmarch R12 phone pass): `pace` is awaited after each of the three passes and
 *  each read-back (each read waits for the graphics card to finish: done a frame later it hardly waits) and before the mip
 *  chain — on a 4× slowed phone the whole bake was one 450-700 ms frozen frame. */
export async function bakeImpostorsPaced(renderer, vat, opts = {}, pace = null) {
  const it = impostorSteps(renderer, vat, opts); let r;
  while (!(r = it.next()).done) if (pace) { try { await pace(); } catch { /* a pacing hiccup never breaks a bake */ } }
  return r.value;
}
function* impostorSteps(renderer, vat, { cellW = 72, cellH = 112, light } = {}) {
  const cols = FAR_ANIMS.reduce((a, [, n]) => a + n, 0) + 1;            // + the 'dead' column (from above)
  const W = cols * cellW, H = DIRS * cellH;
  const time = { value: 0 };
  const mid = createMidTier(vat, 1, time), U = mid.mesh.material.userData.vatUniforms;
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, Math.PI));                   // (only the plain colour and the facing are kept)
  if (light) light(scene);
  scene.add(mid.mesh);
  // framed from the ground up to the highest point any frame reaches, as wide as the widest reach (+ a margin)
  const reach = vat.reach || { top: vat.height, side: 0.6 };
  const h = Math.max(1.9, reach.top + 0.12), ratio = cellW / cellH;
  const wide = Math.max(h * ratio, (reach.side + 0.1) * 2);
  const hh = Math.max(h, wide / ratio);                                    // keep the cell's shape: grow the height if the width rules
  // an empty border of MIP_MIN pixels round every cell, so the smallest mip level never mixes in a neighbour's feet
  const kx = 1 / (1 - 2 * MIP_MIN / cellW), ky = 1 / (1 - 2 * MIP_MIN / cellH);
  const fw = wide * kx, fh = hh * ky, base = -(fh - hh) / 2;
  const cam = new THREE.OrthographicCamera(-fw / 2, fw / 2, fh + base, base, 0.1, 50);
  cam.position.set(0, 0, 20); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  // from straight above for the dead: framed round where the body lies at the end of its fall
  const db = vat.deadBox || { x0: -0.6, x1: 0.6, z0: -1.9, z1: 0.3 };
  const tcx = (db.x0 + db.x1) / 2, tcz = (db.z0 + db.z1) / 2;
  const th = (Math.max(db.z1 - db.z0, (db.x1 - db.x0) / ratio) + 0.3) * ky, tw = th * ratio;
  const top = new THREE.OrthographicCamera(-tw / 2, tw / 2, th / 2, -th / 2, 0.1, 50);
  top.position.set(tcx, 10, tcz); top.up.set(0, 0, -1); top.lookAt(tcx, 0, tcz); top.updateMatrixWorld();
  const mkRT = srgb => new THREE.WebGLRenderTarget(W, H, srgb ? { colorSpace: THREE.SRGBColorSpace } : {});
  const albedo = mkRT(true), normal = mkRT(false), mask = mkRT(false);
  const grey = new THREE.Color(TEAM_GREY, TEAM_GREY, TEAM_GREY);
  const columns = {};
  const passes = [[albedo, { uAlbedoOut: 1 }], [normal, { uNormalOut: 1 }], [mask, { uTeamOnly: 1 }]];
  for (const [target, set] of passes) {
    // (each pass leaves the renderer as it found it: a paced bake lets the game draw frames between the passes)
    // (R12: and a slice every 4 columns of cells too — one pass of 20+ columns × 8 turns was itself 200+ ms on a slowed phone)
    let prev = null;
    const enter = () => { prev = { viewport: renderer.getViewport(new THREE.Vector4()), scissorBox: renderer.getScissor(new THREE.Vector4()), target: renderer.getRenderTarget(), clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), scissor: renderer.getScissorTest() };
      renderer.setClearColor(0x000000, 0); U.uAlbedoOut.value = set.uAlbedoOut || 0; U.uNormalOut.value = set.uNormalOut || 0; U.uTeamOnly.value = set.uTeamOnly || 0; renderer.setRenderTarget(target); renderer.setScissorTest(true); };
    const leave = () => { U.uAlbedoOut.value = 0; U.uNormalOut.value = 0; U.uTeamOnly.value = 0; renderer.setScissorTest(prev.scissor); renderer.setRenderTarget(prev.target); renderer.setViewport(prev.viewport); renderer.setScissor(prev.scissorBox); renderer.setClearColor(prev.clear, prev.alpha); };
    enter(); renderer.setScissorTest(false); renderer.clear(); renderer.setScissorTest(true);
    const cell = (col, d, camera) => { const x = col * cellW, y = H - (d + 1) * cellH; renderer.setViewport(x, y, cellW, cellH); renderer.setScissor(x, y, cellW, cellH); renderer.render(scene, camera); };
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
          mid.begin(); mid.add(0, 0, 0, yaw, row, 0, grey, 0, 1); mid.end();
          cell(col, d, cam);
        }
        if (col % 4 === 3) { leave(); yield; enter(); }
      }
    }
    // the dead from above (row 0 only; facing 0 — the card is turned on the ground the way the soldier fell)
    const die = vat.clips.die || vat.clips.idle;
    columns.dead = { start: col, frames: -1, seconds: die.seconds, loop: false };
    time.value = (die.frames - 1) / (die.fps || 15) + 0.0001;
    mid.begin(); mid.add(0, 0, 0, 0, die, 0, grey, 0, 1); mid.end();
    cell(col, 0, top);
    leave();
    yield;
  }
  mid.dispose();
  // read both back (a render target's picture is lost when a battle disposes its scene; data textures upload again, so
  // a baked troop type serves the next battle) and build the coverage-keeping mip chain
  const read = rt => { const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); rt.dispose(); return px; };
  const colPx = read(albedo); yield;
  const nrmPx = read(normal); yield;
  const maskPx = read(mask); yield;
  for (let i = 0; i < nrmPx.length; i += 4) nrmPx[i + 3] = maskPx[i];     // the livery mask rides in the normal's alpha
  const levels = cutoutMips(colPx, nrmPx, W, H, cellW, cellH);
  yield;
  const tex = (key, srgb) => {
    const t = new THREE.DataTexture(levels[0][key], W, H, THREE.RGBAFormat);
    t.mipmaps = levels.map(l => ({ data: l[key], width: l.width, height: l.height }));
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  };
  return {
    colour: { texture: tex('col', true) }, normal: { texture: tex('nrm', false) }, cols, cellW, cellH, width: W, height: H, worldW: fw, worldH: fh, base, columns,
    deadCard: { cx: tcx, cz: tcz, w: tw, h: th }, mips: levels.length, teamGrey: TEAM_GREY,
  };
}

/** One troop type's far soldiers: upright cards that face the camera; the dead lie flat. `L` = lightUniforms(). */
export function createFarTier(imp, capacity, time, L = lightUniforms()) {
  const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0);
  const geo = new THREE.InstancedBufferGeometry().copy(quad); geo.instanceCount = 0;
  const iPos = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iAnim = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iTint = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iPos', iPos); geo.setAttribute('iAnim', iAnim); geo.setAttribute('iTint', iTint);
  const dc = imp.deadCard || { cx: 0, cz: -0.8, w: 1.3, h: 2 };
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uColour: { value: imp.colour.texture }, uNormal: { value: imp.normal.texture }, uCols: { value: imp.cols }, uDirs: { value: DIRS },
      uSize: { value: new THREE.Vector2(imp.worldW, imp.worldH) }, uBase: { value: imp.base || 0 }, uDead: { value: new THREE.Vector4(dc.cx, dc.cz, dc.w, dc.h) }, uTime: time, uLight: { value: 1 },
      uTeamGrey: { value: imp.teamGrey || TEAM_GREY },
    }]),
    fog: true, transparent: false,
    vertexShader: /* glsl */`
      attribute vec4 iPos; attribute vec4 iAnim; attribute vec4 iTint;
      uniform float uCols; uniform float uDirs; uniform vec2 uSize; uniform float uBase; uniform vec4 uDead; uniform float uTime;
      varying vec2 vUv; varying vec4 vTint; varying float vTurn; varying float vFlat;
      #include <fog_pars_vertex>
      void main() {
        vec3 c = iPos.xyz;
        float sc = iAnim.w;
        vec3 wp; float d;
        if (iAnim.y < 0.0) {
          // a dead soldier: the top-down picture laid flat on the ground, turned the way he faced
          float s = sin(iPos.w), co = cos(iPos.w);
          float lx = uDead.x + position.x * uDead.z, lz = uDead.y + (0.5 - position.y) * uDead.w;
          wp = c + vec3(co * lx + s * lz, 0.04, -s * lx + co * lz) * sc;
          d = 0.0; vTurn = iPos.w; vFlat = 1.0;
        } else {
          vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
          wp = c + right * position.x * uSize.x * sc + vec3(0.0, (position.y * uSize.y + uBase) * sc, 0.0);
          // which way we see it: the camera's bearing from the soldier, against the soldier's own facing
          vec3 toCam = cameraPosition - c;
          float bearing = atan(toCam.x, toCam.z);
          float rel = bearing - iPos.w;
          d = mod(floor(rel / (6.2831853 / uDirs) + 0.5), uDirs);
          // the cell was drawn with the camera on the soldier's +z after turning him by d; seen now from 'bearing'
          vTurn = bearing; vFlat = 0.0;
        }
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
      uniform sampler2D uColour; uniform sampler2D uNormal; uniform float uLight; uniform float uTeamGrey;
      uniform vec3 uAmb; uniform vec3 uSky; uniform vec3 uGround; uniform vec3 uSunCol; uniform vec3 uSunDir;
      varying vec2 vUv; varying vec4 vTint; varying float vTurn; varying float vFlat;
      #include <fog_pars_fragment>
      ${DITHER_GLSL}
      void main() {
        float fade = fract(vTint.a);                    // far fade lives in the fractional part (0..0.999 → 0 = gone, ~1 = full)
        float charOrFire = floor(vTint.a) / 8.0;         // integer part: char 0..8
        if (fade < 0.998 && fhHash(gl_FragCoord.xy) < 1.0 - fade) discard;
        vec4 c = texture2D(uColour, vUv);
        if (c.a < 0.5) discard;
        vec4 nm = texture2D(uNormal, vUv);
        // the pixel's facing in the world: the bake camera's frame turned to where the camera is now (or, lying
        // flat, from the top camera's frame turned the way the body lies)
        vec3 n = nm.xyz * 2.0 - 1.0;
        if (vFlat > 0.5) n = vec3(n.x, n.z, -n.y);
        float s = sin(vTurn), co = cos(vTurn);
        n = normalize(vec3(co * n.x + s * n.z, n.y, -s * n.x + co * n.z));
        // the side's colour back on the cloth (the bake painted it grey: its brightness carries the cloth's shading)
        float m = nm.a;
        float L = dot(c.rgb, vec3(0.299, 0.587, 0.114));
        vec3 alb = mix(c.rgb, vTint.rgb * (L / uTeamGrey), m * 0.9);
        alb = mix(alb, vec3(0.07, 0.055, 0.05), clamp(charOrFire, 0.0, 1.0) * 0.85);
        // three's Lambert: albedo / pi × (ambient + hemisphere + sun · n)
        vec3 irr = uAmb + mix(uGround, uSky, 0.5 * n.y + 0.5) + uSunCol * max(0.0, dot(n, uSunDir));
        gl_FragColor = vec4(alb * irr * 0.3183099 * uLight, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  Object.assign(mat.uniforms, L);              // shared light uniforms (one object for every far tier of a battle)
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const P = iPos.array, A = iAnim.array, T = iTint.array;
  let n = 0, lastN = -1;
  return {
    mesh, capacity,
    begin() { n = 0; },
    /** anim = imp.columns[name] (columns.dead: lying flat); fade 0..1; char 0..1 */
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
      // (2026-12-22, Crownmarch R12 phone pass: a kind with nobody to draw, frame after frame, sends nothing — at the Keep
      // 38 kinds × 3 attributes were re-sent every frame, most of them empty)
      if (n === 0 && lastN === 0) return; lastN = n;
      for (const att of [iPos, iAnim, iTint]) { att.clearUpdateRanges(); att.addUpdateRange(0, n * 4); att.needsUpdate = true; }
    },
    get count() { return n; },
  };
}
