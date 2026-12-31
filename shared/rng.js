// mulberry32 seeded random numbers. Pure (pages, web workers, node). Generated worlds depend on the exact numbers:
// never change either function's output (shared/tests/rng.test.js holds the reference).

/** Same seed, same numbers. The seed is cut to 32 bits (seed >>> 0). Returns () => [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The older form that never cuts its running state back to 32 bits. Equal to mulberry32 for about the first
 * 4.9 million draws, then differs (the state outgrows exact whole numbers). Only for callers that always used it.
 */
export function mulberry32NoWrap(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
