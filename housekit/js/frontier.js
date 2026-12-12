// House Kit — the FRONTIER culture's buildings and pieces, and STAGED CONSTRUCTION (H9, 2026-12-12, for Farhaul: a
// near-future frontier — rugged and sleek, not military, not chrome). Pure (no three.js, no files).
//
// Buildings (style 'prefab', a house record with `frontier: <id>` from styles.json frontier.buildings; a prefab house with no
// id is a home, or a shop when it has one): a concrete slab, a steel frame (columns every 3 m cell and ring beams at
// every storey, standing proud of the walls), prefab panel walls with strip windows, glazed shop fronts, curtain walls,
// roller doors and slit windows, metal roofs (flat with a parapet and coping, mono-pitch, low gable), pale cyan light
// strips (Vehicle Kit's frontier shells), backlit pictogram signs (no letters), roof units, solar rows, lattice masts,
// dishes, water tanks, beacons, balconies on blocks and towers (6-8 storeys).
//
//   describePrefab(h, S, ctx, look) → { parts, look, smoke: [], w, d }      (describeHouse calls it for a prefab house)
//   prefabBoxes(h, S)               → colliders: the footprint, slab to the top of what is drawn (walls + roof)
//   prefabTop(h, S)                 → { wall, roof }: the wall top and the highest roof edge (y)
//
// Staged construction (owner design §12.1: staked plot → foundation → frame and scaffold → walls → roof and signs):
// a building site is its finished house with stakes and a scaffold added (parts flagged `site`), drawn in the same chunk
// mesh; the stage is a per-house clip height in the one material (build.js setSites / setStage — uniforms only, no new
// meshes per stage). The numbers here are the shader's:
//   STAGES                          ['lot', 'stakes', 'foundation', 'frame', 'walls', 'roof']   (0..5; 5 = finished)
//   siteState(h, stage, S)          → { clip (m above the floor; null = none), stakes, scaffold, frame }
//   siteParts(h, S)                 → the stakes + scaffold parts (house frame, world y), flagged site: 'stake' | 'scaffold'
//   siteBoxes(h, stage, S, houseBoxesFn) → the colliders of what that stage draws
//   partShown(part, ys, h, stage, S) → is a part drawn at this stage (ys = its vertices' heights) — the shader's rule in JS
//
// Pieces (merged into TRADE_PROPS by js/trades.js: describeProp / tradePropBoxes / colliders = drawn tests take them):
//   strip-lamp · water-tower · comms-mast · frontier-canopy (p.w, p.d, p.h) · frontier-pump · bike-rack · storage-tank ·
//   cargo-container (p.colour) · monument · truck-shelter (p.w, p.d)
import { r3, pen } from './pen.js';
import { icon } from './town-pieces.js';
import { PROJECT_PIECES } from './project-pieces.js';

const STRIP = '#86eaea', GRAPHITE = '#737b84', STEEL_T = '#c4cad0', TEAL = '#3d8088', GLASS = '#6f97a6';
/** xorshift streams (the same arithmetic as describe.js rngFor: kept here so this file imports nothing of describe.js) */
function rngFor(seed, key) { let h = 2166136261 ^ (seed >>> 0); for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); } let a = (h >>> 0) || 1; return () => { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; return ((a >>> 0) % 10000) / 10000; }; }

export const STAGES = Object.freeze(['lot', 'stakes', 'foundation', 'frame', 'walls', 'roof']);

/** The building's frontier record (styles.json frontier.buildings), or a stand-in for a plain prefab house. */
export function frontierOf(h, S) {
  const B = h.frontier ? S.frontier?.buildings?.[h.frontier] : null;
  return B || { face: h.shop ? 'shop' : 'home', roof: null, extras: [] };
}
const isPrefab = (h, S) => !!h.frontier || S.styles[h.style]?.family === 'prefab';
export { isPrefab };

/** The roof the building has: its record's, else the culture's roll (flat ← 'flat', mono ← 'shallow', gable ← 'classic'). */
function roofOf(B, look) { return B.roof || { flat: 'flat', shallow: 'mono', 'shallow-hip': 'mono', classic: 'gable' }[look?.roofShape] || 'flat'; }

/** Wall top and roof top (world y) — the parapet, the mono-pitch front or the ridge. */
export function prefabTop(h, S, look = null) {
  const F = S.frontier, B = frontierOf(h, S), top = h.floorY + h.storeys * S.cell, D = h.d ?? h.cells[1] * S.cell;
  const roof = roofOf(B, look || { roofShape: h.roofShape || null });
  const rise = roof === 'mono' ? D * F.mono : roof === 'gable' ? D / 2 * F.gable : 0;
  return { wall: r3(top), roof: r3(roof === 'flat' ? top + F.parapet + 0.06 : top + rise + (roof === 'gable' ? 0.16 : 0.1)), rise: r3(rise), kind: roof };
}

/**
 * Describe one prefab building (house frame: x along the front, z away from the street, front = −z; y = world height).
 */
export function describePrefab(h, S, ctx = {}, L = {}) {
  const F = S.frontier, B = frontierOf(h, S), C = S.cell, [wc, dc] = h.cells, W = h.w ?? wc * C, D = h.d ?? dc * C, N = h.storeys;
  const floorY = h.floorY, base = h.baseY ?? floorY - 0.3, top = floorY + N * C;
  const parts = [];
  const add = (o, tag, site = null) => { o.tag = tag; if (site) o.site = site; parts.push(o); return o; };
  const box = (m, t, w, hh, d, x, y, z, tag, extra = {}) => add({ s: 'box', m, t, w: r3(w), h: r3(hh), d: r3(d), p: [r3(x), r3(y), r3(z)], ...extra }, tag, extra.site || null);
  const face = B.face || (h.shop ? 'shop' : 'home');
  const T = prefabTop(h, S, L), roof = T.kind, rise = T.rise;
  // (a frontier building rolls its panel colour from its own seed: a town's lots all say plaster 0)
  const pl = (h.culture && S.cultures[h.culture]?.plasters?.[L.style]) || S.styles[L.style]?.plasters || [];
  const panelT = h.frontier && pl.length ? pl[Math.floor(rngFor(h.seed, 'panel')() * pl.length)] : L.plaster || '#e8e6e0', doorT = L.door || '#46525e', accent = L.shutter || TEAL, frameT = L.frame || GRAPHITE;
  const wallLook = face === 'armour' ? 'concrete' : S.styles[L.style]?.wall || 'panel', wallT = face === 'armour' ? '#e4e2dc' : panelT;
  const bays = Math.min(wc, B.bays || 0), doorCell = h.door?.cell ?? 0;
  const deco = L.deco || {};
  const FW = F.frame.w, FO = F.frame.out, PT = 0.16, WIN = F.window;
  const STR = F.strip.tint || STRIP, SH = F.strip.h;
  const extras = new Set(B.extras || []);
  if (!h.frontier && deco.solar) extras.add('solar');
  if (!h.frontier && deco.antenna) extras.add('dish');
  if (!h.frontier && deco.roofUnit) extras.add('units');

  // ---- the four sides: n = outward normal, len, cells; pos(u, out) = the point u along it, `out` outside its face
  const SIDES = {
    front: { n: [0, -1], len: W, cells: wc, pos: (u, o) => [u, -D / 2 - o] },
    back: { n: [0, 1], len: W, cells: wc, pos: (u, o) => [-u, D / 2 + o] },
    left: { n: [-1, 0], len: D, cells: dc, pos: (u, o) => [-W / 2 - o, u] },
    right: { n: [1, 0], len: D, cells: dc, pos: (u, o) => [W / 2 + o, -u] },
  };
  const along = sd => sd === SIDES.front || sd === SIDES.back;
  // party walls (a terrace house: h.party = local x sides -1 / 1): nothing reaches past them — the slab, beams, coping and
  // roof stop at the wall line there, the columns on that side stand inside it
  const party = new Set((h.party || []).filter(v => v === -1 || v === 1));
  const ext = (l, r) => { const a = party.has(-1) ? 0 : l, b = party.has(1) ? 0 : r; return { w: W + a + b, dx: (b - a) / 2 }; };
  /** u shift on a front / back side for a centre moved dx along x */
  const du = (sd, dx) => sd === SIDES.back ? -dx : dx;
  /** a box set against a side: wa along it, t through it (its centre `out` outside the face), hh tall at y */
  const sbox = (sd, u, out, y, wa, hh, t, m, tint, tag, extra = {}) => { const [x, z] = sd.pos(u, out); return along(sd) ? box(m, tint, wa, hh, t, x, y, z, tag, extra) : box(m, tint, t, hh, wa, x, y, z, tag, extra); };
  const yawOf = sd => r3(Math.atan2(sd.n[0], sd.n[1]));
  const glass = (sd, u, out, y, w, hh, tag = 'window glass') => { const [x, z] = sd.pos(u, out); add({ s: 'quad', m: 'pane', t: GLASS, w: r3(w), h: r3(hh), p: [r3(x), r3(y), r3(z)], r: [0, yawOf(sd), 0] }, tag); };

  // ---- the slab (foundation) and a step at the door
  const so = F.slab.out;
  { const e = ext(so, so); box('concrete', F.slab.tint, e.w, floorY - base, D + 2 * so, e.dx, (floorY + base) / 2, 0, 'foundation'); }
  const streetY = ctx.streetY ?? floorY - 0.12;
  if (floorY - streetY > 0.04 && (bays < wc || face === 'hall')) { const hs = Math.min(0.6, floorY - streetY + 0.02); sbox(SIDES.front, -W / 2 + C * (doorCell + 0.5), so + 0.35, floorY - hs / 2, 1.8, hs, 0.7, 'concrete', F.slab.tint, 'step'); }

  // ---- the steel frame: columns at every cell line, ring beams at every storey (flag: drawn whole from the frame stage)
  const colTop = side => roof === 'flat' ? top + F.parapet : roof === 'mono' && side === 'front' ? top + rise : top;
  for (const c of prefabColumns(h, S)) box('steel', frameT, FW, c.top - floorY, FW, c.x, (c.top + floorY) / 2, c.z, 'column', { site: 'frame' });
  for (const [key, sd] of Object.entries(SIDES)) {
    const ends = along(sd), e = ext(0.18, 0.18);
    if ((key === 'left' && party.has(-1)) || (key === 'right' && party.has(1))) continue;
    for (let k = 1; k <= N; k++) {
      const y = floorY + k * C - F.frame.beam / 2;
      sbox(sd, ends ? du(sd, e.dx) : 0, 0.02, y, ends ? e.w : sd.len, F.frame.beam, 0.2, 'steel', frameT, 'ring beam', { site: 'frame' });
    }
    if (roof === 'mono' && key === 'front') sbox(sd, du(sd, e.dx), 0.02, top + rise - F.frame.beam / 2, e.w, F.frame.beam, 0.2, 'steel', frameT, 'ring beam', { site: 'frame' });
  }

  // ---- walls, cell by cell
  const wp = C - FW;                                      // a panel between two columns
  const panel = (sd, u, y0, a, b, w = wp, du = 0) => { if (b - a > 0.01 && w > 0.01) sbox(sd, u + du, -PT / 2, y0 + (a + b) / 2, w, b - a, PT, wallLook, wallT, 'wall'); };
  const kindOf = (key, i, k) => {
    const r = rngFor(h.seed, `cell:${key}:${i}:${k}`)();
    if ((key === 'left' && party.has(-1)) || (key === 'right' && party.has(1))) return 'blank';   // a party wall: no windows
    if (key === 'front' && k === 0) {
      if (i < bays && i !== doorCell) return 'roller';
      if (i === doorCell) return 'door';
      return face === 'shop' ? 'shopglass' : face === 'hall' ? 'curtain' : face === 'armour' ? 'slit' : 'window';
    }
    if (face === 'armour') return r < 0.45 ? 'slit' : 'blank';
    if (face === 'tower' || face === 'flats' || face === 'hall') return key === 'front' || r < 0.85 ? 'wide' : 'blank';
    if (face === 'bays') return k === 0 && key !== 'front' && r < 0.7 ? 'blank' : r < 0.5 ? 'window' : 'blank';
    if (key === 'front') return 'window';
    return r < (face === 'shop' ? 0.35 : 0.6) ? 'window' : 'blank';
  };
  for (const [key, sd] of Object.entries(SIDES)) for (let k = 0; k < N; k++) for (let i = 0; i < sd.cells; i++) {
    const u = -sd.len / 2 + C * (i + 0.5), y0 = floorY + k * C, kind = kindOf(key, i, k);
    if (kind === 'blank') { panel(sd, u, y0, 0, C); continue; }
    if (kind === 'window' || kind === 'wide') {
      const ww = kind === 'wide' ? 2.3 : WIN.w, sw = (wp - ww) / 2, sill = kind === 'wide' ? 0.75 : WIN.sill, head = WIN.head;
      panel(sd, u, y0, 0, sill); panel(sd, u, y0, head, C);
      panel(sd, u, y0, sill, head, sw, -(ww / 2 + sw / 2)); panel(sd, u, y0, sill, head, sw, ww / 2 + sw / 2);
      glass(sd, u, -WIN.inset, y0 + (sill + head) / 2, ww + 0.04, head - sill + 0.04);
      sbox(sd, u, 0.05, y0 + sill - 0.03, ww + 0.12, 0.06, 0.14, 'steel', STEEL_T, 'sill');
      if (kind === 'wide') sbox(sd, u, -0.06, y0 + (sill + head) / 2, 0.06, head - sill, 0.08, 'steel', frameT, 'mullion');
      continue;
    }
    if (kind === 'shopglass') {
      const gw = 2.5, sw = (wp - gw) / 2;
      panel(sd, u, y0, 0, 0.5); panel(sd, u, y0, 2.6, C);
      panel(sd, u, y0, 0.5, 2.6, sw, -(gw / 2 + sw / 2)); panel(sd, u, y0, 0.5, 2.6, sw, gw / 2 + sw / 2);
      glass(sd, u, -0.1, y0 + 1.55, gw + 0.04, 2.14, 'shop window');
      sbox(sd, u, -0.06, y0 + 1.55, 0.06, 2.1, 0.08, 'steel', frameT, 'mullion');
      sbox(sd, u, 0.05, y0 + 0.47, gw + 0.12, 0.06, 0.14, 'steel', STEEL_T, 'sill');
      continue;
    }
    if (kind === 'curtain') {
      panel(sd, u, y0, 0, 0.12); panel(sd, u, y0, 2.88, C);
      glass(sd, u, -0.08, y0 + 1.5, wp + 0.02, 2.78, 'curtain glass');
      for (const du of [-0.9, 0.9]) sbox(sd, u + du, -0.04, y0 + 1.5, 0.08, 2.76, 0.1, 'steel', frameT, 'mullion');
      sbox(sd, u, -0.04, y0 + 1.05, wp, 0.07, 0.1, 'steel', frameT, 'transom');
      continue;
    }
    if (kind === 'slit') {
      const sw2 = 1.2, sw = (wp - sw2) / 2;
      panel(sd, u, y0, 0, 1.6); panel(sd, u, y0, 1.95, C);
      panel(sd, u, y0, 1.6, 1.95, sw, -(sw2 / 2 + sw / 2)); panel(sd, u, y0, 1.6, 1.95, sw, sw2 / 2 + sw / 2);
      glass(sd, u, -0.1, y0 + 1.775, sw2 + 0.04, 0.39);
      continue;
    }
    if (kind === 'roller') {
      const ow = 2.6, oh = 2.75, jw = (wp - ow) / 2;
      panel(sd, u, y0, oh, C);
      panel(sd, u, y0, 0, oh, jw, -(ow / 2 + jw / 2)); panel(sd, u, y0, 0, oh, jw, ow / 2 + jw / 2);
      sbox(sd, u, -0.12, y0 + oh / 2, ow - 0.02, oh - 0.02, 0.08, 'rollerdoor', '#cdd3d8', 'roller door');
      sbox(sd, u, 0.03, y0 + oh - 0.06, ow - 0.2, SH, 0.05, 'strip', STR, 'light strip');
      continue;
    }
    if (kind === 'door') {
      const dw = 1.1, dh = 2.3, sw = (wp - dw) / 2;
      panel(sd, u, y0, 0, C, sw, -(dw / 2 + sw / 2)); panel(sd, u, y0, 0, C, sw, dw / 2 + sw / 2); panel(sd, u, y0, dh, C, dw);
      sbox(sd, u, -0.12, y0 + dh / 2, dw - 0.04, dh - 0.02, 0.06, 'steel', doorT, 'door');
      glass(sd, u + 0.26, -0.085, y0 + 1.3, 0.24, 1.3, 'door glass');
      sbox(sd, u - 0.38, -0.06, y0 + 1.05, 0.04, 0.32, 0.05, 'steel', STEEL_T, 'door handle');
      if (deco.doorLantern !== false) sbox(sd, u + dw / 2 + 0.2, 0.02, y0 + 1.35, 0.06, 1.7, 0.04, 'strip', STR, 'light strip');
      if (deco.canopy !== false || face === 'office' || face === 'home') {
        sbox(sd, u, 0.55, y0 + 2.58, 1.9, 0.1, 1.1, 'steel', GRAPHITE, 'door canopy');
        sbox(sd, u, 1.06, y0 + 2.51, 1.8, 0.04, 0.06, 'strip', STR, 'light strip');
      }
    }
  }

  // ---- roofs
  const roofT = '#d2d8dc';
  if (roof === 'flat') {
    const P = F.parapet;
    box('concrete', '#b9bec2', W - 0.3, 0.2, D - 0.3, 0, top, 0, 'roof');
    for (const [key, sd] of Object.entries(SIDES)) {
      const ends = along(sd);
      sbox(sd, 0, -0.1, top + P / 2, ends ? sd.len : sd.len - 0.4, P, 0.2, wallLook, wallT, 'parapet');
      const e = ext(0.05, 0.05);
      sbox(sd, ends ? du(sd, e.dx) : 0, (key === 'left' && party.has(-1)) || (key === 'right' && party.has(1)) ? -0.15 : -0.07, ends ? top + P + 0.03 : top + P + 0.025, ends ? e.w : sd.len - 0.3, ends ? 0.06 : 0.05, 0.3, 'steel', STEEL_T, 'roof');
    }
    sbox(SIDES.front, 0, 0.03, top + P * 0.5, W - 0.6, SH, 0.05, 'strip', STR, 'light strip');
  } else if (roof === 'mono') {
    // the front rises: a band over the front wall, triangles on the sides, one metal slab sloping to the back
    sbox(SIDES.front, 0, -PT / 2, top + rise / 2, W, rise, PT, wallLook, wallT, 'wall');
    for (const sx of [-1, 1]) add({ s: 'prism', m: wallLook, t: wallT, pts: [[0, -D / 2], [r3(rise), -D / 2], [0, D / 2]].map(q => q.map(r3)), h: PT, p: [r3(sx * (W / 2 - PT / 2)), r3(top), 0], r: [0, 0, r3(Math.PI / 2)] }, 'wall');
    const ang = Math.atan2(rise, D), Lr = Math.hypot(D, rise) + 0.8;
    const e = ext(0.3, 0.3);
    box('steel', GRAPHITE, e.w, 0.14, Lr, e.dx, top + rise / 2 + 0.1, 0, 'roof', { r: [r3(ang), 0, 0], top: ['metalroof', roofT], under: 'steel' });
    sbox(SIDES.front, 0, 0.03, top + rise - 0.42, W - 0.6, SH, 0.05, 'strip', STR, 'light strip');
  } else {
    const ang = Math.atan2(rise, D / 2), Ls = Math.hypot(D / 2, rise) + 0.45;
    const e = ext(0.25, 0.25), e2 = ext(0.28, 0.28);
    for (const sz of [-1, 1]) box('steel', GRAPHITE, e.w, 0.14, Ls, e.dx, top + rise / 2 + 0.1, sz * (D / 4 + 0.11), 'roof', { r: [r3(sz * ang), 0, 0], top: ['metalroof', roofT], under: 'steel' });
    box('steel', STEEL_T, e2.w, 0.12, 0.42, e2.dx, top + rise + 0.12, 0, 'roof');
    for (const sx of [-1, 1]) add({ s: 'prism', m: wallLook, t: wallT, pts: [[0, -D / 2], [r3(rise), 0], [0, D / 2]].map(q => q.map(r3)), h: PT, p: [r3(sx * (W / 2 - PT / 2)), r3(top), 0], r: [0, 0, r3(Math.PI / 2)] }, 'wall');
    sbox(SIDES.front, 0, 0.03, top - 0.33, W - 0.6, SH, 0.05, 'strip', STR, 'light strip');
  }

  // ---- what stands on a flat roof
  if (roof === 'flat') {
    const deck = top + 0.1, R = rngFor(h.seed, 'roof');
    if (extras.has('units')) for (let i = 0; i < (W > 9 ? 2 : 1); i++) {
      const x = -W / 2 + 1.6 + i * 2.2, z = D / 2 - 1.4;
      box('rollerdoor', '#d6dade', 1.4, 0.9, 0.9, x, deck + 0.45, z, 'roof unit');
      box('steel', GRAPHITE, 1.5, 0.08, 1.0, x, deck + 0.94, z, 'roof unit');
    }
    if (extras.has('solar')) {
      const rows = Math.max(1, Math.min(3, Math.floor((D - 2.2) / 1.6))), pw = Math.max(1.5, W - 3.6);
      for (let i = 0; i < rows; i++) {
        const z = -D / 2 + 1.4 + i * 1.6;
        box('steel', GRAPHITE, pw, 0.06, 1.1, 0.6, deck + 0.42, z, 'solar panel', { r: [-0.35, 0, 0], top: ['solar', '#ffffff'] });
        for (const sx of [-1, 1]) box('steel', GRAPHITE, 0.08, 0.5, 0.08, 0.6 + sx * (pw / 2 - 0.2), deck + 0.25, z + 0.2, 'solar post');
      }
    }
    if (extras.has('tank')) {
      const x = W / 2 - 2.0, z = D / 2 - 2.0;
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box('steel', GRAPHITE, 0.14, 1.2, 0.14, x + sx * 0.8, deck + 0.6, z + sz * 0.8, 'tank leg');
      add({ s: 'cyl', m: 'steel', t: '#c8ced2', rt: 1.15, rb: 1.15, h: 2.0, n: 14, p: [r3(x), r3(deck + 2.2), r3(z)] }, 'water tank');
      add({ s: 'cone', m: 'steel', t: GRAPHITE, rb: 1.2, h: 0.4, n: 14, p: [r3(x), r3(deck + 3.4), r3(z)] }, 'water tank');
      add({ s: 'cyl', m: 'strip', t: STR, rt: 1.17, rb: 1.17, h: 0.06, n: 14, p: [r3(x), r3(deck + 2.9), r3(z)] }, 'light strip');
    }
    if (extras.has('mast')) {
      const x = -W / 2 + 1.0, z = D / 2 - 1.0, H = 4 + N * 0.6;
      lattice(add, x, deck, z, H, 0.45);
    }
    if (extras.has('dish')) {
      const x = W / 2 - 1.1, z = -D / 2 + 1.2;
      box('steel', GRAPHITE, 0.12, 0.9, 0.12, x, deck + 0.45, z, 'dish post');
      add({ s: 'cyl', m: 'steel', t: '#e2e6e8', rt: 0.62, rb: 0.12, h: 0.3, n: 14, p: [r3(x), r3(deck + 1.05), r3(z - 0.05)], r: [r3(-1.0 - R() * 0.3), r3(R() * 0.8 - 0.4), 0] }, 'dish');
    }
    if (extras.has('beacon')) {
      const x = W / 2 - 0.8, z = D / 2 - 0.8;
      box('steel', GRAPHITE, 0.14, 1.4, 0.14, x, deck + 0.7, z, 'beacon post');
      box('strip', STR, 0.34, 0.3, 0.34, x, deck + 1.55, z, 'beacon');
    }
  }

  // ---- balconies on blocks and towers (front, upper floors, every other cell)
  if (face === 'flats' || face === 'tower') for (let k = 1; k < N; k++) for (let i = (k % 2); i < wc; i += 2) {
    const u = -W / 2 + C * (i + 0.5), y0 = floorY + k * C, sd = SIDES.front;
    sbox(sd, u, 0.55, y0 - 0.06, 2.3, 0.12, 0.9, 'concrete', '#d6d4ce', 'balcony');
    glass(sd, u, 0.98, y0 + 0.48, 2.3, 0.9, 'balcony glass');
    sbox(sd, u, 0.98, y0 + 0.96, 2.34, 0.05, 0.06, 'steel', frameT, 'balcony rail');
  }
  // ---- the exchange's portico: a deep canopy over the glazed ground floor
  if (face === 'hall') {
    sbox(SIDES.front, 0, 1.25, floorY + C + 0.12, W - 1.2, 0.2, 2.4, 'steel', GRAPHITE, 'portico');
    sbox(SIDES.front, 0, 2.43, floorY + C + 0.02, W - 1.4, SH, 0.06, 'strip', STR, 'light strip');
  }
  // ---- shops: an awning across the front (2.7 m up)
  if (face === 'shop') {
    sbox(SIDES.front, 0, 0.75, floorY + 2.72, W - 0.4, 0.1, 1.5, 'steel', accent, 'awning');
    sbox(SIDES.front, 0, 1.48, floorY + 2.65, W - 0.5, SH, 0.06, 'strip', STR, 'light strip');
  }

  // ---- the sign: a backlit pictogram box (no letters), over the door (on a gabled building: its left gable end)
  if (B.sign) {
    const k = pen();
    k.box('paint', '#a4b8bc', 0.1, 1.1, 1.4, 0, 0, 0, 'sign board');
    for (const [hh, ww, y, z] of [[0.06, 1.52, 0.58, 0], [0.06, 1.52, -0.58, 0], [1.22, 0.06, 0, 0.73], [1.22, 0.06, 0, -0.73]]) k.box('strip', STR, 0.12, hh, ww, 0, y, z, 'light strip');
    icon(k, B.sign, 0.05, 0, 0, 1.75, 1);
    let sd, u, y, out;
    if (roof === 'gable') { sd = SIDES.left; u = 0; y = top + rise * 0.38; out = 0.12; }
    else if (N > 1 && roof === 'flat') {
      // a taller building: the sign stands on the front parapet on two legs (over the door cell; the exchange: the middle)
      sd = SIDES.front; u = face === 'hall' ? 0 : -W / 2 + C * (Math.min(doorCell, wc - 1) + 0.5); y = top + F.parapet + 0.06 + 0.25 + 0.55; out = -0.1;
      for (const dx of [-0.45, 0.45]) sbox(sd, u + dx, -0.1, top + F.parapet + 0.06 + 0.15, 0.08, 0.3, 0.08, 'steel', GRAPHITE, 'sign leg');
    }
    else { sd = SIDES.front; u = -W / 2 + C * (Math.min(doorCell, wc - 1) + 0.5); y = floorY + C + 0.35; out = 0.16; }
    const th = Math.atan2(-sd.n[1], sd.n[0]), c = Math.cos(th), sn = Math.sin(th), [cx, cz] = sd.pos(u, out);
    for (const o of k.parts) {
      const [lx, ly, lz] = o.p;
      o.p = [r3(cx + lx * c + lz * sn), r3(y + ly), r3(cz - lx * sn + lz * c)];
      o.r = [o.r?.[0] || 0, r3((o.r?.[1] || 0) + th), o.r?.[2] || 0];
      add(o, o.tag);
    }
  }
  return { parts, look: L, smoke: [], w: W, d: D };
}

/** a lattice mast of three legs from (x, y0, z) up H metres, braced, a light at the top */
function lattice(add, x, y0, z, H, r) {
  const legs = [0, 1, 2].map(i => [x + Math.cos(i * 2.094) * r, z + Math.sin(i * 2.094) * r]);
  const rod = (a, b, rad, tag) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz); add({ s: 'cyl', m: 'steel', t: GRAPHITE, rt: r3(rad), rb: r3(rad), h: r3(l), n: 5, p: [r3((a[0] + b[0]) / 2), r3((a[1] + b[1]) / 2), r3((a[2] + b[2]) / 2)], r: [r3(Math.atan2(Math.hypot(dx, dz), dy)), r3(Math.atan2(dx, dz)), 0] }, tag); };
  for (const [lx, lz] of legs) add({ s: 'cyl', m: 'steel', t: GRAPHITE, rt: 0.04, rb: 0.05, h: r3(H), n: 5, p: [r3(lx), r3(y0 + H / 2), r3(lz)] }, 'mast leg');
  const n = Math.max(2, Math.round(H / 1.4));
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = legs[j], b = legs[(j + 1) % 3]; rod([a[0], y0 + H * i / n, a[1]], [b[0], y0 + H * (i + 1) / n, b[1]], 0.018, 'mast brace'); }
  add({ s: 'cyl', m: 'steel', t: GRAPHITE, rt: 0.02, rb: 0.03, h: 1.6, n: 5, p: [r3(x), r3(y0 + H + 0.8), r3(z)] }, 'mast aerial');
  add({ s: 'box', m: 'strip', t: '#ffb070', w: 0.16, h: 0.16, d: 0.16, p: [r3(x), r3(y0 + H + 1.65), r3(z)] }, 'mast light');
}

/** Colliders: the footprint from the slab to the top of the walls / roof (what is drawn). */
export function prefabBoxes(h, S) {
  const T = prefabTop(h, S, { roofShape: h.roofShape || null }), o = 2 * S.frontier.frame.out;     // (the steel frame stands proud of the walls)
  const y1 = T.kind === 'flat' ? T.roof : T.kind === 'mono' ? T.wall + T.rise + 0.05 : T.wall + T.rise + 0.02;   // (a gable: to its apex)
  // (a terrace house grows only on its open sides: nothing reaches past a party wall)
  const pl = (h.party || []).includes(-1) ? 0 : o / 2, pr = (h.party || []).includes(1) ? 0 : o / 2, dx = (pr - pl) / 2, c = Math.cos(h.facing), s = Math.sin(h.facing);
  return [{ kind: 'house', id: h.id, at: [r3(h.at[0] + dx * c), r3(h.at[1] - dx * s)], w: r3(h.w + pl + pr), d: r3(h.d + o), yaw: r3(h.facing), y0: h.baseY, y1: r3(y1) }];
}

// ------------------------------------------------------------------------------------------------ staged construction
/** What a site draws at a stage (0 lot … 5 finished): the clip height over the floor (null = none) and its pieces. */
export function siteState(h, stage, S) {
  const n = Math.max(0, Math.min(5, Math.round(stage))), prefab = isPrefab(h, S), wall = h.storeys * S.cell;
  if (n >= 5) return { stage: 5, clip: null, stakes: false, scaffold: false, frame: true };
  return {
    stage: n,
    clip: n <= 1 ? -50 : n === 2 ? 0.02 : n === 3 ? (prefab ? 0.02 : 1.2) : r3(wall + 0.02),
    stakes: n === 1 || n === 2, scaffold: n === 3 || n === 4, frame: n >= 3,
  };
}

/** The stakes and the scaffold of a site, in the house's frame (world y), flagged for the shader. */
export function siteParts(h, S) {
  const W = h.w, D = h.d, y = h.baseY ?? h.floorY - 0.3, fy = h.floorY, parts = [];
  const add = (o, tag, site) => { o.tag = tag; o.site = site; parts.push(o); };
  // stakes: corners and every ~4.5 m along each side, 0.6 m out; orange survey line between them at knee height
  const X = W / 2 + 0.6, Z = D / 2 + 0.6, pts = [];
  const nx = Math.max(1, Math.round(2 * X / 4.5)), nz = Math.max(1, Math.round(2 * Z / 4.5));
  for (let i = 0; i <= nx; i++) for (const sz of [-1, 1]) pts.push([-X + 2 * X * i / nx, sz * Z]);
  for (let i = 1; i < nz; i++) for (const sx of [-1, 1]) pts.push([sx * X, -Z + 2 * Z * i / nz]);
  for (const [x, z] of pts) {
    add({ s: 'box', m: 'planks', t: '#d8bc94', w: 0.06, h: 0.75, d: 0.06, p: [r3(x), r3(y + 0.3), r3(z)] }, 'stake', 'stake');
    add({ s: 'box', m: 'cloth', t: '#f07040', w: 0.07, h: 0.1, d: 0.07, p: [r3(x), r3(y + 0.62), r3(z)] }, 'stake flag', 'stake');
  }
  for (const [a, b] of [[[-X, -Z], [X, -Z]], [[X, -Z], [X, Z]], [[X, Z], [-X, Z]], [[-X, Z], [-X, -Z]]]) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    add({ s: 'box', m: 'cloth', t: '#f07040', w: a[0] === b[0] ? 0.015 : L, h: 0.015, d: a[0] === b[0] ? L : 0.015, p: [r3((a[0] + b[0]) / 2), r3(y + 0.5), r3((a[1] + b[1]) / 2)] }, 'survey line', 'stake');
  }
  // the scaffold (project-pieces.js): round the footprint, up to the wall top; its pieces stand on the slab level
  const wallH = h.storeys * S.cell;
  const k = PROJECT_PIECES.scaffold(() => 0.5, { w: W + 0.4, d: D + 0.4, h: wallH, tarp: TEAL });
  for (const o of k.parts) { o.p = [o.p[0], r3(o.p[1] + fy), o.p[2]]; add(o, o.tag, 'scaffold'); }
  return parts;
}

/** The scaffold's colliders (house frame): the project piece's own, lifted to the floor. */
function scaffoldBoxes(h, S) {
  const k = PROJECT_PIECES.scaffold(() => 0.5, { w: h.w + 0.4, d: h.d + 0.4, h: h.storeys * S.cell, tarp: TEAL });
  return k.boxes;
}

/** A house-frame box → a world collider. */
function toWorldBox(h, kind, x, z, w, d, y0, y1, yaw = 0) {
  const c = Math.cos(h.facing), s = Math.sin(h.facing);
  return { kind, id: h.id, at: [r3(h.at[0] + x * c + z * s), r3(h.at[1] - x * s + z * c)], w: r3(w), d: r3(d), yaw: r3(h.facing + yaw), y0: r3(y0), y1: r3(y1) };
}

/**
 * The colliders of what a site draws at a stage: nothing for a lot or stakes; the slab; + the steel columns and the
 * scaffold; the walls to their top + the scaffold; the finished building's own boxes (houseBoxesFn(h, S)) at stage 5.
 */
export function siteBoxes(h, stage, S, houseBoxesFn) {
  const st = siteState(h, stage, S), out = [];
  if (st.stage >= 5) return houseBoxesFn(h, S);
  if (st.stage <= 1) return out;
  const prefab = isPrefab(h, S), base = h.baseY ?? h.floorY - 0.3, so = prefab ? S.frontier.slab.out : 0;
  if (st.stage >= 2) out.push(toWorldBox(h, 'site slab', 0, 0, h.w + 2 * so, h.d + 2 * so, base, h.floorY));
  if (st.stage === 3 && !prefab) out.push(toWorldBox(h, 'site walls', 0, 0, h.w, h.d, base, h.floorY + st.clip));
  if (st.stage === 3 && prefab) for (const c of prefabColumns(h, S)) out.push(toWorldBox(h, 'site column', c.x, c.z, c.w, c.w, h.floorY, c.top));
  if (st.stage === 4) {
    out.push(toWorldBox(h, 'site walls', 0, 0, h.w, h.d, base, h.floorY + st.clip));
    if (prefab) for (const c of prefabColumns(h, S)) if (c.top > h.floorY + st.clip + 0.05) out.push(toWorldBox(h, 'site column', c.x, c.z, c.w, c.w, h.floorY, c.top));
  }
  if (st.scaffold) for (const b of scaffoldBoxes(h, S)) out.push(toWorldBox(h, 'scaffold', b.x, b.z, b.w, b.d, h.floorY, h.floorY + b.h, b.yaw));
  return out;
}

/** The steel columns (house frame) of a prefab building: { x, z, w, top } — the same numbers describePrefab draws. */
export function prefabColumns(h, S) {
  const F = S.frontier, C = S.cell, [wc, dc] = h.cells, W = h.w, D = h.d, T = prefabTop(h, S, { roofShape: h.roofShape || null }), top = h.floorY + h.storeys * C;
  const colTop = side => T.kind === 'flat' ? top + F.parapet : T.kind === 'mono' && side === 'front' ? top + T.rise : top;
  const party = new Set((h.party || []).filter(v => v === -1 || v === 1));
  const SIDES = { front: [W, wc, (u, o) => [u, -D / 2 - o]], back: [W, wc, (u, o) => [-u, D / 2 + o]], left: [D, dc, (u, o) => [-W / 2 - o, u]], right: [D, dc, (u, o) => [W / 2 + o, -u]] };
  const out = [];
  for (const [key, [len, cells, pos]] of Object.entries(SIDES)) {
    const ends = key === 'front' || key === 'back';
    for (let j = ends ? 0 : 1; j <= (ends ? cells : cells - 1); j++) {
      if ((key === 'left' && party.has(-1)) || (key === 'right' && party.has(1))) continue;
      let u = -len / 2 + C * j; if (j === 0) u += 0.04; else if (j === cells) u -= 0.04;
      let [x, z] = pos(u, F.frame.out - F.frame.w / 2);
      if (party.has(Math.sign(x)) && Math.abs(x) > W / 2 - F.frame.w / 2 - 0.01) x = Math.sign(x) * (W / 2 - F.frame.w / 2);
      out.push({ x: r3(x), z: r3(z), w: F.frame.w, top: r3(colTop(key)) });
    }
  }
  return out;
}

/**
 * Is a part drawn at this stage? ys = the heights of its vertices (world). The shader's rule: stakes / scaffold by the
 * stage; the steel frame whole from the frame stage on; everything else down to the clip line (a face with all its
 * corners above the line is dropped, one crossing it is cut to the line).
 */
export function partShown(part, ys, h, stage, S) {
  const st = siteState(h, stage, S);
  if (part.site === 'stake') return st.stakes;
  if (part.site === 'scaffold') return st.scaffold;
  if (st.clip == null) return true;
  if (part.site === 'frame' && st.frame) return true;
  const line = h.floorY + st.clip;
  return ys.some(y => y <= line + 0.01);
}

// ------------------------------------------------------------------------------------------------ frontier pieces
export const FRONTIER_PIECES = {
  /** A slim steel lamp post with a pale cyan light bar on top (a frontier street lamp), 4.2 m. */
  'strip-lamp'(r, p = {}) {
    const k = pen(), H = p.h || 4.2;
    k.box('concrete', '#cfcdc6', 0.42, 0.3, 0.42, 0, 0.15, 0, 'lamp base');
    k.box('steel', GRAPHITE, 0.14, H - 0.3, 0.14, 0, 0.3 + (H - 0.3) / 2, 0, 'lamp post');
    k.box('steel', GRAPHITE, 0.16, 0.1, 1.2, 0, H + 0.02, -0.45, 'lamp arm');
    k.box('strip', STRIP, 0.1, 0.06, 1.0, 0, H - 0.06, -0.5, 'lamp light');
    k.solid(0, 0, 0.42, 0.42, H);
    return k;
  },
  /** The town water tower: four braced steel legs, a round tank with a cone top, a ladder, a cyan light ring (16 m). */
  'water-tower'(r, p = {}) {
    const k = pen(), H = p.h || 11, R = 3.2, L = 2.4;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      k.box('concrete', '#cfcdc6', 0.8, 0.4, 0.8, sx * L, 0.2, sz * L, 'tower footing');
      k.beam([sx * L, 0.4, sz * L], [sx * L * 0.82, H, sz * L * 0.82], 0.26, 0.26, 'steel', GRAPHITE, 'tower leg');
      k.solid(sx * L, sz * L, 0.8, 0.8, 2.0);
    }
    for (const y of [H * 0.35, H * 0.7]) for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) {
      const f = 1 - 0.18 * y / H;
      k.beam([a[0] * L * f, y, a[1] * L * f], [b[0] * L * f, y, b[1] * L * f], 0.1, 0.1, 'steel', GRAPHITE, 'tower brace');
    }
    k.cyl('steel', GRAPHITE, 0.28, 0.28, H, 0, H / 2, 0, 'tower pipe', { n: 8 });
    k.cyl('steel', '#d4dade', R, R, 4.2, 0, H + 2.1, 0, 'tower tank', { n: 20 });
    k.cyl('steel', GRAPHITE, R + 0.05, R + 0.05, 0.25, 0, H + 0.12, 0, 'tower tank', { n: 20 });
    k.cone('steel', GRAPHITE, R + 0.15, 1.3, 0, H + 4.85, 0, 'tower tank roof', { n: 20 });
    k.cyl('strip', STRIP, R + 0.04, R + 0.04, 0.1, 0, H + 3.6, 0, 'light strip', { n: 20 });
    k.box('strip', '#ffb070', 0.22, 0.22, 0.22, 0, H + 5.6, 0, 'tower light');
    for (let i = 0; i < 9; i++) k.box('steel', GRAPHITE, 0.5, 0.04, 0.04, L * 0.9, 0.5 + i * (H - 0.8) / 9, -L * 0.9 - 0.25, 'ladder rung');
    for (const sx of [-1, 1]) k.box('steel', GRAPHITE, 0.05, H - 0.4, 0.05, L * 0.9 + sx * 0.25, H / 2 + 0.1, -L * 0.9 - 0.25, 'ladder');
    k.solid(0, 0, 0.6, 0.6, H);
    k.solid(L * 0.9, -L * 0.9 - 0.25, 0.6, 0.15, 2.0);
    return k;
  },
  /** A lattice comms mast on a concrete pad (18 m), guy-free; a light on top. */
  'comms-mast'(r, p = {}) {
    const k = pen(), H = p.h || 16;
    k.box('concrete', '#cfcdc6', 2.0, 0.3, 2.0, 0, 0.15, 0, 'mast pad');
    lattice((o, tag) => { o.tag = tag; k.parts.push(o); return o; }, 0, 0.3, 0, H, 0.6);
    k.box('steel', '#cdd3d8', 0.9, 1.1, 0.6, 0.6, 0.85, 0.55, 'mast cabinet');
    k.solid(0, 0, 2.0, 2.0, H);
    k.solid(0.6, 0.55, 0.9, 0.6, 1.4);
    return k;
  },
  /** A fuel / service canopy: p.w × p.d roof p.h up (5 m: a truck fits under), four steel posts, a cyan strip round its edge. */
  'frontier-canopy'(r, p = {}) {
    const k = pen(), W = p.w || 12, D = p.d || 8, H = p.h || 5.2;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      k.box('concrete', '#cfcdc6', 0.6, 0.5, 0.6, sx * (W / 2 - 1.2), 0.25, sz * (D / 2 - 1), 'canopy footing');
      k.box('steel', GRAPHITE, 0.32, H, 0.32, sx * (W / 2 - 1.2), H / 2, sz * (D / 2 - 1), 'canopy post');
      k.solid(sx * (W / 2 - 1.2), sz * (D / 2 - 1), 0.6, 0.6, H);
    }
    k.box('steel', '#dfe3e6', W, 0.6, D, 0, H + 0.3, 0, 'canopy roof', { top: ['metalroof', '#d2d8dc'] });
    for (const sz of [-1, 1]) k.box('strip', STRIP, W - 0.4, SH2, 0.05, 0, H + 0.12, sz * (D / 2 + 0.02), 'light strip');
    for (const sx of [-1, 1]) k.box('strip', STRIP, 0.05, SH2, D - 0.4, sx * (W / 2 + 0.02), H + 0.12, 0, 'light strip');
    return k;
  },
  /** A fuel pump island: a raised kerb, two slim pumps with cyan screens, bollards at its ends. */
  'frontier-pump'(r, p = {}) {
    const k = pen();
    k.box('concrete', '#d8d6d0', 1.1, 0.2, 4.2, 0, 0.1, 0, 'pump island');
    for (const z of [-0.9, 0.9]) {
      k.box('steel', '#e4e8ea', 0.55, 1.7, 0.4, 0, 1.05, z, 'pump');
      k.box('steel', TEAL, 0.57, 0.3, 0.42, 0, 1.75, z, 'pump');
      for (const sx of [-1, 1]) k.box('strip', STRIP, 0.02, 0.22, 0.26, sx * 0.29, 1.3, z, 'pump screen');
      k.box('steel', GRAPHITE, 0.1, 0.5, 0.1, 0.33, 0.9, z + 0.12, 'pump hose');
    }
    for (const z of [-1.95, 1.95]) k.cyl('steel', '#e0b040', 0.1, 0.1, 0.9, 0, 0.65, z, 'bollard', { n: 8 });
    k.solid(0, 0, 1.1, 4.2, 1.9);
    return k;
  },
  /** A bike rack: five hoops on a rail (the Landing's bike rack). */
  'bike-rack'(r, p = {}) {
    const k = pen(), n = p.n || 5, L = n * 0.8;
    k.box('steel', GRAPHITE, L, 0.06, 0.1, 0, 0.03, 0, 'rack rail');
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + 0.4 + i * 0.8;
      for (const sz of [-1, 1]) k.box('steel', TEAL, 0.05, 0.75, 0.05, x, 0.4, sz * 0.3, 'rack hoop');
      k.box('steel', TEAL, 0.05, 0.05, 0.65, x, 0.78, 0, 'rack hoop');
    }
    k.solid(0, 0, L, 0.7, 0.8);
    return k;
  },
  /** A round storage tank on a concrete ring (refinery yard): p.r radius, p.h height; a cyan level strip. */
  'storage-tank'(r, p = {}) {
    const k = pen(), R = p.r || 2.6, H = p.h || 5;
    k.cyl('concrete', '#cfcdc6', R + 0.3, R + 0.3, 0.4, 0, 0.2, 0, 'tank base', { n: 18 });
    k.cyl('steel', '#e2e6e8', R, R, H, 0, 0.4 + H / 2, 0, 'storage tank', { n: 18 });
    k.cone('steel', '#c8ced2', R + 0.05, 0.6, 0, 0.4 + H + 0.3, 0, 'storage tank roof', { n: 18 });
    k.cyl('steel', TEAL, R + 0.02, R + 0.02, 0.5, 0, 0.4 + H * 0.7, 0, 'tank band', { n: 18 });
    k.box('strip', STRIP, 0.08, H * 0.7, 0.08, 0, 0.4 + H * 0.4, -R - 0.05, 'light strip');
    k.solid(0, 0, 2 * R + 0.6, 2 * R + 0.6, H + 0.4);
    return k;
  },
  /** A shipping container (6 m) in p.colour, ribbed doors at −z. */
  'cargo-container'(r, p = {}) {
    const k = pen(), col = p.colour || ['#b36a3d', '#4e6a88', '#3d8088', '#c8a040'][Math.floor(r() * 4)];
    k.box('rollerdoor', col, 2.44, 2.6, 6.06, 0, 1.3, 0, 'container');
    k.box('steel', GRAPHITE, 2.5, 0.12, 6.12, 0, 2.62, 0, 'container');
    for (const sx of [-1, 1]) k.box('steel', GRAPHITE, 0.05, 2.3, 0.05, sx * 0.4, 1.3, -3.05, 'container bar');
    k.solid(0, 0, 2.5, 6.12, 2.68);
    return k;
  },
  /** The monument: three steel ribs rising from a round concrete plinth to a beacon (the first landing). */
  monument(r, p = {}) {
    const k = pen(), H = p.h || 12;
    k.cyl('concrete', '#d8d6d0', 3.2, 3.4, 0.6, 0, 0.3, 0, 'monument plinth', { n: 24 });
    k.cyl('concrete', '#cfcdc6', 2.2, 2.4, 0.5, 0, 0.85, 0, 'monument plinth', { n: 24 });
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094, x = Math.cos(a) * 1.7, z = Math.sin(a) * 1.7;
      k.beam([x, 1.1, z], [x * 0.15, H, z * 0.15], 0.34, 0.5, 'steel', i === 0 ? TEAL : '#c8ced2', 'monument rib');
      k.beam([x * 1.02, 1.2, z * 1.02], [x * 0.17, H - 0.4, z * 0.17], 0.08, 0.1, 'strip', STRIP, 'light strip');
    }
    k.box('strip', STRIP, 0.5, 0.5, 0.5, 0, H + 0.25, 0, 'beacon');
    k.solid(0, 0, 6.8, 6.8, 1.1);
    k.solid(0, 0, 3.8, 3.8, H * 0.35);
    return k;
  },
  /** A truck shelter: a long open steel roof on six posts, p.w × p.d, 5.4 m clear (a hauler truck fits). */
  'truck-shelter'(r, p = {}) {
    const k = pen(), W = p.w || 9, D = p.d || 14, H = 5.4;
    for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) {
      k.box('steel', GRAPHITE, 0.3, H, 0.3, sx * (W / 2 - 0.2), H / 2, sz * (D / 2 - 0.4), 'shelter post');
      k.solid(sx * (W / 2 - 0.2), sz * (D / 2 - 0.4), 0.3, 0.3, H);
    }
    k.box('steel', GRAPHITE, W + 0.6, 0.12, D + 0.4, 0, H + 0.45, 0, 'shelter roof', { r: [0.06, 0, 0], top: ['metalroof', '#d2d8dc'] });
    for (const sx of [-1, 1]) k.box('steel', GRAPHITE, 0.2, 0.3, D, sx * (W / 2 - 0.2), H + 0.15, 0, 'shelter beam');
    k.box('strip', STRIP, W - 0.4, SH2, 0.06, 0, H + 0.08, -D / 2 + 0.3, 'light strip');
    return k;
  },
};
const SH2 = 0.07;
/** pieces with parts overhead that are not colliders (tests/trades.test.mjs knows these tags) */
export const FRONTIER_WALK = /^(lamp arm|lamp light|canopy roof|light strip|tower tank|tower tank roof|tower light|tower brace|tower pipe|shelter roof|shelter beam|mast brace|mast aerial|mast light|beacon|pump screen|container bar)$/;
