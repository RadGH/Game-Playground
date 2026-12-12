// Farhaul — goods on the ground and handing goods to a player (docs/haulroad.md §5.1–5.4). PURE (changes the state it is
// given). Felled logs, mined stone, a full bag's overflow and goods dropped by hand all become drops; the page flies a
// drop to you within pick-up reach and sends `pickup`.
//
//   flatDist(a, b)                          distance on the ground (x, z), metres
//   validAt(at)                             [x, y, z] of finite numbers?
//   scatterDrops(state, data, item, n, at, pieces)   n items in `pieces` drops round `at` → the new drops
//   giveItem(state, data, player, item, n)  into the player's belt (a tool for an empty belt slot) or bag → how many did NOT fit
//   giveOrDrop(state, data, player, item, n)   the same, the rest dropped at the player's feet → { kept, drops }
import { add } from './bag.js';
import { stackMax, beltSlotOf } from './items.js';
import { tune } from './tuning.js';
import { roll } from './rng.js';
import { nextId } from './world.js';

export const flatDist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
export const validAt = at => Array.isArray(at) && at.length === 3 && at.every(v => typeof v === 'number' && Number.isFinite(v));
const round2 = v => Math.round(v * 100) / 100;

export function scatterDrops(state, data, item, n, at, pieces = 1) {
  const made = [];
  const max = stackMax(data, item);
  if (!max || n <= 0) return made;
  const parts = Math.max(1, Math.min(pieces, n));
  const base = Math.floor(n / parts);
  let extra = n % parts;
  for (let p = 0; p < parts; p++) {
    let left = base + (extra-- > 0 ? 1 : 0);
    while (left > 0) {
      const k = Math.min(left, max);
      left -= k;
      const spot = roll(state, r => {
        const ang = r.range(0, Math.PI * 2), dist = r.range(0.3, 1) * tune(data, 'drop.scatter');
        return [round2(at[0] + Math.cos(ang) * dist), at[1], round2(at[2] + Math.sin(ang) * dist)];
      });
      const drop = { id: nextId(state, 'd'), item, n: k, at: spot };
      state.drops.push(drop);
      made.push(drop);
    }
  }
  return made;
}

export function giveItem(state, data, player, item, n) {
  let left = n;
  const slot = beltSlotOf(data, item);
  if (slot && Object.hasOwn(player.belt, slot) && !player.belt[slot] && left > 0) { player.belt[slot] = item; left -= 1; }
  return left > 0 ? add(data, player.bag, item, left) : 0;
}

export function giveOrDrop(state, data, player, item, n) {
  const left = giveItem(state, data, player, item, n);
  const drops = left > 0 ? scatterDrops(state, data, item, left, player.at, 1) : [];
  return { kept: n - left, drops };
}

/** A whole slot list (a crate's or a sack's) emptied into a player's bag; what does not fit stays in the list. */
export function takeAll(state, data, player, slots) {
  let moved = 0;
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (!s) continue;
    const left = giveItem(state, data, player, s.item, s.n);
    moved += s.n - left;
    slots[i] = left > 0 ? { item: s.item, n: left } : null;
  }
  return moved;
}

