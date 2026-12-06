// A short graphics-chip test for the first visit (P1 2026-12-05): how long this chip takes for a fixed amount of
// shading (a painted-sky-like noise over 1024×1024 pixels, a few times), so the starting graphics tier is measured
// rather than guessed from the chip's name. ~5.5 ms on the reference RTX 3080 Ti; a slow chip stops after one draw
// (and gets Low). Its own small canvas and context, thrown away after. → { benchMs, gpu } (benchMs null when WebGL is missing)
//   render/frame-pace.js tierFromBench() turns benchMs into a tier; main.js runs it once and keeps the result.
const VS = '#version 300 es\nin vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
const FS = `#version 300 es
precision highp float; uniform float uSeed; out vec4 o;
float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec2 p = gl_FragCoord.xy / 64.0 + uSeed; float a = 0.0, w = 0.5;
  for (int i = 0; i < 24; i++) { a += vn(p) * w; p = p * 1.7 + 3.1; w *= 0.8; }
  o = vec4(a, a * 0.5, 1.0 - a, 1.0);
}`;

export function gpuName() {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER) || '');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch { return ''; }
}

export function runGpuBench({ size = 1024, draws = 6, giveUpMs = 150 } = {}) {
  let gl = null;
  try {
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    gl = c.getContext('webgl2', { antialias: false, depth: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) return { benchMs: null, gpu: gpuName() };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(prog, 0, 'p'); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return { benchMs: null, gpu };
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, size, size);
    const seed = gl.getUniformLocation(prog, 'uSeed'), px = new Uint8Array(4);
    const pass = n => { const t = performance.now(); for (let i = 0; i < n; i++) { gl.uniform1f(seed, i * 0.37); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    gl.viewport(0, 0, 1, 1); pass(1); gl.viewport(0, 0, size, size);   // the shader built on one pixel (a slow build is not a slow chip)
    const warm = pass(1);                                         // one full draw
    if (warm * draws > giveUpMs) return { benchMs: Math.round(warm * draws), gpu, slow: true };   // a slow chip: one draw (+ the build) tells enough
    let best = Infinity;
    for (let k = 0; k < 3; k++) { best = Math.min(best, pass(draws)); if (best > giveUpMs) break; }
    return { benchMs: Math.round(best * 100) / 100, gpu };
  } catch { return { benchMs: null, gpu: gpuName() }; }
  finally { try { gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* gone */ } }
}
