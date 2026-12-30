// Girderfall R5 — Act 2 (owner 12-25: "Generate more levels for Girderfall. Consider the current content Act 1 and
// implement an act 2"). Six chapters of new places and new kinds of building, written as code like Act 1's chapters 2-7
// (tools/make-levels.mjs merges them into data/levels.json; tune-pars / tune-times / render-cards as for every job).
//   Old Town       brick terraces with chimneys, a church with a stone spire, a timber market hall, the town gate
//   Shipyard       a portal-framed slipway shed with its overhead crane, a Goliath gantry crane on A-frame legs, a ship's hull
//                  in its frames on the slip, a plate store, a dry dock
//   Flyovers       concrete overpasses on hammerhead piers, a double-deck road, a cable-stayed bridge, a toll plaza
//   Quarry and Mine a headframe with its winding wheels, ore bins on legs, a conveyor gallery on trestles, the crusher house
//   Downtown       twin towers with a sky bridge, a tower on stilts, a wedding-cake setback tower, a slab block, a supertall
//   Night Strip    after dark: a motel and its sign, a casino, a hotel to implode, a parking tower, the whole strip
// Every job has `act: 2`. Puzzle and challenge jobs say so in `kind` ('puzzle'), the rest are plain demolition.

export const ACTS = {
  1: { name: 'The City', blurb: 'Fifty-three jobs from a small glass tower to fifty-storey ones: the trade, the machines, the skyline.' },
  2: { name: 'New Ground', blurb: 'Old towns, shipyards, flyovers, mines, a new downtown and the strip after dark: new kinds of building, new places.' },
};

export const CHAPTERS2 = [
  { id: 'old', act: 2, name: 'Old Town', blurb: 'Brick terraces, a church spire, the market hall and the town gate. The neighbours are close: some of them stay.', art: 'old-square', brings: 'Terraces, a spire, neighbours to keep' },
  { id: 'ship', act: 2, name: 'Shipyard', blurb: 'The slipway shed, a Goliath gantry crane, a hull in its frames and the dry dock. Steel everywhere: the shears earn their keep.', art: 'ship-goliath', brings: 'Portal frames and a Goliath crane' },
  { id: 'fly', act: 2, name: 'Flyovers', blurb: 'Concrete roads in the air: hammerhead piers, a double deck, a cable-stayed bridge. Bring them down without closing the road below.', art: 'fly-stays', brings: 'Decks on piers, a cable-stayed bridge' },
  { id: 'mine', act: 2, name: 'Quarry and Mine', blurb: 'The pit top: a headframe and its wheels, ore bins on legs, the conveyor and the crusher house.', art: 'mine-pit', brings: 'Headframes, bins and conveyors' },
  { id: 'down', act: 2, name: 'Downtown', blurb: 'A new skyline: twin towers with a sky bridge, a tower on stilts, setbacks, a slab, and a sixty-storey supertall.', art: 'down-supertall', brings: 'Sky bridges and a supertall' },
  { id: 'night', act: 2, name: 'Night Strip', blurb: 'The strip after dark: neon signs, a casino, a hotel to implode and a parking tower. The last job takes the whole strip.', art: 'night-strip', brings: 'Night jobs under neon' },
];

// ---------------------------------------------------------------- small helpers
const below = (building, line, allow = 0.12) => ({ type: 'below', building, line, allow });
const wreck = (building, allow = 0.3) => ({ type: 'wreck', building, allow });
const keep = (building, k = 0.85) => ({ type: 'protect', building, keep: k });
const clear = (building, allow = 10) => ({ type: 'clear', building, allow });
const P = (m, at, size, tag = 'part', more = {}) => ({ m, at, size, tag, ...more });
const deg = d => d * Math.PI / 180;

// ---------------------------------------------------------------- Old Town
/** One house of a terrace: brick, two storeys, a pitched roof and a chimney on its party wall. */
const rowHouse = (id, name, x, z, { w = 6, d = 8, storeys = 2, height = 2.8, pitch = 1.9, role = 'target', strength = 0.9, chimney = true, wall = 'brick' } = {}) => ({
  id, name, role, strength, modules: [
    { kind: 'house', at: [x, z], size: [w, d], storeys, height, wall, floor: 'wood', roof: 'wood', pitch, panel: 2, gable: 0 },
    // (the chimney: a brick breast in the attic on the ceiling boards; its stack above the ridge rides it as decor — a real
    // stack through the roof boards would overlap them)
    ...(chimney ? [{ kind: 'parts', parts: [P(wall, [x + 0.5, storeys * height + 0.3, z + d / 2], [0.8, 0.6, 0.8], 'breast', { keep: 3, decor: [{ kind: 'brick', at: [x + 0.5, storeys * height + 0.6 + (pitch + 1.1) / 2, z + d / 2], size: [0.78, pitch + 1.1, 0.78] }, { kind: 'trim', at: [x + 0.5, storeys * height + 0.6 + pitch + 1.15, z + d / 2], size: [0.9, 0.1, 0.9] }, ...[-0.18, 0.18].map(dx => ({ kind: 'pot', at: [x + 0.5 + dx, storeys * height + 0.6 + pitch + 1.45, z + d / 2], size: [0.2, 0.5, 0.2] }))] })] }] : []),
  ] });
/** A church: a long nave under a steep roof, and at its west end a square brick tower with a stone spire (two buildings:
 *  the tower stands against the nave). */
const church = (id, name, x, z, { towerH = 15.6, spireH = 12 } = {}) => [
  { id: `${id}-tower`, name: `${name}'s tower`, role: 'target', strength: 1.1, modules: [
    { kind: 'stack', at: [x + 2.2, z], side: 4.4, thick: 0.7, course: 1.2, height: towerH, taper: 0, material: 'brick', clock: 0.78 },
    { kind: 'ring', at: [x + 2.2, z], base: towerH, sides: 8, profile: [[0, 1.9], [1, 0.3]], thick: 0.32, course: 1.5, height: spireH, material: 'concrete' }] },
  { id: `${id}-nave`, name: `${name}'s nave`, role: 'target', strength: 1.1, modules: [
    { kind: 'house', at: [x + 4.8, z - 5], size: [17, 10], storeys: 2, height: 3.6, wall: 'brick', floor: 'wood', roof: 'wood', pitch: 3.6, panel: 2.4 }] },
];
/** A timber market hall: an open frame of oak posts and beams under a big pitched roof of boards. */
function marketHall(id, name, x, z, { bays = 5, bay = 4, depth = 10, posts = 4.6 } = {}) {
  const parts = [], L = bays * bay, rise = 2.8, th = 0.16, half = depth / 2 + 0.6, len = Math.hypot(half, rise), ang = Math.atan2(rise, half);
  return { id, name, role: 'target', strength: 1, modules: [
    { kind: 'frame', at: [x, z], bays: [bays, 2], bay: [bay, depth / 2], storeys: 1, height: posts, column: 'wood', beam: 'wood', floor: 'wood', skin: null, columnWidth: 0.42, beamDepth: 0.4, beamWidth: 0.3, slab: 0.14, dress: false },
    { kind: 'parts', parts: (() => {
      const rc = Math.round(L / 2.5), rl = (L + 0.8) / rc, top = posts;
      for (let s = -1; s <= 1; s += 2) for (let i = 0; i < rc; i++) parts.push(P('wood', [x - 0.4 + rl * (i + 0.5), top + rise / 2 + th * 0.6, z + depth / 2 + s * (half / 2 - 0.02)], [rl, th, len], 'roof', { rot: [s * ang, 0, 0], keep: 3 }));
      // a lantern on the ridge: a small louvred box, and stalls under the roof (decor on the floor boards)
      parts.push(P('wood', [x + L / 2, top + rise + 0.7, z + depth / 2], [3.2, 1.2, 1.6], 'roof', { keep: 3 }));
      return parts;
    })() },
  ] };
}
/** The town gate: two brick piers either side of the road, a lintel over it and a room on top under a roof. */
const townGate = (id, name, x, z) => ({ id, name, role: 'target', strength: 0.8, modules: [
  { kind: 'stack', at: [x - 4, z], side: 3, thick: 0.7, course: 1.2, height: 8.4, material: 'brick' },
  { kind: 'stack', at: [x + 4, z], side: 3, thick: 0.7, course: 1.2, height: 8.4, material: 'brick' },
  { kind: 'parts', parts: [P('brick', [x, 7.65, z], [5.2, 1.5, 3], 'block', { keep: 6 })] },
  { kind: 'house', at: [x - 5.5, z - 1.5], size: [11, 3], storeys: 1, height: 2.6, base: 8.4, door: false, wall: 'brick', floor: 'wood', roof: 'wood', pitch: 1.3, panel: 2.2 },
] });

// ---------------------------------------------------------------- Shipyard
/** A portal-framed shed: steel frames every `bay` along x (two columns, two rafters to the ridge), purlins, roof and wall
 *  sheeting, and an overhead travelling crane on runway beams inside. */
function portalShed(id, name, x0, z0, { frames = 6, bay = 6, span = 20, eaves = 8, rise = 3, crane = true, strength = 3.5 } = {}) {
  const parts = [], L = (frames - 1) * bay, hz = span / 2, raf = Math.hypot(hz, rise), ang = Math.atan2(rise, hz);
  for (let i = 0; i < frames; i++) {
    const x = x0 + i * bay;
    for (const s of [-1, 1]) {
      parts.push(P('steel', [x, eaves / 2, z0 + s * hz], [0.5, eaves, 0.5], 'column'));
      parts.push(P('steel', [x, eaves + rise / 2 + 0.2, z0 + s * hz / 2], [0.45, 0.7, raf + 0.3], 'rafter', { rot: [s * ang, 0, 0] }));
      if (crane) parts.push(P('steel', [x, 6.1, z0 + s * (hz - 0.55)], [0.5, 0.5, 0.6], 'bracket'));
    }
  }
  for (let i = 0; i < frames - 1; i++) {
    const x = x0 + i * bay + bay / 2;
    for (const s of [-1, 1]) {
      // wall sheeting between the columns, purlins and roof sheets on the rafters
      parts.push(P('steel', [x, eaves / 2 - 0.4, z0 + s * (hz + 0.3)], [bay - 0.52, eaves - 0.8, 0.06], 'clad', { keep: 3, light: 0.35 }));
      for (const k of [0.25, 0.75]) parts.push(P('steel', [x, eaves + rise * k + 0.55, z0 + s * hz * (1 - k)], [bay, 0.2, 0.2], 'purlin', { keep: 3, light: 0.5 }));
      parts.push(P('steel', [x, eaves + rise / 2 + 0.7, z0 + s * hz / 2], [bay - 0.04, 0.06, raf], 'roof', { rot: [s * ang, 0, 0], keep: 3, light: 0.35 }));
      if (crane) parts.push(P('steel', [x, 6.6, z0 + s * (hz - 0.55)], [bay + 0.4, 0.5, 0.4], 'runway', { keep: 4, light: 0.5 }));
    }
  }
  if (crane) parts.push(P('steel', [x0 + 2 * bay, 7.35, z0], [1.4, 1, span - 1.2], 'crane', { keep: 4, light: 0.3, decor: [{ kind: 'trim', at: [x0 + 2 * bay, 6.3, z0], size: [1, 1.2, 1] }] }));
  return { id, name, role: 'target', strength, modules: [{ kind: 'parts', parts }] };
}
/** A Goliath gantry crane: two A-frame legs of inclined box sections, a box girder in four lengths across them, a trolley. */
function goliath(id, name, x0, z0, { span = 36, height = 30, foot = 9 } = {}) {
  const parts = [], a = Math.atan2(foot - 1.5, height), legL = Math.hypot(foot - 1.5, height);
  for (const x of [x0 - span / 2, x0 + span / 2]) {
    for (const s of [-1, 1]) {
      parts.push(P('steel', [x, height / 2, z0 + s * (foot + 1.5) / 2], [1.4, legL, 1.4], 'leg', { rot: [-s * a, 0, 0], keep: 4 }));
      parts.push(P('steel', [x, 0.6, z0 + s * foot], [3.2, 1.2, 2.2], 'bogie', { keep: 3 }));
    }
    const zt = foot - (foot - 1.5) * 12 / height;
    parts.push(P('steel', [x, 12, z0], [0.4, 0.8, zt * 2 + 0.4], 'tie', { keep: 4 }));
    parts.push(P('steel', [x, height + 0.7, z0], [2, 1.4, 5], 'head', { keep: 4 }));
  }
  const L = span + 10, seg = L / 4;
  for (let i = 0; i < 4; i++) parts.push(P('steel', [x0 - L / 2 + seg * (i + 0.5), height + 2.9, z0], [seg - 0.02, 3, 4], 'girder', { keep: 4 }));
  parts.push(P('steel', [x0 - 4, height + 5.4, z0], [4, 2, 5], 'trolley', { keep: 2, decor: [{ kind: 'lamp', at: [x0 - 4, height + 4.4, z0 + 2.56], size: [0.5, 0.4, 0.1] }] }));
  return { id, name, role: 'target', strength: 1.4, modules: [{ kind: 'parts', parts }] };
}
/** An old coaster on the slip (R9, owner 2026-12-30: the bare hull was "too rigid and plain"): red bottom, navy topsides, a
 *  white rail, a tapering bow, a wooden deck with containers, a glass wheelhouse and a funnel. It sits high on a row of keel
 *  blocks with timber shores holding it upright: knock those out on one side and it rolls over. The keel and the plating are
 *  in lengths, so it breaks up when it lands. x0: the stern; the bow points along +x. Every turned part really meets what
 *  it is joined to (tools/check-gaps.mjs). */
const PAINT = { red: [1.05, 0.2, 0.13], navy: [0.1, 0.22, 0.42], white: [1.35, 1.35, 1.28], cream: [1.3, 1.12, 0.8], black: [0.12, 0.12, 0.13], yellow: [1.35, 0.85, 0.14], green: [0.2, 0.62, 0.36], blue: [0.16, 0.45, 0.9] };
function ship(id, name, x0, z0, { ribs = 9, pitch = 3, half = 4.4, strength = 1.3, rusty = 0.08 } = {}) {
  const TIE = 0.05, SEAT = 0.09, parts = [], base = 3, foot = 5.2, top = 8.6, bays = ribs - 1, wide = i => [0.86, 1, 1, 1, 1, 1, 0.94, 0.72, 0.34][Math.round(i * 8 / bays)] * half, X = i => x0 + i * pitch;
  for (let i = 1; i < ribs; i += 2) parts.push(P('concrete', [X(i), base * 0.3, z0], [1.1, base * 0.6, 1.3], 'crib', { keep: 4 }), P('wood', [X(i), base * 0.8, z0], [1, base * 0.4, 1.1], 'crib', { keep: 4 }));
  for (let i = 0; i < bays; i += 2) parts.push(P('steel', [X(i + 1), base + 0.3, z0], [2 * pitch - 0.04, 0.6, 0.8], 'keel', { keep: 8, tie: 0.11 }));
  for (let i = 0; i < ribs; i++) {
    const w = wide(i), f = Math.max(0.6, w - 1.3), lo = [f, base + 0.8], hi = [w, foot + 0.1], a = Math.atan2(hi[0] - lo[0], hi[1] - lo[1]), l = Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) + 0.1;
    parts.push(P('steel', [X(i), base + 0.8, z0], [0.26, 0.4, f * 2 + 0.2], 'rib', { keep: 4 }));
    for (const s of [-1, 1]) {
      parts.push(P('steel', [X(i), (lo[1] + hi[1]) / 2, z0 + s * (lo[0] + hi[0]) / 2], [0.26, l, 0.26], 'rib', { rot: [s * a, 0, 0], keep: 4 }));
      parts.push(P('steel', [X(i), (foot + top) / 2, z0 + s * w], [0.26, top - foot, 0.26], 'rib', { keep: 5 }));
    }
    parts.push(P('steel', [X(i), top + 0.14, z0], [0.26, 0.28, w * 2 + 0.26], 'beam', { keep: 4 }));
  }
  for (let i = 0; i < bays; i++) {
    const w0 = wide(i), w1 = wide(i + 1), w = (w0 + w1) / 2, yaw = Math.atan2(w1 - w0, pitch), len = Math.hypot(w1 - w0, pitch) - 0.02, xm = X(i) + pitch / 2;
    for (const s of [-1, 1]) {
      const plate = (y, h, colour, out = 0.17, more = {}) => parts.push(P('steel', [xm, y, z0 + s * (w + out)], [len, h, 0.08], 'plate-side', { rot: yaw ? [0, -s * yaw, 0] : null, keep: 4, light: 0.35, tie: TIE, paint: PAINT[colour], ...more }));
      const f0 = Math.max(0.6, w - 1.3), tilt = Math.atan2(w - f0, foot - base - 0.7), bl = Math.hypot(w - f0, foot - base - 0.7);
      parts.push(P('steel', [xm, (foot + base + 0.7) / 2, z0 + s * ((w + f0) / 2 + 0.17)], [len, bl, 0.08], 'plate-side', { rot: [s * tilt, -s * yaw, 0], keep: 4, light: 0.35, tie: TIE, paint: PAINT.red }));
      plate(foot + 0.6, 1.2, 'red', 0.17, i % 2 === 0 && i < bays - 1 ? { tie: SEAT } : {}); plate(foot + 2.3, 2.2, 'navy');
      plate(top + 0.75, 0.9, 'white', 0.17, { keep: 3, ...(i % 2 ? {} : { decor: [{ kind: 'lamp', at: [xm, top + 1.3, z0 + s * (w + 0.17)], size: [0.3, 0.2, 0.2] }] }) });
    }
    parts.push(P('wood', [xm, top + 0.35, z0], [pitch - 0.02, 0.14, Math.min(w0, w1) * 2 + 0.1], 'floor', { keep: 6, tie: 0.08 }));
  }
  // the bow closes on a stem post; the stern is a flat transom
  { const w = wide(bays), run = 1.7, yaw = Math.atan2(w, run), len = Math.hypot(w, run) + 0.05, xb = X(bays) + run / 2 + 0.1;
    parts.push(P('steel', [X(bays) + run + 0.2, (base + top + 1.7) / 2, z0], [0.3, top + 1.3 - base, 0.34], 'rib', { keep: 6, paint: PAINT.navy }));
    for (const s of [-1, 1]) for (const [y, h, c] of [[foot + 0.1, 2.2, 'red'], [foot + 2.3, 2.2, 'navy'], [top + 0.75, 0.9, 'white']]) parts.push(P('steel', [xb, y, z0 + s * (w / 2 + 0.1)], [len, h, 0.08], 'plate-side', { rot: [0, s * yaw, 0], keep: 3, light: 0.35, tie: TIE, paint: PAINT[c] }));
    const t = wide(0); for (const s of [-1, 1]) for (const [y, h, c, k] of [[foot - 0.5, 1.1, 'red', 0.72], [foot + 0.6, 1.2, 'red', 1], [foot + 2.3, 2.2, 'navy', 1], [top + 0.55, 1.3, 'white', 1]]) parts.push(P('steel', [X(0) - 0.18, y, z0 + s * t * k / 2], [0.08, h, t * k - 0.03], 'plate-side', { keep: 3, light: 0.35, tie: TIE, paint: PAINT[c] })); }
  // timber shores, two bays apart. They only stand on the slip and are spliced in the middle: the splice holds the ship
  // steady and snaps under her weight (a shore in one piece, or fixed to the ground, held the whole ship up on its own)
  const sy = 5.8, spread = 4.2, sa = Math.atan2(spread, sy), sl = Math.hypot(spread, sy) - 0.1;
  for (let i = 0; i < bays - 1; i += 2) { const w = (wide(i) + wide(i + 1)) / 2; for (const s of [-1, 1]) for (const k of [0.25, 0.75]) parts.push(P('wood', [X(i) + pitch / 2, sy * k + 0.12, z0 + s * (w + 0.12 + spread * (1 - k))], [0.28, sl / 2 - 0.01, 0.28], 'shore', { rot: [-s * sa, 0, 0], keep: 2, tie: 0.13 })); }
  // on deck: containers amidships and forward, a foremast with a light
  const deck = top + 0.42, box = (i, dz, y, c) => parts.push(P('steel', [X(i), deck + 0.65 + y * 1.3, z0 + dz], [2.7, 1.28, 1.7], 'box', { keep: 2, light: 0.12, paint: PAINT[c] }));
  box(bays * 0.56, -1.9, 0, 'yellow'); box(bays * 0.56, 0, 0, 'blue'); box(bays * 0.56, 1.9, 0, 'green'); box(bays * 0.56, -0.95, 1, 'red'); box(bays * 0.56, 0.95, 1, 'cream'); box(bays * 0.72, -1, 0, 'green'); box(bays * 0.72, 1, 0, 'yellow');
  parts.push(P('steel', [X(bays * 0.86), deck + 2.5, z0], [0.24, 5, 0.24], 'mast', { keep: 2, paint: PAINT.cream, decor: [{ kind: 'lamp', at: [X(bays * 0.86), deck + 5.15, z0], size: [0.4, 0.4, 0.4] }] }));
  return { id, name, role: 'target', strength, tough: 0.3, rusty, modules: [{ kind: 'parts', parts },
    { kind: 'frame', at: [X(0) + 0.5, z0 - 2.9], bays: [2, 2], bay: [2.6, 2.9], storeys: 2, height: 2.7, base: deck, skin: 'glass', floor: 'wood', columnWidth: 0.26, beamDepth: 0.24, beamWidth: 0.2, slab: 0.14, bands: true, dress: true },
    { kind: 'ring', at: [X(0) + 7.6, z0], base: deck, sides: 8, radius: 0.95, thick: 0.2, course: 1.1, height: 4.4, material: 'steel', paint: PAINT.red, paintTop: PAINT.black, light: 0.4 }] };
}

// ---------------------------------------------------------------- Flyovers
/** Hammerhead piers (a column and a wide crosshead) along x; returns the building, and the deck (its own building:
 *  a deck rests on its piers). */
function piers(id, name, xs, z, { h = 7, w = 11, col = [1.6, 2.4], role = 'target' } = {}) {
  return { id, name, role, strength: 1, modules: [{ kind: 'parts', parts: xs.flatMap(x => [P('concrete', [x, (h - 1.2) / 2, z], [col[0], h - 1.2, col[1]], 'pier', { keep: 6 }), P('concrete', [x, h - 0.6, z], [2, 1.2, w], 'head', { keep: 6 })]) }] };
}
function deck(id, name, x0, x1, z, { y = 7, w = 10, seg = 10, m = 'concrete', role = 'target', strength = 0.7, lamps = true, light = 1 } = {}) {
  const parts = [], n = Math.max(1, Math.round((x1 - x0) / seg)), l = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + l * (i + 0.5);
    parts.push(P(m, [x, y + 0.45, z], [l - 0.04, 0.9, w], 'deck', { keep: 6, ...(light < 1 ? { light } : {}) }));
    for (const s of [-1, 1]) parts.push(P(m === 'steel' ? 'steel' : 'concrete', [x, y + 1.35, z + s * (w / 2 - 0.2)], [l - 0.06, 0.9, 0.4], 'barrier', { keep: 3, ...(m === 'steel' ? { light: 0.3 } : {}), ...(lamps && i % 2 === 0 ? { decor: [{ kind: 'lamp', at: [x, y + 4.6, z + s * (w / 2 - 0.9)], size: [0.9, 0.18, 0.4] }, { kind: 'shell', at: [x, y + 3.1, z + s * (w / 2 - 0.25)], size: [0.16, 3.2, 0.16] }] } : {}) }));
  }
  return { id, name, role, strength, rests: true, modules: [{ kind: 'parts', parts }] };
}
/** A cable-stayed bridge: a concrete A-pylon, a steel box deck on its crossbeam and two end piers, stays as site ropes. */
function stayed(x0, z0, { span = 30, h = 34 } = {}) {
  const pylon = { id: 'pylon', name: 'the pylon', role: 'target', strength: 1, modules: [{ kind: 'parts', parts: [
    ...[-1, 1].map(s => P('concrete', [x0, h / 2, z0 + s * 4.4], [1.8, h, 1.8], 'pylon', { keep: 6 })),
    P('concrete', [x0, 8.5, z0], [1.8, 1.4, 7], 'head', { keep: 6 }),
    P('concrete', [x0, h + 0.7, z0], [1.8, 1.4, 10.6], 'head', { keep: 6, decor: [{ kind: 'lamp', at: [x0, h + 1.5, z0], size: [0.6, 0.3, 0.6] }] }),
  ] }] };
  const ends = { id: 'ends', name: 'the end piers', role: 'rig', modules: [{ kind: 'parts', parts: [-1, 1].map(s => P('concrete', [x0 + s * span, 4.6, z0], [2, 9.2, 9], 'pier', { keep: 6 })) }] };
  const dk = deck('deck', 'the deck', x0 - span - 1, x0 + span + 1, z0, { y: 9.2, w: 7, seg: 8, m: 'steel', strength: 2, lamps: true, light: 0.3 });
  const ropes = [];
  for (const s of [-1, 1]) for (const k of [0.35, 0.62, 0.88]) for (const side of [-1, 1]) ropes.push({ id: `stay${s > 0 ? 'e' : 'w'}${Math.round(k * 100)}${side > 0 ? 'n' : 's'}`, a: { at: [x0, h - 1.5 - k * 6, z0 + side * 4.4] }, b: { at: [x0 + s * span * k, 9.95, z0 + side * 3.2] }, slack: 0.05 });
  return { buildings: [pylon, dk, ends], ropes };
}

/** The same building turned to run along z (x and z swapped in every loose part and its decor). */
const swap = v => [v[2], v[1], v[0]];
const alongZ = b => ({ ...b, modules: b.modules.map(m => (m.kind === 'parts' ? { ...m, parts: m.parts.map(q => ({ ...q, at: swap(q.at), size: swap(q.size), ...(q.decor ? { decor: q.decor.map(d => ({ ...d, at: swap(d.at), size: swap(d.size) })) } : {}) })) } : m)) });

// ---------------------------------------------------------------- Quarry and Mine
/** A headframe: a steel lattice tower, a back-leg strut, the sheave deck on top and two winding wheels (octagons of
 *  steel in the plane of the ropes). */
function headframe(id, name, x, z, { storeys = 8, height = 3, side = 3.4 } = {}) {
  const top = storeys * height, parts = [], R = 1.9;
  parts.push(P('steel', [x, top + 0.2, z], [side + 1.2, 0.4, side + 1.2], 'platform', { keep: 8 }));
  // (solid rim pieces with a little room between them: thin light ones pushed each other round and flailed)
  for (const dz of [-0.8, 0.8]) for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4 + Math.PI / 8, cx = x, cy = top + 0.4 + 0.3 + R;
    parts.push(P('steel', [cx + Math.cos(a) * R * 0.92, cy + Math.sin(a) * R * 0.92, z + dz], [2 * R * Math.tan(Math.PI / 8) * 0.9, 0.36, 0.36], 'wheel', { rot: [0, 0, a + Math.PI / 2], keep: 2 }));
  }
  for (const dz of [-0.8, 0.8]) parts.push(P('steel', [x, top + 0.4 + (R + 0.2) / 2, z + dz], [0.3, R + 0.2, 0.3], 'axle', { keep: 3 }));
  // the back leg: an inclined strut from the ground behind the tower to its top corner
  const back = 9, bl = Math.hypot(back, top), ba = Math.atan2(back, top);
  parts.push(P('steel', [x - side / 2 - back / 2, top / 2, z], [0.9, bl, 0.9], 'leg', { rot: [0, 0, -ba], keep: 4, light: 0.3 }));
  return { id, name, role: 'target', strength: 1.0, modules: [
    { kind: 'frame', at: [x - side / 2, z - side / 2], bays: [1, 1], bay: [side, side], storeys, height, columnWidth: 0.32, beamDepth: 0.26, beamWidth: 0.24, slab: 0.12, floor: 'steel', skin: null, dress: false },
    { kind: 'parts', parts },
  ] };
}
/** Ore bins: concrete bins on a steel trestle, one or more in a row, a gallery on top. */
function oreBins(id, name, x0, z, { n = 3, gap = 7.5, legs = 4, h = 10 } = {}) {
  const mods = [];
  for (let i = 0; i < n; i++) {
    const x = x0 + i * gap;
    mods.push({ kind: 'frame', at: [x - 2.6, z - 2.6], bays: [1, 1], bay: [5.2, 5.2], storeys: legs, height: h / legs, columnWidth: 0.5, beamDepth: 0.32, slab: 0.2, floor: 'steel', skin: null, dress: false });
    mods.push({ kind: 'ring', at: [x, z], base: h, sides: 8, radius: 3.2, thick: 0.35, course: 2.2, height: 6.6, material: 'concrete', floor: true, lid: true });
  }
  return { id, name, role: 'target', strength: 1, modules: mods };
}
/** A conveyor gallery: closed steel boxes climbing at a slope on trestles, from the ground up to `top`. */
function conveyor(id, name, x0, z, { top = 14, run = 31, trestles = 3 } = {}) {
  const parts = [], slope = Math.atan2(top, run), segs = 5, sl = Math.hypot(top, run) / segs;
  for (let i = 0; i < segs; i++) {
    const t = (i + 0.5) / segs, x = x0 + run * t, y = 1.6 + top * t;
    parts.push(P('steel', [x, y, z], [sl - 0.6, 2.2, 2.6], 'gallery', { rot: [0, 0, slope], keep: 8, light: 0.2, decor: [{ kind: 'light', at: [x, y - 0.4, z + 1.32], size: [sl * 0.5, 0.25, 0.05] }, ...(i < segs - 1 ? [{ kind: 'shell', at: [x + sl / 2, y, z], size: [0.7, 2.1, 2.5] }] : [])] }));      // (a sleeve closes the gap to the next section)
  }
  const mods = [{ kind: 'parts', parts }];
  for (let k = 1; k <= trestles; k++) {
    const t = k / (trestles + 1), x = x0 + run * t, y = 1.6 + top * t - 1.25;
    mods.push({ kind: 'frame', at: [x - 1, z - 1.6], bays: [1, 1], bay: [2, 3.2], storeys: 2, height: y / 2, columnWidth: 0.34, beamDepth: 0.26, slab: 0.1, floor: 'steel', skin: null, dress: false });
  }
  mods.push({ kind: 'parts', parts: [P('concrete', [x0 - 0.6, 0.6, z], [2.4, 1.2, 3.4], 'block', { keep: 4 })] });
  return { id, name, role: 'target', strength: 1, modules: mods };
}

// ---------------------------------------------------------------- Downtown (high-rises: Act 1's tower module)
const tower = (id, name, at, size, storeys, more = {}) => ({ id, name, role: more.role || 'target', strength: more.strength || 2, modules: [{ kind: 'tower', at, size, storeys, height: 3.4, detail: 3, segment: 4, ...more.mod }, ...(more.top || [])] });

// ---------------------------------------------------------------- Night Strip
/** A sign pylon: a steel lattice mast and a board of neon letters on top. */
function signPylon(id, name, x, z, { storeys = 6, h = 3, board = [8, 4], colours = ['neonR', 'neonY', 'neonB'] } = {}) {
  const top = storeys * h, [bw, bh] = board, decor = [];             // (the board stands on the mast's top slab)
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) decor.push({ kind: colours[(r + c) % colours.length], at: [x - bw / 2 + 0.75 + c * (bw - 1.5) / 5, top + 0.75 + r * (bh - 1.5) / 2, z - 0.28], size: [(bw - 2) / 6, 0.42, 0.06] });
  decor.push({ kind: 'neonP', at: [x, top + bh - 0.12, z - 0.28], size: [bw, 0.12, 0.06] }, { kind: 'neonP', at: [x, top + 0.12, z - 0.28], size: [bw, 0.12, 0.06] });
  for (const d of [...decor]) decor.push({ ...d, at: [d.at[0], d.at[1], z + (z - d.at[2])] });            // (lit on both faces)
  return { id, name, role: 'target', strength: 1.2, modules: [
    { kind: 'frame', at: [x - 1.1, z - 1.1], bays: [1, 1], bay: [2.2, 2.2], storeys, height: h, columnWidth: 0.32, beamDepth: 0.24, beamWidth: 0.2, slab: 0.12, floor: 'steel', skin: null, dress: false },
    { kind: 'parts', parts: [P('steel', [x, top + bh / 2, z], [bw, bh, 0.5], 'board', { keep: 4, light: 0.3, decor })] },
  ] };
}
/** A low frame building with a neon band round its roof edge. */
function neonBlock(id, name, at, bays, bay, storeys, { height = 3.4, skin = 'glass', column = 'concrete', colour = 'neonB', role = 'target', strength = 0.9, open = [] } = {}) {
  const [x0, z0] = at, W = bays[0] * bay[0], D = bays[1] * bay[1], top = storeys * height, t = 0.25, ph = 0.9;
  const strip = (x, z, sx, sz, nx, nz) => P('concrete', [x, top + ph / 2, z], [sx, ph, sz], 'parapet', { keep: 4, decor: [{ kind: colour, at: [x + nx * (t / 2 + 0.03), top + ph * 0.55, z + nz * (t / 2 + 0.03)], size: [nx ? 0.05 : sx * 0.98, 0.2, nz ? 0.05 : sz * 0.98] }] });
  return { id, name, role, strength, modules: [
    { kind: 'frame', at, bays, bay, storeys, height, column, beam: column, floor: 'concrete', skin, columnWidth: 0.5, beamWidth: 0.36, beamDepth: 0.42, open },
    { kind: 'parts', parts: [strip(x0 + W / 2, z0 + t / 2, W, t, 0, -1), strip(x0 + W / 2, z0 + D - t / 2, W, t, 0, 1), strip(x0 + t / 2, z0 + D / 2, t, D - 2 * t - 0.2, -1, 0), strip(x0 + W - t / 2, z0 + D / 2, t, D - 2 * t - 0.2, 1, 0)] },
  ] };
}

// ================================================================ the jobs
export const JOBS2 = [
  // ---------------------------------------------------------------- Old Town
  { id: 'old-terrace', act: 2, chapter: 'old', name: 'Row Houses', brief: 'Five brick houses in a row, two storeys each, chimneys on the party walls. Swing the ball crane through them, or charge the foot of their walls.', look: 'golden', half: 40,
    site: { buildings: [0, 1, 2, 3, 4].map(i => rowHouse(`h${i + 1}`, ['the first house', 'the second house', 'the middle house', 'the fourth house', 'the end house'][i], -15 + i * 6, -4, { pitch: [1.9, 2.1, 1.9, 2.2, 1.9][i], height: i === 2 ? 3 : 2.8 })), vehicles: [{ id: 'ball', kind: 'crawler', at: [-6, -22], angle: 90 }] },
    goals: [0, 1, 2, 3, 4].map(i => wreck(`h${i + 1}`, 0.5)), tools: { charge: 30 }, camera: { yaw: 0.4, pitch: 0.28, cardZoom: 1.05, cardPitch: 0.18 } },
  { id: 'old-church', act: 2, chapter: 'old', name: 'Spire and Nave', brief: 'A brick church: a long nave under a steep roof, and a tower with a stone spire. Fell the tower along the nave and it takes the roof with it.', look: 'golden', half: 42,
    site: { buildings: church('church', 'the church', -12, 0) },
    goals: [below('church-tower', 5, 0.15), wreck('church-nave', 0.4)], tools: { charge: 10, blast: 1 }, camera: { yaw: 0.65, pitch: 0.18 } },
  { id: 'old-hall', act: 2, chapter: 'old', name: 'Market Hall', brief: 'An open market hall of oak posts and beams under a big roof of boards. The excavator\'s shears go through timber, or charges at the foot of the posts.', look: 'day', half: 36,
    site: { buildings: [marketHall('hall', 'the market hall', -10, -5)], vehicles: [{ id: 'digger', kind: 'excavator', at: [-22, 0], angle: 0 }] },
    goals: [below('hall', 3, 0.15)], tools: { charge: 14 }, camera: { yaw: 0.45, pitch: 0.26 } },
  { id: 'old-party', act: 2, kind: 'puzzle', chapter: 'old', name: 'Party Wall', brief: 'Only the middle house goes; the houses either side share its walls and stay. Drive the robot in and break it from the inside, or a few charges, low and careful.', look: 'dusk', half: 34,
    site: { buildings: [rowHouse('west', 'the west house', -10, -4, { role: 'protect' }), rowHouse('mid', 'the middle house', -4, -4, { strength: 0.8 }), rowHouse('east', 'the east house', 2, -4, { role: 'protect' })], vehicles: [{ id: 'robot', kind: 'robot', at: [-1, -10], angle: 90 }] },
    goals: [wreck('mid', 0.6), keep('west', 0.85), keep('east', 0.85)], tools: { charge: 12 }, camera: { yaw: 0.2, pitch: 0.3, cardZoom: 1.1, cardPitch: 0.2 } },
  { id: 'old-gate', act: 2, kind: 'puzzle', chapter: 'old', name: 'The Town Gate', brief: 'The gate and the room over it come down, but the market square on the town side must stay clear for tomorrow\'s market. Fell it the other way, out over the field.', look: 'dusk', half: 34,
    site: { buildings: [townGate('gate', 'the town gate', 0, 0)], zones: [{ id: 'square', name: 'the market square', min: [-14, -24], max: [14, -3] }] },
    goals: [below('gate', 4, 0.15), clear('square', 10)], tools: { charge: 6 }, camera: { yaw: 0.9, pitch: 0.3 } },
  { id: 'old-square', act: 2, chapter: 'old', name: 'Market Square', brief: 'The whole square goes: the church, the market hall and two terraces. The ball crane for the brick, the excavator for the timber, or charges for all of it.', look: 'golden', half: 50,
    site: { buildings: [...church('church', 'the church', -42, 14, { towerH: 13.2, spireH: 10 }), marketHall('hall', 'the market hall', 4, -6, { bays: 4 }),
      ...[0, 1, 2].map(i => rowHouse(`n${i + 1}`, ['the first north house', 'the second north house', 'the third north house'][i], -10 + i * 6, 18)), ...[0, 1].map(i => rowHouse(`s${i + 1}`, ['the first south house', 'the second south house'][i], -24 + i * 6, -16))],
      vehicles: [{ id: 'ball', kind: 'crawler', at: [-4, 6], angle: 90 }, { id: 'digger', kind: 'excavator', at: [26, 0], angle: 180 }] },
    goals: [below('church-tower', 6, 0.2), wreck('church-nave', 0.45), below('hall', 3, 0.22), ...[1, 2, 3].map(i => wreck(`n${i}`, 0.45)), ...[1, 2].map(i => wreck(`s${i}`, 0.45))], tools: { charge: 52, blast: 1 }, camera: { yaw: 0.55, pitch: 0.3 } },

  // ---------------------------------------------------------------- Shipyard
  { id: 'ship-shed', act: 2, chapter: 'ship', name: 'Slipway Shed', brief: 'A long steel shed on portal frames, sheeted walls and roof, an overhead crane inside. The excavator\'s shears for the columns, or cutters.', look: 'day', half: 40,
    site: { buildings: [portalShed('shed', 'the slipway shed', -15, 0)], vehicles: [{ id: 'digger', kind: 'excavator', at: [-12, -22], angle: 90 }] },
    goals: [wreck('shed', 0.35)], tools: { cutter: 14 }, camera: { yaw: 0.5, pitch: 0.24 } },
  { id: 'ship-goliath', act: 2, kind: 'puzzle', chapter: 'ship', name: 'Goliath', brief: 'A Goliath gantry crane: two A-frames thirty metres tall, a box girder across them. Four legs and four cutters, no more. Cut the legs on one side low and the other side high, and it folds over.', look: 'golden', half: 46, tall: 40,
    site: { buildings: [goliath('goliath', 'the Goliath crane', 0, 0)], vehicles: [{ id: 'digger', kind: 'excavator', at: [-30, -16], angle: 0 }] },
    goals: [below('goliath', 10, 0.15)], tools: { cutter: 4 }, camera: { yaw: 0.35, pitch: 0.16 } },
  { id: 'ship-hull', act: 2, chapter: 'ship', name: 'Ship on the Slip', brief: 'An old coaster, high on her keel blocks with timber shores to hold her up. Blow the blocks out from under her and she breaks her back. The cannon does it too, and there is a digger with a breaker.', look: 'dusk', half: 36,
    site: { buildings: [ship('hull', 'the ship', -12, 0)], vehicles: [{ id: 'digger', kind: 'excavator', at: [0, -18], angle: 90 }] },
    goals: [wreck('hull', 0.3)], tools: { charge: 12, cannon: 6 }, camera: { yaw: 0.6, pitch: 0.2 } },
  { id: 'ship-store', act: 2, chapter: 'ship', name: 'Plate Store', brief: 'A long, low store of brick round a steel frame, where the hull plates were kept. The excavator\'s shears for the steel, or cutters and charges.', look: 'day', half: 38,
    site: { buildings: [{ id: 'store', name: 'the plate store', role: 'target', strength: 0.9, modules: [{ kind: 'frame', at: [-16, -4], bays: [6, 2], bay: [5, 4], storeys: 1, height: 4, skin: 'brick', columnWidth: 0.4, dress: false }] }], vehicles: [{ id: 'digger', kind: 'excavator', at: [-26, -12], angle: 0 }] },
    goals: [wreck('store', 0.45)], tools: { charge: 24, cutter: 22 }, camera: { yaw: 0.35, pitch: 0.3 } },
  { id: 'ship-dock', act: 2, kind: 'puzzle', chapter: 'ship', name: 'Into the Dock', brief: 'The old fitting-out tower stands on the dock edge. Fell it into the empty dock: the quay road and the pump house stay.', look: 'dusk', half: 40,
    site: { buildings: [{ id: 'tower', name: 'the fitting-out tower', role: 'target', strength: 1.4, modules: [{ kind: 'frame', at: [-2, 2], bays: [1, 1], bay: [4, 4], storeys: 9, height: 3, columnWidth: 0.4, beamDepth: 0.3, slab: 0.14, floor: 'steel', skin: null, dress: false }, { kind: 'parts', parts: [P('steel', [0, 27.7, 4], [7, 1.4, 1.6], 'jib', { keep: 4 })] }] },
      { ...rowHouse('pump', 'the pump house', 10, 12, { storeys: 1, height: 3.4, chimney: false }), role: 'protect' }],
      zones: [{ id: 'quay', name: 'the quay road', min: [-30, 9], max: [30, 16] }] },
    goals: [below('tower', 6, 0.15), keep('pump', 0.9), clear('quay', 10)], tools: { cutter: 4 }, camera: { yaw: 0.3, pitch: 0.3 } },
  { id: 'ship-launch', act: 2, chapter: 'ship', name: 'Last Launch', brief: 'The yard closes: the shed, the Goliath and the last ship on the slip, all of them. The excavator\'s shears, or cutters and charges.', look: 'golden', half: 56, tall: 40,
    site: { buildings: [portalShed('shed', 'the slipway shed', -40, -22, { frames: 5 }), goliath('goliath', 'the Goliath crane', 8, 12), ship('hull', 'the ship', -4, 12)], vehicles: [{ id: 'digger', kind: 'excavator', at: [-10, -8], angle: 0 }] },
    goals: [wreck('shed', 0.35), wreck('goliath', 0.5), wreck('hull', 0.35)], tools: { cutter: 34, charge: 8 }, camera: { yaw: 0.45, pitch: 0.2 } },

  // ---------------------------------------------------------------- Flyovers
  { id: 'fly-slip', act: 2, chapter: 'fly', name: 'Slip Road', brief: 'Forty metres of concrete road on four hammerhead piers. Break the piers with the excavator, or charge them, and the deck comes down.', look: 'day', half: 40,
    site: { buildings: [piers('piers', 'the piers', [-15, -5, 5, 15], 0), deck('deck', 'the deck', -20, 20, 0)], vehicles: [{ id: 'digger', kind: 'excavator', at: [-24, -14], angle: 0 }] },
    goals: [below('deck', 3, 0.15)], tools: { charge: 10 }, camera: { yaw: 0.35, pitch: 0.22 } },
  { id: 'fly-double', act: 2, chapter: 'fly', name: 'Double Deck', brief: 'Two roads, one above the other, on tall twin piers. Charge the piers low and high: the upper deck comes down on the lower one and both go to the ground.', look: 'golden', half: 42,
    site: { buildings: [{ id: 'piers', name: 'the piers', role: 'target', strength: 2, modules: [{ kind: 'parts', parts: [-14, 0, 14].flatMap(x => [-1, 1].flatMap(s => [P('concrete', [x, 6.5, s * 4.2], [1.4, 13, 1.4], 'pier', { keep: 6 })]).concat([P('concrete', [x, 2.95, 0], [1.4, 5.9, 1.6], 'pier', { keep: 6 }), P('concrete', [x, 6.4, 0], [1.6, 1, 7], 'head', { keep: 6 }), P('concrete', [x, 13.5, 0], [1.6, 1, 9.8], 'head', { keep: 6 })])) }] },
      deck('lower', 'the lower deck', -21, 21, 0, { y: 6.9, w: 6.8, seg: 14 }), deck('upper', 'the upper deck', -21, 21, 0, { y: 14, w: 9.4, seg: 14 })] },
    goals: [below('upper', 5, 0.15), below('lower', 3, 0.15)], tools: { charge: 16, blast: 1 }, camera: { yaw: 0.4, pitch: 0.2 } },
  { id: 'fly-stays', act: 2, kind: 'puzzle', chapter: 'fly', name: 'Cable Stays', brief: 'A cable-stayed bridge: a concrete A-pylon, twelve stays, a steel deck. Three charges at the foot of the pylon, and it pulls the deck down after it.', look: 'dusk', half: 46, tall: 40,
    site: stayed(0, 0),
    goals: [below('pylon', 8, 0.2), below('deck', 6, 0.25)], tools: { charge: 3 }, camera: { yaw: 0.3, pitch: 0.18 } },
  { id: 'fly-toll', act: 2, chapter: 'fly', name: 'Toll Plaza', brief: 'A long canopy on concrete columns over five toll booths. The bulldozer for the booths and the excavator for the canopy, or charges.', look: 'day', half: 40,
    site: { buildings: [{ id: 'canopy', name: 'the canopy', role: 'target', strength: 1.8, modules: [{ kind: 'frame', at: [-15, -4], bays: [5, 1], bay: [6, 8], storeys: 1, height: 4.6, column: 'concrete', beam: 'concrete', floor: 'concrete', skin: null, columnWidth: 0.6, beamDepth: 0.55, slab: 0.25, dress: false }] },
      ...[0, 1, 2, 3, 4].map(i => ({ ...rowHouse(`b${i + 1}`, `booth ${i + 1}`, -14.2 + i * 6, -1, { w: 2.4, d: 2, storeys: 1, height: 2.4, pitch: 0, chimney: false }), strength: 0.7 }))],
      vehicles: [{ id: 'digger', kind: 'excavator', at: [-24, -16], angle: 0 }, { id: 'dozer', kind: 'dozer', at: [-26, 0], angle: 0 }] },
    goals: [wreck('canopy', 0.35), ...[1, 2, 3, 4, 5].map(i => wreck(`b${i}`, 0.4))], tools: { charge: 22 }, camera: { yaw: 0.4, pitch: 0.28 } },
  { id: 'fly-keep', act: 2, kind: 'puzzle', chapter: 'fly', name: 'Beside the Signal Box', brief: 'The overpass goes; the old signal box right beside it stays. A charge throws the rubble away from itself: think about which side of each pier you put it on.', look: 'golden', half: 38,
    site: { buildings: [piers('piers', 'the piers', [-12, 0, 12], 0, { h: 8 }), deck('deck', 'the deck', -18, 18, 0, { y: 8, seg: 12 }), { ...rowHouse('box', 'the signal box', 4, 6.4, { w: 4, d: 4, storeys: 2, height: 2.6, pitch: 1.2, chimney: false }), role: 'protect' }] },
    goals: [below('deck', 5, 0.2), keep('box', 0.9)], tools: { charge: 6 }, camera: { yaw: 0.2, pitch: 0.24 } },
  { id: 'fly-junction', act: 2, chapter: 'fly', name: 'The Junction', brief: 'Two flyovers cross over the old road. Both come down, and the road under them must be clear by morning: the dump truck hauls the rubble.', look: 'golden', half: 50,
    site: { buildings: [piers('pe', 'the east-west piers', [-22.5, -7.5, 7.5, 22.5], 0, { h: 9 }), deck('de', 'the east-west deck', -30, 30, 0, { y: 9, seg: 15 }), alongZ(piers('pn', 'the north-south piers', [-20, 0, 20], 0, { h: 6, w: 11 })), alongZ(deck('dn', 'the north-south deck', -30, 30, 0, { y: 6, seg: 20 }))],
      zones: [{ id: 'road', name: 'the old road', min: [-42, -34], max: [-34, 34] }],
      vehicles: [{ id: 'digger', kind: 'excavator', at: [-24, -18], angle: 0 }, { id: 'truck', kind: 'truck', at: [-38, 30], angle: -90 }] },
    goals: [below('de', 4, 0.15), below('dn', 3, 0.15), clear('road', 14)], tools: { charge: 24, blast: 1 }, camera: { yaw: 0.6, pitch: 0.3 } },

  // ---------------------------------------------------------------- Quarry and Mine
  { id: 'mine-head', act: 2, chapter: 'mine', name: 'Headframe', brief: 'A steel headframe over the old shaft: a lattice tower, its back leg and two winding wheels on top. The back leg holds it up: cut the leg and the tower\'s legs on the far side, and it topples.', look: 'golden', half: 40, tall: 34,
    site: { buildings: [headframe('head', 'the headframe', 0, 0)], vehicles: [{ id: 'digger', kind: 'excavator', at: [14, -14], angle: 135 }] },
    goals: [wreck('head', 0.35)], tools: { cutter: 6 }, camera: { yaw: 0.6, pitch: 0.16 } },
  { id: 'mine-bins', act: 2, kind: 'puzzle', chapter: 'mine', name: 'Ore Bins', brief: 'Three concrete ore bins on steel legs, and six cutters: two for each bin, on the two legs of one side. Or the excavator\'s shears on the legs.', look: 'golden', half: 38,
    site: { buildings: [oreBins('bins', 'the ore bins', -7.5, 0)], vehicles: [{ id: 'digger', kind: 'excavator', at: [-6, -18], angle: 90 }] },
    goals: [below('bins', 6, 0.2)], tools: { cutter: 6 }, camera: { yaw: 0.35, pitch: 0.2, cardZoom: 1.05 } },
  { id: 'mine-conveyor', act: 2, chapter: 'mine', name: 'Conveyor Gallery', brief: 'A covered conveyor climbing on trestles to the top of the screening plant. The trestles hold it up: take them out.', look: 'dusk', half: 40,
    site: { buildings: [conveyor('belt', 'the conveyor', -18, 0), { id: 'plant', name: 'the screening plant', role: 'target', strength: 1.4, modules: [{ kind: 'frame', at: [16, -4], bays: [2, 2], bay: [4, 4], storeys: 4, height: 3.9, column: 'concrete', beam: 'concrete', floor: 'concrete', skin: 'brick', columnWidth: 0.5, beamWidth: 0.36, beamDepth: 0.4, dress: false }] }], vehicles: [{ id: 'digger', kind: 'excavator', at: [0, -16], angle: 90 }] },
    goals: [wreck('belt', 0.35), below('plant', 5, 0.15)], tools: { cutter: 14, charge: 10 }, camera: { yaw: 0.25, pitch: 0.22 } },
  { id: 'mine-crusher', act: 2, chapter: 'mine', name: 'Crusher House', brief: 'Five floors of concrete and brick round the crusher, a hopper on the roof. The excavator\'s breaker on the ground columns, or a floor of charges.', look: 'day', half: 38,
    site: { buildings: [{ id: 'crusher', name: 'the crusher house', role: 'target', strength: 1.3, modules: [{ kind: 'frame', at: [-5, -5], bays: [2, 2], bay: [5, 5], storeys: 5, height: 3.8, column: 'concrete', beam: 'concrete', floor: 'concrete', skin: 'brick', columnWidth: 0.6, beamWidth: 0.4, beamDepth: 0.45, bands: true, dress: false }, { kind: 'ring', at: [0, 0], base: 19, sides: 8, profile: [[0, 1.6], [1, 3.2]], thick: 0.32, course: 0.5, height: 4, material: 'steel' }] }], vehicles: [{ id: 'digger', kind: 'excavator', at: [-18, 0], angle: 0 }] },
    goals: [below('crusher', 5, 0.15)], tools: { charge: 14 }, camera: { yaw: 0.5, pitch: 0.22 } },
  { id: 'mine-domino', act: 2, kind: 'puzzle', chapter: 'mine', name: 'Domino Trestles', brief: 'Five old trestles of the aerial ropeway in a row. One charge: knock the first into the second, and let them fall.', look: 'dusk', half: 44,
    site: { buildings: [0, 1, 2, 3, 4].map(i => ({ id: `t${i + 1}`, name: `trestle ${i + 1}`, role: 'target', modules: [{ kind: 'stack', at: [-18 + i * 9, 0], side: 2.5 - i * 0.08, thick: 0.58, course: 1.2, height: 16.8 - i * 1.2, taper: 0.03, material: 'brick' }] })) },
    goals: [1, 2, 3, 4, 5].map(i => below(`t${i}`, 5, 0.25)), tools: { charge: 1 }, camera: { yaw: 0.2, pitch: 0.2 } },
  { id: 'mine-pit', act: 2, chapter: 'mine', name: 'Pit Top', brief: 'The whole pit top: the headframe, the ore bins, the winding house and the conveyor. The haul road must be clear when you are done.', look: 'golden', half: 54, tall: 34,
    site: { buildings: [headframe('head', 'the headframe', -24, 10), oreBins('bins', 'the ore bins', 10, 14, { n: 2 }), { ...rowHouse('wind', 'the winding house', -50, 8, { w: 8, d: 7, storeys: 1, height: 3.4, chimney: true }), strength: 1.2 }, conveyor('belt', 'the conveyor', -6, -14, { top: 10, run: 26, trestles: 2 })],
      zones: [{ id: 'road', name: 'the haul road', min: [-50, -4], max: [40, 2] }],
      vehicles: [{ id: 'digger', kind: 'excavator', at: [-8, 0], angle: 0 }, { id: 'dozer', kind: 'dozer', at: [-46, -8], angle: 0 }, { id: 'truck', kind: 'truck', at: [34, -1], angle: 180 }] },
    goals: [wreck('head', 0.35), below('bins', 6, 0.2), wreck('wind', 0.4), wreck('belt', 0.35), clear('road', 16)], tools: { cutter: 18, charge: 20 }, camera: { yaw: 0.45, pitch: 0.24 } },

  // ---------------------------------------------------------------- Downtown
  { id: 'down-twins', act: 2, kind: 'puzzle', chapter: 'down', name: 'Twin Towers', brief: 'Two twenty-eight storey towers joined by a sky bridge, and a tight kit. Drop the west one across the bridge into the east, and finish the east with what is left.', look: 'golden', half: 80, tall: 100,
    // (the sky bridge is built into the west tower and rests on a steel ledge on the east one)
    site: { buildings: [tower('west', 'the west tower', [-24, -6], [12, 12], 28, { top: [{ kind: 'parts', parts: [P('steel', [-11.5, 54.18, 0], [1, 0.5, 4.4], 'ledge', { keep: 6 })] }] }), tower('east', 'the east tower', [8, -6], [12, 12], 28, { top: [{ kind: 'parts', parts: [P('steel', [7.5, 54.18, 0], [1, 0.5, 4.4], 'ledge', { keep: 6 })] }] }),
      { id: 'bridge', name: 'the sky bridge', role: 'rig', rests: true, strength: 2, modules: [{ kind: 'truss', at: [-11.9, -2], length: 19.8, width: 4, depth: 3.4, panels: 5, base: 54.6, deck: 'steel' }] }] },
    goals: [below('west', 24, 0.12), below('east', 24, 0.12)], tools: { cutter: 4, charge: 4 }, camera: { yaw: 0.2, pitch: 0.1, cardZoom: 1.02, cardPitch: 0.1 } },
  { id: 'down-stilts', act: 2, chapter: 'down', name: 'On Stilts', brief: 'Thirty storeys of glass standing on a lobby of tall columns, open on every side. Cut the columns on one side and it sits down that way.', look: 'dusk', half: 80, tall: 110,
    site: { buildings: [tower('stilts', 'the tower on stilts', [-7, -7], [14, 14], 30, { mod: { open: [0, 1], columnWidth: 1.3, bays: [2, 2], detail: 4 } })] },
    goals: [below('stilts', 24, 0.12)], tools: { cutter: 6, charge: 4 }, camera: { yaw: 0.55, pitch: 0.1, cardZoom: 1.02, cardPitch: 0.1 } },
  { id: 'down-setback', act: 2, chapter: 'down', name: 'The Setbacks', brief: 'A wedding-cake tower: twelve wide storeys, twelve narrower, ten slim ones and a spire. Fell it from the bottom; the steps come down with it.', look: 'golden', half: 90, tall: 135,
    site: { buildings: [tower('cake', 'the setback tower', [-9, -9], [18, 18], 12, { mod: { crown: false }, top: [{ kind: 'tower', at: [-6, -6], size: [12, 12], storeys: 12, height: 3.4, base: 40.8, detail: 0, segment: 4, crown: false }, { kind: 'tower', at: [-4, -4], size: [8, 8], storeys: 10, height: 3.4, base: 81.6, detail: 0, segment: 4, core: [2.4, 2.4] }, { kind: 'parts', parts: [P('steel', [0, 115.6 + 7, 0], [0.9, 14, 0.9], 'spire', { keep: 2 })] }] })] },
    goals: [below('cake', 30, 0.12)], tools: { cutter: 6, charge: 6, blast: 1 }, camera: { yaw: 0.5, pitch: 0.08, cardZoom: 1.02, cardPitch: 0.1 } },
  { id: 'down-slab', act: 2, chapter: 'down', name: 'The Slab', brief: 'A twenty-storey slab block, thirty metres long and ten deep. It can only fall one way: across its narrow side.', look: 'day', half: 70, tall: 80,
    site: { buildings: [tower('slab', 'the slab block', [-15, -5], [30, 10], 20, { mod: { bays: [4, 1], core: [6, 3] } })] },
    goals: [below('slab', 18, 0.12)], tools: { cutter: 6, charge: 6 }, camera: { yaw: 0.25, pitch: 0.12, cardZoom: 1.02, cardPitch: 0.1 } },
  { id: 'down-station', act: 2, kind: 'puzzle', chapter: 'down', name: 'Mind the Station', brief: 'Twenty-six storeys right beside the glass hall of the station. The tower goes, away from the hall; the hall stays.', look: 'dusk', half: 76, tall: 95,
    site: { buildings: [tower('tower', 'the tower', [-6, -6], [12, 12], 26), { id: 'station', name: 'the station hall', role: 'protect', strength: 1.5, modules: [{ kind: 'frame', at: [10, -12], bays: [4, 2], bay: [6, 6], storeys: 1, height: 7, skin: 'glass', dress: false }] }] },
    goals: [below('tower', 22, 0.12), keep('station', 0.9)], tools: { cutter: 4, charge: 3 }, camera: { yaw: 0.9, pitch: 0.1, cardZoom: 1.02, cardPitch: 0.1 } },
  { id: 'down-supertall', act: 2, chapter: 'down', name: 'Supertall', brief: 'Sixty storeys and a spire, the tallest thing in the city, with older towers round it that are not your worry. Cut low on one side, charge the core, and stand well back.', look: 'golden', half: 120, tall: 225,
    site: { buildings: [tower('super', 'the supertall', [-9, -9], [18, 18], 60, { mod: { bays: [2, 2] }, top: [{ kind: 'parts', parts: [P('steel', [0, 204 + 10, 0], [1.2, 20, 1.2], 'spire', { keep: 2 })] }] }),
      tower('old1', 'the old exchange', [24, -10], [16, 16], 12, { role: 'rig', mod: { detail: 2 } }), tower('old2', 'the bank', [-42, -8], [14, 14], 9, { role: 'rig', mod: { detail: 2 } })] },
    goals: [below('super', 40, 0.12)], tools: { cutter: 6, charge: 6, blast: 2 }, camera: { yaw: 0.45, pitch: 0.07, cardZoom: 1.02, cardPitch: 0.1 } },

  // ---------------------------------------------------------------- Night Strip
  { id: 'night-motel', act: 2, chapter: 'night', name: 'Motel Row', brief: 'A two-storey motel of concrete and brick, a walkway along the front, its sign on a mast. The excavator\'s breaker, or charges along the ground floor.', look: 'night', half: 40,
    site: { buildings: [neonBlock('motel', 'the motel', [-14, -3], [6, 1], [4.5, 7], 2, { skin: 'brick', colour: 'neonR' }), signPylon('sign', 'the motel sign', 20, 6, { storeys: 5, board: [6, 3.6], colours: ['neonR', 'neonY'] })], vehicles: [{ id: 'digger', kind: 'excavator', at: [-24, -14], angle: 0 }] },
    goals: [wreck('motel', 0.35), wreck('sign', 0.4)], tools: { charge: 30, cutter: 4 }, camera: { yaw: 0.35, pitch: 0.22 } },
  { id: 'night-casino', act: 2, chapter: 'night', name: 'The Casino', brief: 'A wide casino of steel and glass, neon round its roof and its big sign in front. The excavator\'s shears through the steel columns, or cutters on the ground floor.', look: 'night', half: 42,
    site: { buildings: [neonBlock('casino', 'the casino', [-12, -9], [4, 2], [6, 7], 2, { column: 'steel', colour: 'neonP', height: 4.2, strength: 1.4 }), signPylon('sign', 'the casino sign', -2, -12, { storeys: 3, board: [12, 4], colours: ['neonY', 'neonP', 'neonR'] })], vehicles: [{ id: 'digger', kind: 'excavator', at: [-26, -16], angle: 0 }] },
    goals: [wreck('casino', 0.4), wreck('sign', 0.4)], tools: { cutter: 22 }, camera: { yaw: 0.15, pitch: 0.24 } },
  { id: 'night-hotel', act: 2, kind: 'puzzle', chapter: 'night', name: 'Implosion', brief: 'An eighteen-storey hotel between the strip and the car park. Implode it: straight down, into its own footprint, nothing on either neighbour.', look: 'night', half: 60, tall: 70,
    site: { buildings: [tower('hotel', 'the hotel', [-12, -6], [24, 12], 18, { mod: { bays: [3, 2] } }), { ...neonBlock('bar', 'the bar', [18, -6], [2, 2], [4, 6], 1, { colour: 'neonG' }), role: 'protect' }, { ...neonBlock('shop', 'the shop', [-30, -6], [2, 2], [4, 6], 1, { colour: 'neonB' }), role: 'protect' }] },
    goals: [below('hotel', 10, 0.15), keep('bar', 0.9), keep('shop', 0.9)], tools: { cutter: 10, charge: 12 }, camera: { yaw: 0.2, pitch: 0.12, cardZoom: 1.02, cardPitch: 0.1 } },
  { id: 'night-sign', act: 2, kind: 'puzzle', chapter: 'night', name: 'Mind the Boulevard', brief: 'The tallest sign on the strip, between the boulevard and the wedding chapel. It goes down on the empty lot behind: not on the road, not on the chapel.', look: 'night', half: 40, tall: 40,
    site: { buildings: [signPylon('sign', 'the big sign', 0, 0, { storeys: 10, board: [10, 5], colours: ['neonB', 'neonP', 'neonY'] }), { ...rowHouse('chapel', 'the wedding chapel', 6, -3, { w: 6, d: 6, storeys: 1, height: 3.4, pitch: 2.6, chimney: false }), role: 'protect' }],
      zones: [{ id: 'blvd', name: 'the boulevard', min: [-40, -14], max: [40, -6] }] },
    goals: [below('sign', 8, 0.15), keep('chapel', 0.9), clear('blvd', 8)], tools: { cutter: 3 }, camera: { yaw: 0.1, pitch: 0.24 } },
  { id: 'night-garage', act: 2, chapter: 'night', name: 'Parking Tower', brief: 'Seven open decks of concrete, lit all night. Charge a floor of columns, or hammer them with the excavator from the street.', look: 'night', half: 42,
    site: { buildings: [{ id: 'garage', name: 'the parking tower', role: 'target', strength: 1.4, modules: [{ kind: 'frame', at: [-9, -6], bays: [3, 2], bay: [6, 6], storeys: 7, height: 3, column: 'concrete', beam: 'concrete', skin: null, open: [0, 1, 2, 3, 4, 5, 6], columnWidth: 0.6, beamWidth: 0.36, beamDepth: 0.42 }] }, signPylon('sign', 'the parking sign', -14, -9, { storeys: 4, board: [3, 3], colours: ['neonB'] })], vehicles: [{ id: 'digger', kind: 'excavator', at: [-22, 6], angle: 0 }] },
    goals: [below('garage', 5, 0.15), wreck('sign', 0.4)], tools: { charge: 16, cutter: 4 }, camera: { yaw: 0.55, pitch: 0.22 } },
  { id: 'night-strip', act: 2, chapter: 'night', name: 'The Whole Strip', brief: 'Closing night: the hotel, the casino, the motel, the parking tower and the big sign. Everything on the strip comes down.', look: 'night', half: 70, tall: 70,
    site: { buildings: [tower('hotel', 'the hotel', [-12, -30], [24, 12], 16, { mod: { bays: [3, 2] } }), neonBlock('casino', 'the casino', [-14, 4], [4, 3], [6, 6], 2, { column: 'steel', colour: 'neonP', height: 4.2, strength: 1.4 }),
      neonBlock('motel', 'the motel', [26, 6], [5, 1], [4.5, 7], 2, { skin: 'brick', colour: 'neonR' }), { id: 'garage', name: 'the parking tower', role: 'target', strength: 1.4, modules: [{ kind: 'frame', at: [24, -24], bays: [2, 2], bay: [6, 6], storeys: 6, height: 3, column: 'concrete', beam: 'concrete', skin: null, open: [0, 1, 2, 3, 4, 5], columnWidth: 0.6, beamWidth: 0.36, beamDepth: 0.42 }] },
      signPylon('sign', 'the big sign', -34, 0, { storeys: 9, board: [10, 5], colours: ['neonB', 'neonP', 'neonY'] })],
      vehicles: [{ id: 'digger', kind: 'excavator', at: [10, 26], angle: 0 }, { id: 'digger2', kind: 'excavator', at: [-30, 24], angle: -45 }] },
    goals: [below('hotel', 10, 0.12), wreck('casino', 0.35), wreck('motel', 0.35), below('garage', 5, 0.15), wreck('sign', 0.4)], tools: { cutter: 30, charge: 30, blast: 1 }, camera: { yaw: 0.4, pitch: 0.2, cardZoom: 1, cardPitch: 0.14 } },
];
