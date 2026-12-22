// Railbloom — playing together: one shared region. The room runs the SAME sim the solo worker runs (js/sim/sim.js), on
// a clock stepping day() every tuning.dayMs / speed while at least one player is in it, and sends every page the sim's
// own changes() after each day and after each command (binary frames: js/client/net-host.js pack). A page coming in
// gets the room card, then the whole region (snapshot). Commands come from any seat with that seat's player id — the
// sim itself checks land access, purses and prices, so a refusal comes back with the sim's own reason.
//
// Seats: a seat (a player id p1…p6) belongs to a browser (its token) and, when signed in on games.radgh.com, to the
// account too — the same person gets the same seat, land and money back, for as long as the region is kept. Host leaves
// → the next player in join order becomes host (at once on Leave, after AWAY_MS on a dropped line).
//
//   const room = createRoom({ code, data, tuning, now, log, opts, blob, fromSave })
//   room.attach(conn, { token, acct, pname }) → { pid } | { error, code }      conn: { send(text), bin(u8) }
//   room.detach(conn, { left })   room.message(conn, msg)   room.step(dtMs)   room.save() → blob   room.meta()   room.close(why)
import { createSim } from '../js/sim/sim.js';
import { loadState } from '../js/sim/state.js';
import { N, PN } from '../js/sim/worldgen.js';
import { MAP_LAYERS } from '../js/sim/consts.js';
import { pack, cleanName, AWAY_MS, MAX_SEATS, SAVE_EVERY_MS } from '../js/client/net-host.js';

export const ROOM_FORMAT = 1;
const DIFFED = ['towns', 'parcels', 'players', 'order', 'options'];     // sent only when they changed (changes() always has them)

/** A save sent from a device: the shapes the sim needs, or the reason it can't be used. */
export function checkSave(S) {
  const NN = N * N;
  for (const k of ['road', 'roadDir', 'struct', 'zone', 'bld', 'roadH', 'trees', 'util', 'railT']) if (!S[k] || S[k].length !== NN) return 'layer ' + k;
  const W = S.world;
  if (!W || W.H?.length !== (N + 1) * (N + 1)) return 'ground';
  for (const k of ['water', 'wl', 'land']) if (W[k]?.length !== NN) return 'world ' + k;
  if (!Array.isArray(S.parcels) || S.parcels.length !== PN * PN || !Array.isArray(W.parcels) || W.parcels.length !== PN * PN) return 'land tiles';
  if (!S.players || typeof S.players !== 'object' || !Array.isArray(S.order) || !Array.isArray(S.towns) || !S.buildings || typeof S.buildings !== 'object') return 'players';
  if (S.order.length > MAX_SEATS * 2) return 'too many players';
  return null;
}

export function createRoom({ code, data, tuning, now = () => Date.now(), log = () => {}, opts = {}, blob = null, fromSave = null, build = 'dev' }) {
  const O = { name: cleanName(opts.name, 28) || 'A shared region', public: !!opts.public, seats: Math.max(2, Math.min(MAX_SEATS, Number.isInteger(opts.seats) ? opts.seats : MAX_SEATS)) };
  const owners = new Map();        // pid → { token, acct, name, seen, kicked }
  const banned = new Set();
  const clients = new Set();
  let sim, host = null, speed = 0, acc = 0, created = now(), lastActive = now(), lastSave = now(), dirty = true, closed = false;
  let claimFirst = null;           // a region made from a device save: its first player's seat goes to the one who hosts it
  const last = {};                 // the diffed parts as last sent (JSON)
  let histDay = -1;
  const stats = { days: 0, dayMs: 0, maxDayMs: 0, bytesOut: 0, chg: 0, chgBytes: 0, cmds: 0, refused: 0 };

  if (blob) {
    sim = createSim({ data, tuning, state: loadState(blob.sim) });
    Object.assign(O, blob.O || {});
    for (const [pid, o] of blob.owners || []) owners.set(pid, { ...o, seen: now() });
    for (const b of blob.banned || []) banned.add(b);
    host = blob.host ?? null; speed = blob.speed || 0; created = blob.created || created;
  } else if (fromSave) {
    const S = loadState(fromSave);
    const why = checkSave(S);
    if (why) throw Object.assign(new Error('That save could not be opened (' + why + ').'), { user: true });
    for (const k of Object.keys(S)) if (k.startsWith('_')) delete S[k];
    sim = createSim({ data, tuning, state: S });
    setMoney(!!opts.shared);
    S.options.speedBy = opts.speedBy === 'anyone' ? 'anyone' : 'host'; S.options.seats = O.seats;
    claimFirst = S.order[0] || null;
  } else {
    sim = createSim({ data, tuning, opts: { seed: Math.max(1, Math.min(999999, opts.seed | 0 || 1)), kind: String(opts.kind || 'valley'), shared: !!opts.shared, players: [], options: { speedBy: opts.speedBy === 'anyone' ? 'anyone' : 'host', seats: O.seats } } });
  }
  sim.changes();                   // the start-up changes: a page gets the snapshot
  const S = sim.S;
  for (const k of DIFFED) last[k] = JSON.stringify(S[k]);

  /** Shared or separate money for a region brought in from a save: the purses are pooled, or the pool split evenly. */
  function setMoney(shared) {
    const S = sim.S;
    if (shared === !!S.options.sharedMoney) return;
    const ids = S.order.filter(id => S.players[id]);
    if (shared) { S.purse = ids.reduce((s, id) => s + (S.players[id].money || 0), 0); for (const id of ids) S.players[id].money = 0; }
    else { const each = Math.floor((S.purse || 0) / Math.max(1, ids.length)); for (const id of ids) S.players[id].money = each; S.purse = 0; }
    S.options.sharedMoney = shared;
  }

  // ---------------------------------------------------------------- seats
  const online = pid => { for (const c of clients) if (c.pid === pid) return true; return false; };
  const nameOf = pid => S.players[pid]?.name || 'A player';
  const claimed = () => [...owners.values()].filter(o => !o.kicked).length;
  const freePid = () => { for (let k = 1; k < 99; k++) if (!S.players['p' + k]) return 'p' + k; return null; };
  function setHost(pid) {
    host = pid;
    for (const id of S.order) if (S.players[id]) S.players[id].host = id === pid;
  }

  function attach(conn, { token, acct = null, pname = null }) {
    if (closed) return { error: 'This region is closed.', code: 'join' };
    if (banned.has(token) || (acct && banned.has('a:' + acct))) return { error: 'The host removed you from this region.', code: 'kicked' };
    let pid = null;
    for (const [id, o] of owners) if (!o.kicked && ((o.token && o.token === token) || (acct && o.acct === acct))) { pid = id; break; }
    const name = cleanName(pname, 24);
    let fresh = false;
    if (!pid && claimed() >= O.seats) return { error: `This region is full (${O.seats} of ${O.seats} players).`, code: 'full' };
    flush();                       // the others first hear what happened before this page came in (its snapshot has it all)
    if (!pid) {
      if (claimFirst && !owners.has(claimFirst)) { pid = claimFirst; claimFirst = null; }
      else {
        pid = freePid();
        if (!pid) return { error: 'This region has no seat left.', code: 'full' };
        sim.addPlayer({ id: pid, name: name || `Mayor ${S.order.length + 1}` });
      }
      owners.set(pid, { token, acct, name: null, seen: now(), kicked: false });
      fresh = true;
    }
    const o = owners.get(pid);
    o.token = token; if (acct) o.acct = acct; o.seen = now();
    if (name && S.players[pid]) S.players[pid].name = name;
    if (host == null || !owners.has(host) || owners.get(host).kicked) setHost(pid);
    conn.pid = pid;
    clients.add(conn);
    lastActive = now(); dirty = true;
    log('room.join', { code, pid, fresh, players: clients.size });
    // the room card first (the page learns its player id), then the region as it stands, then everyone hears
    send(conn, roomInfo(conn));
    const snap = pack({ t: 'snap', snap: sim.snapshot() });
    bin(conn, snap);
    flush();                       // the new seat (and its name) to everyone
    for (const c of clients) if (c !== conn) { send(c, roomInfo(c)); send(c, { t: 'say', kind: 'join', pid, text: fresh ? `${nameOf(pid)} joined the region` : `${nameOf(pid)} is back` }); }
    return { pid, snapBytes: snap.length };
  }
  function detach(conn, { left = false } = {}) {
    if (!clients.delete(conn)) return;
    const pid = conn.pid; conn.pid = null;
    if (owners.has(pid)) owners.get(pid).seen = now();
    lastActive = now(); dirty = true;
    if (left && pid === host) { const next = S.order.find(id => id !== pid && online(id)); if (next) setHost(next); }
    for (const c of clients) send(c, { t: 'say', kind: 'leave', pid, text: left ? `${nameOf(pid)} left the region` : `${nameOf(pid)} lost the connection` });
    broadcastRoom();
    flush();
  }

  // ---------------------------------------------------------------- what goes out
  const send = (c, obj) => { const s = JSON.stringify(obj); stats.bytesOut += s.length; c.send(s); };
  const bin = (c, u8) => { stats.bytesOut += u8.length; c.bin(u8); };
  function roomInfo(c) {
    return { t: 'room', code, name: O.name, you: c?.pid ?? null, host, public: O.public, seats: O.seats, speed, day: S.day, options: S.options,
      players: S.order.map(pid => { const p = S.players[pid] || {}, o = owners.get(pid); return { pid, name: p.name, color: p.color, online: online(pid), host: pid === host, open: !o, kicked: !!o?.kicked }; }) };
  }
  function broadcastRoom() { for (const c of clients) send(c, roomInfo(c)); }

  /** The sim's changes since the last call → every page (or one page, `only`, which then gets nothing new for the others). */
  function flush(only = null) {
    const c = sim.changes();
    for (const k of DIFFED) { const s = JSON.stringify(c[k]); if (s === last[k]) delete c[k]; else last[k] = s; }
    // the month block repeats while it is the first day of a month: its history row goes out once
    if (c.month) { if (histDay === c.day) c.month = { ...c.month, history: [] }; else histDay = c.day; }
    if (c.events) for (const e of c.events) if (e.kind === 'buy' || e.kind === 'town' || e.kind === 'gift') dirty = true;
    const u8 = pack({ t: 'chg', chg: c });
    stats.chg++; stats.chgBytes += u8.length;
    if (only) bin(only, u8); else for (const x of clients) bin(x, u8);
    return u8.length;
  }

  // ---------------------------------------------------------------- a page's messages (net-host.js validate has checked their shape)
  const isHost = c => c.pid != null && c.pid === host;
  function message(c, m) {
    if (c.pid == null) return;
    lastActive = now();
    switch (m.t) {
      case 'cmd': {
        const r = sim.command(c.pid, m.cmd);
        stats.cmds++; if (!r.ok) stats.refused++;
        if (r.err) { log('room.cmd-error', { code, type: m.cmd.type, err: r.err }); delete r.err; }
        send(c, { t: 'res', ref: m.ref, r });
        if (r.ok) { dirty = true; flush(); }
        return;
      }
      case 'speed': {
        if (!isHost(c) && S.options.speedBy !== 'anyone') return send(c, { t: 'err', code: 'speed', msg: 'Only the host sets the speed in this region' });
        const s = Math.max(0, Math.min(4, m.s));
        if (s === speed) return;
        speed = s; if (!speed) acc = 0;
        broadcastRoom();
        if (!isHost(c)) for (const x of clients) if (x !== c) send(x, { t: 'say', kind: 'speed', pid: c.pid, text: speed ? `${nameOf(c.pid)} set the speed to ×${s}` : `${nameOf(c.pid)} paused the region` });
        return;
      }
      case 'opt': {
        if (!isHost(c)) return send(c, { t: 'err', code: 'host', msg: 'Only the host changes the room' });
        if (m.key === 'public' && typeof m.value === 'boolean') O.public = m.value;
        else if (m.key === 'speedBy' && (m.value === 'host' || m.value === 'anyone')) S.options.speedBy = m.value;
        else return;
        dirty = true; broadcastRoom(); flush();
        return;
      }
      case 'map': {
        const d = MAP_LAYERS.includes(m.name) ? sim.map(m.name) : null;
        return bin(c, pack({ t: 'map', ref: m.ref, name: m.name, data: d || new Uint8Array(0) }));
      }
      case 'cur': {
        const msg = JSON.stringify({ t: 'cur', pid: c.pid, x: Math.round(m.x * 10) / 10, z: Math.round(m.z * 10) / 10, ...(m.k ? { k: m.k } : {}) });
        for (const x of clients) if (x !== c) { stats.bytesOut += msg.length; x.send(msg); }
        return;
      }
      case 'kick': {
        if (!isHost(c)) return send(c, { t: 'err', code: 'host', msg: 'Only the host removes players' });
        const o = owners.get(m.pid);
        if (!o || m.pid === host) return;
        o.kicked = true;
        if (o.token) banned.add(o.token); if (o.acct) banned.add('a:' + o.acct);
        o.token = null; o.acct = null;
        for (const x of [...clients]) if (x.pid === m.pid) { send(x, { t: 'kicked' }); clients.delete(x); x.pid = null; x.room = null; }
        for (const x of clients) send(x, { t: 'say', kind: 'kick', pid: m.pid, text: `The host removed ${nameOf(m.pid)} from the region` });
        dirty = true; broadcastRoom();
        return;
      }
    }
  }

  /** dtMs of real time: the region's days (only while somebody is in it). */
  function step(dtMs) {
    if (closed || !clients.size) return;
    const t = now();
    if (host != null && !online(host) && t - (owners.get(host)?.seen || 0) > AWAY_MS) {
      const next = S.order.find(id => online(id));
      if (next && next !== host) { const was = host; setHost(next); for (const c of clients) send(c, { t: 'say', kind: 'host', pid: next, text: `${nameOf(was)} has been away a minute: ${nameOf(next)} is the host now` }); broadcastRoom(); flush(); }
    }
    if (!speed) return;
    acc += dtMs * speed;
    const dayMs = Math.max(50, tuning.dayMs || 500);
    let n = 0;
    while (acc >= dayMs && n < 8) {
      acc -= dayMs;
      const a = performance.now();
      sim.day();
      const ms = performance.now() - a;
      stats.days++; stats.dayMs += ms; stats.maxDayMs = Math.max(stats.maxDayMs, ms);
      flush();
      n++;
    }
    if (acc > dayMs * 8) acc = 0;                   // fell behind: drop the backlog rather than race
    dirty = true; lastActive = t;
  }

  /** What the store keeps. */
  function save() {
    lastSave = now(); dirty = false;
    return { v: ROOM_FORMAT, code, O, owners: [...owners], banned: [...banned], host, speed, created, sim: sim.save() };
  }
  function meta() {
    const towns = S.towns || [];
    return { code, name: O.name, public: O.public, seats: O.seats, players: clients.size, claimed: claimed(), day: S.day, age: S.age, kind: S.kind,
      towns: towns.length, pop: towns.reduce((s, t) => s + (t.pop || 0), 0), shared: !!S.options.sharedMoney, hostName: host ? nameOf(host) : null,
      names: S.order.map(id => S.players[id]?.name).filter(Boolean).slice(0, 6), lastActive, created,
      owners: [...owners].map(([pid, o]) => ({ pid, name: nameOf(pid), token: o.token, acct: o.acct, kicked: !!o.kicked })) };
  }
  function close(why) {
    closed = true;
    for (const c of [...clients]) { send(c, { t: 'say', kind: 'closed', text: why === 'restart' ? 'The server is restarting — you will be back in a moment' : 'This region closed' }); c.pid = null; }
    clients.clear();
  }
  return {
    code, O, sim, S, stats, attach, detach, message, step, save, meta, close, roomInfo,
    get size() { return clients.size; }, get host() { return host; }, get speed() { return speed; }, get lastActive() { return lastActive; },
    wantsSave: () => dirty && now() - lastSave >= SAVE_EVERY_MS,
    get dirty() { return dirty; },
  };
}
