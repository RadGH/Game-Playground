// Realm Kit — the near water, drawn by the Water Kit: rivers as one ribbon per style run (each river style its own
// Water Kit / Biome Kit look), lakes, oasis pools and the sea, inside a window round the camera that moves with it.
// Past the window the ground shader paints the water itself (js/groundmat.js, uWaterNear), so it reaches the horizon.
// Waterfalls are falling sheets with foam at their feet.
//
//   const wn = await createWaterNear({ THREE, scene, realm, quality })
//   wn.update(camera, t, env)    every frame (rebuilds the window when the camera has moved far enough, between frames)
//   wn.world                     the Water Kit world: waterAt / inWater for the window
//   wn.radius                    the window's reach (m)
import { createWaterWorld, createWaterView, riverFromLine, wobblyRing, tickWater } from '../../waterkit/js/kit.js';

const RADIUS = { low: 650, medium: 900, high: 1200 };

/** Sutherland–Hodgman: a polygon clipped to an axis box. */
function clipPoly(poly, [x0, z0, x1, z1]) {
  let out = poly;
  const edges = [[p => p[0] >= x0, (a, b) => [x0, a[1] + (b[1] - a[1]) * (x0 - a[0]) / (b[0] - a[0])]], [p => p[0] <= x1, (a, b) => [x1, a[1] + (b[1] - a[1]) * (x1 - a[0]) / (b[0] - a[0])]],
    [p => p[1] >= z0, (a, b) => [a[0] + (b[0] - a[0]) * (z0 - a[1]) / (b[1] - a[1]), z0]], [p => p[1] <= z1, (a, b) => [a[0] + (b[0] - a[0]) * (z1 - a[1]) / (b[1] - a[1]), z1]]];
  for (const [inside, cut] of edges) {
    const inp = out; out = [];
    for (let i = 0; i < inp.length; i++) {
      const a = inp[(i + inp.length - 1) % inp.length], b = inp[i];
      if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); } else if (inside(a)) out.push(cut(a, b));
    }
    if (!out.length) return [];
  }
  return out;
}

export async function createWaterNear({ THREE, scene, realm, quality = 'medium' }) {
  const R = RADIUS[quality] || 900;
  const groundAt = (x, z) => realm.heightAt(x, z, 2);
  let cur = null, centre = null, building = false;
  const falls = createFalls(THREE, scene, realm);

  function build(cx, cz) {
    const box = [cx - R, cz - R, cx + R, cz + R];
    const fine = createWaterWorld({ groundAt });           // rivers + oasis pools: fine rows
    const broad = createWaterWorld({ groundAt });          // lakes + sea: a coarser grid
    for (const rv of realm.water.rivers) {
      if (!rv.wet) continue;
      // the parts of the river inside the window (with a little overlap), each its own ribbon
      let run = [];
      const flush = () => { if (run.length >= 3) fine.add({ ...riverFromLine({ id: rv.id + ':' + run[0].i, pts: run.map(p => ({ x: p.x, z: p.z, y: p.y })), width: run.map(p => p.w) }, { style: rv.style }), id: rv.id + ':' + run[0].i, style: rv.style }); run = []; };
      rv.pts.forEach((p, i) => { if (p.x > box[0] - 60 && p.x < box[2] + 60 && p.z > box[1] - 60 && p.z < box[3] + 60) run.push({ ...p, i }); else flush(); });
      flush();
    }
    for (const oa of realm.water.oases) if (Math.abs(oa.x - cx) < R + 100 && Math.abs(oa.z - cz) < R + 100) fine.add({ kind: 'pond', id: oa.id, style: 'tropical_lagoon', level: oa.level, shape: wobblyRing({ x: oa.x, z: oa.z, r: oa.r + 2, wobble: 0.12, seed: 7 }) });
    for (const lk of realm.water.lakes) {
      if (lk.dry || !lk.ring?.length) continue;
      // the whole lake when it touches the window (clipping a curved outline to the box can make a bad polygon
      // that floods the land beside it)
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of lk.ring) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
      if (x1 < box[0] || z1 < box[1] || x0 > box[2] || z0 > box[3] || (x1 - x0) * (z1 - z0) > 36e6) continue;
      const poly = lk.ring;
      if (poly.length >= 3) broad.add({ kind: 'lake', id: 'lake' + lk.id, style: lk.style || 'lowland_lake', level: lk.level, shape: poly, margin: 1 });
    }
    // the sea: a level over the part of the window that is sea or shore
    let seaHere = false;
    const g = realm.water.grid;
    for (let z = box[1]; z <= box[3] && !seaHere; z += 150) for (let x = box[0]; x <= box[2]; x += 150) {
      const i = Math.floor(x / g.cell), j = Math.floor(z / g.cell);
      if (i < 0 || j < 0 || i >= g.n || j >= g.n || g.sea[j * g.n + i]) { if (groundAt(x, z) < 1) { seaHere = true; break; } }
    }
    if (seaHere) broad.add({ kind: 'sea', id: 'sea', style: realm.L.seeds.some(s => s.sea && s.temp < 0.35 && Math.hypot(s.x - cx, s.z - cz) < 9000) ? 'northern_sea' : 'temperate_sea', level: 0, bounds: [box[0], box[1], box[2], box[3]] });
    const vf = createWaterView(fine, { quality, resolution: quality === 'high' ? 0.8 : 0.55 });
    const vb = createWaterView(broad, { quality, resolution: quality === 'low' ? 0.12 : 0.2 });
    return { fine, broad, vf, vb, cx, cz };
  }
  function swap(next) {
    if (cur) { cur.vf.group.removeFromParent(); cur.vb.group.removeFromParent(); cur.vf.dispose(); cur.vb.dispose(); }
    cur = next; scene.add(cur.vf.group, cur.vb.group);
  }
  const api = {
    radius: R,
    get world() { return cur?.fine; },
    waterAt(x, z, t) { return cur?.fine.waterAt(x, z, t) || cur?.broad.waterAt(x, z, t) || null; },
    update(camera, t, env) {
      const p = camera.position;
      // too high to see the near water's detail: the ground's far water is enough
      if (!building && (!centre || Math.hypot(p.x - centre[0], p.z - centre[1]) > R * 0.35) && p.y - Math.max(0, realm.planH(p.x, p.z)) < 2500) {
        building = true; centre = [p.x, p.z];
        setTimeout(() => { try { swap(build(centre[0], centre[1])); } finally { building = false; } }, 0);
      }
      const high = p.y - Math.max(0, realm.planH(p.x, p.z)) > 1600;
      if (cur) { cur.vf.group.visible = cur.vb.group.visible = !high; }
      tickWater(t, { sky: env?.uSkyCol });
      if (cur) { cur.vf.update(1 / 60, { t }); cur.vb.update(1 / 60, { t }); }
      falls.update(camera, t);
    },
    stats() { return cur ? { fine: cur.vf.stats(), broad: cur.vb.stats() } : null; },
  };
  return api;
}

/** Waterfalls: a falling sheet (scrolling streaks) from the lip to the pool, and a mist of foam at the foot. */
function createFalls(THREE, scene, realm) {
  const list = realm.features.filter(f => f.kind === 'waterfall');
  const raw = realm.water.falls;
  const group = new THREE.Group(); group.name = 'waterfalls'; scene.add(group);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    uniforms: { uTime: { value: 0 }, ...THREE.UniformsLib.fog },
    vertexShader: `#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv; void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition;
#include <logdepthbuf_vertex>
#include <fog_vertex>
}`,
    fragmentShader: `#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
uniform float uTime; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void main(){
#include <logdepthbuf_fragment>
  float x = vUv.x * 40.0; float s = h(vec2(floor(x), 1.0));
  float streak = smoothstep(0.35, 1.0, fract(vUv.y * (2.0 + s * 2.0) + uTime * (1.4 + s)) ) * (0.5 + 0.5 * h(vec2(floor(x), 7.0)));
  float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
  vec3 c = mix(vec3(0.62, 0.74, 0.8), vec3(1.0), streak);
  gl_FragColor = vec4(c, (0.55 + 0.4 * streak) * edge);
#include <fog_fragment>
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  // one sheet per named waterfall (a cascade of steps is one fall), from its lip to its pool
  for (const f0 of list) {
    const f = { x: f0.x, z: f0.z, top: f0.y, bottom: f0.bottom ?? f0.y - f0.size, w: f0.w || 8, dir: f0.dir || [1, 0] };
    const w = Math.max(3, f.w), [dx, dz] = f.dir, px = -dz, pz = dx;
    // a gently curved sheet leaning out from the lip
    const rows = 8, pos = [], uv = [], idx = [];
    for (let r = 0; r <= rows; r++) {
      const t = r / rows, y = f.top - (f.top - f.bottom) * t, out = 2 + 4 * t * t;
      for (const s of [-0.5, 0.5]) { pos.push(f.x + px * w * s + dx * out, y, f.z + pz * w * s + dz * out); uv.push(s + 0.5, t * (f.top - f.bottom) / 6); }
      if (r) { const a = (r - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 3; group.add(m);
  }
  return { group, update(camera, t) { mat.uniforms.uTime.value = t; } };
}
