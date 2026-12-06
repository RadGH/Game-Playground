// Heroes move with Tabard's extra clips (2026-12-03, the animation round wired into the game; avatar-3d/tabard
// js/anims-extra.js). Only heroes (players) get them — townsfolk keep the library clips. What changes:
//   attacks  a chain per kind of weapon held (js/game/hero-clips.js): sword slash -> backhand -> overhead, axe / mace
//            chop -> hack -> smash, daggers, spears, great weapons, two blades, a crossbow shot, the side-on bow (started
//            near full draw: the arrow leaves on the server's shot). The blow lands on the clip's measured contact
//            (avatar-3d/tabard/data/anims/strokes.json), so render/swings.js times the clip and its trail from that.
//   spells   the move's clip by what is held: a wand flick, a staff cast, an orb or tome cast; a heavy blow, a spin
//   run      the new whole-body run, played at ground speed / its planned speed (no sliding feet)
//   walk     the new grounded walk (Tabard P1b: heel-toe roll, whole body), at ground speed / its planned speed too
//   hits     a second stagger beside the library's; a downed hero falls and gets back up when revived
//   riding   ride / rideGallop on the horse instead of the chair pose
//   emotes   js/game/emotes.js (the ☰ menu's Emotes window, G)
// Clip data is fetched per kind used (the bare-hands kit clip by clip), and clips are built once per body + held
// items for every hero who shares them (anims-extra's shared cache), one per animation frame ahead of use (warm).
import { addAnims } from '../../../../../avatar-3d/tabard/js/anims-extra.js';
import { EXTRA } from '../../../../../avatar-3d/tabard/js/anims-catalog.js';
import { loadTabardData } from '../../../../../avatar-3d/tabard/js/tabard.js';
import { CHAINS, heldKinds as kindsOf, wantedClips, styleFor, handClip, BOW_FROM } from '../../game/hero-clips.js';
export { BOW_FROM };

let STROKES = null, STROKES_NOW = {};
/** The measured strokes (contact time + trail path per attack clip). */
export const loadStrokes = () => STROKES ??= fetch(new URL('../../../../../avatar-3d/tabard/data/anims/strokes.json', import.meta.url))
  .then(r => (r.ok ? r.json() : { clips: {} })).then(j => (STROKES_NOW = j.clips || {})).catch(() => (STROKES_NOW = {}));
export const strokeOf = clip => STROKES_NOW[clip] || null;

let D = null;
/** What the Tabard body holds, as attack kinds: { main, off, chain } */
export const heldKinds = t => kindsOf(t.worn.mainhand, t.worn.offhand || (t._ow?.dual ? t.worn.mainhand : null), D?.items.items);
/**
 * A weapon in the off hand (two blades): the hero holds its own off-hand weapon (gear.js tabardItems: Tabard's
 * 'off:<id>' items, P1a 2026-12-03) and the chain becomes the paired one (dualR / dualL / crossSlash). Only when the
 * Tabard body has nothing in the off hand (an unknown weapon) is the main-hand weapon mirrored into the left hand
 * (anims-extra offhandCopy), as before.
 */
export function setDual(t, on) {
  if (!t?._extra || !t._ow) return;
  const was = !!t._ow.dual; t._ow.dual = !!on;
  t._extra.offhandCopy(!!on && !!t.worn.mainhand && !t.worn.offhand);   // (again after a weapon change: the copy is of the new one)
  if (was !== !!on) rewarm(t);
}
const wanted = t => wantedClips(heldKinds(t)).filter(n => EXTRA[n]);

/**
 * Give a hero's Tabard body the extra clips. Resolves once the run and the staggers are ready; the rest is built in the
 * background, one clip a frame.
 */
export async function giveExtras(t) {
  D ??= await loadTabardData();
  loadStrokes();
  const x = await addAnims(t);
  t._ow ??= { n: 0, hits: 0 };
  await x.warm(['run', 'hit2']);
  x.warm(wanted(t)).catch(e => console.warn('hero clips', e?.message || e));
  return x;
}
/** After a gear change: build the new chain ahead. */
export function rewarm(t) { if (t?._extra) t._extra.warm(wanted(t)).catch(() => {}); }

/**
 * The next basic-attack clip for this hero (rotates through its chain), or null (keep the game's own). Two blades
 * (report #270): the server's hands take turns and each 'swing' names its hand — the main hand plays the chain's
 * right-hand blow, the off hand the left-hand one (hero-clips DUAL_HAND); with no hand named (my own key press) they
 * alternate.
 */
export function nextAttack(t, hand = null) {
  const x = t?._extra; if (!x) return null;
  const chain = heldKinds(t).chain, list = CHAINS[chain]; if (!list) return null;
  const c = handClip(chain, hand, t._ow);
  return x.clipFor(c) ? c : list.find(n => x.clipFor(n)) || null;   // a clip not built yet: one that is
}
/** The clip for one of moves.js's styles on this hero, or null (keep the library clip). */
export function styleClip(t, style) {
  const x = t?._extra; if (!x) return null;
  const c = styleFor(heldKinds(t), style);
  return c && x.clipFor(c) ? c : null;
}
/** A hit: the library stagger and the second one, taking turns. */
export function hitClip(t) { const x = t?._extra; if (!x || !x.clipFor('hit2')) return 'hit'; return t._ow.hits++ % 2 ? 'hit2' : 'hit'; }
/** A block: the shield block when a shield is held, else the library's guard. */
export function blockClip(t) { const x = t?._extra; return x && heldKinds(t).off === 'shield' && x.clipFor('block') ? 'block' : 'ready'; }
/** Riding: walk / trot = ride, faster = the gallop; the chair pose until the clips are in. */
export function rideClip(t, speed) { const x = t?._extra; const c = speed > 5 ? 'rideGallop' : 'ride'; return x && x.clipFor(c) ? c : x && x.clipFor('ride') ? 'ride' : 'sit'; }
/** Play speed for the new run at this ground speed (m/s). */
export function runRate(t, speed) { const v = t?._extra?.runSpeed || 3.1; return Math.max(0.6, Math.min(2.4, speed / v)); }
/** Play speed for the new walk (Tabard P1b: feet planted, planned at x.walkSpeed) at this ground speed (m/s). */
export function walkRate(t, speed) { const v = t?._extra?.walkSpeed || 1.45; return Math.max(0.5, Math.min(WALK_MAX, speed / v)); }
/** Faster than WALK_MAX × the walk's own speed (~2.5 m/s) a hero breaks into the new run (a jog at that speed): the
 *  walk would need ~200+ steps a minute to keep its feet planted. */
export const WALK_MAX = 1.7;
export function gaitFor(t, speed, want) { const x = t?._extra; return want === 'walk' && x?.walkSpeed && speed > WALK_MAX * x.walkSpeed && x.clipFor('run') ? 'run' : want; }
