// Deepmark online (round D6): the wire between a page and the co-op room server. Small JSON frames both ways; every frame
// from a page is checked against MSGS (unknown type or field, wrong type, too long → dropped and counted) and rate-limited
// per type before a room sees it. Pure: the server, the page and the tests import it. Room codes and names reuse
// Oathwild's helpers (4 letters with no look-alikes).
//
// Page → server
//   hello { v, token?, ticket? }                 → welcome { token, build, back }   (back: the room code a dropped hero still holds)
//   create { char }                              → room …, place …                   (a new room; you lead it)
//   join { code, char }                          → room …, place …  | err
//   leave                                        → left
//   char { char }                                your hero again (gear, level, skills changed): the server's copy follows
//   go { kind, zone, arrive, open, depth }       the leader takes the party somewhere (town | fields | dungeon | deep: a depth, D8)
//   ready { no }                                 this page has built place `no` (the sim starts when everyone has)
//   in { q, mx, mz, ax, az, atk, dg, pt, cs, cat, ch }   one 50 ms step of input (move, aim, attack, dodge, draught, cast)
//   respawn                                      rise at the way in (after the wait)
//   kick { id }                                  the leader sends someone out of the room
//   ping { at }                                  → pong { at }
// Server → page
//   room   { code, you, leader, members: [{ id, name, cls, level, look, gear, away, acct }], worldSeed }
//   place  { no, spec, you, at, bossId, named }  everyone goes here now (built from spec on every page)
//   s      a snapshot (20 a second): { t, ack, me, u: rows, i: new unit info, p: shots, run }
//   ev     { e: [events] } the sim's events near you
//   drops  { at, gold, items }                   YOUR loot (nobody else sees it)
//   boss   { k: start | phase | bar | over, … }  a designed boss fight's moments
//   deep   { no, k: bar | guardian | done, st, name?, seconds?, swift? }   a depth of the Endless Deep (round D8): its bar, its guardian, its end
//   gate   { no, k: lever | bar | secret, id, gate }   a dungeon's mechanism worked by a hero walking up to it (round D16); `place.gates` lists the open ones for a page that joins late
//   gate   { no, k: lever | bar | secret, id, gate }                        a dungeon's mechanism worked by a hero walking up to it (round D16); `place.gates` lists the open ones for a page that joins late
//   left   { why }      err { code, msg }      pong { at }
import { cleanCode, newCode, cleanName, CODE_ALPHABET, CODE_LENGTH } from '../../../oathwild/js/net/protocol.js';

export { cleanCode, newCode, cleanName, CODE_ALPHABET, CODE_LENGTH };
export const PROTOCOL = 1;
export const STEP_HZ = 20;                   // Oathwild's sim rate (js/rules/combat.js is tuned for 20 Hz)
export const STEP = 1 / STEP_HZ;
export const MAX_FRAME = 256 * 1024;         // a hero with a full bag and strongbox is ~40-80 kB
export const MAX_CHAR = 200 * 1024;
export const MAX_PLAYERS = 4;
export const VIEW_METRES = 60;               // units further than this from you are not sent (a screen is ~30 m across)
export const EVENT_METRES = 55;
export const READY_WAIT_MS = 25000;          // the sim starts when every page has built the place, or after this
export const PORTS = { dev: 8710, devHttps: 8711, stable: 8712, stableHttps: 8713 };

// unit flags in a snapshot row
export const UF = Object.freeze({ downed: 1, casting: 2, channel: 4, returning: 8 });

const S = 'string', N = 'number', B = 'boolean', A = 'array', O = 'object';
const MSGS = {
  hello: [['v', N], ['token', S, 64], ['ticket', S, 256]],
  create: [['char', O]],
  join: [['code', S, 8], ['char', O]],
  leave: [],
  char: [['char', O]],
  go: [['kind', S, 12], ['zone', S, 32], ['arrive', S, 16], ['open', O], ['depth', N]],
  ready: [['no', N]],
  in: [['q', N], ['mx', N], ['mz', N], ['ax', N], ['az', N], ['atk', B], ['dg', B], ['pt', B], ['cs', N], ['cat', A, 3], ['ch', B]],
  respawn: [],
  kick: [['id', S, 16]],
  ping: [['at', N]],
  dev: [['a', S, 12]],                       // dev / test servers only (browser checks): 'near' = next to a monster at 1 health, 'safe'
};

/** Parse and check one frame from a page → { msg } or { bad: reason }. */
export function parseFrame(text) {
  if (typeof text !== 'string' || text.length > MAX_FRAME) return { bad: 'size' };
  let m; try { m = JSON.parse(text); } catch { return { bad: 'json' }; }
  if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.t !== 'string') return { bad: 'shape' };
  const spec = MSGS[m.t];
  if (!spec) return { bad: 'type' };
  const allowed = new Map(spec.map(f => [f[0], f]));
  for (const [k, v] of Object.entries(m)) {
    if (k === 't') continue;
    const f = allowed.get(k);
    if (!f) return { bad: 'field:' + k };
    if (v == null) continue;
    const [, type, max] = f;
    if (type === A) { if (!Array.isArray(v) || v.length > (max || 16) || !v.every(x => typeof x === 'number' && Number.isFinite(x))) return { bad: 'array:' + k }; continue; }
    if (type === O) { if (typeof v !== 'object' || Array.isArray(v)) return { bad: 'object:' + k }; continue; }
    if (type === N) { if (typeof v !== 'number' || !Number.isFinite(v)) return { bad: 'number:' + k }; continue; }
    if (typeof v !== type) return { bad: 'type:' + k };
    if (type === S && max && v.length > max) return { bad: 'long:' + k };
  }
  return { msg: m };
}

/** Per-type rate limits: tokens a second and a burst. Inputs come 20 a second (+ slack for a catch-up burst). */
const RATES = { in: [30, 60], char: [2, 6], go: [1, 3], ready: [2, 4], ping: [2, 4], hello: [1, 3], create: [0.5, 3], join: [1, 4], leave: [1, 3], respawn: [1, 3], kick: [1, 3], dev: [2, 6] };
export function createBuckets(now = () => Date.now()) {
  const Bk = new Map();
  return {
    take(type) {
      const [rate, burst] = RATES[type] || [5, 10];
      const t = now();
      let b = Bk.get(type);
      if (!b) { b = { n: burst, at: t }; Bk.set(type, b); }
      b.n = Math.min(burst, b.n + (t - b.at) / 1000 * rate); b.at = t;
      if (b.n < 1) return false;
      b.n -= 1; return true;
    },
  };
}

/** The sim input for one step from an `in` frame (bounded, unit vectors). */
export function inputOf(m, heightAt = () => 0) {
  const inp = {};
  const ml = Math.hypot(m.mx || 0, m.mz || 0);
  if (ml > 0.01) inp.move = { x: m.mx / ml, z: m.mz / ml };
  const al = Math.hypot(m.ax || 0, m.az || 0);
  inp.aim = { origin: null, dir: al > 0.01 ? [m.ax / al, 0, m.az / al] : null };
  if (m.atk) inp.attack = true;
  if (m.dg) inp.dodge = true;
  if (m.pt) inp.potion = true;
  if (Number.isInteger(m.cs) && m.cs >= 0 && m.cs < 12) {
    const at = Array.isArray(m.cat) && m.cat.length === 3 ? [m.cat[0], heightAt(m.cat[0], m.cat[2]), m.cat[2]] : null;
    inp.cast = { slot: m.cs, at, held: !!m.ch };
  }
  return inp;
}

/** A gear look for a body (the same shape play.js gives its own hero's info). */
export const gearLook = c => { const o = {}; for (const [s, it] of Object.entries(c?.gear || {})) if (it) o[s] = { b: it.baseKey, s: it.subtype || null, r: it.rarity || null, two: !!it.twoHanded, c: it.weaponCategory || null, sh: !!it.isShield }; return o; };
