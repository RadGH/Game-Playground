#!/usr/bin/env node
// The Railbloom room server: one Node process for every shared region (the page itself is served by the playground —
// 8400/8401 on the LAN, games.radgh.com live). The regions live in hub.js + room.js (the same js/sim the page runs in
// its worker for solo); this file wires them to HTTP + WebSockets, a clock and the saves folder. Shape copied from
// Crownmarch server/main.mjs.
//
//   node server/main.mjs [--port 8750] [--https-port 8751] [--host 0.0.0.0] [--build dev] [--certs <dir>] [--saves <dir>] [--speed 1]
//   Ports (docs/projects.md, reserved in R0): 8750 ws dev, 8751 wss dev, 8752 ws stable (the droplet, behind Caddy at
//   /ws/railbloom), 8753 wss stable.
//   --https-port   also serve wss with the playground's self-signed certificate, for the https pages on the LAN.
//   --saves <dir>  where regions are kept (default server/saves/<dev|stable|test>; the droplet: /var/lib/railbloom).
//   --speed <n>    run the clock n times faster (tests only).
//   --stdin-stop   a line 'stop' on stdin stops it the graceful way (browser tests on Windows, which has no SIGTERM).
// GET /healthz ("ok") and GET /status (JSON), also under /ws/railbloom/. WebSocket at /ws and /ws/railbloom.
// Admin feed: /internal/admin/feed when RGS_ADMIN_SECRET is set (header x-rgs-admin).
// SIGTERM / SIGINT / --stdin-stop: every region is saved, sockets close with 1012 (service restart) so pages reconnect by
// themselves and find their region where it was. Regions also save every 30 s while played and when the last player leaves.
//
// In-process use (tests): const srv = await startServer({ port: 0, saves: dir }); srv.port; await srv.stop();
import http from 'node:http';
import https from 'node:https';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve, join } from 'node:path';
import { WebSocketServer } from 'ws';
import { createHub } from './hub.js';
import { createStore } from './store.js';
import { createRedeemer } from './rgs.mjs';
import { MAX_FRAME, MAX_UPLOAD, PORTS } from '../js/client/net-host.js';
import { prepareData } from '../js/sim/sim.js';

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = resolve(HERE, '..'), PLAY = resolve(GAME, '..', '..');
const TICK_MS = 50;

/** The game's data and numbers, read as the page reads them for its worker (main.js createLocalHost's `data`; tests/setup.mjs
 *  does the same). A new data file the sim reads goes in DATA_FILES too. */
export const DATA_FILES = ['buildings', 'ages', 'transit'];
export function loadData() {
  const read = p => JSON.parse(readFileSync(join(GAME, p), 'utf8'));
  const raw = {};
  for (const n of DATA_FILES) if (existsSync(join(GAME, `data/${n}.json`))) raw[n] = read(`data/${n}.json`);
  const data = prepareData(raw);
  const spec = read('data/tuning.json'), tuning = {};
  for (const [k, e] of Object.entries(spec)) if (!k.startsWith('_') && e && typeof e === 'object' && 'value' in e) tuning[k] = e.value;
  return { data, tuning };
}

function originOk(origin, reqHost) {
  if (!origin) return true;
  let o; try { o = new URL(origin); } catch { return false; }
  const h = String(reqHost || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  return o.hostname === 'games.radgh.com' || o.hostname.endsWith('.games.radgh.com') || o.hostname === h || o.hostname === 'localhost' || o.hostname === '127.0.0.1' || /^192\.168\.|^10\.|^100\./.test(o.hostname) || o.hostname === 'radgh.github.io' || o.hostname === 'radvrmachine';
}
const same = (a, b) => { const x = createHash('sha256').update(String(a)).digest(), y = createHash('sha256').update(String(b)).digest(); return timingSafeEqual(x, y); };

export async function startServer({ port = PORTS.dev, httpsPort = null, host = '0.0.0.0', build = 'dev', certs = join(PLAY, 'tools/certs'), saves = null, speed = 1, quiet = false, redeem = undefined, log: logTo = null, tuning: tuneOver = null } = {}) {
  const log = logTo || (quiet ? () => {} : (what, d) => console.log(new Date().toISOString(), what, JSON.stringify(d)));
  const savesDir = resolve(saves || join(HERE, 'saves', build.startsWith('stable') ? 'stable' : build === 'test' ? 'test' : 'dev'));
  const { data, tuning } = loadData();
  if (tuneOver) Object.assign(tuning, tuneOver);
  const store = createStore(savesDir, { log });
  let redeemFn = redeem;
  if (redeemFn === undefined) redeemFn = createRedeemer({ game: 'railbloom', log });
  const hub = createHub({ data, tuning, store, log, build, randomToken: () => randomBytes(18).toString('base64url'), redeem: redeemFn, seed: Date.now() & 0x7fffffff });
  const started = Date.now(), cpu0 = process.cpuUsage();
  const secret = process.env.RGS_ADMIN_SECRET || '';

  const statusBody = () => {
    const up = (Date.now() - started) / 1000, c = process.cpuUsage(cpu0);
    return { server: 'railbloom', build, uptime: Math.round(up), cpuPct: Math.round((c.user + c.system) / 1e4 / Math.max(1, up) * 10) / 10, rssMB: Math.round(process.memoryUsage().rss / 1048576), heapMB: Math.round(process.memoryUsage().heapUsed / 1048576), dayMs: tuning.dayMs, ...hub.status() };
  };
  function onRequest(req, res) {
    const path = req.url.split('?')[0];
    const json = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(body)); };
    if (path === '/internal/admin/feed') {
      if (!secret) { res.writeHead(404); res.end('not found'); return; }
      const given = req.headers['x-rgs-admin'];
      if (typeof given !== 'string' || !same(given, secret)) return json(403, { ok: false });
      const st = hub.status();
      return json(200, { game: 'railbloom', build, uptime_s: Math.round((Date.now() - started) / 1000), online: { rooms: st.rooms, players: st.players }, reports: [], ratings: [], counts: { days: [], totals: { visitors: 0, events: {} } }, status: st, rooms: hub.detail() });
    }
    if (path === '/healthz' || path === '/ws/railbloom/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); return; }
    if (path === '/status' || path === '/ws/railbloom/status') return json(200, statusBody());
    if (path === '/') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('Railbloom room server. The game page is served by the playground.'); return; }
    res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found');
  }

  // client frames: text ≤ MAX_FRAME (checked again in parseFrame), binary ≤ MAX_UPLOAD (a save to host from)
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_UPLOAD, perMessageDeflate: { threshold: 512, zlibDeflateOptions: { level: 3 } } });
  const perIp = new Map(), MAX_PER_IP = 24;
  let closing = false;
  const ipOf = req => {
    const peer = req.socket.remoteAddress || '';
    if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(peer)) return peer;
    const fwd = req.headers['cf-connecting-ip'] || req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    return fwd ? String(fwd) : peer;
  };
  function onUpgrade(req, socket, head) {
    const path = req.url.split('?')[0];
    if (closing || (path !== '/ws' && path !== '/ws/railbloom')) { socket.destroy(); return; }
    if (!originOk(req.headers.origin, req.headers.host)) { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); socket.destroy(); return; }
    const ip = ipOf(req);
    if ((perIp.get(ip) || 0) >= MAX_PER_IP) { socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n'); socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, ws => {
      perIp.set(ip, (perIp.get(ip) || 0) + 1);
      socket.setNoDelay?.(true);
      const h = hub.accept({ send: d => { if (ws.readyState === 1) ws.send(d); }, bin: u8 => { if (ws.readyState === 1) ws.send(u8, { binary: true }); }, kick: () => ws.close(4000, 'removed') });
      ws.on('message', (d, isBinary) => {
        try {
          if (!isBinary) { if (d.length <= MAX_FRAME) h.message(d.toString('utf8')); }
          else h.binary(new Uint8Array(d.buffer, d.byteOffset, d.byteLength));
        } catch (e) { log('socket.error', { err: String(e?.stack || e).slice(0, 600) }); }
      });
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
  log('server.up', { ws: `ws://${host}:${boundPort}/ws`, build, saves: savesDir, regions: store.index.size });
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

  // the clock: real time (× speed in tests) handed to every room; a stall is let go after a second
  let last = performance.now();
  const timer = setInterval(() => {
    const t = performance.now(), dt = Math.min(1000, t - last) * speed; last = t;
    try { hub.step(dt); } catch (e) { log('server.step-error', { err: String(e?.stack || e).slice(0, 600) }); }
  }, TICK_MS);

  async function stop(sig = 'stop') {
    if (closing) return; closing = true;
    log('server.stop', { sig, ...hub.status() });
    clearInterval(timer); clearInterval(pinger);
    try { hub.shutdown(); } catch (e) { log('server.save-failed', { err: String(e.message || e) }); }
    for (const ws of wss.clients) { try { ws.close(1012, 'restart'); } catch { /* gone */ } }
    setTimeout(() => { for (const ws of wss.clients) { try { ws.terminate(); } catch { /* gone */ } } }, 600).unref?.();
    await Promise.race([Promise.all(servers.map(s => new Promise(ok => { s.close(() => ok()); s.closeAllConnections?.(); }))), new Promise(ok => setTimeout(ok, 3000).unref?.())]);
  }
  return { hub, store, port: boundPort, httpsPort: boundHttps, stop, status: statusBody, savesDir, tuning };
}

// run as a program
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
  const build = arg('build', 'dev');
  const stable = build.startsWith('stable');
  const srv = await startServer({
    port: +arg('port', process.env.PORT || (stable ? PORTS.stable : PORTS.dev)), httpsPort: arg('https-port', null) != null ? +arg('https-port') : null,
    host: arg('host', '0.0.0.0'), build, certs: arg('certs', join(PLAY, 'tools/certs')), saves: arg('saves', null), speed: +arg('speed', 1),
  });
  const bye = sig => { srv.stop(sig).then(() => setTimeout(() => process.exit(0), 200).unref()); };
  process.on('SIGTERM', () => bye('SIGTERM')); process.on('SIGINT', () => bye('SIGINT'));
  // tests on Windows (no SIGTERM there): --stdin-stop lets a test ask for the graceful stop by writing 'stop'
  if (process.argv.includes('--stdin-stop')) process.stdin.on('data', d => { if (String(d).includes('stop')) bye('stdin'); });
}
