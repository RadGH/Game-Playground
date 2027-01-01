// What weapons leave in the air: steel arcs at the true reach of a blow, rings of dust from a roar, and thrown axes (the thrower's own axe, spinning).
// All arcs are one draw call; they are laid over the picture, not added to it, so a whirl never turns into a white blob.
import * as THREE from 'three';
const MAX = 48, SEG = 36;
export class Blades {
  constructor(scene) {
    this.list = []; this.axes = []; this.cut = new Map(); this.scene = scene; const g = this.geo = new THREE.InstancedBufferGeometry(), P = new Float32Array((SEG + 1) * 6), I = []; for (let i = 0; i <= SEG; i++) for (let s = 0; s < 2; s++) P.set([i / SEG, s, 0], (i * 2 + s) * 3); for (let i = 0; i < SEG; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I);
    this.buf = ['iAt', 'iArc', 'iLook', 'iCol'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; });
    // iAt: middle, reach. iArc: head angle, tail (radians, signed), slope, 1 = stands up. iLook: inner edge, strength, 1 = dust, direction of a standing one
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute vec4 iAt, iArc, iLook, iCol; varying vec2 vU; varying vec4 vL, vC; varying float vA;
      void main(){ float a = iArc.x - iArc.y * (1. - position.x), r = iAt.w * mix(iLook.x, 1., position.y); vec3 p; if (iArc.w > .5) { vec2 d = vec2(cos(iLook.w), -sin(iLook.w)); p = vec3(d.x * cos(a), sin(a), d.y * cos(a)) * r; } else { p = vec3(cos(a), 0., -sin(a)) * r; p.y += iArc.z * sin(a - iLook.w) * r; } vU = position.xy; vL = iLook; vC = iCol; vA = a; gl_Position = projectionMatrix * viewMatrix * vec4(iAt.xyz + p, 1.); }`,
    fragmentShader: `varying vec2 vU; varying vec4 vL, vC; varying float vA; float h(float n){ return fract(sin(n * 91.7) * 4375.5); } float ns(float x){ float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.), f * f * (3. - 2. * f)); }
      void main(){ float s = vU.y, k; vec3 c = vC.rgb; if (vL.z > .5) { float n = ns(vA * 7. + 3.) * .6 + ns(vA * 19.) * .4; k = smoothstep(0., .45, s) * smoothstep(1., .72 + .2 * n, s) * (.45 + .75 * n); } else { float t = vU.x; float edge = smoothstep(1., .94, s) * smoothstep(.62, .95, s), body = smoothstep(0., .8, s) * smoothstep(1., .96, s), str = .55 + .45 * ns(s * 26. + vC.a); k = pow(t, 1.35) * smoothstep(1., .985, t) * (body * str * .5 + edge * .75); c = mix(c * .8, vec3(1.12, 1.1, 1.04), edge * t * .8); } gl_FragColor = vec4(c, clamp(k * vL.y, 0., .92));
      #include <colorspace_fragment>
      }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  // at: Vector3 (may move with somebody). o: r reach, from/to angles, time, tail, inner, slope, up, dir, col, k strength, hold (seconds it stays after), dust
  arc(at, o) { if (this.list.length >= MAX) this.list.shift(); const q = { at, t: 0, r: 2, from: 0, to: 1, time: .15, tail: 1.6, inner: .35, slope: 0, up: 0, dir: 0, col: [.86, .84, .8], k: 1, hold: .13, dust: 0, r0: 0, h: 1, ...o, seed: Math.random() * 50 }; this.list.push(q); return q; }
  // a model's own mesh, laid flat and turned round its middle: handle along x, blade along z
  flat(fig, id) {
    if (this.cut.has(id)) return this.cut.get(id); const m = fig.list[id]; if (!m) return null; const g = m.geo.clone(), P = g.attributes.position, n = P.count, c = new THREE.Vector3(), p = new THREE.Vector3(); g.computeBoundingBox(); g.boundingBox.getCenter(c); const M = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) { p.fromBufferAttribute(P, i).sub(c); M[0] += p.x * p.x; M[1] += p.x * p.y; M[2] += p.x * p.z; M[3] += p.y * p.y; M[4] += p.y * p.z; M[5] += p.z * p.z; }
    const mul = v => new THREE.Vector3(M[0] * v.x + M[1] * v.y + M[2] * v.z, M[1] * v.x + M[3] * v.y + M[4] * v.z, M[2] * v.x + M[4] * v.y + M[5] * v.z), main = new THREE.Vector3(1, .7, .4); for (let i = 0; i < 40; i++) main.copy(mul(main)).normalize(); const side = new THREE.Vector3(.3, 1, .6); for (let i = 0; i < 40; i++) { side.copy(mul(side)); side.addScaledVector(main, -side.dot(main)).normalize(); } const up = new THREE.Vector3().crossVectors(side, main), B = new THREE.Matrix4().makeBasis(main, up, side).invert();
    g.translate(-c.x, -c.y, -c.z); g.applyMatrix4(B); g.computeBoundingSphere(); const e = { geo: g, mat: new THREE.MeshLambertMaterial({ map: m.src.mat.map, vertexColors: true, side: THREE.DoubleSide, emissive: 0x3a342c }), s: m.scale }; this.cut.set(id, e); return e;
  }
  throwAxe(fig, id, at, left) { const e = this.flat(fig, id) ?? this.flat(fig, 'hand-axe'); if (!e) return { stop() {} }; const mesh = new THREE.Mesh(e.geo, e.mat); mesh.scale.setScalar(e.s * 1.5); mesh.castShadow = true; mesh.position.copy(at); this.scene.add(mesh); const q = { mesh, arc: this.arc(mesh.position, { r: .78, from: 0, to: 24 * left, time: left, tail: 3.6, inner: .3, k: .75, h: 0, hold: .08 }) }; this.axes.push(q); q.stop = () => { this.scene.remove(mesh); this.axes = this.axes.filter(a => a !== q); q.arc.t = Math.max(q.arc.t, q.arc.time); }; return q; }
  update(dt) {
    for (const a of this.axes) a.mesh.rotation.y += 24 * dt; const [A, R, L, C] = this.buf.map(b => b.array); let n = 0; this.list = this.list.filter(q => (q.t += dt) < q.time + q.hold);
    for (const q of this.list) { const u = Math.min(1, q.t / q.time), over = Math.max(0, q.t - q.time) / q.hold, e = q.ease === 0 ? u : 1 - (1 - u) * (1 - u), o = n++ * 4, d = Math.sign(q.to - q.from) || 1, ring = q.dust; A[o] = q.at.x; A[o + 1] = q.at.y + q.h; A[o + 2] = q.at.z; A[o + 3] = ring ? q.r0 + (q.r - q.r0) * e : q.r * (1 + over * .05); const head = ring ? 6.2832 : q.from + (q.to - q.from) * e; R[o] = head; R[o + 1] = ring ? 6.2832 : d * Math.min(q.tail * (1 - over * .5), Math.abs(head - q.from) + .05); R[o + 2] = q.slope; R[o + 3] = q.up; L[o] = q.inner; L[o + 1] = q.k * (ring ? (1 - u) ** .8 : 1 - over); L[o + 2] = ring; L[o + 3] = q.dir; C[o] = q.col[0]; C[o + 1] = q.col[1]; C[o + 2] = q.col[2]; C[o + 3] = q.seed; }
    this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) for (const b of this.buf) { b.clearUpdateRanges(); b.addUpdateRange(0, n * 4); b.needsUpdate = true; }
  }
}
