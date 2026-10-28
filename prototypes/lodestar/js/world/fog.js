// Fog of war is sensor range (PLAN §0.10, §3.1). PURE.
//
// The quarter-res `fog` field holds 0 = never seen, 1 = seen before (the scope shows the last
// picture, greyed), 2 = live. update() makes every quarter cell inside a sensor circle live unless
//   * gas there is at or above `gas.blindAt` (smoke, steam and ash blind optical sensors), or
//   * it is night and the coarse `light` field there is below `darkBelow` (dark ground is not seen),
// except that a sensor always sees its own close ring (`close` × r). Cells that were live and are
// not any more drop to 1. M2 (the bunker) decides how often to call it and how to draw each state.

export function createFog(g, M) {
  const blindAt = M.rules.gas.blindAt;
  const darkBelow = 40;
  const close = 0.12;

  /** sensors: [{ x, y, r }] in cells. night: true when the sun is down. Returns live count. */
  function update(sensors, night = false) {
    const QW = g.QW, QH = g.QH, fog = g.fog;
    for (let i = 0; i < fog.length; i++) if (fog[i] === 2) fog[i] = 1;
    let live = 0;
    for (const s of sensors) {
      const qx = s.x >> 2, qy = s.y >> 2, qr = Math.ceil(s.r / 4), qr2 = (s.r / 4) * (s.r / 4);
      const cr2 = qr2 * close * close;
      for (let y = Math.max(0, qy - qr); y <= Math.min(QH - 1, qy + qr); y++) {
        for (let x = Math.max(0, qx - qr); x <= Math.min(QW - 1, qx + qr); x++) {
          const d2 = (x - qx) * (x - qx) + (y - qy) * (y - qy);
          if (d2 > qr2) continue;
          const q = y * QW + x;
          if (d2 > cr2) {
            if (g.gasDensity[q] >= blindAt) continue;
            if (night && g.light[q] < darkBelow) continue;
          }
          if (fog[q] !== 2) { fog[q] = 2; live++; }
        }
      }
    }
    return live;
  }

  /** Is world cell (x, y) seen live right now? */
  const isLive = (x, y) => g.fog[(y >> 2) * g.QW + (x >> 2)] === 2;

  return { update, isLive };
}
