#!/usr/bin/env node
// The Deepmark co-op room server (round D6): one Node process for every party (the page itself is served by the playground
// — 8400/8401 on the LAN, games.radgh.com live). The rooms live in js/net/hub.js + js/net/room.js (pure): each runs
// Oathwild's sim with Deepmark's rules for its place; this file only wires them to HTTP + WebSockets and a 20 Hz clock.
//
//   node server/main.mjs [--port 8710] [--https-port 8711] [--host 0.0.0.0] [--build dev] [--certs <dir>]
//   Ports (docs/projects.md): 8710 ws dev, 8711 wss dev, 8712 ws stable, 8713 wss stable.
//   --https-port   also serve wss with the playground's self-signed certificate, for the https pages on the LAN (browsers
//                  only give gamepads to a secure page).
// GET /healthz ("ok") and GET /status (JSON), also under /ws/deepmark/. WebSocket at /ws and /ws/deepmark.
// Admin feed: /internal/admin/feed when RGS_ADMIN_SECRET is set (header x-rgs-admin). Accounts: a signed-in page's
// one-time ticket is swapped for the user at RGS_API (Oathwild's server/rgs.mjs createRedeemer).
// Rooms live in memory: a restart ends every party (pages go back to their own hero, nothing on the hero is lost — saves
// are on each player's device).
//
// In-process use (tests): const srv = await startServer({ port: 0 }); srv.port; await srv.stop();
import http from 'node:http';
import https from 'node:https';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve, join } from 'node:path';
import { WebSocketServer } from 'ws';
import { createHub } from '../js/net/hub.js';
import { MAX_FRAME, STEP_HZ, PORTS } from '../js/net/protocol.js';
import { bootDeepmark } from '../js/rules/boot.js';
import { createRedeemer } from '../../oathwild/server/rgs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = resolve(HERE, '..'), PLAY = resolve(GAME, '..', '..');
const readJson = p => JSON.parse(readFileSync(p, 'utf8'));

function originOk(origin, reqHost) {
  if (!origin) return true;
  let o; try { o = new URL(origin); } catch { return false; }
  const h = String(reqHost || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  return o.hostname === 'games.radgh.com' || o.hostname.endsWith('.games.radgh.com') || o.hostname === h || o.hostname === 'localhost' || o.hostname === '127.0.0.1' || /^192\.168\.|^10\.|^100\./.test(o.hostname) || o.hostname === 'radgh.github.io';
}
const same = (a, b) => { const x = createHash('sha256').update(String(a)).digest(), y = createHash('sha256').update(String(b)).digest(); return timingSafeEqual(x, y); };

export async function startServer({ port = PORTS.dev, httpsPort = null, host = '0.0.0.0', build = 'dev', certs = join(PLAY, 'tools/certs'), quiet = false, now = () => Date.now(), redeem = undefined } = {}) {
  const log = quiet ? () => {} : (what, d) => console.log(new Date().toISOString(), what, JSON.stringify(d));
  const t0 = Date.now();
  const { rules, D } = await bootDeepmark({ seed: 7 });
  const data = {
    purposes: readJson(join(PLAY, 'dungeonkit/data/purposes.json')),
    fields: readJson(join(GAME, 'data/fields.json')),
    styles: readJson(join(PLAY, 'housekit/data/styles.json')),
    TOWN: readJson(join(GAME, 'data/town.json')),
  };
  const hub = createHub({ rules, D, data, now, build, log, randomToken: () => randomBytes(18).toString('base64url'),
    redeem: redeem === undefined ? createRedeemer({ game: 'deepmark', log }) : redeem });
  log('server.boot', { ms: Date.now() - t0 });
  const started = Date.now(), cpu0 = process.cpuUsage();
  const secret = process.env.RGS_ADMIN_SECRET || '';
  const statusBody = () => {
    const up = (Date.now() - started) / 1000, c = process.cpuUsage(cpu0);
    return { server: 'deepmark', build, uptime: Math.round(up), cpuPct: Math.round((c.user + c.system) / 1e4 / Math.max(1, up) * 10) / 10, rssMB: Math.round(process.memoryUsage().rss / 1048576), stepHz: STEP_HZ, ...hub.status() };
  };
  function onRequest(req, res) {
    const path = req.url.split('?')[0];
    const json = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(body)); };
    if (path === '/internal/admin/feed') {
      if (!secret) { res.writeHead(404); res.end('not found'); return; }
      const given = req.headers['x-rgs-admin'];
      if (typeof given !== 'string' || !same(given, secret)) return json(403, { ok: false });
      const st = hub.status();
      return json(200, { game: 'deepmark', build, uptime_s: Math.round((Date.now() - started) / 1000), online: { rooms: st.rooms, players: st.players }, reports: [], ratings: [], counts: { days: [], totals: { visitors: 0, events: {} } }, status: st, rooms: hub.detail() });
    }
    if (path === '/healthz' || path === '/ws/deepmark/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); return; }
    if (path === '/status' || path === '/ws/deepmark/status') return json(200, statusBody());
    if (path === '/') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('Deepmark co-op room server. The game page is served by the playground.'); return; }
    res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found');
  }

  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME, perMessageDeflate: { threshold: 256, zlibDeflateOptions: { level: 3 } } });
  const perIp = new Map(), MAX_PER_IP = 16;
  let closing = false;
  const ipOf = req => {
    const peer = req.socket.remoteAddress || '';
    if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(peer)) return peer;
    const fwd = req.headers['cf-connecting-ip'] || req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    return fwd ? String(fwd) : peer;
  };
  function onUpgrade(req, socket, head) {
    const path = req.url.split('?')[0];
    if (closing || (path !== '/ws' && path !== '/ws/deepmark')) { socket.destroy(); return; }
    if (!originOk(req.headers.origin, req.headers.host)) { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); socket.destroy(); return; }
    const ip = ipOf(req);
    if ((perIp.get(ip) || 0) >= MAX_PER_IP) { socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n'); socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, ws => {
      perIp.set(ip, (perIp.get(ip) || 0) + 1);
      socket.setNoDelay?.(true);
      const h = hub.accept({ send: d => { if (ws.readyState === 1) ws.send(d); }, kick: () => ws.close(4000, 'replaced') });
      ws.on('message', (d, isBinary) => { if (!isBinary) h.message(d.toString('utf8')); });
      ws.on('close', () => { const k = (perIp.get(ip) || 1) - 1; if (k > 0) perIp.set(ip, k); else perIp.delete(ip); h.close(); });
      ws.on('error', () => {});
      ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
    });
  }
  const pinger = setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; try { ws.ping(); } catch { /* closed */ } } }, 20000);

  const servers = [];
  const listen = (srv, p) => new Promise((ok, fail) => { srv.once('error', fail); srv.listen(p, host, () => ok(srv.address().port)); });
  const s0 = http.createServer(onRequest); s0.on('upgrade', onUpgrade); servers.push(s0);
  const boundPort = await listen(s0, port);
  log('server.up', { ws: `ws://${host}:${boundPort}/ws`, build });
  let boundHttps = null;
  if (httpsPort != null) {
    const C = { cert: join(certs, 'dev.crt'), key: join(certs, 'dev.key') };
    if (existsSync(C.cert) && existsSync(C.key)) {
      const s1 = https.createServer({ cert: readFileSync(C.cert), key: readFileSync(C.key) }, onRequest);
      s1.on('upgrade', onUpgrade); servers.push(s1);
      boundHttps = await listen(s1, httpsPort);
      log('server.up', { wss: `wss://${host}:${boundHttps}/ws (self-signed)` });
    } else log('server.no-cert', { at: C.cert });
  }

  // 20 steps a second, catching up at most 3 steps after a stall (then it lets the time go)
  const STEP_MS = 1000 / STEP_HZ;
  let last = performance.now(), owed = 0;
  const timer = setInterval(() => {
    const t = performance.now(); owed = Math.min(owed + (t - last), STEP_MS * 3); last = t;
    while (owed >= STEP_MS) { owed -= STEP_MS; try { hub.step(); } catch (e) { log('server.step-failed', { err: String(e?.stack || e).slice(0, 600) }); } }
  }, 5);

  async function stop(sig = 'stop') {
    if (closing) return; closing = true;
    log('server.stop', { sig, ...hub.status() });
    clearInterval(timer); clearInterval(pinger);
    hub.shutdown();
    for (const ws of wss.clients) { try { ws.close(1012, 'restart'); } catch { /* gone */ } }
    await Promise.all(servers.map(s => new Promise(ok => { s.close(() => ok()); s.closeAllConnections?.(); })));
  }
  return { hub, port: boundPort, httpsPort: boundHttps, stop, status: statusBody };
}

// run as a program
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
  const build = arg('build', 'dev');
  const stable = build.startsWith('stable');
  const srv = await startServer({
    port: +arg('port', process.env.PORT || (stable ? PORTS.stable : PORTS.dev)), httpsPort: arg('https-port', null) != null ? +arg('https-port') : null,
    host: arg('host', '0.0.0.0'), build, certs: arg('certs', join(PLAY, 'tools/certs')),
  });
  const bye = sig => { srv.stop(sig).then(() => setTimeout(() => process.exit(0), 200).unref()); };
  process.on('SIGTERM', () => bye('SIGTERM')); process.on('SIGINT', () => bye('SIGINT'));
}
