// A stand-in for rgs-api (games.radgh.com/api) that keeps everything in memory, for testing the browser side of the
// shared accounts (shared/rgs-account.js, rgs-signin.js, and the rads-game-server account + admin pages) with no
// database. It follows the contract in rads-game-server/docs/API.md; it is NOT the real server.
//
//   node tests/support/rgs-mock-api.mjs --port 8609 [--site ~/claude/rads-game-server/site] [--wait 25000]
//     /api/...         the mock API
//     /playground/...  this playground (so /playground/shared/rgs-account.js resolves like on games.radgh.com)
//     /...             --site, if given (account/ and admin/ pages)
//
// Seeded accounts (password "password123" for all): radley (admin), tvhero (a Thousandvale account), plain.
// From a test: import { startMock } from './support/rgs-mock-api.mjs'; const m = await startMock({ port });
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLAYGROUND = path.resolve(HERE, '../..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const WORDS = ['FROG', 'MOON', 'LAMP', 'BELL', 'KITE', 'ROSE', 'WOLF', 'PEAR', 'DRUM', 'SAND'];
const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

export async function startMock({ port = 8609, site = null, playground = PLAYGROUND, waitMs = 25000 } = {}) {
  const users = new Map();     // id -> user record (with password)
  const sessions = new Map();  // token -> user id
  const pairs = new Map();     // code -> { secret, game, check, state, userId, expires }
  const feedState = {};        // report id -> { state, note }
  let n = 0;
  function addUser({ username, email = null, password, admin = false, tv = false }) {
    const id = `u${++n}`;
    users.set(id, { id, username, email, password, admin, tv, created_at: new Date(Date.now() - n * 864e5).toISOString(), last_sign_in_at: null });
    return users.get(id);
  }
  addUser({ username: 'radley', email: 'radley@example.com', password: 'password123', admin: true, tv: true });
  addUser({ username: 'tvhero', password: 'password123', tv: true });
  addUser({ username: 'plain', email: 'plain@example.com', password: 'password123' });

  const pub = u => ({ id: u.id, email: u.email, username: u.username, name: u.username || u.email, admin: u.admin, linked: { thousandvale: u.tv },
    created_at: u.created_at, email_confirmed_at: u.email ? u.created_at : null, app_metadata: { provider: u.tv ? 'thousandvale' : 'rgs' } });
  function session(res, u) {
    const t = crypto.randomBytes(16).toString('hex');
    sessions.set(t, u.id); u.last_sign_in_at = new Date().toISOString();
    res.setHeader('set-cookie', `rgs_session=${t}; Path=/; HttpOnly; SameSite=Lax`);
    return { access_token: t, expires_at: Math.floor(Date.now() / 1000) + 30 * 86400, user: pub(u) };
  }
  function who(req) {
    const bearer = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
    const cookie = /(?:^|;\s*)rgs_session=([^;]+)/.exec(req.headers.cookie || '')?.[1];
    const id = sessions.get(bearer) || sessions.get(cookie);
    return id ? users.get(id) : null;
  }
  const send = (res, code, body) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)); };
  const err = (res, code, c, message) => send(res, code, { error: { code: c, message: message || c } });

  const feeds = {
    tumblefair: () => ({ game: 'tumblefair', build: 'tf-2026-10-23', uptime_s: 86000, online: { rooms: 2, players: 5 },
      reports: [
        { id: 'tf1', at: new Date(Date.now() - 3600e3).toISOString(), state: 'new', kind: 'bug', text: 'The dice got stuck on the pier board.', page: 'board', who: 'Mo' },
        { id: 'tf2', at: new Date(Date.now() - 86400e3).toISOString(), state: 'done', kind: 'idea', text: 'More hats please', note: 'Added six.' },
      ],
      ratings: [{ id: 'golem-smash', name: 'Golem Smash', up: 14, down: 2, plays: 30, reasons: { fun: 9, 'too long': 2 } }, { id: 'putt-party', name: 'Putt Party', up: 4, down: 5, plays: 11 }] }),
    knockabout: () => ({ game: 'knockabout', build: 'ka-0.3', uptime_s: 4000, online: { rooms: 1, players: 2 },
      reports: [{ id: 'ka1', at: new Date(Date.now() - 7200e3).toISOString(), state: 'new', kind: 'bug', text: 'Fell through the saw arena floor.' }],
      ratings: [{ id: 'sawmill', name: 'Sawmill', up: 8, down: 1, plays: 20 }], counts: { votes: { sawmill: 12, rooftop: 7 } } }),
    thousandvale: () => ({ game: 'thousandvale', build: 'pt12', uptime_s: 999999, online: { players: 3 },
      reports: [{ id: 'tv1', at: new Date(Date.now() - 600e3).toISOString(), state: 'new', kind: 'bug', text: 'Ship to Port Vharl left without me.', who: 'tvhero' }],
      resets: [{ username: 'tvhero', at: new Date().toISOString(), used: false }] }),
  };
  const withState = f => ({ ...f, reports: (f.reports || []).map(r => ({ ...r, ...(feedState[r.id] || {}) })) });

  async function body(req) { let s = ''; for await (const c of req) s += c; try { return JSON.parse(s || '{}'); } catch { return {}; } }

  async function api(req, res, url) {
    const p = url.pathname.replace(/^\/api/, ''), m = req.method;
    if (m === 'POST' && !/application\/json/.test(req.headers['content-type'] || '')) return err(res, 415, 'bad_content_type');
    const b = m === 'POST' ? await body(req) : {};
    const me = who(req);
    if (p === '/health') return send(res, 200, { ok: true, mock: true });
    if (p === '/auth/signup' && m === 'POST') {
      if (!/^[A-Za-z0-9._-]{3,20}$/.test(b.username || '')) return err(res, 400, 'bad_username');
      if ([...users.values()].some(u => u.username?.toLowerCase() === b.username.toLowerCase())) return err(res, 400, 'username_taken');
      if (!b.password || b.password.length < 8) return err(res, 400, 'weak_password');
      if (b.email && !/^\S+@\S+\.\S+$/.test(b.email)) return err(res, 400, 'validation_failed');
      if (b.email && [...users.values()].some(u => u.email === b.email)) return err(res, 400, 'user_already_exists');
      const u = addUser({ username: b.username, email: b.email || null, password: b.password });
      return send(res, 200, { user: pub(u), session: session(res, u) });
    }
    if (p === '/auth/token' && m === 'POST') {
      const login = String(b.login || b.email || '').toLowerCase();
      const u = [...users.values()].find(x => x.username?.toLowerCase() === login || x.email?.toLowerCase() === login);
      if (!u || u.password !== b.password) return err(res, 400, 'invalid_credentials');
      return send(res, 200, { session: session(res, u) });
    }
    if (p === '/auth/username') { const nm = (url.searchParams.get('name') || '').trim(); return send(res, 200, { name: nm, free: ![...users.values()].some(u => u.username?.toLowerCase() === nm.toLowerCase()) }); }
    if (p === '/auth/user') return me ? send(res, 200, { user: pub(me) }) : err(res, 401, 'bad_jwt');
    if (p === '/auth/session') return send(res, 200, { user: me ? pub(me) : null });
    if (p === '/auth/logout' && m === 'POST') { res.setHeader('set-cookie', 'rgs_session=; Path=/; Max-Age=0'); return send(res, 200, {}); }
    if (p === '/auth/password' && m === 'POST') {
      if (!me) return err(res, 401, 'bad_jwt');
      if (me.tv) return err(res, 400, 'tv_password');
      if (me.password !== b.old) return err(res, 400, 'invalid_credentials');
      if (!b.password || b.password.length < 8) return err(res, 400, 'weak_password');
      me.password = b.password; return send(res, 200, {});
    }
    if (p === '/auth/ticket' && m === 'POST') return me ? send(res, 200, { ticket: `t_${b.game}_${me.id}_${crypto.randomBytes(4).toString('hex')}`, expires_in: 60, user: pub(me) }) : err(res, 401, 'bad_jwt');
    if (p === '/auth/pair' && m === 'POST') {
      const code = crypto.randomBytes(4).toString('hex').toUpperCase(), secret = crypto.randomBytes(16).toString('hex');
      const pr = { code, secret, game: b.game || 'site', check: WORDS[crypto.randomInt(WORDS.length)], state: 'waiting', userId: null, expires: Date.now() + 5 * 60e3, waiters: [] };
      pairs.set(code, pr);
      const host = req.headers.host;
      return send(res, 200, { code, secret, check: pr.check, url: `http://${host}/account/?pair=${code}`, expires_at: new Date(pr.expires).toISOString() });
    }
    const live = code => { const pr = pairs.get(code); return pr && pr.expires > Date.now() ? pr : null; };
    const wake = pr => { for (const w of pr.waiters.splice(0)) w(); };
    if (p === '/auth/pair/info') { const pr = live(url.searchParams.get('code')); return pr ? send(res, 200, { game: pr.game, check: pr.check, state: pr.state }) : err(res, 404, 'pair_gone'); }
    if (p === '/auth/pair/approve' && m === 'POST') {
      if (!me) return err(res, 401, 'bad_jwt');
      const pr = live(b.code); if (!pr) return err(res, 404, 'pair_gone');
      pr.state = 'approved'; pr.userId = me.id; wake(pr); return send(res, 200, {});
    }
    if (p === '/auth/pair/deny' && m === 'POST') { const pr = live(b.code); if (!pr) return err(res, 404, 'pair_gone'); pr.state = 'denied'; wake(pr); return send(res, 200, {}); }
    if (p === '/auth/pair/wait' && m === 'POST') {
      const pr = [...pairs.values()].find(x => x.secret === b.secret);
      const wait = Math.min(Number(b.wait_ms) || waitMs, waitMs);
      if (!pr || pr.expires < Date.now()) return err(res, 404, 'pair_gone');
      if (pr.state === 'waiting') await new Promise(r => { pr.waiters.push(r); setTimeout(r, wait); });
      if (pr.state === 'approved') { const u = users.get(pr.userId); pairs.delete(pr.code); return send(res, 200, { state: 'approved', session: session(res, u), user: pub(u) }); }
      if (pr.state === 'denied') { pairs.delete(pr.code); return send(res, 200, { state: 'denied' }); }
      return send(res, 200, { state: 'waiting' });
    }
    if (p.startsWith('/admin/')) {
      if (!me) return err(res, 401, 'bad_jwt');
      if (!me.admin) return err(res, 403, 'not_admin');
      if (p === '/admin/overview') {
        const all = [...users.values()];
        return send(res, 200, { accounts: { total: all.length, linked_tv: all.filter(u => u.tv).length, new_7d: 2, new_30d: all.length, signins_7d: 9,
          by_day: Array.from({ length: 14 }, (_, i) => ({ day: day(13 - i), signups: i % 3, signins: (i * 7) % 5 })) },
          games: { tumblefair: { ok: true, online: 5, build: 'tf-2026-10-23', uptime_s: 86000 }, knockabout: { ok: true, online: 2, build: 'ka-0.3', uptime_s: 4000 }, thousandvale: { ok: false, error: 'not answering' } } });
      }
      if (p === '/admin/users') {
        const q = (url.searchParams.get('q') || '').toLowerCase();
        return send(res, 200, { users: [...users.values()].filter(u => !q || (u.username || '').toLowerCase().includes(q) || (u.email || '').includes(q))
          .map(u => ({ id: u.id, username: u.username, email: u.email, name: u.username, admin: u.admin, tv_account: u.tv ? u.username : null, provider: u.tv ? 'thousandvale' : 'rgs', created_at: u.created_at, last_sign_in_at: u.last_sign_in_at })) });
      }
      if (p === '/admin/analytics') {
        const days = Number(url.searchParams.get('days') || 30);
        const sites = ['home', 'farhold', 'tumblefair', 'thousandvale', 'knockabout'];
        return send(res, 200, { days: Array.from({ length: days }, (_, i) => {
          const s = Object.fromEntries(sites.map((k, j) => { const v = 5 + ((i * (j + 3)) % 17) * (j + 1); const vis = Math.ceil(v / 3); return [k, { views: v, visitors: vis, mobile: Math.floor(vis / 2), desktop: vis - Math.floor(vis / 2) }]; }));
          return { day: day(days - 1 - i), sites: s, total: { views: sites.reduce((a, k) => a + s[k].views, 0), visitors: sites.reduce((a, k) => a + s[k].visitors, 0) } };
        }), referrers: [{ host: 'radleysustaire.com', views: 120 }, { host: 'news.example.com', views: 33 }], updated_at: new Date().toISOString() });
      }
      const fm = /^\/admin\/feed\/(\w+)$/.exec(p);
      if (fm) {
        if (!feeds[fm[1]]) return err(res, 404, 'no_feed');
        if (m === 'POST') { for (const id of b.ids || []) feedState[id] = { state: b.state, note: b.note || '' }; return send(res, 200, { ok: true }); }
        return send(res, 200, withState(feeds[fm[1]]()));
      }
    }
    return err(res, 404, 'not_found');
  }

  function file(res, root, rel) {
    let f = path.join(root, decodeURIComponent(rel));
    if (!f.startsWith(root)) { res.statusCode = 403; return res.end(); }
    try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch { /* 404 below */ }
    fs.readFile(f, (e, data) => {
      if (e) { res.statusCode = 404; return res.end('not found'); }
      res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); res.setHeader('cache-control', 'no-store'); res.end(data);
    });
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const o = req.headers.origin;
    if (o) { res.setHeader('access-control-allow-origin', o); res.setHeader('access-control-allow-credentials', 'true'); res.setHeader('vary', 'origin');
      res.setHeader('access-control-allow-headers', 'authorization, content-type'); res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS'); }
    if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
    if (url.pathname.startsWith('/api/')) return api(req, res, url).catch(e => err(res, 500, 'mock_crash', e.message));
    if (url.pathname.startsWith('/playground/')) return file(res, playground, url.pathname.slice('/playground/'.length));
    if (site) return file(res, path.resolve(site), url.pathname);
    res.statusCode = 404; res.end();
  });
  await new Promise(r => server.listen(port, '0.0.0.0', r));
  return { url: `http://localhost:${port}`, api: `http://localhost:${port}/api`, users, pairs, close: () => new Promise(r => { server.closeAllConnections?.(); server.close(r); }) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, all) => (v.startsWith('--') ? [...acc, [v.slice(2), all[i + 1]]] : acc), []));
  const m = await startMock({ port: Number(a.port || 8609), site: a.site || null, waitMs: Number(a.wait || 25000) });
  console.log(`mock rgs-api on ${m.url}  (api ${m.api})${a.site ? `, site ${a.site}` : ''}`);
}
