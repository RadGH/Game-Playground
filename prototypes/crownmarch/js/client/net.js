// Crownmarch online (R4): the browser's end of the room server. One WebSocket, hello with this browser's token (kept in
// localStorage, so a refreshed page or a phone that slept gets its seat back) and, when signed in on games.radgh.com, a
// one-time ticket (the same seat from another device). Handlers by message type, binary frames to `bin`, a ping for the
// connection pill, and reconnecting by itself (back into the game it was in) when the line drops or the server restarts.
// Copied from Wyrmroad's js/net/client.js (+ Deepmark's ticket).
//
//   const net = createNet({ getTicket })   await net.connect()   net.on('room', fn)   net.send({ t: 'join', code })
//   net.ask(msg) → Promise(res)            a request with a `ref`, answered by { t: 'res', ref, res }
import { PROTOCOL, PORTS } from '../net/protocol.js';

export const TOKEN_KEY = 'crownmarch.online-token';
export const GAMES_KEY = 'crownmarch.games';          // the codes of games this browser played (the session list asks about them)

/** Where the room server is: ?server=… wins; the live site through its own address; on the LAN the page servers' ports
 *  pair with the room servers' (8400 stable → 8732, 8442 → wss 8733; 8401 dev → 8730, 8441 → wss 8731). */
export function serverUrl(loc = location) {
  const q = new URLSearchParams(loc.search).get('server'); if (q) return q;
  if (/(^|\.)games\.radgh\.com$/.test(loc.hostname)) return `wss://${loc.host}/ws/crownmarch`;
  const secure = loc.protocol === 'https:', stable = ['8400', '8442'].includes(loc.port);
  return `${secure ? 'wss' : 'ws'}://${loc.hostname || 'localhost'}:${secure ? (stable ? PORTS.stableTls : PORTS.devTls) : (stable ? PORTS.stable : PORTS.dev)}/ws`;
}
const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window */ } },
};
/** The games this browser has been in (newest first): the session list asks the server about these too. */
export function rememberGame(code, name) {
  let list = []; try { list = JSON.parse(store.get(GAMES_KEY, '[]')); } catch { list = []; }
  list = [{ code, name: name || null, at: Date.now() }, ...list.filter(g => g.code !== code)].slice(0, 24);
  store.set(GAMES_KEY, JSON.stringify(list));
}
export function rememberedGames() { try { return JSON.parse(store.get(GAMES_KEY, '[]')); } catch { return []; } }

export function createNet({ url = serverUrl(), getTicket = async () => null, WebSocketImpl = globalThis.WebSocket } = {}) {
  let ws = null, state = 'closed', wanted = false, tries = 0, connecting = null, refN = 0, pingT = null;
  const handlers = new Map(), waits = new Map();
  const net = {
    url, rtt: null, build: null, drops: 0, code: null, joinAs: null, token: store.get(TOKEN_KEY), account: null,
    bytesIn: 0, since: performance.now(),
    get state() { return state; },
    on(type, fn) { if (!handlers.has(type)) handlers.set(type, new Set()); handlers.get(type).add(fn); return () => handlers.get(type)?.delete(fn); },
    connect, send, ask, close,
  };
  const emit = (type, m) => { for (const fn of [...(handlers.get(type) || [])]) { try { fn(m); } catch (e) { console.error('[crownmarch online]', type, e); } } };
  function setState(s) { state = s; emit('state', { state: s }); }
  function connect() {
    wanted = true;
    if (state === 'open') return Promise.resolve();
    if (connecting) return connecting;
    connecting = new Promise((res, rej) => {
      try { ws = new WebSocketImpl(url); } catch (e) { connecting = null; rej(e); return; }
      ws.binaryType = 'arraybuffer';
      setState('connecting');
      const fail = setTimeout(() => { if (state !== 'open') { try { ws.close(); } catch { /* gone */ } } }, 12000);
      ws.onopen = async () => {
        let ticket = null; try { ticket = await Promise.race([getTicket(), new Promise(r => setTimeout(() => r(null), 1500))]); } catch { ticket = null; }
        raw({ t: 'hello', v: PROTOCOL, ...(net.token ? { token: net.token } : {}), ...(ticket ? { ticket } : {}) });
      };
      ws.onmessage = ev => {
        if (typeof ev.data !== 'string') { net.bytesIn += ev.data.byteLength; emit('bin', ev.data); return; }
        net.bytesIn += ev.data.length;
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (m.t === 'welcome') {
          clearTimeout(fail); tries = 0; net.build = m.build; connecting = null;
          if (m.token !== net.token) { net.token = m.token; store.set(TOKEN_KEY, m.token); }
          setState('open');
          clearInterval(pingT); pingT = setInterval(() => send({ t: 'ping', at: performance.now() }), 4000);
          // back after a drop or a server restart: the same game, the same seat
          if (net.code) raw({ t: 'join', code: net.code, ...(net.joinAs || {}) });
          emit('open', m); res();
          return;
        }
        if (m.t === 'pong') { net.rtt = Math.round(performance.now() - m.at); emit('rtt', net.rtt); return; }
        if (m.t === 'res') { const w = waits.get(m.ref); if (w) { waits.delete(m.ref); w(m.res); } return; }
        if (m.t === 'account') net.account = m.name;
        if (m.t === 'room') net.code = m.code;
        if (m.t === 'left' || m.t === 'kicked' || m.t === 'ended') net.code = null;
        if (m.t === 'err' && m.code === 'version') wanted = false;
        emit(m.t, m); emit('*', m);
      };
      ws.onclose = () => {
        clearTimeout(fail); clearInterval(pingT);
        const was = state; connecting = null;
        if (was === 'open') net.drops++;
        setState('closed');
        for (const w of waits.values()) w(null); waits.clear();
        emit('close', { was });
        if (was !== 'open') rej(new Error('closed'));
        if (wanted) {                                  // drop or restart: try again (1, 2, 4… s, up to 10 s)
          const wait = Math.min(10000, 1000 * 2 ** tries++);
          setTimeout(() => { if (wanted && state === 'closed') connect().catch(() => {}); }, wait);
        }
      };
      ws.onerror = () => {};
    });
    return connecting;
  }
  function raw(obj) { if (ws?.readyState === 1) ws.send(JSON.stringify(obj)); }
  function send(obj) { if (state === 'open') raw(obj); }
  /** A request answered by the room (null when the line drops first). */
  function ask(obj) { return new Promise(r => { if (state !== 'open') return r(null); const ref = ++refN; waits.set(ref, r); raw({ ...obj, ref }); }); }
  /** Leave the game and hang up (your seat stays yours). */
  function close() { wanted = false; if (state === 'open') raw({ t: 'leave' }); net.code = null; try { ws?.close(); } catch { /* gone */ } setState('closed'); }
  return net;
}
