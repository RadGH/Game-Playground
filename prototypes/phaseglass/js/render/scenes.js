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
 *   braid  two strands that cross and cross again (chapter 4: two colours of light)
 *   spiral a spiral wound inward to the last level in the middle (chapter 5: everything turns)
 */
/** How far from the middle line (and on which side) the i-th of n levels stands on a braid: widest at the ends, on the line in the middle. */
const braidOut = (i, n) => { const a = Math.abs(1 - 2 * i / (n - 1)); return a < 1e-6 ? 0 : (i % 2 ? 1 : -1) * (i > (n - 1) / 2 ? -1 : 1) * (1.55 + 1.35 * a); };       // (signed: each strand changes sides at the middle)
/** Which strand of a braid a spot of the map is on (−1 or 1): left / right on a phone's tall map, lower / upper on a wide one. In a chapter of two colours the −1 strand is the blue light. */
export const strandOf = (spot, wide = false) => ((wide ? -spot[1] : spot[0]) < 0 ? -1 : 1);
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
    if (kind === 'braid') { for (let i = 0; i < n; i++) out.push([+(-7.2 + i * 14.4 / (n - 1)).toFixed(3), +(-0.8 * braidOut(i, n)).toFixed(3)]); return out; }
    if (kind === 'spiral') return spiral(n, 7.3, 3.1, -Math.PI);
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
  if (kind === 'spiral' && n >= 3) return spiral(n, 3.25, 5.4, -Math.PI / 2);
  if (kind === 'braid' && n >= 3) {                                   // two strands that start wide apart, cross in the middle and part again
    for (let i = 0; i < n; i++) out.push([+braidOut(i, n).toFixed(3), +(-5.3 + i * 10.6 / (n - 1)).toFixed(3)]);
    return out;
  }
  for (let i = 0; i < n; i++) out.push([+((i % 2 ? 1 : -1) * 1.9 + 0.55 * Math.sin(i * 2.1 + 0.6)).toFixed(3), +(n > 1 ? -5.3 + i * 10.6 / (n - 1) : 0).toFixed(3)]);
  return out;
}

/** A spiral wound inward: the first level on the rim, each next one a fifth of a turn on and closer in, the last in the middle. */
function spiral(n, rx, ry, a0) {
  const out = [];
  for (let i = 0; i < n - 1; i++) { const a = a0 + i * TAU * 0.215, r = 1 - 0.4 * i / (n - 2 || 1); out.push([+(rx * r * Math.cos(a)).toFixed(3), +(ry * r * Math.sin(a)).toFixed(3)]); }
  out.push([0, 0]);
  return out;
}

/**
 * The map's water. nodes = [{ x, y, state: 'solved' | 'open' | 'locked' }]; fade 0..1 (a page coming or going).
 * Solved and open levels are the lights; every level is a bud: open wide when solved, half open and breathing when it
 * can be played, shut when locked.
 */
export function mapScene(nodes, t, { fade = 1, gate = [0.72, 0.12], wavelength = 2.6, duo = false, spin = 0 } = {}) {
  const k = TAU / wavelength, lit = nodes.filter(n => n.state !== 'locked');
  // a chapter of two colours: each strand of its map is a colour of light (the levels on the left blue, on the right rose)
  const tone = n => (duo && n.side < 0 ? 1 : 0), n1 = lit.filter(n => tone(n)).length;
  return {
    // (a chapter where nothing holds still: each level's light circles its own bud, slowly, by turns one way and the other)
    emitters: lit.map((n, i) => { const a = spin ? t * 0.35 * (i % 2 ? -1 : 1) + i * 1.9 : 0, r = spin ? 0.34 : 0; return { x: n.x + r * Math.cos(a), y: n.y + r * Math.sin(a), sign: fade * (n.state === 'solved' ? 1 : 0.7), tone: tone(n) }; }),
    k: [k, k], toneN: [lit.length - n1, n1], duo: duo ? 1 : 0,
    targets: nodes.slice(0, 8).map((n, i) => ({ x: n.x, y: n.y, still: false, tone: tone(n), fill: n.state === 'solved' ? fade : 0, I: fade * (n.state === 'solved' ? 1.05 : n.state === 'open' ? gate[0] * (0.66 + 0.1 * Math.sin(t * 1.7 + i)) : 0.04) })),
    frame: 0, solved: -1, gain: 0.9, gate, facet: 0.6,
  };
}

/**
 * Between chapters: the wandering water folds into a ring of wedges. age = seconds since it began; n = how many wedges.
 * → the scene, with fold.a easing 0 → 1 over the first two seconds.
 */
export function passageScene(t, age, n = 6, { beat = 0, duo = false, spin = 0 } = {}) {
  const s = attract(t, { gain: 1.25 });
  // into a chapter where nothing holds still: each wandering light starts to circle (the circles open slowly), and
  // the folded water wheels round, gathering way — never faster than a turn in twelve seconds
  if (spin) {
    const open = ss(0.3, 3.2, age);
    s.emitters.forEach((e, i) => { const a = age * (0.9 + 0.25 * i) * (i % 2 ? -1 : 1) + i * 2.1; e.x += 1.1 * open * Math.cos(a); e.y += 1.1 * open * Math.sin(a); });
    s.gain = 1.05;                                                   // (three lights that agree go past bright: held down a little, so the gold does not wash to white)
    const u = Math.min(1, Math.max(0, (age - 0.4) / 3.6));
    s.spinRot = 0.52 * (3.6 * (u * u * u - u * u * u * u / 2) + Math.max(0, age - 4));      // (its turning speed eased in over 3.6 s, added up: the wheel never jumps)
  }
  // into a chapter of two colours: a fourth light wanders in, and the four part into two families that no longer meet
  // (the picture eases the second family's colours in as the mood changes: render/view.js)
  if (duo) {
    s.emitters.push({ x: 2.9 * Math.sin(t * 0.07 + 4.4), y: 4.6 * Math.cos(t * 0.19 + 0.6), sign: 1, tone: 0 });
    s.emitters.forEach((e, i) => { e.tone = i % 2; });
    s.toneN = [2, 2]; s.duo = 1;
  }
  s.fold = { x: 0, y: 0, n, a: ss(0.2, 2.4, age), rot: s.spinRot || 0 };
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

/**
 * The ending: the whole journey played out without a word. One part per chapter built, in order: its levels stand
 * where they stand on the map and wake one after the other as lights (only those the player solved: the rest stay
 * shut), in the chapter's own colours and water; then the constellation folds into the chapter's mandala and sinks.
 * Last, every chapter of the game stands in one ring — an open gold bud for each one finished, a shut bud for each
 * still to come — and the water blooms as many ways as there are chapters.
 *   chapters = [{ id, map, solved: [true | false per level], fold, beat, duo, spin }]   later = how many chapters are still to come
 * → { scene, mood, part (index, the last = the ring), opened (buds woken so far, counted across the parts), done }
 */
export const ENDING = { part: 6, ring: 9, card: 6.2 };              // seconds: a chapter's part, the ring, when the card rises (after the ring starts)
export const endingLength = n => n * ENDING.part + ENDING.ring;
export function endingScene(age, chapters, later = 0, { wide = false, gate = [0.72, 0.12] } = {}) {
  age = Math.max(0, age);                                            // (a frame's clock can read a hair before the moment the ending was started)
  const k = TAU / 2.6, part = Math.min(chapters.length, Math.floor(age / ENDING.part));
  let opened = 0;
  for (let c = 0; c < Math.min(part, chapters.length); c++) opened += chapters[c].solved.filter(Boolean).length;
  if (part < chapters.length) {
    const ch = chapters[part], st = age - part * ENDING.part, n = ch.solved.length;
    // (a chapter where nothing holds still: its whole constellation turns slowly as it wakes)
    const turn = ch.spin ? 0.16 * st : 0, tc = Math.cos(turn), ts = Math.sin(turn), sq = wide ? 0.6 : 1;      // (turned as a round thing: a wide map is squeezed to a ring first)
    const spots = mapLayout(ch.map || 'path', n, { wide }).map(([x, y]) => (ch.spin ? [(x * sq * tc - y * ts) / sq, x * sq * ts + y * tc] : [x, y]));
    const fit = wide ? 0.5 : 0.9;                                    // (a wide map is laid out for a wider box than the field)
    const wake = spots.map((_, i) => 0.5 + i * 3 / n), up = i => (ch.solved[i] ? ss(wake[i], wake[i] + 0.9, st) : 0);
    opened += spots.filter((_, i) => ch.solved[i] && st >= wake[i] + 0.45).length;
    const tone = i => (ch.duo && strandOf(spots[i], wide) < 0 ? 1 : 0), lit = spots.map((_, i) => i).filter(i => ch.solved[i]), n1 = lit.filter(tone).length;
    const scene = {
      emitters: lit.map(i => ({ x: spots[i][0] * fit, y: spots[i][1] * fit, sign: up(i), tone: tone(i), ...(ch.beat ? { pitch: (i % 3) - 1 } : {}) })),
      k: [k, k], toneN: [Math.max(1, lit.length - n1), n1], duo: ch.duo ? 1 : 0,
      targets: spots.slice(0, 8).map((p, i) => ({ x: p[0] * fit, y: p[1] * fit, still: false, tone: tone(i), fill: up(i), I: ch.solved[i] ? 0.04 + 1.01 * up(i) : 0.04 })),
      fold: { x: 0, y: 0, n: ch.fold || 6, a: ss(3.7, 5.3, st), rot: ch.spin ? 0.3 * Math.max(0, st - 3.7) : 0 }, frame: 0, solved: -1, gate, facet: 0.8,
      gain: 0.95 * ss(0, 0.6, st) * (1 - 0.85 * ss(ENDING.part - 0.7, ENDING.part, st)),
    };
    if (ch.beat) { scene.turn = ch.beat * st; scene.beats = true; }
    return { scene, mood: ch.id, part, opened, done: false };
  }
  const st = age - chapters.length * ENDING.part, N = chapters.length + later, R = wide ? 2.7 : 3.0;
  const at = j => { const a = -Math.PI / 2 + j * TAU / N + 0.07 * st; return [R * Math.cos(a), R * Math.sin(a)]; };       // (the ring turns, slowly: the water between the buds keeps moving)
  const whole = chapters.map(ch => ch.solved.every(Boolean)), up = j => (whole[j] ? ss(0.5 + j * 0.55, 1.5 + j * 0.55, st) : 0);
  opened += chapters.filter((_, j) => whole[j] && st >= 1 + j * 0.55).length;
  const lit = chapters.map((_, j) => j).filter(j => whole[j]);
  return {
    scene: {
      emitters: [...lit.map(j => ({ x: at(j)[0], y: at(j)[1], sign: up(j), tone: 0 })), { x: 0.5 * Math.sin(st * 0.5), y: 0.5 * Math.cos(st * 0.37), sign: 0.8 * ss(0, 1.5, st), tone: 0 }],
      k: [k, k], toneN: [lit.length + 1, 0],
      targets: Array.from({ length: Math.min(8, N) }, (_, j) => ({ x: at(j)[0], y: at(j)[1], still: false, fill: j < chapters.length ? up(j) : 0, I: j < chapters.length && whole[j] ? 0.04 + 1.01 * up(j) : 0.04 })),
      frame: 0, solved: st > 3.2 ? st - 3.2 : -1, solveAt: [0, 0], burstN: N, gate, gain: 1.1 * ss(0, 0.8, st),
    },
    mood: 'ending', part: chapters.length, opened, done: st >= ENDING.ring,
  };
}
