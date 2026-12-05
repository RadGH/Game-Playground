// Planet Kit — the two bodies as physics: gravity strength, where the moon is at any time, and its sphere of influence
// (inside it the moon's pull takes over from the planet's: "patched conics", as in KSP). Pure; same numbers everywhere.
//
//   const sys = makeSystem(BODIES)
//   sys.planet / sys.moon      { id, R, mu (= g·R²), soi (moon only) }
//   sys.moonState(t)           { pos, vel } of the moon's centre around the planet's, t in sim seconds
//
// The moon goes round the planet on a circular orbit in the planet's equator plane (incline 0 in M2: a launch from near
// the equator reaches it without a plane change), the same way a ship launched east goes round.

import { dsincos } from './dmath.js';

export function makeSystem(B) {
  const P = B.planet, M = B.moon;
  const planet = { id: 'planet', R: P.radius, mu: P.gravity * P.radius * P.radius, air: P.air, kind: 'planet' };
  const moon = { id: 'moon', R: M.radius, mu: M.gravity * M.radius * M.radius, kind: 'moon' };
  const d = M.orbit.distance;
  const n = Math.sqrt(planet.mu / (d * d * d));                // radians a second
  moon.soi = d * Math.pow(moon.mu / planet.mu, 0.4);           // Laplace sphere of influence
  moon.soi = Math.round(moon.soi);                              // a round number: the same everywhere
  moon.orbit = { distance: d, rate: n, period: 2 * Math.PI / n, phase: M.orbit.phase };
  const incl = M.orbit.incline || 0;
  const [si, ci] = dsincos(incl);
  /** The moon's centre (planet-centred) and velocity at sim time t. */
  function moonState(t, out = { pos: [0, 0, 0], vel: [0, 0, 0] }) {
    const th = M.orbit.phase + n * t;
    const [s, c] = dsincos(th);
    // in the x/z plane, going round the same way as a ship launched east (angular momentum along +y), tilted about x
    const x = d * c, z = -d * s, vx = -d * n * s, vz = -d * n * c;
    out.pos[0] = x; out.pos[1] = -z * si; out.pos[2] = z * ci;
    out.vel[0] = vx; out.vel[1] = -vz * si; out.vel[2] = vz * ci;
    return out;
  }
  return { planet, moon, bodies: { planet, moon }, moonState };
}
