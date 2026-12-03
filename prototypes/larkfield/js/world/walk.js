// Larkfield — walking and driving collision (PLAN §5.2 "Collision"): ONE pure module for the sim and the client's
// prediction (lessons rule 22: what is drawn and what is measured come from one source — the baked tiles, the House Kit
// boxes in towns.json, the Biome Kit colliders in scatter/, the state layer's site pieces).
//
//   const W = createWalk({ terrain, towns, scatterOf, state })
//     terrain   js/world/terrain.js; towns = data/world/towns.json; scatterOf(tx, tz) → a scatter tile's JSON | null;
//     state     js/world/state-layer.js (barriers, the bridge, locked areas); interiors = planned interiors (walked inside)
//     extra     { boxes, circles } more colliders (js/world/dressing.js: the farm dressing the renderer draws)
//   W.groundY(x, z)            the ground you stand on: an open bridge's deck or a pier (map.json piers), else the terrain
//   W.blockedAt(x, z, r)       why a body of radius r cannot stand here: 'edge' | 'water' | 'locked' | 'thing' | null
//   W.fits(x, z, r)            !blockedAt
//   W.move(p, dx, dz, opts)    → { x, z, y, wade, blocked }  one step with sliding along walls; opts.r (0.35 a person,
//                              ~1.0 a car), opts.step (0.6 m: the most the ground may rise or fall per metre)
//   W.wadeAt(x, z)             in water shallower than 0.5 m (walk at half speed — the sim applies the speed)
// Steps steeper than 0.6 m per metre are walls (cliffs, the plateau's scarp, a cutting's sides). Deep water is a wall
// (no swimming; boats are vehicles). Colliders: circles for trees / rocks / props, boxes for buildings, fences, posts,
// site pieces. A static 8 m spatial hash per tile.
import { WADE_DEPTH } from './terrain.js';

export const PERSON_R = 0.35, STEP_PER_M = 0.6;
const H8 = 8;

export function createWalk({ terrain, towns, scatterOf = () => null, state = null, interiors = [], extra = null }) {
  const B = terrain.bounds, TILE = terrain.tileSize;
  // ---- static colliders, hashed in 8 m cells: circles [x, z, r] and boxes { at, w, d, yaw }
  const hash = new Map(), seenTile = new Set();
  const put = (x0, z0, x1, z1, c) => { for (let gx = Math.floor(x0 / H8); gx <= Math.floor(x1 / H8); gx++) for (let gz = Math.floor(z0 / H8); gz <= Math.floor(z1 / H8); gz++) { const k = gx + ',' + gz; if (!hash.has(k)) hash.set(k, []); hash.get(k).push(c); } };
  const addBox = b => { const e = Math.hypot(b.w, b.d) / 2; const c = { box: true, at: b.at, w: b.w, d: b.d, cs: Math.cos(b.yaw || 0), sn: Math.sin(b.yaw || 0), kind: b.kind }; put(b.at[0] - e, b.at[1] - e, b.at[0] + e, b.at[1] + e, c); };
  // a furnished building (js/world/interior.js) is walked inside: its solid house box gives way to its walls + furniture
  const opened = b => b.kind === 'house' && interiors.some(I => Math.hypot(I.at[0] - b.at[0], I.at[1] - b.at[1]) < 0.01);
  for (const [id, t] of Object.entries(towns)) if (!id.startsWith('_') && t.boxes) for (const b of t.boxes) if (!opened(b)) addBox(b);
  for (const I of interiors) for (const b of [...I.walls, ...I.furniture]) addBox(b);
  // extra colliders (js/world/dressing.js: the farm dressing's fences, props, trees and bushes)
  for (const b of extra?.boxes || []) addBox(b);
  for (const [x, z, r] of extra?.circles || []) put(x - r, z - r, x + r, z + r, { x, z, r });
  function loadTile(tx, tz) {
    const k = tx + ',' + tz; if (seenTile.has(k)) return; seenTile.add(k);
    const sc = scatterOf(tx, tz); if (!sc) return;
    for (const [x, z, r] of sc.colliders) put(x - r, z - r, x + r, z + r, { x, z, r });
  }
  // ---- the state layer's blockers (re-read when it changes)
  let stateVer = -1, siteHash = new Map();
  function sites() {
    if (!state || state.version === stateVer) return siteHash;
    stateVer = state.version; siteHash = new Map();
    for (const b of state.blockers()) { const e = Math.hypot(b.w, b.d) / 2, c = { box: true, at: b.at, w: b.w, d: b.d, cs: Math.cos(b.yaw || 0), sn: Math.sin(b.yaw || 0), kind: b.kind };
      for (let gx = Math.floor((b.at[0] - e) / H8); gx <= Math.floor((b.at[0] + e) / H8); gx++) for (let gz = Math.floor((b.at[1] - e) / H8); gz <= Math.floor((b.at[1] + e) / H8); gz++) { const k = gx + ',' + gz; if (!siteHash.has(k)) siteHash.set(k, []); siteHash.get(k).push(c); } }
    return siteHash;
  }
  const hitOne = (c, x, z, r) => {
    if (!c.box) return Math.hypot(x - c.x, z - c.z) < c.r + r;
    const dx = x - c.at[0], dz = z - c.at[1], lx = dx * c.cs - dz * c.sn, lz = dx * c.sn + dz * c.cs;
    const qx = Math.max(0, Math.abs(lx) - c.w / 2), qz = Math.max(0, Math.abs(lz) - c.d / 2);
    return Math.hypot(qx, qz) < r;
  };
  function thingAt(x, z, r) {
    for (let gx = Math.floor((x - r) / H8); gx <= Math.floor((x + r) / H8); gx++) for (let gz = Math.floor((z - r) / H8); gz <= Math.floor((z + r) / H8); gz++) {
      loadTile(Math.floor(gx * H8 / TILE), Math.floor(gz * H8 / TILE));
      const k = gx + ',' + gz;
      for (const c of hash.get(k) || []) if (hitOne(c, x, z, r)) return c;
      for (const c of sites().get(k) || []) if (hitOne(c, x, z, r)) return c;
    }
    return null;
  }
  // ---- bridge decks: the rectangle between the deck's ends (never rounded caps: lessons rule 22a)
  const deckOf = (id, [a, b], width, pier = false) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); return { id, a, b, L, ux: dx / L, uz: dz / L, half: width / 2, pier }; };
  // bridges (open when their project is done) and piers (round 3: always open, walked out over deep water)
  const decks = [...(terrain.map.crossings || []).map(c => deckOf(c.id, c.deck, c.bridge.width)), ...(terrain.map.piers || []).map(p => deckOf(p.id, p.deck, p.width, true))];
  function deckAt(x, z) {
    for (const d of decks) {
      const ox = x - d.a[0], oz = z - d.a[1], u = ox * d.ux + oz * d.uz, v = -ox * d.uz + oz * d.ux;
      if (u >= 0 && u <= d.L && Math.abs(v) <= d.half) return { deck: d, y: d.a[2] + (d.b[2] - d.a[2]) * u / d.L, edge: Math.abs(v) > d.half - 0.25 };
    }
    return null;
  }
  const deckOpen = d => d.pier || !state || state.deckOpen(d.id);
  function groundY(x, z) {
    const g = terrain.heightAt(x, z), dk = deckAt(x, z);
    if (dk && deckOpen(dk.deck) && dk.y >= g - 0.05) return dk.y;       // where the ground is higher than the deck, the ground is walked
    return g;
  }
  function blockedAt(x, z, r = PERSON_R) {
    if (x - r < B.minX || x + r > B.maxX || z - r < B.minZ || z + r > B.maxZ) return 'edge';
    const dk = deckAt(x, z);
    if (dk && deckOpen(dk.deck)) { if (dk.edge) return 'thing'; }      // the parapet / rail
    else { const w = terrain.waterAt(x, z); if (w && w.depth >= WADE_DEPTH) return 'water'; }
    if (state && state.lockedAt(x, z)) return 'locked';
    if (thingAt(x, z, r)) return 'thing';
    return null;
  }
  const wadeAt = (x, z) => { if (deckAt(x, z) && deckOpen(deckAt(x, z).deck)) return false; const w = terrain.waterAt(x, z); return !!w && w.depth < WADE_DEPTH; };
  /** can a body step from (x0, z0) to (x1, z1)? (the ground may not rise or fall more than `step` m per metre, sampled every 0.5 m) */
  function stepOk(x0, z0, x1, z1, step) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 0.5));
    let py = groundY(x0, z0);
    for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n, y = groundY(x, z); if (Math.abs(y - py) > step * Math.max(0.5, L / n) + 0.02) return false; py = y; }
    // and the ground just ahead (a cliff edge seen 1 m on)
    if (L > 1e-6) { const ax = x1 + (x1 - x0) / L * 0.5, az = z1 + (z1 - z0) / L * 0.5; if (Math.abs(groundY(ax, az) - groundY(x1, z1)) > step * 0.5 + 0.02) return false; }
    return true;
  }
  function move(p, dx, dz, { r = PERSON_R, step = STEP_PER_M } = {}) {
    const ok = (x, z) => !blockedAt(x, z, r) && stepOk(p.x, p.z, x, z, step);
    let x = p.x + dx, z = p.z + dz, blocked = false;
    if (!ok(x, z)) {
      blocked = true;
      if (ok(p.x + dx, p.z)) { x = p.x + dx; z = p.z; }               // slide along x
      else if (ok(p.x, p.z + dz)) { x = p.x; z = p.z + dz; }          // slide along z
      else { x = p.x; z = p.z; }
    }
    return { x, z, y: groundY(x, z), wade: wadeAt(x, z), blocked };
  }
  return { groundY, blockedAt, fits: (x, z, r) => !blockedAt(x, z, r), move, stepOk, wadeAt, deckAt, thingAt };
}
