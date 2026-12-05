// Fellhost online: what the game page uses. connect() talks to the game server; offline() runs the SAME hub
// (js/net/hub.js) inside the page with a loopback "socket", so solo play has the identical interface and rules and needs
// no server. Both return a `net` object:
//
//   const net = connect('ws://host:8690/ws', { troops, name, kinds })   (token: kept in localStorage; pass one to override)        or   offline({ troops, W, T, name })
//   net.on(kind, fn) → off()      kinds: welcome room rooms start result world meet arrive err left events status pong
//   net.onSnapshot(fn)            overworld views ('world') and battle checks ('sync')
//   net.onEvents(fn)              the battle's own events, every step (hit, die, burn, chain, order, rout, heroSnap …)
//   net.listRooms()  net.createRoom({ name, public, mode: 'world' | 'skirmish', perSide, seed, company })
//   net.joinRoom(code | null, company)   (null = quick join)    net.leave()   net.setReady(on)   net.start()
//   net.ride({ x, z } | { sx, sz } | { town })                   overworld
//   net.sendOrder(group, order, { x, z, facing })                battle (only your own groups: net.battle.me.groups)
//   net.sendHero(x, z, yaw)       call every frame; it goes out 10 a second and only when it moved
//   net.sendCast(spell, { x, z }, dir)   spell: chain nova fire dodge heal
//   net.update(dt)                every animation frame (seconds): steps your battle copy (and the offline hub)
//   net.battle                    the battle copy (js/net/battle-net.js mirror): .b = the battle to draw, .me = your
//                                 slot { hero, groups }, .heroPose(gid) for other heroes, .alpha for in-between drawing
//   net.room  net.world  net.status ('connecting' | 'online' | 'reconnecting' | 'offline' | 'closed')  net.ping  net.close()
import { PROTOCOL, STEP_HZ } from './protocol.js';
import { createBattleMirror } from './battle-net.js';
import { createHub } from './hub.js';

const TOKEN_KEY = 'fellhost.net.token';
const store = {
  get() { try { return globalThis.localStorage?.getItem(TOKEN_KEY) || null; } catch { return null; } },
  set(v) { try { globalThis.localStorage?.setItem(TOKEN_KEY, v); } catch { /* private window */ } },
};

/** Decode an overworld view (['w', …], js/net/world-room.js view) into named fields. */
export function decodeWorld(w, kinds = null) {
  return {
    day: w[1], hour: w[2] / 100, you: { x: w[3][0], z: w[3][1], busy: !!w[3][2] },
    players: w[4].map(([pid, x, z, busy]) => ({ pid, x, z, busy: !!busy })),
    parties: w[5].map(([id, k, x, z, n, mode, fighting]) => ({ id, kind: kinds ? kinds[k] : k, x, z, n, mode: ['wander', 'chase', 'flee'][mode] || 'wander', fighting: !!fighting })),
  };
}

function createNet({ troops, name, kinds, transport, token = null, mode }) {
  const handlers = new Map();
  const emit = (k, v) => { for (const fn of handlers.get(k) || []) { try { fn(v); } catch (e) { console.error(e); } } };
  const on = (k, fn) => { if (!handlers.has(k)) handlers.set(k, new Set()); handlers.get(k).add(fn); return () => handlers.get(k).delete(fn); };
  const net = {
    battle: null, room: null, world: null, you: null, status: mode === 'offline' ? 'offline' : 'connecting', ping: 0, bytesIn: 0, mode,
    on, onSnapshot: fn => { const a = on('world', fn), b = on('sync', fn); return () => { a(); b(); }; }, onEvents: fn => on('events', fn),
  };
  let heroSeq = 0, heroLast = null, heroAt = 0, clock = 0, asked = false;
  const send = m => transport.send(JSON.stringify(m));

  function onMessage(text) {
    net.bytesIn += text.length;
    let m; try { m = JSON.parse(text); } catch { return; }
    if (Array.isArray(m)) {
      if (m[0] === 'f') { if (net.battle) { net.battle.frame(m); if (net.battle.upTo - net.battle.b.tick > STEP_HZ * 10 && !asked) { asked = true; send({ t: 'resync' }); } } return; }
      if (m[0] === 's') { if (net.battle) net.battle.check(m); emit('sync', m); return; }
      if (m[0] === 'w') { net.world = decodeWorld(m, kinds); emit('world', net.world); return; }
      return;
    }
    switch (m.t) {
      case 'welcome': token = m.token; net.token = m.token; net.you = m.you; if (mode !== 'offline') store.set(m.token); break;
      case 'room': net.room = m; break;
      case 'start':
        net.battle = createBattleMirror({ setup: m.setup, troops, me: m.you, onEvents: ev => emit('events', ev), requestResync: () => send({ t: 'resync' }) });
        net.battle.id = m.battle; heroLast = null; asked = false;
        break;
      case 'full': if (net.battle && net.battle.id === m.battle) { net.battle.full(m.state); asked = false; } break;
      case 'result': if (net.battle) net.battle.catchUp(); break;
      case 'pong': net.ping = Math.round(now() - m.at); break;
    }
    emit(m.t, m);
    if (m.t === 'result') net.battle = null;
  }
  const now = () => (globalThis.performance?.now ? performance.now() : Date.now());

  transport.onopen = () => { net.status = mode === 'offline' ? 'offline' : 'online'; send({ t: 'hello', v: PROTOCOL, token: token || undefined, name: name || undefined }); emit('status', net.status); };
  transport.onmessage = onMessage;
  transport.onclose = (final) => { net.status = final ? 'closed' : 'reconnecting'; emit('status', net.status); };

  Object.assign(net, {
    listRooms: () => send({ t: 'rooms' }),
    createRoom: (o = {}) => send({ t: 'create', name: o.name, public: o.public ?? true, mode: o.mode || 'world', perSide: o.perSide, seed: o.seed, company: o.company }),
    joinRoom: (code, company) => send({ t: 'join', code: code || undefined, company }),
    leave: () => send({ t: 'leave' }),
    setReady: on => send({ t: 'ready', on: !!on }),
    start: () => send({ t: 'start' }),
    ride: o => send({ t: 'ride', ...o }),
    sendOrder: (group, order, at = {}) => send({ t: 'order', group, order, x: at.x, z: at.z, facing: at.facing }),
    sendHero(x, z, yaw) {
      const t = now();
      if (t - heroAt < 1000 / 10 - 1) return;
      if (heroLast && Math.abs(heroLast[0] - x) < 0.02 && Math.abs(heroLast[1] - z) < 0.02 && Math.abs(heroLast[2] - yaw) < 0.02) return;
      heroAt = t; heroLast = [x, z, yaw];
      send({ t: 'hero', x, z, yaw, seq: ++heroSeq });
    },
    sendCast: (spell, aim = {}, dir = null) => send({ t: 'cast', spell, ax: aim.x, az: aim.z, dir: dir ?? undefined }),
    pingNow: () => send({ t: 'ping', at: now() }),
    update(dt) {
      transport.tick?.(dt);
      if (net.battle) net.battle.update(dt);
      clock += dt;
      if (mode !== 'offline' && clock > 5) { clock = 0; net.pingNow(); }
    },
    close: () => transport.close(),
  });
  return net;
}

/** Online: a WebSocket to the game server, reconnecting by itself (0.5 s, then longer, up to 5 s). */
export function connect(url, { troops, name = null, kinds = null, token = null, WebSocketImpl = globalThis.WebSocket } = {}) {
  let ws = null, closed = false, wait = 500, timer = null;
  const transport = {
    send(text) { if (ws && ws.readyState === 1) ws.send(text); },
    close() { closed = true; clearTimeout(timer); try { ws?.close(1000); } catch { /* gone */ } },
  };
  const net = createNet({ troops, name, kinds, transport, token: token || store.get(), mode: 'online' });
  function open() {
    ws = new WebSocketImpl(url);
    ws.onopen = () => { wait = 500; transport.onopen(); };
    ws.onmessage = e => transport.onmessage(typeof e.data === 'string' ? e.data : String(e.data));
    ws.onclose = e => {
      transport.onclose(closed);
      if (closed || e?.code === 4000) return;               // 4000: the same player opened another page
      timer = setTimeout(open, wait); wait = Math.min(5000, wait * 2);
    };
    ws.onerror = () => {};
  }
  open();
  return net;
}

/**
 * Offline: the same hub in the page (no server, no network). `W` = data/world.json, `T` = the tuning (shared/tune.js
 * makeTuning), `troops` = the loaded troops (js/rules.js loadRules().troops). The hub steps on net.update(dt).
 */
export function offline({ troops, W, T, name = null, seed = 1 }) {
  const hub = createHub({ troops, W, T, seed, build: 'offline' });
  const inbox = [];
  let acc = 0, conn = null;
  const transport = {
    send(text) { conn.message(text); },
    close() { conn?.close(); transport.onclose(true); },
    tick(dt) {
      acc += dt;
      let n = 0;
      while (acc >= 1 / STEP_HZ && n < 8) { acc -= 1 / STEP_HZ; hub.step(); n++; }
      if (n === 8) acc = 0;
      while (inbox.length) transport.onmessage(inbox.shift());
    },
  };
  const net = createNet({ troops, name, kinds: Object.keys(W.bands), transport, mode: 'offline' });
  conn = hub.accept({ send: text => inbox.push(text) });
  // deliver replies right away (a menu should not wait for the next frame), but never inside the hub's own call
  const deliver = () => { while (inbox.length) transport.onmessage(inbox.shift()); };
  const raw = transport.send;
  transport.send = text => { raw(text); queueMicrotask(deliver); };
  net.hub = hub;
  queueMicrotask(() => transport.onopen());
  return net;
}
