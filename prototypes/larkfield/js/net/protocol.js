// Larkfield protocol (PLAN §6.3) — the same messages over postMessage (the solo Worker) and the WebSocket (round 4).
// Pure: no DOM, no Node APIs, no clock of its own (callers pass `now` in ms). Written by the lead in round 0; every
// side codes against it: the sim (js/sim/world.js), the Worker, the server, the client and the tests.
//
// A message is a JSON object with a `type`. UP = client → sim, DOWN = sim → client.
//   validate(dir, msg)  → { ok: true, msg: <clean copy, only listed fields> } | { ok: false, why }
//   parse(raw, dir)     → the same, from a JSON string (or an object from postMessage); checks the size cap first
//   createLimiter()     → { allow(type, now) } rate buckets per connection: anything over its bucket is dropped
//   encode(msg)         → JSON string
// Anything not listed here is dropped: an unknown type, a field of the wrong kind, a message over its size cap, a
// flood over its bucket. Unknown FIELDS on a known type are stripped (not an error), so an older client still talks.
//
// Field specs (a tiny schema): 'str' 'str:40' (max length) 'int' 'num' 'bool' 'obj' 'arr' 'any' 'id' (lower_snake id,
// ≤ 40) 'tile' ([i, j] whole numbers) 'vec3' ([x, y, z]) 'enum:a|b|c'; a trailing '?' = optional; 'num:-1..1' a range.

export const VERSION = 1;

/** Words a player sees when a message is refused (rule 10: written on the button or row). */
export const WHY = Object.freeze({
  unknown: 'unknown message',
  size: 'message too big',
  rate: 'too many messages',
  shape: 'bad message',
});

// ------------------------------------------------------------------ UP (client → sim)
// `ui` ops (PLAN §6.3): shop view / quote / buy / sell / undo / buy back, gift, ship, give to a project, wear, adopt,
// rename, sell an animal, pick a perk, sleep (bed / nap / vote), cook, set the stall, mail take, close a window.
export const UI_OPS = Object.freeze(['open', 'close', 'quote', 'buy', 'sell', 'undo', 'buyback', 'order', 'gift', 'ship', 'unship',
  'project_give', 'wear', 'adopt', 'rehome', 'rename', 'sell_animal', 'perk', 'sleep', 'nap', 'sleep_vote', 'cook', 'stall',
  'mail_take', 'talk_pick', 'settings', 'tidy', 'move', 'eat', 'drop', 'track',   // backpack + journal (helper C, round 1)
  'move_animal']);   // round 2: the Animals screen's "Move to…" — { id: animal id, building: building id } (not the backpack's 'move')
export const USE_VERBS = Object.freeze(['auto', 'till', 'water', 'plant', 'harvest', 'scythe', 'clear', 'fertilise', 'place', 'pick_up',
  'chop', 'split', 'cast', 'reel', 'forage', 'talk', 'pet', 'brush', 'milk', 'shear', 'collect', 'feed', 'open', 'load', 'unload',
  'refill', 'read', 'sit', 'search']);
export const DRIVE_OPS = Object.freeze(['enter', 'exit', 'seat', 'hitch', 'unhitch', 'implement', 'lower', 'raise', 'load', 'sell_load', 'horn',
  'grab', 'drop', 'empty', 'fill', 'wash', 'home']);   // round 3 (B): log grapple pick up / drop, empty the harvester's hopper, fill the waterer, the garage hose, Garage → Bring it home

export const UP = Object.freeze({
  hello: { token: 'str:200', name: 'str:24', ticket: 'str:400?', v: 'int?' },
  farm: { code: 'str:8' },                                    // join a co-op farm by its code (round 4)
  host: { farm: 'obj' },                                      // upload a solo farm save to host it (round 4)
  watch: { code: 'str:8' },                                   // watch a farm without a seat (round 4)
  in: { seq: 'int', mx: 'num:-1..1', mz: 'num:-1..1', act: 'bool', held: 'bool' },   // the sim rate (30 Hz)
  use: { seq: 'int?', tile: 'tile?', thing: 'str:64?', person: 'id?', verb: `enum:${USE_VERBS.join('|')}`, item: 'id?', narrow: 'bool?' },
  ui: { op: `enum:${UI_OPS.join('|')}`, shop: 'id?', tab: 'enum:buy|sell|buyback|orders?', item: 'id?', q: 'int?', n: 'int?',
        lines: 'arr?', quote: 'str:40?', person: 'id?', project: 'id?', recipe: 'id?', perk: 'id?', skill: 'id?', id: 'str:64?',
        name: 'str:24?', choice: 'int?', value: 'any?', building: 'id?' },
  drive: { op: `enum:${DRIVE_OPS.join('|')}`, vehicle: 'str:40?', seat: 'int?', implement: 'id?' },
  say: { text: 'str:200' },
  ping: { at: 'num' },
});

// ------------------------------------------------------------------ DOWN (sim → client)
export const EV_KINDS = Object.freeze(['harvested', 'sold', 'bought', 'gift', 'mail', 'level_up', 'farm_level', 'perk_ready',
  'strike', 'festival', 'project', 'intro', 'passed_out', 'vehicle_home', 'refused', 'player_join', 'player_leave', 'host',
  'forecast_warning', 'first', 'thought', 'sound']);

export const DOWN = Object.freeze({
  welcome: { you: 'id', code: 'str:8?', farm: 'obj', clock: 'obj', weather: 'obj', stateLayer: 'obj', v: 'int' },
  s: { t: 'num', ack: 'int', full: 'bool?', d: 'obj' },       // 20 Hz delta snapshot within 60 m (full: true = a whole one)
  tiles: { farm: 'obj', patch: 'arr' },                       // changed farm tiles as runs
  ev: { kind: `enum:${EV_KINDS.join('|')}`, key: 'str:80', text: 'str:200?', toast: 'bool?', data: 'obj?' },
  day: { summary: 'obj' },
  ui: { op: 'enum:shop|quote|result|bin|stall|cook|adopt|project|mail|talk|tv|radio|perk|close', id: 'str:64?', view: 'obj?',
        quote: 'obj?', result: 'obj?' },
  err: { why: 'str:40', msg: 'str:200' },
  room: { players: 'arr', host: 'id', perms: 'obj', public: 'bool' },
});

/** Size caps in bytes of the JSON text (UP: a busy client message is tiny; `host` carries a whole farm save). */
export const MAX_BYTES = Object.freeze({ up: 4096, host: 2_000_000, down: 262_144 });

/** Rate buckets per connection: messages a second, burst = one second's worth. Down messages are never limited. */
export const RATES = Object.freeze({ in: 30, act: 12, ui: 8, chat: 2, misc: 4 });
export const BUCKET_OF = Object.freeze({ in: 'in', use: 'act', drive: 'act', ui: 'ui', say: 'chat', hello: 'misc', farm: 'misc', host: 'misc', watch: 'misc', ping: 'misc' });

// ------------------------------------------------------------------ the checker
const ID = /^[a-z][a-z0-9_]{0,39}$/;
const isInt = v => Number.isInteger(v) && Math.abs(v) <= 2 ** 31;
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

function checkField(spec, v) {
  const [kind, arg] = spec.split(':');
  switch (kind) {
    case 'str': return typeof v === 'string' && (!arg || v.length <= +arg);
    case 'id': return typeof v === 'string' && ID.test(v);
    case 'int': return isInt(v);
    case 'num': {
      if (!isNum(v)) return false;
      if (!arg) return true;
      const [lo, hi] = arg.split('..').map(Number);
      return v >= lo && v <= hi;
    }
    case 'bool': return typeof v === 'boolean';
    case 'obj': return isObj(v);
    case 'arr': return Array.isArray(v);
    case 'any': return v !== undefined;
    case 'tile': return Array.isArray(v) && v.length === 2 && isInt(v[0]) && isInt(v[1]);
    case 'vec3': return Array.isArray(v) && v.length === 3 && v.every(isNum);
    case 'enum': return typeof v === 'string' && arg.split('|').includes(v);
    default: return false;
  }
}

/** Check one message. dir = 'up' | 'down'. Returns a clean copy (only listed fields) or the reason it is dropped. */
export function validate(dir, msg) {
  const table = dir === 'up' ? UP : dir === 'down' ? DOWN : null;
  if (!table || !isObj(msg) || typeof msg.type !== 'string' || !Object.prototype.hasOwnProperty.call(table, msg.type)) return { ok: false, why: WHY.unknown };
  const spec = table[msg.type];
  const out = { type: msg.type };
  for (const [field, raw] of Object.entries(spec)) {
    const optional = raw.endsWith('?');
    const s = optional ? raw.slice(0, -1) : raw;
    const v = msg[field];
    if (v === undefined || v === null) {
      if (optional) continue;
      return { ok: false, why: WHY.shape, field };
    }
    if (!checkField(s, v)) return { ok: false, why: WHY.shape, field };
    out[field] = v;
  }
  const extra = rules[msg.type]?.[dir];
  if (extra) { const why = extra(out); if (why) return { ok: false, why: WHY.shape, field: why }; }
  return { ok: true, msg: out };
}

// rules a field spec can't say on its own
const rules = {
  use: { up: m => ((m.tile ? 1 : 0) + (m.thing ? 1 : 0) + (m.person ? 1 : 0) === 1 ? null : 'target') },   // exactly one target
  in: { up: m => (m.mx * m.mx + m.mz * m.mz > 1.0001 ? 'stick' : null) },                                    // stick inside its circle
  ui: { up: m => (m.lines && (m.lines.length > 40 || !m.lines.every(l => isObj(l) && ID.test(l.item ?? '') && isInt(l.n ?? 0))) ? 'lines'
    : m.op === 'move_animal' && !(ID.test(m.id ?? '') && m.building) ? 'move_animal'          // an animal id and the building it moves to
    : m.op === 'cook' && m.n != null && (m.n < 1 || m.n > 20) ? 'n' : null) },
  s: { down: m => (isObj(m.d) ? null : 'd') },
};

/** A JSON string (WebSocket) or an object (postMessage) → validate. The size cap is checked before parsing. */
export function parse(raw, dir = 'up') {
  let text = raw, msg = raw;
  if (typeof raw === 'string') {
    const cap = dir === 'down' ? MAX_BYTES.down : (raw.startsWith('{"type":"host"') ? MAX_BYTES.host : MAX_BYTES.up);
    if (raw.length > cap) return { ok: false, why: WHY.size };
    try { msg = JSON.parse(raw); } catch { return { ok: false, why: WHY.shape }; }
  } else {
    try { text = JSON.stringify(raw); } catch { return { ok: false, why: WHY.shape }; }
    if (typeof text !== 'string') return { ok: false, why: WHY.shape };
  }
  const size = typeof text === 'string' ? text.length : 0;
  const cap = dir === 'down' ? MAX_BYTES.down : msg?.type === 'host' ? MAX_BYTES.host : MAX_BYTES.up;
  if (size > cap) return { ok: false, why: WHY.size };
  return validate(dir, msg);
}

export const encode = msg => JSON.stringify(msg);

/**
 * Token buckets for one connection (or one player in the Worker). allow(type, now) → true when the message may pass;
 * a flood over the bucket is dropped (never queued). Pure apart from its own counters; `now` in ms is passed in.
 */
export function createLimiter(rates = RATES) {
  const buckets = {};
  return {
    allow(type, now) {
      const b = BUCKET_OF[type];
      if (!b) return false;
      const rate = rates[b];
      const s = buckets[b] || (buckets[b] = { tokens: rate, at: now });
      s.tokens = Math.min(rate, s.tokens + (Math.max(0, now - s.at) / 1000) * rate);
      s.at = now;
      if (s.tokens < 1) return false;
      s.tokens -= 1;
      return true;
    },
  };
}

/** parse + rate check in one step, for the Worker / server inbox. */
export function accept(raw, limiter, now) {
  const r = parse(raw, 'up');
  if (!r.ok) return r;
  if (!limiter.allow(r.msg.type, now)) return { ok: false, why: WHY.rate };
  return r;
}

// ------------------------------------------------------------------ the shapes inside the objects (documentation the
// tests check against tests/fixtures/mock-state.json; the sim and the UI both follow these)
//
// welcome.farm  { id, name, owner, purse, farmLevel: { level, points, next }, playMs }
// clock         { year, season: 'spring'|'summer'|'autumn'|'winter', day 1..28, weekday 'mon'..'sun', minute (360 = 06:00,
//                 up to 1560 = 02:00 next day), paused, speed }
// weather       { kind (Biome Kit id), next, mix 0..1, wet 0..1, snowCover 0..1, dryness 0..1, flash 0..1,
//                 outlook: [{ season, day, kind, sure: 'sure'|'fairly'|'maybe' }] × 3 }
// stateLayer    { open: [ids], looks: { site: 'before'|'scaffold'|'after' } }
// s.d           { clock?, weather?, me: { id, pos [x,y,z], yaw, energy, max, tired, buff, held, bag, hotbar, tools,
//                 act: { verb, label, ok, why?, tile?, area? }, purse, place }, players: [], people: [], animals: [],
//                 pets: [], vehicles: [], crates: [], gone?: [ids] }   — a delta lists only what changed; full: true all
//                 round 2 (B): animals [{ id, kind, name, adult, born, home, mood, content 0..100, q (product tier 0..3 now),
//                 value (Ruben's price; null = bees), ready, today, out }], friends { person: { level, pts, into, need, week,
//                 giftToday, lastGift: { item, tier, date } | null, met, mood, reason, known: { loved, liked, disliked }, told } },
//                 ledger [{ who, name, earned, spent }] (this season, per player; [] in solo), forest.fruit [{ key, at, item, n, q }]
//                 round 3: stateLayer { open, looks } (each town project's look now: the client redraws it live), giants
//                 [{ i, j, crop }] (top-left of the 3 × 3), placed [{ id, kind, i, j, at }] (sprinklers, scarecrows, chests…)
// bag slot      { item, q 0..3, n } | null
// tiles.farm    { x0, z0, w, h }   tiles.patch: [{ i, j, n, g: [ground], w: [watered 0/1], c: [crop id | null],
//                 s: [stage], r: [ripe 0/1], d: [debris id | null], p: [soil word | null] }]   (one run along i)
// day.summary   { date, shipped: [{ item, q, n, coins }], shippedTotal, market, skills: [], people: [], tomorrow: {},
//                 perks: [], purse: { before, after }, farmPoints, farmLevel?, notes: [] }
// ui view (shop) { shop, name, keeper, hours: { open, close, closingSoon }, line, friend: { hearts, off }, tab,
//                 deals: [], rows: [{ item, price, was?, ok, why?, facts }], basket: [], purse, bagFree }
// ui quote      { id, op, coins, items: [{ item, q, n }], ok, why?, after: { purse, bagFree }, limit? }
