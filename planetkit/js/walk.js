// Planet Kit — walking on the planet (M4). Pure: no three.js (the page, the tests and later the server run it).
//
//   const w = createWalker({ R, ground, deck, water, colliders, g })
//     ground(dir)          → metres above sea level of the DRAWN ground (js/drawnground.js)
//     deck(dir)            → null | metres above sea of a walkable surface above the ground there (a bridge deck, its
//                            ramps) — the feet stand on the higher of the two
//     water(dir, t)        → null | { level (m above sea), kind }   the water surface there (sea with its waves, a river)
//     colliders(pos, r)    → [{ kind: 'circle', c: [x, y, z], r, top } | { kind: 'box', c, E, U, S, half: [hx, hy, hz] }]
//                            things to walk round (trees, rocks, house walls), planet-centred, near pos within r metres
//   w.place(dir, heading)        stand at a spot (on the ground or the water)
//   w.step(dt, input, t)         input: { fwd, right (−1…1, camera-relative), yaw (the camera's heading), run, jump }
//   w.state → { pos (feet, planet-centred), heading, speed, vy, grounded, air, swim (0 dry … 1 swimming), wade, moving,
//               run, turn, on: 'ground' | 'deck' | 'water' }
//
// Rules: walk 1.6 m/s, run 5.2 m/s (the Tabard clips are matched to these by the hero); a step up of at most 0.55 m
// is climbed, anything higher stops you (rule: walk.js 0.6 m in Oathwild); slopes over ~40° slide you back; wading
// (water 0.35–1.3 m over the ground) slows you to 60 %; deeper you swim (the body floats with the head out, 1.4 m/s),
// no jumping in water; a jump is 4.2 m/s up. Heading = radians from north towards east (as the page's camera).

export const WALK = { walk: 1.6, run: 5.2, swim: 1.4, accel: 10, turn: 10, jump: 4.2, step: 0.55, wadeFrom: 0.35, swimFrom: 1.3, float: 1.3, radius: 0.32, maxSlope: 0.84 };

const len = v => Math.hypot(v[0], v[1], v[2]);
const nrm = v => { const l = len(v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** up / north / east at a point (the page camera's convention). */
export function localAxes(p) {
  const up = nrm(p);
  let n = [-up[1] * up[0], 1 - up[1] * up[1], -up[1] * up[2]];
  if (len(n) < 1e-6) n = [0, 0, up[1] > 0 ? -1 : 1];
  const north = nrm(n), east = crs(north, up);
  return { up, north, east };
}

export function createWalker({ R, ground, deck = () => null, water = () => null, colliders = () => [], g = 9.81, cfg = {} }) {
  const C = { ...WALK, ...cfg };
  const s = { pos: [0, 0, R], heading: 0, speed: 0, vel: [0, 0], vy: 0, grounded: true, air: false, swim: 0, wade: 0, moving: false, run: false, turn: 0, on: 'ground', h: 0 };

  /** What the feet stand on at a direction: { y (m above sea), on } — ground, a deck over it, or the water's top. */
  function support(dir, t, feetH) {
    const gy = ground(dir);
    let y = gy, on = 'ground';
    const dk = deck(dir);
    // a deck counts when the feet are near it (under a bridge you walk on the ground below)
    if (dk != null && dk > y && (feetH == null || feetH > dk - C.step - 0.2)) { y = dk; on = 'deck'; }
    const w = on === 'ground' ? water(dir, t) : null;
    return { y, gy, on, water: w };
  }

  function place(dir, heading = 0, t = 0) {
    const d = nrm(dir), sp = support(d, t, null);
    let y = sp.y;
    if (sp.water && sp.water.level - sp.y > C.swimFrom) y = sp.water.level - C.float;
    s.pos = d.map(v => v * (R + y)); s.h = y;
    s.heading = heading; s.vel = [0, 0]; s.vy = 0; s.grounded = true; s.air = false;
    classify(sp, y);
  }
  function classify(sp, feet) {
    const depth = sp.water ? Math.max(0, sp.water.level - sp.y) : 0;
    s.depth = depth;
    s.wade = depth > C.wadeFrom ? Math.min(1, (depth - C.wadeFrom) / (C.swimFrom - C.wadeFrom)) : 0;
    s.swim = depth > C.swimFrom && feet < sp.water.level - C.float + 0.3 ? 1 : (depth > C.swimFrom ? 0.5 : 0);
    s.on = s.swim >= 1 ? 'water' : sp.on;
  }

  function step(dt, inp = {}, t = 0) {
    dt = Math.min(dt, 0.1);
    const A = localAxes(s.pos);
    // the wanted velocity on the ground (north, east), from the camera's heading and the stick
    const f = inp.fwd || 0, r = inp.right || 0, mag = Math.min(1, Math.hypot(f, r));
    const swimming = s.swim >= 1, wading = s.wade > 0 && !swimming;
    s.run = !!inp.run && !swimming;
    const top = swimming ? C.swim : (s.run ? C.run : C.walk) * (wading ? 1 - 0.4 * s.wade : 1);
    let want = [0, 0];
    if (mag > 0.01) {
      const yaw = inp.yaw ?? s.heading, ch = Math.cos(yaw), sh = Math.sin(yaw);
      const n = f * ch - r * sh, e = f * sh + r * ch, l = Math.hypot(n, e);
      want = [n / l * top * mag, e / l * top * mag];
      // turn the body towards where it walks (the turn rate drives the hero's lean)
      const h1 = Math.atan2(want[1], want[0]);
      let dh = h1 - s.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const turn = Math.max(-C.turn * dt, Math.min(C.turn * dt, dh));
      s.heading += turn; s.turn = turn / dt;
    } else s.turn = 0;
    // ease the velocity towards the wanted one (slower in the air)
    const k = 1 - Math.exp(-(s.grounded || swimming ? C.accel : 1.5) * dt);
    s.vel[0] += (want[0] - s.vel[0]) * k; s.vel[1] += (want[1] - s.vel[1]) * k;
    // jump (on the ground or a deck, not in water)
    if (inp.jump && s.grounded && !swimming && !wading) { s.vy = C.jump; s.grounded = false; s.air = true; }

    // move along the sphere: the new point, then the things in the way push it back
    const move = [A.north[0] * s.vel[0] + A.east[0] * s.vel[1], A.north[1] * s.vel[0] + A.east[1] * s.vel[1], A.north[2] * s.vel[0] + A.east[2] * s.vel[1]];
    const r0 = len(s.pos);
    let p = [s.pos[0] + move[0] * dt, s.pos[1] + move[1] * dt, s.pos[2] + move[2] * dt];
    p = push(p, r0);
    let dir = nrm(p);
    // the ground under the new spot; a step too high (or a slope too steep) is a wall: stay put on that axis
    const feet0 = s.h;
    let sp = support(dir, t, feet0);
    if (s.grounded && sp.y - feet0 > C.step && !(sp.water && sp.water.level - sp.y > C.swimFrom)) {
      dir = nrm(s.pos); sp = support(dir, t, feet0); s.vel = [0, 0];
    }
    // height: fall with gravity, land on the support (or float at the water's top)
    let h = feet0 + s.vy * dt;
    s.vy -= g * dt;
    const floatY = sp.water && sp.water.level - sp.y > C.swimFrom ? sp.water.level - C.float : -Infinity;
    const floor = Math.max(sp.y, floatY);
    if (h <= floor || (s.grounded && h - floor < C.step + 0.05 && s.vy <= 0)) {
      // on the ground: follow it (down steps too, so walking downhill never floats)
      h = floor; s.vy = 0; s.grounded = true; s.air = false;
    } else { s.grounded = false; s.air = true; }
    if (floatY > sp.y && h < floatY + 0.3) { h = Math.max(h, floatY); if (s.vy < 0) s.vy = 0; s.grounded = false; s.air = false; }
    s.h = h;
    s.pos = dir.map(v => v * (R + h));
    s.speed = Math.hypot(s.vel[0], s.vel[1]);
    s.moving = s.speed > 0.15;
    classify(sp, h);
    return s;
  }

  /** Push a point out of every collider near it (circles and boxes, in the ground's plane). Twice: corners. */
  function push(p, r0) {
    for (let pass = 0; pass < 2; pass++) {
      const list = colliders(p, 3 + C.radius);
      if (!list || !list.length) break;
      const A = localAxes(p);
      for (const c of list) {
        const d = [p[0] - c.c[0], p[1] - c.c[1], p[2] - c.c[2]];
        if (c.kind === 'circle') {
          // only what stands at body height: a low rock you step onto is not a wall
          if (c.top != null && c.top - (len(p) - R) < C.step) continue;
          const x = dot(d, A.east), z = dot(d, A.north), l = Math.hypot(x, z), min = c.r + C.radius;
          if (l < min) { const k = (min - l) / (l || 1e-6); const ox = l ? x * k : min, oz = l ? z * k : 0; p = [p[0] + A.east[0] * ox + A.north[0] * oz, p[1] + A.east[1] * ox + A.north[1] * oz, p[2] + A.east[2] * ox + A.north[2] * oz]; }
        } else if (c.kind === 'box') {
          // in the box's own axes: x along E, z along S; its height along U
          const x = dot(d, c.E), y = dot(d, c.U), z = dot(d, c.S), hx = c.half[0] + C.radius, hz = c.half[2] + C.radius;
          if (y > c.half[1] - 0.05 || y < -c.half[1] - 2) continue;              // over it or far under it
          if (Math.abs(x) < hx && Math.abs(z) < hz) {
            const px = hx - Math.abs(x), pz = hz - Math.abs(z);
            const o = px < pz ? c.E.map(v => v * px * Math.sign(x || 1)) : c.S.map(v => v * pz * Math.sign(z || 1));
            p = [p[0] + o[0], p[1] + o[1], p[2] + o[2]];
          }
        }
      }
    }
    const l = len(p); return p.map(v => v / l * r0);
  }

  return { step, place, state: s, support, cfg: C };
}
