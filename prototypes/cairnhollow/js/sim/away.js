// Cairnhollow — while you were away (after R4c). Only the town on screen runs; when you come back to a sister town, it
// catches up on the days that passed elsewhere with a gentle summary instead of the full simulation:
//   food grown and eaten (never below nothing: lean days are a thought, not a death), children growing, births each
//   season, a year older each spring (old age as usual: on calm the very old go to kin, nobody dies), a little fame,
//   one small happening, needs looked after. At most 24 days (a year).
//   catchUp(S, days, api) → { days, lines }   (and a "While you were away" card)
import { KIND, SEASONS, DAYS_PER_SEASON } from './consts.js';
import { lifeDay, lifeSeason, newYear } from './life.js';
import { closeChapter } from './chronicle.js';
import { think } from './mind.js';
import { log } from './ai.js';

export const MAX_AWAY = 24;
const yieldOf = (S, kind) => S.rooms.filter(r => r.kind === kind && r.works);

export function catchUp(S, days, api) {
  const d = Math.max(0, Math.min(MAX_AWAY, Math.floor(days)));
  if (!d) return { days: 0, lines: [] };
  const C = () => S.people.filter(p => p.kind === KIND.CITIZEN && !p.gone && !p.leaving);
  const st = S.stock, cap = S.cap || {};
  const lines = [];
  let grown = 0, eaten = 0, brewed = 0, drunk = 0, lean = 0, born0 = S.stats.born || 0, comeOfAge = 0;
  const startPop = C().length;
  for (let k = 0; k < d; k++) {
    const pop = C().length;
    // the farms, brewery and kitchen keep working as they did
    const farm = yieldOf(S, 'farm').reduce((n, r) => n + r.cells.length, 0) * 0.55, brew = yieldOf(S, 'brewery').length ? 5 : 0, cook = yieldOf(S, 'kitchen').length ? 6 : 0;
    st.crops = Math.min(cap.crops ?? 1e9, st.crops + Math.round(farm)); grown += Math.round(farm);
    const b = Math.min(brew, Math.floor(st.crops / 2)); st.crops = Math.max(0, st.crops - Math.ceil(b * 0.4)); st.drink = Math.min(cap.drink ?? 1e9, st.drink + b); brewed += b;
    const c = Math.min(cook, st.crops); st.crops = Math.max(0, st.crops - Math.ceil(c / 3)); st.meals = Math.min(cap.meals ?? 1e9, st.meals + c);
    // everyone eats and drinks
    const needF = Math.round(pop * 0.8), needD = Math.round(pop * 0.7);
    const fromMeals = Math.min(st.meals, needF); st.meals -= fromMeals; const fromCrops = Math.min(st.crops, needF - fromMeals); st.crops -= fromCrops; eaten += fromMeals + fromCrops;
    const dr = Math.min(st.drink, needD); st.drink -= dr; drunk += dr;
    if (fromMeals + fromCrops < needF || dr < needD) lean++;
    // the days go by: children grow, seasons turn, a year older each spring
    const before = Math.floor(S.day / DAYS_PER_SEASON);
    S.day += 1;
    comeOfAge += lifeDay(S).length;
    const season = Math.floor(S.day / DAYS_PER_SEASON);
    if (season !== before) {
      closeChapter(S, S.season); S.season = season;
      if (season % 4 === 0) newYear(S);
      lifeSeason(S);
      for (const p of S.people) if (p.kind === KIND.MERC && !p.gone) { if (st.coins >= S.T.mercWage) st.coins -= S.T.mercWage; else { p.leaving = true; } }
    }
    S.fame = Math.max(0, S.fame + 0.2 + 0.3 * (S.sisters || 0));
  }
  // needs looked after; a lean stretch is remembered
  for (const p of C()) { for (const n of Object.keys(p.needs)) p.needs[n] = Math.max(p.needs[n], lean > d / 3 ? 45 : 70); if (lean > d / 3) think(S, p, 'lean_days'); p.task = null; p.path = null; }
  // one small happening
  const r = S.rng, pick = r.int(0, 3);
  const P = C().filter(p => !p.child);
  if (pick === 0) { st.coins += 12; lines.push('A grateful traveller left 12 coins for the town.'); }
  else if (pick === 1) { st.crops = Math.min(cap.crops ?? 1e9, st.crops + 15); lines.push('A fine stretch of weather: 15 more grain in the stores.'); }
  else if (pick === 2 && P.length >= 2) { const [a, b] = r.shuffle([...P]); a.rel[b.id] ||= { warmth: 0, talks: 0, love: 0 }; b.rel[a.id] ||= { warmth: 0, talks: 0, love: 0 }; a.rel[b.id].warmth += 20; b.rel[a.id].warmth += 20; lines.push(`${a.short} and ${b.short} became good friends.`); }
  else { for (const p of P) think(S, p, 'quiet_days'); lines.push('It was quiet: everyone rested.'); }
  const born = (S.stats.born || 0) - born0, endPop = C().length;
  const sum = [`${d} ${d === 1 ? 'day' : 'days'} passed here, ${SEASONS[S.season % 4].toLowerCase()} now.`,
    `${grown ? `The farms gave ${grown} grain; the` : 'No farm was working; the'} town ate ${eaten} and drank ${drunk}${brewed ? ` (${brewed} ale brewed)` : ''}.`,
    lean ? `${lean} lean ${lean === 1 ? 'day' : 'days'}: the stores ran short.` : '',
    born ? `${born} ${born === 1 ? 'child was' : 'children were'} born.` : '', comeOfAge ? `${comeOfAge} came of age.` : '',
    endPop !== startPop ? `The town is ${endPop} souls now (was ${startPop}).` : ''].filter(Boolean);
  const all = [...sum, ...lines];
  log(S, `While you were away: ${all.join(' ')}`, 'info');
  api?.raise?.(S, 'away', { vars: { text: all.join(' ') } });
  S.dirty.items = S.dirty.rooms = true;
  return { days: d, lines: all };
}
