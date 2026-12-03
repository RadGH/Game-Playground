// Larkfield — the pixel-art pass (PLAN §5.3, Lead L1) on the shared Biome Styles module
// (biome-styles/js/shared-style/: Post, the cel-band material patch, OKLab + Bayer maths — no copy here, rule 45).
//
// Every frame (after everything moved and the camera snapped, camera.js):
//   1. the scene → a small half-float target of (lowW + 2) × (lowH + 2) cells with depth (one cell of margin each side)
//   2. palette pass at that size: NaN / infinity clamp + brightness cap (rule 87) → filmic grade → 1-cell ink outline from
//      depth → ordered dither whose Bayer index is tied to the WORLD (texel + the camera's whole-cell position), so the
//      pattern never swims → nearest Vale 32 colour in OKLab. The 32 entries slide to their night twins with one uniform
//      (data/palettes.json; no shader rebuild, rule 29): a pixel is matched to the DAY colours and drawn as that colour
//      slid toward its twin, so night keeps the day's shapes in night colours. Pixels brighter than the threshold (lamp glass, lit windows,
//      moon glints, lightning) take one of four RESERVED light colours instead, which the world never gets.
//      FOG (owner 2026-12-02, rule 75: a full-screen wash turned the phone picture flat teal-grey) is done here too, by
//      DISTANCE from the farmer: the cell's world position comes back from the depth, the fog amount grows from a light
//      haze inside ~fog.near metres to the cap past fog.far (drifting banks in between), and the matched palette colour
//      slides toward its FOG TWIN (data/palettes.json fog: soft grey-whites, never teal) — the same way night slides to
//      the night twins, so the cell keeps the shape it had in clear air. The near share keeps the farmer and his yard
//      in their own colours (tests/ui/fog.mjs measures it).
//   3. the screen pass blows the palette picture up with hard cells and slides it by the camera's leftover fraction
//      (Splat Town's blit: uv' = (1 + uv·low + sub) / (low + 2)) — smooth scroll, steady pixels.
//
//   const px = createPixelPass(renderer, { palettes, cellsShort, dither })
//   px.resize(cssW, cssH, dpr) → layout (view-maths pixelLayout; also sizes the canvas)
//   px.render(scene, camera, snap, { night, flash, litRef, exposure })      snap = camera.js's snapSlide result
//   px.palettise(srcTarget, dstTarget, origin)   the same palette pass for another picture (the talk portrait)
//   px.setLook({ palette: 'vale32' | 'full', dither })   Settings → Colours (uniforms only)
//   px.layout · px.targets · px.P (the shared Post)
import * as THREE from 'three';
import { Post, BAND_UNIFORMS, bandPatch, applyStyle, GLSL_OKLAB, GLSL_BAYER, srgbToOklab } from '../../../../../biome-styles/js/shared-style/index.js';
import { pixelLayout, hexRgb } from './view-maths.js';

const PAL_FRAG = GLSL_OKLAB + GLSL_BAYER + /* glsl */`
  uniform vec2 uLow2; uniform vec2 uDO; uniform vec3 uPal[32]; uniform vec3 uPalRgb[32]; uniform vec3 uPalNight[32]; uniform float uFull;
  uniform float uDither; uniform float uSpread; uniform float uOutline; uniform vec3 uResLab[4]; uniform vec3 uResRgb[4];
  uniform float uResThr; uniform float uFlash; uniform float uNight; uniform vec3 uTint; uniform sampler2D tMask; uniform float uMaskOn;
  uniform sampler2D tPeople; uniform float uPeopleOn; uniform vec3 uRing; uniform float uLift;
  uniform vec3 uPalFog[32]; uniform float uFogAmt; uniform vec3 uFocus; uniform mat4 uInvVP; uniform vec4 uFogShape; uniform vec2 uFogDrift;
  // a hash without sin() (precise on phone GPUs at any world coordinate), value noise for the drifting banks
  float fgHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float fgNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(fgHash(i), fgHash(i + vec2(1.0, 0.0)), f.x), mix(fgHash(i + vec2(0.0, 1.0)), fgHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  // how much fog this cell gets: uFogShape = (near m, far m, near share, cap)
  float fogAt(vec2 uv) {
    if (uFogAmt <= 0.001) return 0.0;
    float d = texture2D(tDepth, uv).r;
    vec4 w = uInvVP * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); w /= w.w;
    float far = smoothstep(uFogShape.x, uFogShape.y, length(w.xz - uFocus.xz));
    vec2 q = mod(w.xz, 4096.0) * 0.04 - uFogDrift;
    float bank = fgNoise(q) * 0.65 + fgNoise(q * 2.3 + 7.1) * 0.35;
    float k = mix(uFogShape.z, 1.0, far) * (0.7 + 0.3 * smoothstep(0.3, 0.8, bank));
    return min(uFogAmt * k, uFogShape.w);
  }
  float pm(vec2 uv, vec2 o, float x, float y) { return step(0.5, texture2D(tPeople, uv + o * vec2(x, y)).a); }
  // inside the closed silhouette: a person cell, or between two person cells at most 3 apart along a row, column or diagonal
  float pClosed(vec2 uv, vec2 o) {
    float c = 0.0;
    for (int k = 0; k < 4; k++) {
      vec2 d = k == 0 ? vec2(1.0, 0.0) : k == 1 ? vec2(0.0, 1.0) : k == 2 ? vec2(1.0, 1.0) : vec2(1.0, -1.0);
      float a = max(pm(uv, o, d.x, d.y), pm(uv, o, 2.0 * d.x, 2.0 * d.y));
      float b = max(pm(uv, o, -d.x, -d.y), pm(uv, o, -2.0 * d.x, -2.0 * d.y));
      c = max(c, a * b);
    }
    return c;
  }
  void main() {
    vec2 t = floor(vUv * uLow2);
    vec2 uv = (t + 0.5) / uLow2;
    vec3 hdr = safe(texture2D(tColor, uv).rgb) * (1.0 + uFlash * 1.6);
    vec3 c = grade(hdr);
    // the reserved light colours: only what is brighter than the threshold (emissive glass, glints, the flash)
    if (lumOf(hdr) > uResThr) {
      // picked by the light's HUE (the raw colour over its brightest channel): a graded blaze is just white
      vec3 lab = bsOklab(hdr / max(max(hdr.r, hdr.g), max(hdr.b, 1e-4))); float bd = 1e9; vec3 o = uResRgb[0];
      for (int i = 0; i < 4; i++) { vec3 d = lab - uResLab[i]; d.x *= 0.35; float dd = dot(d, d); if (dd < bd) { bd = dd; o = uResRgb[i]; } }
      gl_FragColor = vec4(o, 1.0); return;
    }
    // people read at every zoom: a 1-cell light ring round the OUTSIDE of every person's silhouette — drawn over whatever
    // stands in front, so the farmer under a tree or behind a roof is still found — and inside it the body's own colours,
    // lifted and a little richer, with no depth ink (at ~10 cells wide the ink between arm, chest and hat ate the whole
    // body: the person read as a white ghost). Gaps between limbs (up to 2 cells, any direction) count as inside, so the
    // ring never threads between an arm and the chest.
    bool person = false;
    if (uPeopleOn > 0.5) {
      vec2 o = 1.0 / uLow2;
      float me = pm(uv, o, 0.0, 0.0);
      if (me < 0.5) {
        if (pClosed(uv, o) < 0.5 && max(max(pm(uv, o, -1.0, 0.0), pm(uv, o, 1.0, 0.0)), max(pm(uv, o, 0.0, -1.0), pm(uv, o, 0.0, 1.0))) > 0.5) {
          gl_FragColor = vec4(uRing, 1.0); return;
        }
      } else {
        // the person's OWN picture (drawn alone, lit by the same sun, sky and lamps), so a farmer under a tree or a roof
        // shows their clothes, not the leaves over them
        person = true;
        c = grade(safe(texture2D(tPeople, uv).rgb) * (1.0 + uFlash * 1.6));
        float y = dot(c, vec3(0.299, 0.587, 0.114));
        c = max(mix(vec3(y), c, 1.25), 0.0) * uLift + vec3(0.04);
      }
    }
    float e = (uOutline > 0.0 && !person) ? inkEdge(uv, 1.0, 0.0, vec2(1e5, 2e5)) : 0.0;
    c = mix(c, c * vec3(0.22, 0.2, 0.3), step(0.45, e));
    // night, per pixel: what a lamp lights (the lamp-light mask: the pools drawn alone into a small picture) keeps its
    // day colours, everything else slides to its night twin
    float nl = uNight * (1.0 - (uMaskOn > 0.5 ? smoothstep(0.08, 0.5, texture2D(tMask, uv).r) : 0.0));
    float th = bsBayer4(t + uDO) * uDither;           // world-tied: texel + the camera's whole-cell position (mod 4)
    int bi = 0;
    if (uFull > 0.5) {
      c = vec3(bsDitherQ(c.r, 32.0, th), bsDitherQ(c.g, 32.0, th), bsDitherQ(c.b, 32.0, th));
    } else {
      vec3 lab = bsOklab(clamp(c + th * uSpread, 0.0, 1.0));
      float bd = 1e9;
      for (int i = 0; i < 32; i++) { vec3 d = lab - uPal[i]; float dd = dot(d, d); if (dd < bd) { bd = dd; bi = i; } }
      vec3 o = uPalRgb[0], on = uPalNight[0];
      for (int i = 0; i < 32; i++) if (i == bi) { o = uPalRgb[i]; on = uPalNight[i]; }
      // the hour's cast (dawn rose-gold, golden hour, dusk violet-pink, blue hour) slides every entry the same way, so
      // the picture is still 32 colours — the palette itself moves with the light
      c = mix(o, on, nl) * mix(uTint, vec3(1.0), nl);
    }
    // fog: the matched colour slides toward its fog twin (dimmer with the night); people get half (they stay readable)
    if (uFull < 0.5) {
      float fg = fogAt(uv) * (person ? 0.5 : 1.0);
      if (fg > 0.001) {
        vec3 tw = uPalFog[0];
        for (int i = 0; i < 32; i++) if (i == bi) tw = uPalFog[i];
        c = mix(c, tw * mix(uTint, vec3(1.0), 0.5) * (1.0 - 0.55 * nl), fg);
      }
    }
    gl_FragColor = vec4(c, 1.0);
  }`;

const BLIT_FRAG = /* glsl */`
  uniform vec2 uLow; uniform vec2 uSub; uniform float uPix;
  void main() {
    vec2 s = gl_FragCoord.xy / uPix;                  // screen position in cells (bottom-left origin)
    vec2 p = 1.0 + s + uSub;                          // in the (low + 2) picture: one cell of margin, slid by the leftover
    gl_FragColor = vec4(texture2D(tColor, (floor(p) + 0.5) / (uLow + 2.0)).rgb, 1.0);
  }`;

const v3 = a => new THREE.Vector3(a[0], a[1], a[2]);

/** people.js puts every body's meshes on this layer too; render() turns it on for the lights it is given. */
export const PEOPLE_LAYER = 2;

export function createPixelPass(renderer, { palettes, cellsShort = 216, dither = 0.6 } = {}) {
  const P = new Post(renderer);
  const day = palettes.day.colours, night = palettes.night.colours, fogTwins = palettes.fog?.colours || day;
  const FS = palettes.fog?.shape || {};
  const R = palettes.reserved, resHex = [R.lamp, R.window, R.moon, R.lightning];
  const pal = P.pass(PAL_FRAG, {
    uLow2: { value: new THREE.Vector2(1, 1) }, uDO: { value: new THREE.Vector2() },
    uPal: { value: day.map(h => v3(srgbToOklab(hexRgb(h)))) }, uPalRgb: { value: day.map(h => v3(hexRgb(h))) }, uPalNight: { value: night.map(h => v3(hexRgb(h))) }, uNight: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, tMask: { value: null }, uMaskOn: { value: 0 },
    uFull: { value: 0 }, uDither: { value: dither }, uSpread: { value: 0.06 }, uOutline: { value: 1 },
    uResLab: { value: resHex.map(h => v3(srgbToOklab(hexRgb(h)))) }, uResRgb: { value: resHex.map(h => v3(hexRgb(h))) },
    uResThr: { value: R.threshold ?? 2.2 }, uFlash: { value: 0 },
    tPeople: { value: null }, uPeopleOn: { value: 0 }, uRing: { value: new THREE.Color() }, uLift: { value: 1.25 },
    uPalFog: { value: fogTwins.map(h => v3(hexRgb(h))) }, uFogAmt: { value: 0 }, uFocus: { value: new THREE.Vector3() }, uInvVP: { value: new THREE.Matrix4() },
    uFogShape: { value: new THREE.Vector4(FS.near ?? 6, FS.far ?? 26, FS.nearShare ?? 0.16, FS.cap ?? 0.6) }, uFogDrift: { value: new THREE.Vector2() },
  });
  // the people picture: everyone on layer 2 (people.js) drawn alone with their own materials; its alpha is the silhouette
  const ringDay = new THREE.Color(...hexRgb(palettes.people?.ring || '#f2efe6')), ringNight = new THREE.Color(...hexRgb(palettes.people?.ringNight || '#aeb8d4'));
  const blit = P.pass(BLIT_FRAG, { uLow: { value: new THREE.Vector2(1, 1) }, uSub: { value: new THREE.Vector2() }, uPix: { value: 2 } });
  const patch = bandPatch('larkfield');
  let layout = null;


  const api = {
    P, patch,
    get layout() { return layout; },
    /** Style every material under root with the cel bands + ink weight (once after building a chunk). */
    style(root) { applyStyle(root, patch); },
    resize(cssW, cssH, dpr = 1) {
      layout = pixelLayout({ cssW, cssH, dpr, cellsShort });
      renderer.setPixelRatio(1);
      renderer.setSize(layout.devW, layout.devH, false);
      const c = renderer.domElement;
      c.style.width = layout.cssW + 'px'; c.style.height = layout.cssH + 'px';
      return layout;
    },
    setCells(n) { cellsShort = n; },
    setLook({ palette, dither: d } = {}) {
      if (palette) pal.uniforms.uFull.value = palette === 'full' ? 1 : 0;
      if (d != null) pal.uniforms.uDither.value = +d;
    },
    /** The palette pass from one target into another (or the screen pass's input). origin = [sr mod 4, su mod 4]. */
    palettise(src, dst, origin = [0, 0]) {
      P.from(src);
      pal.uniforms.uLow2.value.set(src.width, src.height);
      pal.uniforms.uDO.value.set(origin[0], origin[1]);
      P.draw(pal, dst);
    },
    render(scene, camera, snap, { mask = null, night: n = 0, tint = null, flash = 0, litRef = 1, exposure = 1.05, cost = null, people = true, lights = [], fog = null } = {}) {
      if (!layout) throw new Error('pixel pass: resize() first');
      const { lowW, lowH, pix } = layout;
      // cel bands (the Biome Styles pixel look's numbers)
      const B = BAND_UNIFORMS;
      B.uBands.value = 4; B.uSoft.value = 0; B.uMinL.value = 0.38; B.uLitRef.value = litRef;
      B.uShadeTint.value.setRGB(0.78, 0.8, 1.0); B.uLitTint.value.setRGB(1.04, 1.0, 0.94);
      pal.uniforms.uNight.value = n;
      if (tint) pal.uniforms.uTint.value.setRGB(tint[0], tint[1], tint[2]);
      pal.uniforms.uFlash.value = flash;
      P.U.uExposure.value = exposure;
      const scn = P.target('lf-scene', { w: lowW + 2, h: lowH + 2, depth: true, nearest: true });
      const pic = P.target('lf-pal', { w: lowW + 2, h: lowH + 2, nearest: true, float: false });
      renderer.setRenderTarget(scn);
      renderer.setClearColor(0x000000, 0); renderer.clear();
      const c0 = renderer.info.render.calls, t0 = renderer.info.render.triangles;
      renderer.render(scene, camera);
      if (cost) { cost.calls += renderer.info.render.calls - c0; cost.triangles += renderer.info.render.triangles - t0; }
      // the lamp-light mask (one draw: the pools alone) when it is dark enough to matter
      if (mask) {      // drawn every frame (1 draw) so its program exists from the first frame, not at the first dusk
        const mt = P.target('lf-mask', { w: lowW + 2, h: lowH + 2, nearest: true, float: false });
        // the pools test against the scene's own depth (only the colour is cleared): a roof or a tree over a lamp's pool
        // hides it, so the lamp never "lights" the roof above it
        if (mt.depthTexture !== scn.depthTexture) { mt.dispose(); mt.depthTexture = scn.depthTexture; }
        renderer.setRenderTarget(mt); renderer.setClearColor(0x000000, 1); renderer.clear(true, false, false);
        renderer.render(mask, camera);
        pal.uniforms.tMask.value = mt.texture; pal.uniforms.uMaskOn.value = 1;
      } else pal.uniforms.uMaskOn.value = 0;
      if (people) {     // every frame (the people alone, own materials, on layer 2), so its program exists from the start
        const pt = P.target('lf-people', { w: lowW + 2, h: lowH + 2, depth: true, nearest: true });
        for (const l of lights) l.layers.enable(PEOPLE_LAYER);
        const lay = camera.layers.mask, bg = scene.background, sh = renderer.shadowMap.autoUpdate;
        camera.layers.set(PEOPLE_LAYER); scene.background = null; renderer.shadowMap.autoUpdate = false;
        renderer.setRenderTarget(pt); renderer.setClearColor(0x000000, 0); renderer.clear(true, true, false);
        renderer.render(scene, camera);
        camera.layers.mask = lay; scene.background = bg; renderer.shadowMap.autoUpdate = sh;
        pal.uniforms.tPeople.value = pt.texture; pal.uniforms.uPeopleOn.value = 1;
        pal.uniforms.uRing.value.copy(ringDay).lerp(ringNight, Math.min(1, n));
      } else pal.uniforms.uPeopleOn.value = 0;
      P.U.uNear.value = camera.near; P.U.uFar.value = camera.far; P.U.uOrtho.value = 1;
      // distance fog round the focus (the farmer), from the depth: the inverse of this frame's view-projection
      const F = pal.uniforms;
      F.uFogAmt.value = fog?.amount || 0;
      if (F.uFogAmt.value > 0) {
        camera.updateMatrixWorld();
        F.uInvVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
        if (fog.focus) F.uFocus.value.set(fog.focus[0], fog.focus[1], fog.focus[2]);
        if (fog.drift) F.uFogDrift.value.set(fog.drift[0], fog.drift[1]);
      }
      api.palettise(scn, pic, [((snap.sr % 4) + 4) % 4, ((snap.su % 4) + 4) % 4]);
      pal.uniforms.uPeopleOn.value = 0;                 // the portrait's palettise() has no ring
      F.uFogAmt.value = 0;                              // nor fog
      P.from(pic);
      blit.uniforms.uLow.value.set(lowW, lowH); blit.uniforms.uPix.value = pix;
      blit.uniforms.uSub.value.set(snap.sub[0], snap.sub[1]);
      P.draw(blit, null);
    },
    /** Build every program the scene needs now, drawn into the same kind of target as play (linear colour). */
    compile(scene, camera) {
      const { lowW, lowH } = layout;
      renderer.setRenderTarget(P.target('lf-scene', { w: lowW + 2, h: lowH + 2, depth: true, nearest: true }));
      renderer.compile(scene, camera);
      renderer.setRenderTarget(null);
    },
    dispose() { P.dispose(); pal.dispose(); blit.dispose(); },
  };
  return api;
}
