// Vector layer (PLAN §3.2): walls, roads, rails and cliffs are authored as polylines and
// SIMULATED as cells. PURE. M1 uses it for cliffs; M4 (walls), M3 (roads) and M10 (rails) build on
// the same rasteriser so a drawn line and the cells the sim blocks always agree.
//
// Lines are stamped as discs of radius `r` every half cell along each segment. A radius of 1.5 or
// more always gives a 4-connected band, so nothing walking 8 ways can slip through a diagonal.

import { EDGE, ROAD, BRIDGE, RAIL, OWNED } from './grid.js';

/** Call fn(x, y) once for every cell within r of the polyline. */
export function rasterLine(pts, r, closed, fn, W, H) {
  const seen = new Set();
  const n = pts.length;
  const segs = closed ? n : n - 1;
  const rr = r * r;
  const R = Math.ceil(r);
  const stamp = (cx, cy) => {
    const x0 = Math.floor(cx), y0 = Math.floor(cy);
    for (let dy = -R - 1; dy <= R + 1; dy++) for (let dx = -R - 1; dx <= R + 1; dx++) {
      const x = x0 + dx, y = y0 + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const ex = x + 0.5 - cx, ey = y + 0.5 - cy;
      if (ex * ex + ey * ey > rr) continue;
      const k = y * W + x;
      if (seen.has(k)) continue;
      seen.add(k);
      fn(x, y);
    }
  };
  if (n === 1) { stamp(pts[0][0] + 0.5, pts[0][1] + 0.5); return seen.size; }
  for (let s = 0; s < segs; s++) {
    const [ax, ay] = pts[s], [bx, by] = pts[(s + 1) % n];
    const len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
    const steps = Math.max(1, Math.ceil(len * 2));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      stamp(ax + (bx - ax) * t + 0.5, ay + (by - ay) * t + 0.5);
    }
  }
  return seen.size;
}

/** Vector store for one base. */
export function createVectors(g, M) {
  const list = [];
  let nextId = 1;
  const widths = { cliff: 1.6, road: 2.2, wall: 1.6, rail: 1.2 };

  function add(kind, pts, closed = false, extra = {}) {
    const v = { id: nextId++, kind, pts: pts.map(([x, y]) => [Math.round(x), Math.round(y)]), closed, ...extra };
    list.push(v);
    apply(v);
    return v;
  }

  function apply(v) {
    const r = widths[v.kind] ?? 1.5;
    const cliff = M.id.cliff, wall = M.id.wall;
    rasterLine(v.pts, r, v.closed, (x, y) => {
      const i = g.idx(x, y);
      let c = g.cells[i];
      const m = c & 255;
      if (v.kind === 'cliff') {
        c = ((c & ~0xff & ~0xff0000) | cliff | EDGE) >>> 0;
      } else if (v.kind === 'road') {
        if (M.water[m] || M.hot[m]) c = (c | BRIDGE) >>> 0;
        else c = (c | ROAD) >>> 0;
      } else if (v.kind === 'rail') {
        c = (c | RAIL) >>> 0;
      } else if (v.kind === 'wall') {
        if (!M.water[m] && !M.hot[m] && !(c & EDGE)) c = ((c & ~0xff & ~0xff0000) | wall | OWNED | (255 << 16)) >>> 0;
      }
      g.cells[i] = c;
      g.ver[i >>> 12]++;
    }, g.W, g.H);
  }

  return { list, add, apply, widths };
}
