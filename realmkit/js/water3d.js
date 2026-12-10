// Realm Kit — the near water, drawn by the Water Kit: rivers as one ribbon per style run (each river style its own
// Water Kit / Biome Kit look), lakes, oasis pools and the sea, inside a window round the camera that moves with it.
// Past the window the ground shader paints the water itself (js/groundmat.js, uWaterNear), so it reaches the horizon.
// Waterfalls are falling sheets with foam at their feet.
//
//   const wn = await createWaterNear({ THREE, scene, realm, quality })
//   wn.update(camera, t, env)    every frame (rebuilds the window when the camera has moved far enough, a few ms a
//                                frame; the old window stays until the new one is whole)
//   wn.stats()                   { views, bodies, build: { steps, worst (ms, longest step), total (ms), frames } }
//   wn.world                     the Water Kit world: waterAt / inWater for the window
//   wn.radius                    the window's reach (m)
import { note } from './lagnote.js';
import { BRAID_WATER } from './surface.js';
import { oasisRing } from './water.js';
import { createWaterWorld, createWaterView, riverFromLine, wobblyRing, tickWater, waterStyle } from '../../waterkit/js/kit.js';

/** A big river's look (S2): its style made broad — calmer ripples, no riffles or foam streaks over the open water, a
 *  wide shallow margin along the banks, more sky in it, a steady current; one look per style, shared by every big river. */
const BIG_LOOKS = new Map();
const mixHex = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const BIG_STILL = { glacial: 'glacial_lake', tropical: 'tropical_lagoon', swamp: 'lowland_lake' };   // the rest: clear_lake
export function bigRiverLook(id) {
  if (!BIG_LOOKS.has(id)) {
    const s = waterStyle(id);
    // S2b tidy-up (the big rivers near their mouths read dark navy, strewn with bright foam-streak patches): the broad
    // water takes the colours of the matching still water — the lakes and the sea beside it — a slow visible current
    // (the flow streaks no longer tile into white patches), almost no foam on the open water, no bed light
    const L = waterStyle(BIG_STILL[id] || 'clear_lake');
    BIG_LOOKS.set(id, { ...s, id: id + ':big', label: s.label + ' (big river)', shallow: L.shallow, deep: mixHex(L.deep, L.shallow, 0.35), murk: L.murk,   // a channel 5-7 m deep: still blue-green, not navy
      milk: Math.max(L.milk || 0, (s.milk || 0) * 0.6),
      clarity: L.clarity, reflect: L.reflect, caustics: 0, foam: Math.min(0.04, s.foam * 0.2), riffles: 0, ripple: L.ripple, waves: L.waves,
      flow: Math.min(0.45, (s.flow ?? 0.6) * 0.5), shallowWidth: 7 });
  }
  return BIG_LOOKS.get(id);
}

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

export async function createWaterNear({ THREE, scene, realm, quality = 'medium', pool = null }) {
  const R = RADIUS[quality] || 900;
  let cur = null, centre = null;
  const falls = createFalls(THREE, scene, realm);
  const GSTEP = quality === 'high' ? 3 : 4, PAD = 200;

  /** The ground under a window: a height grid built in the workers (four strips at once), read back smoothly; past
   *  the grid (the far parts of a big lake) the ground's broad detail. Without workers: the ground itself. */
  function groundGrid(cx, cz) {
    const x0 = cx - R - PAD, z0 = cz - R - PAD, n = Math.ceil((2 * (R + PAD)) / GSTEP) + 1;
    const H = new Float32Array(n * n), job = { ready: !pool, groundAt: null };
    const far = (x, z) => realm.heightAt(x, z, 32);
    job.groundAt = !pool ? (x, z) => realm.heightAt(x, z, 2) : (x, z) => {
      const fx = (x - x0) / GSTEP, fz = (z - z0) / GSTEP;
      if (!(fx >= 0 && fz >= 0 && fx < n - 1 && fz < n - 1)) return far(x, z);
      const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * n + i;
      return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + n] * (1 - u) + H[k + n + 1] * u) * v;
    };
    if (pool) {
      const strips = 4, rows = Math.ceil(n / strips);
      Promise.all(Array.from({ length: strips }, (_, s) => {
        const j0 = s * rows, nz = Math.min(rows, n - j0);
        return pool.call({ op: 'heights', x0, z0: z0 + j0 * GSTEP, nx: n, nz, step: GSTEP }).then(r => H.set(r.heights, j0 * n));
      })).then(() => { job.ready = true; }, e => { console.warn('realmkit water heights', e); job.groundAt = (x, z) => realm.heightAt(x, z, 2); job.ready = true; });
    }
    return job;
  }

  // The window is built a little at a time (a generator, stepped in update() for a few ms a frame): the ground under
  // it in the workers, then the bodies, then the Water Kit views a handful of bodies each. The old window stays drawn
  // until the new one is whole, then they swap in one frame (a whole window at once was a hitch of a few hundred ms).
  function* build(cx, cz) {
    const G = groundGrid(cx, cz);
    while (!G.ready) yield 'wait';
    const groundAt = G.groundAt;
    const box = [cx - R, cz - R, cx + R, cz + R];
    const fine = createWaterWorld({ groundAt });           // rivers + oasis pools: fine rows
    const broad = createWaterWorld({ groundAt });          // lakes + sea: a coarser grid
    let added = 0;
    for (const rv of realm.water.rivers) {
      if (!rv.wet) continue;
      // the parts of the river inside the window (with a little overlap), each its own ribbon
      let run = [];
      // a long run is cut into pieces of 48 points (~1 km; the last up to 60) sharing their joint point: one build step each
      const flush = () => { while (run.length > 60) { const head = run.slice(0, 48); run = run.slice(47); const keep = run; run = head; flush1(); run = keep; } flush1(); };
      const look = rv.pts.some(p => p.w >= 30) && rv.valley !== 'braided' ? bigRiverLook(rv.style) : rv.style;
      const flush1 = () => { if (run.length >= 3) { fine.add({ ...riverFromLine({ id: rv.id + ':' + run[0].i, pts: run.map(p => ({ x: p.x, z: p.z, y: p.y })), width: run.map(p => (p.v === 1 ? p.w * BRAID_WATER : p.w)) }, { style: look }), id: rv.id + ':' + run[0].i, style: look }); added++; } run = []; };
      rv.pts.forEach((p, i) => { if (p.x > box[0] - 60 && p.x < box[2] + 60 && p.z > box[1] - 60 && p.z < box[3] + 60) run.push({ ...p, i }); else flush(); });
      flush();
      if (added >= 4) { added = 0; yield; }
    }
    for (const oa of realm.water.oases) if (Math.abs(oa.x - cx) < R + 100 && Math.abs(oa.z - cz) < R + 100) fine.add({ kind: 'pond', id: oa.id, style: 'tropical_lagoon', level: oa.level, shape: oasisRing(oa, 56, 2) });
    for (const lk of realm.water.lakes) {
      if (lk.dry || !lk.ring?.length) continue;
      // the whole lake when it touches the window (clipping a curved outline to the box can make a bad polygon
      // that floods the land beside it)
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of lk.ring) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
      if (x1 < box[0] || z1 < box[1] || x0 > box[2] || z0 > box[3] || (x1 - x0) * (z1 - z0) > 36e6) continue;
      const poly = lk.ring;
      if (poly.length >= 3) { broad.add({ kind: 'lake', id: 'lake' + lk.id, style: lk.style || 'lowland_lake', level: lk.level, shape: poly, margin: 1 }); yield; }
    }
    // the sea: a level over the part of the window that is sea or shore
    let seaHere = false;
    const g = realm.water.grid;
    for (let z = box[1]; z <= box[3] && !seaHere; z += 150) for (let x = box[0]; x <= box[2]; x += 150) {
      const i = Math.floor(x / g.cell), j = Math.floor(z / g.cell);
      if (i < 0 || j < 0 || i >= g.n || j >= g.n || g.sea[j * g.n + i]) { if (groundAt(x, z) < 1) { seaHere = true; break; } }
    }
    if (seaHere) broad.add({ kind: 'sea', id: 'sea', style: realm.L.seeds.some(s => s.sea && s.temp < 0.35 && Math.hypot(s.x - cx, s.z - cz) < 9000) ? 'northern_sea' : 'temperate_sea', level: 0, bounds: [box[0], box[1], box[2], box[3]] });
    // the drawing: a view per body (the same bodies as the query worlds), one step each
    const views = [];
    const viewOf = (list, resolution) => { const w = createWaterWorld({ groundAt }); w.bodies.push(...list); return createWaterView(w, { quality, resolution }); };
    // S2b: the sea and lakes on a finer grid (Medium 7.5 m cells, was 15 m): at a river mouth the channel's depth showed as
    // big flat facets, with the sea's crest foam in dotted patches on the deeper ones
    const fr = quality === 'high' ? 0.8 : 0.55, br = quality === 'low' ? 0.2 : quality === 'high' ? 0.5 : 0.4;
    for (const b of fine.bodies) { views.push(viewOf([b], fr)); yield; }
    for (const b of broad.bodies) { views.push(viewOf([b], br)); yield; }
    return { fine, broad, views, cx, cz };
  }
  function swap(next) {
    if (cur) for (const v of cur.views) { v.group.removeFromParent(); v.dispose(); }
    cur = next; for (const v of cur.views) scene.add(v.group);
  }
  let job = null;
  const BUDGET = quality === 'low' ? 3 : 5;          // ms a frame for the next window
  const api = {
    radius: R,
    get world() { return cur?.fine; },
    get building() { return !!job; },
    waterAt(x, z, t) { return cur?.fine.waterAt(x, z, t) || cur?.broad.waterAt(x, z, t) || null; },
    /** The longest single step of the last window built (ms) and how many frames it took. */
    lastBuild: { steps: 0, worst: 0, total: 0 },
    update(camera, t, env) {
      const p = camera.position;
      // too high to see the near water's detail: the ground's far water is enough
      if (!job && (!centre || Math.hypot(p.x - centre[0], p.z - centre[1]) > R * 0.35) && p.y - Math.max(0, realm.planH(p.x, p.z)) < 2500) {
        centre = [p.x, p.z]; note('near water rebuild starts'); job = build(centre[0], centre[1]); job.info = { steps: 0, worst: 0, total: 0, frames: 0 };
      }
      if (job) {
        const t0 = performance.now(); job.info.frames++;
        for (;;) {
          const s0 = performance.now(), r = job.next(), dt = performance.now() - s0;
          if (r.value === 'wait') break;                  // the workers are still on the ground grid: next frame
          if (dt > 8) note('near water step ' + Math.round(dt) + ' ms');
          job.info.steps++; job.info.total += dt; if (dt > job.info.worst) job.info.worst = dt;
          if (r.done) { note('near water swap'); swap(r.value); api.lastBuild = job.info; job = null; break; }
          if (performance.now() - t0 > BUDGET) break;
        }
      }
      const high = p.y - Math.max(0, realm.planH(p.x, p.z)) > 1600;
      tickWater(t, { sky: env?.uSkyCol });
      if (cur) for (const v of cur.views) { v.group.visible = !high; v.update(1 / 60, { t }); }
      falls.update(camera, t);
    },
    stats() { return cur ? { views: cur.views.length, bodies: cur.fine.bodies.length + cur.broad.bodies.length, build: api.lastBuild } : null; },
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
