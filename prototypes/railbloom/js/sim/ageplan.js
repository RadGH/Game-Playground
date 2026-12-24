// R8 — the road to the next age: when it comes at today's research, when the calendar brings it anyway, and what a
// mayor could do about it, each move with what it adds a month and how much sooner the age would start. Pure (the
// page runs it on its mirror, the tests on the sim's state): it changes no rule — it reads the same tuning the sim
// pays research from (towns.js "research and ages", rail.js riders).
import { DAYS_PER_MONTH, MONTH_NAMES } from './consts.js';

const DAYS_PER_YEAR = 360;

/** Months from now until `need` more research has come in at `rate` a month (Infinity at no rate). */
const monthsFor = (need, rate) => need <= 0 ? 0 : rate > 0 ? Math.ceil(need / rate) : Infinity;

/** "Mar 2031" — the month `months` from the state's day. */
export function monthName(S, months) {
  const d = S.day + months * DAYS_PER_MONTH;
  return `${MONTH_NAMES[Math.floor((d % DAYS_PER_YEAR) / DAYS_PER_MONTH)]} ${S._T.startYear + Math.floor(d / DAYS_PER_YEAR)}`;
}
/** "3 years 4 months", "8 months", "1 year". */
export function span(months) {
  const y = Math.floor(months / 12), m = months % 12;
  return [y ? `${y} year${y > 1 ? 's' : ''}` : '', m || !y ? `${m} month${m === 1 ? '' : 's'}` : ''].filter(Boolean).join(' ');
}

/**
 * plan = agePlan(S, pid, { missions })
 *   S         the sim's state or the page's mirror (same shape)
 *   missions  what the mission board could still pay in research this month (the page knows; 0 in the sim)
 * → null when the last age is here, else {
 *     next: { id, name, year, research }, research, need, rate, parts: { towns, links },
 *     byCalendar (months), byResearch (months, Infinity at no rate), months (the sooner of the two), first: 'research' | 'calendar',
 *     moves: [{ id, add, sooner, months, ok, about?, once?, worth?, cost?, town?, other?, reach?, needs?, line?, at?, tool? }]   — best first
 *     together: { n, add, months, sooner } | null      every open monthly move at once, when that beats the best single one
 *   }
 * A move's `add` is research a month, `months` is when the age would come with it, `sooner` = how many months that saves;
 * ok = false: not open yet (`needs` says what is missing).
 */
export function agePlan(S, pid, { missions = 0 } = {}) {
  const T = S._T, D = S._D, A = D.ages, next = A[S.age + 1];
  if (!next) return null;
  const need = Math.max(0, next.research - S.research), rate = S.researchMonth || 0;
  const byCalendar = Math.max(0, Math.ceil(((next.year - T.startYear) * DAYS_PER_YEAR - S.day) / DAYS_PER_MONTH));
  const byResearch = monthsFor(need, rate);
  const months = Math.min(byCalendar, byResearch);
  const when = (r) => Math.min(byCalendar, monthsFor(need, r));
  const shared = !!S.options?.sharedMoney;
  const towns = S.towns.filter(t => t.owner === pid || shared);
  const blds = Object.values(S.buildings).filter(b => towns.some(t => t.id === b.town));
  const money = shared ? S.purse : (S.players?.[pid]?.money ?? 0);
  const moves = [];
  const add = (m) => { m.months = when(rate + m.add); m.sooner = months - m.months; moves.push(m); };
  const railQ = T.linkRail * (D.transit?.kinds?.regional?.link ?? 1);
  const big = towns.slice().sort((a, b) => b.reach - a.reach)[0];

  if (towns.length === 1) {
    // a second town, linked by rail: its own base research + the link + the riders (a guess from the smaller town: a new one)
    add({ id: 'town2', about: true, add: Math.round(T.researchBase + railQ * T.researchPerTownLink), ok: true, town: towns[0].id, tool: { kind: 'buy' } });
  }
  // every pair of my towns that only a road (or nothing) joins: a rail line between them
  for (let i = 0; i < towns.length; i++) for (let j = i + 1; j < towns.length; j++) {
    const a = towns[i], b = towns[j], l = (a.links || []).find(l => l.town === b.id);
    if (l && l.mode !== 'road') continue;
    const riders = Math.min(a.pop, b.pop) * 0.35 * 0.6;             // rail.js: what the smaller town alone sends over a line
    add({ id: 'rail', about: true, add: Math.round((railQ - (l?.q || 0)) * T.researchPerTownLink + riders / T.researchRidersPer), ok: true, town: a.id, other: b.id, at: mid(a, b), tool: { kind: 'rail' } });
  }
  // a line that turns riders away: one more train
  for (const L of S.lines || []) {
    if (L.goods || !(L.crowd > 1) || !(L.inter > 0) || !L.trains || (L.owner !== pid && !shared)) continue;
    const want = L.crowd * L.capacity, more = Math.min(want, L.capacity * (L.trains + 1) / L.trains) - L.riders;
    const price = D.transit?.kinds?.[L.kind]?.train || 0;
    add({ id: 'train', add: Math.round(more * L.inter / T.researchRidersPer), ok: money >= price, needs: money >= price ? null : 'money', cost: price, line: L.id, tool: { kind: 'lines' } });
  }
  for (const [id, per] of [['lab', T.researchPerLab], ['university', T.researchPerUniversity]]) {
    const def = D.byId[id]; if (!def || (def.age || 0) > S.age || !towns.length) continue;
    const open = !def.reach || big.reach >= def.reach;
    const have = blds.filter(b => b.kind === id).length;
    add({ id, add: per, cost: def.cost, upkeep: def.upkeep || 0, have, town: big.id, reach: def.reach || 0, ok: open && money >= def.cost, needs: !open ? 'reach' : money < def.cost ? 'money' : null, at: [big.hall[0], big.hall[1]], tool: { kind: 'place', id } });
  }
  // every open move at once (a link alone may not beat the calendar; a link and a lab may)
  const open = moves.filter(m => m.ok);
  const sum = open.reduce((s, m) => s + m.add, 0), tm = when(rate + sum);
  const together = open.length >= 2 && months - tm > Math.max(...open.map(m => m.sooner)) ? { n: open.length, add: sum, months: tm, sooner: months - tm } : null;
  // the mission board pays once, not every month: `worth` = how many months of today's research its gold medals are
  if (missions > 0) { const once = Math.min(byCalendar, monthsFor(need - missions, rate)); moves.push({ id: 'missions', once: true, add: Math.round(missions), months: once, sooner: months - once, worth: rate > 0 ? Math.round(missions / rate) : 0, ok: true, tool: { kind: 'drive' } }); }

  // best first: what can be done now and saves the most time, then what adds the most; what is not open yet, cheapest first
  moves.sort((a, b) => (b.ok - a.ok) || (a.ok ? (b.sooner - a.sooner) || (!!a.once - !!b.once) || (b.add - a.add) : (a.cost || 0) - (b.cost || 0)));
  return { together, next, research: S.research, need, rate, parts: S.researchParts || { towns: 0, links: 0 }, byCalendar, byResearch, months, first: byResearch < byCalendar ? 'research' : 'calendar', moves };
}
const mid = (a, b) => [(a.hall[0] + b.hall[0]) / 2, (a.hall[1] + b.hall[1]) / 2];
