// Jellybean Jar CPU: eyeballs the pile like a person — its guess is the true size off by a random share (about a third
// at Family, a sixth at Normal, a tenth at Tricky; bigger piles are no harder in share). It types for a while, then
// presses OK. (The count is in the drawing everyone sees; the CPU only uses it as "what an eye would estimate".)
import { by, gauss, clamp } from '../cpu-kit.js';

export function createCpu(c) {
  const sk = c.skill, mem = {}, spread = by(sk, [0.3, 0.17, 0.11]);
  return {
    tick(v) {
      const g = v.g; if (!g || g.phase !== 'guess' || !g.n) return;
      if (mem.r !== g.round) { mem.r = g.round; mem.at = v.t + 4 + c.rng() * by(sk, [12, 9, 7]); mem.done = false; }
      if (mem.done || v.t < mem.at) return;
      mem.done = true;
      const guess = Math.round(clamp(g.n * Math.exp(gauss(c.rng) * spread), 1, 9999));
      v.act('guess', { n: guess, ok: true });
    },
  };
}
