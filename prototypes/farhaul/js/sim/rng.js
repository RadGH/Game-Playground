// Farhaul — seeded random (docs/haulroad.md §14.1: js/sim is pure — seeded random, `now` passed in). Never Math.random
// in js/sim: the browser worker and the co-op server must roll the same numbers from the same seed.
// Same generator as Larkfield's js/sim/rng.js (mulberry32 + an FNV-1a seed hash).
//
//   createRng(seed)        r.next() 0..1 · r.int(a, b) inclusive · r.range(a, b) · r.state() (resume with createRng(state))
//   hashSeed(...parts)     any strings / numbers → one unsigned 32-bit seed
//   roll(state, fn)        use the world's own stream (state.rng) and write its new position back

export function createRng(seed = 1) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    range: (a, b) => a + next() * (b - a),
    state: () => s,
  };
}

export function hashSeed(...parts) {
  let h = 0x811C9DC5;
  const text = parts.map(p => String(p)).join('␟');
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 16; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16;
  return h >>> 0;
}

/** Run fn with the world's random stream, then save where the stream got to (so a save resumes it exactly). */
export function roll(state, fn) {
  const r = createRng(state.rng);
  const out = fn(r);
  state.rng = r.state();
  return out;
}
