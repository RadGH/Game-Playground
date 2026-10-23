// Knockabout online: rooms and the front desk, played in memory with fake sockets on a pretend clock (no network).
// Several local players per device, the 8-fighter limit, host-only settings, CPUs, a match run to its result through
// the server loop, reconnecting, the room-wide vote, ratings + plays reaching the insights log (with no tokens or
// names in it), the public list, and the static allow-list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as sim from '../js/sim/match.js';
import { createHub } from '../server/hub.js';
import { TIMES } from '../server/room.js';
import { resolveStatic } from '../server/static.js';
import { unpack } from '../js/net/pack.js';
import { PROTOCOL, GONE_MS, MAX_FIGHTERS, validate, cleanLook, cleanCode, toBits, fromBits } from '../js/net/protocol.js';
import { createInsights } from '../../tumblefair/server/insights.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const fast = { roundTime: 20, tuning: { rules: { introSecs: 0.3, roundEndSecs: 0.3, waveBreakSecs: 0.3, suddenDeathSecs: 6 } } };

function world({ insightsDir = null } = {}) {
  let t = Date.now();
  const now = () => t;
  const reports = [];
  const ins = insightsDir ? createInsights(insightsDir, { now, build: 'test' }) : null;
  let tok = 0;
  const hub = createHub({ now, sim, seed: 42, matchOpts: fast, randomToken: () => 'token-secret-' + String(++tok).padStart(6, '0'), report: (k, d) => { reports.push({ kind: k, ...d }); ins?.report(k, d); } });
  /** A fake browser: a socket into the hub that keeps every message it was sent. */
  function device(token = null) {
    const D = { msgs: [], snaps: [], token: null };
    const open = () => {
      D.conn = hub.accept({ ip: '10.0.0.' + (1 + (tok % 200)), send: d => { if (typeof d === 'string') D.msgs.push(JSON.parse(d)); else D.snaps.push(d); } });
      D.send = m => D.conn.message(JSON.stringify(m));
      D.send({ t: 'hello', v: PROTOCOL, ...(token || D.token ? { token: token || D.token } : {}) });
      D.token = D.last('welcome').token;
    };
    D.last = type => { for (let i = D.msgs.length - 1; i >= 0; i--) if (D.msgs[i].t === type) return D.msgs[i]; return null; };
    D.all = type => D.msgs.filter(m => m.t === type);
    D.room = () => D.last('room');
    D.drop = () => D.conn.close();
    D.reopen = () => open();
    open();
    return D;
  }
  const step = (n = 1, ms = 1000 / 60) => { for (let i = 0; i < n; i++) { t += ms; hub.step(); } };
  return { hub, device, step, reports, ins, advance: ms => { t += ms; }, now };
}
const locals = n => Array.from({ length: n }, (_, i) => ({ local: i, name: 'P' + i, look: { race: 'elf', seed: i + 1, wear: { hat: { id: 'none' } } } }));

test('protocol: frames are checked field by field; looks and codes are cleaned', () => {
  assert.equal(validate({ t: 'join', code: 'ABCD' }), null);
  assert.equal(validate({ t: 'join', code: 'ABCD', admin: true }), 'extra:admin');
  assert.equal(validate({ t: 'in', p: 'nope' }), 'field:p');
  assert.equal(validate({ t: 'nuke' }), 'type');
  assert.equal(cleanCode('ab-cd'), 'ABCD'); assert.equal(cleanCode('ABIO'), null);
  const L = cleanLook({ race: 'elf', seed: 3, ['__proto__']: { x: 1 }, deep: { a: { b: { c: { d: { e: { f: 1 } } } } } }, n: NaN });
  assert.equal(L.race, 'elf'); assert.equal(L.n, undefined); assert.equal(Object.getPrototypeOf(L), Object.prototype);
  const wide = () => Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['k' + i, 'z'.repeat(60)]));
  assert.equal(cleanLook({ a: wide(), b: wide() }), null, 'over 4 KB is refused');
  assert.deepEqual(fromBits(toBits({ jump: true, grabR: true, duck: true }), 0.5, -1), { mx: 0.5, mz: -1, jump: true, grabL: false, grabR: true, raiseL: false, raiseR: false, duck: true });
});

test('a room: two devices bring several local players each; seats are shared, pids unique, every device sees everyone', () => {
  const W = world();
  const A = W.device(); A.send({ t: 'create' });
  const code = A.room().code; assert.match(code, /^[A-Z]{4}$/);
  A.send({ t: 'locals', list: locals(2) });
  const B = W.device(); B.send({ t: 'join', code }); B.send({ t: 'locals', list: locals(3) });
  const r = B.room();
  assert.equal(r.players.length, 5);
  assert.deepEqual(r.players.map(p => p.pid).sort(), [1, 2, 3, 4, 5]);
  assert.equal(r.players.filter(p => p.dev === r.you).length, 3);
  assert.equal(A.room().players.length, 5, 'the host sees the other device\'s players too');
  assert.equal(A.room().host, A.room().you); assert.notEqual(B.room().host, B.room().you);
  // a device renames one of its players and drops another: only its own change
  B.send({ t: 'locals', list: [{ local: 0, name: 'Renamed', look: null }, { local: 2, name: 'P2' }] });
  assert.equal(A.room().players.length, 4);
  assert.ok(A.room().players.some(p => p.name === 'Renamed'));
});

test('seat limit: 8 fighters per room, people and CPUs together', () => {
  const W = world();
  const A = W.device(); A.send({ t: 'create' }); const code = A.room().code;
  A.send({ t: 'locals', list: locals(4) });
  const B = W.device(); B.send({ t: 'join', code }); B.send({ t: 'locals', list: locals(3) });
  A.send({ t: 'cpu', add: true });
  assert.equal(A.room().players.length, MAX_FIGHTERS);
  const C = W.device(); C.send({ t: 'join', code }); C.send({ t: 'locals', list: locals(1) });
  assert.equal(C.last('err').code, 'full'); assert.equal(C.room().players.length, 8);
  A.send({ t: 'cpu', add: true }); assert.equal(A.last('err').code, 'full');
  const before = A.msgs.length; B.send({ t: 'locals', list: locals(4).concat(locals(4)) });   // duplicates and >4 are ignored
  assert.ok(A.msgs.length > before); assert.equal(A.room().players.length, 8);
});

test('only the host changes the game; bad values are ignored', () => {
  const W = world();
  const A = W.device(); A.send({ t: 'create' }); const code = A.room().code;
  const B = W.device(); B.send({ t: 'join', code });
  B.send({ t: 'opt', key: 'mode', value: 'waves' }); assert.equal(B.last('err').code, 'host'); assert.equal(A.room().opts.mode, 'versus');
  B.send({ t: 'cpu', add: true }); assert.equal(A.room().players.length, 0);
  B.send({ t: 'start' }); assert.equal(B.last('err').code, 'host');
  A.send({ t: 'opt', key: 'mode', value: 'teams' }); A.send({ t: 'opt', key: 'arena', value: 'saw-pit' }); A.send({ t: 'opt', key: 'rounds', value: 5 }); A.send({ t: 'opt', key: 'difficulty', value: 'hard' });
  A.send({ t: 'opt', key: 'arena', value: 'nowhere' }); A.send({ t: 'opt', key: 'rounds', value: 4 });
  assert.deepEqual(B.room().opts, { mode: 'teams', arena: 'saw-pit', rounds: 5, difficulty: 'hard', public: false });
  // the host leaves: the next device becomes host
  A.send({ t: 'leave' });
  assert.equal(B.room().host, B.room().you);
});

test('a match runs to its result over the server loop: snapshots unpack, input reaches the sim, CPUs play', () => {
  const W = world();
  const A = W.device(); A.send({ t: 'create' }); const code = A.room().code;
  A.send({ t: 'locals', list: locals(1) });
  const B = W.device(); B.send({ t: 'join', code }); B.send({ t: 'locals', list: locals(1) });
  A.send({ t: 'cpu', add: true }); A.send({ t: 'cpu', add: true });
  A.send({ t: 'opt', key: 'rounds', value: 1 }); A.send({ t: 'opt', key: 'arena', value: 'the-ring' });
  A.send({ t: 'start' });
  const start = B.last('start'); assert.ok(start, 'everyone gets start');
  assert.equal(start.players.length, 4); assert.equal(start.arena, 'the-ring');
  const room = W.hub.rooms.get(code);
  const seen = [];
  const orig = room.match.m.input; room.match.m.input = (pid, h) => { seen.push([pid, h]); return orig(pid, h); };
  // a press shorter than one step still reaches the sim (the latch)
  A.send({ t: 'in', p: [[0, 1, 0, toBits({ grabL: true })]] }); A.send({ t: 'in', p: [[0, 1, 0, 0]] });
  W.step(1);
  assert.ok(seen.some(([pid, h]) => pid === 1 && h.grabL && h.mx === 1), 'the tap was seen for a step');
  // someone else's player cannot be driven from this device
  A.send({ t: 'in', p: [[5, 1, 1, 63]] }); seen.length = 0; W.step(1); assert.ok(!seen.some(([pid]) => pid === 2));
  let steps = 0;
  while (!B.last('over') && steps < 60 * 400) { W.step(60); steps += 60; }
  assert.ok(B.last('over'), 'the match ended');
  const res = B.last('over').result;
  assert.deepEqual(res.order.flat().sort(), [1, 2, 3, 4]);
  // snapshots: ~30 a second, every one unpacks with the start's layout
  assert.ok(B.snaps.length > steps / 2 - 40, `${B.snaps.length} snapshots for ${steps} steps`);
  const last = unpack(B.snaps[B.snaps.length - 1], start.layout);
  assert.equal(last.snap.fighters.length, 4);
  const evs = B.snaps.flatMap(s => unpack(s, start.layout).events);
  assert.ok(evs.some(e => e.e === 'over'), 'events ride along with the snapshots');
  assert.equal(B.room().phase, 'results');
  assert.ok(W.reports.some(r => r.kind === 'match') && W.reports.some(r => r.kind === 'played'));
  const played = W.reports.find(r => r.kind === 'played');
  assert.equal(played.arena, 'the-ring'); assert.equal(played.players, 4); assert.ok(played.rounds >= 1); assert.ok(Object.keys(played.outs).length >= 1);
});

test('reconnect: a dropped device gets its players back within a minute; after that they are gone', () => {
  const W = world();
  const A = W.device(); A.send({ t: 'create' }); const code = A.room().code;
  A.send({ t: 'locals', list: locals(1) }); A.send({ t: 'cpu', add: true });
  const B = W.device(); B.send({ t: 'join', code }); B.send({ t: 'locals', list: locals(2) });
  A.send({ t: 'start' }); W.step(30);
  const pidsB = B.room().players.filter(p => p.dev === B.room().you).map(p => p.pid);
  B.drop();
  assert.equal(A.room().players.filter(p => !p.on).length, 2, 'shown as away');
  W.step(60, 500);   // 30 s later
  B.msgs.length = 0; B.reopen(); B.send({ t: 'join', code });
  assert.deepEqual(B.room().players.filter(p => p.dev === B.room().you).map(p => p.pid), pidsB, 'same players, same seats');
  assert.ok(B.last('start')?.resume, 'the match is sent again so the page can draw it');
  // the host drops for good
  A.drop(); assert.equal(B.room().host, B.room().you, 'the host passes on');
  W.step(1, GONE_MS + 1000);
  assert.equal(B.room().players.filter(p => !p.cpu).length, 2, 'the gone device\'s player left');
});

test('ratings and the room-wide vote reach the insights log; the vote starts the next match; no tokens or names logged', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ka-ins-'));
  try {
    const W = world({ insightsDir: dir });
    const A = W.device(); A.send({ t: 'create' }); const code = A.room().code;
    A.send({ t: 'locals', list: locals(2) });
    const B = W.device(); B.send({ t: 'join', code }); B.send({ t: 'locals', list: locals(1) });
    A.send({ t: 'opt', key: 'rounds', value: 1 }); A.send({ t: 'opt', key: 'arena', value: 'the-ring' });
    A.send({ t: 'start' });
    let n = 0; while (!A.last('over') && n < 400) { W.step(60); n++; }
    assert.equal(A.room().phase, 'results');
    A.send({ t: 'rate', v: 1, why: 'fun,buggy,nonsense' }); B.send({ t: 'rate', v: -1, why: 'unfair,laggy' });
    B.send({ t: 'rate', v: 1, why: 'fun' });      // a change of mind
    const choices = A.room().results.choices; assert.equal(choices.length, 3); assert.equal(choices[2], 'the-ring');
    A.send({ t: 'vote', local: 0, i: 0 }); A.send({ t: 'vote', local: 1, i: 0 });
    assert.equal(B.last('votes').votes[1], 0, 'everyone sees the tally');
    B.send({ t: 'vote', local: 0, i: 1 });
    W.step(1, TIMES.VOTE_DONE_MS + 10);
    assert.equal(A.last('start').arena, choices[0], 'the most votes won');
    W.ins.flush();
    const log = readdirSync(join(dir, 'insights')).filter(f => f.endsWith('.jsonl')).map(f => readFileSync(join(dir, 'insights', f), 'utf8')).join('');
    const kinds = log.trim().split('\n').map(l => JSON.parse(l).kind);
    for (const k of ['match', 'played', 'rate', 'vote']) assert.ok(kinds.includes(k), k);
    const rate = log.trim().split('\n').map(l => JSON.parse(l)).filter(r => r.kind === 'rate');
    assert.deepEqual(rate[0].why, ['fun', 'buggy'], 'unknown reasons dropped');
    assert.doesNotMatch(log, /token-secret|"P0"|"P1"|10\.0\.0\./, 'no tokens, names or addresses');
    // and the report reads it
    const out = execFileSync(process.execPath, [join(HERE, '../tools/insights-report.mjs'), '--dir', dir, '--json']).toString();
    const J = JSON.parse(out), ring = J.arenas.find(a => a.id === 'the-ring');
    assert.equal(ring.plays, 1); assert.equal(ring.up, 2, 'one rating per device per match, the latest wins'); assert.equal(ring.down, 0); assert.equal(ring.buggy, 1);
    assert.ok(ring.avgRound > 0); assert.equal(typeof ring.outs, 'object');
    const off = J.arenas.find(a => a.id === choices[0]); assert.equal(off.picked, 1); assert.equal(off.offered, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('find a game lists public rooms only; empty rooms close', () => {
  const W = world();
  const A = W.device(); A.send({ t: 'create', public: true }); const code = A.room().code; A.send({ t: 'locals', list: locals(1) });
  const B = W.device(); B.send({ t: 'create' });
  const C = W.device(); C.send({ t: 'rooms' });
  assert.deepEqual(C.last('rooms').list.map(r => r.code), [code]);
  assert.equal(C.last('rooms').list[0].hostName, 'P0');
  assert.doesNotMatch(JSON.stringify(C.last('rooms')), /token/);
  B.drop(); W.step(1, TIMES.EMPTY_MS + 1000);
  assert.equal(W.hub.rooms.size, 1);
});

test('static files: only the allow-list, never the server side', () => {
  const root = '/srv/play';
  assert.ok(resolveStatic(root, '/prototypes/knockabout/index.html'));
  assert.ok(resolveStatic(root, '/vendor/cannon-es/cannon-es.js'));
  assert.ok(resolveStatic(root, '/prototypes/tumblefair/js/client/look-tidy.js'));
  for (const p of ['/prototypes/knockabout/server/main.mjs', '/prototypes/knockabout/package.json', '/prototypes/knockabout/tests/net-room.test.js', '/prototypes/tumblefair/server/feedback.mjs',
    '/prototypes/tumblefair/index.html', '/prototypes/knockabout/node_modules/ws/index.js', '/prototypes/knockabout/.data/x', '/../etc/passwd', '/prototypes/thousandvale/js/sim/x.js', '/tools/certs/dev.key'])
    assert.equal(resolveStatic(root, p), null, p);
});
