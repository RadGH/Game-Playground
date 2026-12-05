// Planet Kit — the world as the flight sim sees it: gravity bodies, the ground and the water (sea with a swell, rivers
// at their carved level, lakes at theirs). One factory for the page, the tests and (M5) the server, so they all fly the same world.
//   const env = makeEnv(BODIES, planetGen, moonGen)
import { makeSystem } from './system.js';
import { seaAt } from '../seawave.js';

export function makeEnv(BODIES, planetGen, moonGen) {
  const sys = makeSystem(BODIES);
  const R = BODIES.planet.radius;
  /** The sea's surface (m above sea level): the Water Kit's waves for that sea, the same numbers the water is drawn with
   *  (js/seawave.js; M3.5 — was a home-made swell). */
  const swell = (d, t) => seaAt(planetGen, d, t).level;
  void R;
  return {
    sys, cfg: BODIES.ship,
    ground: { planet: d => planetGen.heightAt(d, 0.5), moon: d => moonGen.heightAt(d, 0.5) },
    swell,
    water(body, d, t) {
      if (body !== 'planet') return null;
      const F = planetGen.features;
      if (F) {
        const lk = F.lakeNear?.(d); if (lk && lk.d < 0) return lk.level;          // a lake: flat at its level (no swell)
        const rv = F.riverNear(d); if (rv && rv.d < rv.width / 2) return rv.surface;
      }
      const h = planetGen.heightAt(d, 4);
      return h < 0 ? swell(d, t) : null;
    },
  };
}
