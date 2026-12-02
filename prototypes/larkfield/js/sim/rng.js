// Seeded random for the Larkfield sim (PLAN §2: js/sim is pure — seeded random, `now` passed in). Never Math.random
// in js/sim or js/world: the Worker, the server and every co-op client must roll the same numbers.
//
//   const r = createRng(seed)          r.next() 0..1 · r.int(a, b) inclusive · r.range(a, b) · r.pick(list)
//                                      r.chance(p) · r.shuffle(list) (a copy) · r.weighted([[item, w]…]) · r.state()
//   hashSeed(...parts)                 any strings / numbers → one 32-bit seed (FNV-1a, then mixed)
//   daySeed(farmSeed, year, season, day)   the seed for one game day (talk picks, deals, forage spots…)
//   tileSeed(farmSeed, i, j)           the per-tile quality seed (§2.3 `seed` array)
//   forkRng(seed, label)               an independent stream for one system: forkRng(daySeed(...), 'forage')

/** mulberry32: small, fast, good enough for games; the same numbers on every JavaScript engine. */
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
    chance: p => next() < p,
    pick: list => list[Math.floor(next() * list.length)],
    shuffle(list) { const out = list.slice(); for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; },
    weighted(pairs) {
      const total = pairs.reduce((n, [, w]) => n + Math.max(0, w), 0);
      let x = next() * total;
      for (const [item, w] of pairs) { x -= Math.max(0, w); if (x < 0) return item; }
      return pairs.length ? pairs[pairs.length - 1][0] : undefined;
    },
    /** The current position, to save and resume a stream exactly (createRng(r.state()) continues it). */
    state: () => s,
  };
}

/** Any strings / numbers → one unsigned 32-bit seed. */
export function hashSeed(...parts) {
  let h = 0x811C9DC5;
  const text = parts.map(p => String(p)).join('␟');
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 16; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16;
  return h >>> 0;
}

export const SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);

/** The seed of one game day. */
export const daySeed = (farmSeed, year, season, day) => hashSeed('day', farmSeed, year, season, day);
/** The per-tile quality seed (PLAN §2.3). */
export const tileSeed = (farmSeed, i, j) => hashSeed('tile', farmSeed, i, j);
/** An independent stream for one system from a parent seed. */
export const forkRng = (seed, label) => createRng(hashSeed(seed, label));
