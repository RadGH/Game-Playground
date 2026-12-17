// A hero's looks (R2, 2026-12-16): Tabard's own options. Every hero is a Tabard traveller whose look is a Tabard
// appearance preset (avatar-3d/tabard/js/preset.js: body, skin, face, hair, hair extra, banner, display toggles). The
// creator lists the face options from Tabard (js/face.js FACE_OPTIONS) and the hair styles below (every style Tabard's
// hair layer builds, data/hair.json, with our own names); this module also makes random looks and names, and the solo
// companion. Pure (no three.js): node tests and the bots import it.
import { starterGear, rollItem } from '../sim/items.js';
import { rng } from '../sim/rng.js';
import { normalizePreset, MARK_IDS } from '../../../../avatar-3d/tabard/js/preset.js';

/** Every hair style Tabard builds (data/hair.json), in the creator's order, with Wyrmroad's names. */
export const HAIR = [['short', 'Short'], ['side_part', 'Side part'], ['bangs', 'Fringe'], ['bob', 'Bob'], ['long', 'Long'], ['wavy', 'Wavy'],
  ['ponytail', 'Ponytail'], ['bun', 'Bun'], ['braids', 'Braids'], ['spiky', 'Spiky'], ['curly', 'Curly'], ['afro', 'Big curls'], ['mohawk', 'Crest'],
  ['undercut', 'Undercut'], ['topknot', 'Top knot'], ['high_ponytail', 'High ponytail'], ['twin_tails', 'Twin tails'], ['messy', 'Messy'],
  ['locs', 'Locs'], ['long_braid', 'Long braid'], ['wolf_cut', 'Wolf cut'], ['curly_bob', 'Curly bob'], ['warrior_braids', 'Warrior braids'],
  ['war_braid', 'Long war braid'], ['side_shave_braid', 'Side-shaved braid'], ['wild_mane', 'Wild mane'], ['elven_long', 'Long and straight'],
  ['twin_braids', 'Twin braids'], ['crown_braid', 'Crown braid'], ['ridge_mohawk', 'Ridge crest'], ['flowing_waves', 'Flowing waves'],
  ['short_spiky', 'Short spiky'], ['warrior_topknot', 'Warrior top knot'], ['buzz', 'Cropped'], ['bald', 'Shaved']];
/** Natural colours first (the default and random hair come from these), a few dyed ones after. */
export const HAIR_COLOURS = [['#1d1a22', 'Black'], ['#3b2618', 'Dark brown'], ['#5a3a22', 'Brown'], ['#7a2e1a', 'Auburn'], ['#b0431e', 'Copper red'],
  ['#e6c25a', 'Golden blonde'], ['#f1e6c8', 'Platinum'], ['#9a9aa2', 'Grey'], ['#4a6a8a', 'Dusk blue'], ['#6a4a7a', 'Plum'], ['#3f6a4a', 'Moss']];
/** Hair styles a random masculine look leaves out (they are open to everyone in the creator). */
const FEM_ONLY_RANDOM = new Set(['twin_tails', 'long_braid', 'twin_braids', 'crown_braid', 'bangs', 'bob']);
// the random pickers' lists: the same ids as Tabard's FACE_OPTIONS (tests/render/hd-models.test.mjs checks every one)
const SKIN = ['#f6d7bd', '#f0c9a8', '#e7b48f', '#d59c74', '#c98e66', '#a9714c', '#8d5a3c', '#5e3b28'];
const EYES = ['round', 'almond', 'storybook', 'narrow', 'sleepy', 'doe', 'sharp', 'hooded', 'cat'];
const EYE_COLOURS = ['#5a3a22', '#3a6a9a', '#4a7a4a', '#8a6a3a', '#6a6a7a', '#9a5a2a'];
const BROWS = ['straight', 'arched', 'thick', 'thin', 'soft', 'bushy', 'slanted', 'curved'];
const BEARDS = ['stubble', 'short_beard', 'full', 'goatee', 'mustache', 'mutton_chops', 'short_boxed', 'long_full', 'forked', 'braided', 'chin_strap', 'van_dyke', 'handlebar', 'side_whiskers'];
export const RANDOM_LISTS = { skin: SKIN, eyes: EYES, eyeColor: EYE_COLOURS, brows: BROWS, facialHair: BEARDS, extras: MARK_IDS };

export const NAMES = ['Ash', 'Bryn', 'Corra', 'Dain', 'Edda', 'Fenn', 'Garrow', 'Hale', 'Ilse', 'Jory', 'Linnet', 'Marek', 'Nell', 'Orrin', 'Pell',
  'Quill', 'Rowan', 'Sabe', 'Teagan', 'Ulla', 'Vey', 'Wren', 'Yarrow', 'Zeb', 'Brannock', 'Cass', 'Doran', 'Elsabet', 'Hollis', 'Merrit', 'Odile', 'Perrin'];

export const pickOf = (rand, list) => list[Math.floor(rand() * list.length)];
const NATURAL_HAIR = 7;     // the first seven hair colours are natural ones

/** How far apart two colours look: luminance contrast ratio (1 = the same, 21 = black on white). */
export function contrast(a, b) {
  const lum = hex => { const n = parseInt(String(hex).replace('#', ''), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export const HAIR_CONTRAST = 1.9;
/** Natural hair colours that stand apart from this skin (hair never reads as a skin-coloured mask). */
export const hairFor = skin => HAIR_COLOURS.slice(0, NATURAL_HAIR).filter(([c]) => contrast(c, skin) >= HAIR_CONTRAST);

export function randomName(rand = Math.random, not = []) {
  for (let i = 0; i < 20; i++) { const n = pickOf(rand, NAMES); if (!not.includes(n)) return n; }
  return pickOf(rand, NAMES);
}

/** A random traveller: a clean Tabard preset (body, skin, eyes, brows, maybe a mark and a beard, hair that stands out). */
export function randomPreset(rand = Math.random) {
  const body = rand() < 0.5 ? 'male' : 'female';
  const skin = pickOf(rand, SKIN);
  const hairList = HAIR.filter(([id]) => id !== 'bald' && (body === 'female' || !FEM_ONLY_RANDOM.has(id)));
  return normalizePreset({
    body, skin,
    face: { eyes: pickOf(rand, EYES), eyeColor: pickOf(rand, EYE_COLOURS), brows: pickOf(rand, BROWS),
      marks: rand() < 0.55 ? [] : [pickOf(rand, MARK_IDS)], beard: body === 'male' && rand() < 0.4 ? pickOf(rand, BEARDS) : 'none' },
    hair: { id: pickOf(rand, hairList)[0], color: pickOf(rand, hairFor(skin))[0] },
  });
}

/** The solo partner (PLAN §0): a bot hero of another class at your level, in this chapter's plain gear. */
export function companionFor(data, lead, chIndex, seed = 7) {
  const rand = rng(seed * 7919 + chIndex * 31 + 1);
  const order = ['warden', 'arcanist', 'vanguard', 'duelist'];
  const cls = order.find(c => c !== lead.cls) || 'warden';
  const gear = starterGear(data.items, cls);
  for (const slot of ['head', 'chest', 'legs', 'feet']) {
    const it = rollItem(data.items, { chapter: data.chapters.chapters[chIndex]?.tier ?? chIndex, cls, rand, slot, upTo: true });
    if (it) gear[slot] = { ...it, rarity: 'common', bonus: [] };
  }
  return {
    id: 'companion', name: randomName(rand, [lead.name]), cls, preset: randomPreset(rand), level: lead.level,
    xp: data.classes.levels[lead.level - 1] || 0, gold: 0, gear, bag: [],
    story: { reached: 5, done: [], ending: null }, playTime: 0, best: {}, bot: true,
  };
}
