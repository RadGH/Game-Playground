// Tower City — a simple builder that plays by itself: the title screen's tower, the browser checks and the node bot use
// it. It picks a level spot over the part of the footing it means to build on (a band `width` metres wide round the
// middle: the low side first, so the top stays flat and the tower grows wide before it grows tall), steers the trolley
// there like a player would (left / right / stop, written to the drop log), then drops when the swing will land the
// piece on the spot. Pure: it only reads the simulation and acts through sim.act.

/** The top along [x0, x1], every half metre -> [heights] (null where nothing is set). */
export function surface(sim, x0, x1) {
  const out = [], set = sim.structure();
  for (let x = x0 + 0.25; x < x1; x += 0.5) {
    let top = null;
    for (const p of set) for (const q of p.boxes) { const cx = p.pose.x + q.ox, t = p.pose.y + q.oy + q.hy; if (x > cx - q.hx && x < cx + q.hx && (top == null || t > top)) top = t; }
    out.push(top);
  }
  return out;
}
/** How solid the tower is under [x0, x1] up to height `top` (0 = air all the way down to the foundation, 1 = solid):
 *  a piece over a hollow or an overhang leans its weight on a joint that was never meant to carry it. */
export function solidity(sim, x0, x1, top) {
  const set = sim.structure(); let base = Infinity;
  for (const p of set) if (p.base) base = Math.min(base, p.pose.y + p.h / 2);
  if (!Number.isFinite(base) || top - base < 0.5) return 1;
  let sum = 0, n = 0;
  for (let x = x0 + 0.5; x < x1; x += 1) {
    let fill = 0;
    for (const p of set) { if (p.base) continue; for (const q of p.boxes) { const cx = p.pose.x + q.ox, cy = p.pose.y + q.oy; if (x > cx - q.hx && x < cx + q.hx && cy - q.hy < top) fill += Math.min(top, cy + q.hy) - Math.max(base, cy - q.hy); } }
    sum += Math.min(1, fill / (top - base)); n++;
  }
  return n ? sum / n : 1;
}
/** Where this piece should go: low, well supported under its whole width (it rests on the highest point under it),
 *  inside the footing, near the middle, leaning against the tower's lean. */
export function pickSpot(sim, piece, { width = 40 } = {}) {
  const b = sim.balance(); if (!(b.hi > b.lo)) return 0;
  const mid = (b.lo + b.hi) / 2, half = Math.min((b.hi - b.lo) / 2, width / 2), w = piece.w;
  let best = null;
  // loose debris resting on the tower (a chunk that will not set again): a piece landing on it can never join
  const junk = [];
  for (const b of sim.loose()) { if (b.dropped && !b.chunk && b.age < 120) continue; for (const q of b.boxes) { const cx = b.x + b.c * q.ox - b.s * q.oy, cy = b.y + b.s * q.ox + b.c * q.oy, ex = Math.abs(b.c) * q.hx + Math.abs(b.s) * q.hy, ey = Math.abs(b.s) * q.hx + Math.abs(b.c) * q.hy; junk.push([cx - ex, cx + ex, cy + ey]); } }
  for (let x = mid - half + w / 2 - 1; x <= mid + half - w / 2 + 1 + 1e-6; x += 0.5) {
    // (a short gap under it is fine — it bridges a joint between two stumps — a long one is not; nor air at either end)
    const raw = surface(sim, x - w / 2, x + w / 2); let run = 0, gapRun = 0; for (const h of raw) { run = h == null ? run + 1 : 0; gapRun = Math.max(gapRun, run); }
    if (gapRun > 3 || raw[0] == null || raw[raw.length - 1] == null) continue;
    const hs = raw.map(h => (h == null ? -1e9 : h));
    if (junk.some(([j0, j1, top]) => j1 > x - w / 2 - 0.3 && j0 < x + w / 2 + 0.3 && top > Math.max(...hs) - 0.5)) continue;
    const rest = Math.max(...hs), held = hs.filter(h => h > rest - 0.3), share = held.length / hs.length;
    if (share < 0.5) continue;
    // where it is held must be round its middle, or it tips
    const hx = hs.map((h, i) => (h > rest - 0.3 ? x - w / 2 + 0.25 + i * 0.5 : null)).filter(v => v != null), lo = Math.min(...hx), hi = Math.max(...hx);
    if (x < lo + 0.5 || x > hi - 0.5) continue;
    // stack square on what holds it (its middle over the middle of the piece under it), the lowest layer first
    let under = null; for (const p of sim.structure()) for (const q of p.boxes) { const cx = p.pose.x + q.ox, t = p.pose.y + q.oy + q.hy; if (Math.abs(t - rest) < 0.3 && x > cx - q.hx && x < cx + q.hx) { const d = Math.abs(cx - x); if (!under || d < under.d) under = { d, w: q.hx * 2 }; } }
    const off = under ? Math.max(0, under.d - Math.max(0, (under.w - w) / 2)) : 4;
    // side by side with a piece already on this level (a row grows from the footing's edge, never a lone column)
    // (and never a gap too narrow for any piece beside one: it would stay a hole, and the two sides never join up)
    let nextTo = false, hole = false;
    for (const p of sim.structure()) {
      if (p.base) continue;
      const bot = p.pose.y - p.h / 2, top = p.pose.y + p.h / 2; if (top < rest + 0.5 || bot > rest + 3) continue;      // (beside it on this storey)
      const gl = (x - w / 2) - (p.pose.x + p.w / 2), gr = (p.pose.x - p.w / 2) - (x + w / 2);
      for (const gap of [gl, gr]) { if (gap > -0.3 && gap < 0.6) nextTo = true; else if (gap >= 0.6 && gap < 3.6) hole = true; }
    }
    const edge = Math.min(Math.abs(x - w / 2 - (mid - half)), Math.abs(x + w / 2 - (mid + half))) < 0.6;
    const solid = solidity(sim, x - w / 2, x + w / 2, rest), heavy = piece.mass > 300 ? 2 : 1;
    const cost = rest * 3 + (1 - share) * 10 + (1 - solid) * 25 * heavy + off * 1.6 - (nextTo ? 3 : edge ? 1 : 0) + (hole ? 5 : 0) + (x - mid) * (b.com - mid) * 0.25;
    if (!best || cost < best.cost) best = { x, cost };
  }
  return best ? best.x : mid;
}
/** Steer the trolley toward x: run, brake in time, stop. Acts only when the steering changes (so the log stays short). */
export function steerTo(sim, T, x, { dead = 0.2 } = {}) {
  const h = sim.hook(), d = x - h.tx, brake = h.tv * h.tv / (2 * T.trolleyAccel) + 0.05;
  const want = d > brake + dead ? 1 : d < -(brake + dead) ? -1 : 0;
  if (want !== h.steer) sim.act(want > 0 ? 'right' : want < 0 ? 'left' : 'stop');
  return want === 0 && Math.abs(h.tv) < 0.05 && Math.abs(d) < dead + 0.3;
}
/** Call every step: steers to the chosen spot, then drops when the landing will be over it. skill 0..1. */
export function createBuilder({ skill = 0.9, width = 40 } = {}) {
  let spot = null, forId = null;
  return (sim, T) => {
    const h = sim.hook(); if (!h.piece || (h.phase !== 'ready' && h.phase !== 'lower')) return false;
    if (forId !== h.piece.id) { spot = pickSpot(sim, h.piece, { width }); forId = h.piece.id; }
    const there = steerTo(sim, T, spot);
    if (h.phase !== 'ready' || (!there && h.t < 8)) return false;
    const v = sim.state.crane.vx * T.carry, fall = Math.sqrt(2 * (T.clearance + 1) / T.gravity), land = h.x + v * fall;
    if (Math.abs(land - spot) < 0.25 + (1 - skill) * 2 + h.t / 30) { sim.act('drop'); return true; }
    return false;
  };
}
