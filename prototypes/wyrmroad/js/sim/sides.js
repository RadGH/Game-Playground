// R8 (owner 2026-12-16: "Expand the whole game"): side paths — short optional chapters off the road (data/acts.json,
// chapters with `side: { after }`; js/sim/route.js isSide / sideOpen / sidesOpenAt). One or two fights and a mini-boss;
// at the end each hero picks ONE of three pieces of gear (shared/rewards.js chooser, js/ui/sidereward.js). Pure: the
// results screen, the online results and the tests share it.
//
//   sideReward(data, hero, chapterId, { first, rand }) → three owned items for the hero's class, each a different slot,
//                                                      rolled at the side path's tier: Rare or better the first time it is
//                                                      cleared, Fine or better on a replay
import { rollItem, SLOTS } from './items.js';

export const SIDE_PICKS = 3;
export const sideFloor = first => (first ? 'rare' : 'fine');

export function sideReward(data, hero, chapterId, { first = true, rand = Math.random } = {}) {
  const ch = data.chapters.chapters.find(c => c.id === chapterId);
  if (!ch?.side || !hero) return [];
  const tier = Math.max(0, Math.round(ch.tier ?? 0)), minRarity = sideFloor(first);
  // three different slots, starting at a seeded place in the list (so the cards are not always the same three)
  const start = Math.floor(rand() * SLOTS.length), order = SLOTS.map((_, i) => SLOTS[(start + i) % SLOTS.length]);
  const out = [];
  for (const slot of order) {
    if (out.length >= SIDE_PICKS) break;
    const it = rollItem(data.items, { chapter: tier, cls: hero.cls, slot, minRarity, rand });
    if (it) out.push(it);
  }
  return out;
}
