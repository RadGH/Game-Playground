// Realm Kit — what covers the ground at a point: the biome (Biome Kit ids + Realm Kit's own), the eight ground layers
// the terrain shader paints with, their tints, the forest canopy share (the far view's forests) and any water surface.
//
//   getBiome(id)                       { id, label, ground: { surface, second, mix, color }, trees: { species, density, season } }
//   registerBiome(id, def)             a game's own biome (same shape)
//   LAYERS                             the eight ground pictures, in shader order
//   createSurface(realm) → surfaceAt(x, z, h, steep, out)   steep = 1 − normal.y (0 flat … 1 vertical)
//      out: { w: Float32Array(8) layer weights, tint [r, g, b] (soil layers), rock [r, g, b], canopy 0..1,
//             water (surface height, or -1e4 for none), biome (id), prov (province id), trees (per hectare),
//             wf: Float32Array(8) the weights BEFORE the slope rules (no rock for steepness, snow as if flat),
//             r0 (where steep rock starts, 1 − normal.y), sand (share of that rock that is sandstone),
//             road / trail (m from the nearest road's / trail's edge, < 0 on it), town (0..1 inside a town),
//             bare (0..1: what roads, trails and towns clear of grass and small things),
//             edit (H4: the id of the player edit here — js/groundedits.js — or null) }
//      W3 / S3: no trees or forest canopy on a road (+4 m), a trail (+1.5 m) or in a town; grass and ground detail
//      read bare.
//      R3 (2026-12-10): the ground shader takes wf + r0 + sand and applies the slope rules PER PIXEL (js/groundmat.js),
//      so a stretched cliff triangle can no longer smear grass down the face or rock onto the ledge above.
import { loadJSON, PROVINCES, bandBiome } from './provinces.js';
import { makeNoise, subSeed, smooth, clamp } from './noise.js';
import { oasisShore } from './water.js';
import { CLEAR } from './towngrounds.js';
import { stillIndex } from './waterlook.js';
/** H5: player road surfaces the ground shader paints per pixel (js/groundmat.js setEdits; meta.surface of a road edit). */
export const PAINTED_SURFACES = new Set(['dirt', 'gravel', 'paved']);
export const BRAID_WATER = 2.6;     // how far across its gravel bed (× the channel half-width) a braided river spreads

const BK = await loadJSON(new URL('../../biomekit/data/biomes.json', import.meta.url));
const TK = await loadJSON(new URL('../../treekit/data/biomes.json', import.meta.url));
const OWN = await loadJSON(new URL('../data/biomes.json', import.meta.url));

export const LAYERS = Object.freeze(['grass', 'forest', 'dirt', 'sand', 'mud', 'sandstone', 'rock', 'snow']);
const SURF = { grass: 0, forest_floor: 1, dirt: 2, gravel: 2, ash: 2, sand: 3, mud: 4, snow: 7 };
/** Native colours of the ground pictures (linear-ish sRGB means), so a biome's colour is what shows from afar. */
export const LAYER_MEAN = { grass: '#6d8a43', forest: '#5d5a3a', dirt: '#8a6e52', sand: '#cdb88f', mud: '#5d5540', sandstone: '#b07a58', rock: '#8a8784', snow: '#eef2f6' };
const ROCK_TINT = { granite: '#8f8c88', sandstone: '#c08060', basalt: '#4a4644', limestone: '#bdb7a6', slate: '#6c7078', snowgranite: '#a9adb2' };
const SURF_TINT = { gravel: '#8f877a', ash: '#5a5452' };

const BIOMES = new Map();
function resolve(id, def) {
  let trees = def.trees;
  if (typeof trees === 'string') { const t = TK.biomes?.[trees] || TK[trees]; trees = t ? { species: t.species, density: t.density, season: t.season || 'summer', shrubs: t.shrubs, shrubCount: t.shrubCount } : null; }
  if (trees && trees.density === undefined) trees.density = 20;
  // the understory (S2b): the Tree Kit / Biome Kit shrubs, per hectare (js/plant.js plants them near the camera)
  if (trees) trees = { ...trees, shrubs: trees.shrubs || null, shrubCount: trees.shrubCount || 0 };
  return { id, label: def.label || id, ground: def.ground || { surface: 'grass', color: '#7a9a50', mix: 0 }, trees: trees || { species: {}, density: 0 } };
}
// H2 leftovers: a Biome Kit biome's ground can be given an exact colour here (OWN.groundLook { id: { look: '#rrggbb' } }):
// it is then tinted channel by channel to that colour, not by brightness only (Crystal Fields' gravel read as warm
// sand-brown on the dirt picture; it is now a pale grey-lilac)
const withLook = (id, def) => OWN.groundLook?.[id] ? { ...def, ground: { ...(def.ground || {}), ...OWN.groundLook[id] } } : def;
for (const [id, def] of Object.entries(BK.biomes)) BIOMES.set(id, resolve(id, withLook(id, def)));
for (const [id, def] of Object.entries(OWN.biomes)) BIOMES.set(id, resolve(id, def));
export const registerBiome = (id, def) => { BIOMES.set(id, resolve(id, def)); return BIOMES.get(id); };
export const getBiome = id => BIOMES.get(id) || BIOMES.get('meadow');
export const biomeIds = () => [...BIOMES.keys()];

export const hexRGB = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const MEAN = Object.fromEntries(Object.entries(LAYER_MEAN).map(([k, v]) => [k, hexRGB(v)]));

export function createSurface(realm) {
  const { shape, water, L } = realm;
  const nz = makeNoise(subSeed(realm.seed, 'surface'));
  const pw = { n: 0, prov: new Array(4), w: new Float64Array(4) };
  const tmp = new Float32Array(8);
  // W1: the lakes and the sea per WORLD grid cell (16 m at 32 km): the water fills exactly the basin the ground draws
  const g = realm.world ? { n: realm.world.N, cell: realm.world.cell, sea: realm.world.sea, lake: realm.world.lake } : water.grid;
  const seaNear = (x, z) => {
    const i = Math.floor(x / g.cell), j = Math.floor(z / g.cell);
    if (i < 0 || j < 0 || i >= g.n || j >= g.n) return true;          // past the realm's edge, low ground is the sea
    // R6 (owner: the open sea's edge at the coasts showed as steps from high above): the sea's water reached only a
    // 5 × 5 cell window round the sea cells, so ground just under sea level past it stayed dry, its edge a staircase of
    // cells. Now any ground under sea level within ~4.5 cells of a sea cell (a round reach, by the cells' centres)
    if (g.sea[clamp(j, 0, g.n - 1) * g.n + clamp(i, 0, g.n - 1)]) return true;
    const fx = x / g.cell - 0.5, fz = z / g.cell - 0.5;
    for (let dj = -4; dj <= 4; dj++) for (let di = -4; di <= 4; di++) {
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= g.n || jj >= g.n) continue;
      if (g.sea[jj * g.n + ii] && (ii - fx) ** 2 + (jj - fz) ** 2 < 20.25) return true;
    }
    return false;
  };
  // the nearest lake within ~1.7 cells (by distance to the lake cells' centres, so where its water reaches past the
  // ground's shore the edge is round, never the square of a cell window — S2c, the owner's "square shapes on lakes")
  const lakeNear = (x, z) => {
    const i = Math.floor(x / g.cell), j = Math.floor(z / g.cell);
    if (i < 0 || j < 0 || i >= g.n || j >= g.n) return null;
    let best = null, bd = (1.7 * g.cell) ** 2;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const ii = clamp(i + di, 0, g.n - 1), jj = clamp(j + dj, 0, g.n - 1), id = g.lake[jj * g.n + ii]; if (id < 0) continue;
      const d = ((ii + 0.5) * g.cell - x) ** 2 + ((jj + 0.5) * g.cell - z) ** 2; if (d < bd) { bd = d; best = water.lakes[id]; }
    }
    return best;
  };

  // the sea's style: a cold sea where the coast is cold, a lagoon where it is hot (the fields' temperature at sea level)
  const seaTemp = (x, z) => (realm.fields?.tempAt ? realm.fields.tempAt(clamp(x, 0, realm.size), clamp(z, 0, realm.size), 0) : 0.5);
  const seaStyle = (x, z) => { const t = seaTemp(x, z); return t < 0.3 ? 1 : t > 0.8 ? 2 : 0; };
  const netOut = { road: 1e9, roadTier: '', trail: 1e9, town: 0 };
  const geOut = { on: false, id: null, kind: null, core: 1e9 };
  const nearFallTop = (x, z, lv) => { for (const f of water.falls || []) if (Math.abs(f.top - lv) < 4 && Math.abs(f.x - x) < 90 && Math.abs(f.z - z) < 90) return true; return false; };
  const lakeIn = (x, z) => { const i = Math.floor(x / g.cell), j = Math.floor(z / g.cell); if (i < 0 || j < 0 || i >= g.n || j >= g.n) return null; const id = g.lake[j * g.n + i]; return id >= 0 ? water.lakes[id] : null; };
  return function surfaceAt(x, z, h, steep, out) {
    const w = out.w; w.fill(0); const wf = out.wf; wf.fill(0); let r0a = 0, sanda = 0;
    shape.regionAt(x, z, shape.lookup());
    const P = shape.provWeights(x, z, pw);
    const nr = water.near(x, z);
    let tr = 0, tg = 0, tb = 0, rr = 0, rg = 0, rb = 0, canopy = 0, trees = 0;
    let bestW = -1; out.biome = 'meadow'; out.prov = P.prov[0];
    const patch = 0.5 + 0.5 * nz.fbm(x / 2600, z / 2600, 3);
    const jitter = 70 * nz.n2(x / 300, z / 300);
    let water0 = -1e4, still = -1e4, stillStyle = 0, seaT = -1;
    const Tk = realm.fields ? realm.fields.tempAt(x, z, h) : null;
    // water surfaces (the far view paints them; the Water Kit draws them near)
    // (R6: low land beside the sea carries the sea level too — under its ground, so dry — so a shore triangle cuts the
    // water along the true contour; a land corner with no water level pulled the cut to the water corners: saw teeth)
    if (h < 2.5 && seaNear(x, z)) { water0 = still = 0; seaT = seaTemp(x, z); stillStyle = seaT < 0.3 ? 1 : seaT > 0.8 ? 2 : 0; }
    const lk = lakeNear(x, z);
    // (W1b: within 30 m under the level, was 12: lake beds are 2 m+ deep now and a steep shore cell drawn smoothly dips
    // further under the level just outside the lake's cells)
    // (R7, owner report 307: at a fall's lip the lake's level reached 30 m down the cliff beyond it — a flat sheet of
    // water over the drop, its edge cut into spikes by the rock; by a fall's top only the lake's own cells carry it)
    if (lk && !lk.dry && (lakeIn(x, z) === lk || (h > lk.level - 30 && (h > lk.level - 3 || !nearFallTop(x, z, lk.level))))) { water0 = Math.max(water0, lk.level); if (lk.level > still) { still = lk.level; stillStyle = stillIndex(lk.style); seaT = -1; } }
    // a braided river spreads over most of its gravel bed: the bars stand out of it as islands
    if (nr && nr.seg >= 0 && nr.wet && nr.d < (nr.valley === 1 ? nr.w * BRAID_WATER : nr.w + 1)) water0 = Math.max(water0, nr.s);
    // R5: a river come down to sea level (a harbour basin at its mouth, js/water.js) IS the sea there: the still water
    // draws it, so its shore is the ground's own contour and the river's ribbon hands over under it. Calm (no swell).
    let calm = 0;
    if (nr && nr.seg >= 0 && nr.wet && nr.s < 0.01 && nr.d < nr.w + 14 && h < 0.5 && still < 0) { water0 = Math.max(water0, 0); still = 0; seaT = seaTemp(x, z); stillStyle = seaT < 0.3 ? 1 : seaT > 0.8 ? 2 : 0; calm = 1; }
    else if (still === 0 && nr && nr.seg >= 0 && nr.wet && nr.s < 0.01 && nr.d < nr.w + 40) calm = 1 - smooth(nr.w + 14, nr.w + 40, nr.d);
    for (const oa of water.oases) if (Math.abs(x - oa.x) < oa.r * 1.8 && Math.abs(z - oa.z) < oa.r * 1.8 && oasisShore(oa, x, z) < 0) { water0 = Math.max(water0, oa.level); if (oa.level > still) { still = oa.level; stillStyle = stillIndex('tropical_lagoon'); seaT = -1; } }
    for (let k = 0; k < P.n; k++) {
      const pv = PROVINCES[P.prov[k]], pk = P.w[k];
      // the biome: by altitude band, then the special places
      let bid = bandBiome(pv, h < 4 ? h : Math.max(4, h + jitter), patch);
      // W1: high ground is zoned by its climate whatever the province (the fields' temperature falls with height):
      // a range rising out of a forest province gets a tree line, bare rock and snow, not forest to the top
      if (Tk !== null && !pv.sea && h > 450) {
        const T = Tk - 0.02 * nz.n2(x / 400, z / 400);
        if (T < 0.07) bid = 'snow_peaks'; else if (T < 0.15) bid = 'mountain_rock'; else if (T < 0.23 && h > 700) bid = 'alpine_treeline';
      }
      if (pv.sea) bid = h < -1.5 ? 'sea_floor' : 'beach';
      else if (h < 2.5 && seaNear(x, z)) bid = (pv.bands[0].below !== undefined && pv.bands[0].below <= 3) ? pv.bands[0].biome || 'beach' : 'beach';
      if (lk?.dry && h < lk.level + 1.6) bid = 'salt_flat';
      if (nr) {
        if (nr.oasis !== undefined && nr.oasis < 140 + 40 * nz.n2(x / 60, z / 60)) bid = 'oasis';
        else if (nr.seg >= 0) {
          if (!nr.wet && nr.d < nr.w + 6) bid = 'dry_wash';
          else if (nr.wet && nr.d < (nr.valley === 1 ? nr.w * 3.2 : nr.w + 1.5)) bid = 'riverbed';
          else if (nr.wet && pv.river?.green && nr.d < nr.w + 70 + 50 * nz.n2(x / 90, z / 90)) bid = 'desert_river';
        }
      }
      const B = getBiome(bid);
      if (pk > bestW) { bestW = pk; out.biome = bid; }
      const G = B.ground;
      const a = SURF[G.surface] ?? 0, b = SURF[G.second] ?? 2;
      const mix = clamp((G.mix || 0) * (0.6 + 0.8 * (0.5 + 0.5 * nz.n2(x / 40, z / 40))), 0, 1);
      tmp.fill(0); tmp[a] += 1 - mix; tmp[b] += mix;
      const col = hexRGB(G.look || SURF_TINT[G.surface] || G.color), mean = MEAN[LAYERS[a]];
      if (SURF_TINT[G.surface] && !G.look) {
        // a surface drawn with another layer's painting (ash, gravel on the dirt picture): tinted mostly by brightness —
        // channel by channel, grey ash over the brown dirt painting came out pink (lead 2026-12-10)
        const lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], L0 = lum(col) / lum(mean);
        tr += pk * L0 * (1 + 0.3 * (col[0] / mean[0] / L0 - 1)); tg += pk * L0 * (1 + 0.3 * (col[1] / mean[1] / L0 - 1)); tb += pk * L0 * (1 + 0.3 * (col[2] / mean[2] / L0 - 1));
      } else { tr += pk * col[0] / mean[0]; tg += pk * col[1] / mean[1]; tb += pk * col[2] / mean[2]; }
      const rc = hexRGB(pv.rockTint || ROCK_TINT[pv.rock] || '#8f8c88'), rl = pv.rock === 'sandstone' ? 5 : 6, rm = MEAN[LAYERS[rl]];
      rr += pk * rc[0] / rm[0]; rg += pk * rc[1] / rm[1]; rb += pk * rc[2] / rm[2];
      // rock where it is steep (earlier on high, bare provinces), snow above the snow line where it can settle
      // (S2c, the lead's look: rock showed as giant paving stones on gentle forest and taiga slopes — rock now starts
      // at ~40° on high bare provinces, ~46° elsewhere)
      // C1 (owner, seed 47: rock in teeth along a dune ridge): a dune's slip face is loose sand at its angle of repose,
      // never rock — rock in dune country only on real walls (~55°+)
      const r0 = pv.relief.kind === 'dunes' ? 0.42 : pv.relief.kind === 'alpine' || pv.tier >= 3 ? 0.23 : 0.3;
      const rock = smooth(r0, r0 + 0.14, steep + 0.05 * nz.n2(x / 25, z / 25));
      const sl = pv.snowline + 140 * nz.fbm(x / 700, z / 700, 2);
      const snow = smooth(sl - 60, sl + 90, h) * (1 - smooth(0.26, 0.48, steep + 0.08 * nz.n2(x / 70, z / 70))) + (G.surface === 'snow' ? 0.6 : 0);
      const snF = clamp(smooth(sl - 60, sl + 90, h) + (G.surface === 'snow' ? 0.6 : 0), 0, 1);
      for (let i = 0; i < 8; i++) wf[i] += pk * tmp[i] * (1 - snF);   // tmp is still the biome's own mix here
      wf[7] += pk * snF; r0a += pk * r0; if (rl === 5) sanda += pk;
      for (let i = 0; i < 8; i++) tmp[i] *= 1 - rock;
      tmp[rl] += rock;
      const sn = clamp(snow, 0, 1);
      for (let i = 0; i < 8; i++) tmp[i] *= 1 - sn;
      tmp[7] += sn;
      for (let i = 0; i < 8; i++) w[i] += pk * tmp[i];
      const dens = (B.trees?.density || 0) * (1 - rock) * (1 - sn) * (h < 0.3 ? 0 : 1);
      trees += pk * dens;
      canopy += pk * clamp(dens / 70, 0, 1);
    }
    out.r0 = r0a; out.sand = sanda;
    out.tint[0] = tr; out.tint[1] = tg; out.tint[2] = tb;
    out.rock[0] = rr; out.rock[1] = rg; out.rock[2] = rb;
    // forests come in stands with clearings: the far canopy and the planting share this
    const stand = smooth(-0.35, 0.15, nz.fbm(x / 520 + 9, z / 520 - 3, 3));
    out.canopy = canopy * stand; out.trees = trees * (0.25 + 0.75 * stand);
    if (nr && nr.seg >= 0 && nr.d < nr.w + 4) { out.canopy = 0; out.trees = 0; }
    if (water0 > h + 0.05) { out.canopy = 0; out.trees = 0; }
    // W3 / S3: roads, trails and towns clear the ground (the trees, the far canopy, grass and small things)
    const nq = realm.netQuery;
    if (nq) {
      nq.at(x, z, netOut);
      out.road = netOut.road; out.trail = netOut.trail; out.town = netOut.built;      // (what the town keeps clear: its circle, or only what is built)
      if (netOut.road < 4 || netOut.trail < 1.5 || netOut.built > 0.3 || netOut.builtD < CLEAR.tree) { out.canopy = 0; out.trees = 0; }
      out.bare = Math.max(1 - smooth(0.2, 1.2, netOut.road), 1 - smooth(0, 0.8, netOut.trail), netOut.built);      // (a town: its paved streets and yards — no grass through the paving)
    } else { out.road = out.trail = 1e9; out.town = 0; out.bare = 0; }
    // H4: the player's edits (js/groundedits.js) — a pad, a road corridor and their banks are worked earth: no trees,
    // canopy, grass or small things, the ground drawn as dirt (a game paints its own surface over it)
    const ge = realm.edits;
    if (ge && ge.size) {
      ge.at(x, z, h, geOut); out.edit = geOut.on ? geOut.id : null;
      if (geOut.on) {
        // (H12: a clear patch is no road and keeps its land's colours unless it names a surface)
        const clear = geOut.kind === 'clear', keepLand = clear && !ge.get(geOut.id)?.meta?.surface;
        if (!clear) out.road = Math.min(out.road, -1);
        out.canopy = 0; out.trees = 0; out.bare = 1;
        // H5: a road's core with a painted surface (dirt / gravel / paved, js/groundmat.js setEdits) keeps the land's
        // own layers under it — the paint draws the road to its exact edge; worked earth here would bleed a ragged
        // 2 m vertex fringe past it. Its banks (cut or fill) stay worked earth.
        const painted = geOut.core <= 0 && geOut.kind === 'road' && PAINTED_SURFACES.has(ge.get(geOut.id)?.meta?.surface);
        if (!painted && !keepLand) { w.fill(0); wf.fill(0); w[2] = 1; wf[2] = 1; }
      }
    } else out.edit = null;
    out.water = water0;
    // W2: the still water alone (sea, lakes, oasis pools) and its style — what the ground pieces draw as water; rivers
    // are ribbons (js/water3d.js). out.water (any water) stays what the walker and the vehicles feel.
    out.still = still; out.stillStyle = stillStyle; out.seaT = seaT; out.calm = calm;     // R5 calm: a harbour basin has no swell; S7: the sea's warmth here (its colours blend by it; -1 not sea)
    return out;
  };
}
export const newSurfaceOut = () => ({ w: new Float32Array(8), wf: new Float32Array(8), r0: 0.3, sand: 0, tint: [1, 1, 1], rock: [1, 1, 1], canopy: 0, water: -1e4, still: -1e4, stillStyle: 0, seaT: -1, calm: 0, biome: '', prov: '', trees: 0, road: 1e9, trail: 1e9, town: 0, bare: 0, edit: null });
