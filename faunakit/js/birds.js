// Fauna Kit — birds built in code (pure: plain arrays). Twelve kinds, each with plumage looks and shape variations from a
// seed: a smooth egg body, neck and head, a beak shaped for the kind, eyes with a glint, wings of real overlapping
// feathers (coverts, secondaries, primaries — fingered for crows and hawks, swept for gulls, a leather sheet for bats),
// a tail fan of the kind's shape, legs with toes. Everything is painted in colour regions (back, belly, accent + fixed
// beak / legs / eyes) over a feather picture. Wings fold onto the flanks on the graphics card (geo.js `fold`), so one
// mesh perches, hops, flaps, glides and soars.
// Faces +Z, left = +X, feet on y = 0, metres.
import { MeshData, loft, oval, blade, sheet, bez, sstep, mix3, PART, V } from './geo.js';
import { makeRng, hex, jitter, clamp, lerp } from './rng.js';

// fly: flap (Hz), amp (rad), speed (m/s), glide (share of time gliding), soar (circles on still wings), wing: shader
// [tip lag, tip boost, glide lift]; body numbers are in body lengths (len = metres from tail base to chest).
export const BIRDS = {
  songbird: {
    label: 'Songbird', len: 0.1, w: 0.34, h: 0.38, neck: 0.16, head: 0.3, beak: { len: 0.26, w: 0.11, shape: 'cone' },
    wing: { span: 1.05, chord: 0.55, shape: 'round', prim: 7, sec: 6 }, tail: { len: 0.75, shape: 'notch', n: 8, spread: 0.32 }, legs: 0.42,
    fly: { flap: 13, amp: 1.05, speed: 7, glide: 0.35, bound: true, wing: [0.5, 0.25, 0.1] }, picture: 'feather',
    looks: [
      { name: 'Sparrow', a: '#8a6440', b: '#dccbb0', c: '#4e3420', beak: '#4a3a2e', leg: '#b48a6a', head: 'cap', capCol: '#8c8a86', bib: '#2a221c', bar: '#efe6d6' },
      { name: 'Finch', a: '#a88a4a', b: '#efe2c6', c: '#2a2422', beak: '#e8d0b0', leg: '#c8a080', head: 'mask', maskCol: '#c8322a', bar: '#f0c83a' },
      { name: 'Robin', a: '#7b6a4e', b: '#efe4d0', c: '#5a4a36', beak: '#2a2420', leg: '#8a6a52', breast: '#e06a2e' },
      { name: 'Swallow', a: '#1f2e5e', b: '#f2ebdc', c: '#141c3a', beak: '#1a1a1a', leg: '#2a2a2a', bib: '#b8432c', tail: { shape: 'fork', len: 1.5 }, wing: { shape: 'pointed', span: 1.35 } },
      { name: 'Starling', a: '#2b2934', b: '#3a3546', c: '#5a4a8a', beak: '#e0c04a', leg: '#c4806a', speckle: true },
      { name: 'Bluebird', a: '#3a6fd0', b: '#f2eadc', c: '#2a50a0', beak: '#1a1a1a', leg: '#3a3a3a', breast: '#e0965a' },
      { name: 'Wren', a: '#8a5e36', b: '#cfae80', c: '#5e3d20', beak: '#4a3626', leg: '#b08a70', tail: { shape: 'round', len: 0.55, up: 0.9 }, scale: 0.75, bar: '#d8c4a0' },
    ],
  },
  crow: {
    label: 'Crow', len: 0.24, w: 0.3, h: 0.34, neck: 0.2, head: 0.27, beak: { len: 0.42, w: 0.14, shape: 'thick' },
    wing: { span: 1.45, chord: 0.62, shape: 'fingered', prim: 8, sec: 8 }, tail: { len: 0.85, shape: 'round', n: 10, spread: 0.32 }, legs: 0.48,
    fly: { flap: 4.2, amp: 0.8, speed: 9, glide: 0.2, wing: [0.7, 0.35, 0.08] }, picture: 'feather',
    looks: [
      { name: 'Carrion crow', a: '#2c303e', b: '#353946', c: '#1c1e26', beak: '#121214', leg: '#151518', sheen: '#3a3a6a' },
      { name: 'Raven', a: '#272b3a', b: '#30343f', c: '#181a22', beak: '#121214', leg: '#151518', scale: 1.35, tail: { shape: 'wedge' }, sheen: '#3a3a70' },
      { name: 'Hooded crow', a: '#8e8e8c', b: '#a4a4a2', c: '#22242c', beak: '#121214', leg: '#151518', head: 'hood', hoodCol: '#22242c', blackWings: true },
      { name: 'Jackdaw', a: '#363a45', b: '#42464f', c: '#2a2c34', beak: '#18181a', leg: '#18181a', head: 'nape', napeCol: '#8c9098', scale: 0.78, eye: '#d8dce4' },
      { name: 'Magpie', a: '#22242c', b: '#f2f2ee', c: '#1c3a5e', beak: '#121214', leg: '#151518', tail: { len: 1.6, shape: 'wedge' }, scapular: '#f2f2ee' },
    ],
  },
  gull: {
    label: 'Gull', len: 0.26, w: 0.3, h: 0.32, neck: 0.18, head: 0.27, beak: { len: 0.4, w: 0.12, shape: 'gull' },
    wing: { span: 2.05, chord: 0.5, shape: 'pointed', prim: 9, sec: 9 }, tail: { len: 0.6, shape: 'square', n: 10, spread: 0.3 }, legs: 0.42,
    fly: { flap: 3.0, amp: 0.62, speed: 10, glide: 0.6, soar: true, wing: [0.6, 0.3, 0.12] }, picture: 'feather',
    looks: [
      { name: 'Herring gull', a: '#b9c4cc', b: '#f6f6f2', c: '#16171a', beak: '#efc33a', leg: '#e8a8a0', head: 'white', tipSpots: true },
      { name: 'Black-backed gull', a: '#3b3f46', b: '#f6f6f2', c: '#121315', beak: '#efc33a', leg: '#e8c8a8', head: 'white', scale: 1.2 },
      { name: 'Tern', a: '#c9d1d8', b: '#fbfbf8', c: '#151515', beak: '#d8362a', leg: '#d8362a', head: 'cap', capCol: '#151515', tail: { shape: 'fork', len: 1.2 }, scale: 0.75 },
      { name: 'Kittiwake', a: '#aebbc6', b: '#fbfbf8', c: '#0e0e10', beak: '#e6d24a', leg: '#1a1a1a', head: 'white', scale: 0.85 },
    ],
  },
  hawk: {
    label: 'Hawk', len: 0.3, w: 0.33, h: 0.36, neck: 0.15, head: 0.26, beak: { len: 0.28, w: 0.13, shape: 'hook' },
    wing: { span: 1.75, chord: 0.78, shape: 'fingered', prim: 7, sec: 10 }, tail: { len: 0.8, shape: 'fan', n: 12, spread: 0.36 }, legs: 0.42,
    fly: { flap: 2.6, amp: 0.55, speed: 9, glide: 0.7, soar: true, wing: [0.5, 0.25, 0.16] }, picture: 'feather',
    looks: [
      { name: 'Buzzard', a: '#6e4a2e', b: '#e0cba6', c: '#3d2818', beak: '#2a2a2e', cere: '#e8c84a', leg: '#e8c84a', streak: true, bar: '#d8c09a' },
      { name: 'Red kite', a: '#9a4a28', b: '#c8865a', c: '#26180e', beak: '#2a2a2e', cere: '#e8c84a', leg: '#e8c84a', head: 'hood', hoodCol: '#c8c2b8', tail: { shape: 'fork', len: 1.1 } },
      { name: 'Golden eagle', a: '#5a3a22', b: '#6e4a2c', c: '#2a1a10', beak: '#3a3a3e', cere: '#e8c84a', leg: '#e8c84a', head: 'nape', napeCol: '#c79a4a', scale: 1.7, featheredLegs: true },
      { name: 'Sea eagle', a: '#6a5440', b: '#7a644e', c: '#2a2018', beak: '#e8c84a', cere: '#e8c84a', leg: '#e8c84a', head: 'hood', hoodCol: '#e8e0d0', tailCol: '#f4f0e6', scale: 1.8 },
      { name: 'Vulture', a: '#3c3230', b: '#4a3e38', c: '#1e1816', beak: '#c8b8a0', leg: '#9a8a7a', head: 'bare', bareCol: '#d89a8a', ruff: '#d8cab8', scale: 1.7, beakShape: 'hook' },
      { name: 'Falcon', a: '#4a5a6e', b: '#ebe4d2', c: '#1c1e26', beak: '#2a2a2e', cere: '#e8c84a', leg: '#e8c84a', head: 'mask', maskCol: '#1c1e26', wing: { shape: 'pointed', span: 1.65, chord: 0.6 }, scale: 0.8, streak: true },
    ],
  },
  owl: {
    label: 'Owl', len: 0.24, w: 0.42, h: 0.44, neck: 0.08, head: 0.48, beak: { len: 0.14, w: 0.1, shape: 'hook' },
    wing: { span: 1.5, chord: 0.8, shape: 'round', prim: 7, sec: 9 }, tail: { len: 0.55, shape: 'round', n: 10, spread: 0.32 }, legs: 0.32, upright: 0.85,
    fly: { flap: 3.0, amp: 0.7, speed: 6, glide: 0.45, wing: [0.5, 0.2, 0.1] }, picture: 'feather', disc: true,
    looks: [
      { name: 'Tawny owl', a: '#8a5a32', b: '#c99a62', c: '#5a3a1e', disc: '#d8b888', beak: '#d8c8a0', leg: '#d8c8a0', eye: '#1a1210', streak: true },
      { name: 'Barn owl', a: '#c9a06a', b: '#f8f2e6', c: '#9a7a5a', disc: '#fffaf2', beak: '#e8d8c8', leg: '#efe6d8', eye: '#120c0a', speckle: true },
      { name: 'Snowy owl', a: '#f4f2ee', b: '#ffffff', c: '#3a3a3a', disc: '#ffffff', beak: '#2a2a2a', leg: '#ffffff', eye: '#f0c030', speckle: true, scale: 1.25, featheredLegs: true },
      { name: 'Eagle owl', a: '#6e4a2a', b: '#c48a4a', c: '#3a2410', disc: '#d8a868', beak: '#2a2a2a', leg: '#c8a070', eye: '#f08a20', tufts: true, scale: 1.55, streak: true, featheredLegs: true },
      { name: 'Little owl', a: '#7a6650', b: '#dccfba', c: '#4a3a2a', disc: '#efe6d6', beak: '#d8d0a0', leg: '#d8d0b0', eye: '#f0d030', speckle: true, scale: 0.65 },
    ],
  },
  duck: {
    label: 'Duck', len: 0.38, w: 0.36, h: 0.3, neck: 0.18, head: 0.24, beak: { len: 0.36, w: 0.15, shape: 'bill' },
    wing: { span: 1.15, chord: 0.42, shape: 'pointed', prim: 8, sec: 8 }, tail: { len: 0.32, shape: 'round', n: 10, spread: 0.36, up: 0.25 }, legs: 0.22, boat: true,
    fly: { flap: 7.5, amp: 0.85, speed: 16, glide: 0.08, wing: [0.4, 0.2, 0.04] }, picture: 'feather', swims: true,
    looks: [
      { name: 'Mallard drake', a: '#8a8478', b: '#c8c2b8', c: '#3a3a3e', beak: '#d8c83a', leg: '#e88a2a', head: 'hood', hoodCol: '#1f5a3a', breast: '#6a3a2a', collar: '#f2f2ee', speculum: '#3a4ac0' },
      { name: 'Mallard hen', a: '#8a6a46', b: '#c09a6e', c: '#5a4028', beak: '#d8803a', leg: '#e88a2a', streak: true, speculum: '#3a4ac0' },
      { name: 'Teal', a: '#8a8a88', b: '#d8d2c6', c: '#3a3a3e', beak: '#2a2a2a', leg: '#8a8a7a', head: 'hood', hoodCol: '#8a3a22', mask: '#1f6a4a', speculum: '#2a8a4a', scale: 0.7 },
      { name: 'Shelduck', a: '#f4f2ec', b: '#f4f2ec', c: '#1a1a1a', beak: '#c8302a', leg: '#e8a0a0', head: 'hood', hoodCol: '#1a3a2a', breast: '#a8502a', scale: 1.1 },
      { name: 'White farm duck', a: '#f6f4ee', b: '#ffffff', c: '#e8e4da', beak: '#f0a03a', leg: '#f0a03a' },
    ],
  },
  goose: {
    label: 'Goose', len: 0.5, w: 0.34, h: 0.34, neck: 0.62, head: 0.2, beak: { len: 0.3, w: 0.13, shape: 'bill' }, neckUp: 0.85,
    wing: { span: 1.55, chord: 0.5, shape: 'broad', prim: 9, sec: 9 }, tail: { len: 0.35, shape: 'round', n: 12, spread: 0.36 }, legs: 0.34, boat: true,
    fly: { flap: 3.4, amp: 0.72, speed: 14, glide: 0.12, wing: [0.55, 0.25, 0.06] }, picture: 'feather', swims: true,
    looks: [
      { name: 'Grey goose', a: '#8a8478', b: '#d8d2c6', c: '#4a4640', beak: '#e8903a', leg: '#e8a08a', barred: true },
      { name: 'Dark goose', a: '#6e5e4a', b: '#dcd2bf', c: '#1a1a1a', beak: '#1a1a1a', leg: '#1a1a1a', head: 'hood', hoodCol: '#141414', chin: '#f4f2ec' },
      { name: 'White farm goose', a: '#f6f4ee', b: '#ffffff', c: '#e6e2d8', beak: '#f08a2a', leg: '#f08a2a' },
      { name: 'Swan', a: '#fbfaf6', b: '#ffffff', c: '#eeeae2', beak: '#e8702a', leg: '#2a2a2a', knob: '#151515', scale: 1.5, neck: 0.95 },
    ],
  },
  heron: {
    label: 'Heron', len: 0.36, w: 0.27, h: 0.3, neck: 0.95, head: 0.17, beak: { len: 0.6, w: 0.1, shape: 'dagger' }, neckS: true,
    wing: { span: 2.1, chord: 0.7, shape: 'broad', prim: 9, sec: 10 }, tail: { len: 0.45, shape: 'round', n: 10, spread: 0.3 }, legs: 1.7, upright: 0.45,
    fly: { flap: 2.2, amp: 0.62, speed: 9, glide: 0.3, wing: [0.55, 0.2, 0.05] }, picture: 'feather', wades: true,
    looks: [
      { name: 'Grey heron', a: '#9aa1a8', b: '#eceae6', c: '#2a2c30', beak: '#e0b03a', leg: '#a89a6a', head: 'white', crest: '#1a1a1e', stripe: true },
      { name: 'Egret', a: '#fbfaf6', b: '#ffffff', c: '#efede6', beak: '#e8c03a', leg: '#1a1a1a', head: 'white' },
      { name: 'Stork', a: '#f4f2ec', b: '#ffffff', c: '#18181a', beak: '#d8362a', leg: '#d8362a', head: 'white', blackWings: true },
      { name: 'Crane', a: '#9aa0a6', b: '#b8bcc0', c: '#3a3c40', beak: '#6a6a5a', leg: '#3a3a3a', head: 'hood', hoodCol: '#1a1a1c', crown: '#d02a2a' },
    ],
  },
  parrot: {
    label: 'Parrot', len: 0.2, w: 0.34, h: 0.38, neck: 0.15, head: 0.36, beak: { len: 0.3, w: 0.2, shape: 'parrot' },
    wing: { span: 1.35, chord: 0.6, shape: 'pointed', prim: 8, sec: 7 }, tail: { len: 1.6, shape: 'wedge', n: 8, spread: 0.18 }, legs: 0.32, upright: 0.55,
    fly: { flap: 6.5, amp: 0.85, speed: 10, glide: 0.1, wing: [0.45, 0.25, 0.05] }, picture: 'feather',
    looks: [
      { name: 'Scarlet', a: '#d42a24', b: '#d8302a', c: '#2a5fd0', beak: '#efe6d6', leg: '#6a5a50', bar: '#f0c21e', face: '#f4eee4' },
      { name: 'Blue and gold', a: '#2a6fd0', b: '#f0b81e', c: '#1e4aa0', beak: '#1a1a1a', leg: '#4a4a4a', face: '#f4eee4', bib: '#1a1a1a' },
      { name: 'Green', a: '#3a9a3a', b: '#6ac04a', c: '#2a5fc0', beak: '#d8d0c0', leg: '#6a6a6a', head: 'cap', capCol: '#d02a2a' },
      { name: 'Cockatoo', a: '#f6f4ee', b: '#ffffff', c: '#ece8dc', beak: '#2a2a2a', leg: '#5a5a5a', crestTall: '#f0d23a', tail: { len: 0.8, shape: 'round' } },
      { name: 'Lorikeet', a: '#2a9a3a', b: '#e0601a', c: '#2a3ad0', beak: '#e8402a', leg: '#6a6a6a', head: 'hood', hoodCol: '#2a3ad0', bar: '#f0d23a', scale: 0.7 },
    ],
  },
  hen: {
    label: 'Hen', len: 0.3, w: 0.42, h: 0.46, neck: 0.3, head: 0.24, beak: { len: 0.2, w: 0.13, shape: 'cone' }, neckUp: 0.55,
    wing: { span: 0.9, chord: 0.6, shape: 'round', prim: 7, sec: 6 }, tail: { len: 0.6, shape: 'round', n: 10, spread: 0.3, up: 1.0 }, legs: 0.5, upright: 0.25,
    fly: { flap: 10, amp: 0.9, speed: 4, glide: 0, wing: [0.4, 0.2, 0.05] }, picture: 'feather', ground: true, comb: true,
    looks: [
      { name: 'Brown hen', a: '#a8582a', b: '#c8803e', c: '#5a2a14', beak: '#e8c060', leg: '#e8c060', comb: '#d82a22' },
      { name: 'White hen', a: '#f6f4ee', b: '#ffffff', c: '#e8e4da', beak: '#e8c060', leg: '#e8c060', comb: '#d82a22' },
      { name: 'Speckled hen', a: '#4a4a50', b: '#8a8a90', c: '#1e1e22', beak: '#d8c8a0', leg: '#c8c0a0', comb: '#d82a22', speckle: true },
      { name: 'Rooster', a: '#b5481e', b: '#3a2a20', c: '#1f4a34', beak: '#e8c060', leg: '#e8c060', comb: '#d82a22', sickle: true, scale: 1.15, head: 'hood', hoodCol: '#e0902a' },
      { name: 'Black hen', a: '#2a2c34', b: '#34363e', c: '#2a3a3a', beak: '#3a3a3a', leg: '#3a3a3a', comb: '#d82a22', sheen: '#2a4a4a' },
    ],
  },
  bat: {
    label: 'Bat', len: 0.06, w: 0.36, h: 0.34, neck: 0.05, head: 0.42, beak: { len: 0.18, w: 0.18, shape: 'snout' },
    wing: { span: 2.3, chord: 1.2, shape: 'membrane', prim: 4, sec: 0 }, tail: { len: 0.6, shape: 'membrane', n: 0, spread: 0 }, legs: 0.3,
    fly: { flap: 11, amp: 1.1, speed: 6, glide: 0.05, erratic: true, wing: [0.9, 0.45, 0.0] }, picture: 'skin', ears: true, fur: true,
    looks: [
      { name: 'Brown bat', a: '#5a4030', b: '#8a6a50', c: '#2e221c', beak: '#2a1e18', leg: '#2a1e18', membrane: '#3a2a24' },
      { name: 'Fruit bat', a: '#6a4024', b: '#c88a4a', c: '#2a1a12', beak: '#2a1e18', leg: '#2a1e18', membrane: '#2e2018', scale: 2.6, foxFace: true },
      { name: 'Pale bat', a: '#a8988a', b: '#d8cab8', c: '#5a4a40', beak: '#3a2e28', leg: '#3a2e28', membrane: '#6a564a' },
    ],
  },
  spirit_bird: {
    label: 'Spirit bird', len: 0.3, w: 0.3, h: 0.32, neck: 0.3, head: 0.25, beak: { len: 0.22, w: 0.1, shape: 'cone' }, neckUp: 0.4,
    wing: { span: 1.9, chord: 0.62, shape: 'pointed', prim: 9, sec: 8 }, tail: { len: 2.6, shape: 'streamers', n: 7, spread: 0.3 }, legs: 0.3,
    fly: { flap: 1.6, amp: 0.7, speed: 5, glide: 0.5, drift: true, wing: [0.8, 0.35, 0.12] }, picture: 'feather', glow: true, crestPlume: true,
    looks: [
      { name: 'Dawn', a: '#f2c8a0', b: '#fff2e2', c: '#ff9a4a', beak: '#f8e6c8', leg: '#e8c8a8' },
      { name: 'Moon', a: '#c8d4ea', b: '#f4f6ff', c: '#7ab8ff', beak: '#e8eef8', leg: '#c8d0e0' },
      { name: 'Fey', a: '#a8e0b0', b: '#effff2', c: '#c47aff', beak: '#e8f8ee', leg: '#c0d8c8' },
      { name: 'Ember', a: '#e07a4a', b: '#ffd8b0', c: '#ff4a1a', beak: '#ffe0c0', leg: '#d8a080' },
    ],
  },
};
export const BIRD_IDS = Object.keys(BIRDS);

/** The look of one bird from a seed (or a fixed look index): plumage, size and shape picks — plain data, same seed → same bird. */
export function birdSpec(kind, { seed = 1, look = null } = {}) {
  const K = BIRDS[kind]; if (!K) throw new Error('faunakit: unknown bird ' + kind);
  const rng = makeRng((seed * 2654435761) >>> 0 ^ kind.length * 977);
  const li = look != null ? ((look % K.looks.length) + K.looks.length) % K.looks.length : Math.floor(rng() * K.looks.length);
  const L = K.looks[li];
  const size = (L.scale || 1) * (0.9 + rng() * 0.2);
  const col = n => (L[n] ? jitter(hex(L[n]), rng, 0.06, 0.02) : null);
  const crest = K.crestPlume || L.crestTall ? true : (kind === 'songbird' && rng() < 0.18);
  return {
    kind, look: li, lookName: L.name, seed, size, len: K.len * size,
    colors: { a: col('a'), b: col('b'), c: col('c') },
    L, crest, wing: { ...K.wing, ...(L.wing || {}) }, tail: { ...K.tail, ...(L.tail || {}) }, beakShape: L.beakShape || K.beak.shape,
    tailVar: 0.9 + rng() * 0.2, neck: L.neck ?? K.neck,
  };
}

const Q = { high: { r: 1, f: 1 }, medium: { r: 0.72, f: 0.8 }, low: { r: 0.5, f: 0.6 } };

/** Build the mesh arrays of a bird spec. → arrays (geo.js) + { shoulder, wingSpan, height } */
export function birdMesh(spec, quality = 'medium') {
  const K = BIRDS[spec.kind], L = spec.L, q = Q[quality] || Q.medium;
  const R = n => Math.max(4, Math.round(n * q.r));
  const S = spec.len;                                     // body length in metres
  const md = new MeshData();
  const fixed = c => hex(c);
  const BEAK = fixed(L.beak), LEG = fixed(L.leg), EYE = fixed(L.eye || '#111014');
  const legLen = K.legs * S * (K.wades ? 1 : 0.58), bw = K.w * S, bh = K.h * S;
  const tilt = K.upright || 0;                           // owls, parrots, herons stand more upright
  const bodyY = legLen + bh * 0.85;
  // body axis: from the tail base (back, low if upright) to the chest
  const back = [0, bodyY - Math.sin(tilt) * S * 0.25, -S * 0.5 * Math.cos(tilt * 0.6)];
  const front = [0, bodyY + Math.sin(tilt) * S * 0.25, S * 0.5 * Math.cos(tilt * 0.6)];
  const bodyPath = t => [0, lerp(back[1], front[1], t) + (K.boat ? 0 : Math.sin(Math.PI * t) * bh * 0.05), lerp(back[2], front[2], t)];
  const bodyR = (t, a) => {
    const e = Math.pow(Math.sin(Math.PI * Math.min(1, 0.02 + t * 0.98)), 0.62) * (0.8 + 0.2 * t);
    const sa = Math.sin(a);
    let rh = bh * e * (sa < 0 && K.boat ? 0.92 : 1);
    if (K.boat && sa < 0) rh *= 1 - 0.25 * Math.pow(-sa, 3);      // a flat keel for swimmers
    return [bw * e, rh];
  };
  const hasPattern = (name) => L.head === name;
  // ---- body
  md.with({
    paint: ({ t = 0, sa = 0, ca = 0 }) => {
      const belly = sstep(0.25, -0.55, sa);
      if (L.breast && t > 0.55 && sa < 0.2) { const w = sstep(0.55, 0.8, t) * sstep(0.2, -0.2, sa); if (w > 0.4) return { paint: [0, 0, 0, 1], col: fixed(L.breast) }; }
      if (L.collar && t > 0.93 && t < 0.99) return { paint: [0, 0, 0, 1], col: fixed(L.collar) };
      if (L.scapular && sa > 0.2 && Math.abs(ca) > 0.55 && t > 0.4 && t < 0.85) return { paint: [0, 0, 0, 1], col: fixed(L.scapular) };
      let acc = 0;
      if (L.speckle || L.streak) acc = (Math.sin(t * 70 + ca * 9) * Math.sin(sa * 23 + t * 31) > 0.72 ? 0.65 : 0) * (L.streak ? belly : 1);
      if (L.barred) acc = Math.sin(t * 60) > 0.6 ? 0.35 : 0;
      if (spec.kind === 'bat') acc = sstep(0.5, 1, sa) * 0.3;
      return { paint: mix3(belly, acc) };
    },
  }, () => loft(md, { rings: R(16), segs: R(16), path: bodyPath, radius: bodyR, uScale: 2, vScale: 2 }));

  // ---- neck and head (one moving part: the head turns and pecks about the neck base)
  const neckBase = [0, front[1] + bh * 0.35, front[2] - S * 0.06];
  const neckLen = spec.neck * S, up = K.neckUp ?? 0.6;
  let headC;
  if (K.neckS) headC = [0, neckBase[1] + neckLen * 0.62, neckBase[2] + neckLen * 0.28];
  else headC = [0, neckBase[1] + neckLen * up + S * K.head * 0.4, neckBase[2] + neckLen * Math.sqrt(1 - up * up) * 0.9 + S * 0.05];
  const hr = K.head * S;
  const neckPath = K.neckS
    ? bez(neckBase, [0, neckBase[1] + neckLen * 0.45, neckBase[2] + neckLen * 0.35], [0, neckBase[1] + neckLen * 0.2, neckBase[2] - neckLen * 0.1], [0, headC[1] - hr * 0.3, headC[2] - hr * 0.3])
    : bez(neckBase, [0, lerp(neckBase[1], headC[1], 0.6), lerp(neckBase[2], headC[2], 0.3)], [0, headC[1] - hr * 0.2, headC[2] - hr * 0.35]);
  const headPivot = neckBase;
  const headPaint = (where) => ({ t = 0, sa = 0, ca = 0, p }) => {
    const belly = sstep(0.2, -0.6, sa);
    const hood = L.hoodCol && hasPattern('hood'), bare = hasPattern('bare');
    if (bare && where === 'head') return { paint: [0, 0, 0, 1], col: fixed(L.bareCol) };
    if (hood && (where === 'head' || (where === 'neck' && t > 0.25))) {
      if (L.chin && where === 'head' && sa < -0.2 && p && p[2] > headC[2] - hr * 0.2) return { paint: [0, 0, 0, 1], col: fixed(L.chin) };
      return { paint: [0, 0, 0, 1], col: fixed(L.hoodCol) };
    }
    if (hasPattern('white') && where === 'head') return { paint: [0, 1, 0, 0] };
    if (where === 'head') {
      if (L.capCol && hasPattern('cap') && sa > 0.35) return { paint: [0, 0, 0, 1], col: fixed(L.capCol) };
      if (L.napeCol && hasPattern('nape') && sa > -0.1 && p && p[2] < headC[2]) return { paint: [0, 0, 0, 1], col: fixed(L.napeCol) };
      if (L.maskCol && hasPattern('mask') && Math.abs(sa) < 0.35 && p && p[2] > headC[2] - hr * 0.2) return { paint: [0, 0, 0, 1], col: fixed(L.maskCol) };
      if (L.mask && Math.abs(sa) < 0.3 && p && p[2] > headC[2] - hr * 0.1) return { paint: [0, 0, 0, 1], col: fixed(L.mask) };
      if (L.face && p && p[2] > headC[2] + hr * 0.25 && Math.abs(sa) < 0.5) return { paint: [0, 0, 0, 1], col: fixed(L.face) };
      if (L.bib && sa < -0.5 && p && p[2] > headC[2] - hr * 0.3) return { paint: [0, 0, 0, 1], col: fixed(L.bib) };
    }
    if (where === 'neck' && L.bib && sa < -0.3 && t > 0.5) return { paint: [0, 0, 0, 1], col: fixed(L.bib) };
    if (where === 'neck' && L.ruff && t < 0.4) return { paint: [0, 0, 0, 1], col: fixed(L.ruff) };
    if (where === 'neck' && K.neckS && L.stripe && Math.abs(ca) < 0.2 && sa < 0) return { paint: [0, 0, 0, 1], col: fixed('#2a2c30') };
    return { paint: mix3(belly * (where === 'neck' ? 0.9 : 0.7), 0) };
  };
  md.with({ part: PART.head, pivot: headPivot, paint: headPaint('neck') }, () => loft(md, {
    rings: R(K.neckS || spec.neck > 0.4 ? 14 : 6), segs: R(12), capStart: false, capEnd: false, path: neckPath,
    radius: t => { const r0 = Math.min(bw, bh) * (L.ruff ? 0.95 : 0.8), r1 = hr * 0.82; const r = lerp(r0, r1, sstep(0, 1, t)); return [r, r * 1.05]; },
  }));
  md.with({ part: PART.head, pivot: headPivot, paint: headPaint('head') }, () => {
    const squash = spec.kind === 'owl' ? 0.92 : 1;
    oval(md, headC, [hr * (spec.kind === 'owl' ? 1.08 : 0.85), hr * 0.9 * squash, hr * (spec.kind === 'owl' ? 0.82 : 1.05)], { rings: R(12), segs: R(14) });
  });
  // owl facial disc: two shallow dishes with a rim
  if (K.disc) for (const s of [1, -1]) md.with({ part: PART.head, pivot: headPivot, paint: () => ({ paint: [0, 0, 0, 1], col: fixed(L.disc) }) },
    () => blade(md, { root: [s * hr * 0.42, headC[1] - hr * 0.55, headC[2] + hr * 0.62], dir: [0, 1, 0.05], normal: [s * 0.35, 0, 1], length: hr * 1.05, width: t => hr * 0.95 * Math.sin(Math.PI * (0.05 + 0.9 * t)), rings: R(6), cols: 3, thickness: hr * 0.04, ridge: -0.35 }));
  // eyes with a glint
  const eyeR = hr * (spec.kind === 'owl' ? 0.22 : spec.kind === 'bat' ? 0.12 : 0.17);
  const eyeAt = s => spec.kind === 'owl' ? [s * hr * 0.4, headC[1] + hr * 0.08, headC[2] + hr * 0.72] : [s * hr * 0.74, headC[1] + hr * 0.2, headC[2] + hr * 0.38];
  for (const s of [1, -1]) {
    const e = eyeAt(s);
    md.with({ part: PART.head, pivot: headPivot, paint: () => ({ paint: [0, 0, 0, 1], col: EYE }) }, () => oval(md, e, [eyeR, eyeR, eyeR], { rings: R(6), segs: R(8) }));
    md.with({ part: PART.head, pivot: headPivot, paint: () => ({ paint: [0, 0, 0, 1], col: [1, 1, 1] }) }, () => oval(md, [e[0] + s * eyeR * 0.55, e[1] + eyeR * 0.45, e[2] + eyeR * 0.45], [eyeR * 0.28, eyeR * 0.28, eyeR * 0.28], { rings: 4, segs: 6 }));
  }
  // beak
  const bl = K.beak.len * S, bwid = K.beak.w * S, beakBase = [0, headC[1] - hr * (spec.kind === 'owl' ? 0.15 : 0.05), headC[2] + hr * (spec.kind === 'owl' ? 0.8 : 0.85)];
  const shape = spec.beakShape;
  const beakTip = shape === 'hook' || shape === 'parrot' ? [0, beakBase[1] - bl * 0.55, beakBase[2] + bl * 0.75] : shape === 'bill' ? [0, beakBase[1] - bl * 0.12, beakBase[2] + bl] : shape === 'snout' ? [0, beakBase[1] - bl * 0.1, beakBase[2] + bl * 0.8] : [0, beakBase[1] - bl * 0.08, beakBase[2] + bl];
  const beakMid = shape === 'hook' || shape === 'parrot' ? [0, beakBase[1] + bl * 0.15, beakBase[2] + bl * 0.75] : [0, lerp(beakBase[1], beakTip[1], 0.5) + (shape === 'gull' ? bl * 0.04 : 0), lerp(beakBase[2], beakTip[2], 0.5)];
  md.with({ part: PART.head, pivot: headPivot, paint: ({ t = 0 }) => ({ paint: [0, 0, 0, 1], col: L.cere && t < 0.25 ? fixed(L.cere) : L.knob && t < 0.3 ? fixed(L.knob) : shape === 'gull' && t > 0.7 && t < 0.8 ? fixed('#d8362a') : spec.kind === 'bat' ? fixed(L.a) : BEAK }) }, () => loft(md, {
    rings: R(8), segs: R(10), capStart: false, path: bez(beakBase, beakMid, beakTip),
    radius: (t, a) => {
      const base = shape === 'parrot' ? 1.6 : shape === 'thick' ? 1.2 : 1;
      let r = bwid * 0.5 * base * Math.pow(1 - t, shape === 'bill' ? 0.25 : shape === 'dagger' ? 0.9 : 0.7) + bwid * 0.04;
      const flat = shape === 'bill' ? 0.42 : shape === 'snout' ? 0.9 : 0.85;
      return [r * (shape === 'bill' ? 1.25 : 1), r * flat];
    },
  }));
  if (spec.kind === 'bat' || K.ears) for (const s of [1, -1]) md.with({ part: PART.head, pivot: headPivot, paint: ({ face }) => ({ paint: face > 0 ? [0.3, 0, 0.7, 0] : [0, 0, 0, 1], col: fixed(L.membrane || L.c) }) },
    () => blade(md, { root: [s * hr * 0.45, headC[1] + hr * 0.6, headC[2] - hr * 0.1], dir: [s * 0.4, 1, -0.15], normal: [s * 0.2, 0, 1], length: hr * (L.foxFace ? 0.9 : 1.5), width: t => hr * 0.9 * Math.sin(Math.PI * (0.1 + 0.85 * t)) * (1 - t * 0.5), rings: 4, cols: 2, thickness: hr * 0.05, ridge: -0.4 }));
  // crests, ear tufts, combs
  if (spec.crest || L.crest || L.crestTall) {
    const n = L.crestTall ? 6 : spec.kind === 'spirit_bird' ? 3 : 4, col = L.crestTall ? fixed(L.crestTall) : L.crest ? fixed(L.crest) : null;
    for (let i = 0; i < n; i++) md.with({ part: PART.head, pivot: headPivot, paint: () => (col ? { paint: [0, 0, 0, 1], col } : { paint: [0, 0, 1, 0] }), glow: K.glow ? 0.9 : 0 },
      () => blade(md, { root: [0, headC[1] + hr * 0.75, headC[2] + hr * (0.25 - i * 0.18)], dir: [0, 0.75 + (L.crestTall ? 0.3 : 0), -0.6 - i * 0.12], normal: [1, 0, 0], length: hr * (L.crestTall ? 2.0 : spec.kind === 'spirit_bird' ? 2.6 : 1.1) * (1 - i * 0.1), width: t => hr * 0.32 * (1 - t * 0.85), rings: 4, cols: 1, thickness: hr * 0.04, bend: t => [0, -t * t * hr * 0.4] }));
  }
  if (L.tufts) for (const s of [1, -1]) md.with({ part: PART.head, pivot: headPivot, paint: () => ({ paint: [0, 0, 1, 0] }) },
    () => blade(md, { root: [s * hr * 0.55, headC[1] + hr * 0.7, headC[2] + hr * 0.2], dir: [s * 0.35, 1, -0.25], normal: [s * 0.3, 0, 1], length: hr * 0.75, width: t => hr * 0.3 * (1 - t), rings: 3, cols: 1, thickness: hr * 0.05 }));
  if (L.comb) {
    md.with({ part: PART.head, pivot: headPivot, paint: () => ({ paint: [0, 0, 0, 1], col: fixed(L.comb) }) }, () => {
      for (let i = 0; i < 4; i++) oval(md, [0, headC[1] + hr * (0.85 + 0.12 * Math.sin(i * 1.3)), headC[2] + hr * (0.55 - i * 0.35)], [hr * 0.12, hr * (0.3 + (L.sickle ? 0.15 : 0)), hr * 0.2], { rings: 4, segs: 6 });
      for (const s of [1, -1]) oval(md, [s * hr * 0.12, beakBase[1] - hr * 0.45, beakBase[2] - hr * 0.1], [hr * 0.1, hr * 0.26, hr * 0.16], { rings: 4, segs: 6 });
    });
  }
  if (L.crown) md.with({ part: PART.head, pivot: headPivot, paint: () => ({ paint: [0, 0, 0, 1], col: fixed(L.crown) }) }, () => oval(md, [0, headC[1] + hr * 0.82, headC[2] + hr * 0.1], [hr * 0.4, hr * 0.12, hr * 0.45], { rings: 4, segs: 8 }));

  // ---- wings
  const span = spec.wing.span * S, chord = spec.wing.chord * S;
  const shoulderY = bodyY + bh * 0.45, shoulderZ = lerp(back[2], front[2], 0.68);
  const wingInfo = { span: span * 2 };
  for (const side of [1, -1]) {
    const sh = [side * bw * 0.78, shoulderY, shoulderZ];
    const kFold = Math.min(0.92, (S * 1.1) / Math.max(span, 1e-6));
    // folded: the whole wing lies along the flank as a narrow band from the shoulder back toward the tail — span and chord
    // both run backward, the chord only drops a little, so the folded wing stays inside the body's outline
    const fold = layer => p => {
      const a = (p[0] - sh[0]) * side, b = sh[2] - p[2], h = p[1] - sh[1];
      const cb = clamp(b / (chord * 1.35), 0, 1.2);
      const z = sh[2] - a * kFold - b * 0.42;
      const tz = clamp((z - back[2]) / (front[2] - back[2]), 0, 1);
      const [rw] = bodyR(tz, 0.4);
      const y = sh[1] - cb * bh * 0.62 + h * 0.2 - a * 0.03;
      // past the tail base the tips close in over the tail (wing tips crossing, as on a perched swallow or gull)
      const behind = clamp((back[2] - z) / (S * 0.5), 0, 1);
      const x = lerp(Math.max(rw * 0.97, bw * 0.45), bw * 0.12, behind) + S * (0.01 + layer * 0.007);
      return [side * x, lerp(y, back[1] + bh * 0.3 + layer * S * 0.01, behind * 0.8), z];
    };
    const sFn = p => clamp(((p[0] - sh[0]) * side) / span, 0, 1);
    const wingPaint = (role) => ({ t = 0, face = 1, w = 0 }) => {
      if (spec.kind === 'bat') return { paint: [0, 0, 0, 1], col: fixed(L.membrane) };
      if (face < 0 && L.b && !L.blackWings) return { paint: [0.25, 0.75, 0, 0] };            // undersides paler
      if (L.blackWings && role !== 'covert') return { paint: [0, 0, 1, 0] };
      if (role === 'primary') return { paint: mix3(0.0, 0.35 + 0.6 * sstep(0.35, 0.85, t) * (spec.kind === 'gull' || L.tipSpots ? 1 : 0.7)), glow: K.glow ? sstep(0.4, 1, t) : 0 };
      if (role === 'secondary') {
        if (L.speculum && t > 0.3 && t < 0.8) return { paint: [0, 0, 0, 1], col: fixed(L.speculum) };
        return { paint: mix3(0, 0.25 + 0.45 * sstep(0.5, 1, t)), glow: K.glow ? sstep(0.6, 1, t) * 0.7 : 0 };
      }
      if (L.bar && t > 0.55 && t < 0.85) return { paint: [0, 0, 0, 1], col: fixed(L.bar) };
      return { paint: mix3(0, 0.08) };
    };
    const ctx = (role, layer) => ({ part: PART.wing, side, pivot: sh, s: sFn, fold: fold(layer), paint: wingPaint(role) });
    if (spec.wing.shape === 'membrane') {
      // a bat: finger bones and a scalloped leather sheet between them
      const fingers = [0.25, 0.55, 0.8, 1].map((u, i) => ({ u, tip: [sh[0] + side * span * (0.55 + 0.45 * u), sh[1] + S * 0.1 * (1 - i * 0.3), sh[2] - chord * (0.15 + i * 0.32)] }));
      md.with(ctx('membrane', 0), () => sheet(md, {
        rings: R(14), cols: R(5), thickness: S * 0.01,
        lead: s => [sh[0] + side * span * s, sh[1] + S * 0.12 * Math.sin(Math.PI * s), sh[2] + chord * 0.1 * Math.sin(Math.PI * s)],
        trail: s => { const scal = 1 - 0.28 * Math.abs(Math.sin(s * Math.PI * 4)); return [sh[0] + side * span * s * 0.92, sh[1] - S * 0.05, sh[2] - chord * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, s * 0.9 + 0.05))) * scal * (1 - s * 0.35)]; },
      }));
      for (const f of fingers) md.with({ ...ctx('finger', 1), paint: () => ({ paint: [0, 0, 1, 0] }) }, () => loft(md, { rings: 3, segs: 4, path: t => V.add(sh, V.mul(V.sub(f.tip, sh), t)), radius: () => [S * 0.012, S * 0.012] }));
    } else {
      const shape = spec.wing.shape, nP = Math.max(4, Math.round(spec.wing.prim * q.f)), nS = Math.max(3, Math.round(spec.wing.sec * q.f));
      const arm = 0.45;                                 // share of the span that is the arm (secondaries)
      const lead = s => [sh[0] + side * span * s, sh[1] + S * 0.05 * Math.sin(Math.PI * s), sh[2] + chord * 0.12 * Math.sin(Math.PI * Math.min(1, s * 1.2)) - (shape === 'pointed' ? chord * 0.25 * s * s : 0)];
      // coverts: one smooth panel over the front of the wing
      md.with(ctx('covert', 2), () => sheet(md, {
        rings: R(8), cols: 2, thickness: S * 0.02, camber: S * 0.015,
        lead, trail: s => { const p = lead(s); return [p[0], p[1] - S * 0.01, p[2] - chord * 0.5 * (1 - 0.55 * s)]; },
      }));
      // secondaries: along the arm, pointing back
      for (let i = 0; i < nS; i++) {
        const s = (i + 0.5) / nS * arm, p = lead(s);
        md.with(ctx('secondary', 1), () => blade(md, {
          root: [p[0], p[1] - S * 0.005, p[2] - chord * 0.18], dir: [side * 0.12, -0.03, -1], normal: [0, 1, 0], length: chord * (0.82 + 0.1 * Math.sin(i)),
          width: t => (span * arm / nS) * 1.9 * (t < 0.85 ? 1 : 1 - (t - 0.85) / 0.15 * 0.6), rings: 4, cols: 2, thickness: S * 0.008, ridge: 0.08,
        }));
      }
      // primaries: fanning from the hand
      for (let i = 0; i < nP; i++) {
        const u = i / (nP - 1), s = arm + (1 - arm) * (0.15 + 0.85 * u) * 0.9, p = lead(s);
        const sweep = shape === 'pointed' ? lerp(1.15, 0.5, u) : shape === 'fingered' ? lerp(1.2, 0.12, u) : shape === 'broad' ? lerp(1.2, 0.3, u) : lerp(1.2, 0.45, u);   // how far each feather points back from straight out
        const len = chord * (shape === 'pointed' ? lerp(0.95, 1.3, u) : shape === 'fingered' ? lerp(0.95, 1.05, Math.sin(Math.PI * u)) + (u > 0.3 ? 0.15 : 0) : lerp(0.9, 1.05, Math.sin(Math.PI * u * 0.9)));
        const wid = (span * (1 - arm) / nP) * (shape === 'fingered' ? 1.35 : 2.2);
        md.with(ctx('primary', 0), () => blade(md, {
          root: [p[0] - side * S * 0.02, p[1] - S * 0.008, p[2] - chord * 0.08], dir: [side * Math.cos(sweep), 0, -Math.sin(sweep)], normal: [0, 1, 0],
          length: len, width: t => wid * (shape === 'fingered' && t > 0.45 ? 1 - (t - 0.45) * 0.9 : 1) * (t > 0.88 ? 1 - (t - 0.88) / 0.12 * 0.55 : 1),
          rings: 5, cols: 2, thickness: S * 0.006, ridge: 0.1, bend: t => [0, shape === 'fingered' ? t * t * S * 0.08 : 0],
        }));
      }
    }
  }

  // ---- tail
  const tl = spec.tail.len * S * spec.tailVar, tn = Math.max(2, Math.round((spec.tail.n || 0) * q.f));
  const tailBase = [0, back[1] + bh * 0.25, back[2] + S * 0.06];
  const tailUp = spec.tail.up || 0;
  if (spec.tail.shape === 'membrane') {
    md.with({ part: PART.tail, pivot: tailBase, s: () => 0.5, paint: () => ({ paint: [0, 0, 0, 1], col: fixed(L.membrane) }) }, () => sheet(md, {
      rings: 4, cols: 3, thickness: S * 0.01,
      lead: s => [lerp(-1, 1, s) * S * 0.45 * Math.sin(Math.PI * (0.15 + 0.7 * s)), tailBase[1] - S * 0.05, tailBase[2]],
      trail: s => [lerp(-1, 1, s) * S * 0.3, tailBase[1] - S * 0.2, tailBase[2] - tl * Math.sin(Math.PI * s) * 0.9],
    }));
  } else {
    for (let i = 0; i < tn; i++) {
      const u = tn === 1 ? 0.5 : i / (tn - 1), off = u - 0.5;
      const ang = off * spec.tail.spread * 2;
      let len = tl;
      const sh = spec.tail.shape;
      if (sh === 'fork') len *= 1 + Math.pow(Math.abs(off) * 2, 2) * 0.9 - 0.25;
      if (sh === 'notch') len *= 1 + Math.abs(off) * 0.25;
      if (sh === 'wedge') len *= 1 - Math.abs(off) * 1.1;
      if (sh === 'round' || sh === 'fan') len *= 1 - off * off * 0.6;
      if (sh === 'streamers') len *= Math.abs(off) < 0.1 ? 1 : 0.32 + 0.15 * Math.cos(off * 9);
      const dir = [Math.sin(ang) * 0.9, -0.12 + tailUp, -Math.cos(ang)];
      const wid = sh === 'streamers' ? S * 0.07 : (tl * spec.tail.spread * 1.6) / Math.max(1, tn) * 3.4 + S * 0.05;
      md.with({ part: PART.tail, pivot: tailBase, s: p => clamp((tailBase[2] - p[2]) / Math.max(tl, 1e-6), 0, 1), paint: ({ t = 0 }) => L.tailCol ? { paint: [0, 0, 0, 1], col: fixed(L.tailCol) } : L.sickle && Math.abs(off) < 0.45 ? { paint: [0, 0, 1, 0] } : { paint: mix3(0, 0.3 + 0.55 * sstep(0.5, 1, t)), glow: K.glow ? sstep(0.3, 1, t) : 0 } },
        () => blade(md, { root: [tailBase[0] + Math.sin(ang) * S * 0.04, tailBase[1] + Math.abs(off) * S * 0.01, tailBase[2]], dir, normal: [0, 1, tailUp * 0.5], length: len, width: t => wid * (sh === 'streamers' && Math.abs(off) < 0.1 ? 0.8 + 0.6 * sstep(0.6, 0.95, t) : 1) * (0.7 + 0.3 * t) * (t > 0.85 ? Math.sqrt(Math.max(0, 1 - ((t - 0.85) / 0.15) ** 2)) * 0.8 + 0.2 : 1), rings: R(sh === 'streamers' ? 8 : 4), cols: 2, thickness: S * 0.008, ridge: 0.1, bend: sh === 'streamers' ? t => [Math.sin(t * 3 + off * 5) * S * 0.08, -t * t * S * 0.3] : null }));
    }
    if (L.sickle) for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.12;
      md.with({ part: PART.tail, pivot: tailBase, s: () => 0.8, paint: () => ({ paint: [0, 0, 1, 0] }) }, () => blade(md, { root: [a * S * 0.3, tailBase[1] + S * 0.1, tailBase[2]], dir: [a, 1.1, -0.45], normal: [1, 0, 0], length: S * 1.5, width: t => S * 0.1 * (1 - t * 0.6), rings: R(8), cols: 1, thickness: S * 0.01, bend: t => [0, -t * t * S * 0.75] }));
    }
  }

  // ---- legs and toes
  if (spec.kind !== 'bat') for (const s of [1, -1]) {
    const hip = [s * bw * 0.45, bodyY - bh * 0.75, lerp(back[2], front[2], K.wades ? 0.5 : 0.48)];
    const foot = [s * bw * 0.5, 0.01, hip[2] + S * 0.03];
    md.with({ part: PART.leg, side: s, k: s > 0 ? 0 : 0.5, pivot: hip, paint: ({ t = 0 }) => (L.featheredLegs && t < 0.75 ? { paint: [0, 1, 0, 0] } : { paint: [0, 0, 0, 1], col: LEG }) }, () => {
      loft(md, { rings: R(K.wades ? 8 : 4), segs: R(6), path: t => [lerp(hip[0], foot[0], t), lerp(hip[1], foot[1] + S * 0.02, t), lerp(hip[2], foot[2], t) + Math.sin(Math.PI * t) * S * 0.04 * (K.wades ? -1 : 1)], radius: t => { const r = S * (K.wades ? 0.024 : 0.045) * (L.featheredLegs && t < 0.75 ? 2 : 1) * (1 - 0.3 * t); return [r, r]; } });
      for (const a of [-0.45, 0, 0.45, Math.PI]) {
        const tl2 = S * (K.wades ? 0.32 : K.swims ? 0.22 : 0.17) * (a === Math.PI ? 0.6 : 1);
        loft(md, { rings: 2, segs: 4, path: t => [foot[0] + Math.sin(a) * tl2 * t, foot[1] + S * 0.005, foot[2] + Math.cos(a) * tl2 * t], radius: () => [S * 0.014, S * 0.01] });
      }
      if (K.swims) sheet(md, { rings: 2, cols: 2, thickness: S * 0.006, lead: u => [foot[0] + Math.sin(-0.45 + 0.9 * u) * S * 0.2, foot[1] + S * 0.004, foot[2] + Math.cos(-0.45 + 0.9 * u) * S * 0.2], trail: () => [foot[0], foot[1] + S * 0.004, foot[2]] });
    });
  } else {
    for (const s of [1, -1]) md.with({ part: PART.leg, side: s, pivot: [s * bw * 0.3, bodyY - bh * 0.4, back[2]], paint: () => ({ paint: [0, 0, 0, 1], col: LEG }) }, () => loft(md, { rings: 2, segs: 4, path: t => [s * bw * (0.3 + 0.3 * t), bodyY - bh * (0.4 + 0.4 * t), back[2] - S * 0.2 * t], radius: () => [S * 0.03, S * 0.03] }));
  }
  const arrays = md.finish({ shadeTop: 1.12, shadeBottom: 0.7, crease: 0.1 }).arrays();
  return { arrays, wingSpan: wingInfo.span, height: headC[1] + hr, bodyY };
}
