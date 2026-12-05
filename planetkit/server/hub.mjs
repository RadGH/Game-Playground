// Planet Kit — the multiplayer front desk and rooms (M5). Pure apart from what it is handed: server.mjs wires real
// sockets to it, the tests drive it with fake sockets and a fake clock.
//
//   const hub = createHub({ sys, fingerprint, now, rand, log })
//   const h = hub.accept({ send, wire })     one per socket: h.message(text), h.close()
//   hub.step()                                 20 times a second: snapshots out (interest tiers), bandwidth, rooms
//   hub.status()                               rooms, players, bytes per second per player
//
// The server owns: the world clock (each room's sim time, from which the moon's position follows), who is in which
// room, and which states are accepted (speed sanity, known bodies, no time speed-up, a teleport only after a reset).
// Each browser flies / walks its own player (the sim runs there) and sends its state; the server checks it, then
// sends every other player only what changed, as often as their distance and height call for.
import {
  PROTOCOL, STEP_HZ, MAX_PLAYERS, EMPTY_ROOM_MS, AWAY_MS, PALETTE, MODES, BODY_IDS, MAX_SPEED, TELEPORT_GAP_S, TIERS, TIER, EVENTS,
  parseFrame, createBuckets, cleanCode, newCode, cleanName, cleanColour, applyRow, dequantise, diffRecord, tierFor, worldOf,
} from '../js/netcodec.js';

export function createHub({ sys, fingerprint, now = () => Date.now(), rand = Math.random, log = () => {} }) {
  const rooms = new Map();                 // code → room
  const tokens = new Map();                // token → { code, id, until }
  const stats = { sockets: 0, bad: 0, limited: 0, refused: 0, roomsMade: 0 };
  let tick = 0;
  const ms = t => sys.moonState(t);
  const bytes = s => (typeof s === 'string' ? Buffer.byteLength(s) : s.length);
  const newToken = () => { let s = ''; for (let i = 0; i < 24; i++) s += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rand() * 36)]; return s; };

  // ---------------------------------------------------------------- rooms and their clocks
  function makeRoom(t0, isPublic) {
    let code; do code = newCode(rand); while (rooms.has(code));
    const R = { code, t0, start: now(), players: new Map(), nextId: 1, emptySince: null, public: !!isPublic };
    rooms.set(code, R); stats.roomsMade++;
    log('room.new', { code, t0 });
    return R;
  }
  /** The room's sim time now (seconds): the moon is where moonState(this) says. Never sped up. */
  const roomTime = R => R.t0 + (now() - R.start) / 1000;

  function roster(R) { return [...R.players.values()].map(P => ({ id: P.id, name: P.name, colour: P.colour, away: !!P.awayUntil })); }
  function toRoom(R, msg, except = null) { const text = JSON.stringify(msg); for (const P of R.players.values()) if (P !== except && P.conn) P.conn.out(text); }

  // ---------------------------------------------------------------- one socket
  function accept({ send, wire = null }) {
    stats.sockets++;
    const C = { hello: false, name: null, colour: null, token: null, room: null, player: null, buckets: createBuckets(now), bytesIn: 0, bytesOut: 0, wire, open: true };
    C.out = text => { if (!C.open) return; C.bytesOut += bytes(text); if (C.player) C.player.bytesOut += bytes(text); send(text); };
    const reply = m => C.out(JSON.stringify(m));
    const err = (code, text) => { stats.refused++; reply({ t: 'err', code, text }); };

    function hello(m) {
      if (m.v !== PROTOCOL) return err('version', 'This page is a different version from the server. Reload the page.');
      if (m.fp !== fingerprint) { err('fingerprint', "This page's world doesn't match the server's (a different planet). Reload the page; if it still happens, the server needs the same update as the page."); C.closeAfter = true; return; }
      C.hello = true;
      C.name = cleanName(m.name) || 'Traveller';
      C.colour = cleanColour(m.colour);
      C.token = typeof m.token === 'string' && /^[a-z0-9]{24}$/.test(m.token) ? m.token : newToken();
      reply({ t: 'welcome', v: PROTOCOL, token: C.token, hz: STEP_HZ, tiers: TIERS.map(T => STEP_HZ / T.div) });
    }
    function seat(R, rejoin = null) {
      let P = rejoin;
      // back after a drop: the page starts from nothing (players cleared, deltas from scratch), so send it everyone whole
      if (P) { P.conn = C; P.awayUntil = 0; P.sentTo.clear(); P.tierOf.clear(); P.base = null; P.wantHz = 0; }
      else {
        const used = new Set([...R.players.values()].map(p => p.colour));
        const colour = C.colour && !used.has(C.colour) ? C.colour : PALETTE.find(c => !used.has(c)) || C.colour || PALETTE[0];
        P = { id: R.nextId++, name: C.name, colour, conn: C, rec: null, base: null, accepted: null, acceptedAt: 0, freeJumpUntil: 0, lastJump: -1e9,
          tierOf: new Map(), sentTo: new Map(), bytesIn: 0, bytesOut: 0, rateIn: 0, rateOut: 0, mark: { in: 0, out: 0, at: now() }, wantHz: STEP_HZ, strikes: 0, awayUntil: 0 };
        R.players.set(P.id, P);
      }
      C.room = R; C.player = P; R.emptySince = null;
      tokens.set(C.token, { code: R.code, id: P.id });
      reply({ t: 'room', code: R.code, id: P.id, name: P.name, colour: P.colour, st: roomTime(R), players: roster(R), max: MAX_PLAYERS });
      toRoom(R, { t: 'join', p: { id: P.id, name: P.name, colour: P.colour } }, P);
      log('room.join', { code: R.code, id: P.id, rejoin: !!rejoin });
    }
    function leaveRoom(why = 'left') {
      const R = C.room, P = C.player; if (!R || !P) return;
      R.players.delete(P.id);
      for (const Q of R.players.values()) { Q.sentTo.delete(P.id); Q.tierOf.delete(P.id); }
      toRoom(R, { t: 'leave', id: P.id, why });
      if (!R.players.size) R.emptySince = now();
      C.room = null; C.player = null;
      tokens.delete(C.token);
    }
    function state(m) {
      const R = C.room, P = C.player; if (!R || !P) return;
      if (m.w != null && m.w > 1) return err('warp', 'Time speed-up is off in multiplayer: everyone shares one clock.');
      const { w, t: _t, ...row } = m; void w; void _t;
      let Q;
      try { Q = applyRow(P.base, row); } catch { stats.bad++; return; }
      // the client's deltas are counted from what it SENT, accepted or not: keep that baseline in step
      if (!Q.p || Q.p.length !== 3 || Q.b < 0 || Q.b >= BODY_IDS.length || Q.m < 0 || Q.m >= MODES.length || (Q.v && Q.v.length !== 3) || (Q.q && Q.q.length !== 4)) { P.base = null; return err('state', 'That state could not be read.'); }
      P.base = Q;
      const st = dequantise(Q), t = roomTime(R);
      const why = check(P, st, t);
      if (why) { P.strikes++; reply({ t: 'err', code: 'refused', text: why, last: P.accepted ? { body: P.accepted.st.body, p: P.accepted.st.p } : null }); stats.refused++; return; }
      P.accepted = { Q, st, world: worldOf(st.body, st.p, t, ms) }; P.acceptedAt = t;
    }
    /** null when the state is believable, else why not (plain words). */
    function check(P, st, t) {
      const B = sys.bodies[st.body]; if (!B) return 'Unknown body.';
      const r = Math.hypot(...st.p);
      const lo = B.R - 15000, hi = st.body === 'moon' ? sys.moon.soi * 1.05 : sys.moon.orbit.distance * 4;
      if (!(r > lo && r < hi)) return 'That position is outside the world.';
      const cap = MAX_SPEED[st.mode] || MAX_SPEED.ship;
      const sp = st.v ? Math.hypot(...st.v) : st.speed || 0;
      if (sp > cap) return 'Faster than anything here can go.';
      if (!P.accepted || t < P.freeJumpUntil) { if (P.accepted) P.freeJumpUntil = 0; return null; }
      // the distance moved against what the speeds allow: in the body's own frame (a walker on Ossel rides along with
      // it); across a body change in world positions, both with the moon where the room's clock puts it NOW (so only
      // the frame changes, not the moon's own motion)
      const prev = P.accepted.st, same = prev.body === st.body;
      const w = same ? st.p : worldOf(st.body, st.p, t, ms), a = same ? prev.p : worldOf(prev.body, prev.p, t, ms);
      const d = Math.hypot(w[0] - a[0], w[1] - a[1], w[2] - a[2]);
      const prevSp = P.accepted.st.v ? Math.hypot(...P.accepted.st.v) : P.accepted.st.speed || 0;
      const vmax = Math.max(sp, prevSp, st.mode === 'walk' ? 12 : 30) * 1.3 + 20;
      if (d > vmax * (t - P.acceptedAt + 0.5) + 15) return 'Moved further than the speed allows (send a reset event before a jump).';
      return null;
    }
    function event(m) {
      const R = C.room, P = C.player; if (!R || !P) return;
      if (!EVENTS.includes(m.e)) return;
      if (m.e === 'reset') {
        const t = roomTime(R);
        if (t - P.lastJump < TELEPORT_GAP_S) return err('reset', 'Too many resets; wait a moment.');
        // one free jump, used by the next state that arrives within 10 s (a page loading Ossel after a jump can stall for
        // a few seconds before its first state from the new place gets out)
        P.lastJump = t; P.freeJumpUntil = t + 10;
      }
      toRoom(R, { t: 'ev', id: P.id, e: m.e, d: m.d || null, st: roomTime(R) }, P);
    }

    function message(text) {
      if (!C.open) return;
      C.bytesIn += bytes(text); if (C.player) C.player.bytesIn += bytes(text);
      const r = parseFrame(text);
      if (r.bad) { stats.bad++; return; }
      const m = r.msg;
      if (!C.buckets.take(m.t)) { stats.limited++; return; }
      if (m.t === 'ping') { reply({ t: 'pong', at: m.at, st: C.room ? roomTime(C.room) : null }); return; }
      if (m.t === 'hello') return hello(m);
      if (!C.hello) return err('hello', 'Say hello first.');
      if (m.t === 'create') {
        if (C.room) leaveRoom();
        return seat(makeRoom(clampTime(m), m.public));
      }
      if (m.t === 'join') {
        const code = cleanCode(m.code), R = code && rooms.get(code);
        if (!R) return err('no-room', 'No room with that code. Check the letters, or make a new room.');
        if (C.room === R) return;
        if (C.room) leaveRoom();
        const back = tokens.get(C.token), old = back && back.code === R.code ? R.players.get(back.id) : null;
        if (!old && R.players.size >= MAX_PLAYERS) return err('full', 'That room is full.');
        return seat(R, old);
      }
      if (m.t === 'leave') { leaveRoom(); reply({ t: 'left' }); return; }
      if (m.t === 'st') return state(m);
      if (m.t === 'ev') return event(m);
    }
    function close() {
      if (!C.open) return; C.open = false;
      const R = C.room, P = C.player;
      if (R && P) {
        // keep the seat a while (a phone that sleeps comes back as the same player)
        P.conn = null; P.awayUntil = now() + AWAY_MS;
        toRoom(R, { t: 'away', id: P.id });
      }
    }
    return { message, close, get closeAfter() { return !!C.closeAfter; }, conn: C };
  }
  const clampTime = m => Math.max(0, Math.min(1e9, Number.isFinite(m.st) ? m.st : 0));

  // ---------------------------------------------------------------- 20 times a second
  function step() {
    tick++;
    const tNow = now();
    for (const [code, R] of rooms) {
      // seats kept for dropped players run out
      for (const P of [...R.players.values()]) if (P.awayUntil && tNow > P.awayUntil) {
        R.players.delete(P.id); for (const Q of R.players.values()) { Q.sentTo.delete(P.id); Q.tierOf.delete(P.id); }
        toRoom(R, { t: 'leave', id: P.id, why: 'gone' });
        for (const [k, v] of tokens) if (v.code === code && v.id === P.id) tokens.delete(k);
      }
      if (!R.players.size) { if (R.emptySince == null) R.emptySince = tNow; if (tNow - R.emptySince > EMPTY_ROOM_MS) { rooms.delete(code); log('room.closed', { code }); } continue; }
      snapshots(R);
    }
    if (tick % STEP_HZ === 0) bandwidth();
  }
  function snapshots(R) {
    const t = roomTime(R), st = Math.round(t * 1000) / 1000;
    const list = [...R.players.values()];
    // the best tier anyone sees each player at: tells that player's page how often to send (nobody near → slower)
    const best = new Map(list.map(P => [P.id, TIER.blip]));
    for (const A of list) {
      if (!A.conn) continue;
      const rows = [], gone = [], blips = [];
      for (const B of list) {
        if (B === A || !B.accepted) continue;
        const tier = A.accepted ? tierFor(A.accepted.st, B.accepted.st, sys, t) : TIER.far;
        if (tier < best.get(B.id)) best.set(B.id, tier);
        const was = A.tierOf.get(B.id);
        A.tierOf.set(B.id, tier);
        if (tier === TIER.blip) {
          if (A.sentTo.has(B.id)) { A.sentTo.delete(B.id); gone.push(B.id); }
          // a map dot: position to 100 m, every 15 s (spread over the steps by id) and at once when it drops to a dot
          if (was !== TIER.blip || (tick + B.id * 7) % TIERS[TIER.blip].div === 0) {
            const p = B.accepted.Q.p; blips.push({ i: B.id, b: B.accepted.Q.b, m: B.accepted.Q.m, p: [Math.round(p[0] / 10000), Math.round(p[1] / 10000), Math.round(p[2] / 10000)] });
          }
          continue;
        }
        const div = TIERS[tier].div;
        const due = was !== tier && (was == null || was > tier) ? true : (tick + B.id) % div === 0;   // coming closer: at once
        if (!due) continue;
        const prev = A.sentTo.get(B.id) || null;
        const row = diffRecord(prev, B.accepted.Q);
        if (was !== tier) { const r2 = row || {}; r2.tr = tier; rows.push({ i: B.id, ...r2 }); }
        else if (row) rows.push({ i: B.id, ...row });
        else continue;
        A.sentTo.set(B.id, B.accepted.Q);
      }
      if (rows.length || gone.length) A.conn.out(JSON.stringify(gone.length ? { t: 's', st, e: rows, g: gone } : { t: 's', st, e: rows }));
      if (blips.length) A.conn.out(JSON.stringify({ t: 'bl', st, e: blips }));
    }
    for (const P of list) {
      if (!P.conn) continue;
      const hz = TIERS[best.get(P.id)] ? Math.max(2, STEP_HZ / TIERS[Math.min(best.get(P.id), TIER.far)].div) : STEP_HZ;
      if (hz !== P.wantHz) { P.wantHz = hz; P.conn.out(JSON.stringify({ t: 'rate', hz })); }
    }
  }
  function bandwidth() {
    const tNow = now();
    for (const R of rooms.values()) for (const P of R.players.values()) {
      const dt = Math.max(0.001, (tNow - P.mark.at) / 1000);
      P.rateIn = (P.bytesIn - P.mark.in) / dt; P.rateOut = (P.bytesOut - P.mark.out) / dt;
      const w = P.conn?.wire?.();
      if (w) { P.wireIn = w.in; P.wireOut = w.out; P.wireRateIn = P.mark.wIn != null ? (w.in - P.mark.wIn) / dt : 0; P.wireRateOut = P.mark.wOut != null ? (w.out - P.mark.wOut) / dt : 0; }
      P.mark = { in: P.bytesIn, out: P.bytesOut, at: tNow, wIn: w?.in, wOut: w?.out };
      if (P.conn && tick % (STEP_HZ * 2) === 0) P.conn.out(JSON.stringify({ t: 'bw', in: Math.round(P.rateIn), out: Math.round(P.rateOut), wireIn: Math.round(P.wireRateIn || 0), wireOut: Math.round(P.wireRateOut || 0) }));
    }
  }

  function status() {
    let players = 0;
    const list = [...rooms.values()].map(R => {
      players += R.players.size;
      return { code: R.code, st: Math.round(roomTime(R)), players: [...R.players.values()].map(P => ({ id: P.id, name: P.name, mode: P.accepted?.st.mode || null, body: P.accepted?.st.body || null, away: !!P.awayUntil, inBps: Math.round(P.rateIn), outBps: Math.round(P.rateOut), wireInBps: Math.round(P.wireRateIn || 0), wireOutBps: Math.round(P.wireRateOut || 0), strikes: P.strikes })) };
    });
    return { rooms: rooms.size, players, ...stats, list };
  }
  return { accept, step, status, rooms, roomTime };
}
