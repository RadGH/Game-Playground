// Deepmark online (round D6): the front desk and every room. Pure apart from what it is handed (no sockets, timers or
// node): server/main.mjs wires it to WebSockets and a 20 Hz clock; tests drive it through a real server.
//
//   const hub = createHub({ rules, D, data, now, rand, randomToken, redeem, build, log })
//   const h = hub.accept({ send(text), kick() })  → h.message(text) for each frame, h.close() when the socket goes
//   hub.step()   20 times a second       hub.status() / hub.detail()   /status and the admin feed
//
// A page says hello with its tab token (a reload or a dropped line gets the same hero back: `welcome.back` names the room
// it still holds a seat in) and, when signed in on games.radgh.com, a one-time ticket the server swaps for the account.
// Rooms: a 4-letter code (no look-alike letters), invite only (the code, a link or a QR code), 1-4 heroes. The first is the
// leader; when the leader leaves the next by join order leads. A dropped hero keeps the seat world.json party.awaySeconds.
import { PROTOCOL, parseFrame, createBuckets, cleanCode, newCode } from './protocol.js';
import { createRoom } from './room.js';

export function createHub({ rules, D, data, now = () => Date.now(), rand = Math.random, randomToken = null, redeem = null, build = 'dev', log = () => {} }) {
  const token = randomToken || (() => { let s = ''; for (let i = 0; i < 24; i++) s += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rand() * 36)]; return s; });
  const rooms = new Map();             // code → room
  const players = new Map();           // pid → { pid, token, conn, code, mid, acct }
  const byToken = new Map();
  const stats = { sockets: 0, bad: 0, limited: 0, rooms: 0, bytesOut: 0 };
  let nextPid = 1;

  const out = (P, m) => { if (!P?.conn) return; const s = typeof m === 'string' ? m : JSON.stringify(m); stats.bytesOut += s.length; P.conn.send(s); };
  const err = (P, code, msg) => out(P, { t: 'err', code, msg });
  /** The player a room's member id belongs to. */
  const memberOf = new Map();          // `${code}:${mid}` → pid

  function makeRoom(worldSeed) {
    let code; do code = newCode(rand); while (rooms.has(code));
    const R = createRoom({ rules, D, data, code, worldSeed, now, rand, log, send: (mid, msg) => out(players.get(memberOf.get(`${code}:${mid}`)), msg) });
    rooms.set(code, R); stats.rooms++;
    log('room.open', { code });
    return R;
  }
  function leaveRoom(P, why = 'left') {
    const R = P.code && rooms.get(P.code);
    if (R && P.mid) { R.remove(P.mid, why); memberOf.delete(`${R.code}:${P.mid}`); if (!R.size()) { rooms.delete(R.code); log('room.close', { code: R.code }); } }
    P.code = null; P.mid = null;
  }
  function seat(P, R, char) {
    const r = R.add({ name: char?.name, char, acct: P.acct });
    if (r?.err) { err(P, r.err, r.err === 'full' ? 'That party is full (4 heroes).' : r.err === 'char' ? 'Your hero could not be read. Try again from the title.' : 'Could not join.'); if (!R.size()) rooms.delete(R.code); return false; }
    // the member id is known only now: map it before the room's first messages go out (they were sent during add)
    P.code = R.code; P.mid = r; memberOf.set(`${R.code}:${r}`, P.pid);
    out(P, R.info(r));
    R.back(r);                                         // (sends the room + the place now that the line is mapped)
    return true;
  }

  function accept(conn) {
    stats.sockets++;
    const buckets = createBuckets(now);
    let P = null;
    conn.bytes = 0;
    return {
      message(text) {
        const r = parseFrame(text);
        if (r.bad) { stats.bad++; return; }
        const m = r.msg;
        if (!buckets.take(m.t)) { stats.limited++; return; }
        if (m.t === 'ping') { conn.send(JSON.stringify({ t: 'pong', at: m.at })); return; }
        if (m.t === 'hello') {
          if (m.v !== PROTOCOL) { conn.send(JSON.stringify({ t: 'err', code: 'version', msg: 'A newer version of Deepmark is out: reload the page.' })); return; }
          const old = m.token && byToken.get(m.token);
          if (old) { if (old.conn && old.conn !== conn) old.conn.kick?.(); P = old; P.conn = conn; }
          else { P = { pid: nextPid++, token: token(), conn, code: null, mid: null, acct: null }; players.set(P.pid, P); byToken.set(P.token, P); }
          const R = P.code && rooms.get(P.code);
          out(P, { t: 'welcome', token: P.token, build, back: R && R.has(P.mid) ? R.code : null });
          if (m.ticket && redeem) redeem(m.ticket).then(u => { if (u && P) { P.acct = { id: u.id, username: u.username || u.name || null }; const m2 = P.code && rooms.get(P.code)?.member(P.mid); if (m2) m2.acct = P.acct; } }).catch(() => {});
          return;
        }
        if (!P) return;                                // nothing before hello
        const R = P.code ? rooms.get(P.code) : null;
        switch (m.t) {
          case 'create': {
            if (R) leaveRoom(P, 'moved');
            const ws = Number.isFinite(m.char?.dm?.worldSeed) ? Math.max(1, Math.floor(m.char.dm.worldSeed)) : 1;
            seat(P, makeRoom(ws), m.char);
            return;
          }
          case 'join': {
            const code = cleanCode(m.code), T = code && rooms.get(code);
            if (!T) { err(P, 'noroom', `No party with the code ${code || String(m.code || '').toUpperCase()} is open.`); return; }
            if (R === T && T.has(P.mid)) { T.back(P.mid); return; }      // a rejoin after a drop
            if (R) leaveRoom(P, 'moved');
            seat(P, T, m.char);
            return;
          }
          case 'leave': leaveRoom(P); out(P, { t: 'left', why: 'left' }); return;
          default: break;
        }
        if (!R || !R.has(P.mid)) return;
        switch (m.t) {
          case 'in': R.input(P.mid, m); break;
          case 'char': if (!R.setChar(P.mid, m.char)) err(P, 'char', 'Your hero could not be read.'); break;
          case 'go': { const g = R.go(P.mid, m); if (g.err) err(P, g.err, g.err === 'leader' ? 'Only the party leader chooses where the party goes.' : 'That place is not open.'); break; }
          case 'ready': R.ready(P.mid, m.no); break;
          case 'respawn': R.respawn(P.mid); break;
          case 'kick': R.kick(P.mid, m.id); break;
          case 'dev': if (build === 'dev' || build === 'test') R.dev(P.mid, m.a); break;
          default: break;
        }
      },
      close() {
        if (!P || P.conn !== conn) return;
        P.conn = null;
        const R = P.code && rooms.get(P.code);
        if (R && R.has(P.mid)) R.away(P.mid);
      },
    };
  }

  function step() {
    for (const R of [...rooms.values()]) {
      R.step();
      if (!R.size()) { rooms.delete(R.code); log('room.close', { code: R.code }); }
    }
    // a player whose seat is gone and whose line is gone is forgotten
    for (const P of [...players.values()]) {
      if (P.code && !rooms.get(P.code)?.has(P.mid)) { memberOf.delete(`${P.code}:${P.mid}`); P.code = null; P.mid = null; }
      if (!P.conn && !P.code) { players.delete(P.pid); byToken.delete(P.token); }
    }
  }
  return {
    accept, step,
    status: () => ({ rooms: rooms.size, players: [...rooms.values()].reduce((s, R) => s + R.size(), 0), sockets: [...players.values()].filter(P => P.conn).length, ...stats }),
    detail: () => [...rooms.values()].map(R => R.status()),
    room: code => rooms.get(code) || null,
    shutdown() { rooms.clear(); },
  };
}
