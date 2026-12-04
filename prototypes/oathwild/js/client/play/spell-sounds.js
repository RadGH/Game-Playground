// Every spell's own sounds (K10, 2026-12-04: "add spell sounds through Sound Lab ids (wind-up, cast, travel, impact),
// so every Oathwild spell has its own sounds"). The cues live in the Spell Kit's Oathwild catalogue
// (avatar-3d/spellkit/data/oathwild-catalogue.json, written by its tools/oathwild-catalogue.mjs from this game's rules):
// one set a spell — wind-up, cast, travel (what flies), impact, linger. Until the file has loaded (or for a spell it
// does not know) the old generic cues play: 'cast.start' and the element's impact.
//
//   const snd = createSpellSounds();  snd.load()
//   snd.cue(spell, 'windup' | 'cast' | 'travel' | 'impact' | 'linger', element) → a Sound Lab id or null

export const CATALOGUE_URL = new URL('../../../../../avatar-3d/spellkit/data/oathwild-catalogue.json', import.meta.url);

/** The generic cue for a step when a spell has no entry (what the game played before K10). */
export function genericCue(step, element = 'physical') {
  const el = element === 'ice' ? 'ice' : element || 'physical';
  if (step === 'windup' || step === 'cast') return 'cast.start';
  if (step === 'travel') return 'magic.missile';
  if (step === 'impact') return `spell.${el}.impact`;
  return null;
}

/** sounds: { spellId: { windup, cast, travel, impact, linger } } (a catalogue's entries work as they are). */
export function createSpellSounds(sounds = null) {
  let table = sounds;
  return {
    async load(url = CATALOGUE_URL) {
      try { const doc = await fetch(url).then(r => (r.ok ? r.json() : null)); if (doc?.recipes) table = Object.fromEntries(Object.entries(doc.recipes).map(([id, r]) => [id, r.sounds || {}])); } catch { /* the generic cues stay */ }
      return this;
    },
    get loaded() { return !!table; },
    cue(spell, step, element = 'physical') {
      const own = spell && table?.[spell]?.[step];
      if (own) return own;
      return step === 'linger' ? null : genericCue(step, element);
    },
  };
}
