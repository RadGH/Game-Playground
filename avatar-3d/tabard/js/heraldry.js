// Heraldry for games (banners round, 2026-12-03) — the small API Oathwild (and any game with Tabard characters) calls.
// See README "Banners → Oathwild". Nothing here touches a game's own files.
//
//   import { equipBanner, factionSoldier, loadFactions, generateBanner } from '../../avatar-3d/tabard/js/heraldry.js';
//   const t = await createTabard({ body, items, look, banner: preset.banner, bannerOn: preset.bannerOn });   // a player
//   equipBanner(t, 'Redmarch Company');                     // later: a banner object, its short code, or a faction name/id
//   const s = await factionSoldier('redmarch', 'highmoor'); // a soldier of a faction in an armour set
//   const npc = await createTabard({ body: 'male', items: s.items, banner: s.banner });
export { normalizeBanner, encodeBanner, decodeBanner, generateBanner, paintBanner, BANNER_AI, BANNER_SHAPES } from './banner.js';
import { normalizeBanner, generateBanner } from './banner.js';

let FACTIONS = null;
/** data/factions.json: { factions: { id: { name, motto, about, colors, banner, cape, tabard } }, soldierSets }. */
export function loadFactions() {
  if (!FACTIONS) FACTIONS = fetch(new URL('../data/factions.json', import.meta.url)).then(r => r.json());
  return FACTIONS;
}

/** A banner from anything a game may hold: a banner object, a short code, a faction id or name, or any words (generated). */
export async function resolveBanner(x) {
  if (x == null || x === '') return null;
  const b = normalizeBanner(x); if (b && typeof x === 'object') return b;
  if (typeof x === 'string') {
    const F = await loadFactions(), key = x.trim().toLowerCase();
    const f = F.factions[key] || Object.values(F.factions).find(v => v.name.toLowerCase() === key);
    if (f) return normalizeBanner(f.banner);
    if (b) return b;                                    // a short code
    return generateBanner(x);                           // any words: the same words always give the same banner
  }
  return null;
}

/** Put a banner on a live createTabard() character (shield, cape, tabard, chest crest). `slots` = where it shows. */
export async function equipBanner(actor, banner, slots) {
  const b = await resolveBanner(banner);
  actor.setBanner(b, slots);
  return b;
}

/** A faction soldier: the armour set's pieces + the set's shield (factions.json soldierSets) + the faction's cape and
 *  tabard, and its banner. `data` = loadTabardData() (optional: only used to drop pieces the set's slot list replaces). */
export async function factionSoldier(factionId, setId, data = null) {
  const F = await loadFactions(), f = F.factions[factionId]; if (!f) throw new Error(`no faction ${factionId}`);
  const D = data || await import('./tabard.js').then(m => m.loadTabardData());
  const set = D.items.sets[setId]; if (!set) throw new Error(`no armour set ${setId}`);
  const kit = F.soldierSets[setId] || {};
  const items = set.items.filter(id => !['offhand', 'back', 'tabard'].includes(D.items.items[id]?.slot));
  for (const id of [kit.shield, f.cape, f.tabard]) if (id && D.items.items[id]) items.push(id);
  return { items, banner: normalizeBanner(f.banner), colors: f.colors, name: f.name };
}
