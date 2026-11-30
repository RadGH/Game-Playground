// Oathwild — the Grand Arena by Larkford (owner report #186, 2026-11-29: "Add the arena to the starting town so it is no
// longer a separate gamemode and just an alternate way to level up"). The building is the House Kit's arena piece
// (housekit/js/arena.js — the kit stays the reusable building kit); this file only passes it data: where it stands is
// the map place `larkford_arena` (data/map.json: `at`, a `flat` pad the terrain levels and trees keep off, and
// `arena.facing`), and walking into its gate is the travel point `larkford-arena-gate` (data/regions/index.json) to the
// region `arena` — the arena place (js/world/arena-place.js) run as one more region room of the same world.
// Pure (no three.js): the server's colliders and the page's drawing read the same description (lessons rule 22).
//
//   arenaGateOf(W)   → the kit's description ({ parts, boxes, gate, frame, radius }) or null when the map has no arena
//   addArenaGate(W)  → adds its walls to W.data.placements.boxes (js/game/ground.js) once; W.arenaGate and
//                      W.data.placements.arenaGate = the description
import { describeArena } from '../../../../housekit/js/arena.js';

export const ARENA_PLACE = 'larkford_arena';

export function arenaGateOf(W) {
  const p = W?.terrain?.places?.[ARENA_PLACE];
  if (!p) return null;
  const y = W.terrain.heightAt(p.at[0], p.at[1]);
  return describeArena({ at: p.at, facing: p.arena?.facing || 0, y, radius: p.arena?.radius, height: p.arena?.height });
}

export function addArenaGate(W) {
  if (W.arenaGate !== undefined) return W.arenaGate;
  const A = arenaGateOf(W);
  W.arenaGate = A;
  if (A) {
    const P = W.data.placements;
    // the kit's { at, w, d, yaw } in ground.js's { x, z, hw, hd, facing } (the same turn)
    P.boxes = [...(P.boxes || []), ...A.boxes.map(b => ({ kind: b.kind, id: ARENA_PLACE, x: b.at[0], z: b.at[1], hw: b.w / 2, hd: b.d / 2, facing: b.yaw, y0: b.y0, y1: b.y1 }))];
    P.arenaGate = A;                                   // the page draws it from here (render/arena-gate-draw.js)
  }
  return A;
}
