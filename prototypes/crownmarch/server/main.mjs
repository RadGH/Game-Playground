#!/usr/bin/env node
// The Crownmarch room server (R4): one Node process for every shared world (the page itself is served by the playground —
// 8400/8401 on the LAN, games.radgh.com live). The worlds live in server/hub.js + server/room.js (the same sim the page
// runs in its worker for solo); this file wires them to HTTP + WebSockets, a 20 Hz clock and the saves folder.
//
//   node server/main.mjs [--port 8730] [--https-port 8731] [--host 0.0.0.0] [--build dev] [--certs <dir>] [--saves <dir>] [--speed 1]
//   Ports (docs/projects.md, reserved in R0): 8730 ws dev, 8731 wss dev, 8732 ws stable (the droplet, behind Caddy), 8733 wss stable.
//   --https-port   also serve wss with the playground's self-signed certificate, for the https pages on the LAN.
//   --saves <dir>  where worlds are kept (default server/saves/<dev|stable|test>; the droplet: /var/lib/crownmarch).
//   --speed <n>    run the clock n times faster (tests only).
//   --stdin-stop   a line 'stop' on stdin stops it the graceful way (browser tests on Windows, which has no SIGTERM).
// GET /healthz ("ok") and GET /status (JSON), also under /ws/crownmarch/. WebSocket at /ws and /ws/crownmarch.
// Admin feed: /internal/admin/feed when RGS_ADMIN_SECRET is set (header x-rgs-admin).
// SIGTERM / SIGINT: every world is saved, sockets close with 1012 (service restart) so pages reconnect by themselves and
// find their world where it was. Worlds also save every 30 s while played and when the last player leaves.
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
import { MAX_FRAME, STEP_HZ, PORTS } from '../js/net/protocol.js';
import { buildMarch, loadMarchKits } from '../js/sim/march.js';

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = resolve(HERE, '..'), PLAY = resolve(GAME, '..', '..');

/** The game's data, read as the page reads it (tests/setup.mjs does the same). */
export function loadData() {
  const read = p => JSON.parse(readFileSync(join(GAME, p), 'utf8'));
  const data = { spec: read('data/march.json'), kinds: read('data/units.json'), buildings: read('data/buildings.json'), ages: read('data/ages.json'), foes: read('data/foes.json'), rules: read('data/combat.json'), research: read('data/research.json'), heroes: read('data/heroes.json'), items: read('data/items.json'), quests: read('data/quests.json'), keep: read('data/keep.json'),
    tuning: JSON.parse(readFileSync(join(GAME, 'data/tuning.json'), 'utf8'), (k, v) => (v && typeof v === 'object' && 'value' in v ? v.value : v)) };
  for (const k of Object.keys(data.kinds)) if (k.startsWith('_')) delete data.kinds[k];
  delete data.foes._doc;
  return data;
}

function originOk(origin, reqHost) {
  if (!origin) return true;
  let o; try { o = new URL(origin); } catch { return false; }
  const h = String(reqHost || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  return o.hostname === 'games.radgh.com' || o.hostname.endsWith('.games.radgh.com') || o.hostname === h || o.hostname === 'localhost' || o.hostname === '127.0.0.1' || /^192\.168\.|^10\.|^100\./.test(o.hostname) || o.hostname === 'radgh.github.io' || o.hostname === 'radvrmachine';
}
const same = (a, b) => { const x = createHash('sha256').update(String(a)).digest(), y = createHash('sha256').update(String(b)).digest(); return timingSafeEqual(x, y); };

export async function startServer({ port = PORTS.dev, httpsPort = null, host = '0.0.0.0', build = 'dev', certs = join(PLAY, 'tools/certs'), saves = null, speed = 1, quiet = false, redeem = undefined, log: logTo = null, tools = false } = {}) {
  const log = logTo || (quiet ? () => {} : (what, d) => console.log(new Date().toISOString(), what, JSON.stringify(d)));
  const savesDir = resolve(saves || join(GAME, 'server', 'saves', build.startsWith('stable') ? 'stable' : build === 'test' ? 'test' : 'dev'));
  const t0 = Date.now();
  await loadMarchKits();
  const data = loadData();
  const M0 = buildMarch(data.spec);
  log('server.march', { ms: Date.now() - t0 });
  const store = createStore(savesDir, { log });
  const now = speed === 1 ? () => Date.now() : () => t0 + (Date.now() - t0) * speed;
  let redeemFn = redeem;
  if (redeemFn === undefined) redeemFn = createRedeemer({ game: 'crownmarch', log });
  const hub = createHub({ M0, data, store, now, log, build, randomToken: () => randomBytes(18).toString('base64url'), redeem: redeemFn, seed: Date.now() & 0x7fffffff, tools: tools && !build.startsWith('stable') });
  const started = Date.now(), cpu0 = process.cpuUsage();
  const secret = process.env.RGS_ADMIN_SECRET || '';

  const statusBody = () => {
    const up = (Date.now() - started) / 1000, c = process.cpuUsage(cpu0);
    return { server: 'crownmarch', build, uptime: Math.round(up), cpuPct: Math.round((c.user + c.system) / 1e4 / Math.max(1, up) * 10) / 10, rssMB: Math.round(process.memoryUsage().rss / 1048576), heapMB: Math.round(process.memoryUsage().heapUsed / 1048576), stepHz: STEP_HZ, ...hub.status() };
  };
  function onRequest(req, res) {
    const path = req.url.split('?')[0];
    const json = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(body)); };
    if (path === '/internal/admin/feed') {
      if (!secret) { res.writeHead(404); res.end('not found'); return; }
      const given = req.headers['x-rgs-admin'];
      if (typeof given !== 'string' || !same(given, secret)) return json(403, { ok: false });
      const st = hub.status();
      return json(200, { game: 'crownmarch', build, uptime_s: Math.round((Date.now() - started) / 1000), online: { rooms: st.rooms, players: st.players }, reports: [], ratings: [], counts: { days: [], totals: { visitors: 0, events: {} } }, status: st, rooms: hub.detail() });
    }
    if (path === '/healthz' || path === '/ws/crownmarch/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); return; }
    if (path === '/status' || path === '/ws/crownmarch/status') return json(200, statusBody());
    if (path === '/') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('Crownmarch room server. The game page is served by the playground.'); return; }
    res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found');
  }

  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME, perMessageDeflate: { threshold: 256, zlibDeflateOptions: { level: 3 } } });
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
    if (closing || (path !== '/ws' && path !== '/ws/crownmarch')) { socket.destroy(); return; }
    if (!originOk(req.headers.origin, req.headers.host)) { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); socket.destroy(); return; }
    const ip = ipOf(req);
    if ((perIp.get(ip) || 0) >= MAX_PER_IP) { socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n'); socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, ws => {
      perIp.set(ip, (perIp.get(ip) || 0) + 1);
      socket.setNoDelay?.(true);
      const h = hub.accept({ send: d => { if (ws.readyState === 1) ws.send(d); }, bin: u8 => { if (ws.readyState === 1) ws.send(u8, { binary: true }); }, kick: () => ws.close(4000, 'kicked') });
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
  log('server.up', { ws: `ws://${host}:${boundPort}/ws`, build, saves: savesDir, worlds: store.index.size });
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

  async function stop(sig = 'stop') {
    if (closing) return; closing = true;
    log('server.stop', { sig, ...hub.status() });
    clearInterval(timer); clearInterval(pinger);
    try { hub.shutdown(); } catch (e) { log('server.save-failed', { err: String(e.message || e) }); }
    for (const ws of wss.clients) { try { ws.close(1012, 'restart'); } catch { /* gone */ } }
    // a page that never answers the close is cut off after a moment (the stop never hangs)
    setTimeout(() => { for (const ws of wss.clients) { try { ws.terminate(); } catch { /* gone */ } } }, 600).unref?.();
    await Promise.race([Promise.all(servers.map(s => new Promise(ok => { s.close(() => ok()); s.closeAllConnections?.(); }))), new Promise(ok => setTimeout(ok, 3000).unref?.())]);
  }
  return { hub, store, port: boundPort, httpsPort: boundHttps, stop, status: statusBody, savesDir };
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
