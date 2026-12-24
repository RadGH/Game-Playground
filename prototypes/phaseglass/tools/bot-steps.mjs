// Phaseglass: how long the bot takes on a level, over several seeds (the middle run, the worst, how many it finished).
//   node prototypes/phaseglass/tools/bot-steps.mjs [level id …]      (no ids = every level)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startState } from '../js/rules/levels.js';
import { solve } from './solver.mjs';

const book = JSON.parse(readFileSync(fileURLToPath(new URL('../data/levels.json', import.meta.url)), 'utf8'));
const ids = process.argv.slice(2), RUNS = 12;
export function botSteps(level, runs = RUNS, maxSteps = 6000) {
  const steps = [];
  for (let k = 0; k < runs; k++) { const r = solve(level, startState(level), { seed: 1 + k * 7919, maxSteps }); steps.push(r.solved ? r.steps : Infinity); }
  steps.sort((a, b) => a - b);
  return { mid: steps[runs >> 1], worst: steps[runs - 1], best: steps[0], won: steps.filter(Number.isFinite).length, runs };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const ch of book.chapters) for (const lv of ch.levels) {
    if (ids.length && !ids.includes(lv.id)) continue;
    const r = botSteps(lv);
    console.log(`${lv.id.padEnd(18)} middle ${String(r.mid).padStart(6)}   best ${String(r.best).padStart(5)}   worst ${String(r.worst).padStart(8)}   finished ${r.won} of ${r.runs}`);
  }
}
