// Cairnhollow — water, lava and fire on the grid (pure, PLAN §2.2).
//   stepFluid(g, kind, rng, ev, T)  one pass for water or lava: fall, then spread to lower neighbours; lava + water → obsidian
//   keepSources(g, spots, flood)    the river refilled at the west edge (higher in a flood), drained at the east; magma refilled
//   stepFire(g, rng, ev, hooks, T)  fire burns a few seconds, spreads a little to touching things that burn, water puts it out
// ev: an array the caller drains: { t: 'steam' | 'obsidian' | 'ignite' | 'burnt', cell }
import { W, D, H, N, F, FMAX, FL, M, S as ST, xOf, yOf, zOf , LAYER } from './consts.js';
// a shut floodgate holds water and lava like rock
const blk = (g, j) => g.mat[j] !== 0 || (g.struct[j] === ST.FLOODGATE && !!g.floodShut) || (g.struct[j] === ST.VAULT && !g.vaultOpen);

const SIDE = [1, -1, W, -W];

/** Lava and water meet: the lava cools into obsidian (or is gone if it was a trickle), the water boils away as steam. */
function meet(g, lavaCell, waterCell, ev) {
  const lava = g.fluid[lavaCell], water = g.fluid[waterCell];
  if (lava >= 2) { g.mat[lavaCell] = M.OBSIDIAN; ev.push({ t: 'obsidian', cell: lavaCell }); }
  g.fluid[lavaCell] = 0; g.fkind[lavaCell] = 0;
  const left = Math.max(0, water - lava);
  g.fluid[waterCell] = left; if (!left) g.fkind[waterCell] = 0;
  ev.push({ t: 'steam', cell: waterCell });
}

export function stepFluid(g, kind, rng, ev, T = {}) {
  const dry = T.evaporate ?? 0.004, cool = T.coolLava ?? 0.003, wander = T.wander ?? 0.3, wanderOne = T.wanderOne ?? 0.12;
  const flip = rng.next() < 0.5;
  let moved = 0;
  for (let y = 0; y < H; y++) {
    for (let zz = 0; zz < D; zz++) {
      const z = flip ? D - 1 - zz : zz;
      for (let xx = 0; xx < W; xx++) {
        const x = flip ? W - 1 - xx : xx;
        const i = (y * D + z) * W + x;
        if (g.fkind[i] !== kind || !g.fluid[i]) continue;
        if (blk(g, i)) { if (g.mat[i]) { g.fluid[i] = 0; g.fkind[i] = 0; } continue; }       // walled over (a shut floodgate keeps what is in it)
        // touching the other fluid (sides, above, below): they react
        const other = kind === F.WATER ? F.LAVA : F.WATER;
        let reacted = false;
        for (const o of [1, -1, W, -W, LAYER, -LAYER]) {
          const j = i + o; if (j < 0 || j >= N) continue;
          if ((o === 1 && x === W - 1) || (o === -1 && x === 0) || (o === W && z === D - 1) || (o === -W && z === 0)) continue;
          if (g.fkind[j] === other && g.fluid[j]) { if (kind === F.LAVA) meet(g, i, j, ev); else meet(g, j, i, ev); reacted = true; break; }
        }
        if (reacted || !g.fluid[i]) continue;
        // fall
        if (y > 0) {
          const b = i - LAYER;
          if (!blk(g, b) && (g.fkind[b] === kind || !g.fluid[b]) && g.fluid[b] < FMAX) {
            const m = Math.min(g.fluid[i], FMAX - g.fluid[b]);
            g.fluid[b] += m; g.fkind[b] = kind; g.fluid[i] -= m; moved += m;
            if (!g.fluid[i]) { g.fkind[i] = 0; continue; }
          }
        }
        // spread: one unit to each lower neighbour, in a shuffled order
        const a0 = g.fluid[i];
        const start = Math.floor(rng.next() * 4);
        let spread = false;
        for (let k = 0; k < 4 && g.fluid[i] > 0; k++) {
          const o = SIDE[(start + k) & 3];
          if ((o === 1 && x === W - 1) || (o === -1 && x === 0) || (o === W && z === D - 1) || (o === -W && z === 0)) continue;
          const j = i + o;
          if (blk(g, j) || (g.fluid[j] && g.fkind[j] !== kind)) continue;
          // a single unit only moves where it can fall next (so puddles settle instead of wandering)
          const lower = y > 0 && !blk(g, j - LAYER) && g.fluid[j - LAYER] < FMAX && (!g.fluid[j - LAYER] || g.fkind[j - LAYER] === kind);
          // a step of one level moves now and then (so a sloping surface keeps creeping until it is flat)
          const diff = g.fluid[i] - g.fluid[j];
          if (diff >= 2 || (diff === 1 && (lower || rng.next() < (g.fluid[i] === 1 ? wanderOne : wander)))) {
            g.fluid[j]++; g.fkind[j] = kind; g.fluid[i]--; moved++; spread = true;
          }
        }
        if (!g.fluid[i]) { g.fkind[i] = 0; continue; }
        // a still, shallow puddle dries up; a thin lava crust cools to stone
        if (!spread && a0 <= 1 && g.fluid[i] === 1) {
          if (kind === F.WATER && rng.next() < dry) { g.fluid[i] = 0; g.fkind[i] = 0; }
          else if (kind === F.LAVA && rng.next() < cool) { g.fluid[i] = 0; g.fkind[i] = 0; g.mat[i] = M.OBSIDIAN; ev.push({ t: 'obsidian', cell: i }); }
        }
      }
    }
  }
  return moved;
}

/** River in (fuller in a flood: the cells above the source fill too) and out; the magma sea stays full. */
export function keepSources(g, spots, flood = 0) {
  for (const i of spots.riverIn) {
    if (g.mat[i]) continue;
    g.fluid[i] = FMAX; g.fkind[i] = F.WATER;
    if (flood > 0) { const up = i + LAYER; if (!g.mat[up]) { g.fluid[up] = Math.min(FMAX, Math.max(g.fluid[up], Math.round(flood * FMAX))); g.fkind[up] = F.WATER; } }
  }
  for (const i of spots.riverOut) { g.fluid[i] = Math.min(g.fluid[i], 5); const up = i + LAYER; if (g.fkind[up] === F.WATER) g.fluid[up] = Math.max(0, g.fluid[up] - 2); if (!g.fluid[up]) g.fkind[up] = 0; }
  for (const i of spots.magma) if (!g.mat[i] && g.fkind[i] !== F.WATER) { g.fluid[i] = FMAX; g.fkind[i] = F.LAVA; }
}

/**
 * Fire. hooks: { burns(i) → true when something at i can burn (grass, a tree, wooden furniture, the wood store),
 * burnOut(i) (take away what burnt) }. g.fire[i] = fire steps left.
 */
export function stepFire(g, rng, ev, hooks, T = {}) {
  const spread = (T.fireSpread ?? 0.035) * (hooks.winter ? 0.5 : 1), fromLava = T.lavaIgnite ?? 0.05, last = [T.fireMin ?? 5, T.fireMax ?? 10];
  const lit = [];
  for (let i = 0; i < N; i++) {
    if (g.fire[i]) {
      if (g.fkind[i] === F.WATER && g.fluid[i]) { g.fire[i] = 0; ev.push({ t: 'doused', cell: i }); continue; }
      // rain on the surface (hooks.raining) shortens it
      g.fire[i] = Math.max(0, g.fire[i] - (hooks.raining && hooks.raining(i) ? 3 : 1));
      if (!g.fire[i]) { hooks.burnOut(i); g.flags[i] = (g.flags[i] & ~FL.GRASS) | FL.ASH; ev.push({ t: 'burnt', cell: i }); continue; }
      for (const o of [1, -1, W, -W, W + 1, W - 1, -W + 1, -W - 1, LAYER, -LAYER]) { const j = i + o; if (j >= 0 && j < N && !g.fire[j] && Math.abs(xOf(j) - xOf(i)) <= 1 && rng.next() < spread && hooks.burns(j)) lit.push(j); }
    } else if (g.fkind[i] === F.LAVA && g.fluid[i]) {
      for (const o of [1, -1, W, -W, LAYER]) { const j = i + o; if (j >= 0 && j < N && !g.fire[j] && Math.abs(xOf(j) - xOf(i)) <= 1 && rng.next() < fromLava && hooks.burns(j)) lit.push(j); }
    }
  }
  for (const j of lit) if (!g.fire[j] && !(g.fkind[j] === F.WATER && g.fluid[j])) { g.fire[j] = last[0] + Math.floor(rng.next() * (last[1] - last[0] + 1)); ev.push({ t: 'ignite', cell: j }); }
  return lit.length;
}

/** How much fluid is in the world (tests: water is never made from nothing except at sources). */
export function fluidTotal(g, kind) { let s = 0; for (let i = 0; i < N; i++) if (g.fkind[i] === kind) s += g.fluid[i]; return s; }
export const _test = { yOf, zOf };
