// Tower City — a bot that plays a run in node, for tuning, tests and the leaderboard limits.
//   node tools/bot.mjs [level] [seed] [--skill 0..1] [--verbose]
// It drops when the hanging piece is over the spot it wants (the middle of the tower's top, a little toward the
// lower side when the top is uneven), slowest near the end of the swing. Skill 1 waits for a good moment; skill 0
// drops at the first chance near the middle.
import { readFileSync } from 'node:fs';
import { createSim } from '../js/sim/sim.js';
import { createBuilder } from '../js/rules/autobuild.js';

const here = new URL('../', import.meta.url);
export const loadData = () => ({
  book: JSON.parse(readFileSync(new URL('data/levels.json', here), 'utf8')),
  data: JSON.parse(readFileSync(new URL('data/pieces.json', here), 'utf8')),
  tuning: Object.fromEntries(Object.entries(JSON.parse(readFileSync(new URL('data/tuning.json', here), 'utf8'))).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, v.value])),
});

/** Play one run -> { sim, result, log }. The builder (js/rules/autobuild.js) picks a flat spot and drops over it. */
export function playRun({ levelId = 'plain', seed = 1, skill = 0.9, width = 40, maxSeconds = 1500, tuning = null, onStep = null } = {}) {
  const { book, data, tuning: T } = loadData(), level = book.levels.find(l => l.id === levelId), TT = { ...T, ...(tuning || {}) };
  const sim = createSim({ level, book, data, tuning: TT, seed }), build = createBuilder({ skill, width });
  while (!sim.result && sim.state.tick < maxSeconds * 60) { build(sim, TT); const ev = sim.step(); onStep?.(sim, ev); }
  return { sim, result: sim.result, log: sim.log };
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('bot.mjs')) {
  const [levelId = 'plain', seedArg = '1'] = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const skill = Number(process.argv.find(a => a.startsWith('--skill='))?.slice(8) ?? 0.9), verbose = process.argv.includes('--verbose');
  const t0 = Date.now();
  const { result, sim } = playRun({ levelId, seed: Number(seedArg), skill, onStep: verbose ? (s, ev) => { for (const e of ev) if (!['land', 'hook'].includes(e.type)) console.log((s.state.tick / 60).toFixed(1), e.type, e.kind || e.why || '', e.pieces ? e.pieces.join(',') : ''); } : null });
  console.log(JSON.stringify({ ...result, score: undefined }, null, 0));
  console.log('ms', Date.now() - t0, 'structure', sim.structure().length, 'bonds', sim.bonds().length, 'omega', sim.state.omega.toFixed(2), 'zeta', sim.state.zeta.toFixed(3));
}
