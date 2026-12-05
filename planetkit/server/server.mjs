#!/usr/bin/env node
// Planet Kit — the multiplayer server (M5). One Node process, rooms in memory, nothing saved.
//   node planetkit/server/server.mjs [--port 8700] [--https-port 8701] [--host 0.0.0.0] [--certs <dir>]
//   Ports: 8700 ws (dev), 8701 wss with the playground's self-signed certificate (the https pages on the LAN);
//   8702 / 8703 kept for a stable copy. WebSocket at /ws (and /ws/planetkit); GET /healthz → "ok", GET /status → JSON.
// The page itself is served by the playground (8400 / 8401). Pages join with ?room=CODE.
// As a module: const srv = await startServer({ port: 0 }) → { port, hub, close() } (the tests and the soak use this).
import http from 'node:http';
import https from 'node:https';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';
import { createRequire } from 'node:module';
import { BODIES } from '../js/data.js';
import { makeSystem } from '../js/sim/system.js';
import { makePlanetGen } from '../js/planetgen.js';
import { makeMoonGen } from '../js/moongen.js';
import { worldFingerprint, MAX_FRAME, STEP_HZ } from '../js/netcodec.js';
import { createHub } from './hub.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), PLAY = resolve(HERE, '..', '..');

/** The `ws` package: Planet Kit has no node_modules of its own, so use the copy another game's server already has. */
async function loadWs() {
  try { return await import('ws'); } catch { /* not beside us */ }
  for (const game of ['oathwild', 'fellhost', 'tumblefair']) {
    const pkg = join(PLAY, 'prototypes', game, 'package.json');
    if (!existsSync(pkg)) continue;
    try { return createRequire(pkg)('ws'); } catch { /* next */ }
  }
  throw new Error("planetkit server: the 'ws' package was not found (npm install in prototypes/oathwild, or add it beside this server)");
}

function originOk(origin, reqHost) {
  if (!origin) return true;
  let o; try { o = new URL(origin); } catch { return false; }
  const h = String(reqHost || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  return o.hostname === 'games.radgh.com' || o.hostname.endsWith('.games.radgh.com') || o.hostname === h || o.hostname === 'localhost' || o.hostname === '127.0.0.1';
}

export async function startServer({ port = 8700, httpsPort = null, host = '0.0.0.0', certs = join(PLAY, 'tools/certs'), quiet = false, now = () => Date.now() } = {}) {
  const { WebSocketServer } = await loadWs();
  const log = quiet ? () => {} : (what, d) => console.log(new Date().toISOString(), what, JSON.stringify(d));
  const sys = makeSystem(BODIES);
  const { fp } = worldFingerprint(BODIES, { makePlanetGen, makeMoonGen });
  const hub = createHub({ sys, fingerprint: fp, now, log });
  const started = Date.now();

  function onRequest(req, res) {
    const path = req.url.split('?')[0];
    if (path === '/healthz' || path === '/ws/planetkit/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); return; }
    if (path === '/status' || path === '/ws/planetkit/status') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify({ server: 'planetkit', fingerprint: fp, uptime: Math.round((Date.now() - started) / 1000), stepHz: STEP_HZ, ...hub.status() })); return;
    }
    res.writeHead(path === '/' ? 200 : 404, { 'Content-Type': 'text/plain' }); res.end(path === '/' ? 'Planet Kit multiplayer server. The page is served by the playground.' : 'not found');
  }
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME, perMessageDeflate: { threshold: 256, zlibDeflateOptions: { level: 3 } } });
  const perIp = new Map(), MAX_PER_IP = 16;
  let closing = false;
  function onUpgrade(req, socket, head) {
    const path = req.url.split('?')[0];
    if (closing || (path !== '/ws' && path !== '/ws/planetkit')) { socket.destroy(); return; }
    if (!originOk(req.headers.origin, req.headers.host)) { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); socket.destroy(); return; }
    const ip = req.socket.remoteAddress || '';
    if ((perIp.get(ip) || 0) >= MAX_PER_IP && !/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ip)) { socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n'); socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, ws => {
      perIp.set(ip, (perIp.get(ip) || 0) + 1);
      socket.setNoDelay?.(true);
      // wire bytes: what really crossed the network (after compression, with framing)
      const b0 = { in: socket.bytesRead, out: socket.bytesWritten };
      const h = hub.accept({ send: d => { if (ws.readyState === 1) ws.send(d); }, wire: () => ({ in: socket.bytesRead - b0.in, out: socket.bytesWritten - b0.out }) });
      ws.on('message', (d, isBinary) => {
        if (isBinary) return;
        h.message(d.toString('utf8'));
        if (h.closeAfter) setTimeout(() => { try { ws.close(4001, 'fingerprint'); } catch { /* gone */ } }, 50);
      });
      ws.on('close', () => { const k = (perIp.get(ip) || 1) - 1; if (k > 0) perIp.set(ip, k); else perIp.delete(ip); h.close(); });
      ws.on('error', () => {});
      ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
    });
  }
  const ping = setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; try { ws.ping(); } catch { /* closed */ } } }, 20000);

  const servers = [http.createServer(onRequest)];
  servers[0].on('upgrade', onUpgrade);
  await new Promise(res => servers[0].listen(port, host, res));
  const realPort = servers[0].address().port;
  log('server.up', { ws: `ws://${host}:${realPort}/ws`, fingerprint: fp });
  if (httpsPort) {
    const C = { cert: join(certs, 'dev.crt'), key: join(certs, 'dev.key') };
    if (existsSync(C.cert) && existsSync(C.key)) {
      const s = https.createServer({ cert: readFileSync(C.cert), key: readFileSync(C.key) }, onRequest);
      s.on('upgrade', onUpgrade);
      await new Promise(res => s.listen(httpsPort, host, res));
      log('server.up', { wss: `wss://${host}:${httpsPort}/ws (self-signed)` });
      servers.push(s);
    } else log('server.nocert', { at: C.cert });
  }

  // the clock: 20 steps a second, catching up at most 3 steps after a stall
  const STEP_MS = 1000 / STEP_HZ;
  let last = performance.now(), owed = 0;
  const timer = setInterval(() => { const t = performance.now(); owed = Math.min(owed + (t - last), STEP_MS * 3); last = t; while (owed >= STEP_MS) { owed -= STEP_MS; hub.step(); } }, 5);

  async function close() {
    if (closing) return; closing = true;
    clearInterval(timer); clearInterval(ping);
    for (const ws of wss.clients) { try { ws.close(1012, 'restart'); } catch { /* gone */ } }
    await Promise.all(servers.map(s => new Promise(res => { s.close(() => res()); s.closeAllConnections?.(); })));
  }
  return { port: realPort, hub, fingerprint: fp, close };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
  const srv = await startServer({ port: +arg('port', process.env.PORT || 8700), httpsPort: arg('https-port', null) ? +arg('https-port') : null, host: arg('host', '0.0.0.0'), certs: arg('certs', join(PLAY, 'tools/certs')) });
  const bye = async sig => { console.log(new Date().toISOString(), 'server.stop', sig); await srv.close(); process.exit(0); };
  process.on('SIGTERM', () => bye('SIGTERM')); process.on('SIGINT', () => bye('SIGINT'));
}
