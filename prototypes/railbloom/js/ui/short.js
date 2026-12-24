// R9 — late in the game the guide said "Your town uses more water than it pumps — add a Water Tower or a Pump" for ten
// years running, to a mayor with ₡45,000,000 and towns that had stopped growing: no number, and the same two
// buildings in every age. Here: how much each of your grids is short, and the cheapest set of buildings open in this
// age that covers it (with a little to grow into). Pure — the guide line (hud.js) and the node tests read it.
import { fmt } from '../../../../shared/format.js';
const money = n => (n < 0 ? '−₡' : '₡') + fmt(Math.abs(Math.round(n)));
const SPARE = 1.15;      // cover the use and 15 % more, or the town is short again next month
const OUT = { power: 'power', water: 'water' };
const MANY = 6;

/** Buildings of a kind ('power' | 'water') this player may place now in a town with this Reach. */
export function openMakers(M, D, kind, reach) {
  return D.buildings.list.filter(b => b[OUT[kind]] > 0 && (b.age || 0) <= M.age && !(b.maxAge != null && M.age > b.maxAge) && !(b.reach && reach < b.reach));
}

/**
 * Every grid of this player's that uses more than it makes, worst first.
 * → [{ kind, town (the biggest town on it), names, use, supply, short, ratio, best: { def, n, cost }, alt: { def, n, cost } | null }]
 * best = the cheapest set of at most six buildings that covers it (any size if none is that small). When best needs a
 * shore or a river (Water Pump, River Dam), `alt` is the cheapest set that stands anywhere.
 */
export function shortfalls(M, D, pid) {
  const out = [];
  for (const G of M.grids || []) {
    const towns = (G.towns || []).map(id => M.towns[id]).filter(t => t && (t.owner === pid || M.options?.sharedMoney));
    if (!towns.length) continue;
    const big = towns.slice().sort((a, b) => b.pop - a.pop)[0], reach = Math.max(...towns.map(t => t.reach || 0));
    for (const kind of ['power', 'water']) {
      const g = G[kind];
      if (!g || !(g.supply > 0) || g.use <= g.supply) continue;
      const need = g.use * SPARE - g.supply;
      const sets = openMakers(M, D, kind, reach).filter(b => !b.windy).map(def => { const n = Math.ceil(need / def[OUT[kind]]); return { def, n, cost: n * def.cost, sited: !!(def.shore || def.river) }; }).sort((a, b) => a.cost - b.cost);
      if (!sets.length) continue;
      // (nobody wants to place eleven Gas Plants to save a little on two Fusion Plants: sets of more than MANY
      // buildings are passed over when a smaller set exists)
      const small = sets.filter(x => x.n <= MANY);
      const best = (small.length ? small : sets)[0], alt = best.sited ? sets.find(s => !s.sited) || null : null;
      out.push({ kind, town: big.id, names: towns.length > 1 ? `${big.name}'s grid` : big.name, use: Math.round(g.use), supply: Math.round(g.supply), short: Math.round(g.use - g.supply), ratio: g.use / g.supply, best, alt });
    }
  }
  return out.sort((a, b) => b.ratio - a.ratio);
}

/**
 * R10 — a town too big for its fire stations, in numbers (the sim counts them once a month: growth.js fireGaps):
 * "No fire station reaches 412 of Hartstead's 1,030 buildings (38 burnt down in the last year) — add 3 Fire Stations
 * (₡90,000), or 1 Fire Headquarters (₡160,000)". → { text, best: { id, n, cost }, at } or null when the town is covered.
 */
export function fireText(t, D, lost = 0) {
  const f = t?.fire;
  if (!f || !f.add?.length || !(f.open > 0)) return null;
  const sets = f.add.map(a => ({ ...a, def: D.byId ? D.byId[a.id] : D.buildings.list.find(b => b.id === a.id) })).filter(a => a.def).sort((a, b) => a.cost - b.cost);
  if (!sets.length) return null;
  const say = a => `${fmt(a.n)} ${a.def.name}${a.n > 1 ? 's' : ''} (${money(a.cost)})`;
  const best = sets[0], other = sets.find(a => a !== best && a.n < best.n);
  return { best, at: f.at, text: `No fire station reaches ${fmt(f.open)} of ${t.name}'s ${fmt(f.all)} buildings${lost > 0 ? ` (${fmt(lost)} burnt down in the last year)` : ''} — add ${say(best)}${other ? `, or ${say(other)}` : ''}` };
}

const many = (s) => `${fmt(s.n)} ${s.def.name}${s.n > 1 ? 's' : ''}`;
/**
 * "Brightstead is 1,240 MW short of power — add 1 Fusion Plant (₡600,000)" ·
 * "Pinewood's grid is 2,400 kL short of water — add 4 Water Pumps on a shore, or 12 Water Towers"
 * (short enough for three lines of a phone; the tool row it opens shows every price)
 */
export function shortText(s) {
  const what = s.kind === 'power' ? 'MW short of power' : 'kL short of water';
  const where = s.best.def.shore ? ' on a shore' : s.best.def.river ? ' beside a river' : '';
  return `${s.names} is ${fmt(s.short)} ${what} — add ${many(s.best)}${where}${s.alt ? `, or ${many(s.alt)}` : ` (${money(s.best.cost)})`}`;
}

/**
 * Something to build toward once nothing is wrong (the guide went blank in the last age with ₡79,000,000 in the bank):
 * a landmark you can build now, the next density, a landmark still out of reach, the region's next name.
 * → { icon, text, go: { building?, town?, act? } } or null
 */
export function lateGoal(M, D, T, pid, { nextReach, milestones }) {
  const towns = M.towns.filter(t => t.owner === pid || M.options?.sharedMoney);
  if (!towns.length) return null;
  const big = towns.slice().sort((a, b) => b.reach - a.reach)[0], cash = M.money ? M.money(pid) : (M.options?.sharedMoney ? M.purse : M.players[pid]?.money) ?? 0;      // (the page's mirror, or the sim's state in tests)
  const have = new Set(Object.values(M.buildings).filter(b => b.civic).map(b => b.kind));
  const marks = D.buildings.list.filter(b => b.landmark && (b.age || 0) <= M.age && !have.has(b.id)).sort((a, b) => a.cost - b.cost);
  const ready = marks.find(b => big.reach >= (b.reach || 0) && cash >= b.cost);
  if (ready) return { icon: 'landmark', text: `${big.name} can build the ${ready.name} now (${money(ready.cost)}) — a landmark the whole region comes to see`, go: { building: ready.id, town: big.id } };
  const nx = nextReach(M, big);
  if (nx) return { icon: 'building-2', text: `${nx.name} open at Reach ${fmt(nx.at)} — ${big.name} has ${fmt(big.reach)}: link it to more towns, or faster`, go: { act: 'reach', town: big.id } };
  const far = marks.find(b => big.reach < (b.reach || 0));
  if (far) return { icon: 'landmark', text: `The ${far.name} needs Reach ${fmt(far.reach)} — ${big.name} has ${fmt(big.reach)}`, go: { act: 'reach', town: big.id } };
  const poor = marks[0];
  if (poor) return { icon: 'landmark', text: `The ${poor.name} costs ${money(poor.cost)} — you have ${money(cash)}`, go: { act: 'budget' } };
  const pop = towns.reduce((s, t) => s + t.pop, 0), next = milestones.find(([n]) => pop < n);
  if (next) return { icon: 'users', text: `Your region is a ${next[1]} at ${fmt(next[0])} people — it has ${fmt(pop)}`, go: { act: 'town' } };
  return null;
}
