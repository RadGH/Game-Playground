// Oathwild <-> the shared Tabard appearance preset (avatar-3d/tabard/js/preset.js). Pure: no three.js, node tests use it.
// Oathwild keeps its own mapping (gear.js tabardItems: armour tier -> Tabard outfit, weapon subtype -> held prop); this
// file only moves a character in and out of the preset, so the same traveller loads in the Tabard dressing room,
// Wyrmroad and later games. Not wired into saves yet: the server still stores `char.look` (protocol.js cleanLook).
//   presetFromChar(rules, char, tabardData) -> preset   (look + gear as Tabard ids, each tagged with Oathwild's own id)
//   lookFromPreset(preset)                  -> the look Oathwild stores (cleanLook shape)
import { tabardItems } from './gear.js';
import { migratePreset, normalizePreset, tabardLook } from '../../../../avatar-3d/tabard/js/preset.js';

export const GAME = 'oathwild';
const SLOT = { head: 'head', chest: 'chest', hands: 'hands', legs: 'legs', feet: 'feet', weapon: 'mainhand', offhand: 'offhand' };

/** An Oathwild character as a preset: its look, and what it wears drawn the way Oathwild draws it today. */
export function presetFromChar(rules, char, tabardData) {
  const p = migratePreset({ body: char?.look?.body, look: char?.look || {}, items: tabardItems(rules, char) }, tabardData);
  for (const [gs, slot] of Object.entries(SLOT)) {
    const it = char?.gear?.[gs];
    const gid = it && String(it.baseKey || it.subtype || it.id || '');
    if (gid && p.slots[slot]) p.slots[slot].ref = { game: GAME, id: gid };
  }
  if (char?.name) p.name = char.name;
  return normalizePreset(p);
}

/** A preset as the look Oathwild's server stores and its creator edits (body, face, hair, cloth colour). */
export function lookFromPreset(preset) {
  const p = normalizePreset(preset);
  return { body: p.body, ...tabardLook(p), cloth: p.colors.primary || null };
}
