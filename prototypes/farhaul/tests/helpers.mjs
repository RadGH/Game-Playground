// Shared setup for the Farhaul sim tests: the real data files, a sim, and a world with one player standing still.
import { readFileSync } from 'node:fs';
import { createSim } from '../js/sim/sim.js';

const read = name => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));

const pieces = JSON.parse(readFileSync(new URL('../../../buildkit/data/pieces.json', import.meta.url), 'utf8'));
const presets = JSON.parse(readFileSync(new URL('../../../drivekit/data/vehicles.json', import.meta.url), 'utf8'));

/** Fresh copies of the data files (items, tuning, recipes, towns, vehicles), the Build Kit's pieces and Drive Kit's presets (tests may turn knobs on their copy). */
export function loadData() {
  return { items: read('items.json'), tuning: read('tuning.json'), recipes: read('recipes.json'), towns: read('towns.json'), vehicles: read('vehicles.json'), levels: read('levels.json'), nodes: read('nodes.json'), maplayers: read('maplayers.json'), pieces: structuredClone(pieces), presets: structuredClone(presets) };
}

/** The data with some tuning values changed: knob(data, { 'tree.hpPerLog': 5 }). */
export function knob(data, values) {
  const tuning = structuredClone(data.tuning);
  for (const [k, v] of Object.entries(values)) tuning[k].value = v;
  return { ...data, tuning };
}

/** A sim plus a little driver that keeps one state and a running clock. */
export function setup({ data = loadData(), ground = null, ...opts } = {}) {
  const sim = createSim(data, { ground });
  let state = sim.newWorld({ seed: 1234, debug: true, ...opts });
  const run = {
    sim,
    data,
    get state() { return state; },
    set state(s) { state = s; },
    get p() { return state.players.p1; },
    now: 0,
    /** Apply one command for p1 at the current clock; returns the events. */
    do(type, fields = {}) {
      const out = sim.apply(state, { type, now: run.now, player: 'p1', ...fields });
      state = out.state;
      return out.events;
    },
    wait(ms) { run.now += ms; return run.do('tick'); },
  };
  return run;
}

export const ofType = (events, type) => events.filter(e => e.type === type);
export const refusal = events => events.find(e => e.type === 'refused')?.reason ?? null;

/** A flat ground at height y (no water) for build tests; dips: [{ x, z, r, depth }] carve round holes in it. */
export function flatGround(y = 0, dips = []) {
  return {
    heightAt: (x, z) => { let h = y; for (const d of dips) if (Math.hypot(x - d.x, z - d.z) < d.r) h = Math.min(h, y - d.depth); return h; },
    waterAt: () => null,
  };
}
