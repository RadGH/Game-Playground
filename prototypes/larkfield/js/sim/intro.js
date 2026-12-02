// Larkfield — introductions: never too much at once (PLAN §2.15). PURE. At most intro.perDay new things a day, in the
// morning, as one line from a person or a letter + a journal page. Intros whose day has come wait in a queue in order.
//
//   dueIntros(save, data, { absDay, farmLevel, harvested })   ids ready (date reached, `after` seen, `needs` met), in order
//   pickToday(save, data, ctx)                                → the ids introduced this morning (≤ intro.perDay); marks seen
//   teaches(save, data, what)                                 has the player been shown `what` yet (HUD and journal hide the rest)
import { tune } from './clock.js';
import { SEASONS } from './rng.js';

const dayOf = d => SEASONS.indexOf(d.season) * 28 + d.day - 1;

export function dueIntros(save, data, { absDay, farmLevel = 1, harvested = false }) {
  const seen = new Set(save.intros.seen);
  const rows = Object.entries(data.intros || {}).filter(([id]) => !id.startsWith('_'));
  const out = [];
  for (const [id, r] of rows) {
    if (seen.has(id)) continue;
    if (r.day && dayOf(r.day) > absDay % 112 && absDay < 112) continue;
    if ((r.after || []).some(a => !seen.has(a))) continue;
    if (r.needs?.farmLevel && farmLevel < r.needs.farmLevel) continue;
    if (r.needs?.harvested && !harvested) continue;
    out.push(id);
  }
  return out.sort((a, b) => dayOf(data.intros[a].day) - dayOf(data.intros[b].day));
}

export function pickToday(save, data, ctx) {
  const n = tune(data, 'intro.perDay', 1);
  const due = dueIntros(save, data, ctx).slice(0, n);
  for (const id of due) save.intros.seen.push(id);
  save.intros.today = due;
  save.intros.queue = dueIntros(save, data, ctx);
  return due;
}

export function teaches(save, data, what) {
  return save.intros.seen.some(id => data.intros?.[id]?.teaches?.includes(what));
}
