// WebGL2 renderer: the macro map underneath, painted chunks on top, and the globe when zoomed out.
//
// Zoom is `ppc`, screen pixels per cell. Three views share one camera (centre x, y in cells):
//   * chunk view  — one textured quad per painted chunk (js/render/paint.js), drawn north → south so
//                   the 3/4 overhangs occlude correctly;
//   * macro view  — one full-screen pass that reads the macro textures with a jittered lookup, so a
//                   32 m biome square has a ragged edge; it is ALWAYS drawn first, which means a chunk
//                   that has not arrived yet shows its biome instead of a hole;
//   * globe       — a full-screen ray/sphere pass sampling the same macro textures, sized so the
//                   globe's circumference equals the flat map's width at the moment it fades in.
// The x wrap: every chunk is drawn at the copy nearest the camera (wrapDelta), and the macro/globe
// passes wrap in the shader.

const VS = `#version 300 es
in vec2 aPos; out vec2 vUv;
uniform vec4 uRect;   // x, y, w, h in clip space for quads; (−1,−1,2,2) for full screen
void main(){ vUv = aPos; gl_Position = vec4(uRect.xy + aPos * uRect.zw, 0.0, 1.0); }`;

const FS_QUAD = `#version 300 es
precision mediump float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform float uAlpha; uniform vec3 uTint;
void main(){ vec4 c = texture(uTex, vec2(vUv.x, 1.0 - vUv.y)); if (c.a < 0.01) discard; o = vec4(c.rgb * uTint, c.a * uAlpha); }`;

// shared: colour of the planet at a macro coordinate (cells/macroCell), with a jittered biome edge
const MACRO_FN = `
uniform sampler2D uBiome; uniform sampler2D uElev; uniform vec2 uMacro; // mw, mh
uniform float uShowSites; uniform sampler2D uSite; uniform float uSea;
float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hsh(i), hsh(i+vec2(1,0)), f.x), mix(hsh(i+vec2(0,1)), hsh(i+vec2(1,1)), f.x), f.y); }
vec3 planet(vec2 m){                // m = macro coords, x may be any value (wraps)
  vec2 j = vec2(vnoise(m*1.7) - 0.5, vnoise(m*1.7 + 19.3) - 0.5) * 0.9;
  vec2 q = vec2(mod(m.x + j.x, uMacro.x), clamp(m.y + j.y, 0.0, uMacro.y - 0.01));
  vec3 c = texelFetch(uBiome, ivec2(q), 0).rgb;
  vec2 uv = vec2(m.x / uMacro.x, clamp(m.y / uMacro.y, 0.0, 1.0));
  float e = texture(uElev, uv).r;
  float ex = texture(uElev, uv + vec2(1.0/uMacro.x, 0.0)).r, ey = texture(uElev, uv + vec2(0.0, 1.0/uMacro.y)).r;
  if (e > uSea) c *= 1.0 + clamp((e - ex) * 9.0 + (e - ey) * 9.0, -0.25, 0.25);
  else c *= 0.75 + 0.25 * smoothstep(uSea - 0.15, uSea, e);
  c *= 0.94 + 0.12 * vnoise(m * 9.0);
  if (uShowSites > 0.5) { float s = texture(uSite, uv).r; c = mix(c, vec3(1.0, 0.85, 0.3), smoothstep(0.62, 0.8, s) * 0.55); }
  return c;
}`;

const FS_MACRO = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec2 uView; uniform vec2 uCam; uniform float uPpc; uniform float uCell; uniform float uAlpha;
${MACRO_FN}
void main(){
  vec2 px = (vUv - 0.5) * uView;                  // screen px from centre, y down
  px.y = -px.y;
  vec2 cell = uCam + px / uPpc;
  if (cell.y < 0.0 || cell.y > uMacro.y * uCell) { o = vec4(0.04,0.05,0.08,1.0); return; }
  o = vec4(planet(cell / uCell), uAlpha);
}`;

const FS_GLOBE = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec2 uView; uniform float uR; uniform vec2 uLonLat; uniform vec3 uSun; uniform float uAlpha; uniform float uNight;
${MACRO_FN}
void main(){
  vec2 p = (vUv - 0.5) * uView; p.y = -p.y;      // y down on screen
  float d = length(p) / uR;
  vec3 bg = vec3(0.02, 0.025, 0.05) + vec3(0.25,0.4,0.7) * 0.25 * exp(-max(d - 1.0, 0.0) * 9.0) * step(1.0, d);
  if (d >= 1.0) { o = vec4(bg, uAlpha); return; }
  vec3 n = vec3(p.x / uR, -p.y / uR, sqrt(1.0 - d * d));   // y up, z toward viewer
  // rotate: tilt by latitude, then spin by longitude
  float cl = cos(uLonLat.y), sl = sin(uLonLat.y);
  vec3 a = vec3(n.x, n.y * cl - n.z * sl, n.y * sl + n.z * cl);
  float lon = atan(a.x, a.z) + uLonLat.x;
  float lat = asin(clamp(a.y, -1.0, 1.0));
  vec2 m = vec2(lon / 6.2831853 * uMacro.x, (0.5 - lat / 3.14159265) * uMacro.y);
  vec3 c = planet(m);
  // sun: fixed in screen space for now (upper left), dark side dimmed
  float lit = clamp(dot(n, normalize(uSun)) * 1.4 + 0.35, 0.0, 1.0);
  lit = mix(1.0, lit, uNight);
  c *= mix(0.18, 1.05, lit);
  c += vec3(0.3,0.5,0.9) * pow(1.0 - n.z, 3.0) * 0.45;   // atmosphere rim
  o = vec4(c, uAlpha);
}`;

export function createRenderer(canvas, opts = {}) {
  const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: false, alpha: false, preserveDrawingBuffer: !!opts.preserve });
  if (!gl) throw new Error('This browser does not support WebGL2.');
  const prog = (fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'aPos'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let k = 0; k < n; k++) { const info = gl.getActiveUniform(p, k); u[info.name] = gl.getUniformLocation(p, info.name); }
    return { p, u };
  };
  const quad = prog(FS_QUAD), macroP = prog(FS_MACRO), globeP = prog(FS_GLOBE);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const tex = (w, h, data, filter, fmt = gl.RGBA) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt === gl.RED ? gl.R8 : gl.RGBA8, w, h, 0, fmt, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };

  let macro = null, biomeTex = null, elevTex = null, siteTex = null;
  /** Upload the macro map. biomeRgb: [[r,g,b], ...] per biome id. */
  function setMacro(m, biomeRgb) {
    macro = m;
    const N = m.mw * m.mh, col = new Uint8Array(N * 4), el = new Uint8Array(N), si = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      let [r, g, b] = biomeRgb[m.biome[i]];
      if (m.river[i]) { r = 58; g = 112; b = 178; }
      col[i * 4] = r; col[i * 4 + 1] = g; col[i * 4 + 2] = b; col[i * 4 + 3] = 255;
      el[i] = Math.max(0, Math.min(255, Math.round(m.elev[i] / Math.max(m.top, 1e-6) * 255)));
      si[i] = Math.round(m.site[i] * 255);
    }
    biomeTex = tex(m.mw, m.mh, col, gl.NEAREST);
    elevTex = tex(m.mw, m.mh, el, gl.LINEAR, gl.RED);
    siteTex = tex(m.mw, m.mh, si, gl.LINEAR, gl.RED);
  }

  const chunkTex = new Map();      // key → { t, version }
  function setChunkImage(key, w, h, rgba) {
    let e = chunkTex.get(key);
    if (!e) { e = { t: tex(w, h, rgba, gl.NEAREST) }; chunkTex.set(key, e); return; }
    gl.bindTexture(gl.TEXTURE_2D, e.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
  }
  function dropChunk(key) { const e = chunkTex.get(key); if (e) { gl.deleteTexture(e.t); chunkTex.delete(key); } }

  function bindMacro(P) {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, biomeTex); gl.uniform1i(P.u.uBiome, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, elevTex); gl.uniform1i(P.u.uElev, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, siteTex); gl.uniform1i(P.u.uSite, 2);
    gl.uniform2f(P.u.uMacro, macro.mw, macro.mh);
    gl.uniform1f(P.u.uSea, macro.sea / Math.max(macro.top, 1e-6));
  }

  /**
   * Draw a frame. view = { cam: {x, y, ppc}, chunks: [{ key, gx, gy, w, h }] in draw order, globe: 0..1,
   *   sites: bool, night: 0..1, sun: [x,y,z] }
   */
  function draw(view) {
    const dpr = view.dpr || 1;
    const W = canvas.width, H = canvas.height;
    gl.viewport(0, 0, W, H);
    gl.clearColor(0.03, 0.035, 0.06, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    if (!macro) return;
    const { x: camX, y: camY } = view.cam;
    const ppc = view.cam.ppc * dpr;
    const globe = view.globe || 0;
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    if (globe < 1) {
      gl.useProgram(macroP.p); bindMacro(macroP);
      gl.uniform4f(macroP.u.uRect, -1, -1, 2, 2);
      gl.uniform2f(macroP.u.uView, W, H); gl.uniform2f(macroP.u.uCam, camX, camY);
      gl.uniform1f(macroP.u.uPpc, ppc); gl.uniform1f(macroP.u.uCell, macro.macroCell);
      gl.uniform1f(macroP.u.uAlpha, 1); gl.uniform1f(macroP.u.uShowSites, view.sites ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (view.chunks?.length) {
        gl.useProgram(quad.p); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(quad.u.uTex, 0);
        gl.uniform1f(quad.u.uAlpha, view.chunkAlpha ?? 1);
        const t = view.tint || [1, 1, 1]; gl.uniform3f(quad.u.uTint, t[0], t[1], t[2]);
        for (const c of view.chunks) {
          const e = chunkTex.get(c.key); if (!e) continue;
          const sx = (c.gx - camX) * ppc + W / 2, sy = (c.gy - camY) * ppc + H / 2;
          const sw = c.w * ppc, sh = c.h * ppc;
          if (sx > W || sy > H || sx + sw < 0 || sy + sh < 0) continue;
          gl.bindTexture(gl.TEXTURE_2D, e.t);
          gl.uniform4f(quad.u.uRect, sx / W * 2 - 1, 1 - (sy + sh) / H * 2, sw / W * 2, sh / H * 2);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      }
    }
    if (globe > 0) {
      gl.useProgram(globeP.p); bindMacro(globeP);
      gl.uniform4f(globeP.u.uRect, -1, -1, 2, 2);
      gl.uniform2f(globeP.u.uView, W, H);
      gl.uniform1f(globeP.u.uR, macro.width * ppc / (2 * Math.PI));
      gl.uniform2f(globeP.u.uLonLat, camX / macro.width * Math.PI * 2, (camY / macro.height - 0.5) * Math.PI);
      const s = view.sun || [-0.5, 0.45, 0.75]; gl.uniform3f(globeP.u.uSun, s[0], s[1], s[2]);
      gl.uniform1f(globeP.u.uNight, view.night ?? 1);
      gl.uniform1f(globeP.u.uAlpha, globe); gl.uniform1f(globeP.u.uShowSites, view.sites ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  return { gl, setMacro, setChunkImage, dropChunk, hasChunk: k => chunkTex.has(k), chunkKeys: () => [...chunkTex.keys()], draw };
}
