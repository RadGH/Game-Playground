// Cairnhollow — rooms: painting, quality, what they lack, furnishing (pure, PLAN G6).
//   roomQuality(S, room) → { score, tier, parts: [[label, points]] }
//   roomLacks(S, room) → [{ kind, name, have, want }]
//   furnishPlan(S, room) → [{ kind, cell }]       (build orders the Furnish button adds)
//   lightAt(S, cell) → 0..1                        (torches, braziers, the hearth, lava glow, daylight on the surface)
import { W, D, H, FL, F, GROUND, xOf, yOf, zOf, idx } from './consts.js';
import { CARD } from './world.js';

export function roomItems(S, room) { const out = []; for (const c of room.cells) { const id = S.itemAt.get(c); if (id) { const it = S.items.get(id); if (it) out.push(it); } } return out; }

export function lightAt(S, cell) {
  const x = xOf(cell), y = yOf(cell), z = zOf(cell);
  if (y >= GROUND && S.g.top && S.g.top[z * W + x] < y) return 1;          // open sky
  let best = 0;
  for (const it of S.lights) {
    const dx = xOf(it.cell) - x, dz = zOf(it.cell) - z;
    if (yOf(it.cell) !== y) continue;
    const r = it.r, d = Math.hypot(dx, dz);
    if (d <= r) best = Math.max(best, 1 - d / (r + 1));
  }
  return best;
}

export function roomQuality(S, room) {
  const K = S.data.rooms.kinds[room.kind] || {};
  const parts = [];
  const area = room.cells.length;
  parts.push(['Size', Math.min(24, Math.round(area * (room.kind === 'bedroom' || room.kind === 'inn' ? 3 : 1.2)))]);
  let furn = 0; for (const it of roomItems(S, room)) if (it.built) furn += S.data.furniture.items[it.kind]?.value || 0;
  if (furn) parts.push(['Furniture', furn]);
  let lit = 0; for (const c of room.cells) lit += lightAt(S, c);
  const light = Math.round((lit / Math.max(1, area)) * 12);
  parts.push(['Light', light - 4]);
  let wet = 0, ash = 0; for (const c of room.cells) { if (S.g.fkind[c] === F.WATER && S.g.fluid[c]) wet++; if (S.g.flags[c] & FL.ASH) ash++; }
  if (wet) parts.push(['Water on the floor', -Math.min(20, wet * 4)]);
  if (ash) parts.push(['Ash and soot', -Math.min(10, ash * 2)]);
  if (room.kind === 'bedroom' && room.cells.length > 0) {
    const shared = S.people.filter(p => p.bed && S.items.get(p.bed)?.room === room.id).length;
    if (shared > 2) parts.push(['Too many sleep here', -8]);
  }
  // a room dug from stone that sparkles (gems, gold or ore in its walls) is admired
  let rich = 0; for (const c of room.cells) for (const [dx, dz] of CARD) { const x = xOf(c) + dx, z = zOf(c) + dz; if (x < 0 || z < 0 || x >= W || z >= D) continue; const m = S.g.mat[idx(x, yOf(c), z)]; if (m >= 5 && m <= 10) rich++; }
  if (rich) parts.push(['Bright stone in the walls', Math.min(8, rich)]);
  const score = Math.max(0, parts.reduce((a, [, v]) => a + v, 0));
  const tiers = S.data.rooms.quality;
  let tier = tiers[0][1]; for (const [min, name] of tiers) if (score >= min) tier = name;
  return { score, tier, parts };
}

const want = (rule, area) => rule[1] || Math.max(1, Math.floor(area / rule[2]));

export function roomLacks(S, room) {
  const K = S.data.rooms.kinds[room.kind]; if (!K) return [];
  const items = roomItems(S, room).filter(it => it.built);
  const out = [];
  if (room.cells.length < K.min) out.push({ kind: 'size', name: `At least ${K.min} tiles`, have: room.cells.length, want: K.min });
  if (K.sky && room.cells.some(c => !(S.g.top && S.g.top[zOf(c) * W + xOf(c)] < yOf(c)))) out.push({ kind: 'sky', name: 'Open sky over every tile', have: 0, want: 1 });
  for (const rule of K.needs) {
    const have = items.filter(it => it.kind === rule[0] || S.data.furniture.items[it.kind]?.counts === rule[0]).length, need = want(rule, room.cells.length);
    if (have < need) out.push({ kind: rule[0], name: S.data.furniture.items[rule[0]]?.name || rule[0], have, want: need });
  }
  return out;
}
export const roomWorks = (S, room) => roomLacks(S, room).length === 0;

/** Where the Furnish button puts things: beds and racks against walls, tables in the open, lights on the walls. */
export function furnishPlan(S, room) {
  const K = S.data.rooms.kinds[room.kind]; if (!K) return [];
  const free = room.cells.filter(c => !S.itemAt.has(c) && !(S.g.flags[c] & FL.STAIRS));
  const byWall = c => { let n = 0; for (const [dx, dz] of CARD) { const x = xOf(c) + dx, z = zOf(c) + dz; if (x < 0 || z < 0 || x >= W || z >= D || S.g.mat[idx(x, yOf(c), z)]) n++; } return n; };
  const cx = room.cells.reduce((a, c) => a + xOf(c), 0) / room.cells.length, cz = room.cells.reduce((a, c) => a + zOf(c), 0) / room.cells.length;
  const centre = c => Math.hypot(xOf(c) - cx, zOf(c) - cz);
  const have = roomItems(S, room);
  const out = [];
  const used = new Set();
  // keep a lane: never fill more than two thirds of the room
  const cap = Math.max(1, Math.floor(room.cells.length * 0.66)) - have.length;
  for (const rule of K.furnish) {
    const kind = rule[0];
    let n = want(rule, room.cells.length) - have.filter(it => it.kind === kind).length;
    const wallish = ['bed', 'chest', 'crates', 'barrels', 'barrel', 'workbench', 'bookshelf', 'altar', 'weapon-rack', 'armor-stand', 'hearth', 'torch', 'banner', 'statue', 'sacks', 'lectern', 'brazier', 'candles', 'throne'].includes(kind);
    const order = free.filter(c => !used.has(c)).sort((a, b) => wallish ? (byWall(b) - byWall(a)) || (centre(b) - centre(a)) : (centre(a) - centre(b)));
    for (const c of order) {
      if (n <= 0 || out.length >= cap) break;
      if (kind === 'rug' && order.length > 1 && byWall(c) > 1) continue;
      used.add(c); out.push({ kind, cell: c }); n--;
    }
  }
  return out;
}

/** Room kinds this cell's floor allows: farms need soil, or grass on the surface. */
export function canFarm(S, c) {
  const y = yOf(c); if (y <= 0) return false;
  const below = S.g.mat[c - W * D], sky = S.g.top && y > S.g.top[zOf(c) * W + xOf(c)];
  // under the mountain the cave caps grow on any floor; under the sky, grain needs soil or grass
  return !sky || below === 1 || below === 2 || !!(S.g.flags[c] & FL.GRASS);
}
export const _H = H;
