// Oathwild — the townsfolk's days on the Schedule Kit (K5, 2026-12-04; shared/schedule.js, schedulekit/README.md).
// Pure (no DOM, no three.js): the browser (js/client/play/villagers.js draws them) and the tests call it with the same
// town plan, so every player sees the same person in the same place from the world clock — the server sends nothing,
// as before (villagers were already clock-driven; they are still never units, never talk targets, never tapped).
//
//   const { town, roster } = planTownsfolk(P, 'larkford', PRESETS, TOWNS)   P = planTowns(…), PRESETS = housekit
//                                                                            data/settlements.json, TOWNS = data/towns.json
//   const { day, minute } = townClock(seconds)                              the world clock → the townsfolk's clock
//
// What changed for players: each villager now lives a day instead of walking one loop for ever — out of their own front
// door in the morning, errands at the shops, the market (on market days), chats on the square, a meal at the inn,
// worship at the chapel on Sundays, home in the evening; rain sends them indoors. Oathwild has no night yet, so their
// day runs 07:00–21:00 and starts again (everyone is home at the turn, so nobody jumps on screen).
import { createTown, townFromSettlement, makeRoster } from '../../../../shared/schedule.js';
import DATA from '../../../../shared/schedule-data.js';
import { settlementFromBuild } from '../../../../housekit/js/settlement.js';
import { graphPath } from './town.js';

export const TOWNSFOLK_RATE = 0.25;                 // game minutes a real second: a 56-minute waking day (a 100 m walk ≈ 20 game minutes, so they linger where they go)
export const DAY_FROM = 7 * 60, DAY_TO = 21 * 60;
/** World clock (seconds) → { day, minute } on the townsfolk's 07:00–21:00 day. */
export function townClock(seconds) {
  const g = seconds * TOWNSFOLK_RATE, len = DAY_TO - DAY_FROM, day = Math.floor(g / len);
  return { day, minute: DAY_FROM + (g - day * len) };
}

// Oathwild's townsfolk: the kit's data with days that end at home by 20:45 (the day turns at 21:00)
export const OATHWILD_SCHEDULE = {
  ...DATA,
  dayStart: '05:00',
  jitter: 8,
  roles: {
    ...DATA.roles,
    villager: {
      label: 'Villager',
      days: {
        default: [['07:00', 'morning'], ['07:40', 'errand'], ['09:00', 'market'], ['10:30', 'socialise'], ['12:00', 'eat'], ['13:15', 'home'], ['14:15', 'shop'], ['15:45', 'stroll'], ['17:15', 'socialise'], ['18:30', 'supper'], ['19:45', 'stroll'], ['20:30', 'home', { ontime: true }]],
        sat: [['07:00', 'morning'], ['08:00', 'market'], ['10:00', 'shop'], ['11:30', 'socialise'], ['12:30', 'eat'], ['14:00', 'stroll'], ['15:30', 'socialise'], ['17:30', 'supper'], ['19:00', 'socialise'], ['20:30', 'home', { ontime: true }]],
        sun: [['07:00', 'morning'], ['08:30', 'pray'], ['10:00', 'socialise'], ['12:00', 'eat'], ['13:30', 'stroll'], ['15:00', 'read'], ['16:30', 'socialise'], ['18:00', 'supper'], ['19:30', 'stroll'], ['20:30', 'home', { ontime: true }]],
      },
    },
    elder: { label: 'Elder', days: { default: [['07:00', 'morning'], ['08:30', 'read'], ['10:00', 'market'], ['11:30', 'socialise'], ['12:30', 'eat'], ['14:00', 'home'], ['15:30', 'socialise'], ['17:00', 'read'], ['18:00', 'supper'], ['19:30', 'home', { ontime: true }]], sun: [['07:00', 'morning'], ['08:15', 'pray'], ['10:30', 'socialise'], ['12:30', 'eat'], ['14:00', 'home'], ['16:00', 'read'], ['18:00', 'supper'], ['19:30', 'home', { ontime: true }]] } },
    child: { label: 'Child', days: { default: [['07:00', 'morning'], ['08:00', 'play'], ['10:00', 'errand'], ['11:00', 'play'], ['12:15', 'eat'], ['13:00', 'home'], ['14:30', 'play'], ['17:30', 'home'], ['18:00', 'supper'], ['19:00', 'play'], ['20:00', 'home', { ontime: true }]], sun: [['07:00', 'morning'], ['08:30', 'pray'], ['10:00', 'play'], ['12:30', 'eat'], ['14:00', 'play'], ['17:00', 'home'], ['18:00', 'supper'], ['19:00', 'play'], ['20:00', 'home', { ontime: true }]] } },
  },
  residents: [['villager', 6], ['elder', 2], ['child', 2]],
  // the seasons move evenings: with the day turning at 21:00 they only move mornings here
  seasons: { spring: {}, summer: {}, autumn: {}, winter: { swap: { read: 'home', play: 'home' } } },
  traits: {},
};
// the clips Oathwild's townsfolk bodies already play (the kit names Tabard's full set)
export const OATHWILD_CLIP = { talk: 'talk', laugh: 'talk', nod: 'talk', point: 'talk', wave: 'talk', dance: 'dance', cheer: 'dance' };

const STOP_TYPE = { square: 'chat', shrine: 'chat', stall: 'stall', door: 'chat' };

/** One Oathwild town as a Schedule Kit town + its villagers (ids, seeds and paces from the plan's villagers). */
export function planTownsfolk(P, townId, presets, towns, { count = null } = {}) {
  const houses = P.houses.filter(h => h.town === townId);
  if (!houses.length) return null;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const h of houses) { x0 = Math.min(x0, h.at[0]); z0 = Math.min(z0, h.at[1]); x1 = Math.max(x1, h.at[0]); z1 = Math.max(z1, h.at[1]); }
  const def = towns?.[townId] || {};
  for (const s of def.stops || []) { x0 = Math.min(x0, s.at[0]); z0 = Math.min(z0, s.at[1]); x1 = Math.max(x1, s.at[0]); z1 = Math.max(z1, s.at[1]); }
  const bounds = [Math.floor(x0 - 25), Math.floor(z0 - 25), Math.ceil(x1 + 25), Math.ceil(z1 + 25)];
  const inB = (x, z) => x >= bounds[0] && x <= bounds[2] && z >= bounds[1] && z <= bounds[3];
  const boxes = P.boxes.filter(b => inB(b.x, b.z)).map(b => ({ at: [b.x, b.z], w: b.hw * 2, d: b.hd * 2, yaw: b.facing, kind: b.house ? 'house' : b.fence ? 'fence' : b.prop || 'box' }));
  const circles = P.circles.filter(c => inB(c.x, c.z));
  const markets = (P.markets || []).filter(m => inB(...(m.centreAt || m.at)));
  const props = P.props.filter(p => inB(p.at[0], p.at[1]));
  const S = settlementFromBuild({ props }, { houses, markets, boxes, circles }, presets, { id: townId, label: def.name || townId, bounds });
  // the town's own lingering spots (data/towns.json stops): the square, the shrine…
  (def.stops || []).forEach((s, i) => S.anchors.push({ id: `${townId}.stop-${i + 1}`, type: STOP_TYPE[s.kind] || 'chat', name: s.kind === 'shrine' ? 'Shrine' : s.kind === 'square' ? 'Square' : s.kind, at: s.at, facing: (s.face ?? 0) - Math.PI }));
  // the street graph routes them (door → its garden gate → the street, kept to the right → the next gate → the door)
  const G = P.graph, townNodes = [];
  G.nodes.forEach((n, i) => { if (n.town === townId) townNodes.push(i); });
  const nearest = (x, z) => { let best = -1, bd = Infinity; for (const i of townNodes) { const n = G.nodes[i], d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  const gateOf = at => { for (const h of houses) if (h.gate && Math.hypot(h.door.at[0] - at[0], h.door.at[1] - at[1]) < 0.4) return h.gate; return null; };
  const route = (from, to) => {
    const ga = gateOf(from), gb = gateOf(to), s = ga || from, e = gb || to;
    const a = nearest(s[0], s[1]), b = nearest(e[0], e[1]);
    if (a < 0 || b < 0) return null;
    const path = a === b ? [a] : graphPath(G, a, b);
    if (!path) return null;
    const ns = path.map(i => G.nodes[i]), out = [[from[0], from[1]]];
    if (ga) out.push(ga);
    for (let i = 0; i < ns.length; i++) {
      const p = ns[i], q = ns[Math.min(ns.length - 1, i + 1)], o = ns[Math.max(0, i - 1)];
      let tx = q.x - o.x, tz = q.z - o.z; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
      const k = L > 0.01 ? Math.min(0.9, Math.max(0, (p.half ?? 2) - 0.6)) : 0;     // keep to the right: two-way streets
      out.push([p.x - tz * k, p.z + tx * k]);
    }
    if (gb) out.push(gb);
    out.push([to[0], to[1]]);
    return out;
  };
  // a bench or a well inside someone's yard is theirs: only spots with a clear straight line to the street are kept
  const solid = P.boxes.filter(b => inB(b.x, b.z));
  const blockedAt = (x, z) => solid.some(b => { const c = Math.cos(b.facing), s = Math.sin(b.facing), dx = x - b.x, dz = z - b.z; return Math.abs(dx * c - dz * s) < b.hw - 0.1 && Math.abs(dx * s + dz * c) < b.hd - 0.1; }) || circles.some(q => Math.hypot(q.x - x, q.z - z) < q.r - 0.1);
  const clearLine = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25); for (let i = 1; i < n; i++) if (blockedAt(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false; return true; };
  S.anchors = S.anchors.filter(a => {
    if (a.type === 'door' || a.type === 'home') return true;
    const k = nearest(a.at[0], a.at[1]); return k >= 0 && clearLine(a.at, [G.nodes[k].x, G.nodes[k].z]);
  });
  const town = createTown({ ...townFromSettlement(S), circles, route });
  const mine = P.villagers.filter(v => v.town === townId && !v.traveller);
  const n = count ?? mine.length;
  const roster = makeRoster(town, OATHWILD_SCHEDULE, { seed: hashStr(townId), count: n, jobs: false }).slice(0, n);
  // the plan's villagers keep their ids, seeds and paces (one body each, the same everywhere)
  roster.forEach((p, i) => { const v = mine[i]; if (v) { p.id = v.id; p.seed = v.seed; p.speed = v.speed; } p.label = 'Villager'; });
  return { town, roster, bounds };
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
