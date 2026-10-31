// From a person in the sim to a Chibi 2.5 avatar. A person's look is an id; the avatar is worked out from it, so 300 people
// cost nothing until somebody needs drawing, and the same id gives the same face on every device. Colours come from short
// palettes because the template key is the whole look (recon §2.1): repeats mean cache hits.
//
//   const looks = createLooks({ presets, premades });
//   looks.avatar(person)   // full avatar JSON, cached
//   looks.colours(person)  // { shirt, legs, skin, hair, scale } for a stand-in
import { randomChibi2 } from '../../../../avatar-3d/js/chibi2-races.js';
import { randomAvatar, makeRng } from '../../../../avatar-2d/js/random.js';
import { partIds } from '../../../../avatar-2d/js/parts/index.js';
import { tidyFace } from '../../../tumblefair/js/client/look-tidy.js';

export const SHIRTS = ['#c2493d', '#3f78b5', '#e0b93c', '#4e9a6a', '#8d5aa8', '#e8e2d4', '#2f3d55', '#d97e36', '#5db7bd', '#b5476f'];
export const LEGS = ['#2d3a55', '#3a3a40', '#6a5a44', '#50606e', '#7a7468', '#23232a'];
const EYES = ['#3b2a1a', '#5b7fa6', '#4e7a52', '#6b4a2a', '#23232a'];
const SHOES = ['#3a3430', '#23232a', '#6a4a3c', '#e8e2d4'];
const EVERYDAY = {
  f: { top: ['tshirt', 'blouse', 'polo', 'cardigan', 'hoodie', 'tank', 'sweater', 'button_shirt', 'blazer'], bottom: ['jeans', 'long_skirt', 'pencil_skirt', 'leggings', 'joggers', 'pants'], shoes: ['sneakers', 'shoes', 'ankle_boots', 'sandals'], hair: ['long', 'bob', 'ponytail', 'wavy', 'curly', 'bun', 'braids', 'pixie', 'bangs'] },
  m: { top: ['tshirt', 'polo', 'button_shirt', 'hoodie', 'sweater', 'blazer', 'overalls', 'vest', 'tank'], bottom: ['jeans', 'pants', 'cargo_pants', 'joggers', 'shorts'], shoes: ['sneakers', 'work_boots', 'dress_shoes', 'boots'], hair: ['short', 'side_part', 'buzz', 'curly', 'slicked', 'messy', 'spiky', 'bald'] },
};
const STANDIN_SCALE = { giant: 1.4, orc: 1.12, human: 1, elf: 1.05, undead: 1, beast: 1.05, dwarf: 0.84, halfling: 0.78, goblin: 0.76 };

/** What a job wears (modern clothes batch 1). Worn all day: changing clothes rebuilds a body, ~270 ms on a phone, so it waits until it can happen indoors. */
export const UNIFORMS = {
  logger: { top: { id: 'hi_vis_vest', color: '#ee7a1f', color2: '#e6e9ea' }, bottom: { id: 'work_trousers', color: '#3a3f46' }, shoes: { id: 'steel_toes', color: '#4a3a2c' }, hat: { id: 'hard_hat', color: '#f2c230' } },
  sawyer: { top: { id: 'coveralls', color: '#3f6a8a' }, bottom: { id: 'work_trousers', color: '#2f4a60' }, shoes: { id: 'steel_toes', color: '#4a3a2c' }, hat: { id: 'hard_hat', color: '#e8e4d8' } },
  timber_driver: { top: { id: 'hi_vis_jacket', color: '#d8e23a', color2: '#e6e9ea' }, bottom: { id: 'jeans', color: '#2d3a55' }, shoes: { id: 'work_boots', color: '#4a3a2c' }, hat: { id: 'ball_cap', color: '#3f7c40' } },
  yard_clerk: { top: { id: 'work_shirt', color: '#7a8a5a' }, bottom: { id: 'work_trousers', color: '#50606e' }, shoes: { id: 'work_boots', color: '#4a3a2c' } },
  mechanic: { top: { id: 'coveralls', color: '#2f4f6f' }, bottom: { id: 'work_trousers', color: '#2f4f6f' }, shoes: { id: 'steel_toes', color: '#23232a' } },
  nurse: { top: { id: 'scrubs', color: '#5db7bd' }, bottom: { id: 'scrub_trousers', color: '#5db7bd' }, shoes: { id: 'sneakers', color: '#e8e2d4' } },
  doctor: { top: { id: 'scrubs', color: '#3f78b5' }, bottom: { id: 'scrub_trousers', color: '#3f78b5' }, shoes: { id: 'dress_shoes', color: '#23232a' } },
  cook: { top: { id: 'chef_jacket', color: '#f0ece0' }, bottom: { id: 'pants', color: '#23232a' }, shoes: { id: 'kitchen_clogs', color: '#23232a' } },
  barista: { top: { id: 'shop_apron', color: '#4e7a52' }, bottom: { id: 'jeans', color: '#2d3a55' }, shoes: { id: 'sneakers', color: '#3a3430' } },
  server: { top: { id: 'shop_apron', color: '#2f3d55' }, bottom: { id: 'pants', color: '#23232a' }, shoes: { id: 'shoes', color: '#23232a' } },
  officer: { top: { id: 'uniform_shirt', color: '#2f4f8a' }, bottom: { id: 'pants', color: '#23232a' }, shoes: { id: 'boots', color: '#23232a' }, hat: { id: 'ball_cap', color: '#23232a' } },
  firefighter: { top: { id: 'turnout_coat', color: '#3a342c', color2: '#e0d84a' }, bottom: { id: 'work_trousers', color: '#3a342c' }, shoes: { id: 'steel_toes', color: '#23232a' } },
  gardener: { top: { id: 'overalls', color: '#4e7a52' }, bottom: { id: 'work_trousers', color: '#50606e' }, shoes: { id: 'work_boots', color: '#6a4a3c' }, hat: { id: 'ball_cap', color: '#4e7a52' } },
};
export function wearUniform(a, job) { const u = UNIFORMS[job]; if (u) for (const [slot, row] of Object.entries(u)) a[slot] = { ...row }; return a; }

export const hashText = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const known = (slot, id) => partIds(slot).includes(id);

/** One avatar, from the look id. `row` = the premade's hand-written look, if any. */
export function buildAvatar({ race, gender, look, presets, row = null }) {
  const seed = hashText(look) % 2000000, rng = makeRng(seed ^ 0x51ed);
  const raw = randomChibi2(randomAvatar, presets, { race, seed, makeRng, known });
  const a = tidyFace(raw, seed);
  if (race === 'beast' && raw.ears) a.ears = raw.ears;                 // tidyFace only knows the ear list of the playable peoples
  const g = EVERYDAY[gender] || EVERYDAY.m, pick = (l, k) => l[Math.floor(rng() * l.length) % l.length] ?? k;
  for (const slot of ['held', 'offhand', 'hat', 'cape', 'decor']) a[slot] = { id: 'none' };
  a.top = { id: pick(g.top), color: pick(SHIRTS) }; a.bottom = { id: pick(g.bottom), color: pick(LEGS) }; a.shoes = { id: pick(g.shoes), color: pick(SHOES) };
  if (a.hair) a.hair = { ...a.hair, id: pick(g.hair) };
  if (gender === 'f') a.facialHair = { ...(a.facialHair || {}), id: 'none' };
  if (a.eyes && ['human', 'halfling', 'dwarf', 'elf'].includes(race)) a.eyes = { ...a.eyes, color: pick(EYES) };
  if (row) {
    if (row.hair) a.hair = { ...a.hair, id: row.hair };
    if (row.hairColor) a.hair = { ...a.hair, color: row.hairColor };
    if (row.skin) a.body = { ...a.body, skin: row.skin };
    for (const slot of ['top', 'bottom', 'shoes']) if (row[slot]) a[slot] = { id: row[slot], color: row[slot + 'Color'] || a[slot].color };
    a.facialHair = { ...(a.facialHair || {}), id: row.facialHair || 'none' };
    a.accessory = { ...(a.accessory || {}), id: row.accessory || 'none' };
    if (!row.accessory) a.accessory.id = 'none';
  }
  if (!a.body) a.body = {};
  a.body.v = 2.5;
  return a;
}

export function createLooks({ presets, premades }) {
  const byHousehold = new Map((premades?.households || []).map(h => [h.id, h]));
  const avatars = new Map(), colours = new Map();
  const self = {
    rowOf(look) { const m = /premade-(.+)-(\d+)$/.exec(look); return m ? byHousehold.get(m[1])?.members[Number(m[2])]?.look ?? null : null; },
    avatarFor(p) {
      const key = `${p.look}|${p.job ?? ''}`;
      let a = avatars.get(key);
      if (!a) { a = wearUniform(buildAvatar({ race: p.race, gender: p.gender, look: p.look, presets, row: self.rowOf(p.look) }), p.job); avatars.set(key, a); }
      return a;
    },
    colours(p) {
      const key = `${p.look}|${p.job ?? ''}`;
      let c = colours.get(key);
      if (!c) { const a = self.avatarFor(p); c = { shirt: a.top.color, legs: a.bottom.color, skin: a.body.skin || '#e0ac69', hair: a.hair?.id === 'bald' ? (a.body.skin || '#e0ac69') : a.hair?.color || '#3b2a1a', scale: STANDIN_SCALE[p.race] ?? 1 }; colours.set(key, c); }
      return c;
    },
    /** The avatar for a gallery row, before there is any sim. */
    premadeAvatar(h, m) { const r = h.members[m]; return buildAvatar({ race: r.race, gender: r.gender, look: `${r.race}-premade-${h.id}-${m}`, presets, row: r.look }); },
  };
  return self;
}
