// Oathwild <-> the shared Tabard appearance preset (avatar-3d/tabard/js/preset.js). Pure: no three.js, node tests use it.
// Oathwild keeps its own mapping (gear.js tabardItems: armour tier -> Tabard outfit, weapon subtype -> held prop); this
// file only moves a character in and out of the preset, so the same traveller loads in the Tabard dressing room,
// Wyrmroad and later games.
// Saves (2026-12-03): the creator sends the hero's preset with charNew; the world server keeps it as `char.preset`
// beside `char.look` (protocol.js cleanPreset: shape + size only) and hands it back in the character list. Heroes made
// before then have no preset: charPreset() rebuilds one from their look, so old saves load as before. The look the
// world draws carries the banner as its short code (cleanLook `banner`, `bannerOn`).
//   presetFromChar(rules, char, tabardData) -> preset   (looks + banner from char.preset; gear as Tabard ids tagged with
//                                                        Oathwild's own ids)
//   charPreset(char, tabardData)            -> the hero's saved preset (or one rebuilt from an old hero's look)
//   lookFromPreset(preset)                  -> the look Oathwild stores and sends (cleanLook shape + banner code)
//   bannerOf(look)                          -> { banner, bannerOn } for createTabard / setBanner (null banner = none)
//   displayOfLook(look)                     -> { showHelm, showCape, faceOpen } for createTabard / setDisplay (F12: the
//                                              look carries only what differs from the default; settings send act 'display')
import { tabardItems } from './gear.js';
import { migratePreset, normalizePreset, tabardLook, displayOf, displayDiff } from '../../../../avatar-3d/tabard/js/preset.js';
import { encodeBanner, normalizeBanner } from '../../../../avatar-3d/tabard/js/banner.js';

export const GAME = 'oathwild';
const SLOT = { head: 'head', chest: 'chest', hands: 'hands', legs: 'legs', feet: 'feet', weapon: 'mainhand', offhand: 'offhand' };

/** The hero's own saved preset; a hero from before presets were saved gets one rebuilt from its look (banner included). */
export function charPreset(char, tabardData = null) {
  if (char?.preset?.format === 'tabard-look') return migratePreset(char.preset, tabardData);
  const p = migratePreset({ ...(char?.look || {}), body: char?.look?.body }, tabardData);
  const b = bannerOf(char?.look);
  if (b.banner) { p.banner = b.banner; p.bannerOn = b.bannerOn; }
  Object.assign(p, displayOf(char?.look));
  if (char?.name) p.name = char.name;
  return normalizePreset(p);
}

/** An Oathwild character as a preset: its looks (and banner), and what it wears drawn the way Oathwild draws it today. */
export function presetFromChar(rules, char, tabardData) {
  const base = charPreset(char, tabardData);
  const p = migratePreset({ body: char?.look?.body ?? base.body, look: char?.look || {}, items: tabardItems(rules, char) }, tabardData);
  p.banner = base.banner; p.bannerOn = base.bannerOn;
  Object.assign(p, displayOf(char?.look ?? base));   // the look is what the world shows (act 'display' keeps both)
  for (const [gs, slot] of Object.entries(SLOT)) {
    const it = char?.gear?.[gs];
    const gid = it && String(it.baseKey || it.subtype || it.id || '');
    if (gid && p.slots[slot]) p.slots[slot].ref = { game: GAME, id: gid };
  }
  for (const [slot, e] of Object.entries(base.slots)) if (!(slot in p.slots) && !SLOT_OF.has(slot)) p.slots[slot] = e;   // another game's slot (a farm tool) stays
  if (char?.name) p.name = char.name;
  return normalizePreset(p);
}
const SLOT_OF = new Set(['head', 'hair', 'shoulders', 'back', 'chest', 'tabard', 'belt', 'hands', 'bracers', 'legs', 'feet', 'mainhand', 'offhand']);

/** A preset as the look Oathwild's server stores and its creator edits (body, face, hair, cloth colour, banner). */
export function lookFromPreset(preset) {
  const p = normalizePreset(preset);
  const out = { body: p.body, ...tabardLook(p), cloth: p.colors.primary || null };
  if (p.banner) { out.banner = encodeBanner(p.banner); out.bannerOn = p.bannerOn.slice(); }
  return { ...out, ...displayDiff(p) };
}

/** The display toggles a look carries (missing = the default: helmet and cape shown, face covered). */
export function displayOfLook(look) { return displayOf(look); }

/** The banner a look carries (short code or object) for createTabard({ banner, bannerOn }). */
export function bannerOf(look) {
  const banner = look?.banner ? normalizeBanner(look.banner) : null;
  return { banner, bannerOn: banner && Array.isArray(look.bannerOn) ? look.bannerOn.slice() : null };
}
