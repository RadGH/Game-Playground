// Drive Kit — the test track: a ground source (heightAt) plus static obstacles, for the review page and the tests.
//
//   const T = createTrack({ at: [ox, oz] })   the track around (ox, oz) — far from 0 proves the local origin works
//   T.heightAt(x, z)                         smooth analytic ground (the heightfield patch samples it every 2 m)
//   T.statics                                [{ kind: box | cylinder | sphere, at, half | r + halfH, quat, look }]
//   T.spots                                  named places: { start, bumps, ramp, slope30, slope50, rocks, logs, moguls }
//                                            each { at: [x, z], yaw, about }
//   T.zones                                  rectangles for drawing the ground's colours { x0, z0, x1, z1, kind }
//
// Layout (metres from the centre; +z south, +x east): the start pad at the middle; east: a bump strip (0.25 m bumps every
// 6 m) then a kicker ramp (2.2 m high, steep drop); north: two climbs side by side, 30° and 50°, with a flat top; west:
// moguls (rolling 1 m humps); south: a rock garden, then a log pile across the lane.
const D2R = Math.PI / 180;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createTrack({ at = [0, 0], base = 0 } = {}) {
  const [ox, oz] = at;
  function local(x, z) {
    let h = 0;
    // a gentle bowl so the pad is the low point (nothing rolls away forever)
    const r = Math.hypot(x, z); h += Math.max(0, r - 170) * 0.25;
    // east: the bump strip x 24..84, |z| < 7
    if (x > 24 && x < 84 && Math.abs(z) < 9) h += 0.25 * (0.5 - 0.5 * Math.cos((x - 24) * 2 * Math.PI / 6)) * smooth(9, 6, Math.abs(z));
    // east: a kicker ramp x 100..114 up to 2.2 m, then a drop to the ground over 2 m
    if (x > 100 && x < 118 && Math.abs(z) < 9) {
      const up = x < 114 ? (x - 100) / 14 * 2.2 : 2.2 * (1 - smooth(114, 116.5, x));
      h += up * smooth(9, 7, Math.abs(z));
    }
    // north: two climbs (z decreasing = north). 30° lane x -30..-6, 50° lane x 6..30; climb from z = -40 to the top
    for (const [x0, x1, deg] of [[-30, -6, 30], [6, 30, 50]]) {
      if (x > x0 - 4 && x < x1 + 4 && z < -40) {
        const side = smooth(x0 - 4, x0, x) * smooth(x1 + 4, x1, x);
        const rise = Math.min(-40 - z, 16) * Math.tan(deg * D2R);
        h += rise * side;
      }
    }
    // west: moguls x -110..-40, |z| < 30
    if (x < -40 && x > -110 && Math.abs(z) < 30) h += 0.9 * Math.max(0, Math.sin(x * 0.42) * Math.sin(z * 0.42)) * smooth(-40, -46, x) * smooth(-110, -104, x) * smooth(30, 24, Math.abs(z));
    return h + base;
  }
  // rocks (south, z 30..60) and a log pile across the lane (z 80..88)
  const statics = [];
  let s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 16; i++) {
    const x = -12 + rnd() * 24, z = 30 + rnd() * 30, r = 0.35 + rnd() * 0.45;
    statics.push({ kind: 'sphere', at: [ox + x, local(x, z) + r * 0.35, oz + z], r, look: 'rock' });
  }
  for (let i = 0; i < 5; i++) {
    const r = 0.22 + (i % 2) * 0.06, z = 80 + i * 1.7;
    const q = [0, 0, Math.sin(Math.PI / 4), Math.cos(Math.PI / 4)];        // a cylinder's axis is y: lay it along x
    statics.push({ kind: 'cylinder', at: [ox, local(0, z) + r * 0.7, oz + z], r, halfH: 4.5, quat: q, look: 'log' });
  }
  statics.push({ kind: 'cylinder', at: [ox, local(0, 82.5) + 0.62, oz + 82.5], r: 0.22, halfH: 4.5, quat: [0, 0, Math.sin(Math.PI / 4), Math.cos(Math.PI / 4)], look: 'log' });
  const spot = (x, z, yaw, about) => ({ at: [ox + x, oz + z], yaw, about });
  return {
    at, statics,
    heightAt: (x, z) => local(x - ox, z - oz),
    spots: {
      start: spot(0, 0, Math.PI / 2, 'The start pad'),
      bumps: spot(16, 0, Math.PI / 2, 'Bumps: 0.25 m every 6 m'),
      ramp: spot(88, 0, Math.PI / 2, 'Kicker ramp: 2.2 m'),
      slope30: spot(-18, -38, Math.PI, 'Climb: 30°'),
      slope50: spot(18, -38, Math.PI, 'Climb: 50°'),
      moguls: spot(-36, 0, -Math.PI / 2, 'Moguls'),
      rocks: spot(0, 22, 0, 'Rock garden'),
      logs: spot(0, 70, 0, 'Log pile'),
    },
    zones: [
      { kind: 'bumps', x0: ox + 24, z0: oz - 9, x1: ox + 84, z1: oz + 9 },
      { kind: 'ramp', x0: ox + 100, z0: oz - 9, x1: ox + 117, z1: oz + 9 },
      { kind: 'climb', x0: ox - 34, z0: oz - 62, x1: ox - 2, z1: oz - 40 },
      { kind: 'climb', x0: ox + 2, z0: oz - 62, x1: ox + 34, z1: oz - 40 },
      { kind: 'moguls', x0: ox - 110, z0: oz - 30, x1: ox - 40, z1: oz + 30 },
      { kind: 'rocks', x0: ox - 14, z0: oz + 28, x1: ox + 14, z1: oz + 62 },
      { kind: 'logs', x0: ox - 5, z0: oz + 77, x1: ox + 5, z1: oz + 90 },
    ],
  };
}
