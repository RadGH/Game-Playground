// WHO IS DRAWN WITH WHICH MODEL (pure: no three.js, so node tests can check every enemy, boss, speaker and gear piece).
// Since R2 (2026-12-16, owner: "get rid of old chibi system and optimize our use of tabard") every person is a Tabard
// character, every monster a fal.ai body, and the giants are built from the kits (js/render/giants.js) — nothing else.
// js/render/hd.js builds the bodies this module names.
//
//   const H = hdIndex(map, falCatalog, tabardData)        // data/hd-models.json + avatar-3d/fal catalog + Tabard items
//   hdSpecFor(H, data, e) → null (nothing mapped: the loading stand-in stays) |
//       { key, type: 'tabard', body, items, look, banner?, bannerOn?, display?, dual? }   heroes (e.cls + e.gear + e.preset), story people
//     | { key, type: 'fal', body, weapon, offhand, tint, tintK, glow, recolour?, aura?, ghost? }   enemies, bosses, a fal speaker
//     | { key, type: 'giant', giant: 'serpent' | 'undermaw' | 'roothand', mood? }           the giants behind the street
//     | { key, type: 'library', model, height, weapon, recolour? }                         R4 fodder: Model Library troops (weapon: fal ids, R6.8)
//     | { key, type: 'bat', look, span, height, colors? }                                   R5: the Fauna Kit's bat (Wingspawn, Gloomwing)
// R5.2: an entry may list `variants` (each a partial entry over the base): a foe picks one by its id, so a squad of the same
// kind is not one body repeated (render only — the sim never sees it; online both ends pick the same by id).
//   heroTabard(H, data, { cls, gear, preset, pickup }) → { body, items, look, … }   a hero: looks from the preset, gear on top
//   wornOf(data, { cls, gear, pickup }) → the parts the hero's gear shows (items.json `look`: Wyrmroad's own part ids)
//   tabardWear(H, worn) → { items, dual }                // those parts → Tabard items (data/hd-models.json `heroes`)
//   tabardFromLook(H, look) → { body, items, look }       // a whole old-style look (story people in data, old saves)
//   portraitWho(spec) → the entity hdSpecFor reads for a portrait spec ({ hero } | { who })
//   pickClip(H, name, has) → a model clip key            // has(key) says whether the model has that clip
// The catalogs are read live, so a model fixed or added in avatar-3d reaches the game as is.
import { tabardLook, normalizePreset, displayDiff, PRESET_FORMAT } from '../../../../avatar-3d/tabard/js/preset.js';
import { encodeBanner } from '../../../../avatar-3d/tabard/js/banner.js';

/** One lookup object from the three files (any of them may be null: then nothing can be drawn but stand-ins). */
export function hdIndex(map, fal, tabard) {
  const bodies = new Map((fal?.bodies || []).map(b => [b.id, b]));
  const weapons = new Map((fal?.items || []).filter(i => i.kind !== 'wear').map(i => [i.id, i]));
  const items = tabard?.items?.items || {};
  return { map: map || {}, bodies, weapons, items, ok: !!(map && (fal || tabard)) };
}

const first = (list, ok) => (list || []).find(ok) ?? null;
const SLOTS = ['armour', 'weapon', 'offhand', 'trinket'];

/**
 * The parts a hero's gear shows, by Wyrmroad's own part ids (items.json `look`; a road weapon picked up replaces the
 * hands). An armour set brings all four parts (hat, top, bottom, shoes); an off hand may be a Tabard bracers piece
 * (`bracers`) or a prop worn at the hip (`hip`: the staff keeps both hands). Nothing about the face or hair: that is
 * the hero's preset.
 */
export function wornOf(data, { cls, gear = {}, pickup = null } = {}) {
  const out = {};
  const base = it => (it && typeof it.base === 'string' ? data.items.items.find(x => x.id === it.base) : null);
  for (const slot of SLOTS) {
    const b = base(gear[slot]);
    if (!b || (cls && !b.cls.includes(cls))) continue;
    for (const [k, v] of Object.entries(b.look || {})) out[k] = { ...(out[k] || {}), ...v };
  }
  const P = pickup && data.chapters?.pickups?.[pickup.id];
  if (P) {
    // R5: the road weapon's own Tabard prop (chapters.json pickups `tabard`) — the same model lies on the road and flies
    const id = P.tabard || P.held;
    if (/targe|shield|scutcheon/.test(P.held)) out.offhand = { id, color: P.color };
    else { out.held = { id, color: P.color }; if (!/morningstar|scepter|club/.test(P.held)) out.offhand = { id: 'none' }; }
  }
  return out;
}

/**
 * Worn parts → Tabard items through the tables in hd-models.json `heroes` (one item per slot; the last listed wins).
 * Remembered per look (R4.8: it searched every Tabard item for each part, and the heroes asked every frame — 40% of a
 * phone frame's script time with 4 heroes + 16 foes).
 */
const wearMemo = new WeakMap();
export function tabardWear(H, look = {}) {
  let memo = wearMemo.get(H); if (!memo) wearMemo.set(H, memo = new Map());
  const mk = JSON.stringify(look), hit = memo.get(mk);
  if (hit) return { ...hit, items: hit.items.slice() };
  const res = tabardWearNow(H, look);
  if (memo.size > 400) memo.clear();
  memo.set(mk, res);
  return { ...res, items: res.items.slice() };
}
function tabardWearNow(H, look) {
  const T = H.map.heroes || {}, items = H.items;
  const has = id => !!items[id];
  const out = [];
  const robeIds = new Set(T.robes || []);
  // an outfit piece: the first paint in the part's list that some item of this slot is painted with
  const wear = (slot, partId, { robe = null } = {}) => {
    const paints = T.wear?.[partId]; if (!paints) return null;
    for (const p of paints) {
      const all = Object.entries(items).filter(([, it]) => it.slot === slot && it.paint === p);
      if (!all.length) continue;
      const isRobe = ([, it]) => (it.geosets || []).includes('robe');
      const pick = robe == null ? all[0] : (all.find(x => isRobe(x) === robe) || all[0]);
      return { id: pick[0], paint: p };
    }
    return null;
  };
  const top = look.top?.id, chest = top ? wear('chest', top, { robe: robeIds.has(top) }) : null;
  if (chest) {
    out.push(chest.id);
    const hands = Object.entries(items).find(([, it]) => it.slot === 'hands' && it.paint === chest.paint);
    if (hands) out.push(hands[0]);
  }
  const legs = look.bottom?.id ? wear('legs', look.bottom.id) : null;
  if (legs) out.push(legs.id);
  else if (chest) { const l = Object.entries(items).find(([, it]) => it.slot === 'legs' && it.paint === chest.paint); if (l) out.push(l[0]); }
  const feet = look.shoes?.id ? wear('feet', look.shoes.id) : null;
  if (feet) out.push(feet.id);
  const sh = top ? first(T.shoulders?.[top], has) : null;
  if (sh) out.push(sh);
  const head = look.hat?.id ? first(T.heads?.[look.hat.id], has) : null;
  if (head) out.push(head);
  const held = look.held?.id ? first(T.held?.[look.held.id], has) : null;
  if (held) out.push(held);
  const off = look.offhand?.id ? first(T.offhand?.[look.offhand.id], id => has(id) && items[id].slot === 'offhand') : null;
  if (off) out.push(off);
  const cape = look.cape?.id ? first(T.cape?.[look.cape.id], has) : null;
  if (cape) out.push(cape);
  // R3 off hands: bracers on the forearms (a Tabard piece by its own id), worn over the outfit's own
  const br = look.bracers?.id && has(look.bracers.id) && items[look.bracers.id].slot === 'bracers' ? look.bracers.id : null;
  if (br) out.push(br);
  const bySlot = new Map(); for (const id of out) bySlot.set(items[id].slot, id);
  const res = { items: [...bySlot.values()] };
  // ...or a focus / censer at the hip: a Tabard prop file (models/props/<id>.glb) hung from the hip bone (hd.js)
  if (look.hip?.id && /^[a-z0-9_-]+$/i.test(look.hip.id)) res.hip = look.hip.id;
  // a second blade in the off hand (the Duelist's knife) is its own Tabard off-hand item ('off:<id>', heroes.offhand);
  // only when none of those exists does hd.js mirror the main weapon into the left hand; the moves become two-blade ones
  if (!off && look.offhand?.id && (T.offhandBlades || []).includes(look.offhand.id)) res.dual = true;
  return res;
}

/** A hero: body, skin, face, hair, banner and display toggles from the preset; what they wear from their gear. */
export function heroTabard(H, data, { cls, gear = {}, preset = null, pickup = null } = {}) {
  const p = normalizePreset(preset && preset.format === PRESET_FORMAT ? preset : {});
  const w = tabardWear(H, wornOf(data, { cls, gear, pickup }));
  const res = { body: p.body, items: w.items, look: tabardLook(p) };
  if (w.dual) res.dual = true;
  if (w.hip) res.hip = w.hip;
  if (p.banner) { res.banner = encodeBanner(p.banner); res.bannerOn = p.bannerOn.slice(); }
  const disp = displayDiff(p);
  if (Object.keys(disp).length) res.display = disp;
  return res;
}

/** A whole old-style look (story people in data/story.json; old saves before R2): body form, worn parts, face, hair. */
export function tabardFromLook(H, look = {}) {
  const T = H.map.heroes || {};
  const body = T.body?.[look.body?.form || 'masc'] || T.body?.masc || 'male';
  const w = tabardWear(H, look);
  const res = { body, items: w.items, look: faceLook(look) };
  if (w.dual) res.dual = true;
  if (typeof look.banner === 'string' && look.banner) {
    res.banner = look.banner;
    if (typeof look.bannerOn === 'string') res.bannerOn = look.bannerOn.split(/\s+/).filter(Boolean);
  }
  const disp = {};
  for (const [k, d] of Object.entries(DISPLAY_DEFAULT)) if (typeof look[k] === 'boolean' && look[k] !== d) disp[k] = look[k];
  if (Object.keys(disp).length) res.display = disp;
  return res;
}

/** Tabard's display defaults (avatar-3d/tabard preset.js DISPLAY_DEFAULT): helmet + cape shown, face covered. */
export const DISPLAY_DEFAULT = Object.freeze({ showHelm: true, showCape: true, faceOpen: false });

/** The look fields Tabard's face and hair layers read, nothing else — so gear changes don't touch it. */
export function faceLook(look = {}) {
  const o = {};
  for (const k of ['skin', 'hair', 'eyes', 'brows', 'extras', 'facialHair', 'hairExtra', 'paint', 'lips', 'eyePaint', 'age']) if (look[k]) o[k] = { ...look[k] };
  if (!o.skin && look.body?.skin) o.skin = { color: look.body.skin };
  return o;
}

/** entry.body may list several bodies: the first that is in the catalog wins (a planned model takes over when it lands). */
export const bodyOf = (H, entry) => [].concat(entry?.body || []).find(id => H.bodies.has(id)) || null;

function falSpec(H, entry) {
  const id = bodyOf(H, entry), b = id && H.bodies.get(id); if (!b) return null;
  const wep = k => { const v = entry[k] === undefined ? b[k] : entry[k]; return v && H.weapons.has(v) ? v : null; };
  const s = { type: 'fal', body: id, weapon: wep('weapon'), offhand: wep('offhand'), tint: entry.tint || null, tintK: entry.tintK ?? 0.35, glow: entry.glow || null };
  if (entry.recolour) s.recolour = entry.recolour;     // model-library/js/recolour.js: a hue shift that keeps the painting
  if (entry.aura) s.aura = entry.aura;                 // a giant ghost's flame aura (its colour)
  if (entry.ghost) s.ghost = entry.ghost;              // see-through (0..1 drawn)
  return s;
}

/**
 * A Model Library troop (R4 fodder): the Meshy model, its height, a recolour, and (R6.8) the painted props in its hands —
 * fal weapon ids ({ right, left }; each a painted Tabard held prop, js/render/hd.js armLibrary). An id that is not a fal
 * weapon is dropped (empty hand): no code-built, untextured weapon is ever drawn (lessons rule 77).
 */
export const LIBRARY_MODELS = ['goblin_warrior', 'goblin_shaman', 'goblin_guard', 'skeleton_warrior', 'skeleton_archer', 'zombie', 'orc_warrior', 'ogre', 'bandit', 'bandit_archer', 'cultist', 'lizardfolk'];
function librarySpec(H, entry, def) {
  if (!LIBRARY_MODELS.includes(entry.library)) return null;
  const weapon = {};
  for (const side of ['right', 'left']) { const id = entry.weapon?.[side]; if (id && H.weapons.has(id)) weapon[side] = id; }
  const s = { type: 'library', model: entry.library, height: entry.height || def.height || 1.7, weapon };
  if (entry.recolour) s.recolour = entry.recolour;
  return s;
}

/**
 * R5.2: the variant a foe is drawn as — entry.variants (partial entries over the base, the base itself is variant 0), picked
 * by the foe's id (same id = same body on every screen). No id (a portrait, a preload): the base. Variants carry no
 * `variants` of their own.
 */
export function variantOf(entry, e) {
  const vs = entry?.variants;
  if (!Array.isArray(vs) || !vs.length || !Number.isFinite(e?.id)) return entry;
  const i = Math.abs(Math.trunc(e.id) * 7 + 3) % (vs.length + 1);
  if (!i) return entry;
  const { variants, ...base } = entry;
  return { ...base, ...vs[i - 1] };
}

/** The entity hdSpecFor reads for a portrait spec: { hero: { cls, gear, preset } } or { who: speaker / foe / boss id }. */
export function portraitWho(data, spec) {
  if (spec?.hero) return { side: 'hero', cls: spec.hero.cls, gear: spec.hero.gear || {}, preset: spec.hero.preset || null };
  const id = spec?.who; if (!id) return null;
  const sp = data.story?.speakers?.[id];
  if (sp?.look) return { side: 'npc', speaker: id };
  const kind = sp?.boss || sp?.foe || id;
  return data.enemies.bosses[kind] || data.enemies.foes[kind] ? { side: 'foe', kind } : null;
}

/** What to draw entity `e` with. null = nothing mapped (a stand-in stays; the hd-models test keeps that from happening). */
export function hdSpecFor(H, data, e) {
  if (!H?.ok || !e) return null;
  let spec = null;
  if (e.side === 'hero') spec = H.map.heroes ? { type: 'tabard', ...heroTabard(H, data, e) } : null;
  else if (e.side === 'npc') {
    const entry = e.speaker && H.map.speakers?.[e.speaker], sp = data.story?.speakers?.[e.speaker];
    if (entry?.tabard && sp?.look) spec = { type: 'tabard', ...tabardFromLook(H, sp.look) };
    else if (entry?.body) spec = falSpec(H, entry);
  } else {
    const def = data.enemies.foes[e.kind] || data.enemies.bosses[e.kind];
    let entry = H.map.foes?.[e.kind] || H.map.bosses?.[e.kind];
    if (!def || !entry) return null;
    entry = variantOf(entry, e);
    if (entry.giant) spec = { type: 'giant', giant: entry.giant, ...(entry.mood ? { mood: entry.mood } : {}) };
    else if (entry.tabard) spec = def.look ? { type: 'tabard', ...tabardFromLook(H, def.look) } : null;
    else if (entry.library) spec = librarySpec(H, entry, def);
    else if (entry.kit === 'bat') spec = { type: 'bat', look: entry.look ?? 0, span: entry.span || def.height * 2.2, height: def.height || 1, ...(def.look?.colors ? { colors: def.look.colors } : {}) };
    else if (entry.body) spec = falSpec(H, entry);
  }
  if (!spec) return null;
  spec.key = 'hd:' + JSON.stringify(spec);
  // the same model in another face / hair: a preview can restyle it in place instead of rebuilding (creator)
  spec.baseKey = 'hd:' + JSON.stringify({ ...spec, key: undefined, look: undefined });
  return spec;
}

/** The model clip to play for a Wyrmroad clip name: the first candidate the model has, else a sensible default. */
export function pickClip(H, name, has, { once = false } = {}) {
  const list = H.map.clips?.[name] || [name];
  for (const k of list) if (has(k)) return k;
  for (const k of once ? ['attack', 'punch', 'idle'] : ['idle']) if (has(k)) return k;
  return null;
}
