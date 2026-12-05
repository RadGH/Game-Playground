// Planet Kit — the multiplayer client (M5): one socket to server/server.mjs. Works in a browser and in node 22 (its
// built-in WebSocket: the tests and the soak bots use this same file).
//
//   const net = createNet({ url, name, colour, fingerprint, moonState })   (fingerprint: worldFingerprint(...).fp;
//                                                                          moonState: sys.moonState — for drawing others
//                                                                          across the planet → moon boundary)
//   const room = await net.create({ st: flight.ship.t })   // a new room; its clock starts at your sim time
//   const room = await net.join('ABCD')                   // → { code, id, name, colour, st, players }
//   net.send(state)              every frame is fine: sent at most net.sendHz a second, only what changed (netcodec.js)
//   net.event('boarded', data?)  boarded · left-ship · landed · took-off · splash · reset (before a jump) · crash · wave
//   net.serverTime()             the room's sim time now (seconds) — the world clock: set ship.t from it
//   net.others(renderDelay?)     [{ id, name, colour, tier, away, state }] drawn ~120 ms in the past (state: dequantise
//                                shape + world, planet-centred); far players later, map dots in net.blips
//   net.players                  Map id → { id, name, colour, away, tier, interp, latest }
//   net.blips                    Map id → { body, mode, p (body-centred, ~100 m), at }
//   net.on('join' | 'leave' | 'away' | 'event' | 'error' | 'close' | 'room' | 'rate' | 'reconnecting' | 'reconnected', fn)
//                                'reconnecting' { attempt, inMs }: the socket dropped while in a room; it tries again after
//                                1, 2, 4, 8, 15, 15 … s, says hello with the same token and rejoins the same room (the
//                                server keeps the seat 60 s: same id), then sends the latest state again → 'reconnected'
//                                { code, id, attempts }. It gives up after net.retry.max tries (or when the room is gone)
//                                → 'close'. net.reconnecting is true in between.
//   net.stats                    { bytesIn, bytesOut (per second, this page), rtt (ms), server: { in, out, wireIn, wireOut } }
//   net.inviteLink(code?)        …/planetkit/?room=CODE (from wherever the page was opened)
//   await net.qrSvg(code?)       the invite link as a QR picture (SVG text; the shared QR helper)
//   net.leave() · net.close()
// In a room there is no time speed-up: net.noWarp is true; send() refuses a state with warp > 1 (and so does the server).
import { PROTOCOL, quantise, dequantise, diffRecord, applyRow, createInterp, TIERS, STEP_HZ } from './netcodec.js';

/** The server address for this page: same host, 8700 (ws) or 8701 (wss on the https pages). */
export function defaultUrl(loc = globalThis.location) {
  if (!loc) return 'ws://127.0.0.1:8700/ws';
  if (/games\.radgh\.com$/.test(loc.hostname)) return `wss://${loc.host}/ws/planetkit`;
  return loc.protocol === 'https:' ? `wss://${loc.hostname}:8701/ws` : `ws://${loc.hostname}:8700/ws`;
}
/** The room code in the page's address (?room=ABCD), or null. */
export const roomFromUrl = (loc = globalThis.location) => { try { return new URL(loc.href).searchParams.get('room')?.toUpperCase() || null; } catch { return null; } };

export function createNet({ url = defaultUrl(), name = 'Traveller', colour = null, fingerprint, moonState, delay = 0.12, maxExtrap = 0.25, sendHz = STEP_HZ, WebSocketImpl = globalThis.WebSocket, token = null, retry = { delays: [1, 2, 4, 8, 15], max: 30 } } = {}) {
  const nowS = () => performance.now() / 1000;
  const handlers = new Map();
  const emit = (type, d) => { for (const f of handlers.get(type) || []) { try { f(d); } catch (e) { console.error(e); } } };
  const players = new Map(), blips = new Map();
  const stats = { bytesIn: 0, bytesOut: 0, rtt: 0, server: null, totalIn: 0, totalOut: 0 };
  const meter = { in: 0, out: 0, at: nowS() };
  let ws = null, opened = null, me = null, room = null, welcome = null;
  let clock = { offset: null, bestRtt: Infinity, samples: [] };
  let lastSent = null, lastSendAt = 0, pending = null, flushTimer = null, pingTimer = null, wantHz = sendHz;
  const waiting = [];                       // [{ types, resolve, reject }]
  let latest = null, closedByUs = false, again = null;   // again: { code, attempt, timer } while reconnecting

  function raw(m) { if (!ws || ws.readyState !== 1) return false; const s = JSON.stringify(m); stats.totalOut += s.length; meter.out += s.length; ws.send(s); return true; }
  function expect(types) { return new Promise((resolve, reject) => waiting.push({ types, resolve, reject })); }
  function settle(m) {
    for (let i = 0; i < waiting.length; i++) {
      const w = waiting[i];
      if (w.types.includes(m.t)) { waiting.splice(i, 1); if (m.t === 'err') { const e = new Error(m.text); e.code = m.code; w.reject(e); } else w.resolve(m); return true; }
    }
    return false;
  }

  function connect() {
    if (opened) return opened;
    opened = new Promise((resolve, reject) => {
      ws = new WebSocketImpl(url);
      ws.addEventListener('open', () => { raw({ t: 'hello', v: PROTOCOL, name, colour: colour || undefined, fp: fingerprint, token: token || undefined }); });
      ws.addEventListener('message', e => onMessage(typeof e.data === 'string' ? e.data : String(e.data)));
      ws.addEventListener('close', ev => {
        clearInterval(pingTimer); clearTimeout(flushTimer);
        for (const w of waiting.splice(0)) w.reject(Object.assign(new Error('closed'), { code: 'closed' }));
        reject(Object.assign(new Error('closed'), { code: 'closed' }));
        opened = null;
        // dropped while in a room (not by us): keep the room and its players, try again with the same token
        if (room && !closedByUs && ev.code !== 4001) { reconnect(); return; }
        room = null; emit('close', { code: ev.code, reason: ev.reason });
      });
      ws.addEventListener('error', () => {});
      waiting.push({ types: ['welcome', 'err'], resolve: m => { welcome = m; token = m.token; startPings(); resolve(m); }, reject });
    });
    return opened;
  }
  function reconnect() {
    if (!again) again = { code: room.code, attempt: 0, timer: null };
    if (again.attempt >= retry.max) { const code = again.code; again = null; room = null; emit('close', { code: 1006, reason: 'gave up', room: code }); return; }
    const inMs = Math.min(15, retry.delays[Math.min(again.attempt, retry.delays.length - 1)]) * 1000;
    again.attempt++;
    emit('reconnecting', { attempt: again.attempt, inMs, code: again.code });
    again.timer = setTimeout(async () => {
      if (!again || closedByUs) return;
      try {
        await connect();
        const p = expect(['room', 'err']); raw({ t: 'join', code: again.code });
        const m = await p;
        const n = again.attempt; again = null;
        if (latest) { pending = latest; lastSendAt = 0; flush(); }   // the latest state again (the server forgot nothing, but whole)
        emit('reconnected', { code: m.code, id: m.id, attempts: n });
      } catch (e) {
        if (!again) return;
        if (e.code === 'no-room' || e.code === 'full' || e.code === 'fingerprint' || e.code === 'version') { again = null; room = null; emit('error', { code: e.code, text: e.message }); emit('close', { code: 4000, reason: e.code }); return; }
        // 'closed': the socket's close handler has already planned the next try. Anything else: drop this socket,
        // and its close handler plans the next one.
        if (e.code !== 'closed') { try { ws?.close(); } catch { /* gone */ } }
      }
    }, inMs);
  }
  function startPings() {
    let n = 0;
    const ping = () => raw({ t: 'ping', at: Math.round(performance.now() * 10) / 10 });
    ping();
    pingTimer = setInterval(() => { n++; if (n < 6 || n % 4 === 0) ping(); }, 500);   // quick at first, then every 2 s
  }

  function onMessage(text) {
    stats.totalIn += text.length; meter.in += text.length;
    let m; try { m = JSON.parse(text); } catch { return; }
    switch (m.t) {
      case 'pong': {
        const t = performance.now(), rtt = t - m.at;
        stats.rtt = Math.round(rtt);
        if (m.st != null) {
          // the room clock: keep the offsets from the quickest replies (least delayed), smoothed
          clock.samples.push({ rtt, off: m.st + rtt / 2000 - t / 1000 });
          if (clock.samples.length > 8) clock.samples.shift();
          const best = clock.samples.reduce((a, b) => (b.rtt < a.rtt ? b : a));
          clock.offset = clock.offset == null ? best.off : clock.offset + (best.off - clock.offset) * 0.25;
        }
        return;
      }
      case 'room': {
        room = { code: m.code, link: inviteLink(m.code), max: m.max };
        me = { id: m.id, name: m.name, colour: m.colour };
        clock = { offset: m.st - nowS(), bestRtt: Infinity, samples: [] };
        players.clear(); blips.clear(); lastSent = null;
        for (const p of m.players) if (p.id !== m.id) addPlayer(p);
        settle(m); emit('room', { ...room, me, players: [...players.values()] });
        return;
      }
      case 'join': { const P = addPlayer(m.p); emit('join', P); return; }
      case 'leave': { const P = players.get(m.id); players.delete(m.id); blips.delete(m.id); if (P) emit('leave', { ...P, why: m.why }); return; }
      case 'away': { const P = players.get(m.id); if (P) { P.away = true; emit('away', P); } return; }
      case 's': {
        for (const row of m.e) {
          const P = players.get(row.i) || addPlayer({ id: row.i, name: '?', colour: '#ffffff' });
          P.away = false;
          const { i, tr, ...r } = row; void i;
          if (tr != null) P.tier = tr;
          if (Object.keys(r).length) { P.Q = applyRow(P.Q, r); P.latest = dequantise(P.Q); }
          if (P.Q) P.interp.push(m.st, P.latest);
          blips.delete(row.i);
        }
        for (const id of m.g || []) { const P = players.get(id); if (P) { P.Q = null; P.interp.clear(); P.tier = 3; } }
        return;
      }
      case 'bl': {
        const t = serverTime();
        for (const b of m.e) blips.set(b.i, { body: ['planet', 'moon'][b.b], mode: ['ship', 'walk', 'camera'][b.m], p: b.p.map(v => v * 100), at: t });
        return;
      }
      case 'rate': wantHz = Math.min(sendHz, m.hz); emit('rate', wantHz); return;
      case 'bw': stats.server = { in: m.in, out: m.out, wireIn: m.wireIn, wireOut: m.wireOut }; return;
      case 'ev': emit('event', { id: m.id, e: m.e, d: m.d, st: m.st, player: players.get(m.id) || null }); return;
      case 'err':
        if (m.code === 'refused') refused();
        if (!settle(m)) emit('error', m); return;
      default: settle(m);
    }
  }
  // The server refused a state (moved too far: a jump whose reset came too late, a long stall). An honest page heals by
  // itself: the next state goes whole; if refusals keep coming for over a second, a 'reset' event (at most every 3.5 s,
  // the server allows one every 3) lets the next state through. A landed ship that never changes would otherwise stay
  // wherever the server last accepted it.
  let refusedSince = 0, lastAutoReset = -1e9;
  function refused() {
    const t = nowS();
    lastSent = null;
    if (!refusedSince || t - refusedSince > 5) refusedSince = t;
    else if (t - refusedSince > 1 && t - lastAutoReset > 3.5) { lastAutoReset = t; refusedSince = 0; raw({ t: 'ev', e: 'reset', d: { auto: true } }); }
    if (latest && !flushTimer) flushTimer = setTimeout(() => { flushTimer = null; if (latest && !pending) pending = latest; flush(); }, 250);
  }
  function addPlayer(p) {
    let P = players.get(p.id);
    if (!P) { P = { id: p.id, name: p.name, colour: p.colour, away: !!p.away, tier: 0, Q: null, latest: null, interp: createInterp({ moonState, maxExtrap }), delay }; players.set(p.id, P); }
    else Object.assign(P, { name: p.name, colour: p.colour });
    return P;
  }

  /** The room's sim time now (seconds). Before a room: null. */
  function serverTime() { return clock.offset == null ? null : nowS() + clock.offset; }

  function send(state) {
    if (!room) return false;
    if (!(state.warp != null && state.warp > 1)) latest = state;
    if (state.warp != null && state.warp > 1) { emit('error', { code: 'warp', text: 'Time speed-up is off in multiplayer.' }); return false; }
    pending = state;
    const t = nowS(), gap = 1 / wantHz;
    if (t - lastSendAt >= gap) flush();
    else if (!flushTimer) flushTimer = setTimeout(flush, Math.max(0, (lastSendAt + gap - t) * 1000));
    return true;
  }
  function flush() {
    clearTimeout(flushTimer); flushTimer = null;
    if (!pending || !room) return;
    const Q = quantise(pending); pending = null;
    const row = diffRecord(lastSent, Q);
    lastSendAt = nowS();
    if (!row) return;
    if (raw({ t: 'st', ...row })) lastSent = Q;
  }

  /** Everyone else, drawn at the server's time minus the buffer (far tiers get a longer buffer: they update slower). */
  function others(renderDelay = delay) {
    const now = serverTime(); if (now == null) return [];
    const out = [];
    for (const P of players.values()) {
      if (!P.Q) continue;
      const want = renderDelay + (P.tier > 0 ? 1.2 / (STEP_HZ / TIERS[Math.min(P.tier, 2)].div) : 0);
      if (!P.delaySet) { P.delay = want; P.delaySet = true; }
      else P.delay += (want - P.delay) * 0.05;               // ease: a tier change never steps time backwards at once
      const state = P.interp.sample(now - P.delay);
      if (state) out.push({ id: P.id, name: P.name, colour: P.colour, tier: P.tier, away: P.away, state });
    }
    return out;
  }

  function inviteLink(code = room?.code) {
    const loc = globalThis.location;
    const base = loc ? `${loc.origin}${loc.pathname}` : 'http://localhost:8401/planetkit/';
    return `${base}?room=${code}`;
  }
  async function qrSvg(code = room?.code) {
    const { qrSvg: make } = await import('../../shared/rgs-signin.js');
    return make(inviteLink(code));
  }

  // bytes per second, measured each second
  const meterTimer = setInterval(() => { const t = nowS(), dt = t - meter.at; stats.bytesIn = Math.round(meter.in / dt); stats.bytesOut = Math.round(meter.out / dt); meter.in = 0; meter.out = 0; meter.at = t; }, 1000);
  meterTimer.unref?.();

  return {
    connect,
    async create({ st = 0, public: pub = false } = {}) { await connect(); const p = expect(['room', 'err']); raw({ t: 'create', st, public: pub }); return p; },
    async join(code) { await connect(); const p = expect(['room', 'err']); raw({ t: 'join', code: String(code || '').toUpperCase() }); return p; },
    leave() { if (again) { clearTimeout(again.timer); again = null; } raw({ t: 'leave' }); room = null; latest = null; players.clear(); blips.clear(); lastSent = null; },
    send, flush, event(e, d) { if (room) raw({ t: 'ev', e, d: d || undefined }); },
    serverTime, others, inviteLink, qrSvg,
    on(type, fn) { if (!handlers.has(type)) handlers.set(type, []); handlers.get(type).push(fn); return () => handlers.set(type, handlers.get(type).filter(f => f !== fn)); },
    close() { closedByUs = true; if (again) { clearTimeout(again.timer); again = null; } clearInterval(meterTimer); clearInterval(pingTimer); clearTimeout(flushTimer); try { ws?.close(1000); } catch { /* gone */ } },
    get me() { return me; }, get room() { return room; }, get players() { return players; }, get blips() { return blips; },
    get stats() { return stats; }, get noWarp() { return !!room; }, get sendHz() { return wantHz; }, get welcome() { return welcome; }, get token() { return token; },
    get open() { return !!ws && ws.readyState === 1; },
    get reconnecting() { return !!again; }, get retry() { return retry; },
    /** for tests: send a raw message */
    _raw: raw,
  };
}
