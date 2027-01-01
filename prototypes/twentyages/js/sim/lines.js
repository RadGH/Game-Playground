// Drag-to-draw: turns a drag into the list of 2 x 2 pieces for a road or a wall. The page's preview and the rules use this same code.
// `free(x, y)` says whether a piece fits on a spot, `have(x, y)` whether that piece is already there.
const S = 64;
// Which spots hang together with number `i` (a whole road or wall, piece by piece)
export function joined(list, i, reach = S + 8) { const out = new Set([i]), todo = [i]; while (todo.length) { const [x, y] = list[todo.pop()]; list.forEach((q, k) => { if (!out.has(k) && Math.abs(q[0] - x) <= reach && Math.abs(q[1] - y) <= reach) { out.add(k); todo.push(k); } }); } return [...out]; }
// A row of houses: side by side along the longer way of the drag, each one only where `fits` says so
export function houseLine(a, b, cells, fits) { const s = cells * 32, dx = b[0] - a[0], dy = b[1] - a[1], flat = Math.abs(dx) >= Math.abs(dy), n = Math.min(24, Math.floor(Math.abs(flat ? dx : dy) / s)), out = []; for (let i = 0; i <= n; i++) { const x = a[0] + (flat ? Math.sign(dx) * i * s : 0), y = a[1] + (flat ? 0 : Math.sign(dy) * i * s); if (fits(x, y)) out.push([x, y]); } return out; }
export function wallLine(a, b) { // corners always share a side, so nothing slips through a diagonal gap
  let x = a[0], y = a[1]; const out = [[x, y]], nx = Math.round(Math.abs(b[0] - x) / S), ny = Math.round(Math.abs(b[1] - y) / S), sx = b[0] > x ? S : -S, sy = b[1] > y ? S : -S;
  for (let i = 0, j = 0; i < nx || j < ny;) { if ((i + .5) * ny < (j + .5) * nx || j >= ny) { x += sx; i++; } else { y += sy; j++; } out.push([x, y]); }
  return out;
}
// The pieces of a dragged wall. An end that stops just short of a cliff goes on until it touches, and pieces wholly inside the rock are left out
export function wallSpots(g, a, b, max = 3) {
  const l = wallLine(a, b); if (l.length > 1) for (const end of [0, 1]) {
    const e = end ? l.at(-1) : l[0], o = end ? l[0] : l.at(-1), dx = e[0] - o[0], dy = e[1] - o[1], sx = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) * S : 0, sy = sx ? 0 : Math.sign(dy) * S, more = []; if (!g.canWall(...e)) continue;
    for (let i = 1; i <= max + 1; i++) { const p = [e[0] + sx * i, e[1] + sy * i]; if (g.inRock(...p)) { l[end ? 'push' : 'unshift'](...(end ? more : more.reverse())); break; } if (!g.canWall(...p)) break; more.push(p); }
  }
  const out = l.filter(p => !g.inRock(...p)); return out.length ? out : l;
}
export function roadLine(a, b, free, have) { // finds its way round what is in between; prefers straight runs and existing road
  const K = (x, y) => x + ',' + y, open = [[0, 0, a[0], a[1], -1, null]], best = new Map(), D = [[S, 0], [-S, 0], [0, S], [0, -S]]; let n = 0;
  const h = (x, y) => (Math.abs(x - b[0]) + Math.abs(y - b[1])) / S;
  while (open.length && n++ < 9000) {
    let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0] || (open[i][0] === open[m][0] && open[i][1] > open[m][1])) m = i;
    const c = open[m]; open[m] = open[open.length - 1]; open.pop(); const [, g, x, y, dir] = c, k = K(x, y) + ':' + dir; if (best.has(k)) continue; best.set(k, 1);
    if (x === b[0] && y === b[1]) { const out = []; for (let q = c; q; q = q[5]) out.push([q[2], q[3]]); return out.reverse(); }
    for (let d = 0; d < 4; d++) { const X = x + D[d][0], Y = y + D[d][1], old = have(X, Y); if (!old && !free(X, Y)) continue; const G = g + (old ? .3 : 1) + (dir >= 0 && dir !== d ? .4 : 0); if (!best.has(K(X, Y) + ':' + d)) open.push([G + h(X, Y) * .999, G, X, Y, d, c]); }
  }
  return null;
}
