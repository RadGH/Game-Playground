// Tree Kit — tree STATES and SEASONS (round 3, 2026-11-30, owner: "different states (sapling, fallen, stump, etc)" and
// "seasonal colors and snow variants with fewer leaves (except evergreens)"). Pure: no three.js, no DOM.
//
// A state reshapes a species before it is planned (js/build.js storyPlan reads the result):
//   sapling · young · mature · ancient   the same tree at four ages (size, stoutness, crown, roots)
//   bare        every leaf gone, twigs showing (a deciduous tree in winter; a conifer that lost its needles)
//   dead        bare, silvered dead bark, the top broken off
//   stump       cut flat a little above the roots, growth rings on top
//   stump_broken  snapped off, splintered top
//   fallen      the trunk lying on the ground, broken limbs, its root plate torn up at one end
//   log         a cut length of trunk lying down (timber)
//   felled      (V2 felling) the trunk cut off its stump, lying along +x from the cut, limbs broken off short
// A season picks the leaves (picture, colour, how many are left) — species may say their own in a `seasons` block:
//   "seasons": { "autumn": { "picture": "autumn_red", "leafiness": 0.85 }, "winter": { "picture": "autumn_brown", "leafiness": 0.2 } }
// Evergreens (conifers, palms, tree ferns, holly …) keep their leaves all year; snow is a separate number in the wind
// (wind.setSnow — white on every upward face, no rebuild).
//
//   STATES, SEASONS, LIVING_STATES, DEADWOOD
//   stateSpecies(sp, state) → a reshaped copy of the species parts (sp itself for 'mature')
//   stateHeight(state)      → share of the species' grown height a tree of that state is drawn at
//   seasonLeaves(sp, season) → { picture, tint, leafiness, fruit, bare, bloom }
//   isEvergreen(sp)
export const STATES = Object.freeze(['sapling', 'young', 'mature', 'ancient', 'bare', 'dead', 'stump', 'stump_broken', 'fallen', 'log', 'felled']);
export const LIVING_STATES = Object.freeze(['sapling', 'young', 'mature', 'ancient']);
export const DEADWOOD = Object.freeze(['stump', 'stump_broken', 'fallen', 'log', 'felled']);
export const SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);
export const STATE_LABEL = Object.freeze({ sapling: 'Sapling', young: 'Young', mature: 'Grown', ancient: 'Ancient', bare: 'Bare', dead: 'Dead', stump: 'Stump', stump_broken: 'Broken stump', fallen: 'Fallen', log: 'Log', felled: 'Felled trunk' });
export const SEASON_LABEL = Object.freeze({ spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' });

/** How tall each state is drawn, as a share of the species' grown height (a game may still pick its own height). */
const HEIGHT = { sapling: 0.2, young: 0.55, mature: 1, ancient: 1.55, bare: 1, dead: 0.85, stump: 1, stump_broken: 1, fallen: 1, log: 1, felled: 1 };
export const stateHeight = state => HEIGHT[state] ?? 1;

const clone = o => JSON.parse(JSON.stringify(o));
const EVERGREEN_FORMS = new Set(['tiers', 'crown', 'palm', 'fern', 'bamboo']);
export const isEvergreen = sp => sp.evergreen ?? EVERGREEN_FORMS.has(sp.form);

/** The species reshaped for a state (parts only; build.js does the drawing differences — twigs, deadwood). */
export function stateSpecies(sp, state = 'mature') {
  if (!state || state === 'mature') return sp;
  const s = clone(sp);
  const set = (part, key, f) => { if (s[part] && s[part][key] != null) s[part][key] = f(s[part][key]); };
  s.size = s.size || { height: 10, age: 1 };
  if (state === 'sapling') {
    s.size.age = Math.min(s.size.age ?? 1, 0.32);
    set('crown', 'clumps', n => Math.max(2, Math.round(n * 0.55)));
    set('crown', 'tiers', n => Math.max(3, n - 2));
    set('crown', 'fronds', n => Math.max(4, Math.round(n * 0.6)));
    set('crown', 'strands', n => Math.max(6, Math.round(n * 0.5)));
    set('crown', 'spread', () => 0);   // no low skirt limbs on a sapling (they read as odd elbows)
    set('branches', 'count', n => Math.min(n, 2));
    set('branches', 'forks', n => Math.min(n, 2));
    set('roots', 'count', () => 0);
    set('trunk', 'flare', v => v * 0.5);
    set('trunk', 'flutes', v => v * 0.4);
    set('trunk', 'crownStart', v => Math.max(0.12, v * 0.6));
    if (s.fruit) delete s.fruit;
  } else if (state === 'young') {
    s.size.age = Math.min(s.size.age ?? 1, 0.62);
    set('crown', 'clumps', n => Math.max(3, Math.round(n * 0.8)));
    set('crown', 'tiers', n => Math.max(3, n - 1));
    set('crown', 'spread', v => v * 0.65);
    set('roots', 'count', n => Math.min(n, 2));
    if (s.fruit?.count) s.fruit.count = Math.round(s.fruit.count * 0.5);
  } else if (state === 'ancient') {
    s.size.age = Math.max(s.size.age ?? 1, 1.45);
    set('crown', 'clumps', n => Math.min(14, n + 3));
    set('crown', 'tiers', n => Math.min(9, n + 1));
    set('crown', 'spread', v => Math.min(1, v + 0.15));
    set('branches', 'forks', n => Math.min(5, n + 1));
    set('branches', 'count', n => Math.min(9, n + 1));
    set('trunk', 'flutes', v => Math.min(0.4, v * 1.5 + 0.03));
    set('trunk', 'twist', v => Math.min(3, v + 0.5));
    set('trunk', 'flare', v => Math.min(2, v * 1.25));
    s.roots = { count: Math.max(s.roots?.count || 0, 5), reach: Math.max(s.roots?.reach ?? 2.2, 2.4), thickness: s.roots?.thickness ?? 0.4, rise: Math.max(s.roots?.rise ?? 0.5, 0.7) };
    if (s.leaves) s.leaves.vary = Math.min(1, (s.leaves.vary ?? 0.3) + 0.1);
  } else if (state === 'dead') {
    s.bark = { ...(s.bark || {}), picture: 'dead', tint: [1, 1, 1.03], bands: false };
    set('trunk', 'lean', v => v + 0.03);
  }
  return s;
}

/** Fruit trees blossom in spring (data: leaves.blossom). Defaults by kind of leaf when a species says nothing. */
const AUTUMN_OF = { oak: 'autumn_brown', beech: 'autumn_brown', birch: 'autumn_gold', poplar: 'autumn_gold', maple: 'autumn_red', willow: 'autumn_gold', apple: 'autumn', pear: 'autumn_gold', cherry: 'autumn_red', plum: 'autumn', blossom: 'autumn_red', blossom_white: 'autumn', leaf: 'autumn', acacia: 'autumn_gold', elder: 'autumn_gold', lilac: 'autumn_gold', hydrangea: 'autumn_brown', rose: 'autumn', berry: 'autumn_red', dry: 'autumn_brown', autumn: 'autumn' };
/**
 * The leaves a species wears in a season: picture (data/leaves.json tuft kind), tint multiplier, leafiness 0..1 (share of
 * tufts kept), fruit (are its fruit hanging?), bare (twigs show), bloom (spring flowers instead of leaves).
 */
export function seasonLeaves(sp, season = 'summer') {
  const L = sp.leaves || {}, own = sp.seasons?.[season] || {};
  const base = { picture: L.picture || 'leaf', tint: L.tint || [1, 1, 1], leafiness: 1, fruit: !!sp.fruit?.count, bare: false, bloom: false };
  if (!season || season === 'summer') return { ...base, ...own };
  const ever = isEvergreen(sp);
  if (season === 'spring') {
    if (ever) return { ...base, fruit: false, ...own };
    // fresh, lighter, yellower greens; fruit trees in flower (no fruit yet)
    const t = base.tint, fresh = [t[0] * 1.1, t[1] * 1.08, t[2] * 0.92];
    return { ...base, tint: fresh, fruit: false, bloom: !!L.blossom, picture: L.blossom || base.picture, ...own };
  }
  if (season === 'autumn') {
    if (ever) return { ...base, tint: base.tint.map(v => v * 0.95), ...own };
    return { ...base, picture: AUTUMN_OF[base.picture] || 'autumn', tint: [1, 1, 1], leafiness: 0.82, ...own };
  }
  // winter
  if (ever) return { ...base, tint: [base.tint[0] * 0.88, base.tint[1] * 0.9, base.tint[2] * 0.95], fruit: false, ...own };
  return { ...base, picture: AUTUMN_OF[base.picture] || 'autumn_brown', tint: [0.85, 0.8, 0.75], leafiness: 0, fruit: false, bare: true, ...own };
}
