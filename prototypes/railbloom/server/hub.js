// Railbloom — playing together: the front desk (shape copied from Crownmarch server/hub.js). Every socket lands here:
// it says hello (hands out or recognises the browser's token; a signed-in browser's one-time ticket is swapped for its
// games.radgh.com account), lists the public regions and your own (every region where this browser or account holds a
// seat — loaded or only saved), hosts regions (a new map, or a save sent from a device), finds them by their
// four-letter code (loading a saved one from disk on demand), checks every frame against the protocol and its rate
// limits, and passes the rest to the room. Pure apart from the store it is handed: main.mjs wires the sockets and the
// clock, tests can drive it directly.
//
//   const hub = createHub({ data, tuning, store, now, log, build, randomToken, redeem })
//   hub.accept(conn) → { message(text), binary(u8), close() }        conn: { send(text), bin(u8), kick() }
//   hub.step(dtMs)   hub.status()   hub.detail()   hub.saveAll()   hub.shutdown()
import { gunzipSync } from 'node:zlib';
import { PROTOCOL, parseFrame, validate, unpack, createBuckets, cleanCode, newCode, MAX_UPLOAD } from '../js/client/net-host.js';
import { createRoom } from './room.js';

export const PUBLIC_LIST_MAX = 40;
export const UNLOAD_MS = 10 * 60000;          // a region nobody is in leaves memory after 10 minutes (saved first)

export function createHub({ data, tuning, store, now = () => Date.now(), log = () => {}, build = 'dev', randomToken = null, redeem = null, seed = Date.now(), maxLoaded = 24 }) {
  const rooms = new Map();                    // code → room (loaded)
  let seedN = (seed >>> 0) || 1;
  const rand = () => { seedN = (Math.imul(seedN, 1664525) + 1013904223) >>> 0; return seedN / 4294967296; };
  const token = randomToken || (() => { let s = ''; for (let i = 0; i < 24; i++) s += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rand() * 36)]; return s; });
  const stats = { sockets: 0, bad: 0, limited: 0, roomsMade: 0, loads: 0, saves: 0, saveMs: 0, saveBytes: 0, uploads: 0 };
  let open = 0;

  /** A region by its code: loaded, or read back from its save. */
  function room(code) {
    let r = rooms.get(code);
    if (r) return r;
    const blob = store?.read(code);
    if (!blob) return null;
    if (rooms.size >= maxLoaded) unloadIdle(true);
    const t = performance.now();
    r = createRoom({ code, data, tuning, now, log, blob, build });
    rooms.set(code, r); stats.loads++;
    log('room.load', { code, ms: Math.round(performance.now() - t), day: r.S.day });
    return r;
  }
  function saveRoom(r) {
    if (!store) return r.save();
    const t = performance.now();
    const blob = r.save();
    const bytes = store.write(r.code, blob, r.meta());
    stats.saves++; stats.saveMs = Math.round((performance.now() - t) * 10) / 10; stats.saveBytes = bytes;
    return blob;
  }
  function freshCode() { let code, tries = 0; do { code = newCode(rand); } while ((rooms.has(code) || store?.index.has(code)) && tries++ < 80); return code; }

  function accept(conn) {
    stats.sockets++; open++;
    const buckets = createBuckets(now);
    const C = { token: null, acct: null, room: null, pid: null, send: t => conn.send(t), bin: u => conn.bin(u), kick: () => conn.kick?.() };
    const send = obj => conn.send(JSON.stringify(obj));
    function leave(left = false) { if (C.room) { const r = C.room; r.detach(C, { left }); C.room = null; if (r.size === 0) { try { saveRoom(r); } catch (e) { log('room.save-failed', { code: r.code, err: String(e.message || e) }); } } } }
    function enter(r, how) {
      if (C.room && C.room !== r) leave(true);
      if (C.room === r) r.detach(C, { left: false });
      const res = r.attach(C, { token: C.token, acct: C.acct?.id || null, ...how });
      if (res.error) { C.room = null; send({ t: 'err', code: res.code || 'join', msg: res.error }); return false; }
      C.room = r;
      return true;
    }
    function create(m, save = null) {
      const code = freshCode();
      const t = performance.now();
      let r;
      try { r = createRoom({ code, data, tuning, now, log, build, fromSave: save, opts: { kind: m.kind, seed: m.seed, name: m.name, shared: m.shared, speedBy: m.speedBy, public: m.public, seats: m.seats } }); }
      catch (e) { if (!e.user) log('room.create-failed', { err: String(e.stack || e).slice(0, 600) }); return send({ t: 'err', code: 'create', msg: e.user ? e.message : 'That region could not be made.' }); }
      rooms.set(code, r); stats.roomsMade++;
      log('room.create', { code, public: !!m.public, shared: !!m.shared, fromSave: !!save, ms: Math.round(performance.now() - t) });
      if (enter(r, { pname: m.pname })) saveRoom(r);
    }
    function message(frame) {
      const f = parseFrame(frame);
      if (f.bad) { stats.bad++; return; }
      const m = f.msg;
      if (!buckets.take(m.t)) {
        stats.limited++;
        if (m.t === 'cmd') send({ t: 'res', ref: m.ref, r: { ok: false, why: 'Too many at once — wait a moment' } });
        if (m.t === 'save') send({ t: 'save', ref: m.ref, data: null });
        if (m.t === 'map') send({ t: 'res', ref: m.ref, r: null });
        return;
      }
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
        case 'create': return create(m);
        case 'join': {
          const code = cleanCode(m.code), r = code && room(code);
          if (!r) return send({ t: 'err', code: 'noroom', msg: code ? `No region with the code ${code}. Check the letters.` : 'A region code is four letters.' });
          enter(r, { pname: m.pname });
          return;
        }
        case 'leave': leave(true); return send({ t: 'left' });
        case 'save': {
          if (!C.room || C.pid == null) return send({ t: 'save', ref: m.ref, data: null });
          let blob = null; try { blob = saveRoom(C.room); } catch (e) { log('room.save-failed', { code: C.room.code, err: String(e.message || e) }); }
          return send({ t: 'save', ref: m.ref, data: blob ? blob.sim : null });
        }
        default:
          if (C.room && C.pid != null) C.room.message(C, m);
          else if (m.t === 'cmd') send({ t: 'res', ref: m.ref, r: { ok: false, why: 'Not in a region' } });
      }
    }
    /** A binary frame: only hosting from a save (a gzipped save rides along). */
    function binary(u8) {
      if (!C.token || u8.byteLength > MAX_UPLOAD) { stats.bad++; return; }
      let m; try { m = unpack(u8); } catch { stats.bad++; return; }
      if (validate(m, { binary: true })) { stats.bad++; return; }
      if (!buckets.take('create')) { stats.limited++; return send({ t: 'err', code: 'create', msg: 'Hosting too fast — wait a moment.' }); }
      let save;
      try { const raw = m.gz === false ? Buffer.from(m.save) : gunzipSync(m.save, { maxOutputLength: 48 * 1024 * 1024 }); save = JSON.parse(raw.toString('utf8')); }
      catch { return send({ t: 'err', code: 'create', msg: 'That save could not be read.' }); }
      stats.uploads++;
      const opts = { ...m }; delete opts.save; delete opts.gz;
      create(opts, save);
    }
    function close() { open--; leave(false); }
    return { message, binary, close, state: C };
  }

  /** Public regions: those with people in them first, then the most recently played. Saved-only regions count too. */
  function publicList() {
    const L = [], seen = new Set();
    for (const r of rooms.values()) { const m = r.meta(); seen.add(m.code); if (m.public) L.push(card(m)); }
    for (const m of store?.index.values() || []) if (!seen.has(m.code) && m.public) L.push(card({ ...m, players: 0 }));
    L.sort((a, b) => b.players - a.players || b.lastActive - a.lastActive);
    return L.slice(0, PUBLIC_LIST_MAX);
  }
  const card = m => ({ code: m.code, name: m.name, players: m.players || 0, claimed: m.claimed || 0, seats: m.seats, day: m.day || 0, age: m.age || 0, kind: m.kind, towns: m.towns || 0, pop: m.pop || 0, shared: !!m.shared, hostName: m.hostName, names: m.names || [], lastActive: m.lastActive });
  /** Your regions: every region where this browser (token) or account holds a seat; plus the codes the page remembers. */
  function mine(C, codes) {
    const out = [], seen = new Set();
    const look = m => {
      if (!m || seen.has(m.code)) return;
      const o = (m.owners || []).find(x => !x.kicked && ((x.token && x.token === C.token) || (C.acct && x.acct === C.acct.id)));
      if (!o) return;
      seen.add(m.code);
      out.push({ ...card(m), you: { pid: o.pid, name: o.name } });
    };
    for (const r of rooms.values()) look(r.meta());
    for (const m of store?.index.values() || []) look(m);
    for (const c of codes) { const code = cleanCode(c); if (code && !seen.has(code)) look(rooms.get(code)?.meta() || store?.index.get(code)); }
    out.sort((a, b) => b.lastActive - a.lastActive);
    return out.slice(0, 24);
  }

  /** Real time passes: every loaded region's days; autosaves; idle regions leave memory. */
  let n = 0;
  function step(dtMs) {
    for (const [code, r] of rooms) {
      try { r.step(dtMs); }
      catch (e) { log('room.crash', { code, msg: String(e?.stack || e).slice(0, 800) }); try { r.close('crash'); } catch { /* gone */ } rooms.delete(code); continue; }
      if (r.wantsSave()) { try { saveRoom(r); } catch (e) { log('room.save-failed', { code, err: String(e.message || e) }); } }
    }
    if (++n % 200 === 0) unloadIdle(false);
  }
  function unloadIdle(force) {
    const t = now();
    for (const [code, r] of rooms) if (r.size === 0 && (force || t - r.lastActive > UNLOAD_MS)) { if (r.dirty) saveRoom(r); rooms.delete(code); log('room.unload', { code }); if (force) return; }
  }
  function saveAll() { for (const r of rooms.values()) { try { saveRoom(r); } catch (e) { log('room.save-failed', { code: r.code, err: String(e.message || e) }); } } }
  function status() {
    let players = 0, playing = 0, days = 0, dayMs = 0, maxDayMs = 0, bytesOut = 0, chg = 0, chgBytes = 0;
    for (const r of rooms.values()) { players += r.size; if (r.size) playing++; days += r.stats.days; dayMs += r.stats.dayMs; maxDayMs = Math.max(maxDayMs, r.stats.maxDayMs); bytesOut += r.stats.bytesOut; chg += r.stats.chg; chgBytes += r.stats.chgBytes; }
    return { rooms: rooms.size, saved: store?.index.size || 0, playing, players, sockets: open, days, avgDayMs: days ? Math.round(dayMs / days * 100) / 100 : 0, maxDayMs: Math.round(maxDayMs * 10) / 10, bytesOut, avgChgBytes: chg ? Math.round(chgBytes / chg) : 0, ...stats, socketsEver: stats.sockets };
  }
  function detail() {
    return [...rooms.values()].map(r => { const m = r.meta(); return { code: m.code, name: m.name, public: m.public, day: m.day, towns: m.towns, pop: m.pop, speed: r.speed, players: r.roomInfo(null).players.map(p => ({ name: p.name, online: p.online, host: p.host })) }; });
  }
  /** A restart: every region saved, every page told (they reconnect by themselves and find the region where it was). */
  function shutdown() { saveAll(); for (const r of rooms.values()) r.close('restart'); rooms.clear(); }
  return { accept, step, status, detail, saveAll, shutdown, rooms, room, publicList };
}
