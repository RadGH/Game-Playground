// Girderfall — everything that flies, burns, glints or stains: lit smoke and dust that roll and linger, fire, sparks,
// small rubble, glass shards (each pane cracks from where it was hit), scorch marks, shock rings and two flash lights.
// All of it is drawn in a handful of draws and simulated here on the page (it never touches the physics).
// Counts follow the picture quality (caps), never the kind of effect: a phone gets every effect, with fewer pieces.
import * as THREE from 'three';

const CAPS = {
  low: { smoke: 220, sparks: 120, bits: 260, tris: 900, spokes: 6, rings: 2 },
  medium: { smoke: 480, sparks: 260, bits: 600, tris: 2600, spokes: 8, rings: 3 },
  high: { smoke: 900, sparks: 420, bits: 1200, tris: 5200, spokes: 10, rings: 3 },
};
export const MAT_COLOR = { concrete: [0.62, 0.61, 0.58], brick: [0.56, 0.3, 0.22], wood: [0.55, 0.4, 0.24], steel: [0.3, 0.36, 0.42], glass: [0.8, 0.92, 0.95] };
const DUST_COLOR = { concrete: [0.78, 0.76, 0.72], brick: [0.74, 0.52, 0.42], wood: [0.7, 0.6, 0.46], steel: [0.5, 0.5, 0.5], glass: [0.85, 0.9, 0.92] };
/** Smoke never hides the job (owner 2026-12-30): past this many puffs each one thins, and a puff close to the eye fades out. */
const CLEAR = 110, NEAR = [6, 22];
const rand = (a = 1, b) => (b == null ? Math.random() * a : a + Math.random() * (b - a));
const rs = (s = 1) => (Math.random() - 0.5) * 2 * s;

/** Only the part of a buffer that is in use goes to the graphics card (R7). */
const up = (attr, n) => { attr.clearUpdateRanges(); attr.addUpdateRange(0, n); attr.needsUpdate = true; };
export function createFx({ scene, camera, tex, sunDir, quality = 'medium', dustScale = () => 1 }) {
  let caps = CAPS[quality] || CAPS.medium;
  const MAXS = CAPS.high.smoke, MAXP = CAPS.high.sparks, MAXB = CAPS.high.bits, MAXT = CAPS.high.tris;
  const fx = { counts: { smoke: 0, sparks: 0, bits: 0, tris: 0 } };

  // ---------------------------------------------------------------- smoke, dust and fire (one sorted draw)
  const sm = { n: 0, pos: new Float32Array(MAXS * 3), vel: new Float32Array(MAXS * 3), col: new Float32Array(MAXS * 4), size: new Float32Array(MAXS), grow: new Float32Array(MAXS), rot: new Float32Array(MAXS), spin: new Float32Array(MAXS), age: new Float32Array(MAXS), life: new Float32Array(MAXS), alpha: new Float32Array(MAXS), frame: new Float32Array(MAXS), rise: new Float32Array(MAXS), drag: new Float32Array(MAXS), seed: new Float32Array(MAXS), order: new Uint16Array(MAXS), depth: new Float32Array(MAXS) };
  const quad = new THREE.PlaneGeometry(1, 1);
  const sGeo = new THREE.InstancedBufferGeometry(); sGeo.index = quad.index; sGeo.setAttribute('position', quad.getAttribute('position')); sGeo.setAttribute('uv', quad.getAttribute('uv'));
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(MAXS * 3), 3), aParm = new THREE.InstancedBufferAttribute(new Float32Array(MAXS * 4), 4), aCol = new THREE.InstancedBufferAttribute(new Float32Array(MAXS * 4), 4);
  for (const a of [aPos, aParm, aCol]) a.setUsage(THREE.DynamicDrawUsage);
  sGeo.setAttribute('iPos', aPos); sGeo.setAttribute('iParm', aParm); sGeo.setAttribute('iCol', aCol); sGeo.instanceCount = 0;
  const sMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex.puff }, nearFade: { value: new THREE.Vector2(...NEAR) }, sunView: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, sunCol: { value: new THREE.Color(1, 0.86, 0.68) }, skyCol: { value: new THREE.Color(0.42, 0.5, 0.62) }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } },
    vertexShader: `attribute vec3 iPos; attribute vec4 iParm; attribute vec4 iCol; varying vec2 vUv; varying vec4 vCol; varying float vA; varying vec2 vL; varying float vDepth; uniform vec3 sunView; uniform vec2 nearFade;
      void main() { vec4 mv = modelViewMatrix * vec4(iPos, 1.0); float c = cos(iParm.y), s = sin(iParm.y); vec2 p = position.xy; vec2 q = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
        mv.xy += q * iParm.x; float f = iParm.w; vUv = (uv + vec2(mod(f, 2.0), floor(f / 2.0))) * 0.5; vCol = iCol; vA = iParm.z * mix(clamp((-mv.z - nearFade.x) / (nearFade.y - nearFade.x), 0.0, 1.0), 1.0, iCol.a);
        vL = vec2(sunView.x * c + sunView.y * s, -sunView.x * s + sunView.y * c); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 sunCol; uniform vec3 skyCol; uniform vec3 fogColor; uniform float fogDensity; varying vec2 vUv; varying vec4 vCol; varying float vA; varying vec2 vL; varying float vDepth;
      void main() { vec4 t = texture2D(map, vUv); float a = t.a * vA; if (a < 0.004) discard;
        // the puff picture is lit from its upper left: turn that towards where the sun is on screen
        vec2 d = vUv * 2.0 - floor(vUv * 2.0) - 0.5; float side = dot(normalize(vL + 1e-4), d) * 1.3; float lit = clamp(t.r * 0.75 + side * 0.55 + 0.12, 0.0, 1.0);
        vec3 smoke = vCol.rgb * mix(skyCol * 0.5, sunCol * 1.05, lit); vec3 fire = vCol.rgb * (0.45 + t.r * 1.1);
        vec3 col = mix(smoke, fire, vCol.a); float f = 1.0 - exp(-fogDensity * fogDensity * vDepth * vDepth); col = mix(col, fogColor, f * (1.0 - vCol.a));
        gl_FragColor = vec4(col * a, a * (1.0 - vCol.a * 0.85));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const smoke = new THREE.Mesh(sGeo, sMat); smoke.frustumCulled = false; smoke.renderOrder = 20; scene.add(smoke);

  /** One puff. fire: 0 smoke/dust (lit by the sun) .. 1 flame (glows, adds light). */
  fx.puff = ({ at, vel = [0, 0, 0], size = 1, grow = 1, life = 3, color = [0.7, 0.7, 0.7], alpha = 0.6, fire = 0, rise = 0.3, drag = 1.2, spin = 0.3 }) => {
    if (fx.muted) return;
    let i = sm.n;
    if (i >= caps.smoke) { // full: reuse the oldest smoke puff (never a flame)
      let best = -1, bt = -1; for (let k = 0; k < sm.n; k += 3) { const t = sm.age[k] / sm.life[k]; if (t > bt) { bt = t; best = k; } } i = best; if (i < 0) return;
    } else sm.n++;
    sm.pos.set(at, i * 3); sm.vel.set(vel, i * 3); sm.col.set([color[0], color[1], color[2], fire], i * 4);
    sm.size[i] = size; sm.grow[i] = grow; sm.rot[i] = rand(6.28); sm.spin[i] = rs(spin); sm.age[i] = 0; sm.life[i] = life; sm.alpha[i] = alpha; sm.frame[i] = Math.floor(rand(4)); sm.rise[i] = rise; sm.drag[i] = drag; sm.seed[i] = rand(100);
  };

  // ---------------------------------------------------------------- sparks (stretched along their flight)
  const sp = { n: 0, pos: new Float32Array(MAXP * 3), vel: new Float32Array(MAXP * 3), age: new Float32Array(MAXP), life: new Float32Array(MAXP) };
  const pGeo = new THREE.InstancedBufferGeometry(); pGeo.index = quad.index; pGeo.setAttribute('position', quad.getAttribute('position')); pGeo.setAttribute('uv', quad.getAttribute('uv'));
  const pPos = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 3), 3), pVel = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 4), 4);
  pPos.setUsage(THREE.DynamicDrawUsage); pVel.setUsage(THREE.DynamicDrawUsage); pGeo.setAttribute('iPos', pPos); pGeo.setAttribute('iVel', pVel); pGeo.instanceCount = 0;
  const pMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex.spark } },
    vertexShader: `attribute vec3 iPos; attribute vec4 iVel; varying vec2 vUv; varying float vA;
      void main() { vec4 a = modelViewMatrix * vec4(iPos, 1.0); vec4 b = modelViewMatrix * vec4(iPos - iVel.xyz * 0.035, 1.0); vec2 dir = b.xy - a.xy; float l = length(dir); dir = l > 1e-4 ? dir / l : vec2(0.0, 1.0);
        vec2 perp = vec2(-dir.y, dir.x); float w = 0.05 + 0.012 * -a.z * 0.06; vec4 p = mix(a, b, position.x + 0.5); p.xy += perp * position.y * w * 2.0 + dir * (position.x) * w; vUv = uv; vA = iVel.w; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vA; void main() { vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb * t.a * vA * vec3(3.2, 2.2, 1.2), 0.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
  const sparks = new THREE.Mesh(pGeo, pMat); sparks.frustumCulled = false; sparks.renderOrder = 22; scene.add(sparks);
  fx.spark = (at, vel, life = rand(0.4, 1.1)) => { if (fx.muted) return; let i = sp.n; if (i >= caps.sparks) i = Math.floor(rand(caps.sparks)); else sp.n++; sp.pos.set(at, i * 3); sp.vel.set(vel, i * 3); sp.age[i] = 0; sp.life[i] = life; };

  // ---------------------------------------------------------------- small rubble (instanced boxes, bounce and settle)
  const bt = { n: 0, pos: new Float32Array(MAXB * 3), vel: new Float32Array(MAXB * 3), rot: new Float32Array(MAXB * 4), av: new Float32Array(MAXB * 3), size: new Float32Array(MAXB * 3), age: new Float32Array(MAXB), life: new Float32Array(MAXB), rest: new Uint8Array(MAXB) };
  const bMat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, map: tex.concrete.map });
  const bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bMat, MAXB); bits.count = 0; bits.frustumCulled = false; bits.castShadow = true; bits.receiveShadow = true;
  bits.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bits.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(bits);
  const tmpC = new THREE.Color(), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpQ2 = new THREE.Quaternion();
  fx.bit = (at, vel, m = 'concrete', size = rand(0.06, 0.2)) => {
    if (fx.muted) return;
    let i = bt.n; if (i >= caps.bits) i = Math.floor(rand(caps.bits)); else bt.n++;
    bt.pos.set(at, i * 3); bt.vel.set(vel, i * 3); tmpQ.set(rs(), rs(), rs(), rs()).normalize(); bt.rot.set([tmpQ.x, tmpQ.y, tmpQ.z, tmpQ.w], i * 4); bt.av.set([rs(9), rs(9), rs(9)], i * 3);
    const brick = m === 'brick', wood = m === 'wood';
    bt.size.set(brick ? [0.22, 0.07, 0.1] : wood ? [size * 3.5, size * 0.35, size * 0.5] : [size * rand(0.7, 1.5), size * rand(0.5, 1), size * rand(0.7, 1.4)], i * 3);
    bt.age[i] = 0; bt.life[i] = rand(7, 12); bt.rest[i] = 0;
    const c = MAT_COLOR[m] || MAT_COLOR.concrete, k = rand(0.75, 1.2); bits.setColorAt(i, tmpC.setRGB(c[0] * k, c[1] * k, c[2] * k)); bits.instanceColor.needsUpdate = true;
  };

  // ---------------------------------------------------------------- glass shards (triangles that tumble and catch the sun)
  const sh = { n: 0, c: new Float32Array(MAXT * 3), vel: new Float32Array(MAXT * 3), q: new Float32Array(MAXT * 4), av: new Float32Array(MAXT * 3), loc: new Float32Array(MAXT * 9), age: new Float32Array(MAXT), life: new Float32Array(MAXT), rest: new Uint8Array(MAXT), next: 0 };
  const tGeo = new THREE.BufferGeometry(), tPos = new THREE.BufferAttribute(new Float32Array(MAXT * 9), 3), tNor = new THREE.BufferAttribute(new Float32Array(MAXT * 9), 3);
  tPos.setUsage(THREE.DynamicDrawUsage); tNor.setUsage(THREE.DynamicDrawUsage); tGeo.setAttribute('position', tPos); tGeo.setAttribute('normal', tNor); tGeo.setDrawRange(0, 0);
  const tMat = new THREE.MeshStandardMaterial({ color: 0x8fb9c4, metalness: 0.0, roughness: 0.12, envMapIntensity: 0.9, side: THREE.DoubleSide, transparent: true, opacity: 0.62 });
  const shards = new THREE.Mesh(tGeo, tMat); shards.frustumCulled = false; shards.renderOrder = 12; scene.add(shards);
  /** A triangle of glass: three world points, a velocity and a spin. */
  function shard(p0, p1, p2, vel, spin) {
    if (fx.muted) return;
    let i = sh.n; if (i >= caps.tris) { i = sh.next; sh.next = (sh.next + 1) % caps.tris; } else sh.n++;
    const cx = (p0[0] + p1[0] + p2[0]) / 3, cy = (p0[1] + p1[1] + p2[1]) / 3, cz = (p0[2] + p1[2] + p2[2]) / 3;
    sh.c.set([cx, cy, cz], i * 3); sh.vel.set(vel, i * 3); sh.q.set([0, 0, 0, 1], i * 4); sh.av.set(spin, i * 3);
    sh.loc.set([p0[0] - cx, p0[1] - cy, p0[2] - cz, p1[0] - cx, p1[1] - cy, p1[2] - cz, p2[0] - cx, p2[1] - cy, p2[2] - cz], i * 9);
    sh.age[i] = 0; sh.life[i] = rand(5, 9); sh.rest[i] = 0;
  }
  /** Shatter a pane: cracks run out from where it was hit to its edges, ringed twice or three times. */
  fx.shards = true;                                                    // (R5 Graphics menu: Glass shards off = panes vanish in a puff)
  fx.shatter = ({ at, q, size, axis, face = 1, hit = null, vel = [0, 0, 0], push = null }) => {
    if (!fx.shards) { fx.dust(at, 'glass', 0.5, vel, Math.max(size[0], size[2]) * 0.4); return; }
    const w = axis === 2 ? size[0] : size[2], h = size[1], hw = w / 2, hh = h / 2;
    tmpQ.set(q[0], q[1], q[2], q[3]);
    const ex = new THREE.Vector3(axis === 2 ? 1 : 0, 0, axis === 2 ? 0 : 1).applyQuaternion(tmpQ), ey = new THREE.Vector3(0, 1, 0).applyQuaternion(tmpQ), en = new THREE.Vector3(axis === 2 ? 0 : 1, 0, axis === 2 ? 1 : 0).applyQuaternion(tmpQ).multiplyScalar(face);
    let u0 = rs(hw * 0.5), v0 = rs(hh * 0.5);
    if (hit) { const d = tmpV.set(hit[0] - at[0], hit[1] - at[1], hit[2] - at[2]); u0 = Math.max(-hw * 0.8, Math.min(hw * 0.8, d.dot(ex))); v0 = Math.max(-hh * 0.8, Math.min(hh * 0.8, d.dot(ey))); }
    const K = caps.spokes, Rn = caps.rings, pts = [];
    const world = (u, v) => [at[0] + ex.x * u + ey.x * v, at[1] + ex.y * u + ey.y * v, at[2] + ex.z * u + ey.z * v];
    const a0 = rand(6.28);
    for (let k = 0; k < K; k++) {
      const a = a0 + (k + rs(0.3)) / K * 6.283, dx = Math.cos(a), dy = Math.sin(a);
      const tx = dx > 0 ? (hw - u0) / dx : dx < 0 ? (-hw - u0) / dx : 1e9, ty = dy > 0 ? (hh - v0) / dy : dy < 0 ? (-hh - v0) / dy : 1e9, tmax = Math.min(tx, ty);
      const row = []; for (let r = 1; r <= Rn; r++) { const t = r === Rn ? tmax : tmax * (r / Rn) ** 1.4 * rand(0.75, 1.15); row.push([u0 + dx * t, v0 + dy * t]); } pts.push(row);
    }
    const out = push || [en.x * 2.5, en.y * 2.5, en.z * 2.5];
    const fly = (uv) => { const du = uv[0] - u0, dv = uv[1] - v0, l = Math.hypot(du, dv) || 1, s = rand(0.4, 2.2), n = rand(0.4, 1.4); return [vel[0] + out[0] * n + (ex.x * du + ey.x * dv) / l * s + rs(0.6), vel[1] + out[1] * n + (ex.y * du + ey.y * dv) / l * s + rand(-0.2, 1.4), vel[2] + out[2] * n + (ex.z * du + ey.z * dv) / l * s + rs(0.6)]; };
    for (let k = 0; k < K; k++) {
      const A = pts[k], B = pts[(k + 1) % K];
      for (let r = 0; r < Rn; r++) {
        const a1 = A[r], b1 = B[r], mid = [(a1[0] + b1[0]) / 2, (a1[1] + b1[1]) / 2];
        if (r === 0) shard(world(u0, v0), world(...a1), world(...b1), fly(mid), [rs(7), rs(7), rs(7)]);
        else { const a0p = A[r - 1], b0p = B[r - 1]; shard(world(...a0p), world(...a1), world(...b1), fly(mid), [rs(6), rs(6), rs(6)]); shard(world(...a0p), world(...b1), world(...b0p), fly(mid), [rs(6), rs(6), rs(6)]); }
      }
      // the corner of the pane between two spokes that end on different edges
      const ea = A[Rn - 1], eb = B[Rn - 1];
      if (Math.abs(ea[0] - eb[0]) > 1e-3 && Math.abs(ea[1] - eb[1]) > 1e-3) { const cx = Math.abs(Math.abs(ea[0]) - hw) < 1e-3 ? ea[0] : eb[0], cy = Math.abs(Math.abs(ea[1]) - hh) < 1e-3 ? ea[1] : eb[1]; shard(world(...ea), world(cx, cy), world(...eb), fly([cx, cy]), [rs(6), rs(6), rs(6)]); }
    }
    // a glitter of dust-fine glass
    for (let k = 0; k < 4; k++) fx.puff({ at: world(rs(hw), rs(hh)), vel: [vel[0] + out[0] * 0.6 + rs(1), vel[1] + rs(1), vel[2] + out[2] * 0.6 + rs(1)], size: rand(0.5, 1), grow: 1.2, life: rand(0.8, 1.5), color: [0.9, 0.96, 1], alpha: 0.22, rise: -0.6, drag: 2.5 });
  };

  // ---------------------------------------------------------------- scorch marks and dust stains on the ground
  const decalGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mkDecals = (n, color, opacity, order) => { const m = new THREE.InstancedMesh(decalGeo, new THREE.MeshBasicMaterial({ map: tex.scorch, color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), n); m.count = 0; m.frustumCulled = false; m.renderOrder = order; scene.add(m); return { mesh: m, n, next: 0 }; };
  const scorchD = mkDecals(32, 0xffffff, 0.92, 2), stainD = mkDecals(96, 0xd8d2c6, 0.5, 1);
  const decal = (D, at, r) => { const i = D.next % D.n; D.next++; D.mesh.count = Math.min(D.n, D.next); tmpM.compose(tmpV.set(at[0], 0.02 + (i % 7) * 0.002, at[2]), tmpQ.setFromAxisAngle(tmpS.set(0, 1, 0), rand(6.28)), tmpS.set(r * 2, 1, r * 2)); D.mesh.setMatrixAt(i, tmpM); D.mesh.instanceMatrix.needsUpdate = true; };
  fx.scorch = (at, r) => decal(scorchD, at, r);
  fx.stain = (at, r) => decal(stainD, at, r);

  // ---------------------------------------------------------------- shock rings and flashes
  const rings = []; for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(decalGeo, new THREE.MeshBasicMaterial({ map: tex.ring, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = true; m.scale.setScalar(0.001); m.renderOrder = 21; scene.add(m); rings.push({ m, t: 9, r: 1 }); }
  const lights = []; for (let i = 0; i < 2; i++) { const l = new THREE.PointLight(0xffb060, 0, 60, 1.6); l.position.set(0, -50, 0); scene.add(l); lights.push({ l, t: 9, power: 0 }); }
  const emitters = [];

  /** An explosion: flash, fireball, sparks, a rolling smoke column, a shock ring, a scorch mark, flying grit. */
  fx.explosion = (at, power = 1, { fire = 1, sparks: nsp = 1 } = {}) => {
    if (fx.muted) { fx.scorch(at, 1.6 + power * 2.6); return; }
    const L = lights.sort((a, b) => b.t - a.t)[0]; L.t = 0; L.power = 900 * power; L.l.position.set(at[0], at[1] + 1, at[2]); L.l.distance = 30 + 40 * power;
    const Rg = rings.sort((a, b) => b.t - a.t)[0]; Rg.t = 0; Rg.r = 5 + power * 9; Rg.m.position.set(at[0], Math.max(0.06, at[1] * 0.2), at[2]);
    const nf = Math.round(7 + 12 * power * fire);
    for (let i = 0; i < nf; i++) { const d = [rs(), rand(-0.2, 1), rs()], s = rand(2, 9) * (0.6 + power * 0.5); fx.puff({ at: [at[0] + d[0] * 0.3, at[1] + d[1] * 0.3, at[2] + d[2] * 0.3], vel: [d[0] * s, d[1] * s + 1.5, d[2] * s], size: rand(0.8, 1.6) * (0.6 + power * 0.7), grow: 4 + power * 4, life: rand(0.5, 1.1), color: [1.5, rand(0.5, 0.85), 0.14], alpha: 0.85, fire: 1, rise: 3, drag: 3.2, spin: 2 }); }
    const ns = Math.round(5 + 9 * power);
    for (let i = 0; i < ns; i++) { const d = [rs(), rand(-0.1, 1), rs()], s = rand(1.5, 6) * (0.6 + power * 0.6), g = rand(0.16, 0.36); fx.puff({ at: [at[0] + d[0] * 0.5, at[1] + d[1] * 0.5, at[2] + d[2] * 0.5], vel: [d[0] * s, d[1] * s + 1, d[2] * s], size: rand(1, 2) * (0.7 + power * 0.5), grow: rand(0.7, 1.5), life: rand(1.8, 3.6), color: [g, g, g * 1.05], alpha: rand(0.24, 0.42), rise: rand(0.8, 1.8), drag: 1.6, spin: 0.5 }); }
    for (let i = 0; i < Math.round(nsp * (30 + 50 * power)); i++) { const d = [rs(), rand(-0.3, 1.2), rs()], s = rand(6, 22); fx.spark(at, [d[0] * s, d[1] * s, d[2] * s], rand(0.4, 1.3)); }
    for (let i = 0; i < Math.round(14 + 20 * power); i++) { const d = [rs(), rand(0.1, 1.3), rs()], s = rand(4, 14); fx.bit(at, [d[0] * s, d[1] * s, d[2] * s], 'concrete', rand(0.05, 0.14)); }
    fx.scorch(at, 1.6 + power * 2.6);
    if (fire > 0.6) emitters.push({ at: [at[0], Math.max(0.2, at[1] - 0.3), at[2]], t: 0, life: 3 + power * 3, power });
  };
  /** A burst of dust (a part crumbling, a heavy landing): it puffs out and settles; none at all with Dust clouds off. */
  fx.dust = (at, m = 'concrete', amount = 1, vel = [0, 0, 0], spread = 1) => {
    const c = DUST_COLOR[m] || DUST_COLOR.concrete, ds = dustScale(), n = ds > 0 ? Math.max(1, Math.round(amount * 1.4 * ds)) : 0;
    for (let i = 0; i < n; i++) { const k = rand(0.85, 1.1), low = at[1] < 2.5; fx.puff({ at: [at[0] + rs(spread), Math.max(0.3, at[1] + rs(spread * 0.5)), at[2] + rs(spread)], vel: [vel[0] * 0.3 + rs(low ? 3.2 : 1.4) * amount ** 0.3, vel[1] * 0.15 + rand(0.2, 1.2), vel[2] * 0.3 + rs(low ? 3.2 : 1.4) * amount ** 0.3], size: rand(0.8, 1.7) * (0.6 + amount * 0.2), grow: rand(0.6, 1.2), life: rand(1.4, 3.2), color: [c[0] * k, c[1] * k, c[2] * k], alpha: rand(0.2, 0.34), rise: rand(-0.25, 0.1), drag: 1.8, spin: 0.35 }); }
  };
  /** Rubble flying off a broken part. */
  fx.rubble = (at, m, size, vel = [0, 0, 0], n = 8) => { for (let i = 0; i < n; i++) fx.bit([at[0] + rs(size[0] / 2), at[1] + rs(size[1] / 2), at[2] + rs(size[2] / 2)], [vel[0] + rs(3), vel[1] + rand(-1, 3), vel[2] + rs(3)], m); };
  fx.sparks = (at, n = 10, dir = [0, 1, 0], speed = 8) => { for (let i = 0; i < n; i++) fx.spark(at, [dir[0] * speed * rand(0.3, 1) + rs(speed * 0.5), dir[1] * speed * rand(0.3, 1) + rand(0, speed * 0.4), dir[2] * speed * rand(0.3, 1) + rs(speed * 0.5)]); };

  fx.setQuality = q => { caps = CAPS[q] || CAPS.medium; fx.tier = q; sm.n = Math.min(sm.n, caps.smoke); sp.n = Math.min(sp.n, caps.sparks); bt.n = Math.min(bt.n, caps.bits); sh.n = Math.min(sh.n, caps.tris); sh.next = 0; };
  fx.clear = () => { sm.n = sp.n = bt.n = sh.n = 0; sh.next = 0; scorchD.next = stainD.next = 0; scorchD.mesh.count = stainD.mesh.count = 0; emitters.length = 0; for (const r of rings) r.t = 9; for (const l of lights) { l.t = 9; l.l.intensity = 0; } };
  fx.setLook = ({ sun, sky, fog, density }) => { sMat.uniforms.sunCol.value.copy(sun); sMat.uniforms.skyCol.value.copy(sky); sMat.uniforms.fogColor.value.copy(fog); sMat.uniforms.fogDensity.value = density; };

  const G = 9.81, view = new THREE.Vector3(); let thin = 1;
  fx.update = (dt, time) => {
    // fires left burning
    for (let i = emitters.length - 1; i >= 0; i--) {
      const e = emitters[i]; e.t += dt; if (e.t > e.life) { emitters.splice(i, 1); continue; }
      const k = 1 - e.t / e.life;
      if (Math.random() < dt * 14 * k) fx.puff({ at: [e.at[0] + rs(0.6), e.at[1], e.at[2] + rs(0.6)], vel: [rs(0.4), rand(1.5, 3), rs(0.4)], size: rand(0.5, 1.1) * (0.6 + e.power * 0.4), grow: 1.2, life: rand(0.4, 0.8), color: [1.5, rand(0.5, 0.8), 0.15], alpha: 0.8, fire: 1, rise: 2, drag: 1.5, spin: 1.5 });
      if (Math.random() < dt * 3.5) { const g = rand(0.1, 0.24); fx.puff({ at: [e.at[0] + rs(0.5), e.at[1] + 0.8, e.at[2] + rs(0.5)], vel: [rs(0.5) + 0.6, rand(2, 3.5), rs(0.5)], size: rand(1, 1.8), grow: rand(1, 1.8), life: rand(2, 3.5), color: [g, g, g], alpha: 0.3 * k + 0.08, rise: 1.2, drag: 0.8 }); }
    }
    // smoke
    view.copy(sunDir).transformDirection(camera.matrixWorldInverse); sMat.uniforms.sunView.value.copy(view);
    const cm = camera.matrixWorldInverse.elements;
    for (let i = 0; i < sm.n; i++) {
      sm.age[i] += dt;
      if (sm.age[i] >= sm.life[i]) { const l = --sm.n; if (i !== l) { for (const [arr, w] of [[sm.pos, 3], [sm.vel, 3], [sm.col, 4]]) arr.copyWithin(i * w, l * w, l * w + w); for (const k of ['size', 'grow', 'rot', 'spin', 'age', 'life', 'alpha', 'frame', 'rise', 'drag', 'seed']) sm[k][i] = sm[k][l]; } i--; continue; }
      const j = i * 3, d = Math.exp(-sm.drag[i] * dt), t = sm.age[i] / sm.life[i];
      // rolling: a slow swirl that differs puff to puff
      const sw = 0.5 * (1 - t), s = sm.seed[i];
      sm.vel[j] = sm.vel[j] * d + Math.sin(time * 0.7 + s + sm.pos[j + 1] * 0.3) * sw * dt; sm.vel[j + 1] = sm.vel[j + 1] * d + sm.rise[i] * dt; sm.vel[j + 2] = sm.vel[j + 2] * d + Math.cos(time * 0.6 + s * 1.7 + sm.pos[j + 1] * 0.3) * sw * dt;
      sm.pos[j] += sm.vel[j] * dt; sm.pos[j + 1] += sm.vel[j + 1] * dt; sm.pos[j + 2] += sm.vel[j + 2] * dt;
      if (sm.pos[j + 1] < sm.size[i] * 0.2 && sm.col[i * 4 + 3] < 0.5) { sm.pos[j + 1] = sm.size[i] * 0.2; sm.vel[j + 1] = Math.abs(sm.vel[j + 1]) * 0.2; }
      sm.size[i] += sm.grow[i] * dt * (1 - t * 0.6); sm.rot[i] += sm.spin[i] * dt;
      sm.depth[i] = cm[2] * sm.pos[j] + cm[6] * sm.pos[j + 1] + cm[10] * sm.pos[j + 2] + cm[14];
    }
    for (let i = 0; i < sm.n; i++) sm.order[i] = i;
    let plain = 0; for (let i = 0; i < sm.n; i++) if (sm.col[i * 4 + 3] < 0.5) plain++;
    thin += (Math.min(1, CLEAR / Math.max(1, plain)) - thin) * Math.min(1, dt * 5);
    const ord = sm.order.subarray(0, sm.n); ord.sort((a, b) => sm.depth[a] - sm.depth[b]);
    for (let k = 0; k < sm.n; k++) {
      const i = ord[k], t = sm.age[i] / sm.life[i], fire = sm.col[i * 4 + 3];
      const env = fire > 0.5 ? Math.min(1, t * 12) * (1 - t) ** 1.2 : Math.min(1, t * 7) * Math.min(1, (1 - t) * 2.2);
      aPos.array[k * 3] = sm.pos[i * 3]; aPos.array[k * 3 + 1] = sm.pos[i * 3 + 1]; aPos.array[k * 3 + 2] = sm.pos[i * 3 + 2];
      aParm.array[k * 4] = sm.size[i]; aParm.array[k * 4 + 1] = sm.rot[i]; aParm.array[k * 4 + 2] = sm.alpha[i] * env * (fire > 0.5 ? 1 : thin); aParm.array[k * 4 + 3] = sm.frame[i];
      // a flame cools to smoke as it ages
      aCol.array[k * 4] = sm.col[i * 4]; aCol.array[k * 4 + 1] = sm.col[i * 4 + 1] * (fire > 0.5 ? 1 - t * 0.6 : 1); aCol.array[k * 4 + 2] = sm.col[i * 4 + 2]; aCol.array[k * 4 + 3] = fire > 0.5 ? Math.max(0, 1 - t * 0.9) : 0;
    }
    sGeo.instanceCount = sm.n; if (sm.n) { up(aPos, sm.n * 3); up(aParm, sm.n * 4); up(aCol, sm.n * 4); }
    // sparks
    for (let i = 0; i < sp.n; i++) {
      sp.age[i] += dt;
      if (sp.age[i] >= sp.life[i]) { const l = --sp.n; if (i !== l) { sp.pos.copyWithin(i * 3, l * 3, l * 3 + 3); sp.vel.copyWithin(i * 3, l * 3, l * 3 + 3); sp.age[i] = sp.age[l]; sp.life[i] = sp.life[l]; } i--; continue; }
      const j = i * 3; sp.vel[j + 1] -= G * dt; sp.vel[j] *= 1 - 0.6 * dt; sp.vel[j + 2] *= 1 - 0.6 * dt;
      sp.pos[j] += sp.vel[j] * dt; sp.pos[j + 1] += sp.vel[j + 1] * dt; sp.pos[j + 2] += sp.vel[j + 2] * dt;
      if (sp.pos[j + 1] < 0.03) { sp.pos[j + 1] = 0.03; sp.vel[j + 1] = Math.abs(sp.vel[j + 1]) * 0.35; sp.vel[j] *= 0.6; sp.vel[j + 2] *= 0.6; }
      pPos.array[j] = sp.pos[j]; pPos.array[j + 1] = sp.pos[j + 1]; pPos.array[j + 2] = sp.pos[j + 2];
      pVel.array[i * 4] = sp.vel[j]; pVel.array[i * 4 + 1] = sp.vel[j + 1]; pVel.array[i * 4 + 2] = sp.vel[j + 2]; pVel.array[i * 4 + 3] = 1 - (sp.age[i] / sp.life[i]) ** 2;
    }
    pGeo.instanceCount = sp.n; if (sp.n) { up(pPos, sp.n * 3); up(pVel, sp.n * 4); }
    // rubble
    let moved = false;
    for (let i = 0; i < bt.n; i++) {
      bt.age[i] += dt;
      if (bt.age[i] >= bt.life[i]) { const l = --bt.n; if (i !== l) { bt.pos.copyWithin(i * 3, l * 3, l * 3 + 3); bt.vel.copyWithin(i * 3, l * 3, l * 3 + 3); bt.av.copyWithin(i * 3, l * 3, l * 3 + 3); bt.size.copyWithin(i * 3, l * 3, l * 3 + 3); bt.rot.copyWithin(i * 4, l * 4, l * 4 + 4); bt.age[i] = bt.age[l]; bt.life[i] = bt.life[l]; bt.rest[i] = bt.rest[l]; bits.getColorAt(l, tmpC); bits.setColorAt(i, tmpC); bits.instanceColor.needsUpdate = true; bt.rest[i] = bt.rest[i] ? 2 : 0; } i--; moved = true; continue; }
      const j = i * 3, fade = Math.min(1, (bt.life[i] - bt.age[i]) / 1.2);
      if (bt.rest[i] === 1 && fade >= 1) continue;
      if (!bt.rest[i] || bt.rest[i] === 2) {
        if (bt.rest[i] !== 2) {
          bt.vel[j + 1] -= G * dt; bt.pos[j] += bt.vel[j] * dt; bt.pos[j + 1] += bt.vel[j + 1] * dt; bt.pos[j + 2] += bt.vel[j + 2] * dt;
          const a = bt.av, k = i * 4; tmpQ.set(bt.rot[k], bt.rot[k + 1], bt.rot[k + 2], bt.rot[k + 3]); tmpQ2.set(a[j] * dt * 0.5, a[j + 1] * dt * 0.5, a[j + 2] * dt * 0.5, 1).normalize(); tmpQ.premultiply(tmpQ2);
          bt.rot[k] = tmpQ.x; bt.rot[k + 1] = tmpQ.y; bt.rot[k + 2] = tmpQ.z; bt.rot[k + 3] = tmpQ.w;
          const floor = bt.size[j + 1] * 0.5;
          if (bt.pos[j + 1] < floor) { bt.pos[j + 1] = floor; if (Math.abs(bt.vel[j + 1]) < 1.2) { bt.rest[i] = 1; } else { bt.vel[j + 1] *= -0.3; bt.vel[j] *= 0.55; bt.vel[j + 2] *= 0.55; a[j] *= 0.5; a[j + 1] *= 0.5; a[j + 2] *= 0.5; } }
        } else bt.rest[i] = 1;
      }
      const k = i * 4; tmpM.compose(tmpV.set(bt.pos[j], bt.pos[j + 1], bt.pos[j + 2]), tmpQ.set(bt.rot[k], bt.rot[k + 1], bt.rot[k + 2], bt.rot[k + 3]), tmpS.set(bt.size[j] * fade, bt.size[j + 1] * fade, bt.size[j + 2] * fade));
      bits.setMatrixAt(i, tmpM); moved = true;
    }
    bits.count = bt.n; if (moved) up(bits.instanceMatrix, bt.n * 16);
    // shards
    let dirty = false; const P = tPos.array, N = tNor.array;
    for (let i = 0; i < sh.n; i++) {
      sh.age[i] += dt;
      const left = sh.life[i] - sh.age[i], j = i * 3;
      if (left <= 0) { if (sh.rest[i] !== 3) { for (let k = 0; k < 9; k++) P[i * 9 + k] = 0; sh.rest[i] = 3; dirty = true; } continue; }
      if (sh.rest[i] === 1 && left > 1) continue;
      if (!sh.rest[i]) {
        sh.vel[j + 1] -= G * dt; sh.vel[j] *= 1 - 0.5 * dt; sh.vel[j + 2] *= 1 - 0.5 * dt;
        sh.c[j] += sh.vel[j] * dt; sh.c[j + 1] += sh.vel[j + 1] * dt; sh.c[j + 2] += sh.vel[j + 2] * dt;
        const k = i * 4; tmpQ.set(sh.q[k], sh.q[k + 1], sh.q[k + 2], sh.q[k + 3]); tmpQ2.set(sh.av[j] * dt * 0.5, sh.av[j + 1] * dt * 0.5, sh.av[j + 2] * dt * 0.5, 1).normalize(); tmpQ.premultiply(tmpQ2);
        if (sh.c[j + 1] < 0.02) { sh.c[j + 1] = 0.02 + (i % 9) * 0.002; if (Math.abs(sh.vel[j + 1]) < 2) { sh.rest[i] = 1; /* lie flat-ish */ tmpQ.slerp(tmpQ2.setFromAxisAngle(tmpS.set(1, 0, 0), Math.PI / 2 + rs(0.15)), 0.85); } else { sh.vel[j + 1] *= -0.25; sh.vel[j] *= 0.5; sh.vel[j + 2] *= 0.5; } }
        sh.q[k] = tmpQ.x; sh.q[k + 1] = tmpQ.y; sh.q[k + 2] = tmpQ.z; sh.q[k + 3] = tmpQ.w;
      } else tmpQ.set(sh.q[i * 4], sh.q[i * 4 + 1], sh.q[i * 4 + 2], sh.q[i * 4 + 3]);
      const sc = Math.min(1, left);
      const qx = tmpQ.x, qy = tmpQ.y, qz = tmpQ.z, qw = tmpQ.w, L = sh.loc, o = i * 9;
      for (let v = 0; v < 3; v++) {
        const x = L[o + v * 3] * sc, y = L[o + v * 3 + 1] * sc, z = L[o + v * 3 + 2] * sc, tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
        P[o + v * 3] = sh.c[j] + x + qw * tx + (qy * tz - qz * ty); P[o + v * 3 + 1] = sh.c[j + 1] + y + qw * ty + (qz * tx - qx * tz); P[o + v * 3 + 2] = sh.c[j + 2] + z + qw * tz + (qx * ty - qy * tx);
      }
      const ax = P[o + 3] - P[o], ay = P[o + 4] - P[o + 1], az = P[o + 5] - P[o + 2], bx = P[o + 6] - P[o], by = P[o + 7] - P[o + 1], bz = P[o + 8] - P[o + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      for (let v = 0; v < 3; v++) { N[o + v * 3] = nx; N[o + v * 3 + 1] = ny; N[o + v * 3 + 2] = nz; }
      dirty = true;
    }
    tGeo.setDrawRange(0, sh.n * 3); if (dirty && sh.n) { up(tPos, sh.n * 9); up(tNor, sh.n * 9); }
    // rings and flashes
    for (const r of rings) { r.t += dt; const k = Math.min(1, r.t / 0.5); r.m.scale.setScalar(Math.max(0.001, r.r * 2 * (0.15 + k * 0.85))); r.m.material.opacity = k < 1 ? (1 - k) * 0.8 : 0; }
    for (const l of lights) { l.t += dt; l.l.intensity = l.t < 0.6 ? l.power * Math.exp(-l.t * 9) : 0; }
    fx.counts.smoke = sm.n; fx.counts.sparks = sp.n; fx.counts.bits = bt.n; fx.counts.tris = sh.n;
  };
  fx.materials = [sMat, pMat, bMat, tMat];
  return fx;
}
