// Oathwild — the Grand Arena in Larkford (owner report #296, 2026-12-10: "The arena itself should be moved to the initial
// town, instead of being its own separate map you have to travel to … Move the arena to the main map, as well as the
// board and arena master and vendors"). Before, a House Kit arena building stood by the town and its gate took you to a
// separate arena map with another layout; now the arena you see from the road IS the arena you fight in: the same
// layout code the old arena map used (js/world/arena-place.js arenaLayout: sand, podium wall, stands, the Heroes' Gate
// passage, monster gates, the champions' balcony, torches, banners, the crowd), at the map place `larkford_arena`
// (data/map.json: `at`, a `flat` pad, `paint` sand, and `arena` = the layout numbers, centred on `at`). The court in
// front of its gate (the Arena Master, the bracket board, the vendors) is a small town on the town planner
// (data/towns.json `arena_court`). The world room runs the arena mode (server/arena.js) next to the open world.
// Pure (no three.js): the server's colliders and the page's drawing read the same layout (lessons rule 22).
//
//   arenaGateOf(W)   → the layout ({ centre, floor, gates, heroAt, boxes, seats, … , board, near }) or null
//   addArenaGate(W)  → W.arena = the layout; its walls join W.data.placements.boxes (js/game/ground.js) once;
//                      W.data.placements.arenaLayout = the layout (render/world.js draws it with render/arena-draw.js)
import { arenaLayout } from './arena-place.js';

export const ARENA_PLACE = 'larkford_arena';

export function arenaGateOf(W) {
  const p = W?.terrain?.places?.[ARENA_PLACE];
  if (!p?.arena?.wall) return null;
  const cfg = { ...p.arena, centre: p.at };
  const L = arenaLayout(cfg, (x, z) => W.terrain.heightAt(x, z));
  // who counts as "at the arena" (the match panel, the arena's messages, who walks onto the sand at Start): inside its
  // outer wall or in the court in front of its gate
  L.near = cfg.near || cfg.outer.r + 45;
  L.place = ARENA_PLACE;
  return L;
}

export function addArenaGate(W) {
  if (W.arena !== undefined) return W.arena;
  const L = arenaGateOf(W);
  W.arena = L;
  if (L) {
    const P = W.data.placements;
    P.boxes = [...(P.boxes || []), ...L.boxes.map(b => ({ ...b, id: ARENA_PLACE, kind: 'arena wall' }))];
    P.arenaLayout = L;                                   // the page draws it from here (render/arena-draw.js)
  }
  return L;
}

/** Is a point at the arena (inside its outer wall or in its court)? */
export const atArena = (L, x, z) => !!L && Math.hypot(x - L.centre[0], z - L.centre[1]) <= (L.near || 120);
