// House Kit — the numbers for the extra bridge kinds (js/bridges.js). A plain data module (no fetch, so a server, a test
// and the page all read the same numbers). A game may override any of them by putting the same key under its own
// styles.json `bridges` (styles.bridges.covered = { width: 5 } wins over the number here).
//
// Looks are atlas looks (data/atlas.json): [look, tint]. Lengths in metres. Every kind's walked deck line is returned by
// describeBridge (deck: [[x, y, z]…]) and every collider is a box round something drawn.
export const BRIDGE_KINDS = {
  covered: {
    label: 'Covered timber bridge',
    about: 'A planked deck under a shingled gable roof, boarded sides with a window strip, on stone abutments (a stone pier every `spacing` m on a long one).',
    deck: ['timber', '#e8d0b0'], top: ['planks', '#f0dcc4'], beam: ['timber', '#d8bc9c'], post: ['timber', '#c8a888'],
    boards: ['planks', '#c8785a'], trim: ['timber', '#efe2cc'], roof: ['shingles', '#ffffff'], ridge: ['timber', '#a88a6c'], abut: ['stone', '#c8c4bc'],
    // R6 (owner report realmkit 314: 'Covered bridge is cool, but could be a bit taller'): walls 2.9 → 4.0 m (the rover
    // stands 2.95 m), a taller window strip and a steeper roof
    width: 4.4, thick: 0.24, stringer: 0.45, sill: 1.1, window: 0.95, wall: 4.0, postEvery: 2.2, pitch: 0.68, eave: 0.45, roofThick: 0.16, spacing: 9, depth: 2.8, arch: 0,
  },
  trestle: {
    label: 'Timber trestle',
    about: 'A tall, narrow deck on battered (splayed) timber bents with horizontal ties and X braces each tier — for deep gullies.',
    deck: ['timber', '#e0c8a8'], top: ['planks', '#ecd8bc'], beam: ['timber', '#d0b496'], post: ['timber', '#c4a688'], pad: ['fieldstone', '#c8c0b4'],
    width: 2.8, thick: 0.2, stringer: 0.36, spacing: 3.0, rail: 1.05, railEvery: 1.5, batter: 0.14, tie: 2.2, depth: 6, arch: 0,
  },
  footbridge: {
    label: 'Plank footbridge',
    about: 'A narrow plank walk on two logs that sags a little, rope hand-lines strung from four end posts with rope hangers.',
    deck: ['timber', '#dcc4a4'], top: ['planks', '#e8d4b8'], log: ['timber', '#b89878'], post: ['timber', '#c0a080'], rope: ['cloth', '#cdb68e'],
    width: 1.5, thick: 0.12, logH: 0.22, sag: 0.22, rail: 1.0, hangEvery: 0.9, postH: 1.3, ropeR: 0.035, depth: 1.6, arch: 0,
  },
  stepping: {
    label: 'Stepping stones',
    about: 'Flat-topped stones across a shallow stream, a stride apart; their tops are the walked line, the banks ramp to them.',
    stone: ['fieldstone', '#c8c0b4'], top: ['stone', '#d4d0c8'],
    width: 1.0, every: 0.85, size: [0.5, 0.72], above: 0.16, ramp: 0.9, depth: 0.8, arch: 0,
  },
  ford: {
    label: 'Ford',
    about: 'A paved bed laid across shallow water (the walked line dips under the surface), marker stakes along both sides.',
    bed: ['cobbles', '#b8ab98'], side: ['fieldstone', '#a89c8c'], post: ['timber', '#c0a080'],
    width: 4.0, dip: 0.32, every: 3, stake: 1.1, ramp: 2.5, depth: 0.6, arch: 0,
  },
  viaduct: {
    label: 'Stone viaduct',
    about: 'Many tall arches on piers with pointed cutwaters facing the current both ways, parapets with a cap.',
    body: ['stone', '#c8c2b8'], top: ['cobbles', '#d0ccc4'], parapet: ['stone', '#c4beb4'], cap: ['stone', '#aeaaa2'], cutwater: ['stone', '#bcb6ac'],
    width: 4.6, pthick: 0.4, rail: 0.9, span: 7, pier: 2.0, abut: 1.6, crown: 0.7, cut: 1.5, cutTop: 0.9, depth: 8, arch: 0.15,
  },
  humpback: {
    label: 'Humpback arch',
    about: 'One steep stone arch with a high hump, a ring of dressed voussoir stones round the arch on both faces, low parapets.',
    body: ['fieldstone', '#cfc8bc'], top: ['cobbles', '#d4ccbe'], parapet: ['fieldstone', '#c8c0b4'], cap: ['stone', '#b0aaa2'], ring: ['ashlar-grey', '#c0bab0'],
    width: 3.4, pthick: 0.36, rail: 0.8, ringW: 0.42, abut: 1.4, crown: 0.45, depth: 3.2, arch: 1.7,
  },
  drawbridge: {
    label: 'Drawbridge',
    about: 'A plank leaf with iron straps, hinged at the gate end between two stone pillars, chains to the pillar tops; lowered it rests on a stone landing, raised it stands up and closes the way.',
    leaf: ['planks', '#c8a07a'], under: ['timber', '#b08a66'], band: ['iron', '#9a9a9a'], stone: ['stone', '#c4c0b8'], cap: ['stone', '#a8a49c'], landing: ['stone', '#c8c4bc'], landingTop: ['cobbles', '#d0c8bc'], chain: ['iron', '#7a7a7a'],
    width: 3.6, thick: 0.3, pillar: 0.9, pillarH: 5.2, landingLen: 1.6, bands: 3, depth: 3, arch: 0,
  },
  culvert: {
    label: 'Culvert',
    about: 'The road carried over a small stream on a stone fill with one low arch through it and kerb stones along both sides.',
    body: ['fieldstone', '#c8c0b4'], top: ['cobbles', '#c8bca8'], kerb: ['stone', '#aeaaa2'], ring: ['stone', '#b8b2a8'],
    width: 4.6, hole: 1.6, crown: 0.35, kerbH: 0.45, kerbW: 0.35, wing: 0.3, depth: 1.6, arch: 0,
  },
  // ---- flat-deck (rectangular) bridges and wide-span bridges (owner 2026-12-08: "a few more bridge styles: rectangular,
  // and wider styles for wide spans"). Every size follows the span (piers / arches per metre) and the road's width.
  'flat-timber': {
    label: 'Flat timber bridge',
    about: 'A plain level plank deck on square timber bents (two posts and a cap beam every few metres), square-sawn rails with a mid rail.',
    deck: ['timber', '#e2caa8'], top: ['planks', '#eedabe'], beam: ['timber', '#d2b696'], post: ['timber', '#c6a684'], sill: ['fieldstone', '#c4bcb0'],
    width: 3.2, thick: 0.18, stringer: 0.32, spacing: 3.6, rail: 1.0, railEvery: 1.6, postW: 0.28, railW: 0.14, depth: 2, arch: 0,
  },
  'flat-stone': {
    label: 'Flat stone bridge',
    about: 'Level stone slabs laid pier to pier on square stone piers with flat caps, a straight parapet with a cap stone and square end pillars.',
    slab: ['dressed', '#d0cabe'], top: ['flagstones', '#d8d2c6'], pier: ['ashlar-grey', '#c8c2b8'], cap: ['stone', '#b4aea4'], parapet: ['dressed', '#ccc6ba'], abut: ['stone', '#c4c0b8'],
    width: 4.2, thick: 0.55, spacing: 5, pierD: 1.1, pthick: 0.38, rail: 0.85, pillar: 0.55, pillarUp: 0.3, depth: 2.4, arch: 0,
  },
  'multi-arch': {
    label: 'Multi-arch stone bridge',
    about: 'Three to five round arches (more on a longer span) with a ring of dressed stones on both faces, pointed cutwaters on every pier, a gentle hump and parapets.',
    body: ['fieldstone', '#cbc4b8'], top: ['cobbles', '#d2cabc'], parapet: ['fieldstone', '#c6beb2'], cap: ['stone', '#b0aaa2'], ring: ['ashlar-grey', '#c2bcb2'], cutwater: ['stone', '#bcb6ac'],
    width: 5.2, pthick: 0.4, rail: 0.9, ringW: 0.4, span: 6.5, pier: 1.5, abut: 1.6, crown: 0.6, cut: 1.3, cutTop: 0.5, minArch: 2.2, arches: [3, 5], depth: 3, arch: 0.6,
  },
  'long-trestle': {
    label: 'Long timber bridge',
    about: 'A long, level trestle-and-beam bridge: heavy side girders on pile piers of four square posts with cross braces and knee braces, square rails.',
    deck: ['timber', '#dcc4a2'], top: ['planks', '#e8d4b6'], beam: ['timber', '#cdb090'], girder: ['timber', '#c09e7c'], post: ['timber', '#bc9c7a'], pad: ['fieldstone', '#c6beb2'], abut: ['stone', '#c4c0b8'],
    width: 4.2, thick: 0.2, girderH: 0.62, spacing: 6, posts: 4, postW: 0.32, knee: 1.5, rail: 1.05, railEvery: 2, railW: 0.14, depth: 3, arch: 0,
  },
  'wide-road': {
    label: 'Wide road bridge',
    about: 'A two-cart-wide stone road bridge for main roads: low segmental arches (more on a longer span), cutwaters, raised footways inside broad parapets, lamps at the ends and over the piers.',
    body: ['ashlar-grey', '#ccc6bc'], top: ['cobbles', '#cfc6b6'], parapet: ['dressed', '#c8c2b6'], cap: ['stone', '#aca69e'], ring: ['dressed', '#bdb7ac'], cutwater: ['stone', '#b8b2a8'],
    walk: ['flagstones', '#d6d0c4'], kerb: ['stone', '#b4aea4'], lamp: ['iron', '#8a8a8a'], light: ['window', '#ffe2a0'],
    width: 8, pthick: 0.5, rail: 0.95, ringW: 0.45, span: 11, pier: 1.8, abut: 1.8, crown: 0.7, riseK: 0.55, cut: 1.5, cutTop: 0.5, footway: 1.1, footH: 0.18, arches: [1, 4], depth: 3, arch: 0.3,
  },
};

/** Small parts a far-away bridge may leave out (describeBridge({ …, lod: 1 })): none of them has a collider. */
export const BRIDGE_DETAIL = ['brace', 'knee brace', 'tie', 'arch ring', 'cutwater cap', 'lamp', 'lamp light', 'mid rail', 'footing', 'pillar cap'];

/** The kinds describeBridge draws itself (data/styles.json `bridges`) + the ones above. */
export const BRIDGE_KIND_IDS = ['wood', 'stone', ...Object.keys(BRIDGE_KINDS)];
