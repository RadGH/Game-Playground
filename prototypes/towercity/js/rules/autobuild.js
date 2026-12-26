// Tower City — a simple builder that plays by itself: the title screen's tower, the browser checks and the node bot use
// it. It picks a level spot over the footing (the low side first, so the top stays flat and the tower grows wide
// before it grows tall), then drops when the piece will land there. Pure: it only reads the simulation.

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
/** Where this piece should go: low, well supported under its whole width (it rests on the highest point under it),
 *  inside the footing, near the middle, leaning against the tower's lean. */
export function pickSpot(sim, piece) {
  const b = sim.balance(); if (!(b.hi > b.lo)) return 0;
  const mid = (b.lo + b.hi) / 2, half = (b.hi - b.lo) / 2, w = piece.w;
  let best = null;
  for (let x = mid - half + w / 2 - 1; x <= mid + half - w / 2 + 1 + 1e-6; x += 0.5) {
    const hs = surface(sim, x - w / 2, x + w / 2); if (hs.some(h => h == null)) continue;
    const rest = Math.max(...hs), held = hs.filter(h => h > rest - 0.3), share = held.length / hs.length;
    if (share < 0.5) continue;
    // where it is held must be round its middle, or it tips
    const hx = hs.map((h, i) => (h > rest - 0.3 ? x - w / 2 + 0.25 + i * 0.5 : null)).filter(v => v != null), lo = Math.min(...hx), hi = Math.max(...hx);
    if (x < lo + 0.5 || x > hi - 0.5) continue;
    // stack square on what holds it (its middle over the middle of the piece under it), the lowest layer first
    let under = null; for (const p of sim.structure()) for (const q of p.boxes) { const cx = p.pose.x + q.ox, t = p.pose.y + q.oy + q.hy; if (Math.abs(t - rest) < 0.3 && x > cx - q.hx && x < cx + q.hx) { const d = Math.abs(cx - x); if (!under || d < under.d) under = { d, w: q.hx * 2 }; } }
    const off = under ? Math.max(0, under.d - Math.max(0, (under.w - w) / 2)) : 4;
    // side by side with a piece already on this level (a row grows from the footing's edge, never a lone column)
    let nextTo = false; for (const p of sim.structure()) { if (p.base) continue; const bot = p.pose.y - p.h / 2, pl = p.pose.x - p.w / 2, pr = p.pose.x + p.w / 2; if (Math.abs(bot - rest) < 0.5 && (Math.abs(pl - (x + w / 2)) < 0.6 || Math.abs(pr - (x - w / 2)) < 0.6)) nextTo = true; }
    const edge = Math.min(Math.abs(x - w / 2 - b.lo), Math.abs(x + w / 2 - b.hi)) < 0.6;
    const cost = rest * 3 + (1 - share) * 3 + off * 1.6 - (nextTo ? 2 : edge ? 1 : 0) + (x - mid) * (b.com - mid) * 0.25;
    if (!best || cost < best.cost) best = { x, cost };
  }
  return best ? best.x : mid;
}
/** Call every step while a piece is on the hook: drops when its landing will be over the chosen spot. skill 0..1. */
export function createBuilder({ skill = 0.9 } = {}) {
  let spot = null, forId = null;
  return (sim, T) => {
    const h = sim.hook(); if (!h.piece || h.phase !== 'ready') return false;
    if (forId !== h.piece.id) { spot = pickSpot(sim, h.piece); forId = h.piece.id; }
    const v = sim.state.crane.vx * T.carry, fall = Math.sqrt(2 * (T.clearance + 1) / T.gravity), land = h.x + v * fall;
    if (Math.abs(land - spot) < 0.25 + (1 - skill) * 2 + h.t / 30) { sim.act('drop'); return true; }
    return false;
  };
}
