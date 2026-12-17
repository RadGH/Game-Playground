// The real room server (server/main.mjs) on a random port, reached over real WebSockets by two headless browsers that
// run the real browser code (js/net/client.js Net + session.js): health and status, the admin feed's secret, the
// origin check, compression, a chapter started and played (one scripted player, one client-side bot), a press coming
// back as a swing (how long that takes on this machine), per-IP limits and the graceful restart.
// Needs the server's one package (`npm install` in prototypes/wyrmroad); skipped when it is missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { heroOf, chase, data, T } from './harness.mjs';

const GAME = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const HAVE_WS = existsSync(resolve(GAME, 'node_modules/ws/package.json'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 5000, what = 'condition') => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await sleep(10); } };

test('the real server over real sockets', { skip: !HAVE_WS && 'run npm install in prototypes/wyrmroad', timeout: 90000 }, async t => {
  const WSmod = (await import(pathToFileURL(resolve(GAME, 'node_modules/ws/index.js')).href)).default, WebSocket = WSmod.WebSocket || WSmod;
  const { Net } = await import('../../js/net/client.js');
  const { createNetSession } = await import('../../js/net/session.js');
  const port = 20000 + Math.floor(Math.random() * 20000);
  const srv = spawn(process.execPath, [resolve(GAME, 'server/main.mjs'), '--port', String(port), '--host', '127.0.0.1', '--build', 'test'], { env: { ...process.env, RGS_ADMIN_SECRET: 'sekrit' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', d => { out += d; }); srv.stderr.on('data', d => { out += d; });
  t.after(() => { try { srv.kill('SIGKILL'); } catch { /* gone */ } });
  await until(() => out.includes('wyrmroad rooms'), 8000, 'the server to listen');
  const base = `http://127.0.0.1:${port}`;

  await t.test('health, status, admin feed behind its secret', async () => {
    assert.equal(await (await fetch(base + '/healthz')).text(), 'ok');
    assert.equal(await (await fetch(base + '/ws/wyrmroad/healthz')).text(), 'ok');
    const st = await (await fetch(base + '/ws/wyrmroad/status')).json();
    assert.equal(st.server, 'wyrmroad'); assert.equal(st.stepHz, 60);
    assert.equal((await fetch(base + '/internal/admin/feed')).status, 403);
    const feed = await (await fetch(base + '/internal/admin/feed', { headers: { 'x-rgs-admin': 'sekrit' } })).json();
    assert.equal(feed.game, 'wyrmroad'); assert.deepEqual(feed.online, { rooms: 0, players: 0 });
  });

  await t.test('a page from another site is turned away', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { origin: 'https://evil.example' });
    const err = await new Promise(r => { ws.on('error', e => r(e)); ws.on('open', () => r(null)); });
    assert.ok(err && /403/.test(err.message));
  });

  const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
  const url = `ws://127.0.0.1:${port}/ws/wyrmroad`;
  const mk = () => { const n = new Net(url, { WebSocketImpl: WebSocket, storage: store() }); const c = { n, room: null, starts: [], scenes: [] }; n.on('room', m => { c.room = m; }); n.on('start', m => c.starts.push(m)); n.on('scene', m => c.scenes.push(m)); return c; };
  const a = mk(), b = mk();
  // the clients reconnect by themselves when the line drops: stop them, or the test process never exits (it hung 8 h on Windows)
  t.after(() => { for (const c of [a, b]) { try { c.n.close(); } catch { /* gone */ } } });

  await t.test('a chapter over real sockets: rooms, heroes, scene, play, a press comes back as a swing', async () => {
    await a.n.connect(); await b.n.connect();
    assert.ok(a.n.ws._socket && a.n.ws.extensions.includes('permessage-deflate'), 'snapshots are compressed');
    a.n.send({ t: 'create', public: true });
    await until(() => a.room, 3000, 'a room');
    b.n.send({ t: 'join', code: a.room.code });
    await until(() => b.room, 3000, 'joined');
    a.n.send({ t: 'me', hero: heroOf('vanguard', 'Ann') }); b.n.send({ t: 'me', hero: heroOf('duelist', 'Ben') });
    a.n.send({ t: 'pick', chapter: 'millbrook' }); a.n.send({ t: 'start' });
    await until(() => a.room.phase === 'ready', 3000, 'ready check');
    b.n.send({ t: 'ready', on: true });
    await until(() => a.scenes.length && b.scenes.length, 3000, 'the intro scene');
    a.n.send({ t: 'ready', on: true }); b.n.send({ t: 'ready', on: true });
    await until(() => a.starts.length && b.starts.length, 3000, 'start');
    const now = () => performance.now() / 1000;
    const sa = await createNetSession({ net: a.n, data, T, start: a.starts[0], now }), sb = await createNetSession({ net: b.n, data, T, start: b.starts[0], now });
    a.n.send({ t: 'loaded' }); b.n.send({ t: 'loaded' });
    const myA = a.starts[0].heroId, myB = b.starts[0].heroId, evA = [];
    let i = 0, last = now();
    const timer = setInterval(() => {
      const t1 = now(), dt = t1 - last; last = t1; i++;
      // Ann walks right, then attacks what's in front every few frames; Ben is a client-side bot
      const ia = sa.G.foes.some(f => f.team === 1 && f.state !== 'dead') ? chase(sa.G, myA, i) : { mx: 1, attack: i % 40 === 0 };
      evA.push(...sa.tick(dt, { [sa.localPids[0]]: ia }).events);
      sb.tick(dt, { [sb.localPids[0]]: chase(sb.G, myB, i) });
    }, 16);
    try {
      await until(() => evA.some(e => e.type === 'fight'), 20000, 'the first fight');
      await until(() => evA.some(e => e.type === 'kill'), 25000, 'a foe to fall');
    } finally { clearInterval(timer); }
    const me = sa.G.heroes.find(h => h.id === myA);
    assert.ok(me.x > 8, `Ann walked on (${me.x})`);
    assert.ok(sa.G.foes.length > 0 && sa.G.foes.every(f => typeof f.px === 'number'));
    const d = sa.netStats.moveDelayMs.slice().sort((x, y) => x - y);
    assert.ok(d.length > 3, 'presses came back as swings');
    const med = d[Math.floor(d.length / 2)];
    console.log(`   press → swing on this machine: median ${med} ms, worst ${d.at(-1)} ms over ${d.length} swings; ${sa.netStats.corrections} walk corrections, ${sa.netStats.snaps} snapshots`);
    assert.ok(med < 80, `median ${med} ms`);
    const st = await (await fetch(base + '/status')).json();
    console.log(`   server: ${st.avgStepMs} ms a step on average, worst ${st.maxStepMs} ms; inputs waiting on the server: ${st.inputQueue} steps on average`);
    assert.equal(st.playing, 1);
  });

  await t.test('per-IP limit: 12 sockets from one address', async () => {
    const extra = [];
    for (let k = 0; k < 11; k++) extra.push(new WebSocket(url));
    const res = await Promise.all(extra.map(w => new Promise(r => { w.on('open', () => r('open')); w.on('error', () => r('refused')); })));
    assert.equal(res.filter(x => x === 'refused').length, 1, 'the 13th socket (2 + 11) is refused');
    for (const w of extra) w.terminate();
    await sleep(100);
  });

  // Windows has no SIGTERM: kill() ends the process at once, so the graceful path can only be checked on Linux (the droplet)
  await t.test('graceful restart: everyone is told, sockets close as "restarting"', { skip: process.platform === 'win32' && 'Windows has no SIGTERM (kill ends the server at once)' }, async () => {
    let closed = null, code = null;
    a.n.on('closed', m => { closed = m; });
    a.n.ws.on('close', c => { code = c; });
    srv.kill('SIGTERM');
    await until(() => closed && code, 3000, 'the restart notice');
    assert.equal(closed.why, 'restart'); assert.equal(code, 1012);
    await until(() => srv.exitCode !== null, 3000, 'the process to exit');
    assert.equal(srv.exitCode, 0);
  });
});
