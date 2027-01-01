// The page's line to the room server: messages out as JSON, pictures of the world in (pack.js). Comes back by itself after a drop.
import { unpack } from './pack.js';
const KEY = 'cryptandcrown.token';
export const serverUrl = () => { const q = globalThis.CNC_SERVER; if (q) return q; const h = location.hostname, s = location.protocol === 'https:'; return h === 'games.radgh.com' ? 'wss://games.radgh.com/ws/cryptandcrown' : `${s ? 'wss' : 'ws'}://${h}:${s ? 8771 : 8770}/`; };
export function token() { let t; try { t = localStorage.getItem(KEY); } catch { /* private */ } if (!t) { t = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem(KEY, t); } catch { /* private */ } } return t; }
export class Link {
  constructor(on) { this.on = on; this.tries = 0; this.ping = 0; this.up = false; }
  async open(ticket) { this.ticket = ticket; clearTimeout(this.again); this.ws?.close(); const ws = this.ws = new WebSocket(serverUrl()); ws.binaryType = 'arraybuffer'; ws.onopen = async () => { const t = await this.ticket?.().catch(() => null); if (ws !== this.ws) return; this.up = true; this.tries = 0; this.send({ t: 'hi', token: token(), ticket: t ?? undefined }); this.on.up?.(); this.beat = setInterval(() => this.send({ t: 'ping', at: performance.now() }), 4000); };
    ws.onmessage = e => { if (ws !== this.ws) return; if (typeof e.data !== 'string') { this.on.frame(unpack(new Uint8Array(e.data)), performance.now() / 1000); return; } const m = JSON.parse(e.data); if (m.t === 'pong') { this.ping = Math.round(performance.now() - m.at); return; } this.on.message(m); }; ws.onclose = () => { if (ws !== this.ws) return; clearInterval(this.beat); const was = this.up; this.up = false; this.on.down?.(was); this.again = setTimeout(() => this.open(this.ticket), Math.min(8000, 600 * 1.7 ** this.tries++)); }; }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  cmd(i, c, o) { this.send({ t: 'cmd', i, c: { c, ...o } }); }
}
