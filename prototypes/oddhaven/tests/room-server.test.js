// M8: the real room server, as a real process, over real sockets: hosting, joining, a dropped socket, a restart, bad messages, floods, wrong codes, what is served and what is not.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { ALLOW } from '../server/static.js';
import { CODE_LETTERS } from '../js/sim/protocol.js';

// `ws` is this game's own package. The playground's root gate (tools/publish-stable.sh) tests a bare copy without it; tools/publish-oddhaven.sh and a normal run have it and run everything.
const WebSocket = (await import('ws').catch(() => null))?.default ?? null, live = WebSocket ? test : (name, fn) => test.skip(`${name} (needs prototypes/oddhaven/node_modules)`, fn);
const HERE = dirname(fileURLToPath(import.meta.url)), PORT = 8567, server = join(HERE, '../server/main.mjs'), DATA = mkdtempSync(join(tmpdir(), 'oddhaven-test-'));
const base = `http://127.0.0.1:${PORT}`;
let child = null;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function boot(...args) {
  child = spawn(process.execPath, [server, '--port', String(PORT), '--host', '127.0.0.1', '--data', DATA, '--grace', '1500', '--sleep-empty', '1200', ...args], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((res, rej) => { child.stdout.on('data', d => { if (String(d).includes('on http')) res(); }); child.on('exit', c => rej(new Error(`server exit ${c}`))); });
}
const stop = sig => new Promise(r => { child.removeAllListeners('exit'); child.once('exit', r); child.kill(sig); });
before(() => (WebSocket ? boot() : null));
after(async () => { if (child) await stop('SIGKILL'); });
const tok = () => randomBytes(12).toString('hex');
function connect({ token = tok(), name = 'T', join: code = null, host = null } = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`), c = { ws, token, in: [], waits: [], send: m => { if (ws.readyState === 1) ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }, closedAt: null };
  c.wait = (test, ms = 5000) => new Promise((res, rej) => { const hit = c.in.find(test); if (hit) return res(hit); const t = setTimeout(() => rej(new Error('nothing came: ' + test)), ms); c.waits.push({ test, res, t }); });
  ws.on('message', d => { const m = JSON.parse(d); c.in.push(m); for (const w of c.waits.splice(0)) { if (w.test(m)) { clearTimeout(w.t); w.res(m); } else c.waits.push(w); } });
  ws.on('close', () => { c.closedAt = Date.now(); });
  ws.on('error', () => {});
  ws.on('open', () => { c.send({ type: 'hello', v: 1, token, name }); c.send(host ? { type: 'host', seed: 4, room: 'Test town', ...host } : { type: 'join', code }); });
  return c;
}
const ready = c => c.wait(m => m.type === 'ready' || m.type === 'refused');
const status = async () => (await fetch(`${base}/status`)).json();

live('a host opens a room and a friend joins with its code; the code is four plain letters; the town is the server\'s, not the client\'s', async () => {
  const a = connect({ host: {} }), r = await ready(a);
  assert.equal(r.type, 'ready', JSON.stringify(r).slice(0, 100));
  assert.match(r.code, new RegExp(`^[${CODE_LETTERS}]{4}$`));
  assert.equal(r.host, true); assert.equal(r.roster.people.length, 300);
  const b = connect({ join: r.code.toLowerCase() }), s = await ready(b);
  assert.equal(s.type, 'ready'); assert.equal(s.host, false); assert.equal(s.hash === undefined, false);
  await b.wait(m => m.type === 'snap');
  a.ws.terminate(); b.ws.terminate();
});

live('public rooms are on the list, private ones are not, and the list says nothing about anybody', async () => {
  const a = connect({ host: { public: true, room: 'Open house' } }), p = connect({ host: {} }), ra = await ready(a), rp = await ready(p);
  const list = (await (await fetch(`${base}/rooms`)).json()).rooms;
  assert.ok(list.some(x => x.code === ra.code && x.name === 'Open house'));
  assert.ok(!list.some(x => x.code === rp.code));
  assert.deepEqual(Object.keys(list[0]).sort(), ['code', 'day', 'name', 'players']);
  a.ws.terminate(); p.ws.terminate();
});

live('a dropped socket keeps your person; the room survives everyone dropping, sleeps to disk, and wakes with the same code', async () => {
  const token = tok(), a = connect({ token, host: {} }), r = await ready(a);
  a.send({ type: 'cmd', cmd: { kind: 'take', who: 9 } });
  await a.wait(m => m.type === 'snap' && m.events.some(e => e.kind === 'took.done'));
  a.ws.terminate();          // no goodbye, as a tunnel would
  await sleep(300);
  const b = connect({ token, join: r.code }), s = await ready(b);
  assert.equal(s.you, r.you, 'same seat');
  assert.deepEqual(s.holds.people.map(p => p.who), [9], 'same person');
  b.ws.terminate();
  await sleep(2600);        // past the grace and the empty timer: --grace 1500, --sleep-empty 1200
  const st = await status();
  assert.ok(st.onDisk >= 1); assert.ok(!(await (await fetch(`${base}/rooms`)).json()).rooms.some(x => x.code === r.code));
  const c = connect({ token, join: r.code }), w = await ready(c);
  assert.equal(w.type, 'ready', JSON.stringify(w).slice(0, 80));
  assert.equal(w.you, r.you, 'the seat was on disk too');
  assert.ok(w.t >= s.t, 'the town carried on while it slept');
  c.ws.terminate();
});

live('a restart: every room saved, everyone told, and the code still works', async () => {
  const token = tok(), a = connect({ token, host: {} }), r = await ready(a);
  await a.wait(m => m.type === 'snap');
  await stop('SIGTERM');
  assert.ok(a.in.some(m => m.type === 'closed' && m.why === 'restart'));
  await boot();
  const b = connect({ token, join: r.code }), s = await ready(b);
  assert.equal(s.type, 'ready'); assert.equal(s.you, r.you);
  b.ws.terminate();
});

live('wrong room codes are refused, and a guesser runs out of guesses', async () => {
  const c = connect({ join: 'ZZZZ' });
  assert.equal((await ready(c)).why, 'no such room');
  let slow = false;
  for (let i = 0; i < 60 && !slow; i++) { c.send({ type: 'join', code: `Q${CODE_LETTERS.slice(i % 15, i % 15 + 3)}` }); await sleep(5); slow = c.in.some(m => m.why === 'slow down'); }
  assert.ok(slow, 'told to slow down');
  c.ws.terminate();
  assert.ok((await status()).counts.wrongCodes >= 10);
});

live('bad messages, floods and nonsense do not hurt the room: it keeps ticking, the audit stays clean, and the abuser is shown out', async () => {
  const good = connect({ host: {} }), r = await ready(good), bad = connect({ join: r.code });
  await ready(bad);
  const t0 = r.t;
  const junk = ['', 'not json', '[]', 'null', '1', '{}', '{"type":"cmd"}', '{"type":"cmd","cmd":{}}', '{"type":"cmd","cmd":{"kind":"constructor"}}', '{"type":"__proto__"}', '{"type":"cmd","cmd":{"kind":"take","who":"1"}}', '{"type":"cmd","cmd":{"kind":"take","who":-5}}', '{"type":"cmd","cmd":{"kind":"take","who":1e30}}', '{"type":"cmd","cmd":{"kind":"pos","people":[[1,"x",2,3]]}}', '{"type":"cmd","cmd":{"kind":"pos","cars":"lots"}}', '{"type":"cmd","cmd":{"kind":"work","who":3,"verb":"pull","bench":99999}}', '{"type":"cmd","cmd":{"kind":"startFire","building":"oddhaven-b0"}}', '{"type":"cmd","cmd":{"kind":"releaseAll"}}', '{"type":"cmd","cmd":{"kind":"transfer","who":1,"from":"p1","to":"p2"}}', '{"type":"cmd","cmd":{"kind":"placeObstacle","edge":"x"}}', '{"type":"perm","to":"p2","key":"take","on":true}', '{"type":"takeback","who":"a"}', '{"type":"vote","what":{"a":1}}', '{"type":"said","id":12,"d":"x"}', '{"type":"bye","extra":{"deep":{"deep":1}}}'.replace('bye', 'nothing')];
  for (const j of junk) bad.send(j);
  bad.ws.send(randomBytes(64));                      // binary
  bad.send(JSON.stringify({ type: 'cmd', cmd: { kind: 'order', who: 1, order: { kind: 'x'.repeat(900000) } } }));      // too big for a player in a room
  bad.send({ type: 'cmd', cmd: { kind: 'take', who: 2, x: 1e12 } });
  await sleep(600);
  assert.equal(good.ws.readyState, 1, 'the host is fine');
  // a flood: thousands of messages as fast as a socket takes them
  for (let i = 0; i < 6000; i++) bad.send({ type: 'cmd', cmd: { kind: 'focus', points: [{ x: i, z: 0 }], party: [] } });
  for (let i = 0; i < 2000 && !bad.closedAt; i++) { bad.send('garbage'); if (i % 200 === 0) await sleep(10); }
  await sleep(800);
  assert.ok(bad.closedAt, 'shown out');
  const st = await status();
  assert.ok(st.counts.closedForAbuse >= 1); assert.equal(st.counts.errors, 0, 'not one exception');
  good.send({ type: 'health', id: 1 });
  const h = await good.wait(m => m.type === 'health');
  assert.deepEqual(h.problems, []);
  assert.ok(h.t > t0, 'still ticking');
  good.ws.terminate();
});

live('a socket that never says hello is hung up on; a browser page on another site cannot open one; a too-old page is told to reload', async () => {
  const quiet = new WebSocket(`ws://127.0.0.1:${PORT}/ws`), quietOpen = new Promise(r => quiet.on('open', r)); quiet.on('error', () => {});
  const other = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { origin: 'https://evil.example' } });
  const failed = await new Promise(r => { other.on('error', () => r(true)); other.on('open', () => r(false)); });
  assert.equal(failed, true);
  await quietOpen;
  const old = new WebSocket(`ws://127.0.0.1:${PORT}/ws`), got = [];
  old.on('message', d => got.push(JSON.parse(d)));
  await new Promise(r => old.on('open', r));
  old.send(JSON.stringify({ type: 'hello', v: 0, token: tok() }));
  await sleep(200);
  assert.equal(got[0]?.why, 'update');
  const hung = await new Promise(r => { quiet.on('close', () => r(true)); setTimeout(() => r(false), 9500); });      // helloMs is 8 s
  assert.equal(hung, true);
});

live('a host cannot send a town that is not a town', async () => {
  const c = connect({ host: { save: '{"v":8,"townId":"nowhere"}' } }), d = connect({ host: { save: 'not a save at all' } });
  assert.equal((await ready(c)).why, 'bad save'); assert.equal((await ready(d)).why, 'bad save');
  c.ws.terminate(); d.ws.terminate();
});

live('what is served: the page and what it needs; never the server, the tests, or the data of rooms', async () => {
  const get = async p => (await fetch(`${base}/${p}`)).status;
  assert.equal(await get('prototypes/oddhaven/index.html'), 200);
  assert.equal(await get('prototypes/oddhaven/js/client/main.js'), 200);
  for (const p of ['prototypes/oddhaven/server/main.mjs', 'prototypes/oddhaven/tests/room.test.js', 'prototypes/oddhaven/package.json', 'prototypes/oddhaven/tools/load-rooms.mjs', 'prototypes/oddhaven/.data/x', 'prototypes/knockabout/index.html', '.git/config', 'prototypes/oddhaven/node_modules/ws/index.js', 'prototypes/oddhaven/%2e%2e/%2e%2e/.git/config']) assert.equal(await get(p), 404, p);
  const r = await fetch(`${base}/status`), j = await r.json();
  assert.equal(j.server, 'oddhaven'); assert.equal(r.headers.get('access-control-allow-origin'), '*', 'a static copy of the page can ask whether co-op is on');
});

test('everything the page loads is on the server\'s list, so a published copy is not missing a file', () => {
  const ROOT = resolve(HERE, '../../..'), seen = new Set(), missing = [];
  const allowed = rel => ALLOW.some(a => rel === a || rel.startsWith(a + '/'));
  const visit = (file, from) => {
    const rel = relative(ROOT, file); if (seen.has(rel)) return; seen.add(rel);
    if (!allowed(rel)) { missing.push(`${rel} <- ${from}`); return; }
    if (!/\.(m?js|html)$/.test(file) || !existsSync(file)) return;
    const src = readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of src.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]|new URL\(\s*['"]([^'"]+\.[a-z]+)['"]\s*,\s*import\.meta\.url/g)) { const u = m[1] ?? m[2]; if (/^\.{1,2}\//.test(u)) visit(resolve(dirname(file), u), rel); }
  };
  visit(join(ROOT, 'prototypes/oddhaven/js/client/main.js'), 'page');
  for (const f of ['lingo/js/lingo.js', 'lingo/js/relations.js', 'prototypes/oddhaven/js/client/voice-engines/formant.js', 'prototypes/oddhaven/js/client/voice-engines/babble.js']) visit(join(ROOT, f), 'import(new URL(...))');
  assert.deepEqual(missing.filter(m => !/api\/inbox/.test(m)), []);
  void readdirSync;
});
