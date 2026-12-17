#!/usr/bin/env node
// How long enemies spend where they can't be hit, and how often they are knocked down (round 3, owner 2026-12-16:
// "Reduce the amount of knockdown during combat, too long spent waiting for enemies to get up").
//   node tools/kd.mjs [chapters=millbrook,saltmere,greyspire,kingsway,halvenhold] [seed=3] [--json]
// Bots play each chapter alone, one run per class, at the chapter's level wearing the set of the tier before at Fine
// (tools/botrun.mjs). For every living enemy (bosses left out) each step is counted as one of: on the floor, in the
// air (launched, not yet dead — a killing blow's flung body is dead and not counted), getting up (the get-up safety),
// walking in or climbing out (enter / rise, until it can be hit), else hittable. "Unhittable" = all but hittable. Knockdowns a minute are
// per minute of locked fight. Target (R1.6): unhittable ≤ 12 % of a foe's life, ≤ 8 knockdowns a minute, every class.
import { fileURLToPath } from 'node:url';
import { loadData, loadT } from './botrun.mjs';
import { createBrawl, step, releaseHold, hittable } from '../js/sim/brawl.js';
import { chapterGear } from '../js/sim/items.js';

export const KD_CHAPTERS = ['millbrook', 'saltmere', 'greyspire', 'kingsway', 'halvenhold'];
export const KD_TARGET = { unhittable: 0.12, perMin: 8 };
const CLASSES = ['vanguard', 'duelist', 'arcanist', 'warden'];

/** One chapter, one class: shares of enemy life (0..1) and knockdowns a minute. */
export function measure({ data, T, chapter, cls, seed = 3, maxT = 900 }) {
  const ch = data.chapters.chapters.find(c => c.id === chapter);
  const G = createBrawl({ data, T, chapter, seed, heroes: [{ pid: 'p0', cls, level: ch.level, xp: data.classes.levels[ch.level - 1], gear: chapterGear(data.items, cls, Math.max(0, (ch.tier ?? 1) - 1)), ctrl: 'bot' }] });
  const n = { life: 0, floor: 0, air: 0, getup: 0, enter: 0, other: 0 };
  let kd = 0, fightT = 0, most = 0; const prev = new Map();
  while (!G.over && G.t < maxT) {
    if (G.hold) releaseHold(G);
    step(G, {});
    if (G.phase === 'fight') fightT += 1 / 60;
    const fs = G.foes.filter(f => f.team === 1 && !f.boss && !f.dying && f.hp > 0 && !['dead', 'gone', 'out', 'calm'].includes(f.state));
    most = Math.max(most, fs.length);
    for (const f of fs) {
      n.life++;
      if (f.state === 'down') n.floor++;
      else if (f.state === 'air') n.air++;
      else if ((f.state === 'enter' || f.state === 'rise' || f.hidden) && !hittable(f)) n.enter++;
      else if (f.invT > 0) n.getup++;
      else if (f.state === 'held') n.other++;
      if (f.state === 'down' && prev.get(f.id) !== 'down') kd++;
      prev.set(f.id, f.state);
    }
  }
  const sh = k => n[k] / Math.max(1, n.life);
  const unhit = (n.floor + n.air + n.getup + n.enter + n.other) / Math.max(1, n.life);
  return { chapter, cls, outcome: G.outcome || 'timeout', t: G.t, fightT, floor: sh('floor'), air: sh('air'), getup: sh('getup'), enter: sh('enter'),
    knock: sh('floor') + sh('air') + sh('getup'), unhittable: unhit, knockdowns: kd, perMin: kd / Math.max(1e-9, fightT / 60), most, kills: G.stats.kills };
}

export function measureAll({ data = loadData(), T = loadT(), chapters = KD_CHAPTERS, seed = 3 } = {}) {
  const rows = [];
  for (const chapter of chapters) for (const cls of CLASSES) rows.push(measure({ data, T, chapter, cls, seed }));
  return rows;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2), json = args.includes('--json'), pos = args.filter(a => !a.startsWith('--'));
  const chapters = pos[0] ? pos[0].split(',') : KD_CHAPTERS, seed = +(pos[1] || 3);
  const rows = measureAll({ chapters, seed });
  if (json) { console.log(JSON.stringify(rows, null, 1)); process.exit(0); }
  const p = v => `${(v * 100).toFixed(0)}%`.padStart(4);
  console.log('chapter     class     result  fight  floor  air  getup  walk-in  UNHITTABLE  knockdowns/min  most  kills');
  for (const r of rows) console.log(`${r.chapter.padEnd(11)} ${r.cls.padEnd(9)} ${r.outcome.padEnd(7)} ${String(Math.round(r.fightT)).padStart(4)}s  ${p(r.floor)}  ${p(r.air)}  ${p(r.getup)}    ${p(r.enter)}      ${p(r.unhittable)}      ${r.perMin.toFixed(1).padStart(5)} (${r.knockdowns})   ${r.most}    ${r.kills}`);
  const worst = rows.reduce((m, r) => ({ u: Math.max(m.u, r.unhittable), k: Math.max(m.k, r.perMin) }), { u: 0, k: 0 });
  console.log(`worst: unhittable ${p(worst.u)} (target ≤ ${p(KD_TARGET.unhittable)}), ${worst.k.toFixed(1)} knockdowns a minute (target ≤ ${KD_TARGET.perMin})`);
}
