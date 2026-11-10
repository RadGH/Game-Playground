// The front desk + the rooms. Pure (no sockets, no timers): server/main.mjs wires sockets and calls step() at 20 Hz.
// A room is one shared world (js/sim/world.js) for up to 4 players. M1: create / join by code, inputs, snapshots.
// M2 adds public lists, reconnect-by-token seats, host migration and the light character checks.
import { PROTOCOL, parseFrame, createBuckets, cleanCode, newCode, SNAP_EVERY } from './protocol.js';
import * as World from '../sim/world.js';

export const MAX_PLAYERS = 4;
export function createHub({ now = () => Date.now(), build = 'dev', seed = Date.now(), maxRooms = 200, log = () => {} } = {}) {
  const rooms = new Map();
  let s = seed >>> 0, serial = 0;
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const token = () => { let t = ''; for (let i = 0; i < 24; i++) t += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rand() * 36)]; return t; };

  function makeRoom() {
    const code = newCode(rand, c => rooms.has(c)); if (!code) return null;
    const room = { code, world: World.createWorld({ seed: (rand() * 2 ** 31) >>> 0 }), members: new Map(), host: null, made: now() };
    rooms.set(code, room); log('room', { code });
    return room;
  }
  /** Who is here and what they look like: sent whenever someone joins or leaves (looks never ride in snapshots). */
  function roster(room) { broadcast(room, { t: 'roster', host: room.host, players: [...room.world.players.values()].map(p => ({ id: p.id, name: p.name, look: p.look })) }); }
  function broadcast(room, obj) { const d = JSON.stringify(obj); for (const m of room.members.values()) m.send(d); }

  function accept(conn) {
    const buckets = createBuckets(now), S = { token: null, room: null, id: null };
    const send = obj => conn.send(JSON.stringify(obj));
    function leave() {
      const room = S.room; if (!room) return;
      room.members.delete(S.id); World.removePlayer(room.world, S.id);
      if (room.host === S.id) room.host = room.members.keys().next().value || null;
      broadcast(room, { t: 'left', id: S.id, host: room.host });
      roster(room);
      if (!room.members.size) rooms.delete(room.code);
      S.room = null; S.id = null;
    }
    function enter(room, character) {
      if (room.members.size >= MAX_PLAYERS) return send({ t: 'err', code: 'full', msg: 'That game is full (4 players).' });
      leave();
      S.id = 'p' + (++serial); S.room = room;
      room.members.set(S.id, { send: conn.send, name: String(character?.name || 'Wanderer').slice(0, 20) });
      if (!room.host) room.host = S.id;
      World.addPlayer(room.world, S.id, character || {});
      send({ t: 'joined', code: room.code, you: S.id, host: room.host, seed: room.world.seed, area: room.world.area.id });
      roster(room);
    }
    function message(frame) {
      const f = parseFrame(frame); if (f.bad) return;
      const msg = f.msg; if (!buckets.take(msg.t)) return;
      if (msg.t === 'ping') return send({ t: 'pong', at: msg.at });
      if (msg.t === 'hello') {
        if (msg.v !== PROTOCOL) return send({ t: 'err', code: 'version', msg: 'This page is out of date. Reload it.' });
        S.token = typeof msg.token === 'string' && /^[a-z0-9]{16,64}$/.test(msg.token) ? msg.token : token();
        return send({ t: 'welcome', token: S.token, build });
      }
      if (!S.token) return;
      if (msg.t === 'create') { if (rooms.size >= maxRooms) return send({ t: 'err', code: 'busy', msg: 'The server is full right now.' }); const r = makeRoom(); if (r) enter(r, msg.character); return; }
      if (msg.t === 'join') { const r = rooms.get(cleanCode(msg.code)); if (!r) return send({ t: 'err', code: 'nocode', msg: 'No game with that code.' }); return enter(r, msg.character); }
      if (msg.t === 'leave') return leave();
      if (msg.t === 'input' && S.room) return World.setInput(S.room.world, S.id, msg);
    }
    return { message, close: leave };
  }

  function step() {
    for (const room of rooms.values()) {
      World.step(room.world);
      if (room.world.tick % SNAP_EVERY === 0) broadcast(room, { t: 'snap', ...World.snapshot(room.world) });
    }
  }
  const status = () => ({ rooms: rooms.size, players: [...rooms.values()].reduce((n, r) => n + r.members.size, 0) });
  return { accept, step, status, rooms };
}
