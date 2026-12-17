// The games.radgh.com admin hooks (same routes and header as Tumblefair's server/rgs.mjs createAdminFeed):
//   GET  /internal/admin/feed     -> { game, build, uptime_s, online: { rooms, players }, reports: [], ratings: [], rooms: [...] }
//   POST /internal/admin/action   { action: 'close', code } -> { ok, closed }   (close one room, e.g. a stuck one)
// Switched on only when RGS_ADMIN_SECRET is set (otherwise 404, as if they did not exist); every call needs the header
// `x-rgs-admin: <secret>` (compared in constant time; a wrong one gets 403). Wyrmroad's bug reports and ratings go
// through the playground's own report box (rgs api), not this server — so `reports` and `ratings` are always empty here.
import { createHash, timingSafeEqual } from 'node:crypto';

const same = (a, b) => { const x = createHash('sha256').update(String(a)).digest(), y = createHash('sha256').update(String(b)).digest(); return timingSafeEqual(x, y); };

/**
 * The insights tally (R9.10, game-standards §5): pages post batches of { e, p } (js/ui/insights.js) to /tally; this
 * counts them per day (the last 14 days kept in memory, visitors as a salted hash of the address that is never stored
 * or logged as such) and writes each kept event as one log line ('insight'), which tools/insights-report.mjs reads.
 * Lives here (not its own file) so the room server's release list needs nothing new.
 */
const EVENT = /^[a-z][a-z0-9_]{0,23}$/;
export function createTally({ log = () => {}, now = () => Date.now(), salt = String(Math.random()) } = {}) {
  const days = new Map();          // 'YYYY-MM-DD' → { visitors: Set, events: { name: n }, chapters: { id: { clear, lost, leave, secs } } }
  const day = () => new Date(now()).toISOString().slice(0, 10);
  const clean = p => { const o = {}; if (!p || typeof p !== 'object') return o; for (const [k, v] of Object.entries(p).slice(0, 10)) { if (!EVENT.test(k)) continue; if (typeof v === 'number' && Number.isFinite(v)) o[k] = Math.round(v * 100) / 100; else if (typeof v === 'boolean') o[k] = v; else if (typeof v === 'string') o[k] = v.slice(0, 32); } return o; };
  /** list = the page's batch (parsed JSON); ip = the visitor (only its hash is kept). → how many were counted. */
  function take(list, ip = '') {
    if (!Array.isArray(list)) return 0;
    const d = day();
    if (!days.has(d)) { days.set(d, { visitors: new Set(), events: {}, chapters: {} }); while (days.size > 14) days.delete(days.keys().next().value); }
    const D = days.get(d);
    D.visitors.add(createHash('sha256').update(salt + ip).digest('base64').slice(0, 12));
    let n = 0;
    for (const x of list.slice(0, 30)) {
      if (!x || !EVENT.test(x.e)) continue;
      const p = clean(x.p);
      D.events[x.e] = (D.events[x.e] || 0) + 1;
      if (typeof p.chapter === 'string' && ['start', 'clear', 'lost', 'leave'].includes(x.e)) {
        const c = D.chapters[p.chapter] || (D.chapters[p.chapter] = { start: 0, clear: 0, lost: 0, leave: 0, secs: 0 });
        c[x.e]++; if (x.e === 'clear' && p.time > 0) c.secs += p.time;
      }
      log('insight', { e: x.e, ...p });
      n++;
    }
    return n;
  }
  function counts() {
    const out = [...days].map(([d, D]) => ({ day: d, visitors: D.visitors.size, events: { ...D.events }, chapters: D.chapters }));
    const events = {}; for (const D of out) for (const [k, v] of Object.entries(D.events)) events[k] = (events[k] || 0) + v;
    return { days: out, totals: { visitors: out.reduce((a, D) => a + D.visitors, 0), events } };
  }
  return { take, counts };
}

export function createAdminFeed({ game = 'wyrmroad', build = 'dev', hub, secret = process.env.RGS_ADMIN_SECRET || '', started = Date.now(), tally = null }) {
  const reply = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
  function feed() {
    const st = hub.status();
    return { game, build, uptime_s: Math.round((Date.now() - started) / 1000), online: { rooms: st.rooms, players: st.players }, reports: [], ratings: [],
      counts: tally ? tally.counts() : { days: [], totals: { visitors: 0, events: {} } }, status: st, rooms: hub.detail() };
  }
  function action(body) {
    if (body?.action === 'close' && typeof body.code === 'string') {
      const room = hub.rooms.get(body.code.toUpperCase());
      if (!room) return { code: 404, body: { ok: false, error: { code: 'no_room' } } };
      room.close('admin'); hub.rooms.delete(body.code.toUpperCase());
      return { code: 200, body: { ok: true, closed: body.code.toUpperCase() } };
    }
    if (body?.action === 'report') return { code: 400, body: { ok: false, error: { code: 'reports_elsewhere', message: 'Wyrmroad reports live in the playground report box.' } } };
    return { code: 400, body: { ok: false, error: { code: 'bad_action' } } };
  }
  function handle(req, res, path) {
    if (path !== '/internal/admin/feed' && path !== '/internal/admin/action') return false;
    if (!secret) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); return true; }
    const given = req.headers['x-rgs-admin'];
    if (typeof given !== 'string' || !same(given, secret)) { reply(res, 403, { ok: false, error: { code: 'forbidden' } }); return true; }
    if (path === '/internal/admin/feed') {
      if (req.method !== 'GET') { reply(res, 405, { ok: false }); return true; }
      reply(res, 200, feed()); return true;
    }
    if (req.method !== 'POST') { reply(res, 405, { ok: false }); return true; }
    let size = 0, over = false; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 16 * 1024) { over = true; req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (over) return reply(res, 413, { ok: false });
      let body; try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return reply(res, 400, { ok: false, error: { code: 'bad_json' } }); }
      const r = action(body); reply(res, r.code, r.body);
    });
    return true;
  }
  return { handle, feed, action };
}
