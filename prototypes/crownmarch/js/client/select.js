// Crownmarch — choosing units on the screen. Pure (node tests: tests/select.test.mjs); the page feeds it each unit's
// screen position (projected from where it is DRAWN) and the pointer.
//
//   pickAt(points, x, y, reach)            the unit nearest the pointer within `reach` px (a body's middle counts
//                                          from its feet to its head: points carry { x, y, top })
//   inBox(points, x0, y0, x1, y1)          every unit whose feet or middle is inside the dragged box
//   applyPick(current, ids, { add, toggle }) the new selection (a Set): replace, add (Shift) or toggle (Ctrl)
//   sameKind(points, kind)                 every unit of that kind on screen (double tap / double click)
//   summary(units, kinds)                  [{ kind, name, count }] for the selection bar, biggest first

export function pickAt(points, x, y, reach = 24) {
  let best = null, bd = reach * reach;
  for (const p of points) {
    // distance to the body's upright line (feet → head), not just the feet: tapping a person's chest picks them
    const top = p.top ?? p.y;
    const cy = Math.max(Math.min(y, Math.max(p.y, top)), Math.min(p.y, top));
    const d = (p.x - x) ** 2 + (cy - y) ** 2;
    if (d < bd || (d === bd && best && p.depth < best.depth)) { bd = d; best = p; }
  }
  return best;
}
export function inBox(points, x0, y0, x1, y1) {
  const a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(y0, y1), d = Math.max(y0, y1);
  const out = [];
  for (const p of points) {
    const my = p.top != null ? (p.y + p.top) / 2 : p.y;
    if (p.x >= a && p.x <= b && ((p.y >= c && p.y <= d) || (my >= c && my <= d))) out.push(p.id);
  }
  return out;
}
export function applyPick(current, ids, { add = false, toggle = false } = {}) {
  const next = add || toggle ? new Set(current) : new Set();
  for (const id of ids) { if (toggle && next.has(id)) next.delete(id); else next.add(id); }
  return next;
}
export function sameKind(points, kind) { return points.filter(p => p.kind === kind).map(p => p.id); }
export function summary(units, kinds) {
  const m = new Map();
  for (const u of units) m.set(u.kind, (m.get(u.kind) || 0) + 1);
  return [...m.entries()].map(([kind, count]) => ({ kind, count, name: count === 1 ? kinds[kind]?.name || kind : kinds[kind]?.plural || kinds[kind]?.name || kind })).sort((a, b) => b.count - a.count);
}
/** A press that moved less than this many px is a tap, not a drag. */
export const TAP_SLOP = 10;
