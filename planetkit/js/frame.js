// Planet Kit — a local ground frame: a flat x / y / z frame (metres, x east, y up, z south — what every kit expects)
// laid on the planet at one spot, so the Biome Kit, Tree Kit, House Kit, Net Kit and Fauna Kit work unchanged on a
// curved world (PLAN.md §2.7: at 600 km radius the ground drops 2.7 cm over a 180 m town). Each near-ground piece (a
// chunk of forest, a town) has its own frame anchored at its middle; the page moves the frame relative to the camera.
//
//   const F = makeFrame(gen, dir, { spacing })   // spacing: the finest drawn ground's metres between points
//   F.O, F.E, F.U, F.S          origin (planet-centred, full precision) and the unit east / up / south axes
//   F.toWorld(x, y, z) / F.toLocal([X, Y, Z])
//   F.dirAt(x, z)                the unit direction from the planet's centre under a local spot
//   F.groundAt(x, z)             local y of the DRAWN ground (the finest patches, sea level over the sea)
//   F.trueGroundAt(x, z)         local y of the ground itself (below sea level under the sea)
//   F.biomeAt(x, z)              the Biome Kit biome there (null on the sea)
//   F.waterAt(x, z)              null | { kind: 'river' | 'lake' | 'sea', surface (local y), depth (m) }
//   F.avoid(x, z, pad = 0)       true on a river (with its banks), a lake (with its shore), a road, inside a town, or on the sea
//   F.matrixElements(cam)        16 numbers (column-major) placing the frame relative to the camera (for a THREE.Matrix4)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = a => { const l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export function makeFrame(gen, dir, { spacing = 0.5, origin = null } = {}) {
  const R = gen.R, planet = gen.kind === 'planet';
  const U = nrm(dir);
  let E = crs([0, 1, 0], U); if (dot(E, E) < 1e-12) E = [1, 0, 0]; E = nrm(E);
  const S = crs(E, U);                                           // east × up = south
  const h3 = [0, 0, 0];
  const hAt = d => { gen.heights(d[0], d[1], d[2], spacing, h3); return h3[0]; };
  const h0 = origin ?? hAt(U);
  const O = [U[0] * (R + h0), U[1] * (R + h0), U[2] * (R + h0)];
  const toWorld = (x, y, z) => [O[0] + E[0] * x + U[0] * y + S[0] * z, O[1] + E[1] * x + U[1] * y + S[1] * z, O[2] + E[2] * x + U[2] * y + S[2] * z];
  const toLocal = P => { const d = [P[0] - O[0], P[1] - O[1], P[2] - O[2]]; return [dot(d, E), dot(d, U), dot(d, S)]; };
  const dirAt = (x, z) => nrm(toWorld(x, 0, z));
  /** Local y where the vertical line through (x, z) meets the sphere of radius R + h(direction): three corrections. */
  function heightLine(x, z, clampSea) {
    const p = toWorld(x, 0, z), pu = dot(p, U), pp = dot(p, p);
    let t = 0;
    for (let it = 0; it < 3; it++) {
      const q = [p[0] + U[0] * t, p[1] + U[1] * t, p[2] + U[2] * t], ql = Math.sqrt(dot(q, q));
      let h = hAt([q[0] / ql, q[1] / ql, q[2] / ql]); if (clampSea && planet) h = Math.max(0, h);
      const r = R + h;
      t = -pu + Math.sqrt(Math.max(0, pu * pu - pp + r * r));
    }
    return t;
  }
  const groundAt = (x, z) => heightLine(x, z, true);
  const trueGroundAt = (x, z) => heightLine(x, z, false);
  const F = gen.features;
  const biomeAt = (x, z) => { const d = dirAt(x, z); return gen.biomeAt(d[0], d[1], d[2]); };
  function waterAt(x, z) {
    const d = dirAt(x, z);
    if (F?.lakeNear) {
      const lk = F.lakeNear(d);
      if (lk && lk.d < 0) { const p = toWorld(x, 0, z), pu = dot(p, U), pp = dot(p, p), r = R + lk.level; return { kind: 'lake', surface: -pu + Math.sqrt(Math.max(0, pu * pu - pp + r * r)), depth: lk.level - hAt(d), lake: lk.lake.id }; }
    }
    if (F) {
      const rv = F.riverNear(d);
      if (rv && rv.d < rv.width / 2 + 2) { const y = trueGroundAt(x, z), top = y + (rv.surface - hAt(d)); return { kind: 'river', surface: top, depth: rv.surface - hAt(d), width: rv.width }; }
    }
    if (planet && hAt(d) < 0) return { kind: 'sea', surface: groundAt(x, z), depth: -hAt(d) };
    return null;
  }
  function avoid(x, z, pad = 0) {
    const d = dirAt(x, z);
    if (planet && hAt(d) < 0.3) return true;
    if (!F) return false;
    const rv = F.riverNear(d); if (rv && rv.d < rv.width / 2 + 8 + pad) return true;
    const rd = F.roadNear(d); if (rd && rd.d < rd.width / 2 + 2 + pad) return true;
    const lk = F.lakeNear?.(d); if (lk && lk.d < 6 + pad) return true;
    const tw = F.townNear(d); if (tw && tw.d < tw.town.radius * 1.15 + pad) return true;
    // clearings: the launch pad (the ship stands in the open, not in a tree)
    if (F.pads) for (const p of F.pads) if (Math.acos(Math.min(1, d[0] * p[0] + d[1] * p[1] + d[2] * p[2])) * R < 32 + pad) return true;
    return false;
  }
  function matrixElements(cam) {
    return [E[0], E[1], E[2], 0, U[0], U[1], U[2], 0, S[0], S[1], S[2], 0, O[0] - cam[0], O[1] - cam[1], O[2] - cam[2], 1];
  }
  return { O, E, U, S, dir: U, spacing, toWorld, toLocal, dirAt, groundAt, trueGroundAt, biomeAt, waterAt, avoid, matrixElements, gen };
}
