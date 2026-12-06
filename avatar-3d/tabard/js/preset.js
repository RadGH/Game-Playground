// Tabard appearance preset (2026-12-01): ONE saved look a player's traveller keeps across the Tabard dressing room,
// Oathwild, Wyrmroad and later games (the farming game: farm clothes and tools). Plain JSON, no three.js, so servers
// and node tests can read it.
//
//   {
//     "format": "tabard-look", "v": 1,
//     "body": "male" | "female",                             // the Tabard body
//     "skin": "#e7b48f",
//     "face": { "eyes": "round", "eyeColor": "#5a3a22", "brows": "straight", "marks": ["freckles", "scar"], "beard": "none",
//               "paint": { "id": "twin_stripes", "color": "#2a4a8a" }, "lips": "#b5605e", "eyePaint": { "id": "liner", "color": "#1d1a1f" },
//               "age": "lines" },                         // v5: marks a list; paint, lips, eyePaint, age (each "none" / absent = none)
//     "hair": { "id": "short", "color": "#3b2618" },          // data/hair.json style id (Chibi 2.6 ids + aliases)
//     "hairExtra": { "id": "none", "color": "#b8323a" },      // v4: ribbon | beads | flower | headband | rings | none (dyeable)
//     "colors": { "primary": "#8c5a2a" },                     // cloth colours a game may tint with (primary, secondary,
//                                                             // accent); Tabard paints are fixed today, so it is kept, not drawn
//     "slots": {                                              // any slot name; Tabard knows head, shoulders, back, chest,
//       "chest": { "item": "hauberk_ironlink" },             // tabard, belt, hands, bracers, legs, feet, mainhand, offhand (+ hair)
//       "mainhand": { "item": "sword_arming", "ref": { "game": "oathwild", "id": "sword" } },
//       "tool": { "ref": { "game": "farm", "id": "hoe_iron" } }   // a slot Tabard does not draw (yet): kept as is
//     },
//     "banner": { "format": "tabard-banner", "v": 1, "field": {…}, "layers": […], "border": null } | null,   // v2 (js/banner.js)
//     "bannerOn": ["offhand", "back", "tabard", "chest"],     // v2: which pieces show the banner (shield, cape, tabard, crest)
//     "showHelm": true, "showCape": true, "faceOpen": false     // v3: display — helmet / cape shown, face cover open
//   }
// v2 (2026-12-03, banners): adds banner + bannerOn. A v1 look loads as v2 with no banner.
// v3 (2026-12-03, F12 display toggles): adds showHelm, showCape (default true) and faceOpen (default false: visors down,
// masks up). Hidden gear stays worn. A v1 / v2 look loads as v3 with everything shown and covers closed.
// v4 (2026-12-06, O15): adds hairExtra { id, color } (js/face.js FACE_OPTIONS.hairExtra) and the new beard ids (face.beard:
// short_boxed, long_full, forked, braided, chin_strap, van_dyke, handlebar, side_whiskers). Older looks load with no extra.
// v5 (2026-12-06, O16): face.marks is a LIST (up to 3, one per kind: freckles OR freckles over the nose, …); new face fields
// paint { id, color } (war paint / tattoo designs), lips (a colour or 'none'), eyePaint { id, color } (liner / shadow), age
// ('none' | 'lines' | 'older': grey at the temples and in the beard). A v4 look's single mark becomes a one-item list,
// everything new is none.
//
// A slot says what is worn as a Tabard item id (`item`), as the game's OWN item id (`ref`), or both. Each game keeps
// its own mapping from its ids to Tabard ids and hands it in when the look is drawn (resolvePreset `maps`): its own
// ref wins in that game, the Tabard item is what every other game (and the dressing room) shows. Gear that cannot be
// found (an unknown id, a game without a mapping) is drawn as a plain stand-in for that slot (SLOT_FALLBACK) and
// listed in `missing`, so a page can say so instead of leaving the slot silently empty.
//
//   migratePreset(anything, data?) → v1 preset   (v1, Oathwild's saved look, a Chibi 2.6 / Wyrmroad look, a Tabard
//                                                 { body, items, look } or { body, set }, null → a default traveller)
//   resolvePreset(preset, { data, maps, game }) → { body, look, items, missing, slots }   (createTabard's inputs)
//   presetFromTabard(actor, extra?)             → v1 preset of a live createTabard() character
//   readTraveller() / writeTraveller(p) / withLook(base, from) → the traveller the dressing room and the games share
//                                                 (localStorage 'tabard.look'); a hero's looks onto the traveller's gear
//   tabardLook(preset) / chibiLook(preset)      → the face + hair look Tabard reads / a Chibi 2.6 look
import { normalizeBanner } from './banner.js';

export const PRESET_FORMAT = 'tabard-look';
export const PRESET_VERSION = 5;
/** v5 (O16): the face marks a look may wear, several at once. Marks of the same KIND replace each other (the later one
 *  wins): freckles / freckles over the nose; war paint stripes / star mark (both cheek paint). At most MARKS_MAX. */
export const MARK_IDS = ['freckles', 'freckles_nose', 'blush_soft', 'scar', 'scar_brow', 'beauty_mark', 'warpaint', 'star_mark'];
export const MARK_KIND = { freckles: 'freckles', freckles_nose: 'freckles', warpaint: 'cheekpaint', star_mark: 'cheekpaint' };
export const MARKS_MAX = 3;
/** A clean list of marks from a list, one id, or nothing: known ids, no 'none', one per kind (later wins), ≤ MARKS_MAX. */
export function cleanMarks(x) {
  const list = (Array.isArray(x) ? x : x == null ? [] : [x]).filter(v => MARK_IDS.includes(v));
  const out = [];
  for (const v of list) {
    const k = MARK_KIND[v] || v, i = out.findIndex(o => (MARK_KIND[o] || o) === k);
    if (i >= 0) out.splice(i, 1);
    out.push(v);
  }
  return out.slice(-MARKS_MAX);
}
/** Toggle one mark on / off a list (the creators' and the dressing room's mark chips): adding drops its kind's other id. */
export function toggleMark(list, id) {
  const cur = cleanMarks(list);
  return cur.includes(id) ? cur.filter(v => v !== id) : cleanMarks([...cur, id]);
}
/** v5 (O16): war paint / tattoo designs, eye paint, ages (js/face.js draws them; FACE_OPTIONS has the names + colours). */
export const PAINT_IDS = ['none', 'twin_stripes', 'dot_arc', 'eye_band', 'leaf', 'chin_lines', 'brow_sigil', 'half_mask', 'chevrons'];
export const EYE_PAINT_IDS = ['none', 'liner', 'winged', 'shadow', 'smoky'];
export const AGE_IDS = ['none', 'lines', 'older'];
export const PAINT_COLOR = '#2a4a8a', EYE_PAINT_COLOR = '#1d1a1f';
const pick = (ids, x, dflt) => { const v = x && typeof x === 'object' ? x.id : x; return { id: ids.includes(v) ? v : 'none', color: typeof x?.color === 'string' && /^#[0-9a-f]{6}$/i.test(x.color) ? x.color.toLowerCase() : dflt }; };
/** Clean { id, color } face paint / eye paint, an age id, a lip colour ('none' = the painted lips as they are). */
export const paintOf = x => pick(PAINT_IDS, x, PAINT_COLOR);
export const eyePaintOf = x => pick(EYE_PAINT_IDS, x, EYE_PAINT_COLOR);
export const ageOf = x => { const v = x && typeof x === 'object' ? x.id : x; return AGE_IDS.includes(v) ? v : 'none'; };
export const lipsOf = x => { const v = x && typeof x === 'object' ? x.color : x; return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : 'none'; };
/** v4: the hair extras a look may wear and the colour a new one starts in (js/face.js FACE_OPTIONS.hairExtra). */
export const HAIR_EXTRA_IDS = ['none', 'ribbon', 'beads', 'flower', 'headband', 'rings'];
export const HAIR_EXTRA_COLOR = '#b8323a';
/** A clean { id, color } hair extra from anything (unknown → none). */
export function hairExtraOf(x) {
  const idv = x && typeof x === 'object' ? x.id : x;
  return { id: HAIR_EXTRA_IDS.includes(idv) ? idv : 'none', color: typeof x?.color === 'string' && /^#[0-9a-f]{6}$/i.test(x.color) ? x.color.toLowerCase() : HAIR_EXTRA_COLOR };
}
/** Display defaults (v3): helmet and cape shown, face covers closed. */
export const DISPLAY_DEFAULT = Object.freeze({ showHelm: true, showCape: true, faceOpen: false });
/** { showHelm, showCape, faceOpen } from anything that carries them (a preset, a game's look); missing = the default. */
export function displayOf(o) {
  return { showHelm: o?.showHelm !== false, showCape: o?.showCape !== false, faceOpen: o?.faceOpen === true };
}
/** Only the display fields that differ from the default (what a game keeps in its look: nothing when all are default). */
export function displayDiff(o) {
  const d = displayOf(o), out = {};
  for (const k of Object.keys(DISPLAY_DEFAULT)) if (d[k] !== DISPLAY_DEFAULT[k]) out[k] = d[k];
  return out;
}
/** Pieces that can show the look's banner (Tabard slots; 'chest' = the crest on some chest armour). */
export const BANNER_SLOTS = ['offhand', 'back', 'tabard', 'chest'];
/** Slots every game should understand (Tabard's own plus room to grow: `tool`, `neck`, `waist`, `ring`… are kept). */
export const CORE_SLOTS = ['head', 'chest', 'legs', 'feet', 'hands', 'back', 'mainhand', 'offhand'];
export const TABARD_SLOTS = ['head', 'hair', 'eyes', 'neck', 'shoulders', 'back', 'chest', 'tabard', 'belt', 'hands', 'bracers', 'legs', 'feet', 'mainhand', 'offhand'];   // eyes (glasses) + neck (scarf): farm wardrobe 2026-12-03
/** Where a game without Tabard's belt / bracers slots folds them (armour pilot 2026-12-02; Oathwild: belt shows with the
 *  chest armour, bracers with the gloves — they show, but are not slots of their own). Other games may keep them. */
export const SLOT_FOLD = { belt: 'chest', bracers: 'hands' };
/** The plain stand-in drawn when a slot's gear can't be found (null = leave the slot empty: nothing plain to show). */
export const SLOT_FALLBACK = {
  head: 'cap_trail', chest: 'tunic_wanderer', legs: 'leggings_wanderer', feet: 'shoes_wanderer', hands: 'wraps_wanderer',
  back: 'cape_wanderer', mainhand: 'staff_oak', offhand: 'shield_oakring', shoulders: null, tabard: null, hair: null, belt: null, bracers: null,
};
const DEFAULT = {
  male: { skin: '#e7b48f', face: { eyes: 'round', eyeColor: '#5a3a22', brows: 'straight', marks: [], beard: 'short_beard' }, hair: { id: 'short', color: '#3b2618' } },
  female: { skin: '#e7b48f', face: { eyes: 'almond', eyeColor: '#5a3a22', brows: 'soft', marks: [], beard: 'none' }, hair: { id: 'ponytail', color: '#5a3a22' } },
};
// the plain clothes under everything (Oathwild's rule: nobody is bare) — a brand-new preset starts in them
const UNDERWEAR = { chest: 'tunic_wanderer', legs: 'leggings_wanderer', feet: 'shoes_wanderer' };

const ID = /^[a-z0-9][a-z0-9_:.-]{0,63}$/i, HEX = /^#[0-9a-f]{6}$/i, SLOT = /^[a-z][a-z0-9_]{0,23}$/;
const id = (v, d = null) => (typeof v === 'string' && ID.test(v) ? v : d);
const hex = (v, d = null) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : d);
const bodyOf = v => {
  const b = typeof v === 'string' ? v : v && typeof v === 'object' ? (v.form || v.sex || v.id) : null;
  return b === 'female' || b === 'fem' || b === 'f' ? 'female' : 'male';
};

/** A clean v1 preset (fills defaults, drops anything malformed, keeps unknown slots and refs). */
export function normalizePreset(p = {}) {
  const body = bodyOf(p.body), D = DEFAULT[body], f = p.face || {};
  const out = {
    format: PRESET_FORMAT, v: PRESET_VERSION, body,
    skin: hex(p.skin, D.skin),
    face: { eyes: id(f.eyes, D.face.eyes), eyeColor: hex(f.eyeColor, D.face.eyeColor), brows: id(f.brows, D.face.brows),
      marks: cleanMarks(f.marks), beard: id(f.beard, body === 'female' ? 'none' : D.face.beard),
      paint: paintOf(f.paint), lips: lipsOf(f.lips), eyePaint: eyePaintOf(f.eyePaint), age: ageOf(f.age) },
    hair: p.hair === null ? null : { id: id(p.hair?.id, D.hair.id), color: hex(p.hair?.color, D.hair.color) },
    hairExtra: hairExtraOf(p.hairExtra),
    colors: {},
    slots: {},
    banner: normalizeBanner(p.banner ?? null),
    bannerOn: Array.isArray(p.bannerOn) ? BANNER_SLOTS.filter(s => p.bannerOn.includes(s)) : BANNER_SLOTS.slice(),
    ...displayOf(p),
  };
  if (typeof p.name === 'string' && p.name.trim()) out.name = p.name.trim().slice(0, 40);
  for (const k of ['primary', 'secondary', 'accent']) { const c = hex(p.colors?.[k]); if (c) out.colors[k] = c; }
  for (const [slot, e0] of Object.entries(p.slots || {})) {
    if (!SLOT.test(slot)) continue;
    const e = typeof e0 === 'string' ? { item: e0 } : e0;
    if (!e || typeof e !== 'object') continue;
    const s = {};
    if (id(e.item)) s.item = e.item;
    if (e.ref && id(e.ref.game) && id(String(e.ref.id ?? ''))) s.ref = { game: e.ref.game, id: String(e.ref.id) };
    if (hex(e.color)) s.color = hex(e.color);
    if (s.item || s.ref) out.slots[slot] = s;
  }
  return out;
}

/** Any saved look this project has used → a v1 preset. `data` (Tabard's loadTabardData() or { items: items.json })
 *  lets a plain item list or an outfit set be sorted into slots. */
export function migratePreset(raw, data = null) {
  if (raw == null) return normalizePreset({ slots: UNDERWEAR });
  if (typeof raw === 'string') { try { return migratePreset(JSON.parse(raw), data); } catch { return migratePreset(null); } }
  if (typeof raw !== 'object') return migratePreset(null);
  if (raw.format === PRESET_FORMAT) {
    if ((raw.v | 0) > PRESET_VERSION) return { ...normalizePreset(raw), newer: raw.v };   // a newer game saved it: read what we know
    return normalizePreset(raw);                                                        // v1 → v2: no banner yet (normalizePreset fills it)
  }
  const items = data?.items?.items || data?.items || null;
  const slotOf = x => (items && items[x] ? items[x].slot : null);
  // 1. Tabard's own inputs: { body, items: [...] | { slot: id }, look } or { body, set }
  const slots = {};
  const list = Array.isArray(raw.items) ? raw.items : raw.items && typeof raw.items === 'object' ? Object.entries(raw.items) : null;
  if (list) for (const x of list) { if (Array.isArray(x)) slots[x[0]] = { item: x[1] }; else { const s = slotOf(x); if (s) slots[s] = { item: x }; } }
  if (raw.set && data?.items?.sets?.[raw.set]) for (const x of data.items.sets[raw.set].items) { const s = slotOf(x); if (s) slots[s] = { item: x }; }
  if (raw.worn && typeof raw.worn === 'object') for (const [s, x] of Object.entries(raw.worn)) if (x) slots[s] = { item: x };
  // 2. the face + hair: a Tabard / Oathwild look ({ skin:{color}, hair, eyes, brows, extras, facialHair, cloth }) or a
  //    Chibi 2.6 look (Wyrmroad: body:{form, skin}, the same face fields, worn parts top/bottom/shoes/hat/held/…)
  const L = raw.look && typeof raw.look === 'object' ? raw.look : raw;
  const body = bodyOf(raw.body ?? L.body);
  const p = {
    body,
    skin: L.skin?.color || (typeof L.skin === 'string' ? L.skin : null) || L.body?.skin,
    face: { eyes: L.eyes?.id, eyeColor: L.eyes?.color, brows: L.brows?.id, marks: Array.isArray(L.extras?.list) ? L.extras.list : L.extras?.id, beard: L.facialHair?.id,
      paint: L.paint, lips: L.lips?.color ?? L.lips, eyePaint: L.eyePaint, age: L.age },   // v5 face fields (O16)
    hair: L.hair === null ? null : L.hair ? { id: L.hair.id === 'none' ? 'bald' : L.hair.id, color: L.hair.color } : undefined,
    hairExtra: L.hairExtra ?? raw.hairExtra,
    colors: { primary: L.cloth || raw.colour || L.top?.color, secondary: L.bottom?.color, accent: L.top?.color2 },
    slots,
    banner: raw.banner ?? L.banner ?? null,
    ...displayOf({ ...L, ...raw }),   // a game look may carry the display toggles (Oathwild / Wyrmroad looks)
  };
  // Chibi 2.6 worn parts become refs in the 'chibi26' namespace (Wyrmroad's hd-models.json maps them to Tabard)
  const CHIBI = { hat: 'head', top: 'chest', bottom: 'legs', shoes: 'feet', cape: 'back', held: 'mainhand', offhand: 'offhand' };
  for (const [part, slot] of Object.entries(CHIBI)) {
    const pid = L[part]?.id; if (!pid || pid === 'none' || slots[slot]) continue;
    slots[slot] = { ref: { game: 'chibi26', id: pid }, ...(L[part].color ? { color: L[part].color } : {}) };
  }
  if (!Object.keys(slots).length && !list && !raw.set && !raw.worn) Object.assign(slots, Object.fromEntries(Object.entries(UNDERWEAR).map(([s, x]) => [s, { item: x }])));
  return normalizePreset(p);
}

/** Turn a game's mapping into lookup(slot, id) → Tabard id | null. A mapping is a function (slot, id, preset), a
 *  per-slot table { slot: { gameId: tabardId | [ids…] } }, or one flat table { gameId: tabardId | [ids…] }. */
function lookupOf(map, has) {
  if (!map) return () => null;
  const pick = v => [].concat(v ?? []).find(x => typeof x === 'string' && has(x)) ?? null;
  if (typeof map === 'function') return (slot, gid, p) => pick(map(slot, gid, p));
  return (slot, gid) => pick(map[slot] && typeof map[slot] === 'object' && !Array.isArray(map[slot]) ? map[slot][gid] : undefined) ?? pick(map[gid]);
}

/**
 * What to draw: createTabard({ body, items, look }) inputs plus a report.
 *   data  Tabard data (loadTabardData() or { items: items.json }) — which item ids exist and their slots
 *   maps  { [game]: mapping } — each game's own mapping (see lookupOf); 'tabard' refs need none
 *   game  this game's name: its own refs are tried first
 * Returns { body, look, items: [Tabard ids], slots: { slot: id }, missing: [{ slot, wanted, standIn }], kept: [slot], banner, bannerOn,
 *   showHelm, showCape, faceOpen } (the last three go to createTabard as they are).
 */
export function resolvePreset(preset, { data = null, maps = {}, game = null } = {}) {
  const p = preset?.format === PRESET_FORMAT && preset.v === PRESET_VERSION ? preset : migratePreset(preset, data);
  const items = data?.items?.items || data?.items || {};
  const has = x => !!items[x];
  const lookups = Object.fromEntries(Object.entries(maps || {}).map(([g, m]) => [g, lookupOf(m, has)]));
  const out = {}, missing = [], kept = [];
  for (const [slot, e] of Object.entries(p.slots)) {
    const known = TABARD_SLOTS.includes(slot);
    let pick = null;
    const viaRef = () => (e.ref ? (e.ref.game === 'tabard' ? (has(e.ref.id) ? e.ref.id : null) : lookups[e.ref.game]?.(slot, e.ref.id, p) ?? null) : null);
    if (e.ref && e.ref.game === game) pick = viaRef();        // this game's own id first
    if (!pick && e.item && has(e.item)) pick = e.item;
    if (!pick) pick = viaRef();
    if (pick && items[pick].slot !== slot) pick = known ? null : pick;
    if (!known && !pick) { kept.push(slot); continue; }      // a slot Tabard does not draw: kept in the preset, not drawn
    if (!pick) {
      const standIn = SLOT_FALLBACK[slot] && has(SLOT_FALLBACK[slot]) ? SLOT_FALLBACK[slot] : null;
      missing.push({ slot, wanted: e.item || (e.ref ? `${e.ref.game}:${e.ref.id}` : null), standIn });
      pick = standIn;
    }
    if (pick) out[items[pick]?.slot || slot] = pick;
  }
  return { body: p.body, look: tabardLook(p), items: Object.values(out), slots: out, missing, kept, banner: p.banner, bannerOn: p.bannerOn, ...displayOf(p) };
}

/** The look Tabard's face + hair layers read (js/face.js, js/hair.js; the Chibi 2.6 face field names). */
export function tabardLook(preset) {
  const p = preset?.format === PRESET_FORMAT ? preset : migratePreset(preset);
  return {
    skin: { color: p.skin },
    hair: p.hair ? { id: p.hair.id, color: p.hair.color } : { id: 'bald', color: DEFAULT[p.body].hair.color },
    eyes: { id: p.face.eyes, color: p.face.eyeColor }, brows: { id: p.face.brows }, facialHair: { id: p.face.beard },
    // v5: the marks as a list (extras.id = the first, for readers that know one)
    extras: { id: p.face.marks[0] || 'none', ...(p.face.marks.length > 1 ? { list: p.face.marks.slice() } : {}) },
    ...(p.hairExtra && p.hairExtra.id !== 'none' ? { hairExtra: hairExtraOf(p.hairExtra) } : {}),   // v4: only when worn
    // v5 (O16): each only when chosen, so an older look keeps the same face picture key
    ...(p.face.paint.id !== 'none' ? { paint: { ...p.face.paint } } : {}),
    ...(p.face.lips !== 'none' ? { lips: { color: p.face.lips } } : {}),
    ...(p.face.eyePaint.id !== 'none' ? { eyePaint: { ...p.face.eyePaint } } : {}),
    ...(p.face.age !== 'none' ? { age: { id: p.face.age } } : {}),
  };
}

/** A Chibi 2.6 look (Wyrmroad, the 2D creators): body form + skin, the face fields; worn parts from 'chibi26' refs. */
export function chibiLook(preset, base = {}) {
  const p = preset?.format === PRESET_FORMAT ? preset : migratePreset(preset);
  const L = { ...base, ...tabardLook(p), body: { ...(base.body || {}), form: p.body === 'female' ? 'fem' : 'masc', skin: p.skin } };
  const CHIBI = { head: 'hat', chest: 'top', legs: 'bottom', feet: 'shoes', back: 'cape', mainhand: 'held', offhand: 'offhand' };
  for (const [slot, part] of Object.entries(CHIBI)) {
    const e = p.slots[slot];
    if (e?.ref?.game === 'chibi26') L[part] = { ...(base[part] || {}), id: e.ref.id, ...(e.color ? { color: e.color } : {}) };
  }
  return L;
}

/** A v1 preset of a live createTabard() character (its body, what it wears, its look). `extra` adds refs / colours /
 *  a name: { name, colors, refs: { slot: { game, id } } }. */
export function presetFromTabard(actor, extra = {}) {
  const p = migratePreset({ body: actor.body, worn: actor.worn, look: actor.look || null, banner: actor.banner ?? null, ...displayOf(actor.display) });
  if (actor.bannerOn) p.bannerOn = actor.bannerOn;
  if (!actor.look) { const d = normalizePreset({ body: actor.body }); p.skin = d.skin; p.face = d.face; p.hair = d.hair; }
  for (const [slot, ref] of Object.entries(extra.refs || {})) p.slots[slot] = { ...(p.slots[slot] || {}), ref };
  return normalizePreset({ ...p, name: extra.name ?? p.name, colors: { ...p.colors, ...(extra.colors || {}) }, ...(extra.banner !== undefined ? { banner: extra.banner } : {}) });
}

/** Same preset, as the string a game stores (stable key order, so two saves of one look compare equal). */
export function presetJSON(preset) { return JSON.stringify(normalizePreset(preset)); }

// ---- the shared traveller (2026-12-03): one look the player carries between the dressing room and the games.
// Every page on the same site reads the same browser key, so a look made in the dressing room shows up in Oathwild's and
// Wyrmroad's creators ("Use my traveller") and a hero made in a game hands its face, hair and banner back. Each game
// still keeps its own copy per hero (its own save); this key is only the hand-over between them.
export const TRAVELLER_KEY = 'tabard.look';
/** The saved traveller (a clean preset) or null: nothing saved, a private window, or a broken value. */
export function readTraveller(data = null, store = globalThis.localStorage) {
  let raw = null; try { raw = store?.getItem(TRAVELLER_KEY) ?? null; } catch { return null; }
  if (!raw) return null;
  let j = null; try { j = JSON.parse(raw); } catch { return null; }
  return j && typeof j === 'object' && j.format === PRESET_FORMAT ? migratePreset(j, data) : null;
}
/** Keep a preset as the traveller (false when the browser will not store it). */
export function writeTraveller(preset, store = globalThis.localStorage) {
  try { if (!store) return false; store.setItem(TRAVELLER_KEY, presetJSON(preset)); return true; } catch { return false; }
}
/** `base` (its gear) wearing `from`'s looks: body, skin, face, hair, colours, banner, display toggles and name. A game hands a new hero
 *  back to the traveller this way, so the dressing room keeps its outfit and only the looks change. */
export function withLook(base, from) {
  const b = normalizePreset(base || migratePreset(null)), f = normalizePreset(from);
  return normalizePreset({ ...b, body: f.body, skin: f.skin, face: f.face, hair: f.hair, hairExtra: f.hairExtra, colors: { ...b.colors, ...f.colors },
    banner: f.banner, bannerOn: f.bannerOn, ...displayOf(f), ...(f.name ? { name: f.name } : {}) });
}
