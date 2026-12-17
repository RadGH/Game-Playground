// Test harness for online rooms: the real hub with fake sockets and a fake clock, and browser clients that run the real
// browser code (js/net/session.js + mirror.js + snap.js) over a fake Net. Not a test file itself.
import assert from 'node:assert/strict';
import { createHub } from '../../server/hub.js';
import { loadData, loadTuning } from '../../server/data.js';
import { PROTOCOL } from '../../js/net/protocol.js';
import { createNetSession } from '../../js/net/session.js';
import { starterGear } from '../../js/sim/items.js';
import { normalizePreset } from '../../../../avatar-3d/tabard/js/preset.js';

export const data = loadData();
export const T = loadTuning();

export const heroOf = (cls, name, o = {}) => ({ name, cls, level: 2, xp: data.classes.levels[1], gear: starterGear(data.items, cls),
  preset: normalizePreset({ body: 'male', hair: { id: 'short', color: '#3a2a1a' } }), story: { reached: 2 }, ...o });

export function setup({ seed = 7, maxRooms, testHooks = true } = {}) {
  let t = 1e6;
  const hub = createHub({ data, T, now: () => t, seed, maxRooms, clock: () => 0, testHooks });
  const clients = [];
  function client(name, token) {
    const c = { name, inbox: [], token: null, room: null, errs: [], scenes: [], starts: [], results: [], overs: [], session: null, bytes: 0, events: [] };
    const handlers = new Map();
    const net = c.net = {
      state: 'open', rtt: 1, code: null, build: 'test',
      on(type, fn) { if (!handlers.has(type)) handlers.set(type, new Set()); handlers.get(type).add(fn); return () => handlers.get(type).delete(fn); },
      send: obj => c.conn.message(JSON.stringify(obj)),
    };
    c.connect = () => {
      c.conn = hub.accept({ ip: '10.0.0.' + clients.indexOf(c), send: d => {
        c.bytes += d.length; const m = JSON.parse(d); c.inbox.push(m);
        if (m.t === 'welcome') c.token = m.token;
        if (m.t === 'room') { c.room = m; net.code = m.code; }
        if (m.t === 'err') c.errs.push(m);
        if (m.t === 'scene') c.scenes.push(m);
        if (m.t === 'start') c.starts.push(m);
        if (m.t === 'result') c.results.push(m);
        if (m.t === 'over') c.overs.push(m);
        for (const fn of handlers.get(m.t) || []) fn(m);
      } });
      c.conn.message(JSON.stringify({ t: 'hello', v: PROTOCOL, ...(c.token ? { token: c.token } : {}) }));
    };
    c.send = obj => c.conn.message(JSON.stringify(obj));
    c.drop = () => c.conn.close();
    c.rejoin = () => { c.connect(); c.send({ t: 'join', code: c.room.code }); };
    /** Make the browser session for the latest 'start' and say this device is loaded. */
    c.load = async () => { c.session?.close(); c.session = await createNetSession({ net, data, T, start: c.starts.at(-1), now: () => t / 1000 }); c.send({ t: 'loaded' }); return c.session; };
    c.token = token || null;
    clients.push(c);
    c.connect();
    return c;
  }
  const room = code => hub.rooms.get(code);
  /** Run the server `sec` seconds at 60 steps a second; each(i) runs before every step (send inputs, tick sessions). */
  const run = (sec, each) => { for (let i = 0; i < Math.round(sec * 60); i++) { t += 1000 / 60; each?.(i); hub.step(); } };
  return { hub, client, run, room, clock: { get t() { return t; }, add(ms) { t += ms; } } };
}

/** Two players in a room with heroes, the host's chapter picked, through the ready check and the intro scene, loaded. */
export async function playing(env, { chapter = 'millbrook' } = {}) {
  const a = env.client('Ann'), b = env.client('Ben');
  a.send({ t: 'create' });
  const code = a.room.code;
  b.send({ t: 'join', code: code.toLowerCase() });
  a.send({ t: 'me', hero: heroOf('vanguard', 'Ann') });
  b.send({ t: 'me', hero: heroOf('arcanist', 'Ben') });
  a.send({ t: 'pick', chapter });
  a.send({ t: 'start' });
  b.send({ t: 'ready', on: true });
  assert.equal(env.room(code).phase, 'intro', 'the intro scene follows the ready check');
  a.send({ t: 'ready', on: true }); b.send({ t: 'ready', on: true });
  assert.equal(env.room(code).phase, 'play');
  await a.load(); await b.load();
  return { a, b, code, R: env.room(code) };
}

/** A tiny client-side brain: walk to the nearest foe in the view state, line up, attack. */
export function chase(G, myId, i) {
  const me = G.heroes.find(h => h.id === myId); if (!me) return {};
  const foes = G.foes.filter(f => f.team === 1 && f.state !== 'dead');
  if (!foes.length) return { mx: G.phase === 'walk' ? 1 : 0, mz: 0 };
  const f = foes.reduce((a, b) => (Math.abs(b.x - me.x) + Math.abs(b.z - me.z) < Math.abs(a.x - me.x) + Math.abs(a.z - me.z) ? b : a));
  const dx = f.x - me.x, dz = f.z - me.z;
  const inp = { mx: Math.abs(dx) > 1 ? Math.sign(dx) : Math.abs(dx) < 0.5 ? -Math.sign(dx) * 0.3 : 0, mz: Math.abs(dz) > 0.25 ? Math.sign(dz) : 0 };
  if (Math.abs(dx) < 1.4 && Math.abs(dz) < 0.5 && i % 12 === 0) { inp.attack = true; if (Math.sign(dx) !== me.dir) inp.mx = Math.sign(dx) * 0.3; }
  return inp;
}
