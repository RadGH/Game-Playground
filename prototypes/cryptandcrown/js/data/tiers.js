// What Nightmare and Hell add to the same story. Pure data and dice: the page and the server work out the same curses.
import { Rng, hash } from '../sim/rng.js';
export const UP = [0, 30, 62];   // levels on top of an area's own
// a curse lies on every land where things live. Each one also makes what you find there better (find) and teaches you more (xp)
export const CURSES = {
  quick: { name: 'Restless', what: 'Enemies move and strike 15% faster' },
  tough: { name: 'Thick-skinned', what: 'Enemies have 35% more life' },
  cruel: { name: 'Cruel', what: 'Enemies strike 20% harder' },
  blast: { name: 'Short Fuse', what: 'One enemy in three explodes a moment after it dies' },
  lords: { name: 'Well-led', what: 'Every leader has one power more' },
  risen: { name: 'Uneasy Graves', what: 'One enemy in six stands up again' },
  thin: { name: 'Thin Air', what: 'Potions heal a third less' },
  heavy: { name: 'Heavy Legs', what: 'Dodge takes 40% longer to be ready' },
};
export const CURSE_GIVES = { find: .2, xp: .15 };
export function cursesOn(tier, seed, id, A) { if (!tier || !A || A.town || A.pit || A.job) return []; const R = new Rng(hash(`${seed}:${id}:curse`)); return R.shuffle(Object.keys(CURSES)).slice(0, tier); }
