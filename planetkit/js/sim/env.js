// Planet Kit — the world as the flight sim sees it: gravity bodies, the ground and the water (sea with a swell, rivers
// at their carved level). One factory for the page, the tests and (M5) the server, so they all fly the same world.
//   const env = makeEnv(BODIES, planetGen, moonGen)
import { makeSystem } from './system.js';
import { dsin } from './dmath.js';

export function makeEnv(BODIES, planetGen, moonGen) {
  const sys = makeSystem(BODIES);
  const R = BODIES.planet.radius;
  /** The sea's swell (m), the same everywhere for the same place and time: two long, slow waves. */
  const swell = (d, t) => 0.32 * dsin((d[0] * 0.83 + d[2] * 0.55) * R / 46 - t * 0.8) + 0.18 * dsin((d[1] * 0.6 - d[0] * 0.8) * R / 23 - t * 1.3);
  return {
    sys, cfg: BODIES.ship,
    ground: { planet: d => planetGen.heightAt(d, 0.5), moon: d => moonGen.heightAt(d, 0.5) },
    swell,
    water(body, d, t) {
      if (body !== 'planet') return null;
      const F = planetGen.features;
      if (F) { const rv = F.riverNear(d); if (rv && rv.d < rv.width / 2) return rv.surface; }
      const h = planetGen.heightAt(d, 4);
      return h < 0 ? swell(d, t) : null;
    },
  };
}
