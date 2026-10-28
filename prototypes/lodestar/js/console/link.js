// The console's one line to the world (PLAN §1.2): it sends commands (§3.3), is told the tick rate, and hands back
// frames (chunks + fields + hud + events). The console never changes game state itself.
//
// Today the other end is the STAND-IN world (js/console/stub/world.js) stepped on the main thread. When M1's worker
// (js/worker/sim-worker.js) speaks the frame protocol, a worker link with the same four methods replaces it here and
// nothing else in the console changes.

import { createStubSim } from './stub/world.js';
import { STUB_MATERIALS } from './stub/materials.js';

/** Merge several frames from one pump into one (latest hud/fields win, chunks and events add up). Pure. */
export function mergeFrames(frames) {
  if (!frames.length) return null;
  const out = { tick: 0, base: frames[0].base, size: frames[0].size, chunks: [], entMeta: [], events: [], fields: null, hud: null };
  for (const f of frames) {
    out.tick = f.tick; out.size = f.size || out.size;
    if (f.chunks) out.chunks.push(...f.chunks);
    if (f.entMeta) out.entMeta.push(...f.entMeta);
    if (f.events) out.events.push(...f.events);
    if (f.fields) out.fields = { ...(out.fields || {}), ...f.fields };
    if (f.hud) out.hud = f.hud;
  }
  return out;
}

export function createLink({ seed, cells, consoleData }) {
  const sim = createStubSim({ seed, cells, consoleData });
  let rate = 20, acc = 0, first = true;
  return {
    kind: 'stub', materials: STUB_MATERIALS, size: sim.size,
    send(cmd) { sim.send({ base: 'home', ...cmd }); },
    setRate(tps) { rate = tps; },
    get rate() { return rate; },
    get tick() { return sim.tick; },
    /** Advance by real time; returns the merged frame for this display frame (or null). Never more than 8 ticks a frame. */
    pump(dtMs) {
      const frames = [];
      if (first) { frames.push(sim.step()); first = false; }
      acc += Math.min(dtMs, 250) * rate / 1000;
      let n = Math.min(8, Math.floor(acc)); acc -= Math.floor(acc);
      while (n-- > 0) frames.push(sim.step());
      // paused: commands still get their answers (a refused event) without moving time
      if (!frames.length) { const f = sim.flush(); if (f) frames.push(f); }
      return mergeFrames(frames);
    },
    debug: sim,
  };
}
