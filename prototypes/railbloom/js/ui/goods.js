// R9 — a goods line's forecast in words, before anything is built (the depot ghost, the new-line bar, a line's first
// month in the Lines window). Pure: the numbers come from sim/rail.js goodsForecast; node tests read the sentences.
import { fmt } from '../../../../shared/format.js';
const money = n => (n < 0 ? '−₡' : '₡') + fmt(Math.abs(Math.round(n)));

/**
 * "Goods Ironpoint – Glen Stead: about 15 loads, ₡75 a month — a train costs ₡500 a month to run. Glen Stead's shops
 * (36 jobs) hold the trade back: it pays from about 330 jobs."   → { kind: 'ok' | 'warn' | 'bad', text }
 */
export function forecastText(M, f, { lead = null } = {}) {
  if (!f.ok) return { kind: 'bad', text: f.why };
  const B = M.towns[f.b], H = M.towns[f.hold.town];
  const head = lead ?? `Goods with ${B.name}`;
  const run = f.trains === 1 ? 'a train costs' : `${f.trains} trains cost`;
  if (!f.loads) return { kind: 'warn', text: `${head}: nothing to trade yet — one town needs industry and the other shops. ${run[0].toUpperCase() + run.slice(1)} ${money(f.upkeep)} a month to run.` };
  const sum = `${head}: about ${fmt(f.loads)} loads, ${money(f.income)} a month`;
  if (f.net >= 0) return { kind: 'ok', text: `${sum} — ${money(f.net)} left after ${money(f.upkeep)} of running.` };
  return { kind: 'warn', text: `${sum} — ${run} ${money(f.upkeep)} a month to run. ${H.name}'s ${f.hold.what} (${fmt(f.hold.jobs)} jobs) ${f.hold.what === 'shops' ? 'hold' : 'holds'} the trade back: it pays from about ${fmt(f.pays)} jobs.` };
}
