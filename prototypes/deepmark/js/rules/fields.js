// Deepmark — an outdoor zone (round D3: the Mill Fields, the first zone past Millbridge's east road). Pure: no DOM, no
// three.js. The ONE reader of data/fields.json. A zone's data + a seed → everything the browser draws and the walk needs,
// the same every visit for the same seed:
//   * a country road from the town's end (west, x = 0) to the next zone (east), wiggling gently, straight over the brook
//   * a House Kit description: the road (a drive), fenced fields along it (planFarm: fences, a gate facing the road, a
//     track to it, a hay store), the brook's wooden bridge, farm props, a signpost, the waystone, fallen trees across the
//     road at the far end (the way on to Rookwood, closed this round)
//   * the brook (a wiggling line, its bed carved into the ground, its water surface for the Water Kit)
//   * the meadow (Biome Kit: grass, flowers, rocks, a few lone trees) kept off the road, the fields and the brook, and a
//     wood belt of Tree Kit trees further out (a second plan, trees only)
//   * crops in rows inside each field (Biome Kit crops)
//   * the monster packs (levels from world.json by how far along the road; elites only from `eliteFrom`, a named one in
//     the last elite pack), each { id, kind, home, members: [{ monster, at, level, rank?, name? }] } as planSpawns reads
//   * where you arrive (from the town: the west end; by the waystone) and the spots (the way back, the waystone, the
//     blocked road on)
//
//   const F = planFields(FIELDS, D, 'mill-fields', seed, STYLES)
//   F.desc  F.layout  F.groundAt  F.road  F.roadZ(x)  F.stream  F.biome  F.wood  F.crops  F.packs  F.arrive  F.ends  F.waystone
import { describeLayout, planFarm, toWorld } from '../../../../housekit/js/layout.js';
import { describeWalls, insidePoly } from '../../../../housekit/js/castle.js';
import { planBiome } from '../../../../biomekit/js/plan.js';
import { lineDist, inBox } from './town.js';
import { levelAt } from './zones.js';
import { wobblyRing, polyDistance } from '../../../../waterkit/js/bodies.js';

const r2 = v => Math.round(v * 100) / 100;
/** A small seeded random (mulberry32). */
export function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function planFields(FIELDS, D, id, seed, STYLES, { open = {} } = {}) {
  const Fd = FIELDS[id];
  if (!Fd) throw new Error(`deepmark: no outdoor zone ${id}`);
  seed = (seed >>> 0) || 1;
  const rnd = rngOf(seed * 2654435761 + 17);
  const L = Fd.length, R = Fd.road;
  // ---------------------------------------------------------------- the road: knots every `every` m, straight over the brook
  const S = Fd.stream || null;
  const sx = S ? S.at * L : -1e6;
  const B = Fd.bridge || { half: 0 };
  const knots = [];
  for (let x = 0; x <= L + 1e-6; x += R.every) {
    const nearBrook = !!S && Math.abs(x - sx) < B.half + R.every * 0.6, end = x < 1 || x > L - 1;
    knots.push([x, end || nearBrook ? 0 : r2((rnd() - 0.5) * 2 * R.wiggle)]);
  }
  // (round D11) a road whose length is not a whole number of knots stopped short of its east end (the Saltreach's 14 m
  // before the tide gate): it runs on straight to the end (roadZ there was already the last knot's, nothing else moves)
  if (knots.at(-1)[0] < L - 1) knots.push([L, knots.at(-1)[1]]);
  // the bridge's straight run: a knot at each end of the deck, on the line
  const bA = sx - B.half, bB = sx + B.half;
  const pts = S ? [...knots.filter(([x]) => x < bA - 4 || x > bB + 4), [r2(bA - 3), 0], [r2(bA), 0], [r2(bB), 0], [r2(bB + 3), 0]].sort((a, b) => a[0] - b[0]) : knots;
  const roadZ = x => { for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, z0] = pts[i - 1], [x1, z1] = pts[i]; return z0 + (z1 - z0) * (x - x0) / Math.max(1e-6, x1 - x0); } return pts[pts.length - 1][1]; };
  const along = (share, side = 0, off = 0) => { const x = share * L, z = roadZ(x); const dz = roadZ(x + 1) - roadZ(x - 1), n = Math.hypot(2, dz); return [r2(x + side * off * -dz / n), r2(z + side * off * 2 / n)]; };
  // ---------------------------------------------------------------- the brook: north to south across the road
  const half = S ? S.width / 2 : 0, ph = (seed % 89) * 0.41;
  const spts = [];
  if (S) for (let z = S.z0; z <= S.z1 + 1e-6; z += S.every / 2) { const k = Math.min(1, Math.abs(z) / 14); spts.push([r2(sx + Math.sin(z / S.every + ph) * S.wiggle * k), r2(z)]); }
  const stream = S ? { ...S, x: sx, pts: spts } : null;
  // a barrow mound out in the fields (round D4): a grassy hump with its door on the side toward the road; round D5: a
  // cave (Rookwood) — a rocky hump with the Dungeon Kit's cave mouth on the road side
  const ENT = Fd.barrow ? { ...Fd.barrow, kind: 'barrow' } : Fd.cave ? { ...Fd.cave, kind: 'cave' } : null;
  const mound = ENT ? (() => {
    const Bw = ENT, c = along(Bw.at, Bw.side, Bw.off), rz = roadZ(c[0]);
    const u = [0, Math.sign(rz - c[1]) || 1], door = [r2(c[0] + u[0] * Bw.radius * 0.92), r2(c[1] + u[1] * Bw.radius * 0.92)];
    return { ...Bw, c, u, door, facing: r2(Math.atan2(-u[0], -u[1])), front: [r2(door[0] + u[0] * 2.6), r2(door[1] + u[1] * 2.6)] };
  })() : null;
  const moundAt = (x, z) => {
    if (!mound) return 0;
    const d = Math.hypot(x - mound.c[0], z - mound.c[1]); if (d >= mound.radius) return 0;
    const t = 1 - d / mound.radius, h = mound.height * t * t * (3 - 2 * t);
    const dd = Math.hypot(x - mound.door[0], z - mound.door[1]);      // the doorway stays level (the door piece stands on it)
    return h * Math.min(1, Math.max(0, (dd - 1.6) / 2.4));
  };
  const brookAt = (x, z) => {
    if (!S || Math.abs(x - sx) > half + S.wiggle + 4) return 0;
    const d = lineDist(spts, x, z);
    if (d >= half + 2.5) return 0;
    if (d <= half - 1) return -S.depth;
    const t = (half + 2.5 - d) / 3.5;
    return -S.depth * (t * t * (3 - 2 * t));
  };
  // pools of standing water off the road (round D9, the Duskwater's fens): Water Kit ponds in hollows, `ponds` in the data
  // ({ at, side, off, r, level?, depth?, wobble? } — side is given, so no random is drawn and older zones come out the same)
  const ponds = (Fd.ponds || []).map((q, i) => {
    const c = along(q.at, q.side, q.off), poly = wobblyRing({ x: c[0], z: c[1], r: q.r, wobble: q.wobble ?? 0.2, seed: seed + 31 * (i + 1), points: 40 }).map(([x, z]) => [r2(x), r2(z)]);
    return { c, r: q.r, poly, level: q.level ?? -0.3, depth: q.depth ?? 1.2, reach: q.r * (1 + (q.wobble ?? 0.2)) + 2, style: q.style || null };
  });
  const pondAt = (x, z) => {
    let g = 0;
    for (const q of ponds) {
      if (Math.abs(x - q.c[0]) > q.reach || Math.abs(z - q.c[1]) > q.reach) continue;
      const sd = polyDistance(q.poly, x, z);                // > 0 inside the shore
      g = Math.min(g, sd >= 0 ? Math.max(q.level - q.depth, q.level - 0.08 - sd * 0.32) : q.level + 0.1 - sd * 0.3);
    }
    return Math.min(0, g);
  };
  /** How far outside every pond's shore (negative inside one; Infinity with none near). */
  const pondGap = (x, z) => { let d = Infinity; for (const q of ponds) { if (Math.abs(x - q.c[0]) > q.reach + 20 || Math.abs(z - q.c[1]) > q.reach + 20) continue; d = Math.min(d, -polyDistance(q.poly, x, z)); } return d; };
  const groundAt = ponds.length ? (x, z) => brookAt(x, z) + moundAt(x, z) + pondAt(x, z) : (x, z) => brookAt(x, z) + moundAt(x, z);
  const wetBrook = S ? (x, z) => brookAt(x, z) < S.surface + 0.2 : () => false;
  const wet = ponds.length ? (x, z) => wetBrook(x, z) || pondGap(x, z) < 0.35 : wetBrook;
  // ---------------------------------------------------------------- the House Kit description
  const roadLine = { pts, width: R.width };
  const drives = [];
  // the road as drives, broken at the bridge (the deck is the bridge's own)
  const west = pts.filter(([x]) => x <= bA + 1e-6), east = pts.filter(([x]) => x >= bB - 1e-6);
  drives.push({ pts: west, width: R.width, surface: R.surface }, { pts: east, width: R.width, surface: R.surface });
  const fences = [], props = [], houses = [], farms = [];
  const roadsForFarm = [{ pts, width: R.width }];
  // the road sampled every metre: a hay store (or anything a farm places) never stands on it, nor in the brook
  const roadSamples = [];
  for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let k = 0; k <= n; k++) roadSamples.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
  const fieldBoxes = [];
  const clearOf = (at, yaw, w, d) => { const box = { at, w, d, yaw }; return !roadSamples.some(([x, z]) => inBox(box, x, z, R.width / 2 + 1)) && !spts.some(([x, z]) => inBox(box, x, z, half + 2.5)) && !fieldBoxes.some(f => inBox(f, at[0], at[1], Math.max(w, d) / 2 + 1)); };
  for (const [i, fm] of Fd.farms.entries()) {
    const [w, d] = fm.size, x = fm.at * L, z = roadZ(x), dz = roadZ(x + 1) - roadZ(x - 1), yaw = r2(Math.atan2(dz, 2));
    // out from the road until its fence (and the gate's bay) keeps 2.5 m clear of the road's edge all along (the road wiggles)
    let off = R.width / 2 + 5 + d / 2, at = along(fm.at, fm.side, off);
    for (let t = 0; t < 20 && roadSamples.some(([px, pz]) => inBox({ at, w, d, yaw }, px, pz, R.width / 2 + 2.5)); t++) { off += 1; at = along(fm.at, fm.side, off); }
    const field = { at, size: [w, d], yaw };
    fieldBoxes.push({ at, w, d, yaw });
    const Fp = planFarm(field, { roads: roadsForFarm, fence: 'wood', store: { kind: 'haystore' }, skip: (px, pz) => wet(px, pz), clear: clearOf }, STYLES);
    fences.push(...Fp.fences);
    if (Fp.gate) { props.push({ kind: 'farmgate', at: Fp.gate.at, facing: Fp.gate.facing }); if (Fp.track?.pts?.length > 1) drives.push({ pts: Fp.track.pts, width: Fp.track.width, surface: 'dirt' }); }
    if (Fp.store?.ok) houses.push({ ...Fp.store.spec, seed: seed + 41 * (i + 1) });
    farms.push({ ...field, crop: fm.crop, stage: fm.stage, gate: Fp.gate || null });
    void z;
  }
  for (const p of Fd.props) {
    if (p.unless && open[p.unless]) continue;                // the fallen trees, once the way on is cut through
    if (p.when && !open[p.when]) continue;                   // … and the cut logs stacked by the road instead
    const at = along(p.at, p.side || 0, p.off || 0); props.push({ kind: p.kind, at, facing: p.facing ?? 0, ...(p.look ? { look: p.look } : {}) });
  }
  if (mound?.kind === 'barrow') props.push({ kind: 'cellar-door', at: mound.door, facing: mound.facing, look: 'open' });
  // a camp by the road (round D5): tents and a fire (Dungeon Kit pieces on the House Kit atlas), the quest giver by the fire
  const camp = Fd.camp ? (() => {
    const C = Fd.camp, at = along(C.at, C.side, C.off), rz = roadZ(at[0]), toRoad = Math.atan2(0, rz - at[1]) || (rz > at[1] ? 0 : Math.PI);
    const tents = Array.from({ length: C.tents || 2 }, (_, i) => { const a = toRoad + Math.PI + (i - ((C.tents || 2) - 1) / 2) * 0.9; return { at: [r2(at[0] + Math.sin(a) * 4.6), r2(at[1] + Math.cos(a) * 4.6)], facing: r2(a + Math.PI) }; });
    const npcAt = [r2(at[0] + Math.sin(toRoad) * 2.2 + 1.2), r2(at[1] + Math.cos(toRoad) * 2.2)];
    return { ...C, at, fire: at, tents, facing: r2(toRoad), npc: { ...C.npc, x: npcAt[0], z: npcAt[1], face: r2(toRoad) } };
  })() : null;
  const wsAt = along(Fd.waystone.at, Fd.waystone.side, Fd.waystone.off);
  props.push({ kind: 'waystone', at: wsAt, facing: 0 });
  const desc = {
    seed, culture: 'vale-town', drives, fences, props, houses,
    bridges: S ? [{ a: [r2(bA), 0], b: [r2(bB), 0], kind: B.kind, width: B.width, y: B.y, base: -S.depth }] : [],
    bounds: Fd.bounds,
  };
  // a ruined keep where the road ends (round D5, the Broken Keep): House Kit describeCastle (style ruin), its colliders on the walk
  if (Fd.keep) { const kz = roadZ(L); desc.castles = [{ style: Fd.keep.style || 'ruin', seed: Fd.keep.seed ?? seed, ...(Fd.keep.track ? { track: Fd.keep.track } : {}), ...(Fd.keep.stone ? { stone: Fd.keep.stone } : {}), keep: { at: [r2(L + Fd.keep.off), r2(kz)], scale: Fd.keep.scale ?? 1, knobs: { storeys: Fd.keep.storeys ?? 2 } }, roads: [{ pts: [[r2(L - 30), r2(roadZ(L - 30))], [r2(L), r2(kz)]], width: R.width }] }]; }
  let layout = describeLayout(desc, STYLES, { groundAt, bounds: Fd.bounds });
  const walls = desc.castles ? describeWalls(desc, layout, STYLES, { groundAt }) : [];
  // the keep's way down: a cellar door in the bailey, `door` metres out from the keep's stair toward the gate (from
  // above a hero at the keep's own raised door would stand under the keep); laid out again with the door in it
  const K0 = walls[0]?.keep;
  const keepDoor = K0 ? (() => {
    const foot = K0.stairs?.[0]?.pts?.[0] ? [K0.stairs[0].pts[0][0], K0.stairs[0].pts[0][2]] : K0.door.at, gate = walls[0].gates?.[0]?.centre || K0.approach?.to || [L, roadZ(L)];
    const ux = gate[0] - foot[0], uz = gate[1] - foot[1], n = Math.hypot(ux, uz) || 1, d = Math.min(Fd.keep.door ?? 9, n * 0.6);
    const at = [r2(foot[0] + ux / n * d), r2(foot[1] + uz / n * d)], facing = r2(Math.atan2(-ux / n, -uz / n));
    return { at, facing, u: [ux / n, uz / n], front: [r2(at[0] + ux / n * 2.6), r2(at[1] + uz / n * 2.6)] };
  })() : null;
  if (keepDoor) { desc.props.push({ kind: 'cellar-door', at: keepDoor.at, facing: keepDoor.facing, look: 'open' }); layout = describeLayout(desc, STYLES, { groundAt, bounds: Fd.bounds }); }
  for (const w of walls) layout.boxes.push(...w.boxes);
  if (camp) {
    for (const t of camp.tents) layout.boxes.push({ kind: 'tent', at: t.at, w: 3.1, d: 2.6, yaw: t.facing, y0: 0, y1: 2.3 });
    layout.boxes.push({ kind: 'campfire', at: camp.fire, w: 1.7, d: 1.7, yaw: 0, y0: 0, y1: 0.5 });
  }
  const castle = walls[0] || null;
  const keep = castle?.keep && keepDoor ? { ...castle.keep, name: Fd.keep.name, cellar: keepDoor.at, foot: keepDoor.at, front: keepDoor.front, gates: castle.gates } : null;
  // ---------------------------------------------------------------- crops in rows inside each field
  const crops = [];
  const [sp0, sp1] = Fd.cropSpacing;
  for (const f of farms) {
    const [w, d] = f.size;
    for (let lz = -d / 2 + 1.2; lz <= d / 2 - 1.2; lz += sp1) for (let lx = -w / 2 + 1.2; lx <= w / 2 - 1.2; lx += sp0) {
      const [x, z] = toWorld(f.at, f.yaw, lx + (rnd() - 0.5) * 0.25, lz + (rnd() - 0.5) * 0.2);
      if (wet(x, z)) continue;
      crops.push({ crop: f.crop, stage: f.stage, x: r2(x), z: r2(z), rot: r2(rnd() * Math.PI * 2), scale: r2(0.9 + rnd() * 0.2) });
    }
  }
  const inFarm = (x, z, g) => farms.some(f => inBox({ at: f.at, w: f.size[0], d: f.size[1], yaw: f.yaw }, x, z, g));
  // ---------------------------------------------------------------- the meadow and the wood belt (Biome Kit, Tree Kit)
  const M = Fd.meadow;
  const tracks = drives.map(d => ({ pts: d.pts, w: d.width }));
  const keepOff = (x, z) => {
    if (lineDist(spts, x, z) < half + M.clearStream) return true;
    for (const r of tracks) if (lineDist(r.pts, x, z) < r.w / 2 + M.clearRoad) return true;
    if (inFarm(x, z, M.clearFarm)) return true;
    for (const b of layout.boxes) if (inBox(b, x, z, 1.2)) return true;
    if (Math.hypot(x - wsAt[0], z - wsAt[1]) < 4) return true;
    if (ponds.length && pondGap(x, z) < 2.5) return true;     // (trees and rocks off the ponds and their shore)
    if (mound && Math.hypot(x - mound.c[0], z - mound.c[1]) < mound.radius + 2.5) return true;
    if (camp && Math.hypot(x - camp.at[0], z - camp.at[1]) < 8.5) return true;
    if (keep?.bailey && (insidePoly(keep.bailey, x, z) || Math.hypot(x - keep.at[0], z - keep.at[1]) < keep.radius + 4)) return true;
    return false;
  };
  const [bx0, bz0, bx1, bz1] = Fd.bounds, size = Math.max(bx1 - bx0, bz1 - bz0), center = [(bx0 + bx1) / 2, (bz0 + bz1) / 2];
  const biome = planBiome(Fd.biome, { size, seed: seed * 7 + 5, center, groundAt, avoid: keepOff, density: M.density, keep: (x, z) => z >= bz0 && z <= bz1 });
  const W0 = Fd.wood;
  const wood = planBiome(Fd.woodBiome, { size, seed: seed * 13 + 9, center, groundAt, density: W0.density, avoid: keepOff, keep: (x, z) => Math.abs(z - roadZ(Math.max(0, Math.min(L, x)))) > W0.from && z >= bz0 && z <= bz1 });
  // the cave's boulders (round D5): mossy boulders heaped on the hump's back half, the mouth's side left open
  if (mound?.kind === 'cave') {
    const n = mound.stones || 9, a0 = Math.atan2(mound.u[1], mound.u[0]);
    for (let i = 0; i < n; i++) {
      const a = a0 + Math.PI * 0.45 + (i / (n - 1)) * Math.PI * 1.1, rr = mound.radius * (0.35 + 0.5 * rnd());
      const x = r2(mound.c[0] - Math.cos(a) * rr * -1), z = r2(mound.c[1] - Math.sin(a) * rr * -1), size = r2(2.4 + rnd() * 2.2);
      biome.rocks.push({ kind: mound.rock || 'mossy_boulder', x, z, y: groundAt(x, z) - 0.4, rot: r2(rnd() * Math.PI * 2), size, scale: r2(size / 2), look: i % 3, normal: [0, 1, 0], tone: mound.tone || '#7d7a6c', b: Fd.biome, solid: true, stone: 'granite', moss: mound.moss ?? 0.55, snow: 0 });   // (round D7: the pass's mine mouth in bare grey rock: cave.rock / tone / moss)
    }
    biome.colliders.push({ x: mound.c[0], z: mound.c[1], r: r2(mound.radius * 0.72), h: mound.height, kind: 'mound', of: 'mound' });
  }
  // the barrow's ring of standing stones (Biome Kit standing_stone), the door's side left open
  if (mound?.kind === 'barrow') {
    const n = mound.stones || 7, R0 = mound.radius + 1.2, a0 = Math.atan2(mound.u[1], mound.u[0]);
    for (let i = 0; i < n; i++) {
      const a = a0 + Math.PI / n + (i / n) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - a0), Math.cos(a - a0))) < 0.45) continue;     // not in front of the door
      const x = r2(mound.c[0] + Math.cos(a) * R0), z = r2(mound.c[1] + Math.sin(a) * R0), size = r2(2.6 + rnd() * 1.4);
      biome.rocks.push({ kind: 'standing_stone', x, z, y: groundAt(x, z) - 0.05, rot: r2(rnd() * Math.PI * 2), size, scale: r2(size / 3.5), look: i % 3, normal: [0, 1, 0], tone: '#8e8a82', b: Fd.biome, solid: true, stone: 'granite', moss: 0.35, snow: 0 });
      biome.colliders.push({ x, z, r: 0.7, h: size, kind: 'standing_stone', of: 'standing_stone' });
    }
    biome.colliders.push({ x: mound.c[0], z: mound.c[1], r: r2(mound.radius * 0.72), h: mound.height, kind: 'mound', of: 'mound' });
  }
  // the wood is trees only (its own ground, cover and rocks would double the meadow's)
  const woodTrees = { ...wood, shrubs: [], deadwood: wood.deadwood.filter(t => t.state !== 'fallen' && t.state !== 'log'), piles: [], rocks: W0.rocks ? wood.rocks : [], props: [], colliders: W0.rocks ? wood.colliders : wood.colliders.filter(c => !wood.rocks.some(r => r.x === c.x && r.z === c.z)) };
  // round D10: `scatter.<kind>` reshapes one Biome Kit scatter kind for this zone — `keep` a share of them (by their own
  // place, no random drawn: the rest of the zone plans exactly as before), `size` a [min, max] scale, `tone`, `clear`
  // metres of ground cover kept off round each (so a puddle is open water, not a dark slab with grass through it)
  const cleared = [];
  for (const [kind, o] of Object.entries(Fd.scatter || {})) {
    biome.props = biome.props.filter(p => {
      if (p.kind !== kind) return true;
      const h = Math.abs(Math.sin(p.x * 12.9898 + p.z * 78.233) * 43758.5453) % 1;
      // (round D15) `bands`: by metres from the nearest road or track — [{ within, keep, size }], the last one has no `within`
      // (the Reedwater's reeds stood as tall as the hero right beside the causeway)
      if (o.bands) {
        const dRoad = tracks.reduce((m, r) => Math.min(m, lineDist(r.pts, p.x, p.z) - r.w / 2), 1e9);
        const band = o.bands.find(b => b.within == null || dRoad < b.within);
        if (!band || h >= (band.keep ?? 1)) return false;
        if (band.size) { const s = r2(band.size[0] + (band.size[1] - band.size[0]) * ((h * 7.31) % 1)); p.size = p.scale = s; }
        return true;
      }
      if (h >= (o.keep ?? 1)) return false;
      if (o.size) { const s = r2(o.size[0] + (o.size[1] - o.size[0]) * ((h * 7.31) % 1)); p.size = p.scale = s; }
      if (o.tone) p.tone = o.tone;
      if (o.clear) cleared.push([p.x, p.z, (o.reach ?? 1.15) * p.scale + o.clear]);
      return true;
    });
  }
  // (ground cover grows in 1 m cells and spreads a little: a metre more off every road and track)
  const bare = (x, z) => wet(x, z) || cleared.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r) || tracks.some(r => lineDist(r.pts, x, z) < r.w / 2 + 1.2) || inFarm(x, z, 0.6) || layout.boxes.some(b => /^(house|waystone|bridge|haystack|fallen|cellar)/.test(b.kind || '') && inBox(b, x, z, 0.3));
  // ---------------------------------------------------------------- arrivals, ends
  const A = Fd.arrive;
  const arrive = {
    town: { at: along(A.town.at), facing: A.town.facing, why: A.town.why },
    waystone: { at: [r2(wsAt[0]), r2(wsAt[1] - Math.sign(wsAt[1] - roadZ(wsAt[0]) || 1) * 2.6)], facing: A.waystone.facing, why: A.waystone.why },
    ...(A.east ? { east: { at: along(A.east.at), facing: A.east.facing, why: A.east.why } } : {}),
    ...(mound ? { barrow: { at: mound.front, facing: r2(Math.atan2(mound.u[0], mound.u[1])), why: Fd.name } } : {}),
    ...(keep ? { barrow: { at: keep.front, facing: r2(Math.atan2(keep.front[0] - keep.foot[0], keep.front[1] - keep.foot[1])), why: Fd.name } } : {}),
  };
  const ends = Object.fromEntries(Object.entries(Fd.ends).map(([k, e]) => [k, { ...e, at: along(e.at, e.side || 0, e.off || 0) }]));   // (round D9: an end may stand off the road: the Broken Keep's road east)
  // ---------------------------------------------------------------- the packs
  const packs = planPacks(Fd, D, { along, rnd, roadZ, L, avoid: (x, z, g = 0.6) => wet(x, z) || (ponds.length > 0 && pondGap(x, z) < g + 1) || lineDist(spts, x, z) < half + g || inFarm(x, z, g) || layout.boxes.some(b => inBox(b, x, z, 0.8)) || (!!mound && Math.hypot(x - mound.c[0], z - mound.c[1]) < mound.radius + 3 + g) || (!!camp && Math.hypot(x - camp.at[0], z - camp.at[1]) < 14 + g) || (!!keep && Math.hypot(x - keep.at[0], z - keep.at[1]) < keep.radius + 1 + g) });
  return {
    id, name: Fd.name, zone: Fd.zone, seed, desc, layout, groundAt, wet, bare, stream, road: roadLine, roadZ, drives, farms, crops, biome, wood: woodTrees,
    packs, arrive, ends, ponds, waystone: { at: wsAt }, bounds: Fd.bounds, walkBounds: Fd.walkBounds, length: L, mound, camp, keep, castle, air: Fd.air || null, cover: Fd.cover || null, pondLook: Fd.pondLook || null,
  };
}

/** The packs along the road: where (share, side, offset), what (a group from the band), levels by the share, elites late. */
export function planPacks(Fd, D, { along, rnd, roadZ, L, avoid = () => false }) {
  const Pk = Fd.packs, out = [];
  const lastElite = Pk.at.filter(s => s >= Pk.eliteFrom).pop();
  Pk.at.forEach((share, i) => {
    const band = Pk.bands.find(b => share <= b.to) || Pk.bands[Pk.bands.length - 1];
    const group = band.groups[Math.floor(rnd() * band.groups.length)];
    const side = rnd() < 0.5 ? -1 : 1, off = Pk.off[0] + rnd() * (Pk.off[1] - Pk.off[0]);
    let home = along(share, side, off);
    const clear = Pk.spread + 1.2;                           // the whole pack off the fields (fenced), the brook and every building
    for (let t = 0; t < 12 && avoid(home[0], home[1], clear); t++) home = along(share + (t + 1) * 0.012 * (t % 2 ? -1 : 1), t >= 6 ? -side : side, off * (0.55 + 0.08 * (t % 6)));
    const level = levelAt(D, Fd.zone, share);
    const members = [];
    for (const [monster, lo, hi] of group) {
      const n = lo + Math.floor(rnd() * (hi - lo + 1));
      for (let k = 0; k < n; k++) {
        const a = rnd() * Math.PI * 2, r = Pk.spread * (0.35 + rnd() * 0.65);
        const at = [r2(home[0] + Math.cos(a) * r), r2(home[1] + Math.sin(a) * r)];
        members.push({ monster, at: avoid(at[0], at[1]) ? [r2(home[0]), r2(home[1])] : at, level });
      }
    }
    if (share >= Pk.eliteFrom && members.length) {
      // the first member leads: an elite (champion rank); the last elite pack's leader has a name
      members[0].rank = 'rare';
      if (share === lastElite) { const N = Pk.named.names; members[0].name = N[Math.floor(rnd() * N.length)]; }
    }
    // (round D10, tests/act2-pack-sim.mjs) a zone's own weight on its packs' health and damage (spawns.js planSpawns)
    out.push({ id: `${Fd.zone}-pack${i + 1}`, kind: 'pack', share, home: [r2(home[0]), r2(home[1])], members, ...(Pk.weight ? { weight: Pk.weight } : {}) });
  });
  void roadZ; void L;
  return out;
}

/** A JSON-safe fingerprint of a plan (tests: same seed → same fields, another seed → another). */
export function fieldsPrint(F) {
  return JSON.stringify({ road: F.road.pts, farms: F.farms.map(f => [f.at, f.yaw]), packs: F.packs.map(p => [p.home, p.members.map(m => [m.monster, m.at, m.level, m.rank || ''])]), trees: F.biome.trees.length + F.wood.trees.length, crops: F.crops.length });
}
