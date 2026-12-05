// Planet Kit — flying the ship on the review page: the pure flight sim (sim/ship.js) driven by keys, touch or the
// autopilot, time speed-up, the chase camera, and the numbers the HUD shows. Positions stay full precision; the page
// draws everything relative to the camera.
import { newShip, advance, rotate, airAt } from './sim/ship.js';
import { createAutopilot } from './sim/autopilot.js';
import { elements, conic } from './sim/orbit.js';

export const WARPS = [1, 4, 25, 100, 1000];
/** What the autopilot is doing, in plain words. */
export const PHASE_WORDS = {
  liftoff: 'Lifting off', ascent: 'Climbing to orbit', 'coast-ap': 'Coasting up to the top of the climb', circularize: 'Rounding out the orbit',
  orbit: 'In orbit', 'wait-phase': 'Waiting for the moon to line up', transfer: 'Burning for the moon', 'coast-moon': 'Coasting to the moon',
  correct: 'Aiming the pass over the moon', 'coast-pe': 'Falling towards the moon', capture: 'Braking into orbit round the moon',
  cruise: 'Cruise drive to the moon', deorbit: 'Leaving orbit', land: 'Coming in to land', landed: 'Landed', missed: 'Missed the moon',
};

export function createFlight({ env, site }) {
  const { sys } = env;
  const R = sys.planet.R;
  const groundR = (body, dir) => sys.bodies[body].R + env.ground[body](dir);
  // facing the site's heading (the launch site faces its town), the chase camera behind
  const headingVec = dir => { const up = dir; let e = [up[2], 0, -up[0]]; const el = Math.hypot(...e) || 1; e = e.map(v => v / el); const n = [up[1] * e[2] - up[2] * e[1], up[2] * e[0] - up[0] * e[2], up[0] * e[1] - up[1] * e[0]]; const h = site.heading || 0; return [0, 1, 2].map(k => Math.cos(h) * n[k] + Math.sin(h) * e[k]); };
  let ship = newShip({ body: 'planet', pos: site.dir.map(v => v * groundR('planet', site.dir)), heading: headingVec(site.dir) });
  const ctl = { throttle: 0, lift: 0, pitch: 0, yaw: 0, roll: 0, hold: null };
  const cam = { yaw: (site.heading || 0) + Math.PI * 0.92, pitch: 0.22, dist: 34, look: null };   // around the ship, in its local frame; look: 'moon' | 'planet' = from behind the ship towards that body
  let ap = null, apNext = 0, apOut = null, apGoal = null;
  let warpI = 0, steady = false, steadyNose = null;
  const ms = { pos: [0, 0, 0], vel: [0, 0, 0] };

  function bodyCentre(body, t = ship.t) { if (body === 'planet') return [0, 0, 0]; sys.moonState(t, ms); return ms.pos.slice(); }
  /** The ship's position from the planet's centre (world). */
  function shipWorld() { const c = bodyCentre(ship.body); return [c[0] + ship.p[0], c[1] + ship.p[1], c[2] + ship.p[2]]; }
  function altitude() { const r = Math.hypot(...ship.p); return r - groundR(ship.body, ship.p.map(v => v / r)); }
  /** Time speed-up allowed now: fast only when coasting above the air (or standing still). */
  let maxWarp = Infinity;                    // a shared room: 1 (owner: no time speed-up in multiplayer)
  function warpCap() {
    if (maxWarp <= 1) return 1;
    const thrust = ctl.throttle > 0 || ctl.lift !== 0;
    if (thrust && !ap) return 1;
    if (ship.landed && !thrust) return 25;
    if (airAt(ship, env) > 0 || altitude() < 70000) return 4;
    return WARPS[WARPS.length - 1];
  }
  const warp = () => Math.min(WARPS[warpI], warpCap());

  function startAutopilot(goal) { ap = createAutopilot(env, { goal }); apGoal = goal; apNext = 0; apOut = null; steady = false; }
  function stopAutopilot() { ap = null; apOut = null; apGoal = null; ctl.throttle = 0; ctl.lift = 0; ctl.hold = null; }

  /** One frame: input → controls → the sim for dt × warp seconds. */
  function update(dt, input = {}) {
    if (ap) {
      if (input.any) stopAutopilot();
      else {
        if (ship.t >= apNext || !apOut) { apOut = ap.update(ship); apNext = ship.t + apOut.dt; }
        Object.assign(ctl, { throttle: 0, lift: 0, pitch: 0, yaw: 0, roll: 0, hold: null }, apOut.ctl);
        if (apOut.done && (ap.phase === 'landed' || ap.phase === 'orbit')) { const keep = ap.phase; stopAutopilot(); apOut = { phase: keep, done: true }; }
        else if (apOut.failed) { stopAutopilot(); }
      }
    }
    if (!ap) {
      ctl.pitch = input.pitch || 0; ctl.yaw = input.yaw || 0; ctl.roll = input.roll || 0;
      if (input.throttle != null) ctl.throttle = Math.max(0, Math.min(1, input.throttle));
      ctl.lift = input.lift || 0;
      if (steady && !(ctl.pitch || ctl.yaw || ctl.roll)) ctl.hold = { nose: steadyNose || rotate(ship.q, [0, 0, 1]) };
      else { ctl.hold = null; steadyNose = steady ? rotate(ship.q, [0, 0, 1]) : null; }
    }
    // with the autopilot, it chooses how fast time goes (within what the flight allows)
    let w = warp();
    if (ap && apOut) w = Math.min(apOut.warp || 1, warpCap());
    let simDt = dt * w;
    if (ap && apOut && w > 1) simDt = Math.min(simDt, Math.max(dt, apNext - ship.t + 1e-6));   // never jump past a decision
    advance(ship, ctl, simDt, env);
    return w;
  }

  /** The chase camera: world position (full precision) and the point it looks at, plus the local up. */
  function camera() {
    const sw = shipWorld();
    const r = Math.hypot(...ship.p), up = ship.p.map(v => v / r);
    let east = [up[2], 0, -up[0]]; const el = Math.hypot(...east) || 1; east = east.map(v => v / el);   // (0,1,0) × up
    const north = [up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]];
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    let off = [0, 1, 2].map(k => (cp * (cy * north[k] + sy * east[k]) + sp * up[k]) * cam.dist);
    if (cam.look) {
      // stand behind the ship on the line from the body it is heading for, a little above: the body sits beyond the ship
      const b = bodyCentre(cam.look), d = [sw[0] - b[0], sw[1] - b[1], sw[2] - b[2]], dl = Math.hypot(...d) || 1;
      off = [0, 1, 2].map(k => (d[k] / dl * 0.97 + up[k] * 0.24) * cam.dist);
    }
    let pos = [sw[0] + off[0], sw[1] + off[1], sw[2] + off[2]];
    // never below the ground of the body we are near
    const c = bodyCentre(ship.body), rel = [pos[0] - c[0], pos[1] - c[1], pos[2] - c[2]], rr = Math.hypot(...rel);
    const min = groundR(ship.body, rel.map(v => v / rr)) + 1.5;
    if (rr < min) pos = [c[0] + rel[0] / rr * min, c[1] + rel[1] / rr * min, c[2] + rel[2] / rr * min];
    return { pos, target: sw, up };
  }

  function hud() {
    const B = sys.bodies[ship.body];
    const el = elements(B.mu, ship.p, ship.v);
    const r = Math.hypot(...ship.p), up = ship.p.map(v => v / r);
    const vs = ship.v[0] * up[0] + ship.v[1] * up[1] + ship.v[2] * up[2];
    return {
      body: ship.body, speed: Math.hypot(...ship.v), vs, alt: altitude(), altSea: r - B.R,
      ap: el.ap === Infinity ? null : el.ap - B.R, pe: el.pe - B.R, bound: el.e < 1, e: el.e,
      throttle: ctl.throttle, lift: ctl.lift, landed: ship.landed, air: airAt(ship, env), warp: warp(), warpWanted: WARPS[warpI],
      autopilot: apGoal, phase: ap ? ap.phase : apOut?.phase || null, phaseInfo: apOut?.info || '', t: ship.t, impact: ship.impact,
      hardLandings: ship.hardLandings, steady,
    };
  }
  /** Points of the current path round the current body (body-centred) + that body's centre. */
  function path() {
    const B = sys.bodies[ship.body];
    return { centre: bodyCentre(ship.body), points: conic(B.mu, ship.p, ship.v, 256, ship.body === 'planet' ? sys.moon.orbit.distance * 1.3 : sys.moon.soi) };
  }

  return {
    get ship() { return ship; }, set ship(s) { ship = s; }, ctl, cam, update, camera, hud, path, shipWorld, bodyCentre, altitude,
    setMaxWarp(n) { maxWarp = n; }, get maxWarp() { return maxWarp; },
    startAutopilot, stopAutopilot, get autopilot() { return ap; },
    warpUp() { warpI = Math.min(WARPS.length - 1, warpI + 1); }, warpDown() { warpI = Math.max(0, warpI - 1); }, setWarp(i) { warpI = Math.max(0, Math.min(WARPS.length - 1, i)); },
    toggleSteady() { steady = !steady; steadyNose = rotate(ship.q, [0, 0, 1]); return steady; },
    reset(dir = site.dir) { ship = newShip({ body: 'planet', pos: dir.map(v => v * groundR('planet', dir)), heading: headingVec(dir), t: ship.t }); stopAutopilot(); },
  };
}
