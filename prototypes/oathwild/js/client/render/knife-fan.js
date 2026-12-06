// Fan of Knives as real knives (report #271, owner 2026-12-05: "Fan of Knives should actually create knives that shoot
// outward"). A ring of thrown knives leaves the caster's waist, each flying straight out along its own spoke, tumbling
// end over end, and shrinks away at the spell's true radius (the server hits everything inside that radius — js/rules
// spells.json fan_of_knives, shape 'around' — so the knives end exactly where the damage ends; lessons rule 80).
//
// Phone budget: ONE instanced draw for every knife in flight (blade, guard, grip and pommel are one painted mesh) and one
// for their streaks; pooled (MAX copies, never made or freed mid-fight); no lights; the materials are compiled at load
// (a zero-size copy is always drawn, lessons rule 29); per-knife fading rides on the instance's own scale / colour,
// never on the shared material (lessons rule 96). The knife is painted (a canvas texture: polished steel with a fuller
// and bright edges, a bronze guard, a leather-wrapped grip — lessons rule 77).
//
//   const kf = createKnifeFan(scene, { heightAt })
//   kf.fan([x, y, z], { knives: 12, radius: 6, facing: 0, seconds: 0.3, spin: 26, size: 1.5 })   → flight seconds
//   kf.update(dt)        kf.active → knives in flight (tests)        kf.MAX
import * as THREE from 'three';
import { knifeFlight, spokes } from './knife-flight.js';

const MAX = 60;                  // five fans in the air at once (a group of rogues)


/** The knife's picture: blade (left 3/4 of the strip), guard, grip, pommel (u along the knife's length). */
function knifeTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 32;
  const x = c.getContext('2d');
  // blade: u 0.38..1 — steel across, a darker fuller down the middle, bright edges
  const g = x.createLinearGradient(0, 0, 0, 32);
  g.addColorStop(0, '#f4f7fb'); g.addColorStop(0.22, '#b9c2cc'); g.addColorStop(0.45, '#7d8792'); g.addColorStop(0.55, '#8d97a2'); g.addColorStop(0.78, '#c4ccd5'); g.addColorStop(1, '#ffffff');
  x.fillStyle = g; x.fillRect(97, 0, 159, 32);
  x.fillStyle = 'rgba(40,48,58,0.45)'; x.fillRect(100, 14, 120, 4);         // the fuller
  x.fillStyle = 'rgba(255,255,255,0.55)'; for (let i = 0; i < 18; i++) x.fillRect(100 + i * 8, 1 + (i % 3), 4, 1);   // polish glints
  // guard: u 0.3..0.38 — bronze
  const b = x.createLinearGradient(0, 0, 0, 32); b.addColorStop(0, '#f0c879'); b.addColorStop(0.5, '#9a6a2a'); b.addColorStop(1, '#e2b25e');
  x.fillStyle = b; x.fillRect(77, 0, 20, 32);
  // grip: u 0.06..0.3 — dark leather wraps
  x.fillStyle = '#4a2c18'; x.fillRect(15, 0, 62, 32);
  x.strokeStyle = '#7a4b2a'; x.lineWidth = 3; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(17 + i * 7, 0); x.lineTo(23 + i * 7, 32); x.stroke(); }
  // pommel: u 0..0.06
  x.fillStyle = b; x.fillRect(0, 0, 15, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** One box (w × h × d) from u0..u1 of the strip, centred at z. Returns { pos, nor, uv } arrays (non-indexed). */
function box(w, h, z0, z1, u0, u1, taper = 1) {
  const P = [], N = [], U = [];
  const x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2;
  const tx = taper;              // the far end (z1) narrows to taper × the width (a blade's point)
  const v = (x, y, z) => [z === z1 ? x * tx : x, z === z1 ? y * (taper < 1 ? 0.6 : 1) : y, z];
  const quad = (a, b, c, d, n, ua, ub) => {
    for (const [p, uu] of [[a, ua], [b, ub], [c, ub], [a, ua], [c, ub], [d, ua]]) { P.push(...v(...p)); N.push(...n); U.push(uu[0], uu[1]); }
  };
  // sides along the length: u runs z0 → z1, v across
  quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], [u0, 0.15], [u1, 0.15]);
  quad([x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y0, z0], [0, -1, 0], [u0, 0.85], [u1, 0.85]);
  quad([x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [1, 0, 0], [u0, 0.05], [u1, 0.95]);
  quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [u0, 0.95], [u1, 0.05]);
  quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [u1, 0.5], [u1, 0.5]);
  quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [u0, 0.5], [u0, 0.5]);
  return { P, N, U };
}

/** A throwing knife ~0.36 m long along +z, centred near its balance point (it tumbles round it). */
export function knifeGeometry() {
  const parts = [
    box(0.032, 0.032, -0.15, -0.13, 0, 0.06),               // pommel
    box(0.022, 0.026, -0.13, -0.04, 0.06, 0.3),             // grip
    box(0.10, 0.03, -0.04, -0.015, 0.3, 0.38),              // guard (across)
    box(0.05, 0.008, -0.015, 0.21, 0.38, 1, 0.08),          // blade, flat, tapering to a point
  ];
  const P = [], N = [], U = [];
  for (const p of parts) { P.push(...p.P); N.push(...p.N); U.push(...p.U); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.computeVertexNormals();
  return geo;
}

/** A streak behind a knife: a flat quad along -z (length 1, scaled per copy), bright at the knife, gone at the tail. */
function streakGeometry() {
  const geo = new THREE.PlaneGeometry(0.07, 1, 1, 1);
  geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -0.5);
  return geo;
}
function streakTexture() {
  const c = document.createElement('canvas'); c.width = 8; c.height = 64;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,1)');
  x.fillStyle = g; x.fillRect(0, 0, 8, 64);
  return new THREE.CanvasTexture(c);
}

export function createKnifeFan(scene, { heightAt = () => 0 } = {}) {
  const knifeMat = new THREE.MeshStandardMaterial({ map: knifeTexture(), metalness: 0.55, roughness: 0.32, emissive: new THREE.Color('#2a2e34') });
  const knives = new THREE.InstancedMesh(knifeGeometry(), knifeMat, MAX);
  const streakMat = new THREE.MeshBasicMaterial({ map: streakTexture(), color: '#dfe8ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const streaks = new THREE.InstancedMesh(streakGeometry(), streakMat, MAX);
  streaks.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
  for (const m of [knives, streaks]) { m.frustumCulled = false; m.count = 1; m.name = 'knife-fan'; m.renderOrder = 2; scene.add(m); }
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  knives.setMatrixAt(0, zero); streaks.setMatrixAt(0, zero);   // a zero-size copy is always drawn: compiled at load
  const flying = [];
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const _X = new THREE.Vector3(1, 0, 0), _Y = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();

  return {
    MAX,
    get active() { return flying.length; },
    knives, streaks,
    /**
     * Throw a ring of knives from `at` (the caster's waist). Each flies `radius` metres along its spoke in `seconds`,
     * tumbling `spin` radians a second, then shrinks away over a tenth of a second. Returns the flight time.
     */
    fan(at, { knives: n = 12, radius = 6, facing = 0, seconds = 0.3, spin = 26, size = 1.5 } = {}) {
      n = Math.max(1, Math.min(n, MAX - 1));
      while (flying.length + n > MAX - 1) flying.shift();
      const speed = radius / Math.max(0.05, seconds);
      for (const a of spokes(n, facing)) {
        const i = flying.length;
        flying.push({ x: at[0], y: at[1], z: at[2], dx: Math.sin(a), dz: Math.cos(a), yaw: a, d: 0, R: radius, speed, spin, phase: i * 0.7, size, t: 0, shrink: 0.4 });
      }
      return seconds;
    },
    update(dt) {
      let k = 1;
      for (let i = flying.length - 1; i >= 0; i--) {
        const f = flying[i];
        f.t += dt;
        const fl = knifeFlight(f.t, { radius: f.R, seconds: f.R / f.speed });
        f.d = fl.d; f.shrink = fl.size;
        if (fl.gone) flying.splice(i, 1);
      }
      for (const f of flying) {
        const x = f.x + f.dx * f.d, z = f.z + f.dz * f.d;
        // keep at least a little above uneven ground along the spoke
        const y = Math.max(f.y, heightAt(x, z) + 0.6);
        const shrink = f.shrink;
        _q.setFromAxisAngle(_Y, f.yaw);
        _q2.setFromAxisAngle(_X, f.phase + f.t * f.spin);    // end over end
        _q.multiply(_q2);
        _p.set(x, y, z); _s.setScalar(f.size * shrink);
        knives.setMatrixAt(k, _m.compose(_p, _q, _s));
        // the streak lies along the flight, no tumble, as long as the last ~0.05 s of travel
        const len = Math.min(f.d, f.speed * 0.05) * (f.d >= f.R ? shrink : 1);
        _q.setFromAxisAngle(_Y, f.yaw); _s.set(f.size, 1, Math.max(0.001, len));
        streaks.setMatrixAt(k, _m.compose(_p, _q, _s));
        streaks.setColorAt(k, _c.setScalar(0.85 * shrink));
        k++;
      }
      knives.count = streaks.count = k;
      knives.instanceMatrix.needsUpdate = streaks.instanceMatrix.needsUpdate = true;
      streaks.instanceColor.needsUpdate = true;
    },
  };
}
