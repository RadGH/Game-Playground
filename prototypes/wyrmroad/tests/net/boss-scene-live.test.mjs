// A pre-boss scene through the REAL room server (server/main.mjs, real WebSockets, the real browser session code —
// lessons rule 35): the fight holds at the scene on both devices, a guest's "release" does nothing, the host's lets the
// boss walk in on both screens. The server runs with --test-hooks so the chapter can start at its last fight.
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

test('a pre-boss scene over the real server: held until the host has read it', { skip: !HAVE_WS && 'run npm install in prototypes/wyrmroad', timeout: 90000 }, async t => {
  const WSmod = (await import(pathToFileURL(resolve(GAME, 'node_modules/ws/index.js')).href)).default, WebSocket = WSmod.WebSocket || WSmod;
  const { Net } = await import('../../js/net/client.js');
  const { createNetSession } = await import('../../js/net/session.js');
  const port = 20000 + Math.floor(Math.random() * 20000);
  const srv = spawn(process.execPath, [resolve(GAME, 'server/main.mjs'), '--port', String(port), '--host', '127.0.0.1', '--build', 'test', '--test-hooks'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', d => { out += d; }); srv.stderr.on('data', d => { out += d; });
  t.after(() => { try { srv.kill('SIGKILL'); } catch { /* gone */ } });
  await until(() => out.includes('wyrmroad rooms'), 8000, 'the server to listen');

  const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
  const url = `ws://127.0.0.1:${port}/ws/wyrmroad`;
  const mk = () => { const n = new Net(url, { WebSocketImpl: WebSocket, storage: store() }); const c = { n, room: null, starts: [], scenes: [] }; n.on('room', m => { c.room = m; }); n.on('start', m => c.starts.push(m)); n.on('scene', m => c.scenes.push(m)); return c; };
  const a = mk(), b = mk();
  // Brokenreach is a level-12 chapter since R8: level-2 heroes lose its opening squad fight
  const STRONG = { level: 16, xp: data.classes.levels[15] };
  await a.n.connect(); await b.n.connect();
  a.n.send({ t: 'create' });
  await until(() => a.room, 3000, 'a room');
  b.n.send({ t: 'join', code: a.room.code });
  await until(() => b.room, 3000, 'joined');
  a.n.send({ t: 'me', hero: heroOf('vanguard', 'Ann', { ...STRONG, story: { reached: 8, choices: { act1: 'free' } } }) });
  b.n.send({ t: 'me', hero: heroOf('duelist', 'Ben', STRONG) });
  await until(() => a.room.road?.includes('brokenreach'), 3000, 'the host\'s road');
  a.n.send({ t: 'pick', chapter: 'brokenreach', section: data.chapters.chapters.find(c => c.id === 'brokenreach').sections.findIndex(s => s.boss) }); a.n.send({ t: 'start' });
  await until(() => a.room.phase === 'ready', 3000, 'ready check');
  b.n.send({ t: 'ready', on: true });
  await until(() => a.scenes.length, 3000, 'the intro');
  a.n.send({ t: 'ready', on: true }); b.n.send({ t: 'ready', on: true });
  await until(() => a.starts.length && b.starts.length, 3000, 'start');
  const now = () => performance.now() / 1000;
  const sa = await createNetSession({ net: a.n, data, T, start: a.starts[0], now }), sb = await createNetSession({ net: b.n, data, T, start: b.starts[0], now });
  a.n.send({ t: 'loaded' }); b.n.send({ t: 'loaded' });
  const evA = [], evB = [];
  // the boss section opens with a squad fight (R4): the heroes must win it before the scene, so they fight, not just walk
  const myA = a.starts[0].heroId, myB = b.starts[0].heroId;
  let i = 0, last = now();
  const timer = setInterval(() => {
    const t1 = now(), dt = t1 - last; last = t1; i++;
    evA.push(...sa.tick(dt, { [sa.localPids[0]]: chase(sa.G, myA, i) }).events);
    evB.push(...sb.tick(dt, { [sb.localPids[0]]: chase(sb.G, myB, i) }).events);
  }, 16);
  try {
    await until(() => evA.some(e => e.type === 'bossScene') && evB.some(e => e.type === 'bossScene'), 70000, 'the pre-boss scene on both devices');
    assert.equal(evA.find(e => e.type === 'bossScene').scene, 'br_boss');
    b.n.send({ t: 'release' });
    await sleep(1200);
    assert.ok(!evA.some(e => e.type === 'boss') && !evB.some(e => e.type === 'boss'), 'a guest cannot let the boss in');
    a.n.send({ t: 'release' });
    await until(() => evA.some(e => e.type === 'boss') && evB.some(e => e.type === 'boss'), 5000, 'the boss on both screens');
    assert.equal(evB.find(e => e.type === 'boss').boss, 'marrow');
  } finally { clearInterval(timer); sa.close?.(); sb.close?.(); a.n.close?.(); b.n.close?.(); }
});
