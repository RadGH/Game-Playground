// Dig and Haul: a plain bot that plays through the game's own controls (the stick and act()), never by reaching into
// the state. firstLine(): dig to the first seam, lay a belt under the lumps, a lift up the shaft and a belt to the
// intake. Run by the node tests; `node prototypes/dighaul/tools/bot.mjs [--seed 1]` prints what it did.
import { W, G, HQ } from '../js/sim/defs.js';

const cell = (x, y) => y * W + x;
function hold(sim, ix, iy, until, max = 20) { sim.setInput(ix, iy); for (let n = 0; n < max * 30 && !until(sim.S.m); n++) sim.step(); sim.setInput(0, 0); for (let n = 0; n < 12; n++) sim.step(); }

export function firstLine(sim) {
  const S = sim.S, log = [], sx = HQ.start[0], row = G + 3;
  hold(sim, 0, 1, m => m.y >= row && m.mode === 'idle'); log.push(`dug down to row ${S.m.y - G + 1}`);
  hold(sim, -1, 0, m => m.x <= 16 && m.mode === 'idle'); log.push(`drilled the seam: ${S.lumps} lumps on the floor`);
  let ok = 0;
  for (let x = 16; x < sx; x++) ok += sim.act('place', 'belt', cell(x, row), 1) ? 1 : 0;            // under the lumps, toward the shaft
  for (let y = row; y >= HQ.y; y--) ok += sim.act('place', 'lift', cell(sx, y), 1) ? 1 : 0;         // up the shaft, tipping right
  for (let y = row; y >= HQ.y; y--) ok += sim.act('place', 'rail', cell(sx, y)) ? 1 : 0;
  for (let x = sx + 1; x < HQ.intakes[0]; x++) ok += sim.act('place', 'belt', cell(x, HQ.y), 1) ? 1 : 0;   // along the top to the intake
  log.push(`${ok} pieces placed, ${S.hq.credits} credits left`);
  for (let n = 0; n < 40 * 30; n++) sim.step();
  log.push(`${S.stats.delivered} delivered, ${S.lumps} still lying`);
  return log;
}

if (process.argv[1] && process.argv[1].endsWith('bot.mjs')) {
  const { newSim } = await import('../tests/helpers.mjs');
  const seed = process.argv.includes('--seed') ? +process.argv[process.argv.indexOf('--seed') + 1] : 1;
  const sim = newSim({ seed }); for (const line of firstLine(sim)) console.log(line);
  console.log(`credits ${sim.S.hq.credits}, stock`, sim.S.hq.stock);
}
