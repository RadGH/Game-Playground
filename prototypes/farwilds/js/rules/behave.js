// Far Wilds C2 — monsters that fight differently (data/behave.json): chargers, burrowers, fliers, casters, swarmers.
// Pure: which way a monster fights, its numbers, and the small sums each way needs; js/client/behave.js plays them
// beside Oathwild's sim. The ONE reader of data/behave.json.
//
//   behaveOf(D, id)            → { kind, K (the way's numbers), M (the monster's own row) } | null   (id = a roster id)
//   statsFor(D, id)            → { scale, hp, dmg, speed }   what spawning it changes
//   between(range, r)          → a number inside [lo, hi] (r 0..1)
//   swarmBonus(K, others)      → the share added to a swarmer's blows with `others` swarmers round its target
//   inLine(from, dir, len, width, x, z) → is (x, z) inside a charge lane?
//   KINDS                      the five ways, in the order the codex lists them

export const KINDS = Object.freeze(['charger', 'burrower', 'flier', 'caster', 'swarmer']);

export function behaveOf(D, id) {
  const M = D.behave?.monsters?.[id]; if (!M) return null;
  const K = D.behave.kinds[M.behave]; if (!K) return null;
  return { kind: M.behave, K, M };
}

export function statsFor(D, id) {
  const B = behaveOf(D, id);
  if (!B) return { scale: 1, hp: 1, dmg: 1, speed: 1 };
  return { scale: B.M.scale ?? 1, hp: B.M.hp ?? 1, dmg: B.M.dmg ?? 1, speed: B.kind === 'swarmer' ? (B.K.speed ?? 1) : (B.M.speed ?? 1) };
}

export const between = (range, r) => (Array.isArray(range) ? range[0] + (range[1] - range[0]) * r : range);

export function swarmBonus(K, others) { return Math.min(K.max ?? 0.5, Math.max(0, others) * (K.per ?? 0.1)); }

export function inLine(from, dir, len, width, x, z) {
  const dx = x - from[0], dz = z - from[1];
  const along = dx * dir[0] + dz * dir[1], side = Math.abs(-dx * dir[1] + dz * dir[0]);
  return along >= -0.5 && along <= len + 0.5 && side <= width / 2 + 0.4;
}
