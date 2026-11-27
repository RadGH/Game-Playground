// World Build — the page's Web Worker: runs the pipeline off the page's thread, sends each stage's picture as it is
// made, then keeps the world and hands the 3D fly view what it asks for, piece by piece (ground chunks, a tile's trees,
// a town, the bridges) — the way a game server would stream a big map.
//
// Messages in:  { type: 'build', brief, seed, mpp, edits }   { type: 'pick', x, z }   { type: 'chunk', key, x0, z0, size, step }
//               { type: 'tile', key, tx, tz }   { type: 'town', id }   { type: 'bridges', box }   { type: 'overview', step }
// Messages out: { type: 'stage', id, ms, pic }   { type: 'done', … }   { type: 'error', message }   and a reply per ask

import { runPipeline } from './pipeline.js';
import { stagePicture } from './preview.js';
import { treesInTile, TILE } from './detail.js';
import { BIOMES, BIOME_ID, PAINT } from './themes.js';
import { TREE_SPECIES } from '../../prototypes/oathwild/js/world/scatter.js';
import { toMapJson, toTownsJson } from './export.js';

const ROOT = new URL('../../', import.meta.url);
const read = async p => (await fetch(new URL(p, ROOT))).json();
let W = null;

let rid = 0;
const post = (msg, transfer = [], r = rid) => self.postMessage({ ...msg, rid: r }, transfer);
// the fly view's painted ground layers (fly/ground-mat.js LAYERS, same order)
export const LAYERS = ['grass', 'wild', 'forest', 'dirt', 'soil', 'sand', 'marsh', 'gravel', 'snow', 'ash', 'heath', 'dust'];
const PAINT_LAYER = new Uint8Array(BIOMES.length);
BIOMES.forEach((b, i) => { PAINT_LAYER[i] = Math.max(0, LAYERS.indexOf(PAINT[b])); });
const SPECIES = Object.keys(TREE_SPECIES);

self.onmessage = async e => {
  const m = e.data;
  rid = m.rid ?? 0;
  try {
    if (m.type === 'build') return await build(m);
    if (!W) throw new Error('no world yet');
    if (m.type === 'pick') return post({ type: 'pick', ...pick(m.x, m.z) });
    if (m.type === 'chunk') { const c = chunk(m); return post({ type: 'chunk', key: m.key, ...c }, [c.heights.buffer, c.water.buffer, c.paint.buffer]); }
    if (m.type === 'tile') { const t = tile(m.tx, m.tz); return post({ type: 'tile', key: m.key, ...t }, [t.trees.buffer, t.rocks.buffer]); }
    if (m.type === 'town') return post({ type: 'town', id: m.id, ...town(m.id) });
    if (m.type === 'bridges') return post({ type: 'bridges', key: m.key, ...bridges(m.box) });
    if (m.type === 'export') return post({ type: 'export', map: toMapJson(W), towns: toTownsJson(W) });
  } catch (err) {
    post({ type: 'error', ask: m.type, key: m.key, message: err.message, stack: String(err.stack || '').split('\n').slice(0, 4).join('\n') });
  }
};

async function build({ brief, seed, mpp = 4, edits = null }) {
  W = null;
  const myRid = rid;   // (other asks may arrive while the build awaits)
  const t0 = performance.now();
  const world = await runPipeline(brief, {
    read, seed, edits,
    onStage: (id, ms, w) => {
      if (id === 'edits') return;
      // the brief's picture needs only the brief; the checks picture is sent at the end (it shows the report)
      if (id === 'checks') return;
      const pic = stagePicture(id === 'brief' ? { brief: w.brief, pin: w.pin, bounds: { ...w.brief.size.bounds } } : w, id, { mpp });
      post({ type: 'stage', id, ms, pic }, [pic.rgba.buffer], myRid);
    },
  });
  W = world;
  const pic = stagePicture(W, 'checks', { mpp });
  post({ type: 'stage', id: 'checks', ms: W.stages.find(s => s.id === 'checks').ms, pic }, [pic.rgba.buffer], myRid);
  const places = Object.values(W.places).filter(p => p.kind !== 'pass').map(p => ({ id: p.id, name: p.name, kind: p.kind, type: p.type, region: p.region, at: p.at, levels: p.levels, pinned: !!p.pinned, y: p.y }));
  post({
    type: 'done', ms: Math.round(performance.now() - t0), stages: W.stages, report: { ok: W.report.ok, checks: W.report.checks, leftovers: W.report.leftovers, edits: W.report.edits },
    numbers: W.numbers, fingerprint: W.fingerprint, places, bounds: W.bounds, seed: W.seed, briefId: W.brief.id, briefName: W.brief.name,
    regions: W.regionList.map(r => ({ id: r.id, name: r.name, levels: r.levels, theme: r.theme, pinned: !!r.pinned })),
    towns: W.placeOrder.filter(id => W.places[id].kind === 'town').concat(W.pinTownPlan ? Object.keys(W.pin.data.towns).filter(k => !k.startsWith('_') && k !== 'idles') : []),
    sea: W.brief.sea.edges, layers: LAYERS, species: SPECIES, start: W.startAt, startMoved: W.startMoved || null, unplaced: W.unplaced,
    townsAt: Object.fromEntries(Object.values(W.places).filter(p => p.kind === 'town').map(p => [p.id, p.at])),
  }, [], myRid);
}

function pick(x, z) {
  const T = W.T;
  const w = T.waterAt(x, z);
  let near = null, nd = Infinity;
  for (const p of Object.values(W.places)) { if (p.kind === 'pass') continue; const d = Math.hypot(p.at[0] - x, p.at[1] - z); if (d < nd) { nd = d; near = p; } }
  const region = W.regionList.find(r => r.id === T.regionAt(x, z));
  return { x, z, y: Math.round(T.heightAt(x, z) * 10) / 10, biome: T.biomeAt(x, z), region: region?.name, levels: T.levelBandAt(x, z), water: w && w.depth > 0 ? w : null, walkable: T.walkable(x, z), slope: Math.round(T.slopeAt(x, z)), near: near ? { name: near.name, kind: near.kind, d: Math.round(nd) } : null, road: T.roadAt(x, z, 20)?.road || null };
}

/**
 * One ground chunk: (n + 2)² heights (a one-vertex border for normals), n² water surfaces (NaN = dry) and a paint map
 * (layer index per 4·step/2 m cell). Vertex (i, k) sits at (x0 + i·step, z0 + k·step); outside the world it repeats
 * the edge.
 */
function chunk({ x0, z0, size, step }) {
  const n = Math.round(size / step) + 1, nb = n + 2;
  const heights = new Float32Array(nb * nb), water = new Float32Array(n * n);
  const B = W.bounds, cell = W.cell;
  const gi = x => Math.min(W.nx - 1, Math.max(0, Math.round((x - B.minX) / cell)));
  const gk = z => Math.min(W.nz - 1, Math.max(0, Math.round((z - B.minZ) / cell)));
  for (let k = -1; k <= n; k++) {
    const row = gk(z0 + k * step) * W.nx;
    for (let i = -1; i <= n; i++) {
      const j = row + gi(x0 + i * step);
      heights[(k + 1) * nb + (i + 1)] = W.H[j];
      if (i >= 0 && k >= 0 && i < n && k < n) {
        // a coarse chunk keeps water a vertex finds anywhere in its cell (narrow rivers do not vanish far away)
        let w = W.water[j];
        if (Number.isNaN(w) && step > 2) { const r = Math.min(step / 2 / cell, 3) | 0; for (let dk = -r; dk <= r && Number.isNaN(w); dk++) for (let di = -r; di <= r && Number.isNaN(w); di++) { const jj = Math.min(W.nz - 1, Math.max(0, gk(z0 + k * step) + dk)) * W.nx + Math.min(W.nx - 1, Math.max(0, gi(x0 + i * step) + di)); if (W.wkind[jj] === 1 || W.wkind[jj] === 3 || W.wkind[jj] === 4) w = W.water[jj]; } }
        water[k * n + i] = w;
      }
    }
  }
  const bg = W.T.biomeGrid, pn = 64, pc = size / pn;
  const paint = new Uint8Array(pn * pn);
  for (let k = 0; k < pn; k++) for (let i = 0; i < pn; i++) {
    const x = x0 + (i + 0.5) * pc, z = z0 + (k + 0.5) * pc;
    const bi = Math.min(bg.nx - 1, Math.max(0, Math.floor((x - bg.minX) / bg.cell))), bk = Math.min(bg.nz - 1, Math.max(0, Math.floor((z - bg.minZ) / bg.cell)));
    paint[k * pn + i] = PAINT_LAYER[bg.ids[bk * bg.nx + bi]];
  }
  return { n, x0, z0, size, step, heights, water, paint, pn };
}

/** One tile's trees (x, y, z, rot, height, species index) and solid rocks (x, y, z, rot, scale, kind), packed. */
function tile(tx, tz) {
  const s = treesInTile(W, W.T, tx, tz);
  const trees = new Float32Array(s.trees.length * 6);
  s.trees.forEach((t, i) => trees.set([t.x, t.y, t.z, t.rot || 0, t.h || TREE_SPECIES[t.art].h, SPECIES.indexOf(t.art)], i * 6));
  const solid = s.decor.filter(d => /rock|boulder|cliff|stump|log/.test(d.art));
  const rocks = new Float32Array(solid.length * 5);
  solid.forEach((d, i) => rocks.set([d.x, d.y, d.z, d.rot, d.scale * (d.r || 0.6) * 1.6], i * 5));
  const box = { minX: tx * TILE, maxX: (tx + 1) * TILE, minZ: tz * TILE, maxZ: (tz + 1) * TILE };
  const sets = [];
  for (const sp of W.setPieces) for (const q of sp.parts) if (q.at[0] >= box.minX && q.at[0] < box.maxX && q.at[1] >= box.minZ && q.at[1] < box.maxZ) sets.push(q);
  return { tx, tz, trees, rocks, sets, count: s.trees.length };
}

/** A height patch (2 m vertices) round a box, so the page can build things that stand on the ground exactly. */
function patch(minX, minZ, maxX, maxZ) {
  const B = W.bounds, cell = W.cell;
  const i0 = Math.max(0, Math.floor((minX - B.minX) / cell)), i1 = Math.min(W.nx - 1, Math.ceil((maxX - B.minX) / cell));
  const k0 = Math.max(0, Math.floor((minZ - B.minZ) / cell)), k1 = Math.min(W.nz - 1, Math.ceil((maxZ - B.minZ) / cell));
  const nx = i1 - i0 + 1, nz = k1 - k0 + 1, h = new Float32Array(nx * nz);
  for (let k = 0; k < nz; k++) h.set(W.H.subarray((k0 + k) * W.nx + i0, (k0 + k) * W.nx + i0 + nx), k * nx);
  return { minX: B.minX + i0 * cell, minZ: B.minZ + k0 * cell, cell, nx, nz, heights: h };
}

function town(id) {
  const pinned = !!W.places[id]?.pinned;
  const P = pinned ? W.pinTownPlan : W.townPlan;
  const p = W.places[id];
  if (!P || !p) return { plan: null };
  const R = (p.radius || 60) + 60;
  const near = a => Math.hypot(a[0] - p.at[0], a[1] - p.at[1]) < R;
  const plan = {
    houses: P.houses.filter(h => h.town === id), yards: P.yards.filter(y => near(y.at)), fences: P.fences.filter(f => near(f.a)),
    walls: P.walls.filter(w => near(w.a)), props: P.props.filter(q => near(q.at)), boxes: [], circles: [], trees: [], spots: {}, graph: { nodes: [], edges: [] }, villagers: [],
  };
  return { plan, patch: patch(p.at[0] - R, p.at[1] - R, p.at[0] + R, p.at[1] + R), at: p.at, name: p.name };
}

function bridges(box) {
  const list = W.bridges.filter(b => b.kind === 'bridge' && b.at[0] >= box.minX && b.at[0] < box.maxX && b.at[1] >= box.minZ && b.at[1] < box.maxZ);
  return { list: list.map(b => ({ ...b, patch: patch(Math.min(b.a[0], b.b[0]) - 20, Math.min(b.a[1], b.b[1]) - 20, Math.max(b.a[0], b.b[0]) + 20, Math.max(b.a[1], b.b[1]) + 20) })) };
}
void BIOME_ID;
