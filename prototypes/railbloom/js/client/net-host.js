// Railbloom — playing together: the page's line to the room server. createRemoteHost offers the same methods as the
// solo worker's createLocalHost (host-link.js), so everything above it (the mirror, the tools, the panels) is the same
// solo or together. The room server runs the very same sim (server/room.js); this file is also the wire both ends
// share (the server imports it): the protocol version, the message checks with their rate limits, room codes, and the
// binary packing that carries the sim's typed arrays (a snapshot, a day's changes, a data view) without JSON lists.
//
//   const host = createRemoteHost({ url?, data, tuning, onSnap, onChanges, onError, onRoom })
//   await host.newGame({ seed, kind, name, pname, shared, speedBy, public, seats })   → { ok, why? } (host a region)
//   await host.load(save, opts)                                                        → { ok, why? } (host from a save)
//   await host.join('ABCD', { pname })                                                 → { ok, why? }
//   host.leave()  host.room() → { code, name, you, host, speed, options, players… }  host.pid (your player id)
//   host.command(cmd) → { ok, why? }   host.setSpeed(s)   host.save() → the room's save   host.map(name) → Uint8Array
//   host.on('room' | 'say' | 'cur' | 'games' | 'mine' | 'state' | 'refused' | 'kicked' | 'restart' | 'rtt', fn)
//   host.list() → public regions   host.mine() → regions this browser holds a seat in   host.cursor(x, z, k)
//
// Messages (JSON text unless marked binary — see pack()):
//   page → room: hello { v, token?, ticket? } · ping { at } · games {} · mine { codes? } · create { kind, seed, name, pname,
//                shared, speedBy, public, seats } (binary when it carries `save`: a gzipped save) · join { code, pname? } ·
//                leave {} · cmd { cmd, ref } · speed { s } · opt { key, value } · save { ref } · map { name, ref } ·
//                cur { x, z, k? } · kick { pid }
//   room → page: welcome { token, build } · err { code, msg } · games { list } · mine { list } · room { code, name, you, host,
//                public, speed, seats, options, players } · snap (binary) · chg (binary) · res { ref, r } ·
//                save { ref, data } · map (binary) · cur { pid, x, z, k } · say { text, kind } · saved { at } · left {} ·
//                kicked {} · pong { at }; a socket closed with 1012 = the server restarts (the page comes back by itself).

export const PROTOCOL = 1;
export const PORTS = { dev: 8750, devTls: 8751, stable: 8752, stableTls: 8753 };      // reserved in R0 (docs/projects.md)
export const MAX_FRAME = 16 * 1024;              // a text frame from a page
export const MAX_UPLOAD = 8 * 1024 * 1024;       // a binary frame from a page (a save to host from, gzipped)
export const SAVE_EVERY_MS = 30000;              // a played region is saved this often, and when its last player leaves
export const AWAY_MS = 60000;                    // a host gone this long (a dropped line, not Leave) hands the host on
export const MAX_SEATS = 6;                      // sim/consts.js PLAYER_COLORS: six colours
export const SPEEDS = [0, 1, 2, 4];
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';      // no I or O (they read as 1 and 0)
export const CODE_LENGTH = 4;
export const TOKEN_KEY = 'railbloom.online-token';
export const GAMES_KEY = 'railbloom.games';

export const cleanCode = s => { const c = String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH); return c.length === CODE_LENGTH && [...c].every(ch => CODE_ALPHABET.includes(ch)) ? c : null; };
export const newCode = rand => { let c = ''; for (let i = 0; i < CODE_LENGTH; i++) c += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)]; return c; };
/** A player's or a region's name: visible characters only, no markup, spaces collapsed; null when empty. */
export const cleanName = (s, max = 20) => { const n = String(s ?? '').replace(/[\u0000-\u001f\u007f<>&"`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, max); return n.length ? n : null; };

// ------------------------------------------------------------------------------------------------ message checks
// field types: int, num, bool, obj, str:N, arr:N (ints or short strings), 'a|b' either, '?type' optional
export const CLIENT_MSGS = Object.freeze({
  hello:  { fields: { v: 'int', token: '?str:64', ticket: '?str:256' }, rate: 2, burst: 4 },
  ping:   { fields: { at: 'num' }, rate: 2, burst: 6 },
  games:  { fields: {}, rate: 1, burst: 4 },
  mine:   { fields: { codes: '?arr:24' }, rate: 1, burst: 4 },
  create: { fields: { kind: '?str:16', seed: '?int', name: '?str:28', pname: '?str:24', shared: '?bool', speedBy: '?str:8', public: '?bool', seats: '?int', gz: '?bool' }, rate: 0.2, burst: 2 },
  join:   { fields: { code: 'str:8', pname: '?str:24' }, rate: 1, burst: 6 },
  leave:  { fields: {}, rate: 1, burst: 3 },
  cmd:    { fields: { cmd: 'obj', ref: 'int' }, rate: 10, burst: 30 },
  speed:  { fields: { s: 'num' }, rate: 4, burst: 8 },
  opt:    { fields: { key: 'str:12', value: 'bool|str:8' }, rate: 2, burst: 6 },
  save:   { fields: { ref: 'int' }, rate: 0.1, burst: 2 },
  map:    { fields: { name: 'str:12', ref: 'int' }, rate: 2, burst: 8 },
  cur:    { fields: { x: 'num', z: 'num', k: '?str:12' }, rate: 6, burst: 12 },
  kick:   { fields: { pid: 'str:8' }, rate: 1, burst: 3 },
});

function typeOk(v, type) {
  for (const t of type.split('|')) {
    if (t === 'int' && Number.isInteger(v)) return true;
    if (t === 'num' && typeof v === 'number' && Number.isFinite(v)) return true;
    if (t === 'bool' && typeof v === 'boolean') return true;
    if (t === 'obj' && v && typeof v === 'object' && !Array.isArray(v) && !ArrayBuffer.isView(v)) return true;
    if (t.startsWith('arr:') && Array.isArray(v) && v.length <= +t.slice(4) && v.every(x => Number.isInteger(x) || (typeof x === 'string' && x.length <= 8))) return true;
    if (t.startsWith('str:') && typeof v === 'string' && v.length <= +t.slice(4)) return true;
  }
  return false;
}
/** null when the message is well formed, else a short reason. `save` (a Uint8Array) may ride only on a binary create. */
export function validate(msg, { binary = false } = {}) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.t !== 'string') return 'shape';
  const spec = Object.hasOwn(CLIENT_MSGS, msg.t) && CLIENT_MSGS[msg.t];
  if (!spec) return 'type';
  if (binary && msg.t !== 'create') return 'binary';
  for (const k of Object.keys(msg)) {
    if (k === 't') continue;
    if (k === 'save' && binary && msg.save instanceof Uint8Array) continue;
    if (!(k in spec.fields)) return 'extra:' + k;
  }
  if (binary && !(msg.save instanceof Uint8Array)) return 'field:save';
  for (const [k, type] of Object.entries(spec.fields)) {
    const opt = type[0] === '?', v = msg[k];
    if (v === undefined || v === null) { if (opt) continue; return 'field:' + k; }
    if (!typeOk(v, opt ? type.slice(1) : type)) return 'field:' + k;
  }
  if (msg.t === 'cmd') {
    if (typeof msg.cmd.type !== 'string' || msg.cmd.type.length > 16) return 'cmd';
    if (JSON.stringify(msg.cmd).length > 12000) return 'cmd-size';
  }
  return null;
}
export function parseFrame(data) {
  if (typeof data !== 'string') return { bad: 'binary' };
  if (data.length > MAX_FRAME) return { bad: 'size' };
  let msg; try { msg = JSON.parse(data); } catch { return { bad: 'json' }; }
  const why = validate(msg);
  return why ? { bad: why } : { msg };
}
/** A token bucket per message type for one socket: take(type) is false when that type comes too fast. */
export function createBuckets(now) {
  const b = new Map();
  return { take(type) {
    const spec = CLIENT_MSGS[type]; if (!spec) return false;
    const t = now(); let s = b.get(type); if (!s) { s = { n: spec.burst, at: t }; b.set(type, s); }
    s.n = Math.min(spec.burst, s.n + (t - s.at) / 1000 * spec.rate); s.at = t;
    if (s.n < 1) return false; s.n -= 1; return true;
  } };
}

// ------------------------------------------------------------------------------------------------ binary packing
// One frame: [u32 head length][head: JSON, UTF-8][padding to 8][each typed array's bytes, each padded to 8].
// In the head every typed array is { "$ta": [type, byte offset, length] }; unpack() gives them back as views on the
// frame (no copies). Same machine order both ends (little-endian everywhere we run).
const TA = [Uint8Array, Int32Array, Float32Array, Uint16Array, Int8Array, Uint32Array, Float64Array, Int16Array, Uint8ClampedArray];
const TA_NAME = TA.map(T => T.name);
const pad8 = n => (n + 7) & ~7;
const enc = new TextEncoder(), dec = new TextDecoder();

export function pack(obj) {
  const parts = []; let off = 0;
  const head = JSON.stringify(obj, (k, v) => {
    if (!ArrayBuffer.isView(v) || v instanceof DataView) return v;
    const type = TA_NAME.indexOf(v.constructor.name);
    if (type < 0) return Array.from(v);
    const at = off; parts.push(v); off = pad8(off + v.byteLength);
    return { $ta: [type, at, v.length] };
  });
  const hb = enc.encode(head), base = pad8(4 + hb.length);
  const out = new Uint8Array(base + off);
  new DataView(out.buffer).setUint32(0, hb.length, true);
  out.set(hb, 4);
  let at = base;
  for (const v of parts) { out.set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), at); at = pad8(at + v.byteLength); }
  return out;
}
/** A frame back to the object. `data`: ArrayBuffer or Uint8Array (a node Buffer is copied once so views line up). */
export function unpack(data) {
  let u8 = data instanceof ArrayBuffer ? new Uint8Array(data) : data;
  if (u8.byteOffset % 8) u8 = u8.slice();
  if (u8.byteLength < 4) throw new Error('short frame');
  const len = new DataView(u8.buffer, u8.byteOffset, 4).getUint32(0, true);
  if (4 + len > u8.byteLength) throw new Error('bad frame');
  const base = pad8(4 + len), buf = u8.buffer, start = u8.byteOffset + base, end = u8.byteOffset + u8.byteLength;
  return JSON.parse(dec.decode(u8.subarray(4, 4 + len)), (k, v) => {
    if (!v || typeof v !== 'object' || !Array.isArray(v.$ta)) return v;
    const [type, at, n] = v.$ta, T = TA[type];
    if (!T || !Number.isInteger(at) || !Number.isInteger(n) || at % 8 || start + at + n * T.BYTES_PER_ELEMENT > end) throw new Error('bad array');
    return new T(buf, start + at, n);
  });
}

// ------------------------------------------------------------------------------------------------ where the room server is
/** ?server=… wins; the live site through its own address; on the LAN the page servers' ports pair with the room servers'
 *  (8400 stable → 8752, 8442 → wss 8753; 8401 dev → 8750, 8441 → wss 8751). */
export function serverUrl(loc = globalThis.location) {
  const q = new URLSearchParams(loc.search).get('server'); if (q) return q;
  if (/(^|\.)games\.radgh\.com$/.test(loc.hostname)) return `wss://${loc.host}/ws/railbloom`;
  const secure = loc.protocol === 'https:', stable = ['8400', '8442'].includes(loc.port);
  return `${secure ? 'wss' : 'ws'}://${loc.hostname || 'localhost'}:${secure ? (stable ? PORTS.stableTls : PORTS.devTls) : (stable ? PORTS.stable : PORTS.dev)}/ws`;
}
const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window */ } },
};
/** The regions this browser has been in (newest first): the lobby asks the server about these too. */
export function rememberRegion(code, name) {
  let list = []; try { list = JSON.parse(store.get(GAMES_KEY, '[]')); } catch { list = []; }
  list = [{ code, name: name || null, at: Date.now() }, ...list.filter(g => g.code !== code)].slice(0, 24);
  store.set(GAMES_KEY, JSON.stringify(list));
}
export const rememberedRegions = () => { try { return JSON.parse(store.get(GAMES_KEY, '[]')); } catch { return []; } };

/** A save (the sim's save() object) → bytes for a binary create: gzipped where the browser can. */
async function saveBytes(save) {
  const raw = enc.encode(JSON.stringify(save));
  if (typeof CompressionStream === 'undefined') return { bytes: raw, gz: false };
  const gz = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  return { bytes: gz, gz: true };
}

// ------------------------------------------------------------------------------------------------ the remote host
let reqN = 0;                    // one request counter for the page's whole life (lessons rule 107)

export function createRemoteHost({ url = null, data = null, tuning = null, onSnap = () => {}, onChanges = () => {}, onError = () => {}, onRoom = () => {},
  getTicket = async () => null, WebSocketImpl = globalThis.WebSocket } = {}) {
  let ws = null, state = 'closed', wanted = false, tries = 0, connecting = null, pingT = null, room = null, code = null, joinAs = null;
  let pendingEnter = null, firstSnap = true;
  const handlers = new Map(), waits = new Map();
  const H = {
    kind: 'remote', url: url || serverUrl(), rtt: null, build: null, drops: 0, token: store.get(TOKEN_KEY), bytesIn: 0, account: null,
    get pid() { return room?.you ?? null; }, get state() { return state; }, get code() { return code; },
    on(type, fn) { if (!handlers.has(type)) handlers.set(type, new Set()); handlers.get(type).add(fn); return () => handlers.get(type)?.delete(fn); },
    connect, room: () => room,
    newGame, load, join, leave, command, setSpeed, save, map, cursor, kick, opt,
    list: () => askPlain({ t: 'games' }, 'games').then(m => m?.list || []),
    mine: () => askPlain({ t: 'mine', codes: rememberedRegions().map(g => g.code) }, 'mine').then(m => m?.list || []),
    step: async () => ({ ok: false, why: 'The room keeps the time' }),
    tune() { /* the room's numbers are the server's */ },
    close: () => leave(),
  };
  const emit = (type, m) => { for (const fn of [...(handlers.get(type) || [])]) { try { fn(m); } catch (e) { console.error('[railbloom together]', type, e); } } };
  const setState = s => { state = s; emit('state', s); };

  function connect() {
    wanted = true;
    if (state === 'open') return Promise.resolve();
    if (connecting) return connecting;
    connecting = new Promise((res, rej) => {
      try { ws = new WebSocketImpl(H.url); } catch (e) { connecting = null; rej(e); return; }
      ws.binaryType = 'arraybuffer';
      setState('connecting');
      const fail = setTimeout(() => { if (state !== 'open') { try { ws.close(); } catch { /* gone */ } } }, 10000);
      ws.onopen = async () => {
        let ticket = null; try { ticket = await Promise.race([getTicket(), new Promise(r => setTimeout(() => r(null), 1500))]); } catch { ticket = null; }
        raw({ t: 'hello', v: PROTOCOL, ...(H.token ? { token: H.token } : {}), ...(ticket ? { ticket } : {}) });
      };
      ws.onmessage = ev => {
        if (typeof ev.data !== 'string') { H.bytesIn += ev.data.byteLength; let m; try { m = unpack(ev.data); } catch (e) { onError('A broken frame from the room: ' + e.message); return; } onBinary(m); return; }
        H.bytesIn += ev.data.length;
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (m.t === 'welcome') {
          clearTimeout(fail); tries = 0; H.build = m.build; connecting = null;
          if (m.token !== H.token) { H.token = m.token; store.set(TOKEN_KEY, m.token); }
          setState('open');
          clearInterval(pingT); pingT = setInterval(() => send({ t: 'ping', at: performance.now() }), 5000);
          if (code) raw({ t: 'join', code, ...(joinAs ? { pname: joinAs } : {}) });     // back after a drop or a restart: the same seat
          emit('open', m); res();
          return;
        }
        if (m.t === 'pong') { H.rtt = Math.round(performance.now() - m.at); emit('rtt', H.rtt); return; }
        if (m.t === 'res') { const w = waits.get(m.ref); if (w) { waits.delete(m.ref); w(m.r); } return; }
        if (m.t === 'save') { const w = waits.get(m.ref); if (w) { waits.delete(m.ref); w(m.data); } return; }
        if (m.t === 'account') H.account = m.name;
        if (m.t === 'room') { const was = room; room = m; code = m.code; rememberRegion(m.code, m.name); onRoom(m, was); }
        if (m.t === 'left' || m.t === 'kicked') { code = null; room = null; }
        if (m.t === 'err') {
          if (m.code === 'version') wanted = false;
          if (pendingEnter && ['join', 'noroom', 'full', 'create', 'version', 'save', 'kicked'].includes(m.code)) { const p = pendingEnter; pendingEnter = null; p({ ok: false, why: m.msg }); }
          else if (['join', 'noroom', 'full', 'kicked'].includes(m.code)) { code = null; room = null; }       // an automatic rejoin refused
        }
        emit(m.t, m);
      };
      ws.onclose = (ev) => {
        clearTimeout(fail); clearInterval(pingT);
        const was = state; connecting = null;
        if (was === 'open') H.drops++;
        setState('closed');
        for (const w of waits.values()) w(null); waits.clear();
        if (ev?.code === 1012) emit('restart', {});
        emit('close', { was, code: ev?.code });
        if (was !== 'open') rej(new Error('closed'));
        if (wanted) {                                  // a drop or a restart: try again (1, 2, 4… s, up to 10 s)
          const wait = Math.min(10000, 1000 * 2 ** tries++);
          setTimeout(() => { if (wanted && state === 'closed') connect().catch(() => {}); }, wait);
        }
      };
      ws.onerror = () => {};
    });
    return connecting;
  }
  function onBinary(m) {
    if (m.t === 'snap') {
      const rejoin = !firstSnap; firstSnap = false;
      onSnap(m.snap, { rejoin });
      if (pendingEnter) { const p = pendingEnter; pendingEnter = null; p({ ok: true, code }); }
    } else if (m.t === 'chg') onChanges(m.chg);
    else if (m.t === 'map') { const w = waits.get(m.ref); if (w) { waits.delete(m.ref); w(m.data); } }
  }
  function raw(obj) { if (ws?.readyState === 1) ws.send(JSON.stringify(obj)); }
  function send(obj) { if (state === 'open') raw(obj); }
  /** A request answered by { t: 'res' | 'save' | 'map', ref } (null when the line drops first). */
  function ask(obj) { return new Promise(r => { if (state !== 'open') return r(null); const ref = ++reqN; waits.set(ref, r); raw({ ...obj, ref }); }); }
  /** A request answered by a message of type `type` (the lists). */
  async function askPlain(obj, type) {
    try { await connect(); } catch { return null; }
    return new Promise(r => { const off = H.on(type, m => { off(); clearTimeout(t); r(m); }); const t = setTimeout(() => { off(); r(null); }, 6000); send(obj); });
  }
  /** Into a room: resolves when its world has come (the snapshot) or the room said no. */
  async function enter(msg, bin = null) {
    try { await connect(); } catch { return { ok: false, why: 'The game server cannot be reached right now. Solo play works as always.' }; }
    return new Promise(res => {
      pendingEnter?.({ ok: false, why: 'Replaced' });
      pendingEnter = res; firstSnap = true;
      if (bin) { if (ws?.readyState === 1) ws.send(bin); } else send(msg);
      setTimeout(() => { if (pendingEnter === res) { pendingEnter = null; res({ ok: false, why: 'The room did not answer. Try again in a moment.' }); } }, 30000);
    });
  }
  const hostOpts = (o = {}) => {
    const out = { t: 'create', kind: o.kind || 'valley', seed: Math.floor(+o.seed || 1), shared: !!o.shared, speedBy: o.speedBy === 'anyone' ? 'anyone' : 'host', public: !!o.public, seats: Math.max(2, Math.min(MAX_SEATS, Math.floor(+o.seats || MAX_SEATS))) };
    const name = cleanName(o.name, 28), pname = cleanName(o.pname ?? o.players?.[0]?.name, 24);
    if (name) out.name = name; if (pname) { out.pname = pname; joinAs = pname; }
    return out;
  };
  function newGame(opts = {}) { code = null; return enter(hostOpts(opts)); }
  async function load(saveObj, opts = {}) {
    code = null;
    const { bytes, gz } = await saveBytes(saveObj);
    if (bytes.byteLength > MAX_UPLOAD) return { ok: false, why: 'That save is too big to share.' };
    return enter(null, pack({ ...hostOpts({ seed: saveObj?.seed, kind: saveObj?.kind, ...opts }), gz, save: bytes }));
  }
  function join(c, { pname = null } = {}) {
    const cc = cleanCode(c);
    if (!cc) return Promise.resolve({ ok: false, why: 'A region code is four letters.' });
    const n = cleanName(pname, 24); joinAs = n;
    code = null;
    return enter({ t: 'join', code: cc, ...(n ? { pname: n } : {}) });
  }
  function leave() { wanted = false; if (state === 'open') raw({ t: 'leave' }); code = null; room = null; try { ws?.close(); } catch { /* gone */ } setState('closed'); }
  async function command(cmd) {
    const r = await ask({ t: 'cmd', cmd });
    return r || { ok: false, why: 'The connection dropped — try again in a moment' };
  }
  /** Asks the room; refused here at once when only the host sets the speed. */
  function setSpeed(s) {
    s = Math.max(0, Math.min(4, +s || 0));
    if (!room) return;
    if (room.host !== room.you && room.options?.speedBy !== 'anyone') { if (s !== room.speed) emit('refused', { why: 'Only the host sets the speed in this region' }); return; }
    send({ t: 'speed', s });
  }
  async function save() { return ask({ t: 'save' }); }
  function map(name) { return ask({ t: 'map', name }).then(d => d || new Uint8Array(0)); }
  function cursor(x, z, k = null) { send({ t: 'cur', x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, ...(k ? { k: String(k).slice(0, 12) } : {}) }); }
  function kick(pid) { send({ t: 'kick', pid }); }
  function opt(key, value) { send({ t: 'opt', key, value }); }
  return H;
}
