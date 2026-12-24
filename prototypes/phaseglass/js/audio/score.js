// Phaseglass sound, the pure part: what should be heard for a given state of play. The engine (engine.js, Tone.js)
// only follows these numbers, so this is what the tests check.
//
// Buds hold the notes of one chord; a bud's loudness follows the brightness of the water at it, and until it is bright
// enough it sits a little FLAT, sliding into tune as the light arrives (a near miss can be heard). A hollow that is not
// calm adds a rough low tone. The drone opens as the level nears solved.
//
// Each chapter has its own VOICING: the chord, the scale the stray plucks come from, the drone, the shape of the bud
// voice, how long the echo is, and how a solve rings out.
//   First Light      D, open fifths and a sixth; soft triangle voices; one long echo; the solve rolls upward.
//   Looking Glasses  E with a raised fourth in the plucks (a brighter, glassier colour); bell-like sine voices with a
//                    twelfth above; short repeating echoes (mirrors); every stray pluck is answered by its mirror
//                    image in the scale; the solve rolls up and comes back down (a palindrome).
//   Slow Tides       C, minor with a ninth (darker, wider); round sine voices with an octave above; one long slow echo;
//                    and the drone itself BEATS: a second low voice sits as many beats a second away as the water
//                    has (beatHz), so the swell you see is the swell you hear, and tuning the lights stills both.
//                    The solve comes in like a tide: low and high notes by turns, closing on the middle.

export const VOICINGS = {
  'first-light': {
    buds: ['D4', 'A4', 'F#4', 'B4', 'E5', 'D5', 'A5', 'F#5'], hollows: ['D2', 'A2', 'D3', 'E2'],
    scale: ['D3', 'E3', 'F#3', 'A3', 'B3', 'D4', 'E4', 'F#4', 'A4', 'B4', 'D5', 'E5', 'F#5', 'A5'],
    drone: ['D2', 'A2', 'D3'], wave: 'triangle', shimmer: 12, echo: [0.42, 0.38], stir: 1300, roll: 'up', answer: false,
  },
  'looking-glasses': {
    buds: ['E4', 'B4', 'G#4', 'F#5', 'C#5', 'E5', 'B5', 'G#5'], hollows: ['E2', 'B2', 'E3', 'F#2'],
    scale: ['E3', 'F#3', 'G#3', 'A#3', 'B3', 'E4', 'F#4', 'G#4', 'A#4', 'B4', 'E5', 'F#5', 'G#5', 'B5'],
    drone: ['E2', 'B2', 'E3'], wave: 'sine', shimmer: 19, echo: [0.27, 0.52], stir: 2500, roll: 'mirror', answer: true,
  },
  'slow-tides': {
    buds: ['C4', 'G4', 'D#4', 'A#4', 'D5', 'C5', 'G5', 'D#5'], hollows: ['C2', 'G2', 'C3', 'D2'],
    scale: ['C3', 'D3', 'D#3', 'G3', 'A#3', 'C4', 'D4', 'D#4', 'G4', 'A#4', 'C5', 'D5', 'D#5', 'G5'],
    drone: ['C2', 'G2', 'C3'], wave: 'sine', shimmer: 12, echo: [0.62, 0.44], stir: 800, roll: 'tide', answer: false, beats: true,
  },
};
export const DEFAULT_VOICING = 'first-light';
export const voicing = id => VOICINGS[id] || VOICINGS[DEFAULT_VOICING];

// (R0 names, kept for the first chapter)
export const BUD_NOTES = VOICINGS['first-light'].buds;
export const HOLLOW_NOTES = VOICINGS['first-light'].hollows;
export const PLUCK_SCALE = VOICINGS['first-light'].scale;
export const FLAT_CENTS = 34;                      // how flat a bud sits in dark water

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ORDER = 'C C# D D# E F F# G G# A A# B'.split(' ');
/** A note name → a number that sorts low to high (C4 = 48). */
export const pitch = n => { const m = /^([A-G]#?)(\d)$/.exec(n); return m ? ORDER.indexOf(m[1]) + 12 * Number(m[2]) : 0; };

/**
 * → { buds: [{ note, gain, shimmer, cents }], hollows: [{ note, gain }], open: 0..1, progress: 0..1 }
 * results = [{ I, want, ok }] from rules/field.js evaluate; charges = fill 0..1 per target; chapter = whose voicing.
 */
export function mixFor(results, charges, rules, chapter) {
  const V = voicing(chapter), buds = [], hollows = [];
  let b = 0, h = 0, sum = 0;
  results.forEach((r, i) => {
    const c = charges[i] || 0; sum += c;
    if (r.want === 'still') hollows.push({ note: V.hollows[h++ % V.hollows.length], gain: sstep(rules.still, 0.55, r.I) * (1 - c) });
    else {
      const near = Math.min(1, Math.max(0, r.I / rules.bright));
      buds.push({ note: V.buds[b++ % V.buds.length], gain: 0.04 + 0.96 * sstep(0.15, rules.bright + 0.1, r.I), shimmer: c >= 1 ? 1 : 0, cents: FLAT_CENTS * (sstep(0.35, 1, near) - 1) });
    }
  });
  const progress = results.length ? sum / results.length : 0;
  return { buds, hollows, open: progress, progress };
}

/** The pluck for grabbing a light: lower on the field = lower note. y in field units (-8 top … 8 bottom). */
export function grabNote(y, chapter) {
  const S = voicing(chapter).scale, t = Math.min(1, Math.max(0, (8 - y) / 16));
  return S[Math.round(t * (S.length - 1))];
}

/** The note that answers a stray pluck in a mirrored voicing: its mirror image in the scale (null where nothing answers). */
export function answerNote(note, chapter) {
  const V = voicing(chapter), i = V.scale.indexOf(note);
  return V.answer && i >= 0 ? V.scale[V.scale.length - 1 - i] : null;
}

/** The notes rung when a level is solved: the buds' own notes low to high and on up; a mirrored voicing comes back down. */
export function solveRoll(nBuds, chapter) {
  const V = voicing(chapter), own = V.buds.slice(0, Math.max(1, Math.min(8, nBuds)));
  const root = V.drone[0].replace(/\d$/, ''), fifth = V.drone[1].replace(/\d$/, '');
  const up = [...own].sort((a, b) => pitch(a) - pitch(b)).concat([`${root}5`, `${fifth}5`, `${root}6`]).filter((n, i, a) => a.indexOf(n) === i).sort((a, b) => pitch(a) - pitch(b));
  if (V.roll === 'tide') { const out = []; for (let lo = 0, hi = up.length - 1; lo <= hi; lo++, hi--) { out.push(up[lo]); if (hi > lo) out.push(up[hi]); } return out; }      // low, high, low, high … closing on the middle
  return V.roll === 'mirror' ? [...up, ...up.slice(0, -1).reverse()] : up;
}

/**
 * The second low voice of a beating drone: how many Hz it sits above the drone and how loud it is, for water that
 * beats `hz` times a second (0 = in tune: it falls silent, the drone is one steady voice). Two voices that far apart
 * swell and fade exactly that many times a second: the beat seen is the beat heard.
 */
export const droneBeat = hz => ({ offset: Math.max(0, hz), gain: hz > 0 ? 1 : 0 });

/** The pluck for a tap that tunes a light: the root, a step up for sharp, a step down for flat. */
export function tuneNote(pitch, chapter) {
  const S = voicing(chapter).scale, i = Math.min(S.length - 1, Math.max(0, 5 + Math.round(pitch)));
  return S[i];
}

/** How loud the stir of the water is for a light moving at \`speed\` field units a second (0..1). */
export const stirGain = speed => sstep(0.3, 9, Math.max(0, speed));

/** Master loudness for the Sound setting. */
export const VOLUME = { off: 0, soft: 0.32, full: 0.8 };
