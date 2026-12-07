// Deepmark online (round D6): the page's line to the co-op room server. Says hello with the tab token (a reload or a dropped
// line gets the same hero back in the same party) and, when signed in on games.radgh.com, a one-time ticket. Reconnects by
// itself after a drop and walks back into its party. The ping is measured every 2 s (the HUD's connection pill).
//
//   const net = createNet({ getTicket })   await net.connect()   net.on('s', fn)   net.send({ t: 'go', … })   net.close()
//   net.state: 'closed' | 'connecting' | 'open'    net.rtt (ms)    net.code (the party this tab is in, or null)
import { PROTOCOL, PORTS } from '../net/protocol.js';

const TOKEN_KEY = 'deepmark.net.token', ROOM_KEY = 'deepmark.net.room';
// per tab (sessionStorage): two tabs are two heroes; a reload of one tab is that same hero
const tab = {
  get: k => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* private window */ } },
};

/** wss://games.radgh.com/ws/deepmark live; on the LAN the dev server (8710 / wss 8711) for the dev pages (8401 / 8441),
 *  the stable one (8712 / 8713) for the stable pages (8400 / 8442); ?server= overrides. */
export function serverUrl(loc = location) {
  const q = new URLSearchParams(loc.search).get('server'); if (q) return q;
  if (/(^|\.)games\.radgh\.com$/.test(loc.hostname)) return `wss://${loc.host}/ws/deepmark`;
  const secure = loc.protocol === 'https:', stable = ['8400', '8442'].includes(loc.port);
  return `${secure ? 'wss' : 'ws'}://${loc.hostname}:${secure ? (stable ? PORTS.stableHttps : PORTS.devHttps) : (stable ? PORTS.stable : PORTS.dev)}/ws`;
}
/** The party this tab was in before a reload (its seat is kept for a while). */
export const lastRoom = () => tab.get(ROOM_KEY);

export function createNet({ url = serverUrl(), getTicket = async () => null, getChar = () => null } = {}) {
  const handlers = new Map();
  let ws = null, state = 'closed', wanted = false, tries = 0, connecting = null, timer = 0;
  const net = {
    url, build: null, rtt: null, infos: new Map(), infoNo: null, drops: 0, bytesIn: 0, sent: 0, code: tab.get(ROOM_KEY), lastHeard: 0,
    get state() { return state; },
    on(type, fn) { if (!handlers.has(type)) handlers.set(type, new Set()); handlers.get(type).add(fn); return () => handlers.get(type)?.delete(fn); },
    emit(type, m) { for (const fn of [...(handlers.get(type) || [])]) { try { fn(m); } catch (e) { console.error('[deepmark net]', type, e); } } },
    send(m) { if (ws?.readyState === 1 && state === 'open') { ws.send(JSON.stringify(m)); net.sent++; return true; } return false; },
    /** Remember (or forget) the party this tab is in. */
    setRoom(code) { net.code = code || null; tab.set(ROOM_KEY, net.code); },
    /** Send `m` and wait for the next message of type `reply` (or an 'err'). */
    request(m, reply, ms = 9000) {
      return new Promise((res, rej) => {
        const off1 = net.on(reply, x => { done(); res(x); });
        const off2 = net.on('err', x => { done(); rej(Object.assign(new Error(x.msg || 'Refused'), { code: x.code })); });
        const t = setTimeout(() => { done(); rej(new Error('The party server did not answer.')); }, ms);
        function done() { off1(); off2(); clearTimeout(t); }
        if (!net.send(m)) { done(); rej(new Error('Not connected to the party server.')); }
      });
    },
    connect() {
      wanted = true;
      if (state === 'open') return Promise.resolve();
      if (connecting) return connecting;
      connecting = new Promise((res, rej) => {
        let sock; try { sock = new WebSocket(url); } catch (e) { connecting = null; rej(e); return; }
        ws = sock; state = 'connecting'; net.emit('state', { state });
        const fail = setTimeout(() => { if (state !== 'open') { try { sock.close(); } catch { /* gone */ } } }, 8000);
        sock.onopen = async () => {
          let ticket = null; try { ticket = await getTicket(); } catch { ticket = null; }
          sock.send(JSON.stringify({ t: 'hello', v: PROTOCOL, ...(tab.get(TOKEN_KEY) ? { token: tab.get(TOKEN_KEY) } : {}), ...(ticket ? { ticket } : {}) }));
        };
        sock.onmessage = ev => {
          net.bytesIn += ev.data.length || 0; net.lastHeard = performance.now();
          let m; try { m = JSON.parse(ev.data); } catch { return; }
          if (m.t === 'welcome') {
            clearTimeout(fail); state = 'open'; tries = 0; connecting = null;
            net.build = m.build; tab.set(TOKEN_KEY, m.token);
            // back after a drop or a reload: the party still holds this hero's seat → walk back in
            const code = m.back || null;
            if (code && net.code === code) { const c = getChar(); if (c) net.send({ t: 'join', code, char: c }); }
            else if (net.code && !code) { const was = net.code; net.setRoom(null); net.emit('lost', { code: was }); }
            net.emit('state', { state }); net.emit('open', m); res();
            return;
          }
          if (m.t === 'pong') { net.rtt = Math.round(performance.now() - m.at); net.emit('ping', { rtt: net.rtt }); return; }
          if (m.t === 'room') net.setRoom(m.code);
          // every unit's info is sent once: keep it from the first snapshot of a place (the page may still be loading it)
          if (m.t === 'place') { net.infos = new Map(); net.infoNo = m.no; }
          if (m.t === 's' && m.i && m.no === net.infoNo) for (const [k, v] of Object.entries(m.i)) net.infos.set(k, v);
          if (m.t === 'left') net.setRoom(null);
          net.emit(m.t, m);
        };
        sock.onclose = () => {
          clearTimeout(fail);
          const was = state;
          state = 'closed'; ws = null; net.emit('state', { state });
          if (connecting) { connecting = null; rej(new Error('Could not reach the party server.')); }
          if (was === 'open') net.drops++;
          if (wanted) { const wait = Math.min(6000, 500 * 2 ** tries++); setTimeout(() => { if (wanted && state === 'closed') net.connect().catch(() => {}); }, wait); }
        };
        sock.onerror = () => {};
      });
      return connecting;
    },
    close() { wanted = false; clearInterval(timer); try { ws?.close(); } catch { /* gone */ } },
    /** Leave the party for good (back to playing alone). */
    leave() { net.send({ t: 'leave' }); net.setRoom(null); },
  };
  timer = setInterval(() => { if (state === 'open') net.send({ t: 'ping', at: performance.now() }); }, 2000);
  return net;
}
