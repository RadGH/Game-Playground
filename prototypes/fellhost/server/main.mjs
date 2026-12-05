#!/usr/bin/env node
// The Fellhost game server: one Node process for every room (the page itself is served by the playground — 8400/8401 on
// the LAN, games.radgh.com live). The rooms, the shared overworld and the battles live in js/net/hub.js (pure; the page
// runs the same hub for offline play); this file only wires it to HTTP + WebSockets and a 20 Hz clock.
//
//   node server/main.mjs [--port 8690] [--https-port 8691] [--host 0.0.0.0] [--build dev] [--certs <dir>] [--saves <dir>] [--speed 1]
//   Ports (docs/projects.md): 8690 ws dev, 8691 wss dev, 8692 ws stable, 8693 wss stable.
//   --https-port   also serve wss with the playground's self-signed certificate, for the https pages on the LAN (browsers
//                  only give gamepads to a secure page).
//   --speed <n>    run the clock n times faster (tests only).
// GET /healthz ("ok") and GET /status (JSON), also under /ws/fellhost/. WebSocket at /ws and /ws/fellhost.
// Admin feed: /internal/admin/feed + /internal/admin/action when RGS_ADMIN_SECRET is set (header x-rgs-admin).
// SIGTERM / SIGINT: the world rooms are saved (saves/<build>/rooms.json, loaded at the next start), sockets close with
// 1012 (service restart) so pages reconnect by themselves.
//
// In-process use (tests): const srv = await startServer({ port: 0 }); srv.port; await srv.stop();
import http from 'node:http';
import https from 'node:https';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve, join } from 'node:path';
import { WebSocketServer } from 'ws';
import { createHub } from '../js/net/hub.js';
import { MAX_FRAME, STEP_HZ } from '../js/net/protocol.js';
import { loadRules } from '../js/rules.js';
import { makeTuning } from '../../../shared/tune.js';

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = resolve(HERE, '..'), PLAY = resolve(GAME, '..', '..');

function originOk(origin, reqHost) {
  if (!origin) return true;
  let o; try { o = new URL(origin); } catch { return false; }
  const h = String(reqHost || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  return o.hostname === 'games.radgh.com' || o.hostname.endsWith('.games.radgh.com') || o.hostname === h || o.hostname === 'localhost' || o.hostname === '127.0.0.1' || /^192\.168\.|^10\.|^100\./.test(o.hostname) || o.hostname === 'radgh.github.io';
}
const same = (a, b) => { const x = createHash('sha256').update(String(a)).digest(), y = createHash('sha256').update(String(b)).digest(); return timingSafeEqual(x, y); };

export async function startServer({ port = 8690, httpsPort = null, host = '0.0.0.0', build = 'dev', certs = join(PLAY, 'tools/certs'), saves = null, speed = 1, quiet = false, save = true } = {}) {
  const log = quiet ? () => {} : (what, d) => console.log(new Date().toISOString(), what, JSON.stringify(d));
  const savesDir = resolve(saves || join(GAME, 'saves', build.startsWith('stable') ? 'stable' : build === 'test' ? 'test' : 'dev'));
  const R = await loadRules();
  const T = makeTuning(JSON.parse(await readFile(join(GAME, 'data/tuning.json'), 'utf8')));
  const t0 = Date.now();
  // the hub's clock runs `speed` times faster in tests (seats' away timers too)
  const now = speed === 1 ? () => Date.now() : () => t0 + (Date.now() - t0) * speed;
  const hub = createHub({ troops: R.troops, W: R.world, T, now, seed: (Date.now() & 0x7fffffff), randomToken: () => randomBytes(18).toString('base64url'), build, log });
  const roomsFile = join(savesDir, 'rooms.json');
  if (save && existsSync(roomsFile)) { try { hub.load(JSON.parse(readFileSync(roomsFile, 'utf8'))); log('server.load', { rooms: hub.status().rooms }); } catch (e) { log('server.load-failed', { err: String(e.message || e) }); } }
  const started = Date.now(), cpu0 = process.cpuUsage();
  const secret = process.env.RGS_ADMIN_SECRET || '';

  const statusBody = () => {
    const up = (Date.now() - started) / 1000, c = process.cpuUsage(cpu0);
    return { server: 'fellhost', build, uptime: Math.round(up), cpuPct: Math.round((c.user + c.system) / 1e4 / Math.max(1, up) * 10) / 10, rssMB: Math.round(process.memoryUsage().rss / 1048576), stepHz: STEP_HZ, ...hub.status() };
  };
  function onRequest(req, res) {
    const path = req.url.split('?')[0];
    const json = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(body)); };
    if (path === '/internal/admin/feed' || path === '/internal/admin/action') {
      if (!secret) { res.writeHead(404); res.end('not found'); return; }
      const given = req.headers['x-rgs-admin'];
      if (typeof given !== 'string' || !same(given, secret)) return json(403, { ok: false });
      if (path === '/internal/admin/action') {
        // the only action so far: close a room ({ action: 'close-room', code })
        let body = '';
        req.on('data', d => { body += d; if (body.length > 4096) req.destroy(); });
        req.on('end', () => {
          let a = null; try { a = JSON.parse(body); } catch { /* bad */ }
          if (a?.action !== 'close-room' || !hub.closeByCode(String(a.code || ''))) return json(400, { ok: false, why: 'unknown action or room' });
          json(200, { ok: true });
        });
        return;
      }
      const st = hub.status();
      return json(200, { game: 'fellhost', build, uptime_s: Math.round((Date.now() - started) / 1000), online: { rooms: st.rooms, players: st.players }, reports: [], ratings: [], counts: { days: [], totals: { visitors: 0, events: {} } }, status: st, rooms: hub.detail() });
    }
    if (path === '/healthz' || path === '/ws/fellhost/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); return; }
    if (path === '/status' || path === '/ws/fellhost/status') return json(200, statusBody());
    if (path === '/') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('Fellhost game server. The game page is served by the playground.'); return; }
    res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found');
  }

  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME, perMessageDeflate: { threshold: 512, zlibDeflateOptions: { level: 3 } } });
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
    if (closing || (path !== '/ws' && path !== '/ws/fellhost')) { socket.destroy(); return; }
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

  // 20 steps a second (× speed), catching up at most 3 steps after a stall (then it lets the time go)
  const STEP_MS = 1000 / STEP_HZ / speed;
  let last = performance.now(), owed = 0;
  const timer = setInterval(() => { const t = performance.now(); owed = Math.min(owed + (t - last), STEP_MS * 3); last = t; while (owed >= STEP_MS) { owed -= STEP_MS; hub.step(); } }, Math.max(1, Math.min(5, STEP_MS / 2)));

  function writeSave() {
    if (!save) return;
    try { mkdirSync(savesDir, { recursive: true }); const tmp = roomsFile + '.tmp'; writeFileSync(tmp, JSON.stringify(hub.save())); renameSync(tmp, roomsFile); } catch (e) { log('server.save-failed', { err: String(e.message || e) }); }
  }
  async function stop(sig = 'stop') {
    if (closing) return; closing = true;
    log('server.stop', { sig, ...hub.status() });
    clearInterval(timer); clearInterval(pinger);
    writeSave();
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
    port: +arg('port', process.env.PORT || (stable ? 8692 : 8690)), httpsPort: arg('https-port', null) != null ? +arg('https-port') : null,
    host: arg('host', '0.0.0.0'), build, certs: arg('certs', join(PLAY, 'tools/certs')), saves: arg('saves', null), speed: +arg('speed', 1),
  });
  const bye = sig => { srv.stop(sig).then(() => setTimeout(() => process.exit(0), 200).unref()); };
  process.on('SIGTERM', () => bye('SIGTERM')); process.on('SIGINT', () => bye('SIGINT'));
}
