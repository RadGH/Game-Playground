// Planet Kit — multiplayer (M5): the pure parts both sides share. No sockets, no clocks, no DOM: the server
// (server/hub.mjs), the browser client (js/net.js), the tests and the soak bots all import it.
//
//   PROTOCOL, rules (rates, ranges, tiers)        the numbers both sides agree on
//   quantise(state) / dequantise(Q)               a player's state ⇄ whole numbers (cm, cm/s, 1/32767, mrad)
//   diffRecord(prev, cur) / applyRow(prev, row)   "only what changed": a row holds only the fields that moved
//   createInterp({ moonState })                   a player drawn ~120 ms in the past on the server's clock
//   tierFor(a, b, sys, t)                         how often A hears about B (by distance AND height)
//   worldFingerprint(BODIES, { makePlanetGen, makeMoonGen, makePlanetPass | pass })   heights at 16 fixed directions
//                                                 + the planet pass's rivers / towns / roads / lakes → a short text
//   parseFrame(text, MSGS) / createBuckets(now)   the message checker and per-type rate limits
//
// A player's state (what the page hands net.send):
//   { mode: 'ship' | 'walk' | 'camera', body: 'planet' | 'moon',
//     p: [x, y, z]  metres, body-centred (the ship's p, or the walker's pos)
//     v: [x, y, z]  m/s (ship; optional on foot)          q: [x, y, z, w] (ship pose)
//     heading (radians from north towards east), speed (m/s)  (on foot)
//     throttle 0…1, lift −1…1, landed, afloat              (ship)
//     run, air, swim, wade                                  (on foot: animation flags)
//     warp  (the page's time speed-up: anything over 1 is refused in a room) }

export const PROTOCOL = 1;
export const STEP_HZ = 20;                    // the server's snapshot clock
export const MAX_FRAME = 8 * 1024;
export const MAX_PLAYERS = 16;                // per room
export const EMPTY_ROOM_MS = 2 * 60000;       // a room nobody is in is closed after this
export const AWAY_MS = 60000;                 // a dropped player keeps their seat (same id) this long
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';   // no I / O (they look like 1 / 0)
export const CODE_LENGTH = 4;
export const PALETTE = ['#e8574a', '#3f8fe0', '#f2b134', '#4cbf6b', '#b06be0', '#f07fb5', '#36c2c2', '#e88a3a', '#8fd14f', '#d9d9d9', '#6b7be8', '#c9a26b'];
export const MODES = ['ship', 'walk', 'camera'];
export const BODY_IDS = ['planet', 'moon'];

// Speed sanity (m/s): the most a claimed velocity may be, by mode. A cruise drive at 2 g reaches ~15 km/s half way to
// Ossel; 25 km/s leaves room. Walkers: run 5.2, a long fall on the planet ~60.
export const MAX_SPEED = { ship: 25000, walk: 80, camera: 25000 };
export const TELEPORT_GAP_S = 3;              // a "reset" event allows one free jump, at most this often

// Interest tiers: how often a player hears about another. `div` = every n-th 20 Hz step.
export const TIERS = [
  { id: 'near', div: 1 },                      // 20 a second
  { id: 'mid', div: 4 },                       // 5 a second
  { id: 'far', div: 20 },                      // once a second
  { id: 'blip', div: 300 },                    // a map dot every 15 s (4 a minute), position only
];
export const TIER = { near: 0, mid: 1, far: 2, blip: 3 };
export const TIER_HZ = TIERS.map(T => STEP_HZ / T.div);

export const cleanCode = s => { const c = String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH); return c.length === CODE_LENGTH && [...c].every(ch => CODE_ALPHABET.includes(ch)) ? c : null; };
export const newCode = rand => { let c = ''; for (let i = 0; i < CODE_LENGTH; i++) c += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)]; return c; };
/** A name: 1-18 visible characters, no control characters or markup, spaces collapsed. */
export const cleanName = (s, max = 18) => { const n = String(s ?? '').replace(/[\u0000-\u001f\u007f<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, max); return n.length ? n : null; };
export const cleanColour = s => (typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : null);

// ---------------------------------------------------------------- the message checker
// Each message: [field, type, max length (strings / arrays)]. Unknown type or field, wrong type, too long → dropped.
const S = 'string', N = 'number', B = 'boolean', A = 'array', O = 'object';
/** Browser → server. */
export const CLIENT_MSGS = {
  hello: [['v', N], ['name', S, 40], ['colour', S, 7], ['fp', S, 64], ['token', S, 40]],
  create: [['st', N], ['public', B]],          // st: the sim time the room's clock starts at (the host's own clock)
  join: [['code', S, 8]],
  leave: [],
  st: [['k', N], ['b', N], ['m', N], ['p', A, 3], ['v', A, 3], ['q', A, 4], ['h', N], ['s', N], ['f', N], ['th', N], ['w', N]],
  ev: [['e', S, 24], ['d', O]],                // boarded, left-ship, landed, took-off, splash, reset …
  ping: [['at', N]],
};
/** Per-type rate limits: [per second, burst]. */
export const RATES = { hello: [1, 3], create: [0.5, 3], join: [1, 4], leave: [1, 3], st: [30, 45], ev: [5, 12], ping: [3, 6] };
export const EVENTS = ['boarded', 'left-ship', 'landed', 'took-off', 'splash', 'reset', 'crash', 'wave'];

/** Parse and check one frame. → { msg } or { bad: reason }. */
export function parseFrame(text, specs = CLIENT_MSGS) {
  if (typeof text !== 'string' || text.length > MAX_FRAME) return { bad: 'size' };
  let m; try { m = JSON.parse(text); } catch { return { bad: 'json' }; }
  if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.t !== 'string') return { bad: 'shape' };
  const spec = specs[m.t];
  if (!spec) return { bad: 'type' };
  const allowed = new Map(spec.map(f => [f[0], f]));
  for (const [k, v] of Object.entries(m)) {
    if (k === 't') continue;
    const f = allowed.get(k);
    if (!f) return { bad: 'field:' + k };
    if (v == null) continue;
    const [, type, max] = f;
    if (type === A) { if (!Array.isArray(v) || v.length > max || !v.every(x => typeof x === 'number' && Number.isFinite(x))) return { bad: 'array:' + k }; }
    else if (type === O) { if (typeof v !== 'object' || Array.isArray(v) || JSON.stringify(v).length > 512) return { bad: 'object:' + k }; }
    else if (type === N) { if (typeof v !== 'number' || !Number.isFinite(v)) return { bad: 'number:' + k }; }
    else if (typeof v !== type) return { bad: 'type:' + k };
    else if (type === S && v.length > max) return { bad: 'long:' + k };
  }
  return { msg: m };
}
export function createBuckets(now = () => Date.now(), rates = RATES) {
  const Bk = new Map();
  return {
    take(type) {
      const [rate, burst] = rates[type] || [5, 10];
      const t = now();
      let b = Bk.get(type);
      if (!b) { b = { n: burst, at: t }; Bk.set(type, b); }
      b.n = Math.min(burst, b.n + (t - b.at) / 1000 * rate); b.at = t;
      if (b.n < 1) return false;
      b.n -= 1; return true;
    },
  };
}

// ---------------------------------------------------------------- quantise / delta
// Flags (f): which animation / ship states are on.
export const FLAG = Object.freeze({ landed: 1, afloat: 2, engine: 4, liftUp: 8, liftDown: 16, run: 32, air: 64, swim: 128, wade: 256, away: 512 });
const POS = 100, VEL = 100, QS = 32767, ANG = 1000;
const r = x => Math.round(x) || 0;            // never -0 (a delta of 0 must compare equal)

/** A state → whole numbers. b: body index, m: mode index, p cm, v cm/s, q ×32767, h mrad, s cm/s, th 0…100, f flags. */
export function quantise(st) {
  const p = st.p || st.pos;
  const Q = { b: Math.max(0, BODY_IDS.indexOf(st.body)), m: Math.max(0, MODES.indexOf(st.mode || 'ship')), p: [r(p[0] * POS), r(p[1] * POS), r(p[2] * POS)] };
  if (st.v) Q.v = [r(st.v[0] * VEL), r(st.v[1] * VEL), r(st.v[2] * VEL)];
  if (st.q) Q.q = [r(st.q[0] * QS), r(st.q[1] * QS), r(st.q[2] * QS), r(st.q[3] * QS)];
  if (st.heading != null) Q.h = r((((st.heading % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI) * ANG);
  if (st.speed != null) Q.s = r(st.speed * VEL);
  if (st.throttle != null) Q.th = r(Math.max(0, Math.min(1, st.throttle)) * 100);
  const lift = st.lift || 0;
  Q.f = (st.landed ? FLAG.landed : 0) | (st.afloat ? FLAG.afloat : 0) | ((st.throttle || 0) > 0 ? FLAG.engine : 0) | (lift > 0 ? FLAG.liftUp : 0) | (lift < 0 ? FLAG.liftDown : 0)
    | (st.run ? FLAG.run : 0) | (st.air ? FLAG.air : 0) | (st.swim ? FLAG.swim : 0) | (st.wade ? FLAG.wade : 0) | (st.away ? FLAG.away : 0);
  return Q;
}
/** Whole numbers → a state the page can draw (positions back in metres, body-centred). */
export function dequantise(Q) {
  const f = Q.f | 0;
  const st = {
    body: BODY_IDS[Q.b | 0], mode: MODES[Q.m | 0], p: [Q.p[0] / POS, Q.p[1] / POS, Q.p[2] / POS],
    landed: !!(f & FLAG.landed), afloat: !!(f & FLAG.afloat), engine: !!(f & FLAG.engine), lift: f & FLAG.liftUp ? 1 : f & FLAG.liftDown ? -1 : 0,
    run: !!(f & FLAG.run), air: !!(f & FLAG.air), swim: !!(f & FLAG.swim), wade: !!(f & FLAG.wade), away: !!(f & FLAG.away),
  };
  if (Q.v) st.v = [Q.v[0] / VEL, Q.v[1] / VEL, Q.v[2] / VEL];
  if (Q.q) { const l = Math.hypot(...Q.q) || 1; st.q = [Q.q[0] / l, Q.q[1] / l, Q.q[2] / l, Q.q[3] / l]; }
  if (Q.h != null) st.heading = Q.h / ANG;
  if (Q.s != null) st.speed = Q.s / VEL;
  if (Q.th != null) st.throttle = Q.th / 100;
  return st;
}
const ARR = ['p', 'v', 'q'], SCAL = ['h', 's', 'th', 'f'];
/** What changed from prev to cur (both quantised) → a row, or null when nothing did. A row with k: 1 is whole (no prev,
 *  or the body / mode changed: the numbers are in another frame then). Arrays are sent as differences. */
export function diffRecord(prev, cur) {
  if (!prev || prev.b !== cur.b || prev.m !== cur.m) return { k: 1, ...structuredCopy(cur) };
  const row = {}; let any = false;
  for (const k of ARR) {
    const a = prev[k], b = cur[k];
    if (!b) { if (a) { row[k] = null; any = true; } continue; }   // a field that went away (rare)
    if (!a) { row.k = 1; return { k: 1, ...structuredCopy(cur) }; }
    let d = null;
    for (let i = 0; i < b.length; i++) if (b[i] !== a[i]) { d = b.map((x, j) => x - a[j]); break; }
    if (d) { row[k] = d; any = true; }
  }
  for (const k of SCAL) if (cur[k] !== prev[k]) { row[k] = cur[k] ?? null; any = true; }
  return any ? row : null;
}
/** prev + row → cur (quantised). */
export function applyRow(prev, row) {
  if (row.k || !prev) {
    const Q = { b: row.b | 0, m: row.m | 0, p: (row.p || [0, 0, 0]).slice() };
    for (const k of ['v', 'q']) if (row[k]) Q[k] = row[k].slice();
    for (const k of SCAL) if (row[k] != null) Q[k] = row[k];
    if (Q.f == null) Q.f = 0;
    return Q;
  }
  const Q = { ...prev };
  for (const k of ARR) {
    if (!(k in row)) continue;
    if (row[k] === null) { delete Q[k]; continue; }
    Q[k] = prev[k].map((x, i) => x + row[k][i]);
  }
  for (const k of SCAL) if (k in row) { if (row[k] === null) delete Q[k]; else Q[k] = row[k]; }
  return Q;
}
function structuredCopy(Q) { const o = {}; for (const [k, v] of Object.entries(Q)) o[k] = Array.isArray(v) ? v.slice() : v; return o; }

// ---------------------------------------------------------------- positions in the world
/** The body's centre (planet-centred) at sim time t. */
export function bodyCentre(body, t, moonState) {
  if (body !== 'moon') return [0, 0, 0];
  return moonState(t).pos.slice();
}
/** A body-centred point → planet-centred. */
export function worldOf(body, p, t, moonState) { const c = bodyCentre(body, t, moonState); return [c[0] + p[0], c[1] + p[1], c[2] + p[2]]; }

/** How often player A hears about player B (index into TIERS). Both: { body, p (body-centred), mode }; sys from
 *  sim/system.js; t = the server's clock (the moon's position then). Distances between world positions; heights are
 *  above each body's sea level (its radius). Bigger heights widen every ring: you see further from the sky. */
export function tierFor(a, b, sys, t) {
  const ms = t2 => sys.moonState(t2);
  const wa = worldOf(a.body, a.p, t, ms), wb = worldOf(b.body, b.p, t, ms);
  const d = Math.hypot(wa[0] - wb[0], wa[1] - wb[1], wa[2] - wb[2]);
  const altA = Math.max(0, Math.hypot(...a.p) - sys.bodies[a.body].R), altB = Math.max(0, Math.hypot(...b.p) - sys.bodies[b.body].R);
  // heights widen the rings up to 100 km (higher than that, ships are specks anyway: far / orbit rules below)
  const h = Math.min(100000, Math.max(altA, altB));
  if (d < 2000 + 0.5 * h) return TIER.near;                 // on the ground: 2 km; two ships at 10 km up: 7 km
  if (d < 25000 + 2 * h) return TIER.mid;                   // ground 25 km; at 50 km up: 125 km
  const space = 70000;
  if (d < 400000 + 5 * h || (altA > space && altB > space)) return TIER.far;   // everyone above the air sees every ship
  return TIER.blip;
}

// ---------------------------------------------------------------- drawing others on the server's clock
const lerp = (a, b, f) => a + (b - a) * f;
const lerp3 = (a, b, f) => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
function nlerpQ(a, b, f) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = d < 0 ? -1 : 1;
  const q = [lerp(a[0], b[0] * s, f), lerp(a[1], b[1] * s, f), lerp(a[2], b[2] * s, f), lerp(a[3], b[3] * s, f)];
  const l = Math.hypot(...q) || 1; return q.map(x => x / l);
}
function lerpAngle(a, b, f) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * f; }
/** Cubic Hermite between two points with their velocities over dt seconds. */
function hermite(p0, v0, p1, v1, dt, f) {
  const f2 = f * f, f3 = f2 * f;
  const h00 = 2 * f3 - 3 * f2 + 1, h10 = f3 - 2 * f2 + f, h01 = -2 * f3 + 3 * f2, h11 = f3 - f2;
  return [0, 1, 2].map(k => h00 * p0[k] + h10 * dt * v0[k] + h01 * p1[k] + h11 * dt * v1[k]);
}

/** One remote player's recent states, sampled at any render time (server seconds).
 *  push(t, state) as snapshots arrive (t = the snapshot's server time); sample(rt) → a state like dequantise's, in the
 *  body frame of the newer state, with `world` (planet-centred) added. Rules:
 *   * between two states: positions by Hermite (with velocities) or straight, the pose by nlerp, heading the short way;
 *   * a body change (planet → moon at the sphere of influence): blended in world positions, each at its own time's moon,
 *     then put back in the newer body's frame at rt — no jump at the boundary;
 *   * a teleport (further apart than the speeds allow) or a mode change: no blend, the newer state at once;
 *   * past the newest state: carried on along its velocity for at most `maxExtrap` seconds, then held. */
export function createInterp({ moonState, maxExtrap = 0.25, keep = 4 } = {}) {
  const buf = [];
  const ms = t => moonState(t);
  const worldVel = s => (s.v ? s.v : null);
  function push(t, st) {
    if (buf.length && t <= buf[buf.length - 1].t) { if (t === buf[buf.length - 1].t) buf[buf.length - 1].s = st; return; }
    buf.push({ t, s: st });
    while (buf.length > 2 && buf[1].t < t - keep) buf.shift();
  }
  function teleported(a, b) {
    if (a.s.mode !== b.s.mode) return true;
    const wa = worldOf(a.s.body, a.s.p, a.t, ms), wb = worldOf(b.s.body, b.s.p, b.t, ms);
    const d = Math.hypot(wa[0] - wb[0], wa[1] - wb[1], wa[2] - wb[2]);
    const sp = Math.max(a.s.v ? Math.hypot(...a.s.v) : 0, b.s.v ? Math.hypot(...b.s.v) : 0, a.s.speed || 0, b.s.speed || 0, a.s.mode === 'walk' ? 60 : 0);
    // the moon itself moves ~1 km/s: frames differ by that when the body changes (checked in world positions)
    return d > sp * (b.t - a.t) * 2 + 200;
  }
  function finish(st, rt) { const c = bodyCentre(st.body, rt, ms); st.world = [c[0] + st.p[0], c[1] + st.p[1], c[2] + st.p[2]]; return st; }
  function sample(rt) {
    if (!buf.length) return null;
    const first = buf[0], last = buf[buf.length - 1];
    if (rt <= first.t) return finish({ ...first.s, p: first.s.p.slice() }, rt);
    if (rt >= last.t) {
      // carry on along the velocity (or the last two states' motion), capped
      const dt = Math.min(rt - last.t, maxExtrap);
      let vel = worldVel(last.s);
      if (!vel && buf.length > 1 && last.s.speed !== 0) { /* a walker that stopped (speed 0) is not carried on */ const a = buf[buf.length - 2]; if (a.s.body === last.s.body && !teleported(a, last)) vel = [0, 1, 2].map(k => (last.s.p[k] - a.s.p[k]) / (last.t - a.t)); }
      const p = vel ? [0, 1, 2].map(k => last.s.p[k] + vel[k] * dt) : last.s.p.slice();
      return finish({ ...last.s, p, extrapolated: rt - last.t }, rt);
    }
    let i = buf.length - 2; while (i > 0 && buf[i].t > rt) i--;
    const a = buf[i], b = buf[i + 1], span = b.t - a.t, f = (rt - a.t) / span;
    if (teleported(a, b)) return finish({ ...b.s, p: b.s.p.slice() }, rt);
    const out = { ...(f < 0.5 ? a.s : b.s) };
    out.body = b.s.body; out.mode = b.s.mode;
    if (a.s.body === b.s.body && a.s.body !== 'moon') {
      out.p = a.s.v && b.s.v ? hermite(a.s.p, a.s.v, b.s.p, b.s.v, span, f) : lerp3(a.s.p, b.s.p, f);
      if (a.s.v && b.s.v) out.v = lerp3(a.s.v, b.s.v, f);
    } else {
      // in world positions (each at its own time's moon), then back into the newer body's frame at rt
      const ca = bodyCentre(a.s.body, a.t, ms), cb = bodyCentre(b.s.body, b.t, ms), cr = bodyCentre(b.s.body, rt, ms);
      const wa = [0, 1, 2].map(k => ca[k] + a.s.p[k]), wb = [0, 1, 2].map(k => cb[k] + b.s.p[k]);
      let w;
      if (a.s.v && b.s.v) {
        const va = a.s.body === 'moon' ? [0, 1, 2].map(k => a.s.v[k] + moonState(a.t).vel[k]) : a.s.v;
        const vb = b.s.body === 'moon' ? [0, 1, 2].map(k => b.s.v[k] + moonState(b.t).vel[k]) : b.s.v;
        w = hermite(wa, va, wb, vb, span, f);
        out.v = a.s.body === b.s.body ? lerp3(a.s.v, b.s.v, f) : b.s.v.slice();
      } else w = lerp3(wa, wb, f);
      out.p = [w[0] - cr[0], w[1] - cr[1], w[2] - cr[2]];
    }
    if (a.s.q && b.s.q) out.q = nlerpQ(a.s.q, b.s.q, f);
    if (a.s.heading != null && b.s.heading != null) out.heading = lerpAngle(a.s.heading, b.s.heading, f);
    if (a.s.speed != null && b.s.speed != null) out.speed = lerp(a.s.speed, b.s.speed, f);
    if (a.s.throttle != null && b.s.throttle != null) out.throttle = lerp(a.s.throttle, b.s.throttle, f);
    return finish(out, rt);
  }
  return { push, sample, get size() { return buf.length; }, get newest() { return buf.length ? buf[buf.length - 1] : null; }, clear() { buf.length = 0; } };
}

// ---------------------------------------------------------------- the world's fingerprint
// 12 directions on the planet + 4 on the moon, fixed numbers (no trig), heights at full detail rounded to the cm, plus
// the seeds and radii — from FRESH generators (nothing carved in) — plus a short summary of the planet pass (rivers,
// towns, roads, lakes: js/planetpass.js), so a page whose rivers or towns differ from the server's is refused too.
const FP_DIRS = [
  [1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1],
  [0.6, 0.8, 0], [0.48, -0.6, 0.64], [-0.36, 0.48, -0.8], [0.267, 0.534, 0.802], [-0.7, -0.1, 0.707], [0.123, -0.987, -0.1],
  [0.8, 0, 0.6], [-0.6, 0.64, 0.48], [0.1, -0.2, 0.9747], [-0.5, -0.5, -0.7071],
];
function fnv(str, seed = 0x811c9dc5) { let h = seed >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; }

/** The planet pass in a few numbers: rivers (count, then the first point and width of every 8th, rounded), towns (count,
 *  every town's direction to ~600 m and its preset), roads (count, total points), lakes (count, levels to the dm).
 *  Same pass → same text; a moved river, town or lake → a different one. */
export function passPrint(pass) {
  if (!pass) return 'nopass';
  const k = v => Math.round(v * 1000);
  const rivers = pass.rivers || [], towns = pass.towns || [], roads = pass.roads || [], lakes = pass.lakes || [];
  const rv = rivers.filter((_, i) => i % 8 === 0).map(r => `${k(r.pts[0])}:${k(r.pts[1])}:${k(r.pts[2])}:${Math.round(r.width?.[0] || 0)}:${(r.pts.length / 3) | 0}`);
  const tw = towns.map(t => `${k(t.dir[0])}:${k(t.dir[1])}:${k(t.dir[2])}:${t.preset}`);
  const rd = roads.reduce((n, r) => n + ((r.pts?.length || 0) / 3 | 0), 0);
  const lk = lakes.map(l => Math.round(l.level * 10));
  return ['r' + rivers.length, ...rv, 't' + towns.length, ...tw, 'd' + roads.length, rd, 'l' + lakes.length, ...lk].join(',');
}
const passCache = new Map();          // planet seed,radius → passPrint (the pass takes ~1.3 s: build it once per process)
/** → { fp: 'pk2-xxxxxxxxxxxxxxxx', heights, pass: 'pass summary' }
 *  pass: the page's own planet pass (it builds one at load anyway); else makePlanetPass builds one from a fresh
 *  generator (once per process: cached). Neither → the pass is left out (an older-style fingerprint; never matches a
 *  server that has one). */
export function worldFingerprint(BODIES, { makePlanetGen, makeMoonGen, makePlanetPass = null, pass = null }) {
  const P = makePlanetGen(BODIES.planet), M = makeMoonGen(BODIES.moon);
  const heights = FP_DIRS.map((d, i) => {
    const l = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]), u = [d[0] / l, d[1] / l, d[2] / l];
    return Math.round((i < 12 ? P : M).heightAt(u, 1) * 100);
  });
  let pp = 'nopass';
  if (pass) pp = passPrint(pass);
  else if (makePlanetPass) {
    const key = `${BODIES.planet.seed},${BODIES.planet.radius}`;
    if (!passCache.has(key)) passCache.set(key, passPrint(makePlanetPass(makePlanetGen(BODIES.planet))));
    pp = passCache.get(key);
  }
  const text = [BODIES.planet.seed, BODIES.planet.radius, BODIES.moon.seed, BODIES.moon.radius, BODIES.moon.orbit?.distance, BODIES.moon.orbit?.phase, ...heights, pp].join(',');
  const a = fnv(text), b = fnv(text, a ^ 0x9e3779b9);
  return { fp: 'pk2-' + a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0'), heights, pass: pp };
}
