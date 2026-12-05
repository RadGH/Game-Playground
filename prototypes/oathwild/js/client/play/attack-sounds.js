// What a basic attack SOUNDS like, by weapon kind (2026-12-05, owner repeat report: "the wand attack uses a bow sound" —
// a wand's bolt reached the client as a plain 'projectile' event and every plain projectile played 'arrow.shot').
// One table, every weapon kind → its own Sound Lab id family; tests/world/attack-sounds.test.mjs checks every kind in
// data/inventory.json has a row and that bows sound like bows (arrow.*) and magic like magic (wand / spell / cast).
//
//   WEAPON_SOUNDS[kind]        → { attack, hit? }   the basic attack's Sound Lab ids for a weapon subtype
//   CASTER_SOUND               a magic weapon's shot (wand, tome, staff, sceptre bolt, a caster monster's bolt)
//   shotSound(e)               a 'projectile' event without a spell → its sound id
//   casterAttackSound(e)       a caster 'attack' event → its sound id, or null (a bolt sounds on its projectile event)
//   arrowHitSound(e)           a 'hit' event of an arrow / bolt / javelin (e.shot) → its sound id, or null for any other hit
//
// The server tells the client what flew: e.shot = the weapon subtype of a bow / crossbow / javelin shot (and 'bow' for a
// monster archer), e.vis = a magic weapon's bolt (its element look), e.cast = a caster monster's bolt.

export const CASTER_SOUND = 'wand.bolt';

/** Every weapon subtype of data/inventory.json. Melee swings whoosh; a bow or crossbow twangs; a thrown javelin whooshes
 *  (never a bow string); magic implements zap. A non-magic staff (a quarterstaff) is a melee weapon. */
export const WEAPON_SOUNDS = {
  dagger:   { attack: 'melee.swing' },
  sword:    { attack: 'melee.swing' },
  axe:      { attack: 'melee.swing' },
  mace:     { attack: 'melee.swing' },
  hammer:   { attack: 'melee.swing' },
  spear:    { attack: 'melee.swing' },
  sword2h:  { attack: 'melee.swing' },
  axe2h:    { attack: 'melee.swing' },
  polearm:  { attack: 'melee.swing' },
  staff:    { attack: 'melee.swing', magic: CASTER_SOUND },   // a quarterstaff swings; a magic staff casts
  bow:      { attack: 'arrow.shot', hit: 'arrow.hit.flesh' },
  crossbow: { attack: 'arrow.shot', hit: 'arrow.hit.flesh' },
  javelin:  { attack: 'melee.swing', hit: 'arrow.hit.flesh' },
  wand:     { attack: CASTER_SOUND, magic: CASTER_SOUND },
  scepter:  { attack: 'melee.swing', magic: CASTER_SOUND },   // a sceptre's elemental swing (its bolt, if any, zaps)
  tome:     { attack: CASTER_SOUND, magic: CASTER_SOUND },
  orb:      { attack: null, magic: CASTER_SOUND },              // an off-hand focus: no attack of its own
};

/** A 'projectile' event without a spell: an arrow, a javelin, or a magic weapon's / caster's bolt. */
export function shotSound(e) {
  if (e.vis || e.cast) return CASTER_SOUND;
  if (e.shot) return WEAPON_SOUNDS[e.shot]?.attack || 'arrow.shot';
  return 'arrow.shot';   // an old server without the hint: a plain shot is an arrow
}

/** A wand / tome / staff / sceptre 'attack' event (js/rules/caster-attack.js). A bolt style sounds on its projectile
 *  event (no double), a rider's pool or burst is silent (its own look), a sceptre's swing whooshes, every other style zaps. */
export function casterAttackSound(e) {
  if (e.shape === 'melee') return 'melee.swing';
  if (e.shape === 'bolt' || e.shape === 'pool' || e.shape === 'burst') return null;
  return CASTER_SOUND;
}

/** An arrow / bolt / javelin landing: on a shield (blocked) it glances off metal, otherwise it thuds into the body. */
export function arrowHitSound(e) {
  if (!e.shot || e.spell || e.vis) return null;
  return e.blocked > 0 ? 'arrow.hit.armor' : (WEAPON_SOUNDS[e.shot]?.hit || 'arrow.hit.flesh');
}
