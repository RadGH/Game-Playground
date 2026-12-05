// Fellhost online: the wire between a browser and the game server. Pure (no node, no DOM): the server, the page and the
// tests import it. Modelled on Oathwild's js/net/protocol.js (same frame checks, same rate-limit buckets).
//
// Every frame from a browser is a small JSON object { t, … }. It is checked against MSGS (unknown type, unknown field,
// wrong type, too long → dropped and counted) and rate-limited per type before the hub sees it.
//
// Client → server
//   hello  { v, token?, name? }                       → welcome { token, you, build }
//   rooms                                              → rooms { list }          (public rooms with seats)
//   create { name?, public?, mode?, perSide?, seed?, company? }   → room …        (you are the host; mode 'world' | 'skirmish')
//   join   { code?, company? }                         → room …                  (no code = quick join: always gets in)
//   leave                                              → left
//   ready  { on }                                      (lobby)
//   start                                              (host, skirmish lobby: the battle begins)
//   ride   { x?, z?, sx?, sz?, town? }                 overworld: ride to a spot / steer / ride to a town
//   order  { group, order, x?, z?, facing? }           battle: one of your groups
//   hero   { x, z, yaw, seq }                          battle: your hero (10 a second while it moves)
//   cast   { spell, ax?, az?, dir? }                   battle: an ability (chain, nova, fire, dodge, heal)
//   resync                                             battle: my copy drifted, send the whole state
//   ping   { at }                                      → pong { at }
// Server → client (hot ones are arrays, so they stay tiny)
//   ['f', upTo, inputs, deaths, ack?]   battle frame (10 a second): step your copy up to tick `upTo`, applying `inputs`
//                                       ([tick, kind, …], battle-net.js) on the way; `deaths` = soldier indices the
//                                       server saw fall in those ticks; `ack` = your last hero seq it applied
//   ['s', tick, hash, groups]           battle check (once a second): the server's hash + groupState() at `tick`
//   ['w', day, hour×100, you, players, parties]   overworld (2 a second), only what is near you (interest cells)
//   { t: 'start', battle, setup, tick, you }       a battle begins (or you joined one): build the same battle
//   { t: 'full', battle, state }        the whole battle state (resync / late join)
//   { t: 'result', battle, result, survivors }     a battle is over
//   { t: 'room', … } { t: 'rooms', list } { t: 'meet', … } { t: 'arrive', town } { t: 'err', why } { t: 'say', text }

export const PROTOCOL = 1;
export const STEP_HZ = 20;                    // battle sim rate (js/sim/battle.js STEP = 0.05 s)
export const FRAME_TICKS = 2;                 // a battle frame every 2 ticks = 10 a second
export const SYNC_TICKS = 20;                 // a hash + group check every 20 ticks = once a second
export const INPUT_DELAY = 1;                 // an input is applied at the server's next tick
export const WORLD_SEND_MS = 500;             // overworld snapshots 2 a second
export const MAX_FRAME = 16 * 1024;           // nothing a browser sends is bigger
export const MAX_SEATS = 8;                   // players in a room (more = watchers who take the next free seat)
export const LOBBY_AWAY_MS = 5 * 60000;       // a dropped player keeps their seat this long in a lobby
export const MATCH_AWAY_MS = 90000;           // … and this long once the match is on
export const SIDE_SLOTS = 4;                  // captains per side in a battle (humans first, bots fill)
export const CELL = 80;                       // overworld interest cell (map units); you see your cell + the 8 around it
export const JOIN_RANGE = 14;                 // friends this close (map units) are pulled into your battle
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';   // no I, L, O (look-alikes of 1 and 0)
export const CODE_LENGTH = 4;
export const SPELLS = ['chain', 'nova', 'fire', 'dodge', 'heal', 'strike'];   // strike (2026-12-05, the game page): the hero's basic swing
export const ORDERS = ['follow', 'hold', 'charge', 'line', 'advance'];   // = js/sim/battle.js ORDERS

export const cleanCode = s => { const c = String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH); return c.length === CODE_LENGTH && [...c].every(ch => CODE_ALPHABET.includes(ch)) ? c : null; };
export const newCode = rand => { let c = ''; for (let i = 0; i < CODE_LENGTH; i++) c += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)]; return c; };
/** A name: 1-18 visible characters, no control characters or markup, spaces collapsed. */
export const cleanName = (s, max = 18) => { const n = String(s ?? '').replace(/[\u0000-\u001f\u007f<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, max); return n.length ? n : null; };
/** Round for the wire: 2 decimals by default (centimetres). */
export const q = (v, k = 100) => Math.round(v * k) / k;

const S = 'string', N = 'number', B = 'boolean', O = 'object';
const MSGS = {
  hello: [['v', N], ['token', S, 64], ['name', S, 40]],
  rooms: [],
  create: [['name', S, 40], ['public', B], ['mode', S, 10], ['perSide', N], ['seed', N], ['company', O]],
  join: [['code', S, 8], ['company', O]],
  leave: [],
  ready: [['on', B]],
  start: [],
  ride: [['x', N], ['z', N], ['sx', N], ['sz', N], ['town', S, 32]],
  order: [['group', N], ['order', S, 10], ['x', N], ['z', N], ['facing', N]],
  hero: [['x', N], ['z', N], ['yaw', N], ['seq', N]],
  cast: [['spell', S, 10], ['ax', N], ['az', N], ['dir', N]],
  resync: [],
  ping: [['at', N]],
};
const REQUIRED = { order: ['group', 'order'], hero: ['x', 'z', 'yaw'], cast: ['spell'], ready: ['on'] };

/** Parse and check one frame from a browser → { msg } or { bad: reason }. */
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
    if (type === O) { if (typeof v !== 'object' || Array.isArray(v) || JSON.stringify(v).length > 2000) return { bad: 'object:' + k }; continue; }
    if (type === N) { if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 1e6) return { bad: 'number:' + k }; continue; }
    if (typeof v !== type) return { bad: 'type:' + k };
    if (type === S && max && v.length > max) return { bad: 'long:' + k };
  }
  for (const k of REQUIRED[m.t] || []) if (m[k] == null) return { bad: 'missing:' + k };
  if (m.t === 'order' && !ORDERS.includes(m.order)) return { bad: 'order' };
  if (m.t === 'cast' && !SPELLS.includes(m.spell)) return { bad: 'spell' };
  if (m.t === 'create' && m.mode != null && m.mode !== 'world' && m.mode !== 'skirmish') return { bad: 'mode' };
  return { msg: m };
}

/** Per-type rate limits: [tokens a second, burst]. Hero moves come 10 a second (+ slack for a catch-up burst). */
export const RATES = { hero: [24, 40], order: [6, 12], cast: [4, 8], ride: [8, 16], ping: [2, 4], hello: [1, 3], rooms: [2, 5], create: [0.5, 3], join: [1, 4], leave: [1, 3], ready: [2, 6], start: [1, 3], resync: [0.5, 2] };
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

/**
 * A company as a player declares it (the page keeps the roster and its save; js/sim/company.js): { troops: { id: n },
 * hero?: { name, mount } } → a clean copy with known troop ids, whole counts, at most `cap` soldiers in all; null if empty.
 */
export function cleanCompany(c, troops, cap = 300) {
  const word = v => (typeof v === 'string' && /^[a-z_]{1,20}$/.test(v) ? v : null);
  const out = { troops: {}, hero: { name: cleanName(c?.hero?.name) || null, mount: !!c?.hero?.mount, cls: word(c?.hero?.cls), banner: word(c?.hero?.banner) } };   // cls + banner: how other pages draw this captain
  let left = cap;
  for (const [id, n] of Object.entries(c?.troops || {})) {
    if (!troops[id] || troops[id].side === 'foe' || !Number.isFinite(n)) continue;
    const k = Math.max(0, Math.min(left, Math.floor(n)));
    if (k) { out.troops[id] = k; left -= k; }
    if (Object.keys(out.troops).length >= 8) break;
  }
  return Object.keys(out.troops).length ? out : null;
}
