// Wyrmroad's save on this device (docs/ARCH.md "Save"): every hero with their gear, bag, gold, level, story, play
// time and their look: the Tabard appearance preset (hero.preset — body, skin, face, hair, banner, display toggles;
// avatar-3d/tabard/js/preset.js), the only look a hero has since R2 (2026-12-16). The
// localStorage key is `wyrmroad.save.v1`, wrapped so a blocked store never breaks the game; the account copy
// (shared/rgs-cloudsave.js) carries the same key and describeSaves() tells the "which save?" choice what each side holds.
// Settings live per device in their own key (they never travel to another device).
//
//   const save = loadSave(data);   writeSave(save);               // stamp: playedAt = this was play (never "now" for reads)
//   const h = newHero(data, { name, cls, preset });  save.heroes.push(h);   // preset: the Tabard look (null: a default traveller)
//   applyEvents(save, data, heroOfPid, events) → [{ kind: 'bagFull', item, gold } …]   (loot / gold / xp / levelUp)
//   chapterCleared(data, h, chapterId, secs) → { finale } when this win ended the hero's road (an ending found)
//   heroStory(data, h) → { route, reached, act, choices, finale, endings }   where the hero is on their road
// A hero's story (Acts I–III, js/sim/route.js): { reached, done: [ids], ending (= the Act I choice, kept for old
// readers), choices: { act1, act2 }, finale (the ending of the road walked last), endings: [every ending found] }.
// `reached` is the index on THE HERO'S OWN ROAD (routeFor), always worked out again from done + choices.
import { starterGear, levelFor, SLOTS } from './sim/items.js';
import { normStory, progressOf } from './sim/route.js';
import { normalizePreset, PRESET_FORMAT } from '../../../avatar-3d/tabard/js/preset.js';
import { presetFromLook } from './render/tabard-look.js';

export const SAVE_KEY = 'wyrmroad.save.v1';
export const SETTINGS_KEY = 'wyrmroad.settings.v1';
/** 2 (R2, 2026-12-16): hero.preset is the only look; an old hero's Chibi-shaped `look` is turned into a preset once
 *  (tabard-look.js presetFromLook) and dropped. R3 adds its gear step to the same version. Version 1 saves load. */
export const SAVE_VERSION = 2;
export const BAG_SIZE = 36;

// (a `models` value from before R2 — high detail or the old models — is ignored: Tabard and fal are the only models)
export const DEFAULT_SETTINGS = { volume: 0.8, quality: 'high', shake: true, damageNumbers: true, music: true, keys: 'kbm' };

export function freshSave() { return { v: SAVE_VERSION, playedAt: 0, heroes: [], lastHero: null }; }

let uidN = 0;
const uid = () => `h${Date.now().toString(36)}${(++uidN).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

/** A brand-new hero: level 1, the class's starter kit (the class's one spell comes with the class — round 3). */
export function newHero(data, { name, cls, preset = null }) {
  const C = data.classes.classes[cls];
  const nm = String(name || C.name).slice(0, 16);
  return {
    id: uid(), name: nm, cls, preset: heroPreset({ name: nm, preset }), level: 1, xp: 0, gold: 0,
    gear: starterGear(data.items, cls), bag: [],
    story: normStory({}), playTime: 0, best: {}, shop: { turn: 0, stock: [] }, created: Date.now(),
  };
}

/** Make any stored hero whole (old or hand-edited saves never crash a screen). */
export function fixHero(data, h) {
  const C = data.classes.classes[h?.cls];
  if (!C) return null;
  const out = {
    id: h.id || uid(), name: String(h.name || C.name).slice(0, 16), cls: h.cls,
    level: 1, xp: Math.max(0, +h.xp || 0), gold: Math.max(0, Math.round(+h.gold || 0)),
    gear: {}, bag: Array.isArray(h.bag) ? h.bag.filter(okItem) : [],
    story: storyOf(data, h.story),
    playTime: Math.max(0, +h.playTime || 0), best: h.best && typeof h.best === 'object' ? { ...h.best } : {},
    shop: { turn: +h.shop?.turn || 0, stock: Array.isArray(h.shop?.stock) ? h.shop.stock.filter(okItem) : [] }, created: +h.created || 0,
  };
  out.level = Math.max(levelFor(data.classes, out.xp), Math.min(data.classes.levels.length, +h.level || 1));
  for (const s of SLOTS) if (okItem(h.gear?.[s])) out.gear[s] = h.gear[s];
  // the look (R2): the saved Tabard preset; a hero from before 2026-12-03 has only its old Chibi-shaped `look`, turned
  // into a preset here once (face, hair, skin, body form, banner, display toggles); the old look is not kept
  out.preset = heroPreset({ name: out.name, look: oldLook(h.look), preset: h.preset });
  // the two spell slots before round 3 (one spell per class now): kept as saved for the gear round, which gives a hero
  // the trinket of a spell they had slotted
  if (Array.isArray(h.spells)) out.spells = h.spells.filter(s => typeof s === 'string' && data.classes.spells[data.classes.renamed?.[s] || s]).map(s => data.classes.renamed?.[s] || s).slice(0, 2);
  return out;
}
/** A hero's Tabard look preset (avatar-3d/tabard/js/preset.js): the saved one, else one made from an old save's look
 *  (save version 1), else a default traveller. */
export function heroPreset({ name = null, look = null, preset = null } = {}) {
  const p = preset && typeof preset === 'object' && preset.format === PRESET_FORMAT ? normalizePreset(preset) : presetFromLook(null, look || {});
  if (name) p.name = String(name).slice(0, 40);
  return p;
}
/** An old save's look made whole for the one conversion (skin kept only in skin.color before 2026-11-20's fix). */
function oldLook(L) {
  if (!L || typeof L !== 'object') return {};
  const o = { ...L };
  if (o.skin?.color && !o.body?.skin) o.body = { ...(o.body || {}), skin: o.skin.color };
  return o;
}
const okItem = it => !!it && typeof it === 'object' && typeof it.base === 'string' && typeof it.uid === 'string';

export function upgradeSave(data, raw) {
  if (!raw || typeof raw !== 'object' || !(raw.v === 1 || raw.v === SAVE_VERSION)) return freshSave();
  const s = { ...freshSave(), ...raw, v: SAVE_VERSION };
  s.heroes = (Array.isArray(raw.heroes) ? raw.heroes : []).map(h => fixHero(data, h)).filter(Boolean);
  s.playedAt = Number.isFinite(raw.playedAt) ? raw.playedAt : 0;
  if (!s.heroes.some(h => h.id === s.lastHero)) s.lastHero = s.heroes[0]?.id || null;
  return s;
}

export function loadSave(data) {
  try { const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (raw) return upgradeSave(data, raw); } catch { /* blocked or broken */ }
  return freshSave();
}

/** Write the save. stamp = this was play (a chapter, a purchase, a new hero): the time the "which save?" choice shows. */
export function writeSave(save, stamp = true) {
  if (stamp) save.playedAt = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); return true; } catch { return false; }
}

export function loadSettings() {
  try { return { ...DEFAULT_SETTINGS, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null') || {}) }; } catch { return { ...DEFAULT_SETTINGS }; }
}
export function writeSettings(s) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* blocked */ } }

/**
 * Fold one batch of fight events into the save. heroOf(pid) → the saved hero that pid plays (null for bots and quick
 * heroes that are not kept). Returns notes for the HUD (a full bag sells the find on the spot).
 */
export function applyEvents(save, data, heroOf, events, { salvage = () => 1 } = {}) {
  const notes = [];
  for (const e of events) {
    const h = e.pid != null ? heroOf(e.pid) : null;
    if (!h) continue;
    if (e.type === 'loot' && e.item) {
      if (h.bag.length >= BAG_SIZE) { const g = salvage(e.item); h.gold += g; notes.push({ kind: 'bagFull', pid: e.pid, item: e.item, gold: g }); }
      else h.bag.push(e.item);
    } else if (e.type === 'gold') h.gold += Math.max(0, Math.round(e.amount || 0));
    else if (e.type === 'xp') { h.xp += Math.max(0, Math.round(e.amount || 0)); h.level = Math.max(h.level, levelFor(data.classes, h.xp)); }
    else if (e.type === 'levelUp') h.level = Math.max(h.level, e.level || 1);
  }
  return notes;
}

/** A chapter was won: mark it done, open the next place, keep the best time. */
/** A saved story made whole: old saves (`ending` was the Act I choice) read as choices.act1; reached from the road. */
function storyOf(data, st) {
  const story = normStory(st || {});
  const known = new Set(data.chapters.chapters.map(c => c.id));
  story.done = story.done.filter(id => known.has(id));
  const ends = new Set(Object.keys(data.acts?.endings || {}));
  story.endings = story.endings.filter(e => ends.has(e));
  if (story.finale && !ends.has(story.finale)) story.finale = null;
  story.reached = progressOf(data, story).reached;
  return story;
}
export const heroStory = (data, h) => ({ ...progressOf(data, h.story), endings: h.story.endings || [], finale: h.story.finale || null });

/**
 * A won chapter goes into the hero's story. Playing a chapter of another road (a friend's road in co-op, the host's
 * online) puts the hero on that road for this run: their choices become that road's (game-standards: say what you
 * chose — the results screen does). The last chapter of an Act III road records its ending.
 */
export function chapterCleared(data, h, chapterId, secs) {
  const ch = data.chapters.chapters.find(c => c.id === chapterId); if (!ch) return {};
  h.story = normStory(h.story);
  if (!h.story.done.includes(ch.id)) h.story.done.push(ch.id);
  const [p1, p2] = String(ch.path || '').split('.');
  if (p1 && h.story.choices.act1 !== p1) { h.story.choices.act1 = p1; h.story.ending = p1; delete h.story.choices.act2; }
  if (p2) h.story.choices.act2 = p2;
  let finale = null;
  if (ch.ending) { finale = ch.ending; h.story.finale = finale; if (!h.story.endings.includes(finale)) h.story.endings.push(finale); }
  h.story.reached = progressOf(data, h.story).reached;
  if (secs > 0 && (!h.best[ch.id] || secs < h.best[ch.id])) h.best[ch.id] = Math.round(secs);
  return { finale };
}

/** Equip an item from the bag into its slot (the old one goes back in the bag). Returns false if it can't go there. */
export function equip(data, h, uidOf, slot = null) {
  const i = h.bag.findIndex(it => it.uid === uidOf); if (i < 0) return false;
  const it = h.bag[i], b = data.items.items.find(x => x.id === it.base);
  if (!b || !b.cls.includes(h.cls)) return false;
  const to = slot || b.slot;
  if (to !== b.slot) return false;
  h.bag.splice(i, 1);
  if (h.gear[to]) h.bag.push(h.gear[to]);
  h.gear[to] = it;
  // a two-handed weapon empties the off hand
  if (to === 'weapon' && b.hand === 'two' && h.gear.offhand) { h.bag.push(h.gear.offhand); delete h.gear.offhand; }
  if (to === 'offhand' && h.gear.weapon) {
    const wb = data.items.items.find(x => x.id === h.gear.weapon.base);
    if (wb?.hand === 'two') { h.bag.push(h.gear.weapon); delete h.gear.weapon; }
  }
  return true;
}
export function unequip(h, slot) {
  if (!h.gear[slot] || h.bag.length >= BAG_SIZE) return false;
  h.bag.push(h.gear[slot]); delete h.gear[slot]; return true;
}
/** Co-op trading (#111): move one item from a hero's bag — or, with `slot`, take it off and hand it over in one go —
 *  into another hero's bag. Refused when the other bag is full or it is the same hero. Returns the item or null. */
export function giveItem(from, to, { uid = null, slot = null } = {}) {
  if (!from || !to || from === to || from.id === to.id || to.bag.length >= BAG_SIZE) return null;
  let it = null;
  if (slot) { it = from.gear[slot]; if (!it) return null; delete from.gear[slot]; }
  else { const i = from.bag.findIndex(x => x.uid === uid); if (i < 0) return null; it = from.bag.splice(i, 1)[0]; }
  to.bag.push(it);
  return it;
}

/** What a set of saves holds, for the "which save to keep?" choice (shared/rgs-cloudsave.js describe hook). */
export function describeSaves(values, data = null) {
  let s = null; try { s = JSON.parse(values?.save || 'null'); } catch { s = null; }
  if (!s || typeof s !== 'object' || !Array.isArray(s.heroes)) return { playedAt: 0, lines: ['No heroes saved'] };
  const n = v => Math.round(+v || 0).toLocaleString('en-US');
  const CLS = { vanguard: 'Vanguard', duelist: 'Duelist', arcanist: 'Arcanist', warden: 'Warden' };
  const chName = st => { try { const p = data && progressOf(data, st || {}); const c = p && data.chapters.chapters.find(x => x.id === p.route[p.reached]); if (c) return c.name; } catch { /* old or broken story */ } return `chapter ${n((st?.reached || 0) + 1)}`; };
  const heroes = s.heroes.filter(h => h && CLS[h.cls]);
  if (!heroes.length) return { playedAt: Number.isFinite(s.playedAt) ? s.playedAt : 0, lines: ['No heroes saved'] };
  const sorted = [...heroes].sort((a, b) => (b.level || 1) - (a.level || 1));
  const lines = sorted.slice(0, 3).map(h => `${String(h.name || 'Hero').slice(0, 16)}: level ${n(h.level || 1)} ${CLS[h.cls]}, at ${chName(h.story)}, ${n(h.gold)} gold`);
  if (sorted.length > 3) lines.push(`and ${n(sorted.length - 3)} more ${sorted.length - 3 === 1 ? 'hero' : 'heroes'}`);
  const mins = heroes.reduce((a, h) => a + (+h.playTime || 0), 0) / 60;
  const done = heroes.reduce((a, h) => a + (h.story?.done?.length || 0), 0);
  lines.push(`${n(done)} chapters cleared, ${mins >= 90 ? `${n(mins / 60)} h` : `${n(mins)} min`} played`);
  return { playedAt: Number.isFinite(s.playedAt) ? s.playedAt : 0, lines };
}
