// Phaseglass scenes that are not a level in play: the title's wandering water, the map (the Levels screen: every level
// of a chapter is a bud standing in water made by the levels already solved), and the passage between chapters (the
// open water folds into a kaleidoscope). Plain numbers for render/view.js draw; nothing here touches the page.
const TAU = Math.PI * 2;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The title's own water: three lights wandering, nothing to solve. */
export function attract(t, { gain = 1.15, wavelength = 2.6 } = {}) {
  const k = TAU / wavelength, e = [];
  for (let i = 0; i < 3; i++) e.push({ x: 2.9 * Math.sin(t * 0.11 * (i + 1) + i * 2.1), y: 4.6 * Math.cos(t * 0.083 * (i + 1.3) + i * 1.3), sign: 1, tone: 0 });
  return { emitters: e, k: [k, k], toneN: [3, 0], frame: 0, solved: -1, gain };
}

/**
 * Where a chapter's levels stand on the map, in field units (x −4.5 … 4.5, y −6.8 … 6.8; y down).
 *   path   a winding line from the top to the bottom (chapter 1: a walk down to the water)
 *   rose   a ring with the last level in the middle (chapter 2: a rose window)
 *   tide   a crescent open to the right (chapter 3: a low moon); across a wide screen, one long wave
 */
export const MAP_WIDE = { w: 17.2, h: 7.6 };                         // the box a wide map needs, in field units (render/view.js fits it to the screen)
export function mapLayout(kind, n, { wide = false } = {}) {
  const out = [];
  if (wide && n >= 3) {
    // a wide screen: the same shapes laid out across it (R2: at the phone's proportions the map was a thin column in the middle of a desktop)
    if (kind === 'rose' && n >= 4) {
      for (let i = 0; i < n - 1; i++) { const a = -Math.PI / 2 + i * TAU / (n - 1); out.push([+(7.0 * Math.cos(a)).toFixed(3), +(3.0 * Math.sin(a)).toFixed(3)]); }
      out.push([0, 0]);
      return out;
    }
    for (let i = 0; i < n; i++) {
      const x = -7.2 + i * 14.4 / (n - 1);
      out.push([+x.toFixed(3), +(kind === 'tide' ? 2.5 * Math.sin(i * TAU / (n - 1) + 0.5) : (i % 2 ? 1 : -1) * 1.7 + 0.5 * Math.sin(i * 2.1 + 0.6)).toFixed(3)]);
    }
    return out;
  }
  if (kind === 'rose' && n >= 4) {
    for (let i = 0; i < n - 1; i++) { const a = -Math.PI / 2 + i * TAU / (n - 1); out.push([+(3.0 * Math.cos(a)).toFixed(3), +(4.5 * Math.sin(a)).toFixed(3)]); }
    out.push([0, 0]);
    return out;
  }
  if (kind === 'tide' && n >= 3) {                                    // a crescent, open to the right: the low moon over chapter 3's water
    for (let i = 0; i < n; i++) { const a = (300 - i * 240 / (n - 1)) * Math.PI / 180; out.push([+(0.9 + 4.3 * Math.cos(a)).toFixed(3), +(4.3 * Math.sin(a) * 1.18).toFixed(3)]); }
    return out;
  }
  for (let i = 0; i < n; i++) out.push([+((i % 2 ? 1 : -1) * 1.9 + 0.55 * Math.sin(i * 2.1 + 0.6)).toFixed(3), +(n > 1 ? -5.3 + i * 10.6 / (n - 1) : 0).toFixed(3)]);
  return out;
}

/**
 * The map's water. nodes = [{ x, y, state: 'solved' | 'open' | 'locked' }]; fade 0..1 (a page coming or going).
 * Solved and open levels are the lights; every level is a bud: open wide when solved, half open and breathing when it
 * can be played, shut when locked.
 */
export function mapScene(nodes, t, { fade = 1, gate = [0.72, 0.12], wavelength = 2.6 } = {}) {
  const k = TAU / wavelength, lit = nodes.filter(n => n.state !== 'locked');
  return {
    emitters: lit.map(n => ({ x: n.x, y: n.y, sign: fade * (n.state === 'solved' ? 1 : 0.7), tone: 0 })),
    k: [k, k], toneN: [lit.length, 0],
    targets: nodes.slice(0, 8).map((n, i) => ({ x: n.x, y: n.y, still: false, fill: n.state === 'solved' ? fade : 0, I: fade * (n.state === 'solved' ? 1.05 : n.state === 'open' ? gate[0] * (0.66 + 0.1 * Math.sin(t * 1.7 + i)) : 0.04) })),
    frame: 0, solved: -1, gain: 0.9, gate, facet: 0.6,
  };
}

/**
 * Between chapters: the wandering water folds into a ring of wedges. age = seconds since it began; n = how many wedges.
 * → the scene, with fold.a easing 0 → 1 over the first two seconds.
 */
export function passageScene(t, age, n = 6, { beat = 0 } = {}) {
  const s = attract(t, { gain: 1.25 });
  s.fold = { x: 0, y: 0, n, a: ss(0.2, 2.4, age) };
  // into a chapter of beats: the three lights slip out of tune one after the other, and the folded water starts to breathe
  // (they slide, never jump: the pitch eases in over two seconds, and each arrow has drifted by the pitch it has had so far)
  if (beat) {
    const a = 0.4, b = 2.6, u = Math.min(1, Math.max(0, (age - a) / (b - a))), p = u * u * (3 - 2 * u);
    const sofar = (b - a) * (u * u * u - u * u * u * u / 2) + Math.max(0, age - b);               // the pitch added up over time
    [0, 1, -1].forEach((dir, i) => { s.emitters[i].pitch = dir * p; s.emitters[i].phase = -TAU * ((beat * sofar * dir) % 1); });
    s.turn = beat * sofar; s.beats = true;
  }
  return s;
}
