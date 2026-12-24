// Phaseglass moods: each chapter is its own place — a colour ramp for the water (still → bright), a dark, a shader
// flavour (liquid or cut glass), how the trails turn, the kaleidoscope the solve folds into, and the colours the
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
  // (not built yet: the map's "still to come" page tints its cards with these)
  colours: { ramp: [[0.85, 0.16, 0.22], [0.95, 0.55, 0.15], [0.2, 0.5, 1.0], [1.0, 1.0, 1.0]], bg: [0.03, 0.01, 0.03], facet: 0, shade: 1, turn: 1, fold: 6, ui: { accent: '#ff9d8a', accent2: '#8ab6ff', ice: '#ffe0a8', deep: '#120610' } },
  drift: { ramp: [[0.2, 0.2, 0.6], [0.4, 0.6, 0.9], [0.8, 0.9, 1.0], [1.0, 0.95, 0.8]], bg: [0.01, 0.012, 0.03], facet: 0, shade: 1, turn: 1, fold: 6, ui: { accent: '#cfe0ff', accent2: '#a8f0ff', ice: '#ffffff', deep: '#060914' } },
};
export const DEFAULT_MOOD = 'first-light';
export const moodOf = id => MOODS[id] || MOODS[DEFAULT_MOOD];

/** The ramp as the shader reads it (render/shaders.js `pal`): u = 0 still … 1 bright → [r, g, b]. */
export function rampColour(mood, u) {
  const R = moodOf(mood).ramp, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  u = (1 - Math.abs(1 - (((u % 2) + 2) % 2))) * 3;
  const mix = (p, q, t) => p.map((v, k) => v + (q[k] - v) * t);
  return mix(mix(mix(R[0], R[1], ss(0, 1, u)), R[2], ss(1, 2, u)), R[3], ss(2, 3, u));
}
