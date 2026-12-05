// Planet Kit — the autopilot: flies the ship from the ground into orbit, across to the moon and down onto it, using only
// the controls a player has (throttle, lift, a pose to turn to). It is the scripted flight of the tests and the
// "Take me there" buttons of the review page. Pure (no three.js); it reads the ship, it never moves it.
//
//   const ap = createAutopilot(env, { goal: 'orbit' | 'moon' | 'land', orbitAlt: 100000 })
//   const { ctl, dt, phase, warp, done, failed } = ap.update(ship)   // call again after about `dt` sim seconds
//
// The plan of a moon trip (all on the equator plane, where the moon goes round):
//   lift off on the four lift thrusters → climb east on the main engine, tipping over with height (the air steers the
//   ship along its nose) → coast to the top of the climb → burn sideways into a 100 km circle → wait until the moon is
//   ~111° ahead → burn until the far point reaches the moon's distance (a Hohmann transfer, ~7 hours) → inside the
//   moon's sphere, nudge the closest pass to 30–80 km → at the closest point, burn backwards into an orbit → burn the
//   orbit's speed off → fall, braking on the main engine, then turn level and settle on the lift thrusters.
import { elements, timeToAp, timeToPe, dot, cross, len, norm, scale, sub, add } from './orbit.js';
import { rotate } from './ship.js';

const flat = (v, up) => sub(v, scale(up, dot(v, up)));

export function createAutopilot(env, { goal = 'moon', orbitAlt = 100000, cruise = env.cfg?.cruiseAccel ?? 0 } = {}) {
  const { sys, cfg } = env;
  const P = sys.planet, M = sys.moon;
  let phase = 'start', info = '';
  const out = (ctl, dt, warp = 1, extra = {}) => ({ ctl, dt, warp, phase, info, ...extra });

  function local(s) {
    const B = sys.bodies[s.body];
    const r = len(s.p), up = scale(s.p, 1 / r);
    const ground = env.ground[s.body](up);
    let east = cross([0, 1, 0], up); if (len(east) < 1e-6) east = [1, 0, 0]; east = norm(east);
    const vr = dot(s.v, up), vh = flat(s.v, up);
    return { B, r, up, east, alt: r - B.R - ground, altSea: r - B.R, vr, vh, g: B.mu / (r * r) };
  }

  /** Braking all the way down: main engine against the motion while fast, then level on the lift thrusters. */
  function landing(s, L) {
    const speed = len(s.v);
    if (L.alt > 2500 && (speed > 70 || L.alt > 4000)) {
      // brake on the main engine, nose against the motion: enough to stop by ~1.2 km above the ground
      const a = cfg.mainAccel - L.g;
      const stopDist = (speed * speed) / (2 * Math.max(1, a * 0.75));
      const burn = stopDist > L.alt - 1200 || len(L.vh) > 25;
      return out({ throttle: burn ? 1 : 0, hold: { nose: scale(norm(s.v), -1), up: L.up } }, 0.05, L.alt > 4000 ? 4 : 1, { sub: burn ? 'braking' : 'falling' });
    }
    // level, lift thrusters: aim for a sink rate that slows towards the ground, lean against any sideways drift
    const vd = -Math.max(1.2, Math.min(45, L.alt * 0.06 + 0.8));
    const want = ((vd - L.vr) * 1.2 + L.g) / cfg.liftAccel;
    const tilt = add(L.up, scale(L.vh, -0.06));
    const fwd = flat(rotate(s.q, [0, 0, 1]), L.up);
    return out({ throttle: 0, lift: Math.max(-1, Math.min(1, want)), hold: { nose: len(fwd) > 1e-3 ? fwd : L.east, up: norm(tilt), rate: 2.2 } }, 0.05, L.alt > 600 ? 4 : 1, { sub: 'settling' });
  }

  function update(s) {
    const L = local(s);
    const el = elements(L.B.mu, s.p, s.v);
    if (phase === 'start') phase = goal === 'land' ? 'land' : (s.landed ? 'liftoff' : 'ascent');

    if (phase === 'land') {
      if (s.landed) { phase = 'landed'; return out({}, 1, 1, { done: true }); }
      return landing(s, L);
    }
    if (phase === 'liftoff') {
      if (L.alt > 80 && L.vr > 8) phase = 'ascent';
      return out({ lift: 1, hold: { nose: L.east, up: L.up } }, 0.1);
    }
    if (phase === 'ascent') {
      const k = Math.min(1, Math.max(0, (L.altSea - 400) / 42000));
      const elev = (78 * Math.pow(1 - k, 0.75)) * Math.PI / 180;            // nose above the horizon, tipping east
      const nose = add(scale(L.up, Math.sin(elev)), scale(L.east, Math.cos(elev)));
      const apAlt = el.ap - P.R;
      if (apAlt >= orbitAlt && L.altSea > 20000) { phase = 'coast-ap'; }
      return out({ throttle: 1, lift: L.alt < 2000 ? 0.4 : 0, hold: { nose, rate: 1.0 } }, 0.1, 1);
    }
    if (phase === 'coast-ap') {
      const apAlt = el.ap - P.R;
      if (L.altSea < 70000 && apAlt < orbitAlt * 0.98) { phase = 'ascent'; return update(s); }
      const tAp = timeToAp(el, P.mu);
      const vAp = el.h / el.ap, vc = Math.sqrt(P.mu / el.ap);
      const tb = Math.max(0, vc - vAp) / cfg.mainAccel;
      if (tAp < tb / 2 + 1 || el.vr < 0) { phase = 'circularize'; return update(s); }
      const pro = norm(s.v);
      return out({ hold: { nose: pro } }, Math.max(0.1, Math.min(30, (tAp - tb / 2) / 8)), L.altSea > 70000 ? 100 : 4);
    }
    if (phase === 'circularize') {
      const peAlt = el.pe - P.R;
      if (peAlt > orbitAlt * 0.92 || el.e < 0.004 || el.ap - P.R > orbitAlt * 1.6) {
        // to the moon: the cruise drive (a steady push all the way, no waiting for the moon to line up) when the ship has one
        phase = goal === 'orbit' ? 'orbit' : cruise > 0 ? 'cruise' : 'wait-phase';
        return out({ hold: { nose: norm(s.v) } }, 0.5, 1, goal === 'orbit' ? { done: true } : {});
      }
      const pro = norm(flat(s.v, L.up));
      const rem = Math.sqrt(P.mu / L.r) - len(L.vh);
      return out({ throttle: Math.max(0.05, Math.min(1, rem / 15)), hold: { nose: pro } }, 0.05, 1);
    }
    if (phase === 'orbit') return out({ hold: { nose: norm(s.v) } }, 5, 1000, { done: true });

    if (phase === 'cruise') {
      // the cruise drive (PLAN "Long trips": no time speed-up in multiplayer): fly straight at a point 60 km over the moon's
      // near side, pushing at the cruise strength — speed up half way, turn, slow down the other half — and arrive
      // nearly at rest beside it; gravity is pushed against on the way. ~20–40 minutes to Ossel instead of ~7 hours.
      const ms = sys.moonState(s.t);
      const onMoon = s.body === 'moon';
      const pw = onMoon ? add(s.p, ms.pos) : s.p, vw = onMoon ? add(s.v, ms.vel) : s.v;   // world (planet-centred)
      const fromMoon = norm(sub(pw, ms.pos));
      const target = add(ms.pos, scale(fromMoon, M.R + 60000));
      let d = sub(target, pw); const dist = len(d), vrel = sub(vw, ms.vel);
      // the planet in the way (the moon on its far side): go round it first, through a point high over the planet half way
      // round towards the moon; straight at the moon once the line is clear
      const u = norm(d), along = -dot(pw, u), close = len(add(pw, scale(u, Math.max(0, Math.min(dist, along)))));
      if (!onMoon && close < P.R + 400000) {
        let m = add(norm(pw), norm(target)); if (len(m) < 0.2) m = norm(cross(norm(pw), [0, 1, 0]));
        d = sub(scale(norm(m), P.R + 1500000), pw);
      }
      if (onMoon && dist < 60000 && len(vrel) < 150) { phase = 'capture'; return update(s); }
      const aMax = cruise, vdes = Math.min(Math.sqrt(2 * aMax * 0.45 * dist), 40000);   // (brake on 45 %: margin for the turn)
      const want = scale(norm(d), vdes);            // (round the planet: full speed on through the waypoint — dist is still the moon's)
      const g = scale(L.up, -L.g);                                     // the pull of the body the ship is in
      // first hold against gravity (never sink into the air), then use what is left to close the speed gap in ~6 s
      const hold = scale(g, -1), rem = Math.max(0, aMax - len(hold));
      let steer = scale(sub(want, vrel), 1 / 6);
      if (!onMoon && L.altSea < 90000 && L.vr < 0) steer = add(steer, scale(L.up, -L.vr / 3));
      const sl = len(steer); if (sl > rem) steer = scale(steer, rem / sl);
      const acc = add(hold, steer);
      info = `${Math.round(dist / 1000)} km to go · ${Math.round(len(vrel))} m/s`;
      // (alone, time may still run faster on the way — 25×; in a shared room the server keeps it at 1×)
      return out({ throttle: Math.min(1, len(acc) / cfg.mainAccel), hold: { nose: norm(acc), rate: 1.5 } }, dist > 300000 ? 0.5 : 0.05, dist > 300000 ? 25 : 1, { dist });
    }
    if (phase === 'wait-phase') {
      // the moon must lead the ship by (180° − how far it moves during the ~7 h trip)
      const ms = sys.moonState(s.t);
      const ang = p => Math.atan2(-p[2], p[0]);
      let phi = ang(ms.pos) - ang(s.p); phi = ((phi % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      const r1 = L.r, r2 = M.orbit.distance, at = (r1 + r2) / 2;
      const tTrans = Math.PI * Math.sqrt(at * at * at / P.mu);
      const want = Math.PI - M.orbit.rate * tTrans;
      let gap = phi - want; if (gap < 0) gap += 2 * Math.PI;                      // shrinks as the ship catches up
      const rel = (2 * Math.PI / el.period) - M.orbit.rate;                         // how fast the gap closes
      info = `${(gap * 180 / Math.PI).toFixed(1)}° to go`;
      if (gap < 0.004) { phase = 'transfer'; return update(s); }
      const tLeft = gap / rel;
      return out({ hold: { nose: norm(s.v) } }, Math.max(0.05, Math.min(60, tLeft / 6)), tLeft > 300 ? 1000 : tLeft > 30 ? 50 : 4);
    }
    if (phase === 'transfer') {
      if (el.ap >= M.orbit.distance * 1.0 || el.e >= 1) { phase = 'coast-moon'; return out({ hold: { nose: norm(s.v) } }, 1, 1); }
      return out({ throttle: 1, hold: { nose: norm(s.v) } }, 0.05, 1);
    }
    if (phase === 'coast-moon') {
      if (s.body === 'moon') { phase = 'correct'; return update(s); }
      if (el.vr < 0 && L.r < M.orbit.distance * 0.9 && s.t > 0) { phase = 'missed'; return out({}, 1, 1, { failed: 'missed the moon' }); }
      return out({ hold: { nose: norm(s.v) } }, 60, 1000);
    }
    // ---------------------------------------------------------------- at the moon
    if (s.body !== 'moon' && phase !== 'landed' && phase !== 'cruise') return out({}, 1, 1, { failed: `left the moon's sphere during ${phase}` });
    if (phase === 'correct') {
      const peAlt = el.pe - M.R;
      if (peAlt >= 30000 && peAlt <= 80000) { phase = 'coast-pe'; return update(s); }
      // push square to the motion, away from (raise) or towards (lower) the moon
      const vhat = norm(s.v);
      const out1 = norm(sub(s.p, scale(vhat, dot(s.p, vhat))));
      const dir = peAlt < 30000 ? out1 : scale(out1, -1);
      return out({ throttle: 0.25, hold: { nose: dir, rate: 2 } }, 0.05, 1, { pe: peAlt });
    }
    if (phase === 'coast-pe') {
      const tPe = timeToPe(el, M.mu);
      const vPe = el.h / el.pe, vc = Math.sqrt(M.mu / el.pe);
      const tb = Math.max(0, vPe - vc) / cfg.mainAccel;
      if (tPe < tb / 2 + 1 || el.vr >= 0) { phase = 'capture'; return update(s); }
      return out({ hold: { nose: scale(norm(s.v), -1) } }, Math.max(0.1, Math.min(60, (tPe - tb / 2) / 8)), tPe > 600 ? 1000 : tPe > 60 ? 50 : 4);
    }
    if (phase === 'capture') {
      if (el.e < 0.03 || (el.e < 1 && el.ap - M.R < 150000)) { phase = 'deorbit'; return update(s); }
      return out({ throttle: 1, hold: { nose: scale(norm(s.v), -1) } }, 0.05, 1);
    }
    if (phase === 'deorbit') {
      if (len(L.vh) < 30) { phase = 'land'; return update(s); }
      return out({ throttle: 1, hold: { nose: scale(norm(L.vh), -1) } }, 0.05, 1);
    }
    if (phase === 'landed') return out({}, 1, 1, { done: true });
    return out({}, 1, 1, { failed: `unknown phase ${phase}` });
  }
  return { update, get phase() { return phase; }, set phase(p) { phase = p; } };
}

/**
 * Fly a whole programme without a screen (tests, and the page's "jump ahead"): returns { ship, log, ok, reason }.
 * `stepTo` = how often (sim seconds) to ask the autopilot at most.
 */
export function flyProgramme(ship, env, ap, { maxTime = 200000, onPhase = null, advance } = {}) {
  const log = [];
  let last = '', res;
  const t0 = ship.t;
  while (ship.t - t0 < maxTime) {
    res = ap.update(ship);
    if (res.phase !== last) { log.push({ t: Math.round(ship.t), phase: res.phase, body: ship.body, alt: Math.round(len(ship.p) - env.sys.bodies[ship.body].R) }); last = res.phase; onPhase?.(res.phase, ship); }
    if (res.failed) return { ship, log, ok: false, reason: res.failed };
    if (res.done && (ap.phase === 'landed' || ap.phase === 'orbit')) return { ship, log, ok: true };
    advance(ship, res.ctl, res.dt, env);
  }
  return { ship, log, ok: false, reason: `ran out of time in ${last}` };
}
