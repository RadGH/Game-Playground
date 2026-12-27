// Eugene Drive — freight trains on the mapped main lines, drawn with Transit Kit's own rolling stock (a six-axle road
// diesel and its freight cars, instanced). The main lines (world.json rail: no yards or sidings) are joined end to end
// into long runs; one train works each long run near you, back and forth, slowing for curves. Pure movement here; the
// look and the car sizes are the kit's (Transit Kit kinds.json "freight": car length, gap).
//
//   const T = createTrains({ THREE, scene, world })
//   T.update(dt, x, z) · T.setOn(on) · T.stats()
import { decodeLine } from '../world/format.js';
import { createTrainLayer } from '../../../../transitkit/js/trains.js';
import { kindOf } from '../../../../transitkit/js/kinds.js';
import { joinRuns, along } from '../world/rail.js';

const TILE = 16, NEAR = 3200;

export function createTrains({ THREE, scene, world }) {
  const K = kindOf('freight'), carLen = K.carLength * TILE, gap = (K.carGap || 0.05) * TILE;
  const runs = joinRuns(world.rail.map(([, p]) => decodeLine(p, 3)));
  const holder = new THREE.Group(); holder.name = 'trains'; holder.scale.setScalar(TILE); scene.add(holder);
  const layer = createTrainLayer(THREE, holder);
  const CARS = ['loco', 'loco', 'boxcar', 'hopper', 'hopper', 'tanker', 'boxcar', 'container', 'hopper', 'tanker', 'boxcar', 'hopper', 'container', 'boxcar'];
  const trains = runs.slice(0, 4).map((run, k) => ({ run, d: run.length * (0.2 + 0.25 * k), dir: k % 2 ? -1 : 1, v: 0, top: 14 + k * 2, wait: 0, cars: CARS }));
  let on = true;
  return {
    runs, trains,
    update(dt, px, pz) {
      if (!on) { layer.update([]); return; }
      const poses = [];
      for (const T of trains) {
        // near you only (a train far away is not drawn but keeps its place)
        const head = along(T.run, T.d);
        const near = Math.hypot(head.x - px, head.z - pz) < NEAR;
        // speed: slower in curves (the heading change over the next 60 m), a pause at each end, then back
        const ahead = along(T.run, T.d + T.dir * 60), bend = Math.abs(Math.atan2(Math.sin(ahead.h - head.h), Math.cos(ahead.h - head.h)));
        const want = T.wait > 0 ? 0 : T.top * (bend > 0.35 ? 0.45 : bend > 0.15 ? 0.7 : 1);
        T.v += Math.max(-1.2 * dt, Math.min(0.5 * dt, want - T.v));
        if (T.wait > 0) T.wait -= dt;
        T.d += T.dir * T.v * dt;
        const span = T.cars.length * (carLen + gap);
        if (T.d > T.run.length - 5 || T.d < span + 5) { T.dir = T.d > T.run.length / 2 ? -1 : 1; T.d = Math.max(span + 5, Math.min(T.run.length - 5, T.d)); T.v = 0; T.wait = 40; }
        if (!near) continue;
        T.cars.forEach((car, i) => {
          const c = T.d - T.dir * (i * (carLen + gap) + carLen / 2), p = along(T.run, c), f = along(T.run, c + carLen / 2), b = along(T.run, c - carLen / 2);
          const h = Math.atan2(f.z - b.z, f.x - b.x) + (T.dir < 0 ? Math.PI : 0);
          poses.push({ kind: 'freight', model: car, x: p.x / TILE, y: (p.y + 0.35) / TILE, z: p.z / TILE, heading: h, pitch: Math.atan2(f.y - b.y, carLen) * (T.dir < 0 ? -1 : 1) });
        });
      }
      layer.update(poses);
    },
    setOn(v) { on = v; },
    stats: () => ({ runs: runs.length, longest: Math.round(runs[0]?.length || 0), trains: trains.length }),
  };
}
