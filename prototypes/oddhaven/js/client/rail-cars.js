// The cars on screen: nothing but the sim's trips, walked along the lanes (js/world/rails.js). No traffic rules live in the
// page. Between snapshots a car carries on at the speed the sim last gave it and is pulled gently back to the sim's number,
// so 4 updates a second look like 60. A car the sim reset jumps ahead faded; one that arrived or left the sent area fades out.
//
//   const rc = createRailCars({ rails, routes: id => route, types });
//   rc.apply(snap);  rc.step(dt, speed);  rc.cars;  rc.pose(car, out);  rc.stats();
import { railPose } from '../world/rails.js';

const FADE_OUT = 0.6;

export function createRailCars({ rails, routes, types, fallback = 'sedan' }) {
  const byTrip = new Map(), cars = [];
  let fakes = [];
  const lenOf = t => types.get(t)?.len ?? 4.5;
  const self = {
    get cars() { return fakes.length ? fakes : cars; }, byTrip,
    reset() { byTrip.clear(); cars.length = 0; },
    /** Budget test only: this many stand-still cars in a pile (the view places them). */
    pile(n, names = [...types.keys()]) { fakes = []; for (let i = 0; i < n; i++) { const type = names[i % names.length]; fakes.push({ id: -i - 1, type, len: lenOf(type), tint: i * 7, fade: 1, moved: 0, ghost: 0, fake: true }); } },
    unpile() { fakes = []; },
    /** A vehicle standing still somewhere, drawn but not a trip (the bridge test's truck; later, parked cars). */
    park({ type, x, y, z, yaw }) { const c = { id: `parked${cars.length}`, type, len: lenOf(type), tint: 3, fade: 1, moved: 0, ghost: 0, gone: 0, fixed: { x, y, z, yaw, pitch: 0 } }; cars.push(c); return c; },
    apply(snap) {
      const seen = new Set();
      for (const [id, model, route, s, v, flag, driver, car] of snap.cars) {
        seen.add(id);
        let c = byTrip.get(id);
        if (!c) {
          const r = routes(route); if (!r || !r.steps.length) continue;
          const type = types.has(model) ? model : fallback;
          c = { id, type, len: lenOf(type), tint: car >= 0 ? car * 13 + 5 : id, route, rail: rails.of(route, r), s, target: s, v, fade: 0.2, moved: 0, ghost: 0, flag: 0, driver, gone: 0 };
          byTrip.set(id, c); cars.push(c);
        }
        if (Math.abs(s - c.s) > 24) { c.s = s; c.fade = 0.3; }      // the reset rule moved it: no sliding through what stopped it
        c.target = s; c.v = v; c.flag = flag; c.ghost = flag === 2 ? 1 : 0; c.gone = 0;
      }
      for (const c of cars) if (!seen.has(c.id) && !c.gone && !c.fixed) c.gone = FADE_OUT;
    },
    step(dt, speed) {
      for (let i = cars.length - 1; i >= 0; i--) {
        const c = cars[i];
        if (c.fixed) continue;
        if (c.gone) {
          c.gone -= dt; c.fade = Math.min(c.fade, Math.max(0.05, c.gone / FADE_OUT));
          if (c.gone <= 0) { byTrip.delete(c.id); cars.splice(i, 1); continue; }
          // keep the last few metres of the drive going while it fades
          c.s = Math.min(c.rail.routeLength, c.s + c.v * dt * speed);
          continue;
        }
        const before = c.s;
        c.s += c.v * dt * speed;
        c.s += (c.target - c.s) * Math.min(1, dt * 3);
        c.s = Math.min(c.rail.routeLength, Math.max(0, c.s));
        c.moved += Math.abs(c.s - before);
        const want = c.flag === 2 ? 0.45 : 1;
        c.fade += (want - c.fade) * Math.min(1, dt * 3);
      }
    },
    pose(c, out = {}) {
      if (c.fixed) return Object.assign(out, c.fixed);
      railPose(c.rail, c.s, c.len, out);
      if (c.flag === 1) out.roll = Math.PI;
      return out;
    },
    stats() { let moving = 0, ghosts = 0; for (const c of cars) { if (c.v > 0.5) moving++; if (c.flag === 2) ghosts++; } return { cars: cars.length, moving, ghosts }; },
  };
  return self;
}
