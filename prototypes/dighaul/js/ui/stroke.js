// Dig and Haul: which way a drag lays a run. Pure (node tests read it).
// Owner report #338: turning a belt with one tap worked, but a drag across the same belts flipped the bar's direction to
// the way of the drag and laid them the wrong way. So:
//   - a drag that STARTS on a piece of the same kind is re-pointing a run: the bar's direction stays, and every piece
//     the drag crosses is turned to it (turning is free);
//   - a drag that starts anywhere else lays a new run: the way you drag sets the direction (a lift's tipping side
//     never changes in a drag), and pieces it crosses are turned to that.
import { W } from '../sim/defs.js';

/** Does the drag start on a piece of this kind? */
export function startsOnSame(sim, key, c) {
  const def = sim.D.piece[key]; if (!def || def.layer !== 'main') return false;
  const o = sim.S.objs.get(c); return !!o && o.id === def.id;
}

/** The direction for the next step of a drag from tile `from` to tile `to`. `keep`: the drag started on the same kind. */
export function strokeDir(def, from, to, { dir, dir4, keep }) {
  if (!def || keep) return { dir, dir4 };
  const dx = (to % W) - (from % W), dy = ((to / W) | 0) - ((from / W) | 0);
  if (def.dir === 'h' && def.key !== 'lift' && dx) return { dir: Math.sign(dx), dir4 };
  if (def.dir === 'v4' && (dx || dy)) return { dir, dir4: Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3) };
  return { dir, dir4 };
}
