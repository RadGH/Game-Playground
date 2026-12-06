// Which Tabard extra clip a hero plays for what (2026-12-03; pure data + choice, no three.js — node tests read it).
// The drawing side is js/client/render/hero-anims.js. Kinds come from Tabard's weaponKind (anims-catalog.js) of the
// worn main / off hand: sword | haft | dagger | spear | staff | wand | bow | crossbow | twohander | shield | orb | tome.
import { weaponKind } from '../../../../avatar-3d/tabard/js/anims-catalog.js';

/** Basic-attack chains by what is held (main kind, or 'dual' / 'daggers' for two blades): one clip per swing, in turn. */
export const CHAINS = {
  sword: ['slash', 'slashBack', 'overhead'], haft: ['chop', 'hack', 'smash'], dagger: ['stab', 'flurry'],
  spear: ['thrust2h', 'poleSweep'], twohander: ['twohand', 'overhead2h', 'sweep'], dual: ['dualR', 'dualL', 'crossSlash'],
  daggers: ['dualStabR', 'dualStabL', 'dualFlurry'], crossbow: ['shoot'], bow: ['bow'],
};
/** A spell's heavy blow (moves.js 'swing' / 'overhead' styles) by what is held. */
export const HEAVY = { sword: 'overhead', haft: 'smash', dagger: 'flurry', spear: 'thrust2h', twohander: 'overhead2h', dual: 'crossSlash', daggers: 'dualFlurry' };
/** A spin (Whirlwind) by the main hand. */
export const SPIN = { twohander: 'whirl', spear: 'poleSpin', staff: 'staffSwing' };
/** A cast by the focus held: the off hand's orb / tome first, then the main hand's wand / staff. */
export const CAST = { orb: 'orbCast', tome: 'castBook', wand: 'castPoint', staff: 'castStaff' };
/** The bow clip starts here (s): near full draw, so its loose (1.7 s) comes 0.12 s after the server fires the arrow. */
export const BOW_FROM = 1.58;

/** Two blades (report #270): the clip of each hand's blow — the server's hands take turns ('swing' event `hand`). */
export const DUAL_HAND = { dual: ['dualR', 'dualL'], daggers: ['dualStabR', 'dualStabL'] };

/**
 * The basic-attack clip for the next blow of `chain`: a two-blade chain plays the named hand's blow (with no hand named
 * the two alternate); any other chain rotates through its clips. `st` = { n } (the hero's counter, moved on).
 */
export function handClip(chain, hand, st) {
  const list = CHAINS[chain]; if (!list) return null;
  if (DUAL_HAND[chain]) {
    const i = hand === 'off' ? 1 : hand === 'main' ? 0 : (st.n || 0) % 2;
    st.n = i + 1;
    return DUAL_HAND[chain][i];
  }
  const c = list[(st.n || 0) % list.length];
  st.n = (st.n || 0) + 1;
  return c;
}

/** { main, off, chain } for worn item ids (items = Tabard data items: their names help weaponKind). */
export function heldKinds(mainId, offId, items = {}) {
  const main = mainId ? weaponKind(mainId, items[mainId]?.name) : null, off = offId ? weaponKind(offId, items[offId]?.name) : null;
  let chain = main;
  if ((main === 'sword' || main === 'haft') && (off === 'sword' || off === 'dagger' || off === 'haft')) chain = 'dual';   // two blades (an axe or mace too)
  if (main === 'dagger' && (off === 'dagger' || off === 'sword')) chain = 'daggers';
  return { main, off, chain };
}

/** The clips a hero will want soon (built ahead): its attack chain, spell clips, run, hits, riding. */
export function wantedClips(k) {
  const out = ['run', 'hit2', 'fall', 'standUp', 'ride', 'rideGallop', ...(CHAINS[k.chain] || [])];
  for (const c of [HEAVY[k.chain], SPIN[k.main], CAST[k.off] || CAST[k.main]]) if (c) out.push(c);
  if (k.off === 'shield') out.push('block', 'bash');
  return [...new Set(out)];
}

/** A moves.js style's clip for these kinds, or null (the library clip stays). */
export function styleFor(k, style) {
  if (style === 'swing' || style === 'overhead' || style === 'heavy') return HEAVY[k.chain] || null;
  if (style === 'spin') return SPIN[k.main] || null;
  if (style === 'cast' || style === 'wand' || style === 'shoot' || style === 'ground') return CAST[k.off] || CAST[k.main] || null;
  if (style === 'bash' && k.off === 'shield') return 'bash';
  return null;
}
