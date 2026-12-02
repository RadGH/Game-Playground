// Larkfield — where everyone is (PLAN §2.18). PURE: scheduleAt / pathAt are functions of the person, the day and the
// minute, so every client computes the same positions from the shared clock (no bandwidth for townsfolk).
//
//   blocksFor(person, schedule, dayIdx, { weather, mood })   today's [minute, 'place:spot'] list (weekday / sat / sun /
//                                                            'tue,thu' overrides; rain swaps; trait and mood shifts)
//   scheduleAt(person, dayIdx, minute, opts)  → { place, spot, activity, from, to, t, at, exact }
//   pathAt(person, dayIdx, minute, opts)      → { pos [x, y, z], yaw, moving, place, spot, activity, from, to }
//   opts = { data, weather (kit id), mood, festival: { id, site, role, hours } | null, world: { resolve, route } }
//     world.resolve(place, spot) → { at, kind } | null   (A's js/world/places.js; createTownResolver below as a fallback)
//     world.route(fromAt, toAt)  → [[x, z]…]               (A's js/world/nav.js; createTownResolver's Dijkstra)
import { tune, weekdayOf, secondsPerGameHour } from './clock.js';

const WD = ['mon', 'tue', 'wed', 'thu', 'fri'];
export const toMinute = s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0) + (h < 5 ? 1440 : 0); };
const SEASON_DAYS = 28;

/** Today's blocks for a person: [[minute, 'place:spot']…] sorted. */
export function blocksFor(person, sched, dayIdx, { weather = 'clear', mood = 'fine' } = {}) {
  if (!sched) return [[360, 'home']];
  const wd = weekdayOf((dayIdx % SEASON_DAYS) + 1);
  let blocks = (wd === 'sat' && sched.sat) || (wd === 'sun' && sched.sun) || sched.weekday || sched.sat || [];
  blocks = blocks.map(([t, w]) => [toMinute(t), w]);
  for (const [key, v] of Object.entries(sched)) {
    if (!key.includes(',') && !(WD.includes(key) && key === wd)) continue;
    if (key.includes(',') && !key.split(',').includes(wd)) continue;
    if (Array.isArray(v)) { blocks = v.map(([t, w]) => [toMinute(t), w]); continue; }
    if (v?.after) { const cut = toMinute(v.after); blocks = [...blocks.filter(([m]) => m < cut), ...v.blocks.map(([t, w]) => [toMinute(t), w])]; }
  }
  if (['rain', 'storm'].includes(weather) && sched.rain?.replace) blocks = blocks.map(([m, w]) => [m, sched.rain.replace[w] || w]);
  const traits = person?.traits || [];
  const shift = traits.includes('early_bird') ? -60 : traits.includes('night_owl') ? 90 : 0;
  if (shift) blocks = blocks.map(([m, w], i) => [i === 0 && shift < 0 ? m : m + shift, w]);
  if (mood === 'low') {                                                   // low → home an hour early
    const i = blocks.findIndex(([m, w], k) => k > 0 && w.startsWith('home') && m >= 15 * 60);
    if (i > 0) blocks[i] = [Math.max(blocks[i - 1][0] + 30, blocks[i][0] - 60), blocks[i][1]];
  }
  return blocks.sort((a, b) => a[0] - b[0]);
}

const ACTIVITY = { counter: 'counter_lean', booth: 'sit', bench: 'sit', armchair: 'sit', chair: 'sit', bed: 'sleep', work: 'work', stall: 'stall_idle', lean_fence: 'lean_fence', stand: 'idle', door: 'idle' };

/** 'home' / 'home:bed' / 'kettle:booth_2' / 'market' → { place, spot } for a person. */
export function parseWhere(person, where) {
  const [p, s] = String(where).split(':');
  if (p === 'home') { const [hp, hs] = String(person?.home || 'home').split('.'); return { place: hp, spot: s || hs || null }; }
  return { place: p, spot: s || null };
}

export function scheduleAt(person, dayIdx, minute, opts = {}) {
  const { data, festival = null, world } = opts;
  if (festival && minute >= festival.hours[0] * 60 && minute < festival.hours[1] * 60) {
    const r = world?.resolve?.(festival.site, festival.spots?.[person.id] || festival.role || 'crowd');
    return { place: festival.site, spot: festival.role || 'crowd', activity: 'festival', from: festival.hours[0] * 60, to: festival.hours[1] * 60, t: 1, at: r?.at || null, exact: !!r };
  }
  const sched = data?.schedules?.[person.schedule || person.id];
  const blocks = blocksFor(person, sched, dayIdx, opts);
  let i = blocks.length - 1;
  for (let k = 0; k < blocks.length; k++) if (blocks[k][0] <= minute) i = k;
  const before = minute < blocks[0][0];                                    // before the first block: still where last night ended
  const [from, where] = before ? [blocks[0][0] - 1440, blocks.at(-1)[1]] : blocks[i];
  const to = before ? blocks[0][0] : (blocks[i + 1]?.[0] ?? 1560);
  const { place, spot } = parseWhere(person, where);
  if (place === 'away') return { place, spot, activity: 'away', from, to, t: Math.min(1, Math.max(0, (minute - from) / Math.max(1, to - from))), at: null, exact: true };   // out of the valley (the city run)
  const r = world?.resolve?.(place, spot);
  const kind = r?.kind || (spot === 'bed' ? 'bed' : 'stand');
  return { place, spot, activity: ACTIVITY[kind] || 'idle', from, to, t: Math.min(1, Math.max(0, (minute - from) / Math.max(1, to - from))), at: r?.at || null, exact: !!r?.exact };
}

/** Metres a townsperson walks per game minute (move.walk m/s at the clock's speed). */
export const walkPerGameMinute = data => tune(data, 'move.walk', 2.2) * secondsPerGameHour(data) / 60;

/** Where the person stands (or walks) at this minute: they leave the last spot when the block starts and walk the route. */
export function pathAt(person, dayIdx, minute, opts = {}) {
  const { data, world } = opts;
  const now = scheduleAt(person, dayIdx, minute, opts);
  const prevMinute = now.from - 0.5;
  const prev = prevMinute >= 360 ? scheduleAt(person, dayIdx, prevMinute, opts) : scheduleAt(person, dayIdx - 1, 1559, opts);
  const goal = now.at, start = prev.at;
  const base = { place: now.place, spot: now.spot, activity: now.activity, from: now.from, to: now.to };
  if (now.activity === 'away') return { ...base, pos: null, yaw: 0, moving: false };
  if (!goal) return { ...base, pos: start ? start.slice() : null, yaw: 0, moving: false };
  if (!start || (start[0] === goal[0] && start[2] === goal[2])) return { ...base, pos: goal.slice(), yaw: 0, moving: false };
  const line = world?.route ? world.route(start, goal) : [[start[0], start[2]], [goal[0], goal[2]]];
  let d = Math.max(0, minute - now.from) * walkPerGameMinute(data);
  for (let k = 1; k < line.length; k++) {
    const [ax, az] = line[k - 1], [bx, bz] = line[k], seg = Math.hypot(bx - ax, bz - az);
    if (d <= seg) {
      const f = seg ? d / seg : 1;
      return { ...base, activity: 'walk', pos: [ax + (bx - ax) * f, 0, az + (bz - az) * f], yaw: Math.atan2(bx - ax, bz - az), moving: true };
    }
    d -= seg;
  }
  return { ...base, pos: goal.slice(), yaw: 0, moving: false };
}

// ------------------------------------------------------------------ a resolver from a places + nav table
/**
 * A resolver + router from a table of places with positions and a small nav graph (the test fixture's shape, and a
 * fallback until A's js/world/places.js + nav.js land): places { id: { at, box?, spots: { spot: { at, kind } } } },
 * nav { nodes: { id: [x, z] }, edges: [[a, b]…] }. An unknown spot stands at the place's door (exact: false).
 */
export function createTownResolver({ places = {}, nav = { nodes: {}, edges: [] } } = {}) {
  const adj = {};
  for (const [a, b] of nav.edges) { (adj[a] ||= []).push(b); (adj[b] ||= []).push(a); }
  const nodeIds = Object.keys(nav.nodes);
  const nearest = (x, z) => { let best = null, bd = Infinity; for (const id of nodeIds) { const [nx, nz] = nav.nodes[id]; const d = (nx - x) ** 2 + (nz - z) ** 2; if (d < bd) { bd = d; best = id; } } return best; };
  const cache = new Map();
  function shortest(a, b) {
    const key = a + '>' + b; if (cache.has(key)) return cache.get(key);
    const dist = { [a]: 0 }, prev = {}, todo = new Set([a]);
    while (todo.size) {
      let u = null; for (const n of todo) if (u === null || dist[n] < dist[u]) u = n;
      todo.delete(u); if (u === b) break;
      for (const v of adj[u] || []) {
        const [ux, uz] = nav.nodes[u], [vx, vz] = nav.nodes[v], nd = dist[u] + Math.hypot(vx - ux, vz - uz);
        if (dist[v] === undefined || nd < dist[v]) { dist[v] = nd; prev[v] = u; todo.add(v); }
      }
    }
    const out = []; for (let n = b; n !== undefined; n = prev[n]) { out.unshift(nav.nodes[n]); if (n === a) break; }
    cache.set(key, out); return out;
  }
  const doorOf = id => (Array.isArray(places[id]?.at) ? places[id].at : null);
  function resolve(place, spot) {
    const p = places[place]; if (!p) return null;
    const s = spot && p.spots?.[spot];
    if (s && Array.isArray(s.at)) return { at: s.at, kind: s.kind, exact: true, place };
    return Array.isArray(p.at) ? { at: p.at, kind: 'door', exact: !spot, place } : null;   // a place with no positions yet
  }
  function placeOfPoint(at) { for (const [id, p] of Object.entries(places)) { if (id.startsWith('_')) continue; if (p?.box && at[0] > p.box[0] && at[0] < p.box[2] && at[2] > p.box[1] && at[2] < p.box[3]) return id; } return null; }
  function route(from, to) {
    // out through the door of the building you're in, along the nav graph, in through the door of the one you go to
    const pts = [[from[0], from[2]]];
    const inA = placeOfPoint(from), inB = placeOfPoint(to);
    if (inA && inA === inB) { pts.push([to[0], to[2]]); return pts; }
    if (inA) pts.push([doorOf(inA)[0], doorOf(inA)[2]]);
    const last = pts.at(-1), end = inB ? [doorOf(inB)[0], doorOf(inB)[2]] : [to[0], to[2]];
    const a = nearest(...last), b = nearest(...end);
    if (a && b) for (const n of shortest(a, b)) pts.push(n.slice());
    pts.push(end);
    if (inB) pts.push([to[0], to[2]]);
    return pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
  }
  return { resolve, route, placeOfPoint, places };
}
