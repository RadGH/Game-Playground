// Fellhost online: the front desk and every room. Pure apart from what it is handed (no sockets, no timers, no node):
// server/main.mjs wires it to WebSockets and a 20 Hz clock; js/net/client.js runs the SAME hub inside the page for
// offline play (a loopback "socket"); tests/net drive it both ways.
//
//   const hub = createHub({ troops, W, T, now, randomToken, build, log })
//   const h = hub.accept({ send(text) })  → h.message(text) for each frame, h.close() when the socket goes
//   hub.step()                            20 times a second: rooms, seats, the shared overworld, every battle
//   hub.status() / hub.detail()           /status and the admin feed;  hub.save() / hub.load(json)  restart
//
// Rooms: a 4-letter code (no look-alike letters), public or invite-only, mode 'world' (the shared overworld: bands meet
// you, friends within JOIN_RANGE fight beside you) or 'skirmish' (a lobby, then one field battle; bots fill both armies
// to `perSide`). The first player is the host; when the host leaves, the next seat (by join order) becomes host. A
// dropped player keeps the seat LOBBY_AWAY_MS in a lobby and MATCH_AWAY_MS once the match is on (their troops keep their
// last orders; then the bots take the slot). A room with no seats left ends. A joiner always gets in: a full room takes
// them as a watcher who gets the next free seat; a quick join finds or makes a public room.
import {
  PROTOCOL, STEP_HZ, MAX_SEATS, LOBBY_AWAY_MS, MATCH_AWAY_MS, WORLD_SEND_MS, JOIN_RANGE, SIDE_SLOTS,
  parseFrame, createBuckets, cleanCode, newCode, cleanName, cleanCompany,
} from './protocol.js';
import { createBattleHost, battleSetup } from './battle-net.js';
import { createWorldRoom } from './world-room.js';

const TICK_MS = 1000 / STEP_HZ;
export const PUBLIC_LIST_MAX = 30;

export function createHub({ troops, W, T, now = () => Date.now(), seed = 12345, randomToken = null, build = 'dev', log = () => {} }) {
  let seedN = seed >>> 0 || 1;
  const rand = () => { seedN = (Math.imul(seedN, 1664525) + 1013904223) >>> 0; return seedN / 4294967296; };
  const token = randomToken || (() => { let s = ''; for (let i = 0; i < 24; i++) s += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rand() * 36)]; return s; });
  const rooms = new Map();             // code → room
  const players = new Map();           // pid → { pid, token, name, conn, room }
  const byToken = new Map();
  const stats = { sockets: 0, bad: 0, limited: 0, rooms: 0, battles: 0, bytesOut: 0 };
  let nextPid = 1, nextBattle = 1, ticks = 0;

  const defaultCompany = () => ({ troops: { militia: T.startMilitia || 30 }, hero: { name: null, mount: true } });
  const out = (P, m) => { if (!P?.conn) return; const s = typeof m === 'string' ? m : JSON.stringify(m); stats.bytesOut += s.length; P.conn.bytes += s.length; P.conn.send(s); };

  // ------------------------------------------------------------------ rooms
  function makeRoom({ name, pub = true, mode = 'world', perSide = 300, seed: rs = null }) {
    let code; do code = newCode(rand); while (rooms.has(code));
    const R = { code, name: cleanName(name, 28) || 'Free company ' + code, public: pub !== false, mode: mode === 'skirmish' ? 'skirmish' : 'world', perSide: Math.max(20, Math.min(1000, Math.round(perSide || 300))), seed: (rs ?? Math.floor(rand() * 1e9)) >>> 0, phase: 'lobby', host: null, seats: new Map(), watchers: new Set(), world: null, battles: new Map(), joinN: 0, sent: 0, made: now() };
    if (R.mode === 'world') { R.world = createWorldRoom({ seed: R.seed, W, T, troops }); R.phase = 'play'; }
    rooms.set(code, R); stats.rooms++;
    log('room.open', { code, mode: R.mode, public: R.public });
    return R;
  }
  function roomMsg(R, pid) {
    return { t: 'room', code: R.code, name: R.name, public: R.public, mode: R.mode, phase: R.phase, perSide: R.perSide, seed: R.seed, host: R.host, you: pid, watching: R.watchers.has(pid),
      seats: [...R.seats.values()].sort((a, b) => a.n - b.n).map(s => ({ pid: s.pid, name: s.name, ready: s.ready, away: s.away != null, host: s.pid === R.host, battle: s.battle ?? null })), watchers: R.watchers.size };
  }
  const tell = R => { for (const pid of [...R.seats.keys(), ...R.watchers]) out(players.get(pid), roomMsg(R, pid)); };
  function listing() {
    const list = [];
    for (const R of rooms.values()) if (R.public) list.push({ code: R.code, name: R.name, mode: R.mode, phase: R.phase, players: R.seats.size, seats: MAX_SEATS, watchers: R.watchers.size });
    list.sort((a, b) => b.players - a.players || a.code.localeCompare(b.code));
    return list.slice(0, PUBLIC_LIST_MAX);
  }
  function closeRoom(R, why) {
    for (const [id, B] of R.battles) endBattle(R, id, B, { abandoned: true });
    for (const pid of R.watchers) { const P = players.get(pid); if (P) { P.room = null; out(P, { t: 'left', why }); } }
    rooms.delete(R.code);
    log('room.close', { code: R.code, why });
  }

  function seatIn(R, P, company) {
    const s = { pid: P.pid, name: P.name, company: cleanCompany(company, troops) || defaultCompany(), ready: false, away: null, n: R.joinN++, battle: null };
    R.seats.set(P.pid, s);
    if (!R.host) R.host = P.pid;
    P.room = R.code;
    if (R.world) R.world.addPlayer(P.pid, { name: P.name, company: s.company });
    // a skirmish already fighting: take a bot's place in it, else watch it
    if (R.mode === 'skirmish' && R.phase === 'play') for (const [id, B] of R.battles) { const slot = B.host.claim(P.pid, P.name); if (slot) { s.battle = id; B.pids.add(P.pid); B.late.add(P.pid); } else { B.watch.add(P.pid); B.late.add(P.pid); } }
    return s;
  }
  function join(P, code, company) {
    if (P.room) leave(P, true);
    let R = code ? rooms.get(code) : null;
    if (code && !R) return out(P, { t: 'err', why: 'No room with that code.' });
    if (!R) {    // quick join: the fullest public room with a free seat, else a new one
      R = [...rooms.values()].filter(o => o.public && o.seats.size < MAX_SEATS).sort((a, b) => b.seats.size - a.seats.size)[0] || makeRoom({ pub: true, mode: 'world' });
    }
    const mine = R.seats.get(P.pid);
    if (mine) { rejoin(R, P, mine); return; }
    if (R.seats.size >= MAX_SEATS) { R.watchers.add(P.pid); P.room = R.code; P.company = company; tell(R); return; }
    seatIn(R, P, company);
    log('room.join', { code: R.code, pid: P.pid });
    tell(R);
    for (const B of R.battles.values()) if (B.late.has(P.pid)) B.resync.add(P.pid);
  }
  function rejoin(R, P, seat) {
    seat.away = null; P.room = R.code;
    tell(R);
    if (seat.battle != null && R.battles.has(seat.battle)) { const B = R.battles.get(seat.battle); B.late.add(P.pid); B.resync.add(P.pid); }
    log('room.rejoin', { code: R.code, pid: P.pid });
  }
  function leave(P, quiet = false) {
    const R = rooms.get(P.room); P.room = null;
    if (!R) return;
    if (R.watchers.delete(P.pid)) { tell(R); return; }
    dropSeat(R, P.pid);
    if (!quiet) out(P, { t: 'left', why: 'left' });
  }
  function dropSeat(R, pid) {
    const s = R.seats.get(pid); if (!s) return;
    R.seats.delete(pid);
    for (const B of R.battles.values()) { B.host.release(pid); B.pids.delete(pid); B.watch.delete(pid); }
    if (R.world) R.world.removePlayer(pid);
    if (R.host === pid) { const next = [...R.seats.values()].sort((a, b) => a.n - b.n)[0]; R.host = next ? next.pid : null; if (next) log('room.host', { code: R.code, pid: next.pid }); }
    // a watcher takes the free seat
    const w = [...R.watchers][0];
    if (w != null && R.seats.size < MAX_SEATS) { R.watchers.delete(w); const W2 = players.get(w); if (W2) seatIn(R, W2, W2.company); }
    if (!R.seats.size) { closeRoom(R, 'empty'); return; }
    tell(R);
  }

  // ------------------------------------------------------------------ battles
  function startBattle(R, { pids, foes = null, party = null }) {
    const caps = pids.map(pid => { const s = R.seats.get(pid); return { pid, name: s.name, company: s.company }; }).slice(0, SIDE_SLOTS);
    const setup = battleSetup({ seed: (R.seed + nextBattle * 7919) >>> 0, troops, T, captains: caps, foes: foes || {}, perSide: R.perSide, fill: R.mode === 'skirmish' });
    const id = nextBattle++;
    const B = { id, host: createBattleHost({ setup, troops, T }), pids: new Set(caps.map(c => c.pid)), watch: new Set(), late: new Set(), resync: new Set(), party };
    R.battles.set(id, B); stats.battles++;
    for (const pid of B.pids) { const s = R.seats.get(pid); s.battle = id; R.world?.setBusy(pid, true); }
    for (const pid of B.pids) out(players.get(pid), { t: 'start', battle: id, setup, tick: 0, you: pid });
    if (R.mode === 'skirmish') for (const pid of R.seats.keys()) if (!B.pids.has(pid)) { B.watch.add(pid); out(players.get(pid), { t: 'start', battle: id, setup, tick: 0, you: pid }); }
    log('battle.start', { code: R.code, id, soldiers: setup.groups.reduce((a, g) => a + g.count, 0), captains: caps.length });
    tell(R);
    return B;
  }
  function endBattle(R, id, B, extra = {}) {
    const res = { ...(B.host.ended || {}), ...extra };
    const surv = B.host.survivors();
    const foeLeft = surv[B.host.setup.slots.findIndex(s => s.side === 1)]?.troops || null;
    for (const pid of new Set([...B.pids, ...B.watch])) {
      const s = R.seats.get(pid);
      const mine = surv.find(o => o.pid === pid) || null;
      if (s) { s.battle = null; if (mine && s.company) s.company = { ...s.company, troops: Object.fromEntries(Object.entries(mine.troops).filter(([, n]) => n > 0)) }; if (!Object.keys(s.company?.troops || {}).length) s.company = defaultCompany(); R.world?.setCompany(pid, s.company); }
      R.world?.setBusy(pid, false);
      out(players.get(pid), { t: 'result', battle: id, result: res, mine, all: surv });
    }
    if (R.world && B.party != null) R.world.afterBattle(B.party, res.abandoned ? null : foeLeft, [...B.pids]);
    R.battles.delete(id);
    if (R.mode === 'skirmish' && !R.battles.size) { R.phase = 'lobby'; for (const s of R.seats.values()) s.ready = false; }
    log('battle.end', { code: R.code, id, winner: res.winner, ticks: B.host.b.tick });
    if (rooms.has(R.code)) tell(R);
  }
  function battleOf(R, pid) { const s = R.seats.get(pid); return s && s.battle != null ? R.battles.get(s.battle) : null; }
  function stepBattle(R, id, B) {
    B.host.step();
    const d = B.host.due();
    if (d.frame) {
      const f = B.host.takeFrame();
      const base = ['f', f.upTo, f.inputs, f.deaths];
      const text = JSON.stringify(base);
      for (const pid of [...B.pids, ...B.watch]) {
        if (B.late.has(pid)) continue;           // a late joiner waits for its 'full' below
        const ack = B.host.ack(pid), P = players.get(pid);
        if (!P?.conn) continue;
        out(P, ack == null ? text : JSON.stringify([...base, ack]));
      }
      if (d.sync) { const s = JSON.stringify(B.host.sync()); for (const pid of [...B.pids, ...B.watch]) if (!B.late.has(pid)) out(players.get(pid), s); }
      // late joiners, rejoiners and drifted pages: the whole state, right on a frame line (everybody else is at upTo too)
      for (const pid of B.resync) {
        const P = players.get(pid); if (!P?.conn) continue;
        if (B.late.has(pid)) out(P, { t: 'start', battle: id, setup: B.host.setup, tick: B.host.b.tick, you: pid });
        out(P, { t: 'full', battle: id, state: B.host.full() });
        B.late.delete(pid);
      }
      B.resync.clear();
    }
    if (B.host.ended && d.frame) endBattle(R, id, B);
  }

  // ------------------------------------------------------------------ the clock
  function step() {
    ticks++;
    const t = now();
    for (const R of [...rooms.values()]) {
      const limit = R.phase === 'lobby' ? LOBBY_AWAY_MS : MATCH_AWAY_MS;
      for (const s of [...R.seats.values()]) if (s.away != null && t - s.away > limit) { log('room.seat-lost', { code: R.code, pid: s.pid }); const P = players.get(s.pid); if (P && P.room === R.code) P.room = null; dropSeat(R, s.pid); }
      if (!rooms.has(R.code)) continue;
      if (R.world) {
        for (const e of R.world.step((T.hoursPerSecond || 0.7) / STEP_HZ)) {
          if (e.k === 'meet') {
            const me = R.world.players.get(e.pid), band = R.world.party(e.party);
            const pids = [e.pid];
            for (const o of R.world.players.values()) if (o.pid !== e.pid && !o.busy && pids.length < SIDE_SLOTS && Math.hypot(o.x - me.x, o.z - me.z) < JOIN_RANGE) pids.push(o.pid);
            for (const pid of pids) out(players.get(pid), { t: 'meet', party: e.party, kind: band.kind, with: pids });
            startBattle(R, { pids, foes: band.troops, party: e.party });
          } else if (e.k === 'arrive') out(players.get(e.pid), { t: 'arrive', town: e.town });
        }
        if (ticks % Math.round(WORLD_SEND_MS / TICK_MS) === 0) for (const s of R.seats.values()) if (s.battle == null) { const v = R.world.view(s.pid); if (v) out(players.get(s.pid), JSON.stringify(v)); }
      }
      for (const [id, B] of [...R.battles]) stepBattle(R, id, B);
    }
  }

  // ------------------------------------------------------------------ a socket
  function accept(conn) {
    stats.sockets++;
    conn.bytes = 0;
    const buckets = createBuckets(now);
    let P = null;
    function message(text) {
      const { msg: m, bad } = parseFrame(text);
      if (bad) { stats.bad++; return; }
      if (!buckets.take(m.t)) { stats.limited++; return; }
      if (m.t === 'ping') { conn.send(JSON.stringify({ t: 'pong', at: m.at })); return; }
      if (m.t === 'hello') {
        if (m.v !== PROTOCOL) { conn.send(JSON.stringify({ t: 'err', why: 'This page is out of date: reload it.', reload: true })); return; }
        const known = m.token && byToken.get(m.token);
        if (known) { P = known; if (P.conn && P.conn !== conn) { try { P.conn.kick?.(); } catch { /* gone */ } } P.conn = conn; }
        else { P = { pid: 'p' + nextPid++, token: token(), name: null, conn, room: null }; players.set(P.pid, P); byToken.set(P.token, P); }
        P.name = cleanName(m.name) || P.name || 'Captain ' + P.pid.slice(1);
        out(P, { t: 'welcome', token: P.token, you: P.pid, build });
        const R = P.room && rooms.get(P.room);
        if (R) { const s = R.seats.get(P.pid); if (s) rejoin(R, P, s); else if (R.watchers.has(P.pid)) tell(R); else P.room = null; }
        return;
      }
      if (!P) return;
      const R = P.room ? rooms.get(P.room) : null;
      switch (m.t) {
        case 'rooms': out(P, { t: 'rooms', list: listing() }); return;
        case 'create': { if (P.room) leave(P, true); const N = makeRoom({ name: m.name, pub: m.public, mode: m.mode, perSide: m.perSide, seed: m.seed }); seatIn(N, P, m.company); tell(N); return; }
        case 'join': { const code = m.code ? cleanCode(m.code) : null; if (m.code && !code) { out(P, { t: 'err', why: 'Room codes are four letters.' }); return; } join(P, code, m.company); return; }
        case 'leave': leave(P); return;
      }
      if (!R) return;
      const seat = R.seats.get(P.pid);
      switch (m.t) {
        case 'ready':
          if (!seat || R.phase !== 'lobby') return;
          seat.ready = !!m.on; tell(R);
          if ([...R.seats.values()].every(s => s.ready && s.away == null)) { R.phase = 'play'; startBattle(R, { pids: [...R.seats.keys()] }); }
          return;
        case 'start':
          if (R.host !== P.pid || R.phase !== 'lobby' || R.mode !== 'skirmish') return;
          R.phase = 'play'; startBattle(R, { pids: [...R.seats.keys()].filter(pid => R.seats.get(pid).away == null) });
          return;
        case 'ride': if (R.world && seat) R.world.ride(P.pid, m); return;
        case 'order': case 'hero': case 'cast': { const B = battleOf(R, P.pid); if (B) B.host.input(P.pid, m); return; }
        case 'resync': { const s2 = seat?.battle ?? null; const B = s2 != null ? R.battles.get(s2) : [...R.battles.values()].find(o => o.watch.has(P.pid)); if (B) B.resync.add(P.pid); return; }
      }
    }
    function close() {
      if (!P || P.conn !== conn) return;
      P.conn = null;
      const R = P.room && rooms.get(P.room);
      if (!R) return;
      if (R.watchers.delete(P.pid)) { P.room = null; tell(R); return; }
      const s = R.seats.get(P.pid);
      if (s) { s.away = now(); tell(R); }
    }
    return { message, close, get pid() { return P?.pid ?? null; } };
  }

  function status() {
    let seats = 0, away = 0, soldiers = 0, battles = 0;
    for (const R of rooms.values()) { seats += R.seats.size; for (const s of R.seats.values()) if (s.away != null) away++; for (const B of R.battles.values()) { battles++; soldiers += B.host.b.soldiers.length; } }
    return { rooms: rooms.size, players: seats, away, battles, soldiers, sockets: stats.sockets, bad: stats.bad, limited: stats.limited, bytesOut: stats.bytesOut };
  }
  function detail() {
    return [...rooms.values()].map(R => ({ code: R.code, name: R.name, mode: R.mode, phase: R.phase, public: R.public, host: R.host, seats: [...R.seats.values()].map(s => ({ name: s.name, away: s.away != null, battle: s.battle })), battles: [...R.battles.values()].map(B => ({ id: B.id, tick: B.host.b.tick, soldiers: B.host.b.soldiers.length })) }));
  }
  /** Rooms to keep over a restart: world rooms (clock, bands, tokens) and every seat (as away). Battles are not kept. */
  function save() {
    return { v: 1, rooms: [...rooms.values()].filter(R => R.world).map(R => ({ code: R.code, name: R.name, public: R.public, seed: R.seed, perSide: R.perSide, host: R.host, st: R.world.st,
      seats: [...R.seats.values()].map(s => { const P = players.get(s.pid), w = R.world.players.get(s.pid); return { pid: s.pid, token: P?.token, name: s.name, company: s.company, n: s.n, x: w?.x, z: w?.z }; }) })) };
  }
  function load(data) {
    for (const r of data?.rooms || []) {
      if (rooms.has(r.code)) continue;
      const R = { code: r.code, name: r.name, public: r.public, mode: 'world', perSide: r.perSide, seed: r.seed, phase: 'play', host: r.host, seats: new Map(), watchers: new Set(), world: createWorldRoom({ seed: r.seed, W, T, troops }), battles: new Map(), joinN: 0, made: now() };
      Object.assign(R.world.st, r.st, { parties: (r.st.parties || []).map(p => ({ ...p, fighting: false })) });
      for (const s of r.seats) {
        if (!s.token) continue;
        const pid = s.pid; nextPid = Math.max(nextPid, (parseInt(pid.slice(1), 10) || 0) + 1);
        const P = players.get(pid) || { pid, token: s.token, name: s.name, conn: null, room: R.code };
        players.set(pid, P); byToken.set(s.token, P);
        R.seats.set(pid, { pid, name: s.name, company: s.company, ready: false, away: now(), n: s.n, battle: null });
        R.joinN = Math.max(R.joinN, s.n + 1);
        const w = R.world.addPlayer(pid, { name: s.name, company: s.company }); if (s.x != null) { w.x = s.x; w.z = s.z; }
      }
      if (!R.seats.size) continue;
      if (!R.seats.has(R.host)) R.host = [...R.seats.keys()][0];
      rooms.set(R.code, R);
    }
  }
  /** Close a room now (admin action): everyone in it is told and sent back to the room list. */
  function closeByCode(code) {
    const R = rooms.get(code); if (!R) return false;
    for (const pid of R.seats.keys()) { const P = players.get(pid); if (P) { P.room = null; out(P, { t: 'left', why: 'closed' }); } }
    closeRoom(R, 'admin');
    return true;
  }
  function shutdown() { for (const R of [...rooms.values()]) for (const [id, B] of [...R.battles]) endBattle(R, id, B, { abandoned: true, restart: true }); }

  return { accept, step, status, detail, save, load, shutdown, closeByCode, rooms, players, stats };
}
