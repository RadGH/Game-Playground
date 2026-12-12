// Farhaul — the levels pacing model (H11; data/levels.json pacing). PURE. How fast levels come with the design's play
// story (§3: tier 2 in the first hour, tier 3 by hours 1-4, tier 4 and 5 by hour 10), using the pacing check's own
// breakdown of each list (tests/pacing.mjs: the goods gathered by hand, the workbench batches, what the machines make).
//
//   listXp(data, tier)     → { xp, minutes, perMinute, parts: { gather, craft, machine, deliver } }  the XP of making and
//                            handing in the Landing's list for `tier` with the best method at the tier below
//   levelPacing(data)      → { phases: [{ to, minutes (from the start), xp, level, points }], end: { minutes, xp, level },
//                              timeTo(L) → minutes of play to reach level L (null if never) }
import { listMinutes } from './pacing.mjs';
import { xpAt, levelOf, pointsAt, levelCap } from '../js/sim/levels.js';

const GATHERED = ['log', 'stone', 'iron_ore', 'lumite'];      // what the sim pays gather XP for (felled / mined)

export function listXp(data, tier) {
  const m = listMinutes(data, 'landing', tier), X = data.levels.xp, price = g => data.towns.prices[g] || 0;
  const parts = {
    gather: GATHERED.reduce((s, g) => s + (m.raw[g] || 0), 0) * X.gather.xp,
    craft: m.benchBatches * X.craft.xp,
    machine: m.machineWorth * X.machine.xp,
    deliver: Object.entries(m.need).reduce((s, [g, n]) => s + price(g) * n, 0) * X.deliver.xp,
  };
  const xp = Object.values(parts).reduce((a, b) => a + b, 0);
  return { xp, minutes: m.minutes, perMinute: xp / m.minutes, parts };
}

export function levelPacing(data) {
  const P = data.levels.pacing, up = data.levels.xp.tierUp.xp.landing;
  const marks = [{ minutes: 0, xp: 0 }];
  const phases = [];
  let t = 0, xp = 0;
  for (const ph of P.phases) {
    const rate = listXp(data, ph.to ?? ph.after).perMinute * P.busy;
    t += ph.minutes; xp += rate * ph.minutes;
    marks.push({ minutes: t, xp });
    if (ph.to) { xp += up[String(ph.to)] || 0; marks.push({ minutes: t, xp }); }
    const L = levelOf(data, xp);
    phases.push({ to: ph.to ?? null, after: ph.after ?? null, minutes: t, perMinute: rate, xp: Math.round(xp), level: L, points: pointsAt(data, L) });
  }
  const timeTo = L => {
    const need = xpAt(data, L);
    for (let k = 1; k < marks.length; k++) {
      const a = marks[k - 1], b = marks[k];
      if (b.xp >= need) return b.xp === a.xp ? b.minutes : a.minutes + (need - a.xp) / (b.xp - a.xp) * (b.minutes - a.minutes);
    }
    return null;
  };
  return { phases, end: { minutes: t, xp: Math.round(xp), level: levelOf(data, xp) }, timeTo, cap: levelCap(data) };
}
