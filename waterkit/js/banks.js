// Water Kit — dressed banks for the review valley (T4, tools overhaul 2026-12-15: "Water Kit: dress the banks with
// Biome Kit rocks and reeds, Tree Kit trees, and House Kit pieces such as a jetty or mill where they fit … Nothing should
// float or sink, and nothing should stand in the water unless it belongs there").
//
// Pure (no three.js): the page draws the plan with each kit's own door (Biome Kit buildProps, Tree Kit makeForest, House
// Kit build), a node test asks the same plan the same questions (tests/banks.test.mjs).
//
//   const plan = planBanks(V, world, { seed, clear })   V = js/valley.js, world = the page's Water Kit world (bodies added)
//     → { props: [Biome Kit items], trees: [{ id, x, y, z, h, rot }], jetty: { a, b, y, base, width }, mill: { at, facing,
//         wheelSide, w, d }, counts }
//   checkBanks(plan, world, groundAt) → [] or the problems (a dry-land piece in the water, a floating or sunk piece, a
//     water plant on dry land or out of its depth, a trunk in the water, the mill's walls in the river)
//
// What may stand in the water: reeds and cattails (in the shallows, 0–0.6 m), river stones and boulders the Biome Kit's
// river style puts in the shallows (on the bed), the jetty's posts and the mill's wheel and race. Everything else is on
// dry ground, seated on it (lowest ground under its footprint, the Biome Kit's own seat()).
import { planRiverBank } from '../../biomekit/js/rivers.js';
import { PROPS, LOOKS } from '../../biomekit/js/data.js';
import { rngOf, seat, propFootprint, rockSetOf, rockLook, trunkHit } from '../../biomekit/js/plan.js';

const TAU = Math.PI * 2;
/** Pieces that belong in water (their spot may be wet). */
export const WET_OK = new Set(['reeds', 'cattails', 'lily_pads', 'river_stones', 'boulder', 'mossy_boulder', 'stone', 'pebble', 'driftwood']);
const WATER_PLANTS = new Set(['reeds', 'cattails']);

/** One Biome Kit prop item (the shape buildProps takes), seated on the ground. */
export function propItem(kind, x, z, size, r, groundAt, { set = rockSetOf('riparian'), zone = 'bank', moss } = {}) {
  const P = PROPS.kinds[kind]; if (!P) throw new Error('waterkit banks: no Biome Kit prop ' + kind);
  const look = Math.floor(r() * LOOKS), rot = r() * TAU, F = propFootprint(kind, look, size);
  const st = seat(groundAt, x, z, F.reach * 0.9, P.align);
  const it = { kind, x, y: st.y, z, rot, size, scale: F.scale, look, normal: st.normal, tone: P.tone, b: 'riparian', solid: !!P.solid, zone, reach: F.reach };
  if (P.group === 'rocks' && P.material !== 'prop') Object.assign(it, rockLook(kind, set, (rot / TAU * 7.31) % 1, { moss }));
  return it;
}

/** How far from (cx, cz) the ground first rises above `level` along angle a (the shore of a lake or pond). */
export function shoreAt(groundAt, cx, cz, level, a, max = 80) {
  const c = Math.cos(a), s = Math.sin(a);
  for (let r = 0.5; r < max; r += 0.25) if (groundAt(cx + c * r, cz + s * r) > level) return r;
  return max;
}
/** Dry at (x, z) and all round it within `pad` metres (no Water Kit body covers the ground there). */
export function dryAround(world, x, z, pad = 0) {
  if (world.waterAt(x, z)) return false;
  if (pad > 0) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; if (world.waterAt(x + Math.cos(a) * pad, z + Math.sin(a) * pad)) return false; }
  return true;
}
/** Water within `pad` metres of (x, z) (reeds may stand on the wet edge of the bank). */
export function nearWater(world, x, z, pad) { return !dryAround(world, x, z, pad) || !dryAround(world, x, z, pad * 0.5); }
const segDist = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };

/**
 * opts.clear: [[[x, z], [x, z], pad]] lines kept free of trees (the page's camera views look along them).
 * opts.keep(x, z) → true where nothing may be planted (the dirt track, the beach…). Defaults suit js/valley.js.
 */
export function planBanks(V, world, { seed = 7, clear = [], keep = null, density = 1 } = {}) {
  const { groundAt } = V, r = rngOf(seed * 7919 + 13);
  const set = rockSetOf('riparian');
  const busy = [];                                  // [x, z, r]: placed solid things (props, trunks, buildings)
  const hits = (x, z, rr) => busy.some(([bx, bz, br]) => Math.hypot(bx - x, bz - z) < br + rr);
  const keepOut = keep || ((x, z) => (Math.abs(z - 7) < 6 && x > -26 && x < 28)   // the dirt track and its puddles
    || x > V.SEA_X - 30                                                            // the beach and the sea
    || (x < V.FALL_X + 6 && x > V.FALL_X - 6)                                      // the ledge the river pours over
    || x < -146 || x > 166 || Math.abs(z) > 96);                                   // the ground's edge
  const props = [], trees = [];
  const nearRiver = (x, z) => { const n = V.R.near(x, z); return n.d - n.half; };   // metres from the river's edge (<0 = in it)

  // ---------------- the mill: a House Kit water mill on the river's north bank, its wheel in the water
  const mill = (() => {
    const i = Math.round(0.76 * (V.PATH.length - 1)), [x0, z0] = V.PATH[i - 1], [x1, z1] = V.PATH[i + 1];
    const tx = x1 - x0, tz = z1 - z0, L = Math.hypot(tx, tz), ux = tx / L, uz = tz / L;
    const [cx, cz] = V.PATH[i];
    // the side away from the camera's usual south view (−z): the normal pointing north
    let nx = -uz, nz = ux; if (nz > 0) { nx = -nx; nz = -nz; }
    const W = 9, D = 6, d = 5 + W / 2 + 1.1;                                        // river half-width + half the house: the wheel's race reaches into the water
    const at = [cx + nx * d, cz + nz * d];
    // front along the river (facing = the way the front looks): the side walls face the river and away from it
    const facing = Math.atan2(ux, uz);
    // which side wall is the river's: the house's local +x in the world is (cos f, −sin f)
    const lx = Math.cos(facing), lz = -Math.sin(facing);
    const wheelSide = (lx * -nx + lz * -nz) > 0 ? 'right' : 'left';
    busy.push([at[0], at[1], 8.5]);
    return { kind: 'mill', at, facing, wheelSide, w: W, d: D, river: [cx, cz], normal: [nx, nz] };
  })();

  // ---------------- the jetty: a plank walk from the lake's south-east shore 10 m out over the water
  const jetty = (() => {
    const a = Math.PI * 0.27, c = Math.cos(a), s = Math.sin(a), L = V.LAKE, lv = V.LAKE_LEVEL;
    const y = lv + 0.55;
    // the shore end where the ground comes up to just under the deck, the far end 10 m out
    let ra = shoreAt(groundAt, L.x, L.z, lv, a);
    while (ra < 60 && groundAt(L.x + c * ra, L.z + s * ra) < y - 0.2) ra += 0.25;
    const rb = ra - 11;
    const A = [L.x + c * ra, L.z + s * ra], B = [L.x + c * rb, L.z + s * rb];
    let base = Infinity; for (let k = 0; k <= 10; k++) { const t = k / 10; base = Math.min(base, groundAt(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t)); }
    for (let k = 0; k <= 6; k++) { const t = k / 6; busy.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, 1.6]); }
    return { a: A, b: B, y, base: base - 0.1, width: 1.8, kind: 'wood', rails: false, arch: 0 };
  })();

  // ---------------- the river: the Biome Kit's own bank plan (lowland style: stones, boulders, ferns, driftwood)
  const riverPath = V.PATH.filter(p => p[0] > V.FALL_X + 10 && p[0] < V.SEA_X - 30);
  const rb = planRiverBank({ style: 'lowland', path: riverPath, width: 10, seed, groundAt, waterAt: V.riverSurf, density,
    avoid: (x, z) => keepOut(x, z) || hits(x, z, 1) || V.STONES.some(st => Math.hypot(st.x - x, st.z - z) < 3) });
  for (const it of rb.items) {
    // (a reed bed belongs in the shallows: none deeper than half a metre, none far up the bank)
    if (WATER_PLANTS.has(it.kind)) { const w = world.waterAt(it.x, it.z); if (w ? w.rest - groundAt(it.x, it.z) > 0.5 : !nearWater(world, it.x, it.z, 1.5)) continue; }
    if (!WET_OK.has(it.kind) && !PROPS.kinds[it.kind]?.water && world.waterAt(it.x, it.z)) continue;   // (grass and flowers only on dry ground)
    if (it.solid) busy.push([it.x, it.z, 1]); props.push({ ...it, zone: it.zone || 'river' }); }
  for (const t of rb.shrubs) trees.push({ id: t.id, x: t.x, y: t.y, z: t.z, h: t.h, rot: t.rot, small: true });

  // ---------------- lake and pond: reeds and cattails in the shallows, boulders and stones on the bank
  for (const [C, lv, kind] of [[V.LAKE, V.LAKE_LEVEL, 'lake'], [V.POND, V.POND_LEVEL, 'pond']]) {
    const n = Math.round((kind === 'lake' ? 70 : 26) * density);
    for (let i = 0; i < n; i++) {
      const a = (i + r() * 0.8) / n * TAU, sh = shoreAt(groundAt, C.x, C.z, lv, a);
      // a clump of reeds or cattails just inside the water line (0.1 – 0.5 m deep)
      for (let k = 0; k < 6; k++) {
        const rr = sh - 0.3 - r() * 2.2, x = C.x + Math.cos(a) * rr, z = C.z + Math.sin(a) * rr, depth = lv - groundAt(x, z);
        if (depth < 0.08 || depth > 0.5 || hits(x, z, 0.4)) continue;
        const reed = r() < 0.55 ? 'reeds' : 'cattails';
        for (let j = 0; j < 3; j++) { const jx = x + (r() - 0.5) * 1.4, jz = z + (r() - 0.5) * 1.4, dj = lv - groundAt(jx, jz); if (dj > 0.05 && dj < 0.55) props.push(propItem(reed, jx, jz, 1.3 + r() * 0.9, r, groundAt, { zone: 'shallows' })); }
        busy.push([x, z, 0.3]);
        break;
      }
      // now and then a boulder or a few stones up on the bank
      if (r() < 0.32) {
        const kindR = r() < 0.5 ? 'mossy_boulder' : r() < 0.5 ? 'boulder' : 'stone', size = kindR === 'stone' ? 0.4 + r() * 0.3 : 1 + r() * 1.3;
        const rr = sh + 0.8 + size * 0.6 + r() * 3, x = C.x + Math.cos(a) * rr, z = C.z + Math.sin(a) * rr;
        if (!keepOut(x, z) && !hits(x, z, size * 0.6) && dryAround(world, x, z, size * 0.5)) { props.push(propItem(kindR, x, z, size, r, groundAt, { set, moss: kindR === 'mossy_boulder' ? 0.9 : 0.4 })); busy.push([x, z, size * 0.6]); }
      }
    }
  }

  // ---------------- trees: willows and alders by the water, copses of oak, beech and pine on the hills
  // (owner rule: a grown tree is 18-27 m, 10-15× a person)
  const plant = (id, x, z, h) => {
    const tr = trunkHit(id, h) + 0.4;
    if (keepOut(x, z) || hits(x, z, tr + 1.2) || nearRiver(x, z) < 4 || !dryAround(world, x, z, tr + 2)) return false;
    if (clear.some(([a, b, pad]) => segDist(x, z, a, b) < pad)) return false;
    let y = Infinity; for (let i = 0; i < 8; i++) { const ang = i / 8 * TAU; y = Math.min(y, groundAt(x + Math.cos(ang) * tr, z + Math.sin(ang) * tr)); }
    y = Math.min(y, groundAt(x, z));
    trees.push({ id, x, y, z, h, rot: r() * TAU });
    busy.push([x, z, tr + 1.5]);
    return true;
  };
  // by the lake and the river: willows that lean over the water (their trunks on the bank)
  for (let i = 0; i < 9; i++) { const a = r() * TAU, sh = shoreAt(groundAt, V.LAKE.x, V.LAKE.z, V.LAKE_LEVEL, a); plant('willow', V.LAKE.x + Math.cos(a) * (sh + 4 + r() * 3), V.LAKE.z + Math.sin(a) * (sh + 4 + r() * 3), 16 + r() * 4); }
  for (let i = 0; i < 10; i++) { const p = V.PATH[4 + Math.floor(r() * (V.PATH.length - 14))], side = -1; plant(r() < 0.6 ? 'willow' : 'poplar', p[0] + (r() - 0.5) * 4, p[1] + side * (11 + r() * 6), 17 + r() * 6); }
  // copses on the higher ground
  // (none in the south strip between the overview camera and the river: it looks across them)
  const COPSES = [[-100, -70, 'pine'], [-10, -80, 'oak'], [45, -72, 'beech'], [-122, 12, 'oak'], [-70, 14, 'beech'], [-135, -40, 'pine'], [72, -36, 'oak'], [-80, -88, 'beech'], [-128, 68, 'ancient_oak'], [30, -8, 'ancient_oak']];
  const H = { oak: [19, 24], beech: [21, 26], pine: [22, 28], ancient_oak: [24, 27], willow: [16, 20], poplar: [20, 24] };
  for (const [cx, cz, id] of COPSES) {
    const n = Math.round((id === 'ancient_oak' ? 2 : 6 + r() * 4) * density);
    for (let k = 0, made = 0; k < n * 4 && made < n; k++) {
      const a = r() * TAU, d = 3 + Math.sqrt(r()) * 18, sp = r() < 0.2 ? 'birch' : id, [h0, h1] = H[sp] || [18, 22];
      if (plant(sp, cx + Math.cos(a) * d, cz + Math.sin(a) * d, h0 + r() * (h1 - h0))) made++;
    }
  }
  // a few lone trees over the open grass
  for (let k = 0; k < 40 && trees.filter(t => !t.small).length < 70 * density; k++) plant(['oak', 'beech', 'maple'][k % 3], -140 + r() * 210, -90 + r() * 125, 18 + r() * 6);
  // grass tufts, flowers and stones under the copses and along the banks (small, nothing collides with them)
  for (const t of trees.filter(t => !t.small)) for (let k = 0; k < 3; k++) {
    const a = r() * TAU, d = 2 + r() * 5, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d, kind = ['grass_tuft', 'flower_patch', 'stone', 'grass_tuft'][Math.floor(r() * 4)];
    if (!keepOut(x, z) && dryAround(world, x, z, 0.4) && !hits(x, z, 0.3)) props.push(propItem(kind, x, z, kind === 'stone' ? 0.35 + r() * 0.3 : 0.8 + r() * 0.6, r, groundAt, { set, zone: 'land' }));
  }

  const counts = {}; for (const p of props) counts[p.kind] = (counts[p.kind] || 0) + 1; for (const t of trees) counts[t.id] = (counts[t.id] || 0) + 1;
  return { props, trees, jetty, mill, counts };
}

/** The checks (pure): [] when every piece stands where it belongs. */
export function checkBanks(plan, world, groundAt) {
  const bad = [];
  for (const p of plan.props) {
    const w = world.waterAt(p.x, p.z), g = groundAt(p.x, p.z);
    if (WATER_PLANTS.has(p.kind)) {
      if (!w && !nearWater(world, p.x, p.z, 1.5)) bad.push({ what: 'water plant on dry land', kind: p.kind, at: [p.x, p.z] });
      else if (w && w.rest - g > 0.65) bad.push({ what: 'water plant out of its depth', kind: p.kind, at: [p.x, p.z], depth: +(w.rest - g).toFixed(2) });
    } else if (w && !WET_OK.has(p.kind)) bad.push({ what: 'dry-land piece in the water', kind: p.kind, at: [p.x, p.z] });
    // things that float (lily pads) sit on the water's surface
    if (PROPS.kinds[p.kind]?.water) { if (!w || Math.abs(p.y - w.rest) > 0.15) bad.push({ what: 'float off the water', kind: p.kind, at: [p.x, p.z] }); continue; }
    // seated: never above the ground under its middle (floating), never deeper than its own size below it (sunk)
    if (p.y > g + 0.02) bad.push({ what: 'floating', kind: p.kind, at: [p.x, p.z], by: +(p.y - g).toFixed(2) });
    if (p.y < g - Math.max(0.5, (p.reach || 0.5) * 0.9)) bad.push({ what: 'sunk', kind: p.kind, at: [p.x, p.z], by: +(g - p.y).toFixed(2) });
  }
  for (const t of plan.trees) {
    const tr = trunkHit(t.id, t.h);
    for (let i = 0; i <= 8; i++) { const a = i / 8 * TAU, x = t.x + (i ? Math.cos(a) * tr : 0), z = t.z + (i ? Math.sin(a) * tr : 0); if (world.waterAt(x, z)) { bad.push({ what: 'trunk in the water', id: t.id, at: [t.x, t.z] }); break; } }
    const g = groundAt(t.x, t.z);
    if (t.y > g + 0.02) bad.push({ what: 'tree floating', id: t.id, at: [t.x, t.z], by: +(t.y - g).toFixed(2) });
    if (t.y < g - 1.5) bad.push({ what: 'tree sunk', id: t.id, at: [t.x, t.z], by: +(g - t.y).toFixed(2) });
  }
  // the mill's four corners on dry ground (its wheel and race belong in the water)
  const M = plan.mill, c = Math.cos(M.facing), s = Math.sin(M.facing);
  for (const [lx, lz] of [[-M.w / 2, -M.d / 2], [M.w / 2, -M.d / 2], [M.w / 2, M.d / 2], [-M.w / 2, M.d / 2]]) {
    const x = M.at[0] + lx * c + lz * s, z = M.at[1] - lx * s + lz * c;
    if (world.waterAt(x, z)) bad.push({ what: 'mill wall in the water', at: [x, z] });
  }
  // the jetty: its land end on the bank at deck height, its far end over water
  const J = plan.jetty;
  if (world.waterAt(J.a[0], J.a[1])) bad.push({ what: 'jetty starts in the water', at: J.a });
  if (Math.abs(groundAt(J.a[0], J.a[1]) - J.y) > 0.45) bad.push({ what: 'jetty deck off the bank', by: +(J.y - groundAt(J.a[0], J.a[1])).toFixed(2) });
  if (!world.waterAt(J.b[0], J.b[1])) bad.push({ what: 'jetty ends on land', at: J.b });
  return bad;
}
