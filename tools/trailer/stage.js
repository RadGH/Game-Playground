// The film stage: Girderfall's own renderer, driven by a recorded take instead of the live physics. It draws one exact
// film frame at a time (never in real time), so nothing stutters: any size, any speed, a camera that goes where the shot
// says, and motion blur made the way a camera does it (several moments inside one frame, averaged in linear light).
import * as THREE from 'three';
import { timeMap } from './timemap.mjs';
import { createView, LOOKS } from '../../prototypes/girderfall/js/render/view.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// a shot may tune the light (`light`: any of the look's numbers, e.g. azim = where the sun stands) and the glow (`glow`, 1 = the game's)
let glow = 1; const looks0 = structuredClone(LOOKS), bloomRender = UnrealBloomPass.prototype.render;
UnrealBloomPass.prototype.render = function (...a) { const s = this.strength; this.strength = s * glow; bloomRender.apply(this, a); this.strength = s; };
const canvas = document.getElementById('view');
let seed = 1; Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };   // (the same picture every time)
const view = createView(canvas, { dustScale: () => 1 }), { renderer, scene, camera, cam } = view;
let jx = 0, jy = 0; const vo = camera.setViewOffset.bind(camera); camera.setViewOffset = (W, H, x, y, w, h) => vo(W, H, x + jx, y + jy, w, h);

// ---- the averaging: each sub-picture is copied off the canvas and added up in linear light
let acc = null, copy = null, outRT = null, size = null;
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene().add(quad), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false;
const vs = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const addMat = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, w: { value: 1 } }, vertexShader: vs, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, fragmentShader: 'uniform sampler2D t; uniform float w; varying vec2 u; void main(){ vec3 c = texture2D(t, u).rgb; gl_FragColor = vec4(pow(c, vec3(2.2)) * w, w); }' });
const outMat = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, sat: { value: 1 }, con: { value: 1 }, lift: { value: 0 } }, vertexShader: vs, depthTest: false, depthWrite: false, fragmentShader: `uniform sampler2D t; uniform float sat, con, lift; varying vec2 u; void main(){ vec3 c = pow(max(texture2D(t, u).rgb, 0.), vec3(1. / 2.2)); float l = dot(c, vec3(.299, .587, .114)); c = mix(vec3(l), c, sat); c = (c - .42) * con + .42 + lift;
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); gl_FragColor = vec4(clamp(c, 0., 1.) + (n - .5) / 255., 1.); }` });
function buffers(W, H) {
  if (size?.[0] === W && size[1] === H) return; for (const x of [acc, copy, outRT]) x?.dispose(); size = [W, H];
  acc = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthBuffer: false }); outRT = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
  copy = new THREE.FramebufferTexture(W, H); addMat.uniforms.t.value = copy; outMat.uniforms.t.value = acc.texture;
}
const pass = (mat, rt, clear) => { const ac = renderer.autoClear, tm = renderer.toneMapping; renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping; quad.material = mat; renderer.setRenderTarget(rt); if (clear) { renderer.setClearColor(0, 0); renderer.clear(); } renderer.render(qs, qc); renderer.setRenderTarget(null); renderer.autoClear = ac; renderer.toneMapping = tm; };

const takes = new Map();
async function getTake(id) {
  if (!takes.has(id)) { takes.clear(); const [j, b] = await Promise.all([fetch(`/takes/${id}.json`).then(r => r.json()), fetch(`/takes/${id}.bin`).then(r => r.arrayBuffer())]); j.bin = new Float32Array(b); takes.set(id, j); }
  return takes.get(id);
}
// ---- the camera: keys { t, at: [x, y, z], look: [x, y, z], fov, roll }, smooth through all of them
const herm = (a, b, c, d, k, ta, tb, tc, td) => { const m1 = tc > ta ? (c - a) / (tc - ta) : 0, m2 = td > tb ? (d - b) / (td - tb) : 0, h = tc - tb, k2 = k * k, k3 = k2 * k; return (2 * k3 - 3 * k2 + 1) * b + (k3 - 2 * k2 + k) * h * m1 + (-2 * k3 + 3 * k2) * c + (k3 - k2) * h * m2; };
function camAt(keys, t) {
  if (keys.length === 1) return keys[0];
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const B = keys[i], C = keys[i + 1], A = keys[i - 1] || B, D = keys[i + 2] || C; let k = Math.max(0, Math.min(1, (t - B.t) / (C.t - B.t))); if (C.ease) k = k * k * (3 - 2 * k);
  const f = (g, s) => herm(g(A, s), g(B, s), g(C, s), g(D, s), k, A.t, B.t, C.t, D.t), num = (n, d) => { const g = q => q[n] ?? d; return keys.length === 2 ? g(B) + (g(C) - g(B)) * k : f(g); };
  const vec = n => [0, 1, 2].map(j => (keys.length === 2 ? B[n][j] + (C[n][j] - B[n][j]) * k : f(q => q[n][j])));
  return { at: vec('at'), look: vec('look'), fov: num('fov', 42), roll: num('roll', 0) };
}
const shot = {}; let P = null;
/** Set up a shot: load the take, run it silently to its start (with the dust of the last seconds in the air). */
window.setup = async (S, o) => {
  const T = await getTake(S.take); seed = S.seed || 7;
  const g = { base: 'high', shadows: 'soft', particles: 'many', ...(o.draft ? { ao: false } : {}) };
  view.setGraphics(g); let sun = null; scene.traverse(x => { if (x.isDirectionalLight) sun = x; });
  if (!o.draft) { sun.shadow.mapSize.set(6144, 6144); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  const L = T.level, lk = S.look || L.look || 'golden'; Object.assign(LOOKS[lk], looks0[lk], S.light || {}); glow = S.glow ?? 0.8;
  view.reset({ half: L.half || 34, look: S.look || L.look || 'golden', seed: S.city || 3, goals: [], zones: [], tall: L.tall || 0 });
  if (S.shadow) { const c = sun.shadow.camera; [c.left, c.right, c.top, c.bottom] = [-S.shadow, S.shadow, S.shadow, -S.shadow]; c.updateProjectionMatrix(); }
  const slice = ([a, n]) => T.bin.subarray(a, a + n);
  view.fx.muted = true; view.apply(T.load.events); view.snapPoses(slice(T.load.poses)); view.setExtras(T.load.extras);
  buffers(canvas.width, canvas.height);
  P = { S, T, map: timeMap(S), slice, i: 0, s: 0, clock: 0, last: null };
  view.shakeOn = true; view.shakeScale = S.shake ?? 0.7; outMat.uniforms.sat.value = S.sat ?? 1.06; outMat.uniforms.con.value = S.con ?? 1.06; outMat.uniforms.lift.value = S.lift ?? 0;
  aim(0); view.update(0, 0);
  // the run-up: everything before the shot; effects only for its last 5 s, one step at a time, without drawing
  const start = P.map.at(0), fr = T.frames, step = view.fx.update;
  while (P.i < fr.length && fr[P.i].t <= start) { const f = fr[P.i++], live = f.t > start - 5; view.fx.muted = !live; view.apply(f.events); if (f.poses[1]) view.snapPoses(slice(f.poses)); view.setExtras(f.extras); if (live && f.poses[1]) { P.clock += 1 / 60; step(1 / 60, P.clock); } }
  view.fx.muted = false; cam.trauma = 0; P.s = start; if (P.i < fr.length) next();
  return { frames: Math.round(S.dur * o.fps) };
};
function next() { const f = P.T.frames[P.i]; if (P.last) view.snapPoses(P.last); view.apply(f.events); const p = P.slice(f.poses); if (p.length) { const prev = P.i ? P.T.frames[P.i - 1].t : 0; view.setPoses(p, Math.max(1e-3, f.t - prev), prev * 1000); P.last = p; } view.setExtras(f.extras); P.i++; }
function aim(t, k = 0, n = 1) {
  const c = camAt(P.S.cam, t); let [x, y, z] = c.at;
  if (P.S.aperture && n > 1) { const a = k * 2.39996, r = Math.sqrt((k + 0.5) / n) * P.S.aperture, f = new THREE.Vector3(c.look[0] - x, c.look[1] - y, c.look[2] - z).normalize(), s = new THREE.Vector3().crossVectors(f, camera.up).normalize(), u = new THREE.Vector3().crossVectors(s, f); x += (s.x * Math.cos(a) + u.x * Math.sin(a)) * r; y += u.y * Math.sin(a) * r; z += (s.z * Math.cos(a) + u.z * Math.sin(a)) * r; }   // (a real lens: what the camera looks at is sharp, the rest melts)
  if (P.S.hand) { const h = P.S.hand, w = P.S.seed || 3; x += Math.sin(t * 1.7 + w) * 0.12 * h; y += (Math.sin(t * 2.3 + w * 2) + Math.sin(t * 1.1)) * 0.07 * h; }
  const dx = x - c.look[0], dy = y - c.look[1], dz = z - c.look[2], d = Math.hypot(dx, dy, dz);
  cam.auto = 0; cam.min = 0.1; cam.target.set(...c.look); cam.tTarget.copy(cam.target); cam.dist = cam.tDist = d; cam.yaw = cam.tYaw = Math.atan2(dx, dz); cam.pitch = cam.tPitch = Math.asin(dy / d);
  camera.fov = c.fov; camera.up.set(Math.sin(c.roll || 0), Math.cos(c.roll || 0), 0);
}
function advance(t, k, n) {
  const s = Math.max(P.s, P.map.at(t)), F = P.T.frames;
  while (P.i < F.length && F[P.i - 1] && F[P.i - 1].t <= s) next();
  const dt = s - P.s; P.s = s; jx = n > 1 ? ((k * 0.7549) % 1) - 0.5 : 0; jy = n > 1 ? ((k * 0.5698) % 1) - 0.5 : 0;
  aim(t, k, n); view.shadeAll = k === 0; view.update(dt, s * 1000);
}
/** Draw film frame i. Returns nothing: read it with grab(). */
window.frame = (i, o) => {
  const n = P.S.subs || o.subs || 1, sh = P.S.shutter ?? 0.5;
  for (let k = 0; k < n; k++) { advance((i + (n > 1 ? sh * k / n : 0)) / o.fps, k, n); renderer.copyFramebufferToTexture(copy); addMat.uniforms.w.value = 1 / n; pass(addMat, acc, k === 0); }
  pass(outMat, outRT, true);
};
// The finished frame goes out as YUV 4:2:0 (what the encoder wants anyway: a third of the bytes), packed by the graphics card
// into one picture W/4 x 1.5H, and posted in a few parts at once (one big post is slow in Chrome).
const yuvMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { t: { value: null }, s: { value: new THREE.Vector2() } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', depthTest: false, depthWrite: false, fragmentShader: `precision highp float; uniform sampler2D t; uniform vec2 s; out vec4 o;
  vec3 px(int x, int y){ return texelFetch(t, ivec2(x, int(s.y) - 1 - y), 0).rgb; }
  float Y(vec3 c){ return (16. + 219. * dot(c, vec3(.2126, .7152, .0722))) / 255.; }
  float C(int n, bool v){ int hw = int(s.x) / 2, x = (n % hw) * 2, y = (n / hw) * 2; vec3 c = (px(x, y) + px(x + 1, y) + px(x, y + 1) + px(x + 1, y + 1)) / 4.; float l = dot(c, vec3(.2126, .7152, .0722)); return (128. + 224. * (v ? (c.r - l) / 1.5748 : (c.b - l) / 1.8556)) / 255.; }
  void main(){ ivec2 f = ivec2(gl_FragCoord.xy); int W = int(s.x), H = int(s.y), x = f.x * 4, y = f.y;
    if (y < H) { o = vec4(Y(px(x, y)), Y(px(x + 1, y)), Y(px(x + 2, y)), Y(px(x + 3, y))); return; }
    bool v = y >= H + H / 4; int n = (y - H - (v ? H / 4 : 0)) * W + x; o = vec4(C(n, v), C(n + 1, v), C(n + 2, v), C(n + 3, v)); }` });
let yuvRT = null, buf = null;
window.send = async (url, parts = 6) => {
  const [W, H] = size, w = W / 4, h = H * 1.5, len = W * h; if (yuvRT?.width !== w || yuvRT.height !== h) { yuvRT?.dispose(); yuvRT = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }); buf = new Uint8Array(len); }
  yuvMat.uniforms.t.value = outRT.texture; yuvMat.uniforms.s.value.set(W, H); pass(yuvMat, yuvRT, true); renderer.readRenderTargetPixels(yuvRT, 0, 0, w, h, buf);
  const step = Math.ceil(len / parts); await Promise.all(Array.from({ length: parts }, (_, k) => fetch(`${url}?at=${k * step}&len=${len}`, { method: 'POST', body: buf.slice(k * step, Math.min(len, (k + 1) * step)) })));
};
window.jpg = () => { const [W, H] = size; const b = new Uint8ClampedArray(W * H * 4); renderer.readRenderTargetPixels(outRT, 0, 0, W, H, b); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); const im = x.createImageData(W, H); for (let y = 0; y < H; y++) im.data.set(b.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); x.putImageData(im, 0, 0); return c.toDataURL('image/jpeg', 0.8); };
window.view = view; window.ready = true;
