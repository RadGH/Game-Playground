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
import { starterGear, levelFor, SLOTS, baseOf, bonusCap, priceFor } from './sim/items.js';
import { normStory, progressOf } from './sim/route.js';
import { cleanFlags, cleanGot } from './sim/choices.js';
import { normalizePreset, PRESET_FORMAT } from '../../../avatar-3d/tabard/js/preset.js';
import { presetFromLook } from './render/tabard-look.js';

export const SAVE_KEY = 'wyrmroad.save.v1';
/** A second copy of every save this code writes (R3.8, lead 2026-12-16): code from before version 3 never touches this
 *  key, so a page left open from before an update — which reads a version-3 save as "no heroes" and may write that
 *  empty save back — cannot take the heroes with it. loadSaveInfo() brings this copy back when the main one lost. */
export const KEEP_KEY = 'wyrmroad.save.keep';
export const SETTINGS_KEY = 'wyrmroad.settings.v1';
/** 4 (R7, 2026-12-16): each hero's story keeps the choices with a price — story.flags { choiceId: optionId } and
 *  story.got (one-off gains already given) — a version-3 save simply has none (no step needed; a version-3 page would drop
 *  them, so this page writes version 4 and an older page goes read-only — R3.8). 3 (R3, 2026-12-16): four gear slots (armour, weapon, off hand, trinket) — an older hero's gear goes through
 *  gearStep once. 2 (R2): hero.preset is the only look; a version-1 hero's Chibi-shaped `look` is turned into a preset
 *  once (tabard-look.js presetFromLook) and dropped. Versions 1 → 2 → 3 → 4 are chained: 1, 2 and 3 saves load. */
export const SAVE_VERSION = 4;
export const BAG_SIZE = 36;

// (a `models` value from before R2 — high detail or the old models — is ignored: Tabard and fal are the only models)
// R9 (2026-12-17): Sound split into Effects (volume) and Music (musicVolume); the old on / off `music` switch is gone (an
// old "off" becomes Music 0 once). Graphics High / Medium / Low: an unknown device starts on what its graphics chip can
// take (main.js autoQuality — never High unless the chip is known to be strong, lessons rule 99), and the player's own
// pick (qualityAuto false) is never changed. fpsCap: the frame-rate limit, 30 / 60 / 0 = no limit.
export const QUALITIES = ['high', 'medium', 'low'];
export const FPS_CAPS = [30, 60, 0];
export const DEFAULT_SETTINGS = { volume: 0.8, musicVolume: 0.55, quality: null, qualityAuto: true, fpsCap: 60, shake: true, damageNumbers: true, keys: 'kbm' };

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

// ------------------------------------------------------------------------------------------------ the gear step (v2 → v3)
const OLD_PIECE = /^(.+)_(vanguard|duelist|arcanist|warden)_(head|chest|legs|feet)$/;
const RARITY_ORDER = ['common', 'fine', 'rare', 'storied', 'legendary'];
/** An old bonus line in today's stats: mana lines become spell power (mana went in round 3). */
function newLine(l) {
  if (!l || !Number.isFinite(l.v)) return null;
  if (l.stat === 'mp') return { stat: 'spell', v: Math.max(1, Math.round(l.v / 3)) };
  if (l.stat === 'mpRegen') return { stat: 'spell', v: Math.max(1, Math.round(l.v * 5)) };
  return { stat: l.stat, v: l.v };
}
/** Bonus lines merged (one per stat, added up), the biggest `most` kept (by share of what a line can be), each held
 *  to what the roller could make for this base (the online check refuses anything over). */
function mergeLines(ITEMS, b, lines, most) {
  const sum = new Map();
  for (const l of lines.map(newLine).filter(Boolean)) if (ITEMS.bonus.some(o => o.stat === l.stat)) sum.set(l.stat, (sum.get(l.stat) || 0) + l.v);
  const cap = bonusCap(ITEMS, b), maxOf = st => ITEMS.bonus.find(o => o.stat === st).max * cap;
  return [...sum].map(([stat, v]) => ({ stat, v: stat === 'regen' ? Math.round(Math.min(v, maxOf(stat)) * 10) / 10 : Math.max(1, Math.min(Math.round(v), Math.floor(maxOf(stat)))) }))
    .sort((p, q) => q.v / maxOf(q.stat) - p.v / maxOf(p.stat)).slice(0, most);
}
/** An old item kept as it is, its mana lines turned into spell power; null when its base is gone. */
function keepItem(ITEMS, it) {
  const b = okItem(it) && baseOf(ITEMS, it.base); if (!b) return null;
  const R = ITEMS.rarity.find(r => r.id === it.rarity) || ITEMS.rarity[0];
  return { ...it, rarity: R.id, bonus: mergeLines(ITEMS, b, it.bonus || [], b.legendary ? 1 : R.lines) };
}
/** The armour set an old piece belonged to (or null). */
const setOf = (ITEMS, id) => { const m = OLD_PIECE.exec(id || ''); return m ? baseOf(ITEMS, `${m[1]}_${m[2]}_armour`) : null; };
/** Four slots (R3): a hero saved with seven (head, chest, legs, feet as single pieces) and two spell slots is put into
 *  armour, weapon, off hand and trinket — armour = the set of the chest piece worn (else the newest worn piece's set),
 *  its rarity the best of the four, their bonus lines merged (the best ones the rarity holds); a chest piece in the bag
 *  becomes that set, any other old armour piece is sold at the Peddler's price; a spell the hero had slotted that is
 *  not their class's own comes back as its charm (Fine) in the bag; a Vanguard or Arcanist with an empty off hand gets
 *  the starting bracers / focus. Works on the raw saved hero (before fixHero). */
export function gearStep(data, h) {
  if (!h || typeof h !== 'object' || !data.classes.classes[h.cls]) return h;
  const I = data.items, out = { ...h, gear: {}, bag: [], shop: h.shop ? { ...h.shop } : h.shop };
  let gold = Math.max(0, Math.round(+h.gold || 0));
  const old = h.gear && typeof h.gear === 'object' ? h.gear : {};
  // the four worn armour pieces → one set
  const worn = ['chest', 'head', 'legs', 'feet'].map(s => old[s]).filter(it => okItem(it) && setOf(I, it.base));
  if (worn.length) {
    const set = (okItem(old.chest) && setOf(I, old.chest.base)) || worn.map(it => setOf(I, it.base)).sort((p, q) => q.chapter - p.chapter)[0];
    const rarity = worn.map(it => it.rarity).filter(r => RARITY_ORDER.includes(r) && r !== 'legendary').sort((p, q) => RARITY_ORDER.indexOf(q) - RARITY_ORDER.indexOf(p))[0] || 'common';
    const R = I.rarity.find(r => r.id === rarity);
    out.gear.armour = { uid: (old.chest || worn[0]).uid, base: set.id, rarity, bonus: mergeLines(I, set, worn.flatMap(it => it.bonus || []), R.lines) };
  } else if (okItem(old.armour)) out.gear.armour = keepItem(I, old.armour);
  for (const s of ['weapon', 'offhand', 'trinket']) { const k = keepItem(I, old[s]); if (k) out.gear[s] = k; }
  if (!out.gear.offhand && (h.cls === 'vanguard' || h.cls === 'arcanist')) { const st = starterGear(I, h.cls).offhand; if (st) out.gear.offhand = st; }
  // the bag: chest pieces → their set, other old pieces → gold, the rest kept (mana lines turned)
  const fold = it => {
    if (!okItem(it)) return null;
    const m = OLD_PIECE.exec(it.base), set = m && setOf(I, it.base);
    if (m && set && m[3] === 'chest') { const R = I.rarity.find(r => r.id === it.rarity) || I.rarity[0]; return { ...it, base: set.id, rarity: R.id, bonus: mergeLines(I, set, it.bonus || [], R.lines) }; }
    if (m) { gold += priceFor(set?.chapter ?? 0, it.rarity, 'head'); return null; }
    return keepItem(I, it) || it;          // an unknown base stays as it was (fixHero keeps it, the bag shows it)
  };
  out.bag = (Array.isArray(h.bag) ? h.bag : []).map(fold).filter(Boolean);
  if (out.shop && Array.isArray(h.shop.stock)) out.shop.stock = h.shop.stock.map(it => { const m = OLD_PIECE.exec(it?.base || ''); return m && m[3] !== 'chest' ? null : fold(it); }).filter(Boolean);
  // the two spell slots before round 3 → the charm of a spell that was not the class's own
  const own = data.classes.classes[h.cls].spell;
  for (const sp of Array.isArray(h.spells) ? h.spells : []) {
    const id = data.classes.renamed?.[sp] || sp;
    const charm = id !== own && I.items.find(b => b.slot === 'trinket' && b.spell === id && b.cls.includes(h.cls));
    if (charm && ![...out.bag, out.gear.trinket].some(x => x?.base === charm.id)) out.bag.push({ uid: `mig_${charm.id}_${String(h.id || '').slice(-6)}`, base: charm.id, rarity: 'fine', bonus: [] });
  }
  delete out.spells;
  out.gold = gold;
  return out;
}

/** A save version this page reads (1 … SAVE_VERSION; 3 → 4 needs no step: a version-3 story has no choices yet). */
const okVersion = v => Number.isInteger(v) && v >= 1 && v <= SAVE_VERSION;
export function upgradeSave(data, raw) {
  if (!raw || typeof raw !== 'object' || !okVersion(raw.v)) return freshSave();
  const s = { ...freshSave(), ...raw, v: SAVE_VERSION };
  // 1 → 2: the look (fixHero, below); 2 → 3: the gear (gearStep) — a version-1 save takes both
  const heroes = (Array.isArray(raw.heroes) ? raw.heroes : []).map(h => (raw.v < 3 ? gearStep(data, h) : h));
  s.heroes = heroes.map(h => fixHero(data, h)).filter(Boolean);
  s.playedAt = Number.isFinite(raw.playedAt) ? raw.playedAt : 0;
  if (!s.heroes.some(h => h.id === s.lastHero)) s.lastHero = s.heroes[0]?.id || null;
  return s;
}

export function loadSave(data) { return loadSaveInfo(data).save; }

const readRaw = key => { try { const r = JSON.parse(localStorage.getItem(key) || 'null'); return r && typeof r === 'object' ? r : null; } catch { return null; } };
const heroCount = raw => (Array.isArray(raw?.heroes) ? raw.heroes.filter(h => h && typeof h === 'object').length : 0);
/** A save from a later version of the game than this page (it must never be written over: see loadSaveInfo). */
export const isNewer = raw => !!raw && Number.isFinite(raw.v) && raw.v > SAVE_VERSION;
/**
 * Which copy to play (R3.8):
 *   - the main save is from a later version → { newer: true }: this page is out of date; it loads nothing and must
 *     write nothing (main.js shows "A newer version of Wyrmroad is out — reload the page")
 *   - the main save is missing or unreadable, has fewer heroes than the keep copy, or was played before it → the keep
 *     copy ({ restored: true } when the main one had fewer heroes: the "Restored your heroes" note)
 *   - else the main save.
 * → { save, newer, restored, from: 'main' | 'keep' | 'none' }
 */
export function chooseSave(data, main, keep) {
  if (isNewer(main) || (!main && isNewer(keep))) return { save: freshSave(), newer: true, restored: false, from: 'none' };
  const okMain = main && okVersion(main.v) && Array.isArray(main.heroes);
  const okKeep = keep && keep.v >= 3 && okVersion(keep.v) && Array.isArray(keep.heroes);   // the keep copy exists since version 3
  const useKeep = okKeep && (!okMain || heroCount(main) < heroCount(keep) || (+main.playedAt || 0) < (+keep.playedAt || 0));
  if (useKeep) return { save: upgradeSave(data, keep), newer: false, restored: heroCount(keep) > (okMain ? heroCount(main) : 0), from: 'keep' };
  if (okMain) return { save: upgradeSave(data, main), newer: false, restored: false, from: 'main' };
  return { save: freshSave(), newer: false, restored: false, from: 'none' };
}
export function loadSaveInfo(data) { return chooseSave(data, readRaw(SAVE_KEY), readRaw(KEEP_KEY)); }

/** Write the save (and its keep copy). stamp = this was play (a chapter, a purchase, a new hero): the time the "which
 *  save?" choice shows. Never writes over a save from a later version of the game (an out-of-date page stays read-only). */
export function writeSave(save, stamp = true) {
  if (isNewer(readRaw(SAVE_KEY))) return false;
  if (stamp) save.playedAt = Date.now();
  try { const s = JSON.stringify(save); localStorage.setItem(SAVE_KEY, s); localStorage.setItem(KEEP_KEY, s); return true; } catch { return false; }
}
/** The main save was replaced from outside (the account copy was loaded): make the keep copy match it, so a choice the
 *  player made on another device is not undone at the next load — unless it holds no heroes at all (an out-of-date
 *  page's empty save is never trusted over heroes: the keep copy brings them back). */
export function keepMatchesMain() {
  try { const raw = readRaw(SAVE_KEY); if (raw && !isNewer(raw) && heroCount(raw) > 0) localStorage.setItem(KEEP_KEY, localStorage.getItem(SAVE_KEY)); } catch { /* blocked */ }
}
/**
 * The account (cloud) copy may replace this device's quietly only when that loses no heroes (R3.8): an out-of-date page
 * elsewhere may have uploaded an empty save. false → the side-by-side "which save?" choice is shown instead.
 * cloud / local = { save: string } (shared/rgs-cloudsave.js values).
 */
export function acceptCloud(cloud, local) {
  let c = null, l = null; try { c = JSON.parse(cloud?.save || 'null'); } catch { c = null; } try { l = JSON.parse(local?.save || 'null'); } catch { l = null; }
  return heroCount(c) >= heroCount(l);
}

/** This device's settings. auto() → the starting graphics tier for a device that has none (main.js). */
export function loadSettings(auto = () => 'medium', store = globalThis.localStorage) {
  let s = {}; try { s = JSON.parse(store?.getItem(SETTINGS_KEY) || 'null') || {}; } catch { s = {}; }
  return fixSettings(s, auto);
}
export function fixSettings(s, auto = () => 'medium') {
  const out = { ...DEFAULT_SETTINGS, ...s };
  if (s.music === false && s.musicVolume == null) out.musicVolume = 0;          // the old Music off switch
  delete out.music; delete out.models;
  if (!QUALITIES.includes(out.quality)) { out.quality = auto(); out.qualityAuto = true; }
  if (!FPS_CAPS.includes(out.fpsCap)) out.fpsCap = 60;
  for (const k of ['volume', 'musicVolume']) out[k] = Math.max(0, Math.min(1, Number.isFinite(+out[k]) ? +out[k] : DEFAULT_SETTINGS[k]));
  return out;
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
  story.flags = cleanFlags(data, story.flags); story.got = cleanGot(data, story.got);   // R7: known choices only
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
  // (R3: every class has an off hand of its own — bracers, a focus at the hip, a strapped arm-shield — so a two-handed
  // weapon no longer empties it)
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
