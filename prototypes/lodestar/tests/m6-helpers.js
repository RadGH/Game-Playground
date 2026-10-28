// Shared helpers for the M6 (mana and spells) node tests: a flat base with the mana system installed, a refinery,
// training dummies that stand still, arming + casting, and running until a spell lands.
import { flat, run, hqOf } from './m3-helpers.js';
import { installMana } from '../js/sim/mana/index.js';

export { run, hqOf };

/** A flat grass base (`size` square) with mana installed. `refinery` raises one inside the HQ ring. `edit(d)` = odd knobs. */
export function manaBase({ size = 320, refinery = true, mana = null, edit = null, mat = 'grass', seed = 3 } = {}) {
  const sim = flat({ size, edit, mat, seed });
  const M = installMana(sim);
  // the training dummies stand still: M4's creatures walk and bite, which is not what a spell test is about
  if (sim.defence?.enemies) sim.defence.enemies.step = () => {};
  if (refinery) {
    const hq = hqOf(sim);
    const r = sim.buildings.place('mana_refinery', hq.fp.cx, hq.fp.cy + 36, { free: true, instant: true });
    if (!r.ok) throw new Error('refinery: ' + r.why);
  }
  if (mana != null) M.state.milli = Math.round(mana * 1000);
  sim.drainEvents();
  return { sim, M, hq: hqOf(sim) };
}

/** A wild creature standing still at cell (x, y). */
export function dummy(sim, x, y, hp = 100) {
  return sim.ents.add('enemy', { type: sim.defence ? 'skitter' : 'dummy', family: sim.defence ? 'skitterkin' : 'test', x: Math.round((x + 0.5) * 256), y: Math.round((y + 0.5) * 256), hp, hpMax: hp, team: 1, raid: null, target: null, still: true });
}

/** Arm, wait for the key, cast. Returns the cast's answer. */
export function castNow(sim, spell, x, y, x2, y2) {
  const a = sim.send({ t: 'arm', spell });
  if (!a.ok) return a;
  run(sim, sim.mana.cfg.arm.ticks);
  return sim.send({ t: 'cast', spell, x, y, x2, y2 });
}

/** Run until the latest cast has landed (plus `after` ticks). */
export function untilLanded(sim, after = 0) {
  const a = sim.mana.state.active[sim.mana.state.active.length - 1];
  const left = a ? Math.max(0, a.landAt - sim.tick) + 1 : 1;
  run(sim, left + after);
}

export function paintDisc(sim, x, y, r, mat) { sim.send({ t: 'dev.paint', x, y, r, mat }); sim.routeVer++; }
