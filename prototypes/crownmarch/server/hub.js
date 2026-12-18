// Crownmarch online (R4): the front desk. Every socket lands here: it says hello (hands out or recognises the browser's
// token; a signed-in browser's one-time ticket is swapped for its games.radgh.com account), lists the public games and
// your own games (the session list: every world where this browser or account holds a seat — loaded or only saved),
// creates worlds, finds them by their four-letter code (loading a saved one from disk on demand), checks every frame
// against the protocol and its rate limits, and passes the rest to the room. Pure apart from the store it is handed:
// server/main.mjs wires the sockets and the clock, tests drive it directly.
//
//   const hub = createHub({ M0, data, store, now, log, build, randomToken, redeem })
//   hub.accept(conn) → { message(text), close() }        conn: { send(text), bin(u8), kick() }
//   hub.step()   hub.status()   hub.detail()   hub.saveAll()   hub.shutdown()
import { PROTOCOL, parseFrame, createBuckets, cleanCode, newCode, cleanName, ROLES } from '../js/net/protocol.js';
import { createRoom } from './room.js';

export const PUBLIC_LIST_MAX = 40;
export const UNLOAD_MS = 10 * 60000;          // a world nobody is in leaves memory after 10 minutes (it is saved first)

export function createHub({ M0, data, store, now = () => Date.now(), log = () => {}, build = 'dev', randomToken = null, redeem = null, seed = Date.now(), maxLoaded = 24, tools = false }) {
  const rooms = new Map();                    // code → room (loaded)
  let seedN = (seed >>> 0) || 1;
  const rand = () => { seedN = (Math.imul(seedN, 1664525) + 1013904223) >>> 0; return seedN / 4294967296; };
  const token = randomToken || (() => { let s = ''; for (let i = 0; i < 24; i++) s += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rand() * 36)]; return s; });
  const stats = { sockets: 0, bad: 0, limited: 0, roomsMade: 0, loads: 0, saves: 0, saveMs: 0, saveBytes: 0 };
  let open = 0;

  /** A world by its code: loaded, or read back from its save. */
  function room(code) {
    let r = rooms.get(code);
    if (r) return r;
    const blob = store?.read(code);
    if (!blob) return null;
    if (rooms.size >= maxLoaded) unloadIdle(true);
    const t = performance.now();
    r = createRoom({ code, M0, data, now, log, blob, build });
    rooms.set(code, r); stats.loads++;
    log('room.load', { code, ms: Math.round(performance.now() - t), time: Math.round(r.S.time) });
    return r;
  }
  function saveRoom(r) {
    if (!store) return;
    const t = performance.now();
    const bytes = store.write(r.code, r.save(), r.meta());
    stats.saves++; stats.saveMs = Math.round((performance.now() - t) * 10) / 10; stats.saveBytes = bytes;
  }

  function accept(conn) {
    stats.sockets++; open++;
    const buckets = createBuckets(now);
    const C = { token: null, acct: null, room: null, seat: null, send: t => conn.send(t), bin: u => conn.bin(u), kick: () => conn.kick?.() };
    const send = obj => conn.send(JSON.stringify(obj));
    function leave() { if (C.room) { C.room.detach(C); C.room = null; } }
    function enter(r, how) {
      if (C.room && C.room !== r) leave();
      const res = r.attach(C, { token: C.token, acct: C.acct?.id || null, ...how });
      if (res.error) { send({ t: 'err', code: 'join', msg: res.error }); return; }
      C.room = r;
    }
    function message(frame) {
      const f = parseFrame(frame);
      if (f.bad) { stats.bad++; return; }
      const m = f.msg;
      if (!buckets.take(m.t)) { stats.limited++; return; }
      if (m.t === 'ping') return send({ t: 'pong', at: m.at });
      if (m.t === 'hello') {
        if (m.v !== PROTOCOL) return send({ t: 'err', code: 'version', msg: 'This page is out of date: reload it to play together.' });
        C.token = m.token && /^[A-Za-z0-9_-]{16,64}$/.test(m.token) ? m.token : token();
        send({ t: 'welcome', token: C.token, build });
        if (m.ticket && redeem) redeem(m.ticket).then(u => { if (u) { C.acct = { id: u.id, name: u.username || u.name || null }; send({ t: 'account', name: C.acct.name }); } }).catch(() => {});
        return;
      }
      if (!C.token) return send({ t: 'err', code: 'hello', msg: 'Say hello first.' });
      switch (m.t) {
        case 'games': return send({ t: 'games', list: publicList() });
        case 'mine': return send({ t: 'mine', list: mine(C, m.codes || []) });
        case 'create': {
          let code, tries = 0; do { code = newCode(rand); } while ((rooms.has(code) || store?.index.has(code)) && tries++ < 50);
          const t = performance.now();
          const r = createRoom({ code, M0, data, now, log, build, opts: { name: m.name, public: !!m.public, bots: m.bots, botRole: m.botRole, care: m.care, pace: m.pace, difficulty: m.difficulty } });
          rooms.set(code, r); stats.roomsMade++;
          log('room.create', { code, public: !!m.public, bots: r.O.bots, ms: Math.round(performance.now() - t) });
          enter(r, { pname: m.pname, role: ROLES.includes(m.role) ? m.role : 'both', cls: m.cls, way: m.way });
          saveRoom(r);
          return;
        }
        case 'join': {
          const code = cleanCode(m.code), r = code && room(code);
          if (!r) return send({ t: 'err', code: 'noroom', msg: code ? `No game with the code ${code}. Check the letters.` : 'A game code is four letters.' });
          if (r.ended) return send({ t: 'err', code: 'ended', msg: 'That game has ended.' });
          return enter(r, { pname: m.pname, role: ROLES.includes(m.role) ? m.role : 'both', take: m.take, cls: m.cls, way: m.way });
        }
        case 'leave': leave(); return send({ t: 'left' });
        // tools only (R10 soak, never on a stable build): a page that follows a seat its bot plays, sent what its player would be
        case 'watch': {
          if (!tools) return send({ t: 'err', code: 'watch', msg: 'Not here.' });
          const r = room(cleanCode(m.code)); if (!r || !Number.isInteger(m.seat) || !r.owners[m.seat]) return send({ t: 'err', code: 'noroom', msg: 'No such seat.' });
          leave(); r.watch(C, m.seat); C.room = r; return;
        }
        default: if (C.room) C.room.message(C, m);
      }
    }
    function close() { open--; leave(); }
    return { message, close, state: C };
  }

  /** Public worlds: those with people in them first, then the most recently played. Saved-only worlds count too. */
  function publicList() {
    const L = [];
    const seen = new Set();
    for (const r of rooms.values()) { const m = r.meta(); seen.add(m.code); if (m.public && !m.ended) L.push(card(m)); }
    for (const m of store?.index.values() || []) if (!seen.has(m.code) && m.public && !m.ended) L.push(card(m));
    L.sort((a, b) => b.players - a.players || b.lastActive - a.lastActive);
    return L.slice(0, PUBLIC_LIST_MAX);
  }
  const card = m => ({ code: m.code, name: m.name, players: m.players || 0, seats: m.seats, bots: m.bots, time: m.time, day: m.day || 1, pace: m.pace || 'map', age: m.age, strength: m.strength, won: m.won, hostName: m.hostName, lastActive: m.lastActive, names: (m.owners || []).filter(o => !o.bot && !o.kicked).map(o => o.name).slice(0, 8) });
  /** Your games: every world where this browser (token) or account holds a seat; plus the codes the page remembers. */
  function mine(C, codes) {
    const out = [], seen = new Set();
    const look = m => {
      if (!m || seen.has(m.code) || m.ended) return;
      const o = (m.owners || []).find(x => !x.kicked && ((x.token && x.token === C.token) || (C.acct && x.acct === C.acct.id)));
      if (!o) return;
      seen.add(m.code);
      out.push({ ...card(m), you: { seat: o.seat, name: o.name, role: o.role } });
    };
    for (const r of rooms.values()) look(r.meta());
    for (const m of store?.index.values() || []) look(m);
    for (const c of codes) { const code = cleanCode(c); if (code && !seen.has(code)) look(rooms.get(code)?.meta() || store?.index.get(code)); }
    out.sort((a, b) => b.lastActive - a.lastActive);
    return out.slice(0, 24);
  }

  /** One step of every loaded world (20 a second); autosaves; the host's save / end; idle worlds leave memory. */
  let n = 0;
  function step() {
    for (const [code, r] of rooms) {
      try { r.step(); }
      catch (e) { log('room.crash', { code, msg: String(e?.stack || e).slice(0, 800) }); try { r.toAll({ t: 'err', code: 'crash', msg: 'The game hit a problem and stopped. It was saved a moment ago: join again to carry on.' }); r.close('crash'); } catch { /* already gone */ } rooms.delete(code); continue; }
      const f = r.takeFlags();
      if (f.end) { r.close('ended'); rooms.delete(code); store?.remove(code); log('room.end', { code }); continue; }
      if (f.save || r.wantsSave()) { try { saveRoom(r); if (f.save) r.toAll({ t: 'saved', at: now() }); } catch (e) { log('room.save-failed', { code, err: String(e.message || e) }); } }
    }
    if (++n % 200 === 0) unloadIdle(false);
  }
  function unloadIdle(force) {
    const t = now();
    for (const [code, r] of rooms) if (r.size === 0 && (force || t - r.lastActive > UNLOAD_MS)) { saveRoom(r); rooms.delete(code); log('room.unload', { code }); if (force) return; }
  }
  function saveAll() { for (const r of rooms.values()) { try { saveRoom(r); } catch (e) { log('room.save-failed', { code: r.code, err: String(e.message || e) }); } } }
  function status() {
    let players = 0, playing = 0, stepMs = 0, steps = 0, bytesOut = 0, maxStepMs = 0, units = 0;
    for (const r of rooms.values()) { players += r.size; if (r.size) playing++; stepMs += r.stats.stepMs; steps += r.stats.steps; bytesOut += r.stats.bytesOut; maxStepMs = Math.max(maxStepMs, r.stats.maxStepMs); units += r.S.units.length; }
    return { rooms: rooms.size, saved: store?.index.size || 0, playing, players, sockets: open, units, avgStepMs: steps ? Math.round(stepMs / steps * 1000) / 1000 : 0, maxStepMs: Math.round(maxStepMs * 100) / 100, bytesOut, ...stats, socketsEver: stats.sockets };
  }
  function detail() {
    return [...rooms.values()].map(r => { const m = r.meta(); return { code: m.code, name: m.name, public: m.public, time: m.time, age: m.age, paused: r.paused, players: m.owners.filter(o => !o.bot).map(o => ({ name: o.name, role: o.role, online: r.roomInfo().seats[o.seat]?.online })) }; });
  }
  /** A restart: every world saved, every page told (they reconnect by themselves and find the world where it was). */
  function shutdown() { saveAll(); for (const r of rooms.values()) r.close('restart'); rooms.clear(); }
  return { accept, step, status, detail, saveAll, shutdown, rooms, room, publicList };
}
