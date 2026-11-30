#!/usr/bin/env node
// Oathwild — experience per hour, open world vs the arena, levels 1-8 (owner report #186, 2026-11-29: "right now arena
// is significantly better"). Same rules core and bots as the tests:
//   open world: tests/world/questbot.mjs plays every Vale quest from level 1 (fights at 20 Hz, resting back to full,
//               walking between the places each step names at run speed x1.3) and keeps a play clock; xp/hour per
//               level = the xp of that level / the minutes it took.
//   arena:      the hero fights the bracket a player of that level would pick (the highest whose low end is at or
//               below their level) with the arena's own match code; xp = the kill xp the match gave (the arena gives
//               only that, plus gold and items); minutes = the match + `--between` seconds (board, hand in, walk back).
//   node prototypes/oathwild/tools/sim-xp-rate.mjs [--classes warrior,mage,cleric,ranger] [--runs 6] [--between 45] [--json]
import { readFileSync } from 'node:fs';
import { rules, W } from '../tests/world/setup.mjs';
import { runCampaign } from '../tests/world/questbot.mjs';
import { PLANS } from '../tests/rules/plans.mjs';
import { buildCharacter, botInput } from '../js/rules/hero-ai.js';
import { createWorld, addPlayer, step } from '../js/rules/combat.js';
import { createMatch, matchInputs, stepMatch, endMatch } from '../js/rules/arena-match.js';
import { brackets } from '../js/rules/arena.js';
import { arenaLayout } from '../js/world/arena-place.js';
import { xpToReach } from '../js/rules/levels.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const CLASSES = opt('classes', 'warrior,mage,cleric,ranger').split(',');
const RUNS = +opt('runs', 6), BETWEEN = +opt('between', 45), LEVELS = [1, 2, 3, 4, 5, 6, 7, 8];
const DT = 1 / rules.data.combat.tickHz;
const L = arenaLayout(JSON.parse(readFileSync(new URL('../data/arena/placements.json', import.meta.url), 'utf8')).arena);
const per = (xp, s) => (s > 0 ? Math.round(xp / s * 3600) : 0);

// ---------------------------------------------------------------- open world: the quest bot's clock
const world = {};
for (const cls of CLASSES) {
  const r = runCampaign(rules, W, { plans: [PLANS[cls]], seed: 11 });
  // the timeline holds (level reached, seconds, xp) — level n took seconds[n+1] - seconds[n]
  const tl = [{ level: 1, seconds: 0 }, ...r.timeline];
  for (let i = 0; i + 1 < tl.length; i++) {
    const lv = tl[i].level, s = tl[i + 1].seconds - tl[i].seconds, xp = xpToReach(rules, lv + 1) - xpToReach(rules, lv);
    (world[lv] = world[lv] || []).push({ cls, minutes: s / 60, rate: per(xp, s) });
  }
  world.total = world.total || [];
  world.total.push({ cls, minutes: r.seconds / 60, level: r.levels[0], questXp: Math.round(r.questXp), killXp: Math.round(r.killXp) });
}

// ---------------------------------------------------------------- arena: matches at the bracket a hero of that level picks
const bracketFor = lv => [...brackets(rules)].filter(b => b.levels[0] <= lv).pop();
function match(cls, lv, seed) {
  const b = bracketFor(lv);
  const char = buildCharacter(rules, PLANS[cls].slice(0, lv), { seed, gearLevel: lv > 1 ? lv : null, gearRarity: lv >= 5 ? 'magic' : 'normal' });
  const w = createWorld(rules, { seed });
  const u = addPlayer(w, char, { at: L.heroAt });
  const M = createMatch(rules, w, { kind: 'waves', bracket: b, heroes: [u.id], seed, place: L });
  const keepIn = { x: L.centre[0], z: L.centre[1], r: L.floor - 6 };
  const xp0 = char.xp || 0;
  for (let t = 0; t < 1200; t += DT) {
    const inputs = matchInputs(w, M); inputs[u.id] = botInput(w, u, { dodge: true, dodgeSkill: 0.5, keepIn });
    const ev = step(w, DT, inputs);
    for (const m of w.units.values()) { const d = Math.hypot(m.x - L.centre[0], m.z - L.centre[1]); if (d > L.floor - 0.5) { const k = (L.floor - 0.5) / d; m.x = L.centre[0] + (m.x - L.centre[0]) * k; m.z = L.centre[1] + (m.z - L.centre[1]) * k; } }
    stepMatch(w, M, DT, ev);
    if (M.state === 'won' || M.state === 'lost') break;
  }
  const out = { bracket: b.id, won: M.state === 'won', xp: (char.xp || 0) - xp0, seconds: M.t + BETWEEN };
  endMatch(w, M);
  return out;
}
const arena = {};
for (const lv of LEVELS) {
  const rows = [];
  for (const [i, cls] of CLASSES.entries()) for (let r = 0; r < RUNS; r++) rows.push(match(cls, lv, 500 + lv * 101 + i * 13 + r));
  const xp = rows.reduce((a, x) => a + x.xp, 0), s = rows.reduce((a, x) => a + x.seconds, 0);
  arena[lv] = { bracket: rows[0].bracket, rate: per(xp, s), won: rows.filter(x => x.won).length / rows.length, minutes: s / rows.length / 60, xpPerMatch: Math.round(xp / rows.length) };
}

const rows = LEVELS.map(lv => {
  const w = world[lv] || [];
  const rate = w.length ? Math.round(w.reduce((a, x) => a + x.rate, 0) / w.length) : null;
  return { level: lv, world: rate, worldMinutes: w.length ? +(w.reduce((a, x) => a + x.minutes, 0) / w.length).toFixed(1) : null, arena: arena[lv].rate, bracket: arena[lv].bracket, arenaWon: arena[lv].won, ratio: rate ? +(rate / arena[lv].rate).toFixed(2) : null };
});
if (args.includes('--json')) { console.log(JSON.stringify({ rows, total: world.total }, null, 1)); process.exit(0); }
console.log('XP per hour (open world = quests + kills by the quest bot; arena = kill xp, + ' + BETWEEN + ' s between matches):');
console.log('level   world xp/h (min for the level)   arena xp/h (bracket, won)   world / arena');
for (const r of rows) console.log(`  ${String(r.level).padEnd(5)} ${String(r.world ?? '-').padStart(8)} (${r.worldMinutes ?? '-'} min)${' '.repeat(14)}${String(r.arena).padStart(7)} (${r.bracket}, ${Math.round(r.arenaWon * 100)}%)${' '.repeat(10)}${r.ratio ?? '-'}`);
for (const t of world.total) console.log(`  ${t.cls}: the Vale took ${Math.round(t.minutes)} min, ended at level ${t.level} (quest xp ${t.questXp}, kill xp ${t.killXp})`);
