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
const WK_STEP = { lake: 1.6, sea: 3, river: 1.3 };      // the Water Kit's grid spacing per kind at resolution 1 (waterkit/js/draw.js steps)
const TILE_PTS = 72;                         // a lake or sea is drawn in tiles of 72 × 72 grid points (~8 ms), one build step each
const ROWS = 260;                             // rows of a river piece (× 13 points across), one build step each
const MAX_TILES = 96, MAX_PIECES = 220;      // hard caps per window (a 2.2 km Medium window holds at most 64 tiles of one lake)
const CAP = 64;                              // m: a lake tile's shore distance is exact to here (drawing uses ~15 m)

/** area ∩ clip, snapped out to the grid step (so neighbouring tiles share their edge points exactly), cut in tiles. */
function tilesOf(area, clip, step) {
  const x0 = Math.floor(Math.max(area[0], clip[0]) / step) * step, z0 = Math.floor(Math.max(area[1], clip[1]) / step) * step;
  const x1 = Math.ceil(Math.min(area[2], clip[2]) / step) * step, z1 = Math.ceil(Math.min(area[3], clip[3]) / step) * step;
  if (x1 <= x0 || z1 <= z0) return [];
  const T = TILE_PTS * step, out = [];
  for (let z = z0; z < z1 - 1e-6; z += T) for (let x = x0; x < x1 - 1e-6; x += T) out.push([x, z, Math.min(x1, x + T), Math.min(z1, z + T)]);
  return out;
}

/** A lake outline made quick to ask: its edges by 32 m band of z (inside or out: only the edges crossing that band)
 *  and by 64 m cell (the shore distance: only the edges in the 3 × 3 cells round the point, exact to CAP metres —
 *  the same numbers as the Water Kit's polyDistance there). */
export function lakeIndex(ring) {
  const n = ring.length, BZ = 32, X0 = new Float64Array(n), Z0 = new Float64Array(n), X1 = new Float64Array(n), Z1 = new Float64Array(n);
  const bands = new Map(), cells = new Map(), key = (i, j) => (i + 32768) * 65536 + (j + 32768);
  const push = (m, k, v) => { let L = m.get(k); if (!L) m.set(k, L = []); L.push(v); };
  for (let i = 0, j = n - 1; i < n; j = i++) {
    X0[i] = ring[i][0]; Z0[i] = ring[i][1]; X1[i] = ring[j][0]; Z1[i] = ring[j][1];
    const za = Math.min(Z0[i], Z1[i]), zb = Math.max(Z0[i], Z1[i]), xa = Math.min(X0[i], X1[i]), xb = Math.max(X0[i], X1[i]);
    for (let b = Math.floor(za / BZ); b <= Math.floor(zb / BZ); b++) push(bands, b, i);
    for (let cj = Math.floor(za / CAP); cj <= Math.floor(zb / CAP); cj++) for (let ci = Math.floor(xa / CAP); ci <= Math.floor(xb / CAP); ci++) push(cells, key(ci, cj), i);
  }
  /** signed distance to the shore (> 0 inside), clamped to ± CAP */
  const sd = (x, z) => {
    let inside = false;
    const B = bands.get(Math.floor(z / BZ));
    if (B) for (const i of B) if ((Z0[i] > z) !== (Z1[i] > z) && x < (X1[i] - X0[i]) * (z - Z0[i]) / (Z1[i] - Z0[i]) + X0[i]) inside = !inside;
    let best = CAP;
    const ci = Math.floor(x / CAP), cj = Math.floor(z / CAP);
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      const L = cells.get(key(i, j)); if (!L) continue;
      for (const k of L) {
        const dx = X0[k] - X1[k], dz = Z0[k] - Z1[k], L2 = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((x - X1[k]) * dx + (z - Z1[k]) * dz) / L2));
        const d = Math.hypot(x - X1[k] - dx * t, z - Z1[k] - dz * t); if (d < best) best = d;
      }
    }
    return inside ? best : -best;
  };
  return { sd, at: (level, margin) => (x, z) => { const s = sd(x, z); return s < -margin ? null : { rest: level, shore: s, fx: 0, fz: 0, speed: 0 }; } };
}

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
    // S2b: the sea and lakes on a finer grid (Medium 7.5 m cells, was 15 m): at a river mouth the channel's depth showed as
    // big flat facets, with the sea's crest foam in dotted patches on the deeper ones
    const fr = quality === 'high' ? 0.8 : 0.55, br = quality === 'low' ? 0.2 : quality === 'high' ? 0.5 : 0.4;
    const riverStep = WK_STEP.river / Math.max(0.25, fr);
    const broad = createWaterWorld({ groundAt });          // lakes + sea: a coarser grid
    let added = 0;
    for (const rv of realm.water.rivers) {
      if (!rv.wet) continue;
      // the parts of the river inside the window (with a little overlap), each its own ribbon
      let run = [];
      // a long run is cut into pieces sharing their joint point, one build step each: at most 48 points (~1 km), and
      // fewer where the river falls fast (12-10: the Water Kit gives a cascade a row every 12 cm of drop, so a
      // kilometre of river tumbling down a waterfall was 1,000+ rows and a 70 ms step) — about ROWS rows a piece
      const rowsOf = (a, b) => Math.max(Math.hypot(b.x - a.x, b.z - a.z) / riverStep, Math.min(96, Math.abs(b.y - a.y) / 0.12));
      const flush = () => {
        while (run.length > 3) {
          let k = 1, rows = 0;
          while (k < run.length - 1 && k < 48 && rows + rowsOf(run[k - 1], run[k]) <= ROWS) { rows += rowsOf(run[k - 1], run[k]); k++; }
          k = Math.max(k, 2);
          if (run.length - k < 3) break;                  // the rest is short: one piece
          const rest = run.slice(k); run = run.slice(0, k + 1); flush1(); run = rest;   // run[k], the joint, in both
        }
        flush1();
      };
      const look = rv.pts.some(p => p.w >= 30) && rv.valley !== 'braided' ? bigRiverLook(rv.style) : rv.style;
      const flush1 = () => { if (run.length >= 3 && fine.bodies.length < MAX_PIECES) { fine.add({ ...riverFromLine({ id: rv.id + ':' + run[0].i, pts: run.map(p => ({ x: p.x, z: p.z, y: p.y })), width: run.map(p => (p.v === 1 ? p.w * BRAID_WATER : p.w)) }, { style: look }), id: rv.id + ':' + run[0].i, style: look }); added++; } run = []; };
      rv.pts.forEach((p, i) => { if (p.x > box[0] - 60 && p.x < box[2] + 60 && p.z > box[1] - 60 && p.z < box[3] + 60) run.push({ ...p, i }); else flush(); });
      flush();
      if (added >= 4) { added = 0; yield 'rivers'; }
    }
    for (const oa of realm.water.oases) if (Math.abs(oa.x - cx) < R + 100 && Math.abs(oa.z - cz) < R + 100) fine.add({ kind: 'pond', id: oa.id, style: 'tropical_lagoon', level: oa.level, shape: oasisRing(oa, 56, 2) });
    // 12-10 (lag reports #288/#289: a 46 s freeze nearing a waterfall on a 64 km realm): a 3 × 5 km lake was drawn whole,
    // a 4 m grid over all of it (a million points, each measured against its 768-point outline) in ONE step. Now the
    // lakes and the sea are drawn only inside the window (+ its margin, where the ground's own far water takes over) and
    // in tiles of TILE_PTS² grid points, one step each; a lake tile measures the shore only against the outline's edges near it
    // (drawing needs the shore distance only to ~15 m: foam, surf, shallows). The query world keeps the whole lake.
    const drawBroad = [];
    const outer = [box[0] - PAD, box[1] - PAD, box[2] + PAD, box[3] + PAD];
    const lakeStep = WK_STEP.lake / Math.max(0.25, br), seaStep = WK_STEP.sea / Math.max(0.25, br);
    for (const lk of realm.water.lakes) {
      if (lk.dry || !lk.ring?.length || lk.ring.length < 3) continue;
      // the whole outline stays the lake's shape (clipping a curved outline to the box can make a bad polygon that
      // floods the land beside it); only the part drawn is cut to the window
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of lk.ring) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
      // (W1b: no size limit any more — a great lake of 50 km² was left undrawn near; only the window's tiles are built)
      if (x1 < box[0] || z1 < box[1] || x0 > box[2] || z0 > box[3]) continue;
      const spec = { kind: 'lake', id: 'lake' + lk.id, style: lk.style || 'lowland_lake', level: lk.level, shape: lk.ring, margin: 1 };
      broad.add(spec);
      const tiles = tilesOf([x0 - 2, z0 - 2, x1 + 2, z1 + 2], outer, lakeStep);
      const lakeAt = lakeIndex(lk.ring).at(lk.level, 1);
      yield 'lake ' + lk.id;
      for (const t of tiles) {
        if (drawBroad.length >= MAX_TILES) { note('near water: tile cap'); break; }
        const tw = createWaterWorld({ groundAt }), b = tw.add({ ...spec, id: spec.id + ':' + t.join(',') });
        b.bbox = t; b.at = lakeAt;
        drawBroad.push(b);
      }
    }
    // the sea: a level over the part of the window that is sea or shore
    let seaHere = false;
    const g = realm.water.grid;
    for (let z = box[1]; z <= box[3] && !seaHere; z += 150) for (let x = box[0]; x <= box[2]; x += 150) {
      const i = Math.floor(x / g.cell), j = Math.floor(z / g.cell);
      if (i < 0 || j < 0 || i >= g.n || j >= g.n || g.sea[j * g.n + i]) { if (groundAt(x, z) < 1) { seaHere = true; break; } }
    }
    if (seaHere) {
      const style = realm.L.seeds.some(s => s.sea && s.temp < 0.35 && Math.hypot(s.x - cx, s.z - cz) < 9000) ? 'northern_sea' : 'temperate_sea';
      broad.add({ kind: 'sea', id: 'sea', style, level: 0, bounds: [box[0], box[1], box[2], box[3]] });
      for (const t of tilesOf(box, box, seaStep)) { const tw = createWaterWorld({ groundAt }); drawBroad.push(tw.add({ kind: 'sea', id: 'sea:' + t.join(','), style, level: 0, bounds: t })); }
    }
    // the drawing: a view per river piece, oasis pool, lake tile or sea tile, one step each
    const views = [];
    const viewOf = (list, resolution) => { const w = createWaterWorld({ groundAt }); w.bodies.push(...list); return createWaterView(w, { quality, resolution }); };
    for (const b of fine.bodies) { views.push(viewOf([b], fr)); yield b.id; }
    for (const b of drawBroad) { views.push(viewOf([b], br)); yield b.id; }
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
          if (dt > 8) note('near water step ' + Math.round(dt) + ' ms' + (r.value && !r.done ? ' (' + r.value + ')' : ''));
          job.info.steps++; job.info.total += dt; if (dt > job.info.worst) { job.info.worst = dt; job.info.what = r.done ? 'swap' : r.value; }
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
