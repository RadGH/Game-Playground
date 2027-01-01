// The land: ground (blended painted tiles, sharp cliffs), water, and what a player has not seen yet.
// Map units -> metres: 32 to 1. Map x stays x, map y (north) becomes -z, so north is up on screen.
import * as THREE from 'three';
import { bytes } from '../sim/grid.js';
export const M = 1 / 32;
export class Ground {
  constructor(map, tex, info) {
    this.map = map; this.w = map.w; this.h = map.h; this.n = map.w - 1; this.ox = map.origin[0]; this.oy = map.origin[1];
    const i16 = b => { const u = bytes(b); return new Int16Array(u.buffer, u.byteOffset, u.byteLength / 2); }; this.heights = i16(map.heights); this.water = i16(map.water); this.tiles = bytes(map.tiles); this.layers = bytes(map.layers); this.ramps = bytes(map.ramps);
    this.sight = new Uint8Array(this.n * this.n); this.fogNow = new Float32Array(this.n * this.n); this.fogData = new Uint8Array(this.n * this.n); this.fog = new THREE.DataTexture(this.fogData, this.n, this.n, THREE.RedFormat); this.fog.magFilter = this.fog.minFilter = THREE.LinearFilter; this.fog.unpackAlignment = 1; this.fog.needsUpdate = true;
    this.shared = { uFog: { value: this.fog }, uFogBox: { value: new THREE.Vector4(this.ox * M, -this.oy * M, 1 / (this.n * 4), 0) }, uTime: { value: 0 }, uNight: { value: 0 } };
    this.group = new THREE.Group(); this.tex = tex; this.info = info; this.way = tex.image.depth - 1; this.roads = new Uint8Array((this.n * 4 + 1) ** 2); this.build();
  }
  // Drawn height at a map place, in metres. Cliffs are pulled steep; ramps and rolling ground stay smooth.
  y(x, y) {
    const fx = Math.max(0, Math.min(this.w - 1.001, (x - this.ox) / 128)), fy = Math.max(0, Math.min(this.h - 1.001, (y - this.oy) / 128)), i = fx | 0, j = fy | 0, k = j * this.w + i, W = this.w, L = this.layers, R = this.ramps; let u = fx - i, v = fy - j;
    if ((L[k] !== L[k + 1] || L[k] !== L[k + W] || L[k] !== L[k + W + 1]) && !(R[k] && R[k + 1] && R[k + W] && R[k + W + 1])) { const s = t => { t = Math.max(0, Math.min(1, (t - .32) / .36)); return t * t * (3 - 2 * t); }; u = s(u); v = s(v); }
    const H = this.heights; return ((H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + W] * (1 - u) + H[k + W + 1] * u) * v) * M;
  }
  waterY(x, y) { const i = Math.max(0, Math.min(this.w - 1, Math.round((x - this.ox) / 128))), j = Math.max(0, Math.min(this.h - 1, Math.round((y - this.oy) / 128))), v = this.water[j * this.w + i]; return v === -32768 ? -999 : v * M; }
  stand(x, y) { return Math.max(this.y(x, y), this.waterY(x, y) - .9); }          // people wade, they don't walk on the bottom
  pos(x, y, out = new THREE.Vector3()) { return out.set(x * M, this.y(x, y), -y * M); }
  build() {
    const SUB = 4, C = 16, W = this.w, idx = new THREE.DataTexture(new Uint8Array(this.tiles), W, this.h, THREE.RedFormat); idx.magFilter = idx.minFilter = THREE.NearestFilter; idx.unpackAlignment = 1; idx.needsUpdate = true;
    const rn = this.n * 4 + 1; this.roadTex = new THREE.DataTexture(this.roads, rn, rn, THREE.RedFormat); this.roadTex.magFilter = this.roadTex.minFilter = THREE.LinearFilter; this.roadTex.unpackAlignment = 1; this.roadTex.needsUpdate = true;
    const mat = this.mat = new THREE.MeshLambertMaterial({ color: 0xffffff }); mat.onBeforeCompile = s => { Object.assign(s.uniforms, this.shared, { uTiles: { value: this.tex }, uIdx: { value: idx }, uRoad: { value: this.roadTex }, uN: { value: W }, uRock: { value: Float32Array.from({ length: 32 }, (_, i) => this.map.cliffs?.[i] ?? Math.max(0, this.map.ground.indexOf('rock'))) }, uWay: { value: this.way }, uPave: { value: this.map.land ? this.map.ground.indexOf('black-stone') : -1 } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vN = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        precision highp sampler2DArray; uniform sampler2DArray uTiles; uniform sampler2D uIdx, uFog, uRoad; uniform vec4 uFogBox; uniform float uN, uNight, uRock[32], uWay, uPave; varying vec3 vW; varying vec3 vN;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
        vec3 tile(float k, vec2 uv){ return texture(uTiles, vec3(uv, k)).rgb; }
        vec3 soil(float k, vec2 p, float m){ return k == uPave ? texture(uTiles, vec3(p / 8., k)).rgb : mix(texture(uTiles, vec3(p / 8.3, k)).rgb, texture(uTiles, vec3(mat2(.80, .60, -.60, .80) * p / 11.7 + .37, k)).rgb, m); }`).replace('#include <map_fragment>', `
        vec2 g = vec2(vW.x - uFogBox.x, uFogBox.y - vW.z) / 4.; vec2 wob = (vec2(vn(vW.xz*.55), vn(vW.xz*.55+31.)) - .5) * .55 + (vec2(vn(vW.xz*1.9), vn(vW.xz*1.9+17.)) - .5) * .22; vec2 q = clamp(g + wob, vec2(0.), vec2(uN - 1.001)), i0 = floor(q), f = q - i0; f = smoothstep(.3, .7, f);
        float m = smoothstep(.38, .62, vn(vW.xz * .11 + 4.)); float a = floor(texelFetch(uIdx, ivec2(i0), 0).r * 255. + .5), b = floor(texelFetch(uIdx, ivec2(i0) + ivec2(1,0), 0).r * 255. + .5), c = floor(texelFetch(uIdx, ivec2(i0) + ivec2(0,1), 0).r * 255. + .5), d = floor(texelFetch(uIdx, ivec2(i0) + ivec2(1,1), 0).r * 255. + .5);
        vec3 col = mix(mix(soil(a, vW.xz, m), soil(b, vW.xz, m), f.x), mix(soil(c, vW.xz, m), soil(d, vW.xz, m), f.x), f.y); float big = vn(vW.xz * .045) * .6 + vn(vW.xz * .16 + 9.) * .4; col *= .84 + .34 * big;
        float rd = texture2D(uRoad, (g * 4. + .5) / (uN * 4. - 3.)).r + (vn(vW.xz * 2.3) - .5) * .3; float edge = smoothstep(.38, .5, rd); col = mix(col * mix(1., .72, smoothstep(.2, .45, rd)), tile(uWay, vW.xz / 4.), edge);
        float steep = smoothstep(.80, .62, vN.y); if (steep > .01) { vec3 w = abs(vN); float rock = uRock[int(f.x > .5 ? f.y > .5 ? d : b : f.y > .5 ? c : a)]; vec3 rk = (tile(rock, vW.zy / 6.) * w.x + tile(rock, vW.xy / 6.) * w.z) / (w.x + w.z); rk *= .82 + .3 * vn(vec2(vW.y * 1.3, (vW.x + vW.z) * .15)); rk = mix(rk, rk * vec3(1.1, 1., .86), big); col = mix(col, rk * 1.08, steep); }
        diffuseColor.rgb = col * col;`).replace('#include <opaque_fragment>', `#include <opaque_fragment>\n float seen = texture2D(uFog, vec2(vW.x - uFogBox.x, uFogBox.y - vW.z) * uFogBox.z).r; gl_FragColor.rgb = mix(vec3(.012,.016,.024), gl_FragColor.rgb, seen);`); };
    this.chunks = []; for (let cj = 0; cj < this.n; cj += C) for (let ci = 0; ci < this.n; ci += C) {
      const q = C * SUB, s = q + 1, P = new Float32Array(s * s * 3), N = new Float32Array(s * s * 3), I = new Uint32Array(q * q * 6), e = 128 / SUB; let o = 0;
      for (let j = 0; j < s; j++) for (let i = 0; i < s; i++, o += 3) { const x = this.ox + ci * 128 + i * e, y = this.oy + cj * 128 + j * e; P[o] = x * M; P[o + 1] = this.y(x, y); P[o + 2] = -y * M; const dx = (this.y(x + 12, y) - this.y(x - 12, y)) / (24 * M), dy = (this.y(x, y + 12) - this.y(x, y - 12)) / (24 * M), l = Math.hypot(dx, dy, 1); N[o] = -dx / l; N[o + 1] = 1 / l; N[o + 2] = dy / l; }
      o = 0; for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const a = j * s + i; I[o++] = a; I[o++] = a + 1; I[o++] = a + s; I[o++] = a + 1; I[o++] = a + s + 1; I[o++] = a + s; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setIndex(new THREE.BufferAttribute(I, 1)); const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); this.chunks.push(m);
    } this.buildWater();
  }
  buildWater() {
    const P = [], D = [], I = [], W = this.w, wet = k => this.water[k] !== -32768; const at = new Map(), v = (i, j, lv) => { const k = j * W + i, key = k * 64 + Math.round(lv); let n = at.get(key); if (n === undefined) { n = P.length / 3; at.set(key, n); P.push((this.ox + i * 128) * M, lv, -(this.oy + j * 128) * M); D.push(lv - this.heights[k] * M); } return n; };
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) { const ks = [j * W + i, j * W + i + 1, (j + 1) * W + i, (j + 1) * W + i + 1].filter(wet); if (!ks.length) continue; const lv = Math.max(...ks.map(k => this.water[k])) * M; if (Math.min(...[0, 1, W, W + 1].map(o => this.heights[j * W + i + o])) * M > lv + .05) continue; const a = v(i, j, lv), b = v(i + 1, j, lv), c = v(i, j + 1, lv), d = v(i + 1, j + 1, lv); I.push(a, b, c, b, d, c); }
    if (!I.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aDeep', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I);
    this.waterMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...this.shared, uSun: { value: new THREE.Vector3(.4, .8, .3) }, uLight: { value: new THREE.Color(1, 1, 1) } }, vertexShader: `attribute float aDeep; varying float vD; varying vec3 vW; void main(){ vD = aDeep; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`, fragmentShader: `uniform sampler2D uFog; uniform vec4 uFogBox; uniform float uTime; uniform vec3 uSun, uLight; varying float vD; varying vec3 vW;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
      float wave(vec2 p){ return vn(p*.7 + uTime*vec2(.22,.13)) + .5*vn(p*1.7 - uTime*vec2(.18,.3)) + .25*vn(p*4.1 + uTime*vec2(.5,-.2)); }
      void main(){ vec2 p = vW.xz; float e = .12, w = wave(p); vec3 n = normalize(vec3(w - wave(p+vec2(e,0)), .55, w - wave(p+vec2(0,e)))); vec3 v = normalize(cameraPosition - vW); float fr = .03 + .55*pow(1. - max(dot(v, n), 0.), 4.); float d = max(vD, 0.); vec3 col = mix(vec3(.16,.42,.42), vec3(.03,.15,.24), smoothstep(.2, 3.6, d)); col = mix(col, vec3(.5,.66,.78), fr);
      float gl = pow(max(dot(reflect(-uSun, n), v), 0.), 90.); float foam = smoothstep(.62, .3, d + .28*sin(uTime*1.1 + d*7.) * .5 + (vn(p*2.6 + uTime*.2) - .5)*.55); col = mix(col, vec3(.86,.93,.93), foam*.6); col = col*uLight + gl*.7*uLight; float a = mix(.5, .93, smoothstep(0., 2.4, d)) * smoothstep(-.12, .1, vD + .1); float seen = texture2D(uFog, vec2(vW.x - uFogBox.x, uFogBox.y - vW.z) * uFogBox.z).r; gl_FragColor = vec4(mix(vec3(.012,.016,.024), col, seen), max(a, 1. - smoothstep(0., .2, seen))); gl_FragColor.rgb = pow(gl_FragColor.rgb, vec3(1./1.15));
      }` }); const m = new THREE.Mesh(g, this.waterMat); m.renderOrder = 2; m.matrixAutoUpdate = false; this.group.add(m);
  }
  road(x, y, on = 1) { const rn = this.n * 4 + 1, cx = Math.round((x - this.ox) / 32), cy = Math.round((y - this.oy) / 32); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = cx + i, Y = cy + j; if (X >= 0 && Y >= 0 && X < rn && Y < rn) this.roads[Y * rn + X] = on ? Math.max(this.roads[Y * rn + X], i && j ? 150 : 255) : 0; } this.roadTex.needsUpdate = true; }
  setSight(a) { this.sight = a; this.fogMoving = true; }
  sees(x, y) { const i = Math.floor((x - this.ox) / 128), j = Math.floor((y - this.oy) / 128); return this.sight[j * this.n + i] ?? 0; }
  tick(dt, t) { this.shared.uTime.value = t; if (!this.fogMoving) return; const k = Math.min(1, dt * 5), n = this.n * this.n; let moving = false; for (let i = 0; i < n; i++) { const to = this.sight[i] === 2 ? 255 : this.sight[i] ? 118 : 0, d = to - this.fogNow[i]; if (d) { this.fogNow[i] = Math.abs(d) < 2 ? to : this.fogNow[i] + d * k; this.fogData[i] = this.fogNow[i]; moving = true; } } this.fogMoving = moving; this.fog.needsUpdate = true; }
}
// The painted tiles this land uses, one layer each, the road last. The second sheet (snow, sand, ash...) is only fetched when a land asks for it.
export async function loadGround(map, base = '') {
  const sheet = async n => { const info = await (await fetch(base + `assets/ground/${n}.json`)).json(), img = await new THREE.ImageLoader().loadAsync(base + `assets/ground/${n}.webp`), S = info.size, cv = document.createElement('canvas'); cv.width = cv.height = S * info.cols; const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0); return { info, S, has: k => info.names.includes(k), get: k => { const at = info.names.indexOf(k); return c.getImageData(at % info.cols * S, Math.floor(at / info.cols) * S, S, S).data; } }; };
  const sheets = [await sheet('ground')], order = [...map.ground, ...Array(Math.max(0, 15 - map.ground.length)).fill('rock'), 'road'], S = sheets[0].S; if (order.some(n => !sheets[0].has(n))) sheets.push(await sheet('ground-2')); const data = new Uint8Array(S * S * 4 * order.length), info = { ...sheets[0].info, mean: Object.assign({}, ...sheets.map(q => q.info.mean)) };
  order.forEach((n, k) => data.set((sheets.find(q => q.has(n)) ?? sheets[0]).get(sheets.some(q => q.has(n)) ? n : 'rock'), k * S * S * 4)); const t = new THREE.DataArrayTexture(data, S, S, order.length); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return new Ground(map, t, info);
}
