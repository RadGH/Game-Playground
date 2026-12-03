// Larkfield — trailers (PLAN §2.6 "Trailers", brainstorm-tech §3.4). PURE, import-free except tune. A one-axle follower:
// the hitch eye rides on the tow's hitch and the axle trails behind it (the classic single-axle trailer: each step the axle
// is pulled straight toward the new hitch point). The angle between tow and trailer is capped at trailer.jackknifeMax
// (80°): past it the trailer is held at the cap and the caller slows the tow (`capped`) instead of folding.
//
//   trailerSpec(data, kind)                    → { tongue, axle, L (axle → eye), size, centre, crates, logs, animals, hitches }
//   newTrailer(data, kind, { id, at, yaw })    a parked trailer (at = the bed centre on the ground)
//   eyeOf(t, sp) / axleOf(t, sp)               world [x, z] of the hitch eye / the axle
//   followTrailer(t, sp, hitch [x, z], towYaw, maxRad) → { angle (tow − trailer, rad), capped }
//   articulation(towYaw, t)                    the angle between them, −π..π
//   jackknifeMax(data)                         the cap in radians
//   placeOnHitch(t, sp, hitch, yaw)            snap a trailer so its eye sits on a hitch (hitching)
import { tune } from './clock.js';

export const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const fwd = yaw => [Math.sin(yaw), Math.cos(yaw)];

export function trailerSpec(data, kind) {
  const r = data?.implements?.[kind];
  if (!r || r.kind !== 'trailer') return null;
  return { kind, tongue: r.tongue, axle: r.axle ?? 0, L: r.tongue - (r.axle ?? 0), size: r.size, centre: r.centre ?? 0, crates: r.crates || 0, logs: r.logs || 0, animals: r.animals || 0, hitches: r.hitches || [] };
}
export const jackknifeMax = data => tune(data, 'trailer.jackknifeMax', 80) * Math.PI / 180;

export function newTrailer(data, kind, { id, at = [0, 0, 0], yaw = 0 } = {}) {
  if (!trailerSpec(data, kind)) throw new Error(`not a trailer: ${kind}`);
  return { id: id || kind, kind, pos: at.slice(), yaw, hitchedTo: null, logs: 0, animals: [] };
}
export function eyeOf(t, sp) { const f = fwd(t.yaw); return [t.pos[0] + f[0] * sp.tongue, t.pos[2] + f[1] * sp.tongue]; }
export function axleOf(t, sp) { const f = fwd(t.yaw); return [t.pos[0] + f[0] * sp.axle, t.pos[2] + f[1] * sp.axle]; }
export const articulation = (towYaw, t) => wrap(towYaw - t.yaw);

function setFromAxle(t, sp, ax, yaw) { const f = fwd(yaw); t.yaw = yaw; t.pos[0] = ax[0] - f[0] * sp.axle; t.pos[2] = ax[1] - f[1] * sp.axle; }

/** Move a hitched trailer after its tow moved: the eye on the hitch, the axle pulled toward it, the angle capped. */
export function followTrailer(t, sp, hitch, towYaw, maxRad) {
  const ax = axleOf(t, sp);
  let dx = hitch[0] - ax[0], dz = hitch[1] - ax[1];
  const d = Math.hypot(dx, dz) || 1;
  let yaw = Math.atan2(dx / d, dz / d);
  let phi = wrap(towYaw - yaw), capped = false;
  if (Math.abs(phi) > maxRad) { yaw = wrap(towYaw - Math.sign(phi) * maxRad); phi = Math.sign(phi) * maxRad; capped = true; }
  const f = fwd(yaw);
  setFromAxle(t, sp, [hitch[0] - f[0] * sp.L, hitch[1] - f[1] * sp.L], yaw);
  return { angle: phi, capped };
}

/** Hitching: the trailer keeps its heading and slides so its eye sits on the hitch (it was within reach). */
export function placeOnHitch(t, sp, hitch) {
  const e = eyeOf(t, sp);
  t.pos[0] += hitch[0] - e[0]; t.pos[2] += hitch[1] - e[1];
}
