// Oathwild online: the wire between a browser and the world server. Small JSON frames both ways. Every frame from a
// browser is checked against CLIENT_MSGS (unknown type, unknown field, wrong type or too long → dropped and counted)
// and rate-limited per type before the hub or a world sees it. Pure: the server, the browser and the tests import it.
// Modelled on Wyrmroad's js/net/protocol.js (same codes, same buckets).
//
// Client → server
//   hello { v, token?, device?, ticket? }      → welcome { token, build, profile }
//   chars                                       → chars { list }                 (this profile's saved characters)
//   charNew { name, look, background, attributes, cls }  → chars | err
//   charDel { id }                              → chars
//   worlds                                      → worlds { list }                (public worlds + the ones I played)
//   worldNew { name, public, kind? }            → worlds (and the new code); kind 'arena' = a new arena (server/arena.js)
//   join { code, char }                         → enter { … }                    (into a world with one character)
//   leave                                       → left
//   in { q, mx, mz, ax, ay, az, dx, dy, dz, at?, b, c, h, rv? }   per 50 ms step: movement + aim + buttons + cast slot
//   act { a, … }                                every window action (loot, talk, level-up, equip, shop …): ACTS below
//   ping { at }                                 → pong { at }
// Server → client
//   s      snapshot (20 a second): units near you, projectiles, zones, your input ack
//   ev     events near you (hits, heals, deaths, casts …) — sent with the snapshot
//   me     your character record + sheet numbers (when they change)
//   wstate the world's shared state (flags, quests, shrines, found places) (when it changes)
//   win    a window to open (loot, talk, shop, trainer, stable, respec, travel, enchant, repair)
//   say    a line for the log / a toast;  err  something refused (plain words)

export const PROTOCOL = 1;
export const STEP_HZ = 20;                  // the world sim's own rate (js/rules/combat.js is tuned for 20 Hz)
export const STEP = 1 / STEP_HZ;
export const MAX_FRAME = 64 * 1024;
export const MAX_PLAYERS = 10;              // per world (owner: co-op up to 10)
export const VIEW_METRES = 95;              // units further than this from you are not sent
export const EVENT_METRES = 70;             // events further than this (and not about you) are not sent
export const EMPTY_WORLD_MS = 2 * 60000;    // a world nobody is in is saved and put away after this
export const AWAY_MS = 90000;               // a dropped player keeps their place this long
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CODE_LENGTH = 4;
export const cleanCode = s => { const c = String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH); return c.length === CODE_LENGTH && [...c].every(ch => CODE_ALPHABET.includes(ch)) ? c : null; };
export const newCode = rand => { let c = ''; for (let i = 0; i < CODE_LENGTH; i++) c += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)]; return c; };
/** A name: 1-18 visible characters, no control characters or markup, spaces collapsed. */
export const cleanName = (s, max = 18) => { const n = String(s ?? '').replace(/[\u0000-\u001f\u007f<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, max); return n.length ? n : null; };

// Input buttons (in.b bit field). Bits 4 (block) and 8 (sprint) are retired (2026-11-25: a shield blocks by itself and
// there is no run button): an older client may still set them and unpackButtons simply ignores them. Never reuse them.
export const BTN = Object.freeze({ attack: 1, power: 2, sneak: 16, dodge: 32, mount: 64, respawn: 128, interact: 256, potion: 512 });   // potion: D9 the healing draught (a press)
export const packButtons = o => Object.entries(BTN).reduce((b, [k, bit]) => b | (o[k] ? bit : 0), 0);
export const unpackButtons = b => Object.fromEntries(Object.entries(BTN).map(([k, bit]) => [k, !!(b & bit)]));

// Unit flags in a snapshot row
// (bit 4 was `blocking`, retired 2026-11-25 with the block button)
export const UF = Object.freeze({ downed: 1, mounted: 2, sneaking: 8, channel: 16, returning: 32, safe: 64, casting: 128, winded: 256, fight: 512 });   // fight: in combat (report #214: weapons drawn)   // winded: D9 stamina spent to empty

// Window actions (act.a) and the fields each may carry: [name, type, max]
const S = 'string', N = 'number', B = 'boolean', A = 'array', O = 'object';
export const ACTS = {
  'loot-open': [['id', S, 64]], 'loot-take': [['id', S, 64], ['item', S, 64], ['from', S, 64]],   // from: the body of an area-loot window the item lies in (owner report #139: without it every Take was dropped as a bad frame)
  'loot-gold': [['id', S, 64]], 'loot-all': [['id', S, 64]], 'loot-close': [['id', S, 64]],
  chest: [['id', S, 64]], use: [['id', S, 64]], dungeon: [['id', S, 96]],
  talk: [['npc', S, 64]], choose: [['npc', S, 64], ['option', S, 96], ['pick', N]],
  levelup: [['cls', S, 32], ['path', S, 32], ['spend', A, 12], ['attr', S, 4]],
  node: [['cls', S, 32], ['node', S, 48]], path: [['cls', S, 32], ['path', S, 32]], talent: [['id', S, 48]], attr: [['key', S, 4]],
  equip: [['item', S, 64], ['slot', S, 16]], unequip: [['slot', S, 16]], destroy: [['item', S, 64]],
  bar: [['slot', N], ['spell', S, 48]],
  buy: [['npc', S, 64], ['item', S, 64]], sell: [['npc', S, 64], ['item', S, 64], ['items', A, 80]], repair: [['npc', S, 64], ['item', S, 64]],
  // buy back what you sold this visit, for what you were paid; the shop window closed (the buy-back list goes) — #175
  buyback: [['npc', S, 64], ['item', S, 64]], 'shop-close': [['npc', S, 64]],
  clothes: [['npc', S, 64], ['outfit', S, 40], ['colour', S, 40]],   // O21: buy / put on clothes at the clothier
  horse: [['npc', S, 64]], respec: [['kind', S, 16]], enchant: [['item', S, 64], ['affix', S, 64]], disenchant: [['item', S, 64]],
  travel: [['shrine', S, 64]], goto: [['id', S, 64]], grave: [['id', S, 64]], home: [['shrine', S, 64]], respawn: [], train: [['npc', S, 64], ['cls', S, 32]],
  chat: [['text', S, 200]],
  emote: [['e', S, 16]],                     // js/game/emotes.js id: the server relays it to everyone as { t: 'emote', who, e }
  // Tabard display (owner F12 2026-12-03): show the helmet / the cape, the face cover (visor, mask) open — part of the look
  // everyone sees (server: char.look + char.preset; unitInfo resends the look)
  display: [['helm', B], ['cape', B], ['face', B], ['town', B]],   // town: the town clothes switch (O14b)
  // the wardrobe (P2a 2026-12-04): a hero changes their looks — face, hair, colours, body, banner and the display toggles
  // (cleanLook) — and the Tabard preset that goes with it (cleanPreset); the armour stays as equipped
  wardrobe: [['look', O], ['preset', O]],
  'notice-seen': [['key', S, 16]],   // D8: the one-time class-points message was read (classes.js seeRespecNotice)
  // the arena (server/arena.js): the bracket board, the champions' ladder, start a match / bout, wear a title
  'arena-board': [], 'arena-ladder': [], 'arena-start': [['bracket', S, 16], ['champion', S, 32]], 'arena-title': [['title', S, 40]],
  // the reward, handed in at the Arena Master (2026-11-28): open the window, take one item (from the reward `box` it
  // belongs to), take the gold of every waiting reward, take everything
  'arena-claim': [], 'arena-take': [['box', S, 64], ['item', S, 64]], 'arena-gold': [], 'arena-all': [],
};

const MSGS = {
  hello: [['v', N], ['token', S, 64], ['device', S, 64], ['ticket', S, 256]],
  chars: [], charNew: [['name', S, 40], ['look', O], ['preset', O], ['background', S, 32], ['attributes', O], ['cls', S, 32], ['body', S, 16]], charDel: [['id', S, 64]],
  worlds: [], worldNew: [['name', S, 40], ['public', B], ['kind', S, 8]], worldDel: [['code', S, 8]],
  join: [['code', S, 8], ['char', S, 64]], leave: [],
  devTp: [['x', N], ['z', N]],               // dev builds only (screenshots); the world room ignores it elsewhere
  devRegion: [['region', S, 32], ['arrive', S, 64]],   // dev builds only: go straight to another region of this world (tools/region-shots.mjs, #263)
  devGear: [['base', S, 24], ['style', S, 24], ['el', S, 12], ['slot', S, 8]],   // dev builds only: hold a styled magic weapon
  devDown: [],                              // dev builds only: fall where you stand (death / shrine checks)
  devGold: [['n', N], ['magic', N], ['loot', N], ['uniques', A, 8]],   // dev builds only: set your gold, add `magic` magic items, `loot` rolled weapon drops, the `uniques` ids (shop / trade checks, tests/ui/loot-cards.mjs)
  devXp: [['levels', N]],
  devQuest: [['id', S, 64]],
  devSpells: [['nodes', A, 8]],             // dev builds only: learn these 'class/node' spell nodes and put them first on the bar (tests/ui/storm-shots.mjs)                   // dev builds only: the experience for 1-5 more levels (level-up window checks)
  devDummy: [['n', N], ['hp', N], ['defs', A, 16], ['r', N], ['face', N], ['clear', B]],   // dev builds only: still target dummies ahead (hp: a weak one, for a corpse; defs: these monsters instead of wolves; clear: monsters near go first — tests/ui/mob-shots.mjs)
  devKnock: [['push', N], ['down', N]],       // dev builds only: throw the monsters near you (tests/ui/knock-shot.mjs)
  devTell: [['kind', S, 24], ['id', S, 32], ['seconds', N], ['r', N], ['face', N]],
  devFoe: [['id', S, 32], ['ax', A, 6], ['r', N], ['face', N], ['still', B], ['hurt', N]],   // dev builds only: an elite / shield bearer in front (tests/ui/foe-shots.mjs)   // dev builds only: a monster's special mark, stretched (tests/ui/telegraph-shots.mjs)
  devArena: [['clear', B]],                 // dev builds only: the arena match's monsters / champion fall at once (screenshots, the screen walk)
  devWeather: [['key', S, 16], ['region', S, 48], ['lock', B], ['instant', B], ['secs', N], ['release', B]],   // dev builds only: force / release the weather (js/world/weather.js)
  in: [['q', N], ['mx', N], ['mz', N], ['ax', N], ['ay', N], ['az', N], ['dx', N], ['dy', N], ['dz', N], ['at', A, 3], ['b', N], ['c', N], ['h', B], ['rv', S, 64], ['tg', S, 64]],
  act: [['a', S, 24]],                       // + the fields of that action (ACTS[a])
  ping: [['at', N]],
};

/** Parse and check one frame from a browser. → { msg } or { bad: reason }. */
export function parseFrame(text) {
  if (typeof text !== 'string' || text.length > MAX_FRAME) return { bad: 'size' };
  let m; try { m = JSON.parse(text); } catch { return { bad: 'json' }; }
  if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.t !== 'string') return { bad: 'shape' };
  const spec = MSGS[m.t];
  if (!spec) return { bad: 'type' };
  if (m.t === 'act' && !Object.hasOwn(ACTS, m.a)) return { bad: 'act' };
  const allowed = new Map((m.t === 'act' ? [...spec, ...ACTS[m.a]] : spec).map(f => [f[0], f]));
  for (const [k, v] of Object.entries(m)) {
    if (k === 't') continue;
    const f = allowed.get(k);
    if (!f) return { bad: 'field:' + k };
    if (v == null) continue;
    const [, type, max] = f;
    if (type === A) { if (!Array.isArray(v) || v.length > (max || 16)) return { bad: 'array:' + k }; continue; }
    if (type === O) { if (typeof v !== 'object' || Array.isArray(v) || JSON.stringify(v).length > 4000) return { bad: 'object:' + k }; continue; }
    if (type === N) { if (typeof v !== 'number' || !Number.isFinite(v)) return { bad: 'number:' + k }; continue; }
    if (typeof v !== type) return { bad: 'type:' + k };
    if (type === S && max && v.length > max) return { bad: 'long:' + k };
  }
  if (m.t === 'act' && !ACTS[m.a]) return { bad: 'act' };
  return { msg: m };
}

/** Per-type rate limits: tokens per second and a burst. Inputs come 20 a second (+ slack for a catch-up burst). */
const RATES = { in: [30, 60], act: [12, 30], ping: [2, 4], hello: [1, 3], chars: [2, 5], charNew: [1, 3], charDel: [1, 3], worlds: [2, 5], worldNew: [0.2, 2], worldDel: [0.5, 2], join: [1, 4], leave: [1, 3], devTp: [2, 4], devRegion: [1, 3], devGear: [4, 8], devDummy: [1, 3], devKnock: [1, 3], devTell: [2, 4], devFoe: [2, 4], devWeather: [2, 4], devArena: [2, 4], devDown: [1, 3], devGold: [1, 3], devXp: [1, 3], devSpells: [1, 3], devQuest: [4, 12] };
export function createBuckets(now = () => Date.now()) {
  const B = new Map();
  return {
    take(type) {
      const [rate, burst] = RATES[type] || [5, 10];
      const t = now();
      let b = B.get(type);
      if (!b) { b = { n: burst, at: t }; B.set(type, b); }
      b.n = Math.min(burst, b.n + (t - b.at) / 1000 * rate); b.at = t;
      if (b.n < 1) return false;
      b.n -= 1; return true;
    },
  };
}

/** A look from the creator, made safe: only the fields Tabard reads (face.js contract), bounded strings. */
const HEX = /^#[0-9a-fA-F]{6}$/, ID = /^[a-z0-9_]{1,32}$/;
export function cleanLook(look) {
  if (!look || typeof look !== 'object') return null;
  const hex = v => (typeof v === 'string' && HEX.test(v) ? v : null), id = v => (typeof v === 'string' && ID.test(v) ? v : null);
  const out = {
    body: look.body === 'female' ? 'female' : 'male',
    skin: { color: hex(look.skin?.color) || '#e7b48f' },
    hair: { id: id(look.hair?.id) || 'short', color: hex(look.hair?.color) || '#3b2618' },
    eyes: { id: id(look.eyes?.id) || 'round', color: hex(look.eyes?.color) || '#5a3a22' },
    brows: { id: id(look.brows?.id) || 'straight' },
    extras: { id: id(look.extras?.id) || 'none' },
    facialHair: { id: id(look.facialHair?.id) || 'none' },
    cloth: hex(look.cloth) || null,
  };
  // face marks as a list (Tabard O16a, preset v5): several at once, one per kind, at most three; extras.id stays the first
  const marks = [];
  for (const m of Array.isArray(look.extras?.list) ? look.extras.list : []) {
    if (!FACE_MARKS.includes(m)) continue;
    const k = MARK_KIND[m] || m, i = marks.findIndex(o => (MARK_KIND[o] || o) === k); if (i >= 0) marks.splice(i, 1); marks.push(m);
  }
  if (marks.length) { const list = marks.slice(-3); out.extras = { id: list[0], ...(list.length > 1 ? { list } : {}) }; }
  // face paint, lips, eye paint, age (Tabard O16a): kept only when chosen, so everyone sees them
  const fp = id(look.paint?.id); if (fp && FACE_PAINTS.includes(fp)) out.paint = { id: fp, color: hex(look.paint?.color) || '#2a4a8a' };
  const lc = hex(look.lips?.color); if (lc) out.lips = { color: lc };
  const ep = id(look.eyePaint?.id); if (ep && EYE_PAINTS.includes(ep)) out.eyePaint = { id: ep, color: hex(look.eyePaint?.color) || '#1d1a1f' };
  const ag = id(look.age?.id); if (ag && AGES.includes(ag)) out.age = { id: ag };
  // hair extras (Tabard O15c): kept only when one is worn
  const hx = id(look.hairExtra?.id);
  if (hx && hx !== 'none' && HAIR_EXTRAS.includes(hx)) out.hairExtra = { id: hx, color: hex(look.hairExtra?.color) || '#b8323a' };
  // the traveller's banner (avatar-3d/tabard js/banner.js short code, ≤ ~200 characters) and the pieces that show it
  if (typeof look.banner === 'string' && BANNER.test(look.banner)) out.banner = look.banner;
  if (out.banner && Array.isArray(look.bannerOn)) out.bannerOn = BANNER_ON.filter(s => look.bannerOn.includes(s));
  // display toggles (Tabard preset v3): kept only when they differ from the default (helmet + cape shown, face covered)
  for (const [k, d] of Object.entries(DISPLAY_DEFAULT)) if (typeof look[k] === 'boolean' && look[k] !== d) out[k] = look[k];
  // town clothes (O14b): the outfit, colour and hat picked in the wardrobe (Tabard town & trades ids; a page that does not
  // know an id simply shows the armour), and the "Town clothes" switch. Looks only: stats never read them.
  const town = cleanTown(look.town);
  if (town) out.town = town;
  if (town && look.townOn === true) out.townOn = true;
  return out;
}
/** A hero's town clothes { id, colour?, hat? } made safe (hat: 'own' when missing, 'none' or a head item id), or null. */
export function cleanTown(t) {
  const id = v => (typeof v === 'string' && /^[a-z0-9_]{1,40}$/.test(v) ? v : null);
  if (!t || typeof t !== 'object' || !id(t.id)) return null;
  const out = { id: t.id };
  if (id(t.colour)) out.colour = t.colour;
  if (id(t.hat) && t.hat !== 'own') out.hat = t.hat;
  return out;
}
/** Tabard's face marks, paint designs, eye paint and ages (avatar-3d/tabard preset.js MARK_IDS / MARK_KIND / PAINT_IDS /
 *  EYE_PAINT_IDS / AGE_IDS, O16a; repeated here: the server release has no avatar-3d). */
export const FACE_MARKS = ['freckles', 'freckles_nose', 'blush_soft', 'scar', 'scar_brow', 'beauty_mark', 'warpaint', 'star_mark'];
export const MARK_KIND = { freckles: 'freckles', freckles_nose: 'freckles', warpaint: 'cheekpaint', star_mark: 'cheekpaint' };
export const FACE_PAINTS = ['twin_stripes', 'dot_arc', 'eye_band', 'leaf', 'chin_lines', 'brow_sigil', 'half_mask', 'chevrons'];
export const EYE_PAINTS = ['liner', 'winged', 'shadow', 'smoky'];
export const AGES = ['lines', 'older'];
/** Tabard's hair extras (avatar-3d/tabard preset.js HAIR_EXTRA_IDS; repeated here: the server release has no avatar-3d). */
export const HAIR_EXTRAS = ['ribbon', 'beads', 'flower', 'headband', 'rings'];
/** The display defaults (avatar-3d/tabard preset.js DISPLAY_DEFAULT; repeated here: the server release has no avatar-3d). */
export const DISPLAY_DEFAULT = Object.freeze({ showHelm: true, showCape: true, faceOpen: false });
const BANNER = /^[\x21-\x7e]{1,240}$/, BANNER_ON = ['offhand', 'back', 'tabard', 'chest'];

/**
 * The saved Tabard look preset (avatar-3d/tabard/js/preset.js, format 'tabard-look') as the server keeps it beside
 * `char.look`: shape-checked and size-capped only (the server never draws it; every page normalises it with preset.js
 * when it reads it). null when it is not a preset or too big. Kept out of preset.js on purpose: the world server's
 * release does not carry avatar-3d.
 */
export const PRESET_MAX = 4000;   // = parseFrame's limit for one object field
export function cleanPreset(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p) || p.format !== 'tabard-look' || !Number.isInteger(p.v) || p.v < 1 || p.v > 99) return null;
  let s; try { s = JSON.stringify(p); } catch { return null; }
  if (s.length > PRESET_MAX) return null;
  if (p.slots && (typeof p.slots !== 'object' || Object.keys(p.slots).length > 24)) return null;
  return JSON.parse(s);
}
