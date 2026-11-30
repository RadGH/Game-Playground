// Kestrel kit — the Thousandvale looks the clothing tests and tools dress (batch 4). Node only (reads the JSON tables).
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { dressAs } from '../../../js/class-outfits.js';
import { kestrelLookFromChibi } from '../js/from-chibi.js';
import { TOPS, BOTTOMS, SHOES, GLOVES } from '../js/clothes-catalog.js';
import { G5_TOPS, G5_BOTTOMS, G5_SHOES, G5_GLOVES } from '../../../js/chibi2-gear5-ids.js';
import { PLAIN, ARMOUR_LOOK, ARMOUR_BY_BASE } from '../../../../prototypes/thousandvale/js/client/gear-look.js';
import { CHIBI2_MOUNT_ANIMS } from '../../../js/chibi2-motion.js';
import { CHIBI2_DUAL_ANIMS, CHIBI2_ANGLE_ANIMS, CHIBI2_REVIVE_ANIMS } from '../../../js/chibi2-motion-dual.js';
import { CHIBI2_PROF_ANIMS } from '../../../js/chibi2-motion-prof.js';
import { CHIBI2_REST_ANIMS } from '../../../js/chibi2-motion-rest.js';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const J = p => JSON.parse(fs.readFileSync(ROOT + p, 'utf8'));
export const OUTFITS = J('avatar-3d/data/class-outfits.json').classes;
export const OUTFITS2 = J('avatar-3d/data/class-outfits-t2.json').classes;
export const TV_WEAR = J('prototypes/thousandvale/data/class-outfits-tv.json').wear || {};

/** Thousandvale's clip list (js/client/actors.js CHIBI_ANIMS), as tests/tv.test.js has it. */
export const GAME_CLIPS = ['idle', 'ready', 'walk', 'run', 'attack', 'cast', 'hit', 'guard', 'wave', 'talk', 'jump', 'dead', 'swim', 'sitGround', 'drink', 'cheer', 'bowGreet', 'point', 'dance', ...CHIBI2_MOUNT_ANIMS, ...CHIBI2_DUAL_ANIMS, ...CHIBI2_ANGLE_ANIMS, ...CHIBI2_REVIVE_ANIMS, ...CHIBI2_PROF_ANIMS, ...CHIBI2_REST_ANIMS];
export const CORE_CLIPS = ['idle', 'walk', 'run', 'attack', 'cast', 'hit', 'jump', 'sitGround', 'ride', 'rideGallop', 'dead', 'cheer', 'profMine', 'dualFlurry'];

export const BASE = {
  masc: { body: { height: 0.5, width: 0.5, skin: '#d9a47c', race: 'human', form: 'masc' }, headShape: 'oval', hair: { id: 'short', color: '#4a2e1c' }, eyes: { id: 'almond', color: '#3a5a7a' }, facialHair: { id: 'stubble' } },
  fem: { body: { height: 0.5, width: 0.5, skin: '#e0ae88', race: 'human', form: 'fem' }, headShape: 'heart', hair: { id: 'high_ponytail', color: '#5a3420' }, eyes: { id: 'almond', color: '#5a7a3a' }, facialHair: { id: 'none' } },
};
export const withRace = (L, race) => ({ ...L, body: { ...L.body, race } });

/** Every clothing id Thousandvale can reach, per slot, with where it comes from. */
export function reachableIds() {
  const sets = { top: new Map(), bottom: new Map(), shoes: new Map(), gloves: new Map() };
  const add = (slot, id, src) => { if (!id || id === 'none' || !sets[slot]) return; (sets[slot].get(id) || sets[slot].set(id, new Set()).get(id)).add(src); };
  const scan = (l, src) => { if (!l) return; add('top', l.top?.id, src); add('bottom', l.bottom?.id, src); add('shoes', l.shoes?.id, src); add('gloves', l.top?.gloves?.id, src); };
  for (const o of Object.values(OUTFITS)) scan(o, 't1');
  for (const o of Object.values(OUTFITS2)) scan(o, 't2');
  for (const w of Object.values(TV_WEAR)) for (const cut of Object.values(w)) scan(cut, 'tv-wear');
  scan(PLAIN, 'plain');
  for (const [slot, t] of Object.entries(ARMOUR_LOOK)) for (const id of Object.values(t)) add({ chest: 'top', legs: 'bottom', feet: 'shoes' }[slot], id, 'armour');
  for (const [b, id] of Object.entries(ARMOUR_BY_BASE)) if (/chest/.test(b)) add('top', id, 'armour');
  for (const id of Object.keys(G5_TOPS)) add('top', id, 'g5'); for (const id of Object.keys(G5_BOTTOMS)) add('bottom', id, 'g5');
  for (const id of Object.keys(G5_SHOES)) add('shoes', id, 'g5'); for (const id of Object.keys(G5_GLOVES)) add('gloves', id, 'g5');
  try { const e = J('prototypes/farhold/data/enemies.json'); for (const k of ['enemies', 'bosses', 'pets']) for (const m of e[k] || []) scan(m.look?.avatar, 'monster'); } catch { /* optional */ }
  try { for (const m of J('prototypes/thousandvale/data/rules/monsters-tv.json').monsters || []) scan(m.look?.avatar || m.look, 'monster'); } catch { /* optional */ }
  return sets;
}
export const CATALOG = { top: TOPS, bottom: BOTTOMS, shoes: SHOES, gloves: GLOVES };

/** The class wardrobe looks: [{ label, look }] for tiers 1/2, both forms, the races given. */
export function wardrobeLooks({ tiers = [1, 2], forms = ['masc', 'fem'], races = ['human'], classes = null, hands = true } = {}) {
  const out = [];
  for (const tier of tiers) {
    const T = tier === 1 ? OUTFITS : OUTFITS2;
    for (const cls of Object.keys(T).filter(c => !classes || classes.includes(c))) for (const form of forms) for (const race of races) {
      const o = { ...T[cls] }; if (!hands) { o.held = { id: 'none' }; o.offhand = { id: 'none' }; }
      out.push({ label: `${cls} t${tier} ${form} ${race}`, look: kestrelLookFromChibi(dressAs(withRace(BASE[form], race), o)) });
    }
  }
  return out;
}
/** In-world (gear-driven) looks: PLAIN, each armour weight's parts, the g5 sets with gloves. */
export function wornLooks(forms = ['masc', 'fem']) {
  const out = [];
  const tiers = Object.keys(ARMOUR_LOOK.chest);
  for (const form of forms) {
    out.push({ label: `plain ${form}`, look: kestrelLookFromChibi({ ...BASE[form], ...PLAIN }) });
    for (const t of tiers) out.push({ label: `armour ${t} ${form}`, look: kestrelLookFromChibi({ ...BASE[form], ...PLAIN, top: { id: ARMOUR_LOOK.chest[t], color: '#7a6a5a' }, bottom: { id: ARMOUR_LOOK.legs[t], color: '#4a4038' }, shoes: { id: ARMOUR_LOOK.feet[t], color: '#5a3a24' } }) });
    for (const a of ['cloth', 'leather', 'mail', 'plate']) {
      const pick = T => Object.keys(T).find(id => T[id].archetype === a);
      out.push({ label: `g5 ${a} ${form}`, look: kestrelLookFromChibi({ ...BASE[form], ...PLAIN, top: { id: pick(G5_TOPS), gloves: { id: pick(G5_GLOVES) } }, bottom: { id: pick(G5_BOTTOMS) }, shoes: { id: pick(G5_SHOES) } }) });
    }
  }
  return out;
}
/** One look per long garment (robes, gowns, long coats, skirts, tassets, aprons). */
export function longLooks(forms = ['masc', 'fem']) {
  const out = [];
  const tops = Object.keys(TOPS).filter(id => ['seat', 'thigh', 'aboveKnee', 'knee', 'calf', 'floor'].includes(TOPS[id].hem) || TOPS[id].extras.includes('apron') || TOPS[id].extras.includes('tassets'));
  const bots = Object.keys(BOTTOMS).filter(id => BOTTOMS[id].skirt);
  for (const form of forms) {
    for (const id of tops) out.push({ label: `${id} ${form}`, id, look: kestrelLookFromChibi({ ...BASE[form], ...PLAIN, top: { id, color: '#4a3a6a' }, bottom: { id: 'pants', color: '#3a3a3a' }, shoes: { id: 'boots' } }) });
    for (const id of bots) out.push({ label: `${id} ${form}`, id, look: kestrelLookFromChibi({ ...BASE[form], ...PLAIN, top: { id: 'tunic', color: '#6a7a4a' }, bottom: { id, color: '#4a3a6a' }, shoes: { id: 'boots' } }) });
  }
  return out;
}
