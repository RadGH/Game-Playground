// Phaseglass moods: each chapter is its own place — a colour ramp for the water (still → bright), a dark, a shader
// flavour (liquid, cut glass, shot silk or drift), how the trails turn (and whether they breathe), the kaleidoscope the solve folds into, and the colours the
// screens' own accents take (css/phaseglass.css reads them as --pg-* variables). Plain data: the picture
// (render/view.js), the map and the small level pictures (ui/thumb.js) all read this one table.
export const MOODS = {
  // First Light: open water at dusk — azure in the still, violet and rose between, gold where the ripples agree
  'first-light': {
    ramp: [[0.08, 0.40, 1.0], [0.52, 0.16, 1.0], [1.0, 0.22, 0.56], [1.0, 0.72, 0.36]], bg: [0.016, 0.014, 0.05],
    facet: 0, shade: 1, turn: 1, fold: 6,
    ui: { accent: '#ffd98a', accent2: '#ffaabe', ice: '#8fe9ff', deep: '#070614' },
  },
  // Looking Glasses: inside cut glass — bottle green in the still, emerald and ice between, rose-white where they agree
  'looking-glasses': {
    ramp: [[0.0, 0.34, 0.5], [0.0, 0.9, 0.5], [0.3, 0.95, 1.0], [1.0, 0.5, 0.86]], bg: [0.004, 0.028, 0.036],
    facet: 1, shade: 0.5, turn: -1, fold: 8,
    ui: { accent: '#a8f7d6', accent2: '#ffb3e0', ice: '#ffd0ee', deep: '#03100f' },
  },
  // Slow Tides: a night sea under a low red moon — deep sea green in the still, crimson and hot orange between, moon
  // cream where the ripples agree, and sea-green threads over all of it. Shot silk: fine threads of the same waves shimmer inside the fringes and drift with the
  // beat; the trails draw in and out with it; the passage folds the water onto its own reflection (fold 2), and a
  // solve blooms five ways (burstN).
  'slow-tides': {
    ramp: [[0.04, 0.24, 0.32], [0.9, 0.04, 0.4], [1.0, 0.36, 0.1], [1.0, 0.86, 0.7]], bg: [0.02, 0.006, 0.026],
    facet: 0, silk: 1, breathe: 1, shade: 1, turn: 1, fold: 2, burstN: 5,
    ui: { accent: '#ffb38a', accent2: '#9ff5e6', ice: '#c4fff4', deep: '#120509' },
  },
  // Colours: two lights that never meet — rose (wine in the still, crimson and coral between, peach where the ripples
  // agree) and blue (midnight, azure, cyan, ice). Where both are bright the water turns pearl, shot through with the
  // colours of oil on water; everywhere a faint lattice where the two sets of ripples cross. The trails turn their
  // colours a little further at every echo (a rainbow tunnel on Vivid and Wild), the lens splits colour harder (a
  // prism), the passage folds three ways and a solve blooms seven ways.
  colours: {
    ramp: [[0.4, 0.02, 0.16], [1.0, 0.05, 0.22], [1.0, 0.3, 0.12], [1.0, 0.72, 0.4]], rampB: [[0.02, 0.06, 0.5], [0.03, 0.3, 1.0], [0.05, 0.7, 1.0], [0.6, 0.95, 1.0]], bg: [0.01, 0.006, 0.028],
    facet: 0, duo: 1, trailHue: 0.16, chroma: 2.2, shade: 1, turn: -1, fold: 3, burstN: 7,
    ui: { accent: '#ffc9a3', accent2: '#8fd6ff', ice: '#e9dcff', deep: '#0b0616' },
  },
  // Drift: ink let go in deep water — navy in the still, then magenta, then electric cyan, and a warm pale gold where
  // the ripples agree: the colours do not run from cool to warm like the other chapters', they cross over, so every
  // fringe is ringed like a soap film. Nothing here holds still: a slow spiral of colour turns through the water
  // (flow), the trails swirl three times as hard and draw in and out with the level's own cycle, the passage folds
  // four ways and wheels, and a solve blooms nine ways.
  // The ending's last picture: dusk colours again, brighter, and trails that turn right round the colour wheel as they
  // echo — so the mandala passes through every chapter's colours
  ending: { ramp: [[0.1, 0.3, 1.0], [0.7, 0.12, 1.0], [1.0, 0.26, 0.5], [1.0, 0.8, 0.42]], bg: [0.014, 0.01, 0.04], facet: 0, shade: 1, turn: 1, fold: 5, trailHue: 0.3, ui: { accent: '#ffe3a8', accent2: '#ffaabe', ice: '#c4f0ff', deep: '#070614' } },
};
MOODS.drift = {
  ramp: [[0.1, 0.06, 0.44], [0.86, 0.08, 0.9], [0.0, 0.82, 1.0], [1.0, 0.82, 0.5]], bg: [0.01, 0.006, 0.036],
  facet: 0, flow: 1, swirl: 3, breathe: 0.7, spin: 1, shade: 1, turn: 1, fold: 4, burstN: 9,
  ui: { accent: '#9ff3ff', accent2: '#f5b3ff', ice: '#fff0c9', deep: '#07061a' },
};
// Last Chord (the last level of the game) wears every chapter at once: Colours' two lights (rose and blue: the level
// has both), threads of shot silk, Drift's spiral and swirl, a mirror from Looking Glasses in the level itself, on First Light's dusk.
MOODS['last-chord'] = {
  ramp: MOODS.colours.ramp, rampB: MOODS.colours.rampB, bg: MOODS['first-light'].bg,
  facet: 0, silk: 0.3, duo: 1, flow: 1, swirl: 2, gain: 0.84, breathe: 0.7, spin: 1, trailHue: 0.1, chroma: 1.6, shade: 1, turn: 1, fold: 5, burstN: 5,
  ui: { accent: '#ffe3a8', accent2: '#8fd6ff', ice: '#e9dcff', deep: '#0b0616' },
};
// (the order chapters were built in is the order the ending plays them: the ending's own mood stays last in spirit, not in this table)
export const DEFAULT_MOOD = 'first-light';
export const moodOf = id => MOODS[id] || MOODS[DEFAULT_MOOD];

/** The ramp as the shader reads it (render/shaders.js `pal`): u = 0 still … 1 bright → [r, g, b]. */
export function rampColour(mood, u) {
  const R = moodOf(mood).ramp, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  u = (1 - Math.abs(1 - (((u % 2) + 2) % 2))) * 3;
  const mix = (p, q, t) => p.map((v, k) => v + (q[k] - v) * t);
  return mix(mix(mix(R[0], R[1], ss(0, 1, u)), R[2], ss(1, 2, u)), R[3], ss(2, 3, u));
}
