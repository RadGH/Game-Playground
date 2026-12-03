// Fauna Kit — small animals built in code (pure: plain arrays): rabbits and hares, squirrels, rats, frogs and toads, fish,
// butterflies, moths, fireflies, dragonflies, midges, snakes, lizards, crabs, beetles, scorpions, and the fantasy ones
// (moon hare, spore toad, glow moth, ember salamander, crystal beetle, sky ray). Same painted style as the birds: smooth
// lofted bodies in colour regions over a painted picture, moving parts marked for the graphics card (geo.js PART).
// Faces +Z, left = +X, resting on y = 0, metres.
import { MeshData, loft, oval, blade, sheet, bez, sstep, mix3, PART, V } from './geo.js';
import { makeRng, hex, jitter, clamp, lerp } from './rng.js';

// move: how it gets about (critter-sim.js); speed m/s; wing / wiggle / leg = the material's motion numbers
export const CRITTERS = {
  rabbit: { label: 'Rabbit', build: 'small', len: 0.3, move: 'hop', speed: 2.4, picture: 'fur', leg: [0, 0.9, 1], ears: 'long', tail: 'puff',
    looks: [{ name: 'Brown', a: '#8a6a4a', b: '#e6dccb', c: '#5a4430' }, { name: 'Grey', a: '#8a8580', b: '#e8e4dc', c: '#5a5652' }, { name: 'Sandy', a: '#c8a070', b: '#f2e6d0', c: '#8a6a44' }, { name: 'White', a: '#f2efe8', b: '#ffffff', c: '#d8cfc4', eye: '#c03a3a' }, { name: 'Black and white', a: '#2a2624', b: '#f4f2ee', c: '#1a1816', patches: true }] },
  hare: { label: 'Hare', build: 'small', len: 0.48, move: 'hop', speed: 4.5, picture: 'fur', leg: [0, 1.0, 1], ears: 'hare', tail: 'puff', long: true,
    looks: [{ name: 'Brown hare', a: '#9a744a', b: '#e8dcc6', c: '#2a2018' }, { name: 'Mountain hare', a: '#f2f0ea', b: '#ffffff', c: '#2a2a2a' }, { name: 'Desert hare', a: '#c8a878', b: '#f0e6d2', c: '#6a5038', bigEars: true }] },
  moon_hare: { label: 'Moon hare', build: 'small', len: 0.48, move: 'hop', speed: 4, picture: 'fur', leg: [0, 1.0, 1], ears: 'hare', tail: 'puff', long: true, glowEars: true, fantasy: true,
    looks: [{ name: 'Silver', a: '#d8dce8', b: '#ffffff', c: '#9ad0ff' }, { name: 'Pale gold', a: '#ecdcb4', b: '#fffaf0', c: '#ffd77a' }] },
  squirrel: { label: 'Squirrel', build: 'small', len: 0.2, move: 'dart', speed: 3.5, picture: 'fur', leg: [0, 0.8, 1], ears: 'tuft', tail: 'bushy',
    looks: [{ name: 'Red', a: '#b8582a', b: '#f2e6d4', c: '#8a3a1a' }, { name: 'Grey', a: '#8a8884', b: '#efece6', c: '#6a5a4a' }, { name: 'Dark', a: '#3a2c24', b: '#8a6a52', c: '#1a1410' }] },
  rat: { label: 'Rat', build: 'small', len: 0.2, move: 'scurry', speed: 2.6, picture: 'fur', leg: [0, 0.8, 1], ears: 'round', tail: 'thin',
    looks: [{ name: 'Brown rat', a: '#6e5a48', b: '#b8aa98', c: '#4a3a2e' }, { name: 'Black rat', a: '#2c2a2a', b: '#4a4646', c: '#1a1818' }, { name: 'Field mouse', a: '#a8784a', b: '#f0e6d6', c: '#7a5430', scale: 0.45 }, { name: 'White', a: '#f2f0ec', b: '#ffffff', c: '#e8d8d0', eye: '#c03a3a' }] },
  frog: { label: 'Frog', build: 'frog', len: 0.08, move: 'hop', speed: 1.4, picture: 'skin', leg: [0, 0.7, 1],
    looks: [{ name: 'Green frog', a: '#4e8a3a', b: '#e6e0b0', c: '#2a4a1e', spots: true }, { name: 'Brown toad', a: '#7a6248', b: '#c8b494', c: '#4a3a28', warts: true, scale: 1.3 }, { name: 'Tree frog', a: '#4ec83a', b: '#f2f0d8', c: '#e0602a', eye: '#d02a1a', scale: 0.7 }, { name: 'Poison frog', a: '#2a6ad8', b: '#1a2a5a', c: '#111111', spots: true, scale: 0.6 }, { name: 'Yellow poison frog', a: '#f0d020', b: '#2a2a2a', c: '#111111', spots: true, scale: 0.6 }] },
  spore_toad: { label: 'Spore toad', build: 'frog', len: 0.2, move: 'hop', speed: 1.2, picture: 'skin', leg: [0, 0.6, 1], fantasy: true, caps: true,
    looks: [{ name: 'Teal caps', a: '#5a6a4a', b: '#c8c0a0', c: '#3ae0d0', warts: true }, { name: 'Violet caps', a: '#5a5048', b: '#c8b8a8', c: '#c47aff', warts: true }, { name: 'Red caps', a: '#6a5a40', b: '#d8c8a0', c: '#ff5a3a', warts: true }] },
  fish: { label: 'Fish', build: 'fish', len: 0.25, move: 'swim', speed: 1.6, picture: 'scale', wiggle: [0.07, 0.75, 0],
    looks: [{ name: 'Trout', a: '#6a7a5a', b: '#e8e0cc', c: '#d0603a', spots: true }, { name: 'Perch', a: '#7a8a3a', b: '#e8e0b0', c: '#d04a2a', bands: true }, { name: 'Carp', a: '#d8902a', b: '#f4d8a0', c: '#f0f0e8', scale: 1.6 }, { name: 'Silver minnow', a: '#8a9aa8', b: '#f2f4f6', c: '#4a5a6a', scale: 0.45 }, { name: 'Reef fish', a: '#2a9ad8', b: '#f0d020', c: '#111111', bands: true, scale: 0.8 }] },
  butterfly: { label: 'Butterfly', build: 'flutter', len: 0.025, span: 0.07, move: 'flutter', speed: 1.2, picture: 'membrane', wing: [0.15, 0.1, 0.3], wings: 'butterfly', flap: 9,
    looks: [{ name: 'Orange', a: '#e8782a', b: '#2a1e18', c: '#f4f0e6', veins: true }, { name: 'Blue', a: '#3a7ae8', b: '#1a2440', c: '#f4f8ff' }, { name: 'White', a: '#f4f2ea', b: '#3a3a3a', c: '#e8e4d0' }, { name: 'Yellow', a: '#f0d23a', b: '#6a5a20', c: '#f8f0b0' }, { name: 'Peacock', a: '#a8302a', b: '#2a1a18', c: '#3a6ae0', eyes: true }, { name: 'Swallowtail', a: '#f2e070', b: '#1a1a1a', c: '#3a6ae0', tails: true, scale: 1.3 }] },
  moth: { label: 'Moth', build: 'flutter', len: 0.022, span: 0.05, move: 'flutter', speed: 1, picture: 'membrane', wing: [0.1, 0.05, 0.2], wings: 'moth', flap: 14,
    looks: [{ name: 'Dusty brown', a: '#8a7a64', b: '#5a4a3a', c: '#c8b89a' }, { name: 'Pale', a: '#e8e2d2', b: '#a8a090', c: '#ffffff' }, { name: 'Tiger', a: '#e0742a', b: '#2a1e18', c: '#f4e8d0', veins: true }, { name: 'Silk moth', a: '#9ad87a', b: '#5a8a4a', c: '#f0e070', eyes: true, scale: 2.2 }] },
  glow_moth: { label: 'Glow moth', build: 'flutter', len: 0.04, span: 0.13, move: 'drift', speed: 0.8, picture: 'membrane', wing: [0.25, 0.15, 0.3], wings: 'luna', flap: 4, fantasy: true, glow: true,
    looks: [{ name: 'Cyan', a: '#c8f0f0', b: '#5a8aa0', c: '#40f0ff', eyes: true }, { name: 'Violet', a: '#e0c8f8', b: '#6a4a90', c: '#c070ff', eyes: true }, { name: 'Gold', a: '#f8ecc0', b: '#8a6a30', c: '#ffc840', eyes: true }, { name: 'Rose', a: '#f8d0dc', b: '#8a4a5a', c: '#ff70a0', eyes: true }] },
  firefly: { label: 'Firefly', build: 'flutter', len: 0.014, span: 0.022, move: 'drift', speed: 0.6, picture: 'shell', wing: [0, 0, 0.6], wings: 'beetle', flap: 30, glow: true, glowTail: true,
    looks: [{ name: 'Yellow-green', a: '#3a3020', b: '#d8a040', c: '#d8ff5a' }, { name: 'Amber', a: '#3a2a1a', b: '#d87a30', c: '#ffb040' }, { name: 'Blue', a: '#1a2030', b: '#5a7ad8', c: '#5ad0ff' }] },
  dragonfly: { label: 'Dragonfly', build: 'flutter', len: 0.07, span: 0.1, move: 'dart', speed: 4, picture: 'membrane', wing: [0, 0, 0.05], wings: 'dragon', flap: 28,
    looks: [{ name: 'Blue', a: '#3a8ae0', b: '#1a2a40', c: '#e8f4ff' }, { name: 'Red', a: '#d8302a', b: '#3a1a18', c: '#fff0e8' }, { name: 'Green', a: '#3ab85a', b: '#1a3a20', c: '#eefff0' }, { name: 'Gold', a: '#e0b030', b: '#3a2a10', c: '#fffbe8' }] },
  bee: { label: 'Bee', build: 'flutter', len: 0.014, span: 0.024, move: 'forage', speed: 2.2, picture: 'membrane', wing: [0, 0, 0.6], wings: 'bee', flap: 45, stripes: true,
    looks: [{ name: 'Honey bee', a: '#c8902a', b: '#e0b04a', c: '#2a1e14' }, { name: 'Bumblebee', a: '#e8c030', b: '#2a2220', c: '#2a2220', scale: 1.5, tailCol: '#f2eee2' }, { name: 'Dark honey bee', a: '#7a5a2a', b: '#a8844a', c: '#1e1610' }] },
  midges: { label: 'Midge', build: 'flutter', len: 0.006, span: 0.008, move: 'swarm', speed: 0.8, picture: 'membrane', wing: [0, 0, 0.4], wings: 'moth', flap: 40,
    looks: [{ name: 'Dark', a: '#2a2622', b: '#1a1816', c: '#c8c0b0' }, { name: 'Pale', a: '#b8b0a0', b: '#6a6458', c: '#f0ece0' }] },
  snake: { label: 'Snake', build: 'snake', len: 1.0, move: 'slither', speed: 0.6, picture: 'scale', wiggle: [0.09, 1.6, 0],
    looks: [{ name: 'Grass snake', a: '#4a6a3a', b: '#d8d4b0', c: '#f0d03a', collar: true }, { name: 'Adder', a: '#9a8a6a', b: '#d8ccb0', c: '#1a1a18', zigzag: true, scale: 0.7 }, { name: 'Desert', a: '#d0a878', b: '#f0e2c8', c: '#8a5a3a', bands: true }, { name: 'Coral', a: '#d0302a', b: '#f0d020', c: '#111111', rings: true, scale: 0.8 }, { name: 'Python', a: '#8a7a4a', b: '#e0d4b0', c: '#3a2a1a', blotch: true, scale: 2.2 }] },
  lizard: { label: 'Lizard', build: 'lizard', len: 0.25, move: 'dart', speed: 3, picture: 'scale', wiggle: [0.05, 0.9, 0], leg: [0, 0.8, 1],
    looks: [{ name: 'Green', a: '#4a9a3a', b: '#d8e0b0', c: '#2a5a20' }, { name: 'Sand', a: '#c8a878', b: '#f0e2c8', c: '#8a6a44', spots: true }, { name: 'Striped', a: '#5a4a3a', b: '#d8ccb0', c: '#e8d8a0', stripes: true }, { name: 'Blue-tailed', a: '#3a3a3a', b: '#c8c0b0', c: '#3a8ae0', blueTail: true, stripes: true }, { name: 'Gecko', a: '#d8ccb0', b: '#f4efe4', c: '#8a7a6a', spots: true, scale: 0.7 }] },
  ember_salamander: { label: 'Ember salamander', build: 'lizard', len: 0.4, move: 'dart', speed: 2.5, picture: 'skin', wiggle: [0.06, 0.9, 0], leg: [0, 0.8, 1], fantasy: true, glow: true, cracks: true, frill: true,
    looks: [{ name: 'Orange', a: '#2a2220', b: '#3a2a24', c: '#ff7a1a' }, { name: 'Red', a: '#241c1c', b: '#3a2222', c: '#ff3a1a' }, { name: 'Blue flame', a: '#1c2028', b: '#2a3038', c: '#3ab0ff' }] },
  crab: { label: 'Crab', build: 'bug', len: 0.13, move: 'scuttle', speed: 1.4, picture: 'shell', leg: [1, 0.5, 2], legs: 8, claws: true, wide: true,
    looks: [{ name: 'Red', a: '#c8402a', b: '#f0c8a0', c: '#e8e0d0' }, { name: 'Green shore crab', a: '#4a6a3a', b: '#d8c890', c: '#2a3a20' }, { name: 'Blue', a: '#3a5ab0', b: '#e0d8c8', c: '#d84a2a' }, { name: 'Sand', a: '#d8b890', b: '#f4ead8', c: '#8a6a4a' }, { name: 'Coconut crab', a: '#5a3a8a', b: '#e08a4a', c: '#3a2a5a', scale: 2.6 }] },
  beetle: { label: 'Beetle', build: 'bug', len: 0.035, move: 'crawl', speed: 0.18, picture: 'shell', leg: [0, 0.5, 2], legs: 6, shell: true,
    looks: [{ name: 'Black', a: '#1a1a1e', b: '#2a2a30', c: '#4a4a5a' }, { name: 'Green sheen', a: '#2a7a4a', b: '#1a3a2a', c: '#6ad0a0' }, { name: 'Stag beetle', a: '#4a2a1a', b: '#2a1a10', c: '#7a4a2a', jaws: true, scale: 1.8 }, { name: 'Dung beetle', a: '#2a2a2e', b: '#1a1a1e', c: '#5a5a6a', scale: 1.2 }, { name: 'Ladybird', a: '#d82a22', b: '#1a1a1a', c: '#111111', dots: true, scale: 0.35 }] },
  crystal_beetle: { label: 'Crystal beetle', build: 'bug', len: 0.16, move: 'crawl', speed: 0.3, picture: 'shell', leg: [0, 0.5, 2], legs: 6, shell: true, crystals: true, fantasy: true, glow: true,
    looks: [{ name: 'Amethyst', a: '#3a2a4a', b: '#2a1e34', c: '#c07aff' }, { name: 'Aquamarine', a: '#2a3a44', b: '#1e2a30', c: '#5ae0e8' }, { name: 'Rose quartz', a: '#4a2e38', b: '#30202a', c: '#ff8ab8' }, { name: 'Citrine', a: '#4a3a20', b: '#302614', c: '#ffc83a' }] },
  scorpion: { label: 'Scorpion', build: 'bug', len: 0.1, move: 'crawl', speed: 0.6, picture: 'shell', leg: [0, 0.5, 2], legs: 8, claws: true, stinger: true,
    looks: [{ name: 'Sand', a: '#c8a060', b: '#e0c890', c: '#8a6a3a' }, { name: 'Black', a: '#1e1c1c', b: '#2c2828', c: '#4a4040' }, { name: 'Red', a: '#9a3a22', b: '#c86a3a', c: '#5a2214' }] },
  sky_ray: { label: 'Sky ray', build: 'ray', len: 1.2, span: 1.3, move: 'glide', speed: 3, picture: 'skin', wing: [2.4, 0.4, 0], fantasy: true, glow: true, flap: 0.5,
    looks: [{ name: 'Dusk blue', a: '#3a4a7a', b: '#d8e0f0', c: '#8ad8ff' }, { name: 'Pearl', a: '#d8d4e0', b: '#ffffff', c: '#ffd0f0' }, { name: 'Deep violet', a: '#3a2a5a', b: '#c8b8e0', c: '#c07aff' }] },
};
export const CRITTER_IDS = Object.keys(CRITTERS);

/** A bee's body: dark bands across the abdomen (the back end of the body loft), a fuzzy thorax, a pale tail on a bumblebee. */
function beePaint(t, L, fixed) {
  if (t < 0.6) { if (L.tailCol && t < 0.14) return { paint: [0, 0, 0, 1], col: fixed(L.tailCol) }; return Math.sin(t * Math.PI * 8.5) > 0.15 ? { paint: [0, 0, 1, 0] } : { paint: mix3(0, 0) }; }
  return { paint: mix3(1, 0) };
}

export function critterSpec(kind, { seed = 1, look = null } = {}) {
  const K = CRITTERS[kind]; if (!K) throw new Error('faunakit: unknown critter ' + kind);
  const rng = makeRng((seed * 2246822519) >>> 0 ^ kind.length * 131);
  const li = look != null ? ((look % K.looks.length) + K.looks.length) % K.looks.length : Math.floor(rng() * K.looks.length);
  const L = K.looks[li];
  const size = (L.scale || 1) * (0.88 + rng() * 0.24);
  const col = n => (L[n] ? jitter(hex(L[n]), rng, 0.06, 0.02) : null);
  return { kind, look: li, lookName: L.name, seed, size, len: K.len * size, L, colors: { a: col('a'), b: col('b'), c: col('c') } };
}

const QR = { high: 1, medium: 0.75, low: 0.5 };

export function critterMesh(spec, quality = 'medium') {
  const K = CRITTERS[spec.kind], L = spec.L, q = QR[quality] || 0.75;
  const R = n => Math.max(3, Math.round(n * q));
  const md = new MeshData();
  const S = spec.len, fixed = c => hex(c), EYE = fixed(L.eye || '#0e0c0c');
  const eye = (c, r, pivot = [0, 0, 0], part = PART.body) => {
    md.with({ part, pivot, paint: () => ({ paint: [0, 0, 0, 1], col: EYE }) }, () => oval(md, c, [r, r, r], { rings: R(6), segs: R(8) }));
    md.with({ part, pivot, paint: () => ({ paint: [0, 0, 0, 1], col: [1, 1, 1] }) }, () => oval(md, [c[0] + Math.sign(c[0]) * r * 0.45, c[1] + r * 0.5, c[2] + r * 0.4], [r * 0.3, r * 0.3, r * 0.3], { rings: 3, segs: 5 }));
  };
  const build = BUILDERS[K.build];
  build({ md, K, L, S, spec, R, fixed, eye, q });
  return { arrays: md.finish({ shadeTop: 1.12, shadeBottom: 0.7, crease: 0.1 }).arrays() };
}

const BUILDERS = {
  // rabbit, hare, moon hare, squirrel, rat: egg body, head and muzzle, ears, four legs, tail
  small({ md, K, L, S, R, fixed, eye }) {
    const long = K.long ? 1.15 : 1, rat = K.tail === 'thin';
    const bw = S * (rat ? 0.2 : 0.27), bh = S * (rat ? 0.2 : 0.3), legH = S * (rat ? 0.12 : 0.18);
    const by = legH + bh * 0.8;
    const back = [0, by, -S * 0.42], front = [0, by + S * (rat ? 0.02 : 0.08), S * 0.38];
    md.with({ paint: ({ sa = 0, t = 0, ca = 0 }) => ({ paint: mix3(sstep(0.0, -0.7, sa), L.patches ? (Math.sin(t * 9 + ca * 4) > 0.4 ? 1 : 0) : 0) }), s: p => clamp(0.5 - p[2] / S, 0, 1) }, () => loft(md, {
      rings: R(14), segs: R(14), uScale: 2, vScale: 2,
      path: t => [0, lerp(back[1], front[1], t), lerp(back[2], front[2], t)],
      radius: (t, a) => { const e = Math.pow(Math.sin(Math.PI * (0.03 + 0.94 * t)), 0.55) * (1.1 - 0.35 * t); return [bw * e, bh * e]; },
    }));
    const pivot = [0, front[1] + bh * 0.3, front[2] - S * 0.05];
    const hr = S * (rat ? 0.15 : 0.2), hc = [0, front[1] + bh * (rat ? 0.25 : 0.65), front[2] + hr * (rat ? 0.9 : 0.5)];
    const head = () => ({ part: PART.head, pivot });
    md.with({ ...head(), paint: ({ sa = 0, t = 0 }) => ({ paint: mix3(sstep(0, -0.7, sa) * 0.8 + sstep(0.7, 1, t) * 0.5, 0) }) }, () => loft(md, {
      rings: R(10), segs: R(12), path: t => [0, hc[1] - t * hr * 0.15, hc[2] - hr * 0.8 + t * hr * (rat ? 2.4 : 1.9)],
      radius: t => { const e = Math.pow(Math.sin(Math.PI * (0.05 + 0.9 * t)), 0.5); const r = hr * e * (1 - (rat ? 0.55 : 0.35) * t); return [r, r * 0.92]; },
    }));
    for (const s of [1, -1]) eye([s * hr * 0.62, hc[1] + hr * 0.22, hc[2] + hr * 0.15], hr * 0.2, pivot, PART.head);
    md.with({ ...head(), paint: () => ({ paint: [0, 0, 0, 1], col: fixed('#3a2626') }) }, () => oval(md, [0, hc[1] - hr * 0.05, hc[2] + hr * (rat ? 1.6 : 1.12)], [hr * 0.12, hr * 0.09, hr * 0.08], { rings: 4, segs: 6 }));
    // ears
    const ear = K.ears;
    for (const s of [1, -1]) {
      const el = hr * (ear === 'long' ? 2.4 : ear === 'hare' ? (L.bigEars ? 3.2 : 2.8) : ear === 'tuft' ? 0.9 : 0.75);
      const ew = hr * (ear === 'round' ? 0.9 : ear === 'tuft' ? 0.55 : L.bigEars ? 1.0 : 0.75);
      md.with({ part: PART.ear, side: s, pivot: [s * hr * 0.3, hc[1] + hr * 0.6, hc[2] - hr * 0.1], paint: ({ face, t = 0 }) => ({ paint: face > 0 && ear !== 'tuft' ? mix3(0.6, K.glowEars ? sstep(0.6, 1, t) : t > 0.85 && ear === 'hare' ? 1 : 0) : mix3(0, ear === 'tuft' && t > 0.6 ? 1 : 0), glow: K.glowEars ? sstep(0.55, 1, t) : 0 }) },
        () => blade(md, { root: [s * hr * 0.3, hc[1] + hr * 0.6, hc[2] - hr * 0.1], dir: [s * 0.25, 1, -0.35], normal: [s * 0.25, 0, 1], length: el, width: t => ew * Math.sin(Math.PI * (0.12 + 0.8 * t)), rings: R(5), cols: 2, thickness: hr * 0.08, ridge: -0.45 }));
    }
    // legs: hind pair together, front pair together (a hop); swing about X
    const legs = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
    for (const [s, f] of legs) {
      const hip = [s * bw * 0.6, by - bh * 0.2, f > 0 ? front[2] - S * 0.08 : back[2] + S * 0.12];
      const foot = [s * bw * 0.65, 0.0, hip[2] + (f > 0 ? S * 0.02 : S * 0.1)];
      md.with({ part: PART.leg, side: s, k: f > 0 ? 0.5 : 0, pivot: hip, paint: ({ t = 0 }) => ({ paint: mix3(0.3 + 0.5 * t, 0) }) }, () => {
        loft(md, { rings: R(5), segs: R(8), path: t => [lerp(hip[0], foot[0], t), lerp(hip[1], foot[1] + S * 0.02, t), lerp(hip[2], foot[2], t)], radius: t => { const r = S * (f > 0 ? 0.06 : 0.1) * (1 - 0.55 * t) * long; return [r, r]; } });
        oval(md, [foot[0], S * 0.02, foot[2] + S * (f > 0 ? 0.04 : 0.08)], [S * 0.045, S * 0.022, S * (f > 0 ? 0.06 : 0.12) * long], { rings: 4, segs: 6 });
      });
    }
    // tail
    const tb = [0, back[1] + bh * 0.2, back[2] - S * 0.02];
    if (K.tail === 'puff') md.with({ part: PART.tail, pivot: tb, paint: () => ({ paint: [0, 1, 0, 0] }) }, () => oval(md, [0, tb[1] + S * 0.03, tb[2] - S * 0.04], [S * 0.08, S * 0.08, S * 0.07], { rings: R(6), segs: R(8) }));
    if (K.tail === 'thin') md.with({ part: PART.body, s: p => clamp((tb[2] - p[2]) / S, 0, 1) + 0.5, paint: () => ({ paint: [0, 0, 0, 1], col: fixed('#c8a0a0') }) }, () => loft(md, { rings: R(10), segs: 5, path: bez(tb, [0, S * 0.08, tb[2] - S * 0.5], [S * 0.15, 0.01, tb[2] - S * 1.0]), radius: t => [S * 0.022 * (1 - 0.8 * t), S * 0.022 * (1 - 0.8 * t)] }));
    if (K.tail === 'bushy') {
      const p = bez(tb, [0, tb[1] + S * 0.25, tb[2] - S * 0.45], [0, tb[1] + S * 0.8, tb[2] - S * 0.4], [0, tb[1] + S * 0.75, tb[2] - S * 0.05]);
      md.with({ part: PART.tail, pivot: tb, s: () => 0.4, paint: ({ ca = 0 }) => ({ paint: mix3(0, Math.abs(ca) > 0.8 ? 0.6 : 0.15) }) }, () => loft(md, { rings: R(12), segs: R(10), path: p, radius: (t, a) => { const r = S * 0.2 * Math.pow(Math.sin(Math.PI * (0.08 + 0.88 * t)), 0.5) * (1 + 0.12 * Math.sin(a * 7 + t * 20)); return [r * 0.8, r * 1.15]; } }));
    }
  },
  // frogs and toads: squat, wide head, eyes on top, folded hind legs, throat puff
  frog({ md, K, L, S, R, fixed, eye, spec }) {
    const bw = S * 0.38, bh = S * 0.24, by = S * 0.2;
    md.with({ paint: ({ sa = 0, t = 0, ca = 0 }) => ({ paint: mix3(sstep(-0.1, -0.6, sa), L.spots && sa > 0 && Math.sin(t * 23 + ca * 7) * Math.sin(ca * 13) > 0.55 ? 1 : 0) }) }, () => loft(md, {
      rings: R(14), segs: R(16), uScale: 2, vScale: 2,
      path: t => [0, by + bh * 0.15 * t, -S * 0.45 + S * 0.85 * t],
      radius: (t, a) => { const e = Math.pow(Math.sin(Math.PI * (0.04 + 0.92 * t)), 0.5); const sa = Math.sin(a); let rh = bh * e * (sa < 0 ? 0.8 : 1); if (L.warts) rh *= 1 + 0.06 * Math.sin(t * 40) * Math.sin(a * 9); return [bw * e * (1 + 0.15 * t), rh]; },
    }));
    md.with({ part: PART.throat, pivot: [0, by - bh * 0.4, S * 0.25], s: () => 1, paint: () => ({ paint: [0, 1, 0, 0] }) }, () => oval(md, [0, by - bh * 0.35, S * 0.25], [bw * 0.55, bh * 0.35, S * 0.15], { rings: R(6), segs: R(8) }));
    for (const s of [1, -1]) {
      md.with({ paint: () => ({ paint: [1, 0, 0, 0] }) }, () => oval(md, [s * bw * 0.55, by + bh * 0.85, S * 0.22], [S * 0.1, S * 0.1, S * 0.1], { rings: R(6), segs: R(8) }));
      eye([s * bw * 0.62, by + bh * 0.95, S * 0.25], S * 0.075);
      // hind leg: thigh, shin folded forward, long foot
      md.with({ part: PART.leg, side: s, k: 0, pivot: [s * bw * 0.7, by, -S * 0.3], paint: ({ t = 0 }) => ({ paint: mix3(0.15, L.spots && Math.sin(t * 20) > 0.6 ? 1 : 0) }) }, () => {
        loft(md, { rings: R(8), segs: R(8), path: bez([s * bw * 0.6, by, -S * 0.3], [s * bw * 1.5, by - bh * 0.2, -S * 0.1], [s * bw * 1.05, S * 0.05, S * 0.05], [s * bw * 1.2, S * 0.03, -S * 0.32]), radius: t => [S * 0.09 * (1 - 0.6 * t), S * 0.08 * (1 - 0.6 * t)] });
        blade(md, { root: [s * bw * 1.2, S * 0.01, -S * 0.3], dir: [s * 0.3, 0, -1], normal: [0, 1, 0], length: S * 0.32, width: t => S * 0.12 * (0.4 + t), rings: 3, cols: 2, thickness: S * 0.02 });
      });
      md.with({ part: PART.leg, side: s, k: 0.5, pivot: [s * bw * 0.6, by, S * 0.2], paint: () => ({ paint: mix3(0.3, 0) }) }, () => loft(md, { rings: 4, segs: R(6), path: t => [s * bw * (0.6 + 0.3 * t), by * (1 - t) + S * 0.02, S * (0.2 + 0.08 * t)], radius: t => [S * 0.05 * (1 - 0.4 * t), S * 0.05 * (1 - 0.4 * t)] }));
    }
    if (K.caps) for (let i = 0; i < 5; i++) {
      const a = i * 2.4, r = bw * (0.2 + 0.12 * i), c = [Math.cos(a) * r * 0.8, by + bh * 0.95 + S * 0.05, -S * 0.1 + Math.sin(a) * r * 0.6];
      md.with({ paint: () => ({ paint: [0, 1, 0, 0] }) }, () => loft(md, { rings: 3, segs: 6, path: t => [c[0], c[1] + t * S * 0.12, c[2]], radius: () => [S * 0.03, S * 0.03] }));
      md.with({ paint: () => ({ paint: [0, 0, 1, 0] }), glow: 1 }, () => oval(md, [c[0], c[1] + S * (0.12 + 0.02 * i), c[2]], [S * (0.07 + 0.012 * i), S * 0.045, S * (0.07 + 0.012 * i)], { rings: R(5), segs: R(8) }));
    }
  },
  // fish: a flat-sided lofted body with tail fin, back fin and side fins; the body wiggles
  fish({ md, K, L, S, R, fixed, eye }) {
    const w = S * 0.11, h = S * 0.2, y = 0;
    const sOf = p => clamp(0.35 - p[2] / S, 0, 1);
    md.with({ s: sOf, paint: ({ sa = 0, t = 0 }) => ({ paint: mix3(sstep(0.1, -0.6, sa), (L.bands && Math.sin(t * 28) > 0.55) || (L.spots && Math.sin(t * 60) * Math.sin(sa * 20) > 0.7 && sa > 0) ? 1 : 0) }) }, () => loft(md, {
      rings: R(16), segs: R(14), uScale: 1.5, vScale: 2,
      path: t => [0, y, -S * 0.5 + S * t],
      radius: t => { const e = Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94)), 0.7) * (t < 0.2 ? 0.45 + t * 2.75 : 1); return [w * e, h * e]; },
    }));
    md.with({ s: () => 1, paint: ({ t = 0 }) => ({ paint: mix3(0, 0.4 + 0.5 * t) }) }, () => blade(md, { root: [0, y, -S * 0.47], dir: [0, 0, -1], normal: [1, 0, 0], length: S * 0.3, width: t => h * (0.3 + 1.4 * t) * (1 - 0.35 * Math.sin(Math.PI * t)), rings: 4, cols: 3, thickness: S * 0.01, ridge: 0 }));
    md.with({ s: sOf, paint: () => ({ paint: mix3(0, 0.6) }) }, () => blade(md, { root: [0, y + h * 0.9, S * 0.05], dir: [0, 0.55, -1], normal: [1, 0, 0], length: S * 0.3, width: t => S * 0.12 * (1 - t), rings: 3, cols: 2, thickness: S * 0.008 }));
    for (const s of [1, -1]) {
      md.with({ s: sOf, paint: () => ({ paint: mix3(0.5, 0.4) }) }, () => blade(md, { root: [s * w * 0.8, y - h * 0.3, S * 0.18], dir: [s * 0.7, -0.4, -0.7], normal: [0, 1, 0], length: S * 0.13, width: t => S * 0.06 * (1 - t * 0.6), rings: 2, cols: 2, thickness: S * 0.006 }));
      eye([s * w * 0.75, y + h * 0.25, S * 0.36], S * 0.035);
    }
  },
  // flying insects: body, head, wings (butterfly, moth, luna, dragon, beetle), legs tucked
  flutter({ md, K, L, S, R, fixed, eye, spec }) {
    const span = K.span * spec.size, glowTail = K.glowTail;
    md.with({ paint: ({ t = 0 }) => (K.stripes ? beePaint(t, L, fixed) : { paint: glowTail && t < 0.45 ? [0, 0, 1, 0] : mix3(0.7, 0), glow: glowTail && t < 0.45 ? 1 : 0 }) }, () => loft(md, {
      rings: R(10), segs: R(8), path: t => [0, 0, -S * (K.wings === 'dragon' ? 1.6 : 0.6) + S * (K.wings === 'dragon' ? 2.0 : 1.1) * t],
      radius: t => { const r = S * (K.wings === 'dragon' ? 0.07 : 0.16) * (t > 0.7 ? 1.6 : 1) * Math.pow(Math.sin(Math.PI * (0.05 + 0.9 * t)), 0.5); return [r, r]; },
    }));
    md.with({ part: PART.head, pivot: [0, 0, S * 0.4] }, () => oval(md, [0, 0, S * 0.55], [S * 0.16, S * 0.15, S * 0.15], { rings: 4, segs: 6 }));
    for (const s of [1, -1]) {
      eye([s * S * 0.13, S * 0.04, S * 0.6], S * (K.wings === 'dragon' ? 0.12 : 0.07));
      if (K.wings !== 'dragon') md.with({ part: PART.feeler, k: s, pivot: [0, S * 0.1, S * 0.6], paint: () => ({ paint: [0, 1, 0, 0] }) }, () => loft(md, { rings: 3, segs: 3, path: t => [s * S * (0.05 + 0.35 * t), S * (0.1 + 0.4 * t), S * (0.62 + 0.5 * t)], radius: t => [S * 0.02 * (1 + (K.wings === 'moth' || K.wings === 'luna' ? 2 * t : 0)), S * 0.02] }));
    }
    const pivot = s => [s * S * 0.1, S * 0.08, S * 0.15];
    const fold = s => p => { const pv = pivot(s), d = V.sub(p, pv), a = s * (K.wings === 'beetle' || K.wings === 'bee' ? 0.2 : 1.45); const c = Math.cos(a), sn = Math.sin(a); return [pv[0] + d[0] * c - d[1] * sn, pv[1] + d[0] * sn + d[1] * c, pv[2] + d[2]]; };
    const wingPaint = ({ s = 0, c = 0, face = 1 }) => {
      if (K.wings === 'dragon') return { paint: [0, 0, 0.85, 0.15], col: fixed(L.a) };
      if (K.wings === 'bee') return { paint: [0, 0, 0, 1], col: fixed(s > 0.8 ? '#b8b0a0' : '#e4ecee') };
      const edge = s > 0.82 || c > 0.86;
      if (L.eyes) { const dx = s - 0.62, dy = c - 0.5; if (dx * dx + dy * dy < 0.018) return { paint: [0, 0, 1, 0], glow: K.glow ? 1 : 0 }; if (dx * dx + dy * dy < 0.034) return { paint: [0, 1, 0, 0] }; }
      if (L.veins && (Math.abs(Math.sin(s * 14)) < 0.12 || Math.abs(Math.sin(c * 10)) < 0.1)) return { paint: [0, 1, 0, 0] };
      if (edge) return { paint: mix3(0.85, s > 0.9 && Math.sin(c * 30) > 0.4 ? 1 : 0), glow: K.glow ? 0.5 : 0 };
      return { paint: mix3(face < 0 ? 0.35 : 0, 0) };
    };
    for (const s of [1, -1]) for (const [k, fore] of [[0, true], [1, false]]) {
      if (K.wings === 'beetle' && !fore) continue;
      const pv = pivot(s), big = K.wings === 'luna' ? 1.15 : 1;
      md.with({ part: PART.wing, side: s, pivot: pv, s: p => clamp(Math.abs(p[0] - pv[0]) / (span * 0.5), 0, 1), fold: fold(s), paint: wingPaint }, () => {
        if (K.wings === 'dragon') sheet(md, { rings: R(6), cols: 2, thickness: S * 0.01, lead: u => [pv[0] + s * span * 0.5 * u, pv[1], pv[2] + (fore ? S * 0.15 : -S * 0.25)], trail: u => [pv[0] + s * span * 0.5 * u, pv[1], pv[2] + (fore ? -S * 0.05 : -S * 0.48) - S * 0.12 * Math.sin(Math.PI * u)] });
        else if (K.wings === 'beetle') sheet(md, { rings: 3, cols: 2, thickness: S * 0.02, lead: u => [pv[0] + s * span * 0.35 * u, pv[1] + S * 0.05, pv[2] + S * 0.1], trail: u => [pv[0] + s * span * 0.3 * u, pv[1], pv[2] - S * 0.6] });
        else if (fore) sheet(md, { rings: R(7), cols: R(4), thickness: S * 0.008, lead: u => [pv[0] + s * span * 0.5 * u, pv[1], pv[2] + S * 0.1 + span * 0.12 * Math.sin(Math.PI * u * 0.8) * big], trail: u => [pv[0] + s * span * 0.42 * u, pv[1], pv[2] - span * (0.18 + 0.12 * Math.sin(Math.PI * u)) * big] });
        else sheet(md, { rings: R(6), cols: R(4), thickness: S * 0.008, lead: u => [pv[0] + s * span * 0.38 * u, pv[1] - S * 0.01, pv[2] - S * 0.1], trail: u => [pv[0] + s * span * 0.3 * u * (L.tails || K.wings === 'luna' ? 0.7 : 1), pv[1] - S * 0.01, pv[2] - span * (0.25 + 0.15 * Math.sin(Math.PI * u) + ((L.tails || K.wings === 'luna') && u > 0.5 && u < 0.8 ? 0.35 : 0)) * big] });
      });
    }
  },
  // snakes: one long tube along a gentle S on the ground, head with eyes; the whole body wiggles as a travelling wave
  snake({ md, K, L, S, R, fixed, eye }) {
    const r = S * 0.035;
    md.with({ s: p => clamp(0.5 - p[2] / S, 0, 1), paint: ({ t = 0, sa = 0, ca = 0 }) => {
      const belly = sstep(-0.2, -0.7, sa);
      let acc = 0;
      if (L.zigzag && sa > 0.2) acc = Math.abs(((t * 30) % 2) - 1) - Math.abs(ca) * 0.8 > 0.3 ? 1 : 0;
      if (L.bands) acc = Math.sin(t * 50) > 0.5 ? 1 : 0;
      if (L.blotch) acc = Math.sin(t * 30) * Math.sin(ca * 5 + t * 7) > 0.35 ? 1 : 0;
      if (L.rings) { const ph = (t * 18) % 3; return { paint: ph < 1 ? [1, 0, 0, 0] : ph < 1.4 ? [0, 1, 0, 0] : ph < 2.6 ? [0, 0, 1, 0] : [0, 1, 0, 0] }; }
      if (L.collar && t > 0.86 && t < 0.9) return { paint: [0, 0, 1, 0] };
      return { paint: mix3(belly, acc * (1 - belly)) };
    } }, () => loft(md, {
      rings: R(60), segs: R(10), uScale: 1, vScale: 12,
      path: t => [Math.sin(t * Math.PI * 2.2) * S * 0.08, r * 0.9, -S * 0.5 + S * t],
      radius: (t, a) => { const e = t < 0.85 ? Math.pow(Math.min(1, t / 0.5), 0.6) : 1 + 0.25 * Math.sin(Math.PI * (t - 0.85) / 0.15 * 0.7); const sa = Math.sin(a); return [r * e, r * e * (sa < 0 ? 0.7 : 0.9)]; },
    }));
    for (const s of [1, -1]) eye([Math.sin(Math.PI * 2.2) * S * 0.08 + s * r * 0.95, r * 1.35, S * 0.47], r * 0.28);
    md.with({ part: PART.feeler, pivot: [0, r, S * 0.5], paint: () => ({ paint: [0, 0, 0, 1], col: fixed('#c02a3a') }) }, () => loft(md, { rings: 2, segs: 4, path: t => [Math.sin(Math.PI * 2.2) * S * 0.08, r * 0.8, S * (0.5 + 0.05 * t)], radius: () => [r * 0.12, r * 0.06] }));
  },
  // lizards and salamanders: body and tapering tail in one loft, sprawled legs, a wiggle
  lizard({ md, K, L, S, R, fixed, eye }) {
    const w = S * 0.08, h = S * 0.055, y = S * 0.07;
    md.with({ s: p => clamp(0.3 - p[2] / S, 0, 1), paint: ({ t = 0, sa = 0, ca = 0 }) => {
      const belly = sstep(0, -0.6, sa);
      if (L.blueTail && t < 0.45) return { paint: mix3(belly * 0.5, 1) };
      if (K.cracks && sa > -0.3 && Math.abs(Math.sin(t * 37 + ca * 3)) < 0.18) return { paint: [0, 0, 1, 0], glow: 1 };
      let acc = L.stripes && Math.abs(ca) < 0.25 && sa > 0 ? 1 : L.spots && Math.sin(t * 60) * Math.sin(ca * 9) > 0.6 ? 0.8 : 0;
      return { paint: mix3(belly, acc) };
    } }, () => loft(md, {
      rings: R(28), segs: R(10), uScale: 1, vScale: 6,
      path: t => [0, y * (t > 0.45 ? 1 : 0.4 + 0.6 * t / 0.45), -S * 0.6 + S * 1.0 * t],
      radius: t => { let r; if (t < 0.45) r = 0.25 + 0.75 * Math.pow(t / 0.45, 1.3); else if (t < 0.88) r = 1 - 0.1 * Math.sin(Math.PI * (t - 0.45) / 0.43); else r = 0.9 * Math.pow(Math.sin(Math.PI * 0.5 * (1 - (t - 0.88) / 0.12) + 0.1), 0.5); return [w * r * (t > 0.88 ? 0.95 : 1), h * r]; },
    }));
    for (const s of [1, -1]) {
      eye([s * w * 0.72, y + h * 0.5, S * 0.33], S * 0.018);
      for (const [f, z, k] of [[1, S * 0.18, s > 0 ? 0 : 0.5], [-1, -S * 0.05, s > 0 ? 0.5 : 0]]) {
        const hip = [s * w * 0.8, y, z];
        md.with({ part: PART.leg, side: s, k, pivot: hip, paint: () => ({ paint: mix3(0.25, 0) }) }, () => {
          loft(md, { rings: 4, segs: R(6), path: bez(hip, [s * w * 2.3, y + h * 0.6, z + f * S * 0.03], [s * w * 2.6, 0.005, z + f * S * 0.08]), radius: t => [S * 0.022 * (1 - 0.4 * t), S * 0.02 * (1 - 0.4 * t)] });
          for (const a of [-0.6, 0, 0.6]) loft(md, { rings: 2, segs: 3, path: t => [s * w * 2.6 + Math.sin(a) * S * 0.05 * t, 0.004, z + f * S * 0.08 + Math.cos(a) * S * 0.05 * t], radius: () => [S * 0.008, S * 0.005] });
        });
      }
    }
    if (K.frill) for (const s of [1, -1]) md.with({ part: PART.head, pivot: [0, y, S * 0.25], paint: () => ({ paint: [0, 0, 1, 0] }), glow: 0.8 }, () => blade(md, { root: [s * w * 0.8, y + h * 0.4, S * 0.27], dir: [s, 0.6, -0.4], normal: [0, 0.3, 1], length: S * 0.08, width: t => S * 0.08 * Math.sin(Math.PI * (0.1 + 0.8 * t)), rings: 3, cols: 3, thickness: S * 0.006 }));
  },
  // crabs, beetles, crystal beetles, scorpions: a shell, jointed legs, claws, a stinger
  bug({ md, K, L, S, R, fixed, eye }) {
    const wide = K.wide ? 1.5 : 1, bw = S * 0.32 * wide, bh = S * (K.shell ? 0.2 : 0.16), by = S * (K.shell ? 0.16 : 0.14), bl = S * (K.wide ? 0.32 : 0.5);
    md.with({ paint: ({ sa = 0, t = 0, ca = 0 }) => ({ paint: mix3(sstep(-0.1, -0.5, sa), L.dots && sa > 0.2 && Math.sin(t * 19) * Math.sin(ca * 11) > 0.6 ? 1 : K.shell && Math.abs(ca) < 0.05 && sa > 0.5 ? 0.8 : 0) }) }, () => loft(md, {
      rings: R(12), segs: R(14), uScale: 1.5, vScale: 1.5,
      path: t => [0, by, -bl + 2 * bl * t * 0.92],
      radius: (t, a) => { const e = Math.pow(Math.sin(Math.PI * (0.03 + 0.94 * t)), 0.45); const sa = Math.sin(a); return [bw * e, bh * e * (sa < 0 ? 0.55 : 1)]; },
    }));
    for (const s of [1, -1]) eye([s * bw * (K.wide ? 0.35 : 0.3), by + bh * 0.5, bl * 0.85], S * 0.03);
    const n = K.legs / 2;
    for (const s of [1, -1]) for (let i = 0; i < n; i++) {
      const z = lerp(bl * 0.45, -bl * 0.6, i / Math.max(1, n - 1)), hip = [s * bw * 0.85, by - bh * 0.2, z];
      const reach = S * (K.wide ? 0.55 : 0.4), knee = [s * (bw + reach * 0.55), by + bh * 0.7, z + (i - (n - 1) / 2) * -S * 0.05], foot = [s * (bw + reach), 0.004, z + (i - (n - 1) / 2) * -S * 0.12];
      md.with({ part: PART.leg, side: s, k: (i % 2 === 0) === (s > 0) ? 0 : 0.5, pivot: hip, paint: () => ({ paint: mix3(0.2, 0.3) }) }, () => loft(md, { rings: R(6), segs: 5, path: bez(hip, knee, foot), radius: t => { const r = S * 0.03 * (1 - 0.6 * t); return [r, r]; } }));
    }
    if (K.claws) for (const s of [1, -1]) {
      const base = [s * bw * 0.6, by, bl * 0.7], tip = [s * bw * (K.wide ? 1.5 : 0.9), by + bh * 0.3, bl + S * (K.wide ? 0.25 : 0.35)];
      md.with({ part: PART.claw, side: s, pivot: base, paint: ({ t = 0 }) => ({ paint: mix3(0, t > 0.75 ? 0.8 : 0.2) }) }, () => {
        loft(md, { rings: R(6), segs: R(7), path: bez(base, [s * bw * 1.1, by + bh * 0.6, bl * 0.9], tip), radius: t => { const r = S * (0.045 + 0.06 * sstep(0.6, 0.85, t) * (1 - sstep(0.9, 1, t))); return [r, r * 0.8]; } });
        oval(md, [tip[0] + s * S * 0.04, tip[1], tip[2] + S * 0.08], [S * 0.05, S * 0.04, S * 0.1], { rings: 4, segs: 6 });
      });
    }
    if (L.jaws) for (const s of [1, -1]) md.with({ part: PART.claw, side: s, pivot: [s * bw * 0.2, by, bl], paint: () => ({ paint: [0, 0, 1, 0] }) }, () => loft(md, { rings: 5, segs: 5, path: bez([s * bw * 0.2, by, bl], [s * bw * 0.7, by + bh, bl + S * 0.3], [s * bw * 0.1, by + bh * 0.5, bl + S * 0.5]), radius: t => [S * 0.03 * (1 - 0.6 * t), S * 0.03 * (1 - 0.6 * t)] }));
    if (K.stinger) {
      const tb = [0, by, -bl * 0.9];
      md.with({ part: PART.tail, pivot: tb, s: p => clamp((tb[2] - p[2]) / S, 0, 1), paint: ({ t = 0 }) => ({ paint: t > 0.88 ? [0, 0, 0, 1] : mix3(0, 0.2), col: fixed('#2a1a10') }) }, () => loft(md, { rings: R(16), segs: R(7), path: bez(tb, [0, by + S * 0.15, -bl - S * 0.55], [0, by + S * 0.85, -bl - S * 0.35], [0, by + S * 0.7, -bl + S * 0.1]), radius: t => { const r = S * 0.06 * (1 - 0.5 * t) * (1 + 0.15 * Math.sin(t * 40)); return [r, r]; } }));
    }
    if (K.crystals) for (let i = 0; i < 7; i++) {
      const a = i * 2.39, rr = bw * (0.15 + 0.08 * i), c = [Math.cos(a) * rr * 0.9, by + bh * 0.7, Math.sin(a) * rr * 0.9 - bl * 0.1];
      const hgt = S * (0.18 + 0.05 * (i % 3)), tilt = [Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3];
      md.with({ paint: () => ({ paint: [0, 0, 1, 0] }), glow: 1 }, () => loft(md, { rings: 3, segs: 6, path: t => V.add(c, V.mul(V.norm(tilt), hgt * t)), radius: t => { const r = S * 0.045 * (t < 0.75 ? 1 : (1 - t) / 0.25); return [r, r]; } }));
    }
  },
  // sky ray: a wide flat diamond that swims through the air, its wings rippling from the body out to the tips
  ray({ md, K, L, S, R, fixed, eye, spec }) {
    const span = K.span * spec.size;
    for (const s of [1, -1]) md.with({ part: PART.wing, side: s, pivot: [0, 0, 0], s: p => clamp(Math.abs(p[0]) / span, 0, 1), paint: ({ s: u = 0, c = 0, face = 1 }) => {
      if (face < 0) return { paint: [0, 1, 0, 0] };
      const spot = Math.sin(u * 18) * Math.sin(c * 11) > 0.75;
      return spot ? { paint: [0, 0, 1, 0], glow: 1 } : u > 0.86 ? { paint: [0, 0, 1, 0], glow: 0.5 } : { paint: mix3(0, 0.1) };
    } }, () => sheet(md, { rings: R(14), cols: R(6), thickness: S * 0.04, camber: S * 0.03,
      lead: u => [s * span * u, S * 0.02 * (1 - u), S * 0.35 * (1 - u) + S * 0.15 * Math.sin(Math.PI * u) - S * 0.1 * u],
      trail: u => [s * span * u * 0.95, 0, -S * 0.3 * (1 - u) - S * 0.12 * Math.sin(Math.PI * u) - S * 0.1 * u] }));
    md.with({ paint: ({ sa = 0 }) => ({ paint: mix3(sstep(0, -0.5, sa), 0) }) }, () => loft(md, { rings: R(10), segs: R(10), path: t => [0, S * 0.02, -S * 0.35 + S * 0.75 * t], radius: t => { const e = Math.pow(Math.sin(Math.PI * (0.05 + 0.9 * t)), 0.6); return [S * 0.18 * e, S * 0.07 * e]; } }));
    for (const s of [1, -1]) eye([s * S * 0.15, S * 0.05, S * 0.33], S * 0.025);
    md.with({ part: PART.tail, pivot: [0, 0, -S * 0.3], s: p => clamp((-S * 0.3 - p[2]) / (S * 1.2), 0, 1), paint: () => ({ paint: [1, 0, 0, 0] }) }, () => loft(md, { rings: R(10), segs: 5, path: t => [0, 0, -S * 0.3 - S * 1.2 * t], radius: t => [S * 0.03 * (1 - t), S * 0.03 * (1 - t)] }));
  },
};
