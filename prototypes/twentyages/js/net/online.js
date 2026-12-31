// The page's side of a room: stays connected, takes the old seat back after a drop.
const DEV = 8760;
export const roomUrl = () => /^(games\.radgh\.com|radgh\.github\.io)$/.test(location.hostname) ? 'wss://games.radgh.com/ws/twentyages' : location.protocol === 'https:' ? `wss://${location.hostname}:${DEV + 1}/ws/twentyages` : `ws://${location.hostname}:${DEV}/ws/twentyages`;
export function token() { try { let t = localStorage.getItem('twentyages.token'); if (!t) { t = [...crypto.getRandomValues(new Uint8Array(18))].map(b => b.toString(36).padStart(2, '0')).join(''); localStorage.setItem('twentyages.token', t); } return t; } catch { return token.once ??= [...crypto.getRandomValues(new Uint8Array(18))].map(b => b.toString(36).padStart(2, '0')).join(''); } }
export class Online {
  constructor({ name, url = globalThis.twentyAgesRooms ?? roomUrl(), onRoom, onSay, onError, onState }) { Object.assign(this, { name, url, onRoom, onSay, onError, onState }); this.code = null; this.closed = false; this.tries = 0; this.held = []; this.onFrame = null; this.ping = 0; }
  connect(first) { // first: { t: 'make' | 'join', code, choice }
    this.first = first; const ws = this.ws = new WebSocket(this.url); ws.binaryType = 'arraybuffer'; ws.onopen = () => { this.tries = 0; this.onState?.('on'); this.raw({ t: 'hi', token: token(), name: this.name }); this.raw(this.code ? { t: 'join', code: this.code } : this.first); };
    ws.onmessage = ({ data }) => { if (typeof data !== 'string') { const f = new Uint8Array(data); if (this.onFrame) { for (const h of this.held.splice(0)) this.onFrame(h); this.onFrame(f); } else if (this.held.push(f) > 600) this.held.length = 0; return; } const m = JSON.parse(data); if (m.t === 'room') { this.code = m.code; this.room = m; this.onRoom?.(m); } else if (m.t === 'say') this.onSay?.(m); else if (m.t === 'pong') this.ping = Math.round(performance.now() - m.at); else if (m.t === 'err') { if (m.gone || !this.code) { this.closed = true; ws.close(); } this.onError?.(m.why, !!m.gone); } };
    ws.onclose = () => { if (this.closed) return; if (!this.code && this.tries > 1) { this.closed = true; this.onError?.('Can’t reach the server', true); return; } this.onState?.('off'); this.tries++; this.again = setTimeout(() => { this.held.length = 0; this.connect(this.first); }, Math.min(8000, 500 * 1.7 ** this.tries)); }; this.beat ??= setInterval(() => this.raw({ t: 'ping', at: performance.now() }), 5000);
  }
  raw(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  send(cmd) { this.raw({ t: 'cmd', cmd }); }
  leave() { this.raw({ t: 'leave' }); this.close(); }
  close() { this.closed = true; clearInterval(this.beat); clearTimeout(this.again); setTimeout(() => this.ws?.close(), 50); }
}
