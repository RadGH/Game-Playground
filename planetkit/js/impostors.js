// Planet Kit — tree impostors baked FROM the real Tree Kit trees (M7, owner 2026-12-08: "the lod trees don't at all look like
// the rendered trees … the lods are bright green which does not match the textured version").
//
// Every kind of tree the near ring plants (species × state × season — the same kind key the shared tree pool uses) is
// built once by the Tree Kit (buildStoryTree, its own painted bark / leaf / tuft materials) and photographed into an atlas
// from the side and from above with an orthographic camera: one picture of its colours (the materials lit by a plain
// white ambient light of π, so the picture holds albedo) and one of its normals (the very normal the material lights
// with — the tufts' canopy-wide normals included — in the camera's frame; alpha = leaf or bark). A far tree is then two
// cards (a side card turned to face the camera round the tree's up, and a top card at its crown) lit in the shader with
// the SAME sun + sky/ground lights and the same Lambert formula three.js lights the real trees with, the same
// per-tree leaf tint (treeTint), the same season pictures. So a tree looks the same near and far; only the detail goes.
//
//   const imp = createImpostors({ THREE, renderer, tier })
//   imp.kindOf(t, quality) → kind key (or null: deadwood on the ground is not drawn past the real ring)
//   imp.request(key) → index (baked) | -1 (queued: bake() makes it)
//   await imp.bake(maxMs)         bakes queued kinds (call between frames)
//   imp.material                  the ShaderMaterial (instanced attributes below); imp.geometry() → a new instanced geometry
//   imp.light(lights)             copy the scene's sun + hemisphere lights in (every frame)
//   imp.meanColor(index) → [r, g, b] linear: the kind's crown colour from above (the far clumps wear it)
//
// Instanced attributes (per tree): aOff vec3 (foot, relative to the anchor; planet-centred axes), aS vec4 (scale, turn,
// kind index, hash 0..1), aTint vec3, aFade vec2 (t0, dir: +1 fading in from t0, -1 fading out, 0 = shown).
import { buildStoryTree, tuftAtlas, treeMaterials, lookSeed, stateHeight, SPECIES, QUALITY } from '../../treekit/js/kit.js';
import { ATMO } from './shaders.js';

const NOT_FAR = new Set(['stump', 'stump_broken', 'fallen', 'log']);   // lying on the ground: not seen past the real ring
const SAME_AS_MATURE = new Set(['young', 'ancient', 'giant']);

/** Albedo / normal outputs for a material copy: the real material's own shader, its last line replaced. */
function bakeCopy(m, mode, leaf) {
  const c = m.clone();
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m);
  c.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    const tail = mode === 'n'
      ? `gl_FragColor = vec4(normalize(normal) * 0.5 + 0.5, ${leaf ? '1.0' : '0.0'});`
      : 'gl_FragColor = vec4(sqrt(max(gl_FragColor.rgb, 0.0)), 1.0);';         // gamma 2 in an 8-bit linear target
    sh.fragmentShader = sh.fragmentShader.replace(/}\s*$/, `  ${tail}\n}`);
  };
  c.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|pkbake-' + mode;
  c.userData = { ...m.userData };
  return c;
}

export function createImpostors({ THREE, renderer, tier = 'medium', atmo = {} }) {
  const low = tier === 'low';
  const CELL = low ? 128 : 256, COLS = 16, ROWS = low ? 8 : 8, MAXK = COLS * ROWS / 2;
  const W = CELL * COLS, H = CELL * ROWS;
  const lod = low ? 2 : 1;
  const mk = () => {
    const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    rt.texture.anisotropy = 4; return rt;
  };
  const rtA = mk(), rtN = mk();
  // per kind 3 texels: side rect (u0 v0 u1 v1), top rect, sizes (side size, side bottom, top size, top height) in tree units
  const kindData = new Float32Array(MAXK * 3 * 4);
  const kindTex = new THREE.DataTexture(kindData, 3, MAXK, THREE.RGBAFormat, THREE.FloatType);
  kindTex.needsUpdate = true;
  const kinds = new Map();        // key → { index, ready, unit, mean }
  const queue = [];
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, Math.PI));
  const camO = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  const stats = { kinds: 0, baked: 0, bakeMs: 0, full: 0 };
  let matsP = null;

  function kindOf(t, quality = 'medium') {
    const state0 = t.state || 'mature';
    if (NOT_FAR.has(state0)) return null;
    const state = quality !== 'high' && SAME_AS_MATURE.has(state0) ? 'mature' : state0;
    return `${t.id}|${state}|${t.season || 'summer'}`;
  }
  function request(key) {
    let k = kinds.get(key);
    if (k) return k.ready ? k.index : -1;
    if (kinds.size >= MAXK) { stats.full++; return -2; }   // atlas full: the caller draws nothing for it (logged in stats)
    k = { index: kinds.size, ready: false, unit: 1, mean: [0.05, 0.08, 0.03] };
    kinds.set(key, k); queue.push(key); stats.kinds = kinds.size;
    return -1;
  }
  const pending = () => queue.length;

  async function bakeOne(key) {
    const k = kinds.get(key), [id, state, season] = key.split('|');
    if (!SPECIES[id]) { k.ready = true; return; }
    matsP ||= treeMaterials({ cheap: false, wind: null });
    const mats = await matsP;
    const t = buildStoryTree(id, { seed: lookSeed(0), lod, tufts: tuftAtlas(), state, season });
    const parts = [[t.bark, mats.barkFor(t.barkPicture), false], [t.foliage, mats.foliageFor(t), true], [t.tufts, mats.tuft.color, true]].filter(x => x[0]);
    const box = new THREE.Box3();
    for (const [g] of parts) { g.computeBoundingBox(); box.union(g.boundingBox); }
    // tufts are drawn as cards facing the camera round their centre: their box is the centres; add the biggest tuft
    const pad = t.tufts?.attributes?.aSize ? Math.max(...t.tufts.attributes.aSize.array) * 0.6 : 0;
    const rx = Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z)) + pad;
    const y0 = Math.min(0, box.min.y), y1 = box.max.y + pad;
    const S = Math.max(y1 - y0, 2 * rx) * 1.03, ym = (y0 + y1) / 2, T = 2 * rx * 1.03;
    const meshes = parts.map(([g, m, leaf]) => ({ mesh: new THREE.Mesh(g, m), a: bakeCopy(m, 'a', leaf), n: bakeCopy(m, 'n', leaf) }));
    for (const p of meshes) { p.mesh.frustumCulled = false; scene.add(p.mesh); }
    const cx = (k.index * 2) % COLS, cy = Math.floor(k.index * 2 / COLS);
    const views = [
      { col: cx, pos: [0, ym, 2000], up: [0, 1, 0], look: [0, ym, 0], half: S / 2 },
      { col: cx + 1, pos: [0, 2000, 0], up: [0, 0, -1], look: [0, 0, 0], half: T / 2 },
    ];
    const prevTarget = renderer.getRenderTarget(), prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
    const draw = (list, clearA) => {
      for (const v of list) {
        camO.left = -v.half; camO.right = v.half; camO.top = v.half; camO.bottom = -v.half;
        camO.position.set(...v.pos); camO.up.set(...v.up); camO.lookAt(...v.look); camO.updateProjectionMatrix(); camO.updateMatrixWorld();
        for (const [rt, mode, clear] of [[rtA, 'a', clearA], [rtN, 'n', [0.5, 0.5, 1]]]) {
          for (const p of meshes) p.mesh.material = p[mode];
          rt.viewport.set(v.col * CELL, cy * CELL, CELL, CELL); rt.scissor.set(v.col * CELL, cy * CELL, CELL, CELL); rt.scissorTest = true;
          renderer.setRenderTarget(rt);
          renderer.setClearColor(new THREE.Color().setRGB(...clear), 0); renderer.clear(true, true, false);
          renderer.render(scene, camO);
        }
      }
    };
    // the crown seen from above first: its average colour (linear) is what the empty texels around the tree are filled
    // with (so a far, small, blurred card keeps its own colour instead of a dark rim), and what the far clumps wear
    draw([views[1]], [0.24, 0.3, 0.18]);
    const px = new Uint8Array(CELL * CELL * 4);
    renderer.readRenderTargetPixels(rtA, (cx + 1) * CELL, cy * CELL, CELL, CELL, px);
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 128) { r += (px[i] / 255) ** 2; g += (px[i + 1] / 255) ** 2; b += (px[i + 2] / 255) ** 2; n++; }
    if (n) k.mean = [r / n, g / n, b / n];
    draw(views, k.mean.map(v => Math.sqrt(v)));
    renderer.setRenderTarget(prevTarget); renderer.setClearColor(prevClear, prevAlpha);
    rtA.scissorTest = rtN.scissorTest = false;
    for (const p of meshes) { scene.remove(p.mesh); p.a.dispose(); p.n.dispose(); }
    for (const [g] of parts) g.dispose();
    k.unit = t.scaleHeight || t.height;
    const o = k.index * 12, u = 1 / COLS, vv = 1 / ROWS, e = 0.5 / CELL / COLS;   // half a texel in from the edges
    kindData.set([cx * u + e, cy * vv + e, (cx + 1) * u - e, (cy + 1) * vv - e, (cx + 1) * u + e, cy * vv + e, (cx + 2) * u - e, (cy + 1) * vv - e, S, ym - S / 2, T, y1 - (y1 - y0) * 0.22], o);
    kindTex.needsUpdate = true;
    k.ready = true; stats.baked++;
  }
  async function bake(maxMs = 12) {
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < maxMs) {
      const key = queue.shift();
      try { await bakeOne(key); } catch (e) { console.warn('planetkit impostor', key, e?.message || e); kinds.get(key).ready = true; }
    }
    stats.bakeMs += performance.now() - t0;
    return queue.length;
  }

  const material = new THREE.ShaderMaterial({
    defines: { ATMO_STEPS: 1, ATMO_STEP_LEN: '20000.0' },
    uniforms: {
      ...atmo,
      uAlb: { value: rtA.texture }, uNrm: { value: rtN.texture }, uKinds: { value: kindTex },
      uAnchor: { value: new THREE.Vector3() }, uTime: { value: 0 }, uFadeLen: { value: 0.8 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
      uSky: { value: new THREE.Color(0.3, 0.4, 0.5) }, uGround: { value: new THREE.Color(0.2, 0.15, 0.1) }, uHemiUp: { value: new THREE.Vector3(0, 1, 0) },
      uHaze: { value: 1 }, uMipAlpha: { value: 0.22 }, uMipGain: { value: 0 }, uFarLift: { value: 0.8 },
    },
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      ATMO_CHUNK
      attribute vec3 corner;          // x, y (side: across, up; top: x, z) and which card (0 side, 1 top)
      attribute vec3 aOff, aTint; attribute vec4 aS, aBand; attribute vec2 aFade;
      uniform sampler2D uKinds; uniform vec3 uAnchor; uniform float uTime, uFadeLen;
      varying vec2 vUv; varying vec3 vTint, vX, vY, vZ, vIns, vTrans; varying float vCard, vW, vDc;
      void main() {
        // the crossfade (only while a chunk changes tier): each tree goes or comes on its own moment in the fade, by its
        // own number — whole trees, never a screen-space pattern
        float f = aFade.y == 0.0 ? 1.0 : clamp((uTime - aFade.x) / uFadeLen, 0.0, 1.0);
        float show = aFade.y >= 0.0 ? f : 1.0 - f;
        int k = int(aS.z + 0.5);
        vec4 side = texelFetch(uKinds, ivec2(0, k), 0), top = texelFetch(uKinds, ivec2(1, k), 0), sz = texelFetch(uKinds, ivec2(2, k), 0);
        vec3 foot = (modelMatrix * vec4(aOff, 1.0)).xyz;           // camera-relative
        vec3 up = normalize(uAnchor + aOff);
        // a distance band (the far forest's rings): a tree shrinks smoothly to nothing round its own threshold — no on / off
        // flicker when the camera shakes (near trees: the band is everything)
        float dcam = length(foot); vDc = dcam;
        float band = smoothstep(aBand.x, aBand.y, dcam) * (1.0 - smoothstep(aBand.z, aBand.w, dcam));
        float grow = smoothstep(aS.w - 0.12, aS.w + 0.12, band * 1.24 - 0.12);
        float s = aS.x * grow;
        vec3 toCam = -foot; float dc = length(toCam);
        vec3 F = toCam - up * dot(toCam, up); F = length(F) > 1e-3 ? normalize(F) : normalize(cross(up, vec3(0.0, 0.0, 1.0)));
        vec3 R = normalize(cross(up, F));
        float mirror = aS.w > 0.5 ? -1.0 : 1.0;
        // how much we look from above: the side card gives way to the top card
        float el = clamp(dot(toCam / max(dc, 1e-3), up), 0.0, 1.0);
        vCard = corner.z;
        vec3 w;
        if (corner.z < 0.5) {
          vW = 1.0 - smoothstep(0.8, 0.97, el);
          w = foot + R * (corner.x * sz.x * s * mirror) + up * ((sz.y + corner.y * sz.x) * s);
          vUv = mix(side.xy, side.zw, vec2(corner.x + 0.5, corner.y));
          vX = R * mirror; vY = up; vZ = F;
        } else {
          vW = smoothstep(0.42, 0.75, el);
          float c = cos(aS.y), sn = sin(aS.y);
          vec3 E0 = normalize(cross(vec3(0.0, 1.0, 0.0), up)); vec3 N0 = cross(up, E0);
          vec3 X = E0 * c + N0 * sn, Z = cross(X, up);
          w = foot + up * (sz.w * s) + X * (corner.x * sz.z * s) + Z * (corner.y * sz.z * s);
          vUv = mix(top.xy, top.zw, vec2(corner.x + 0.5, 0.5 - corner.y));
          // the bake looked down with -z up: image x = X, image y = -Z, towards the camera = up
          vX = X; vY = -Z; vZ = up;
        }
        if (show < aS.w * 0.98 + 0.01 || vW < 0.02 || grow < 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vTint = aTint;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        #include <logdepthbuf_vertex>
        float d = length(w); vec3 dir = w / max(d, 1e-3); float g; vec2 sp = atmoSpan(dir, g); float t1 = min(sp.y, d);
        if (t1 > sp.x) { atmoMarch(dir, sp.x, t1, vIns, vTrans); vIns = duskGrade(vIns, dir); } else { vIns = vec3(0.0); vTrans = vec3(1.0); }
      }`.replace('ATMO_CHUNK', ATMO),
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform sampler2D uAlb, uNrm;
      uniform vec3 uSunDir, uSunCol, uSky, uGround, uHemiUp; uniform float uHaze, uMipAlpha, uMipGain;
      varying vec2 vUv; varying vec3 vTint, vX, vY, vZ, vIns, vTrans; varying float vCard, vW, vDc;
      uniform float uFarLift;
      void main() {
        #include <logdepthbuf_fragment>
        vec4 a = texture2D(uAlb, vUv);
        // (M7b) far away the picture is read from its small mip levels: their alpha averages the crown with the empty
        // texels round it, so an alpha test eats a far tree down to a dark core. The alpha is lifted with the mip level
        // (the crown keeps its size at every distance) and the colour by the light the lost rim took with it
        vec2 tsz = vec2(textureSize(uAlb, 0)); vec2 ddx = dFdx(vUv * tsz), ddy = dFdy(vUv * tsz);
        float lod = max(0.0, 0.5 * log2(max(dot(ddx, ddx), dot(ddy, ddy))));
        a.a = min(1.0, a.a * (1.0 + uMipAlpha * lod));
        // a card giving way erodes from its thin edges inwards (no screen-space pattern)
        if (a.a < 1.0 - 0.5 * vW) discard;
        vec4 nn = texture2D(uNrm, vUv);
        vec3 n = nn.xyz * 2.0 - 1.0;
        vec3 N = normalize(vX * n.x + vY * n.y + vZ * n.z);
        float leaf = step(0.5, nn.a);
        vec3 alb = a.rgb * a.rgb;                                   // (the picture is gamma 2)
        alb *= mix(vec3(1.0), vTint, leaf);
        // the real trees' lights: three.js Lambert (sun + hemisphere sky / ground), plus the Tree Kit's leaf fill
        float ndl = max(dot(N, uSunDir), 0.0);
        vec3 irr = uSunCol * ndl + mix(uGround, uSky, 0.5 * dot(N, uHemiUp) + 0.5);
        irr += leaf * uSunCol * 0.22 * (0.55 + 0.45 * dot(N, uSunDir));
        vec3 col = alb * irr * RECIPROCAL_PI * (1.0 + uMipGain * smoothstep(1.0, 6.0, lod));
        // (M7b) from ~1 km on a tree is a few pixels whose sunlit rims, glints and backlit leaves the picture cannot
        // carry: it is lifted towards the brightness of its crown in the sun (the ground beside it is painted the same
        // way), never near the real trees (no step at the swap)
        col *= 1.0 + uFarLift * smoothstep(1100.0, 5000.0, vDc);
        col = mix(col, col * vTrans + vIns, uHaze);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  material.name = 'tree impostors';

  /** A new instanced geometry for `cap` trees: the two cards. */
  function geometry(cap) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(24), 3));       // (unused: corner places it)
    g.setAttribute('corner', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0, -0.5, -0.5, 1, 0.5, -0.5, 1, 0.5, 0.5, 1, -0.5, 0.5, 1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    const A = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.setAttribute('aOff', A(cap, 3)); g.setAttribute('aS', A(cap, 4)); g.setAttribute('aTint', A(cap, 3)); g.setAttribute('aFade', A(cap, 2));
    const band = A(cap, 4); for (let k = 0; k < cap; k++) band.setXYZW(k, -2, -1, 1e9, 2e9); g.setAttribute('aBand', band);   // (near trees: always in their band)
    g.instanceCount = 0;
    return g;
  }
  const C = new THREE.Color();
  /** The scene's lights (js/shipview.js: the sun and the sky / ground fill) — the impostors are lit like the real trees. */
  function light({ sun, fill }) {
    const u = material.uniforms;
    u.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity);
    u.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize();
    u.uSky.value.copy(fill.color).multiplyScalar(fill.intensity);
    u.uGround.value.copy(fill.groundColor).multiplyScalar(fill.intensity);
    u.uHemiUp.value.copy(fill.position).normalize();
    void C;
  }
  const meanColor = i => { for (const k of kinds.values()) if (k.index === i) return k.mean; return null; };
  const info = key => kinds.get(key) || null;
  /** A copy of the material with its OWN anchor (another user of the same atlas, lights and program: js/forest.js). */
  function materialCopy() { const m = material.clone(); m.uniforms = { ...material.uniforms, uAnchor: { value: new THREE.Vector3() } }; m.name = material.name; return m; }
  return { kindOf, request, bake, pending, material, materialCopy, geometry, light, meanColor, info, stats, atlas: { albedo: rtA.texture, normal: rtN.texture, W, H, CELL }, stateHeight };
}
