// HIGH-DETAIL HEROES' MOVES (2026-12-03, Tabard's extra clips): which Tabard clip a Wyrmroad move name plays on a
// Tabard body, by what it holds. Pure (no three.js) so node tests check every class move. js/render/hd.js uses it.
//   kindsOf(mainId, offId, items, dual) → { main, off, chain }     (Tabard weaponKind; dual = a blade in the off hand)
//   extraFor(name, kinds) → a Tabard extra clip name | null (null: hd-models.json `clips` picks a library clip as before)
// Rules: the held kind's own table first (a great weapon's slash is a two-handed swing, a staff's slash a staff swing,
// two blades jab and cut in turn), else the move's own name when Tabard has a clip of that name (overhead, kick,
// throw, cheer, kneel …). A hit takes turns between the two staggers (hd.js); a knock-down falls (fall) and the get-up
// plays standUp (hd.js standUp()).
import { EXTRA, weaponKind } from '../../../../avatar-3d/tabard/js/anims-catalog.js';

export const BY_KIND = {
  twohander: { slash: 'twohand', slashBack: 'smash2h', overhead: 'overhead2h', lunge: 'twohand', smash: 'smash2h', hack: 'slam', guard: 'poleGuard' },
  spear: { slash: 'poleSweep', slashBack: 'poleSweep', thrust: 'thrust2h', lunge: 'thrust2h', sweep: 'poleSweep', spinSweep: 'poleSpin', whirl: 'poleSpin', overhead: 'poleSweep', guard: 'poleGuard' },
  staff: { slash: 'staffSwing', bash: 'staffSwing', sweep: 'staffSwing', castPoint: 'castStaff', channel: 'staffChannel', jab: 'thrust2h', whirl: 'staffSwing' },
  haft: { slash: 'chop', slashBack: 'hack', overhead: 'smash', thrust: 'uppercut' },
  dagger: { slash: 'stab', jab: 'stab', thrust: 'stab', slashBack: 'flurry' },
  dual: { jab: 'dualR', offSlash: 'dualL', slash: 'dualR', slashBack: 'dualL', spinSweep: 'crossSlash', flurry: 'flurry', thrust: 'lunge', stab: 'offThrust' },
  daggers: { jab: 'dualStabR', offSlash: 'dualStabL', slash: 'dualStabR', slashBack: 'dualStabL', spinSweep: 'dualFlurry', flurry: 'dualFlurry', thrust: 'lunge', stab: 'stab' },
  sword: {},
  none: {},
};
/** Moves never taken from Tabard's extras by name (the library has the better one, or the game's own pose). */
const KEEP = new Set(['idle', 'walk', 'ready', 'jump', 'roll', 'talk', 'punch', 'hit', 'dead', 'getup', 'rise', 'fly', 'roar', 'block']);   // roll: the library's Roll (hd-models.json clips)

export function kindsOf(mainId, offId, items = {}, dual = false) {
  const main = mainId ? weaponKind(mainId, items[mainId]?.name) : 'none';
  const off = offId ? weaponKind(offId, items[offId]?.name) : dual ? main : null;
  let chain = main;
  if ((main === 'sword' || main === 'haft') && (off === 'sword' || off === 'dagger' || off === 'haft')) chain = 'dual';   // two blades (an axe or mace too)
  if (main === 'dagger' && (off === 'dagger' || off === 'sword')) chain = 'daggers';
  return { main, off, chain };
}

/** The Tabard extra clip for a Wyrmroad move name on a body holding `k`, or null. */
export function extraFor(name, k) {
  if (name === 'block' && k.off === 'shield') return 'block';
  const m = BY_KIND[k.chain]?.[name];
  if (m && EXTRA[m]) return m;
  if (!KEEP.has(name) && EXTRA[name] && name !== 'run') return name;
  return null;
}

/** Every extra clip a body holding `k` may play for these move names (built ahead). */
export function clipsFor(names, k) {
  const out = new Set(['hit2', 'fall', 'standUp']);
  for (const n of names) { const c = extraFor(n, k); if (c) out.add(c); }
  return [...out];
}
