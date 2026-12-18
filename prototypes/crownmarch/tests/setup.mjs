// Crownmarch — the shared set-up for node tests and tools (R3): the March built once, every data file read, a fresh sim
// with the fighting rules (an empire seat, optionally its Warrior), and helpers to run it.
//   import { makeSim, data } from './setup.mjs'
//   const { S, seat, run, W } = makeSim({ hero: true, T: { waves: 0 } })
import { readFileSync } from 'node:fs';
import { buildMarch, loadMarchKits } from '../js/sim/march.js';
await loadMarchKits();
import { createSim, STEP } from '../js/sim/sim.js';

const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
export const data = {
  spec: read('../data/march.json'), kinds: read('../data/units.json'), buildings: read('../data/buildings.json'), ages: read('../data/ages.json'),
  foes: read('../data/foes.json'), rules: read('../data/combat.json'), research: read('../data/research.json'), heroes: read('../data/heroes.json'), items: read('../data/items.json'), quests: read('../data/quests.json'), keep: read('../data/keep.json'),
  tuning: JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url), 'utf8'), (k, v) => (v && typeof v === 'object' && 'value' in v ? v.value : v)),
};
delete data.kinds._doc; delete data.foes._doc;
export { STEP };
let M0 = null;
/** The March (built once and shared unless fresh: a test that builds walls gets its own). */
export function march(fresh = false) { if (fresh || !M0) { const M = buildMarch(data.spec); if (!fresh) M0 = M; return M; } return M0; }

/**
 * A sim with the R3 rules. opts: { hero (add the seat's Warrior at the Crossing), empire (an empire seat, default true),
 * T (tuning over the defaults), seed, fresh (own March, default true) }.
 * → { S, M, seat, W, run(secs), hero }
 */
export function makeSim({ hero = false, empire = true, T = {}, seed = 5, fresh = true, rules = data.rules, research = data.research, heroClass = 'warrior', heroType = null, r6 = true, r7 = true } = {}) {
  const M = march(fresh);
  const S = createSim({ march: M, kinds: data.kinds, tuning: { ...data.tuning, ...T }, seed, data: data.buildings, ages: data.ages, foes: data.foes, rules, research, heroes: r6 ? data.heroes : null, items: r6 ? data.items : null, quests: r7 ? data.quests : null, keep: data.keep });
  const seat = S.addSeat({ empire });
  const h = hero ? S.addHero(seat, heroClass, null, heroType) : null;
  const run = secs => { for (let k = 0; k < Math.round(secs / STEP); k++) S.step(); };
  return { S, M, seat, W: S.works, run, hero: h };
}
