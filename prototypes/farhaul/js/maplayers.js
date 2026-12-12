// Farhaul — what the map shows (H13, docs/haulroad.md §11.2, §5.5): each layer's items from the sim's view, for Realm
// Kit's map layers (realmkit/js/maplayers.js). PURE (no page, no DOM): the Node tests build every layer from a busy view
// and check each filter chip hides and shows it. js/ui/maplayers.js registers them on the map and handles the cards.
//
//   layerDefs(data)                         → the layers in data/maplayers.json, node kinds coloured from data/nodes.json
//   buildItems(data, view, opts)            → { [layerId]: [item…] }   opts: { you: { x, z }, debug, marks (rock piles a
//                                             pulse marked: [{ id, x, z, kind }]), now (play ms), townName(id) }
//   stubPoint(view, stub)                   → [x, z] where a stand-in (outposts, routes, creature areas, the boss) sits
import { kindOf } from './sim/vehicles.js';
import { townDef, topTier } from './sim/towns.js';
import { displayName } from './sim/items.js';

const PURITY = { impure: 'Impure', normal: 'Normal', pure: 'Pure' };
const round = n => Math.round(n);
const fmtKm = m => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${round(m)} m`);

export function layerDefs(data) {
  return data.maplayers.layers.map(L => {
    const d = { ...L };
    if (L.kind) d.colour = data.nodes.kinds[L.kind].colour;
    return d;
  });
}

/** Where a stand-in sits: a bearing (degrees, 0 = north, clockwise) and distance from the Landing, or from the middle of
 *  the realm's Lumite (the Crystal Fields) when `near: 'lumite'`. */
export function stubPoint(view, s) {
  let o = view.world.landing ? [view.world.landing[0], view.world.landing[2]] : [0, 0];
  if (s.near === 'lumite') {
    const L = (view.world.nodes || []).filter(n => n.kind === 'lumite');
    if (L.length) o = [L.reduce((a, n) => a + n.at[0], 0) / L.length, L.reduce((a, n) => a + n.at[2], 0) / L.length];
  }
  const a = (s.bearing || 0) * Math.PI / 180, d = s.dist || 0;
  return [o[0] + Math.sin(a) * d, o[1] - Math.cos(a) * d];
}

export function buildItems(data, view, { you = null, debug = false, marks = [], now = view?.clock || 0, townName = id => id } = {}) {
  const out = {};
  for (const L of data.maplayers.layers) out[L.id] = [];
  if (!view) return out;
  const me = view.me, W = view.world, stubs = data.maplayers.stubs;

  // ---- you: home, players, your vehicles, your sacks
  const home = me?.bed?.at || W.landing;
  if (home) {
    const cool = me && me.homeReadyAt > now ? `Ready in ${round((me.homeReadyAt - now) / 1000)} s` : 'Free, any time';
    out.home.push({ id: 'home', x: home[0], z: home[2], label: 'Home', sub: me?.bed ? 'your bed' : 'the Landing', always: true, edge: true,
      card: { title: me?.bed ? 'Home: your bed' : 'Home: the Landing', lines: [`Return home: ${cool}`, 'A 3 s wind-up; moving or a hit stops it'], actions: [{ id: 'home', label: 'Go home', primary: true }] } });
  }
  if (me && you) out.players.push({ id: me.id, x: you.x, z: you.z, label: me.name || 'You', kindLabel: 'You', card: { title: me.name || 'You', lines: [`Level ${me.level || 1}`, `${Math.round(me.health)} health`] }, noRoute: true });
  for (const v of Object.values(view.vehicles || {})) {
    if (v.owner !== me?.id) continue;
    const K = kindOf(data, v.kind), at = v.recall ? v.recall.to.at : v.at;
    const health = Math.round(v.health / K.health * 100);
    const lines = [`${health} % health${v.wrecked ? ' (wrecked: repair it to drive)' : ''}`];
    const cans = Math.round(v.fuel * 10) / 10;
    if (K.fuel) lines.push(`Fuel: ${cans} ${cans === 1 ? 'can' : 'cans'}`);
    if (v.recall) lines.push('On its way to the pad');
    out.vehicles.push({ id: v.id, x: at[0], z: at[2], label: v.name, sub: `${health} %${K.fuel ? ` · ${cans} cans` : ''}`, colour: v.wrecked ? '#c8553d' : undefined,
      kindLabel: K.name || 'Vehicle', card: { title: v.name, lines, actions: [{ id: 'open', label: 'Open' }] } });
  }
  if (W.settings?.dropGoodsOnDeath) for (const s of view.sacks || []) {
    const n = (s.slots || []).filter(Boolean).reduce((a, x) => a + x.n, 0);
    const lines = [`${n} ${n === 1 ? 'good' : 'goods'} inside`];
    if (s.expiresAt) lines.push(`Gone in ${Math.max(0, round((s.expiresAt - now) / 60000))} min`);
    out.sacks.push({ id: s.id, x: s.at[0], z: s.at[2], label: 'Your sack', sub: `${n} goods`, card: { title: 'Your sack', lines } });
  }

  // ---- places: towns with their tier, outposts, routes with their rate
  for (const [id, p] of Object.entries(W.places || {})) {
    const t = view.towns?.[id]; if (!t) continue;
    const T = townDef(data, t.kind), top = topTier(data, t.kind), name = p.name || townName(id) || T?.name || 'Town';
    const tierName = T?.tiers.find(x => x.tier === t.tier)?.name;
    const lines = [`Tier ${t.tier} of ${top}${tierName ? `: ${tierName}` : ''}`];
    if (t.build) lines.push(`Building tier ${t.build.tier}`);
    else if (t.tier < top) lines.push(`Its board lists what tier ${t.tier + 1} needs`);
    else lines.push('Fully grown');
    out.towns.push({ id, x: p.board[0], z: p.board[2], label: name, sub: t.build ? `building tier ${t.build.tier}` : `tier ${t.tier}`, kindLabel: 'Town', card: { title: name, lines } });
  }
  if (debug) {
    for (const s of stubs.outposts) { const [x, z] = stubPoint(view, s); out.outposts.push({ id: s.id, x, z, label: s.name, kindLabel: 'Outpost', card: { title: s.name, lines: s.lines } }); }
    for (const r of stubs.routes) {
      const a = r.from === 'landing' ? [W.landing[0], W.landing[2]] : stubPoint(view, stubs.outposts.find(o => o.id === r.from));
      const b = stubPoint(view, stubs.outposts.find(o => o.id === r.to) || {});
      out.routes.push({ id: r.id, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, line: [a[0], a[1], b[0], b[1]], label: r.rate, kindLabel: 'Trade route', card: { title: `Route: ${r.rate}`, lines: [`${fmtKm(Math.hypot(b[0] - a[0], b[1] - a[1]))} long`, ...r.lines] } });
    }
    for (const s of stubs.spawns) {
      const [x, z] = stubPoint(view, s);
      out.spawns.push({ id: s.id, x, z, area: s.r, label: s.creature, kindLabel: 'Creature area', card: { title: `${s.creature} area`, lines: [`${s.what[0].toUpperCase()}${s.what.slice(1)}`, `Out ${s.when === 'day and night' ? 'by day and night' : s.when === 'day' ? 'by day' : s.when}`, `About ${fmtKm(s.r * 2)} across`] } });
    }
    for (const s of stubs.bosses) { const [x, z] = stubPoint(view, s); out.bosses.push({ id: s.id, x, z, label: s.creature, kindLabel: 'Boss', card: { title: s.creature, lines: s.lines } }); }
  }

  // ---- scan results: the nodes your scans found (kept for good), rock piles a pulse marked (for a while)
  const found = new Set(me?.found || []);
  for (const n of W.nodes || []) {
    if (!found.has(n.id)) continue;
    const K = data.nodes.kinds[n.kind], list = out['node.' + n.kind]; if (!list) continue;
    const how = K.work === 'fill' ? 'Fill a canister here (hold Use)' : 'Mine it with a pick; it never runs out';
    list.push({ id: n.id, x: n.at[0], z: n.at[2], label: `${(data.maplayers.layers.find(l => l.id === 'node.' + n.kind)?.label || K.name)} · ${PURITY[n.purity].toLowerCase()}`, kindLabel: K.name,
      card: { title: `${K.name} (${PURITY[n.purity].toLowerCase()})`, lines: [`Gives ${displayName(data, K.item, 2)}`, how] } });
  }
  for (const m of marks) out.piles.push({ id: m.id, x: m.x, z: m.z, kindLabel: 'Rock pile', card: { title: m.kind === 'iron' ? 'Iron rock pile' : 'Rock pile', lines: ['Marked by your last pulse'] } });
  return out;
}
