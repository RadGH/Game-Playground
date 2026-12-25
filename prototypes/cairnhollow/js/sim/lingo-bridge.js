// Lingo + Name Forge for the sim (worker side): words coloured by a person's traits and social stats, names in their
// own tongue. Crude, gore and cruel lines are turned off (a gentle town game).
//   makeLingo({ lexicon, grammar, traits }, { Lingo, Speaker }) → { speaker(p), say(intent, a, b, opinion) }
//   makeNames(gen) → (race, sex, seed) → { full, short }
export function makeLingo(json, { Lingo, Speaker }, seed = 1) {
  const L = new Lingo({ lexicon: json.lexicon, grammar: json.grammar, traits: json.traits, seed });
  const off = { crude: 0, gore: 0, cruel: 0, bloodlust: 0 };
  return {
    speaker(p) {
      const id = 'ch-' + p.id;
      if (!L.lexicon.get(id)) L.lexicon.add({ id, type: 'person', proper: true, pronouns: p.sex === 'female' ? 'she' : 'he', race: p.race, forms: { sg: p.name, short: p.short } });
      const s = p.stats;
      return new Speaker({ id, name: p.short, entry: L.lexicon.get(id), lexicon: L.lexicon, speech: {
        traits: p.traits.filter(t => t !== 'cruel' && t !== 'bloodlust'),
        formality: p.noble ? 0.85 : 0.25 + (s.curiosity - 5) * 0.04, verbosity: 0.3 + s.charm * 0.05, cheer: 0.3 + s.kindness * 0.05,
        aggression: Math.min(0.9, s.temper * 0.08), confidence: s.courage * 0.09, mood: Math.max(-1, Math.min(1, ((p.mood ?? 60) - 55) / 45)),
        tagWeights: off,
      } });
    },
    say(intent, a, b, opinion) { const line = L.speak(intent, { speaker: a, listener: b, opinion }); return line?.text || null; },
  };
}
export const BANNED = new RegExp(['em' + 'ber', 'veil', 'mus' + 'ter', 'rim(?![a-z])', 'gyre', 'shove'].join('|'), 'i');   // (spelt in parts so the word check does not flag this list itself)
export function makeNames(gen) {
  const fn = (race, sex, seed) => {
    try {
      // never a banned word inside a made-up name (docs/banned-names.md: ember, veil, muster, rim, gyre, shove)
      for (let k = 0; k < 8; k++) {
        const r = gen.generate('person.full', { race, gender: sex === 'female' ? 'f' : 'm', seed: seed + k * 7919 });
        if (BANNED.test(r.text)) continue;
        const given = r.parts?.given || r.text.split(' ')[0];
        return { full: r.text, short: given };
      }
      return null;
    } catch { return null; }
  };
  // an artefact's name: { word, gloss } (the caller keeps one-word names with a gentle meaning)
  fn.object = (race, seed) => { try { const r = gen.generate('object', { race, seed }); return r && !BANNED.test(r.text) ? { word: r.text, gloss: r.gloss || '' } : null; } catch { return null; } };
  fn.banned = BANNED;
  return fn;
}
