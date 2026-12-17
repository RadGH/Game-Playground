// Painted pictures (R5, 2026-12-16): the class spells, the spells and changes spell charms give, the Defend kinds and
// their upgrades, the Light / Heavy buttons and the jewellery of stat trinkets are the Icon Kit's PAINTED pictures —
// the ability library (iconkit/data/abilities.json, 215 paintings, one per concept) through Wyrmroad's own map
// (iconkit/data/ability-maps/wyrmroad.json), and its painted jewellery (iconkit/data/items.json). One style for every
// thing a player picks or presses (lessons rule 17; owner 2026-12-04: "icons … generated with design", no UI chrome:
// the picture is drawn as is, with rounded corners; a slot may frame it). The game's line icons stay for the UI's own
// controls (menu, back, close, gold, bag).
//
//   await loadPictures()                 once at boot (a failed fetch leaves the line icons: the game still runs)
//   pictureUrl(id) → url | null          id = a map key: a spell id, 'btn.attack', 'defend.block', 'mod.echo', an upgrade id
//   pic(id, { cls, fallback }) → html    an <img> of the painting, else the line icon `fallback` (default: id)
//   trinketPicture(base) → url | null    a trinket's picture: its spell, its change, its legendary effect, else its jewellery
import { icon } from './icons.js';

const KIT = new URL('../../../../iconkit/', import.meta.url);
let MAP = null, JEWEL = null;

export function loadPictures() {
  return (async () => {
    try {
      const get = p => fetch(new URL(p, KIT)).then(r => { if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); });
      const [lib, wm, items] = await Promise.all([get('data/abilities.json'), get('data/ability-maps/wyrmroad.json'), get('data/items.json')]);
      const file = new Map(lib.icons.map(i => [i.id, i.file]));
      MAP = new Map();
      for (const [k, v] of Object.entries(wm.map || {})) if (file.has(v)) MAP.set(k, new URL(file.get(v), KIT).href);
      const rec = new Map((items.items || []).map(r => [r.id, r]));
      JEWEL = new Map();
      for (const [k, v] of Object.entries(wm.jewellery || {})) { const r = rec.get(v); if (r?.file) JEWEL.set(k, new URL(r.file, KIT).href); }
    } catch (e) { console.warn('[wyrmroad] painted pictures:', e?.message || e); MAP = MAP || new Map(); JEWEL = JEWEL || new Map(); }
  })();
}

/** The painting's URL for a map id, or null (not loaded, not mapped). */
export const pictureUrl = id => (id && MAP?.get(id)) || null;

/** An <img> of the painting (rounded, no frame of its own), else the game's line icon. */
export function pic(id, { cls = '', fallback = id } = {}) {
  const u = pictureUrl(id);
  return u ? `<img class="wr-pic ${cls}" src="${u}" alt="" draggable="false" decoding="async">` : icon(fallback, cls);
}

/**
 * R10 (owner: "All the placeholder art should be improved"): the Spell / Action button's picture when it does something
 * other than the spell — "Pick up" shows the road weapon at your feet (baked from its Tabard prop: img/items/road-<id>.webp),
 * "Talk" / "Use" the person's portrait when there is one (setPortraitSource; it arrives a moment later — fillActionFace),
 * else the line icon. A = brawl.js actionOf(G, hero).
 */
let portraitOf = null;
export function setPortraitSource(fn) { portraitOf = fn; }
const ROAD = id => new URL(`../../img/items/road-${id}.webp`, import.meta.url).href;
export function actionPic(A, cls = '') {
  if (A?.kind === 'pickup' && A.prop?.pickup) return `<img class="wr-pic ${cls}" src="${ROAD(A.prop.pickup)}" alt="" draggable="false" decoding="async">`;
  return icon(A?.kind === 'pickup' ? 'weapon' : 'next', cls);
}
/** After actionPic: put the person's portrait in `box` (its first icon) when the action is a talk with someone; still(): is it still this action? */
export function fillActionFace(A, box, still = () => true, cls = '') {
  const who = A?.kind === 'use' ? A.prop?.who : null;
  if (!who || !portraitOf || !box) return;
  Promise.resolve(portraitOf({ who }, 96)).then(url => {
    if (!url || !still() || !box.isConnected) return;
    const old = box.querySelector('svg, i:not(.wr-tb-ring), img'); const img = `<img class="wr-pic wr-pic-face ${cls}" src="${url}" alt="" draggable="false">`;
    if (old) old.outerHTML = img; else box.insertAdjacentHTML('afterbegin', img);
  }).catch(() => {});
}

/** The Defend kind's picture id ('defend.block' / 'defend.dodge'). */
export const defendPic = kind => (kind === 'block' ? 'defend.block' : 'defend.dodge');

/** A trinket base's painted picture: the spell it gives, the change it makes, its legendary effect, else its jewellery. */
export function trinketPicture(b) {
  if (!b || b.slot !== 'trinket') return null;
  return pictureUrl(b.spell) || pictureUrl(b.mod?.id && 'mod.' + b.mod.id) || pictureUrl(b.effect?.id && 'effect.' + b.effect.id)
    || JEWEL?.get(b.look?.accessory?.id) || null;
}
