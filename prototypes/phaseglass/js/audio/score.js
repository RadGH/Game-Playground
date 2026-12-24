// Phaseglass sound, the pure part: what should be heard for a given state of play. The engine (engine.js, Tone.js)
// only follows these numbers, so this is what the tests check.
//
// Buds hold the notes of one chord (D, no thirds that clash: D A F# B E); a bud's loudness follows the brightness of the
// water at it. A hollow that is not calm adds a rough low tone. The drone opens as the level nears solved.

export const BUD_NOTES = ['D4', 'A4', 'F#4', 'B4', 'E5', 'D5', 'A5', 'F#5'];
export const HOLLOW_NOTES = ['D2', 'A2', 'D3', 'E2'];
export const PLUCK_SCALE = ['D3', 'E3', 'F#3', 'A3', 'B3', 'D4', 'E4', 'F#4', 'A4', 'B4', 'D5', 'E5', 'F#5', 'A5'];

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * → { buds: [{ note, gain, shimmer }], hollows: [{ note, gain }], open: 0..1, progress: 0..1 }
 * results = [{ I, want, ok }] from rules/field.js evaluate; charges = fill 0..1 per target.
 */
export function mixFor(results, charges, rules) {
  const buds = [], hollows = [];
  let b = 0, h = 0, sum = 0;
  results.forEach((r, i) => {
    const c = charges[i] || 0; sum += c;
    if (r.want === 'still') hollows.push({ note: HOLLOW_NOTES[h++ % HOLLOW_NOTES.length], gain: sstep(rules.still, 0.55, r.I) * (1 - c) });
    else buds.push({ note: BUD_NOTES[b++ % BUD_NOTES.length], gain: 0.04 + 0.96 * sstep(0.15, rules.bright + 0.1, r.I), shimmer: c >= 1 ? 1 : 0 });
  });
  const progress = results.length ? sum / results.length : 0;
  return { buds, hollows, open: progress, progress };
}

/** The pluck for grabbing a light: lower on the field = lower note. y in field units (-8 top … 8 bottom). */
export function grabNote(y) {
  const t = Math.min(1, Math.max(0, (8 - y) / 16));
  return PLUCK_SCALE[Math.round(t * (PLUCK_SCALE.length - 1))];
}

/** The notes rolled upward when a level is solved: the buds' own notes low to high, then the octave. */
export function solveRoll(nBuds) {
  const order = ['D4', 'F#4', 'A4', 'B4', 'D5', 'E5', 'F#5', 'A5'];
  const own = BUD_NOTES.slice(0, Math.max(1, Math.min(8, nBuds)));
  return [...order.filter(n => own.includes(n)), 'D5', 'A5', 'D6'].filter((n, i, a) => a.indexOf(n) === i);
}

/** Master loudness for the Sound setting. */
export const VOLUME = { off: 0, soft: 0.32, full: 0.8 };
