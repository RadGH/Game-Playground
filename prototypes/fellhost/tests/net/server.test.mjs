// Fellhost online, end to end: a REAL server on a random port, three WebSocket pages running js/net/client.js, a
// 600-soldier battle for about a minute of game time (the clock runs 4× so it takes ~15 s). Every page's copy agrees
// with the server hash for hash; one page knocked out of step is pulled back; bytes per second per page are measured;
// a page that drops and comes back keeps its seat and its battle; the host leaving hands over; an empty match ends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connect } from '../../js/net/client.js';
import { loadRules } from '../../js/rules.js';

const R = await loadRules();
// the server needs the ws package (npm install in prototypes/fellhost); without it this test is skipped, not failed
let WebSocket = null, startServer = null;
try { WebSocket = (await import('ws')).default; ({ startServer } = await import('../../server/main.mjs')); } catch { /* not installed here */ }
const SPEED = 4;
// a WebSocket that remembers its raw socket, to count the bytes that really arrive (after compression and framing)
const CountingSocket = WebSocket && class extends WebSocket { constructor(u) { super(u); CountingSocket.made.push(this); } get wire() { return this._socket?.bytesRead || 0; } };
if (CountingSocket) CountingSocket.made = [];
const wait = (p, ms = 8000, what = 'condition') => new Promise((ok, no) => { const t0 = Date.now(); const i = setInterval(() => { let v = false; try { v = p(); } catch { /* not yet */ } if (v) { clearInterval(i); ok(); } else if (Date.now() - t0 > ms) { clearInterval(i); no(new Error('timed out waiting for ' + what)); } }, 5); });

test('a 600-soldier battle with three pages over real sockets', { timeout: 120000, skip: !startServer && 'the ws package is not installed (npm install in prototypes/fellhost)' }, async () => {
  const srv = await startServer({ port: 0, speed: SPEED, quiet: true, save: false, build: 'test' });
  const url = `ws://127.0.0.1:${srv.port}/ws`;
  const pages = [];
  const page = (name, token) => { const n = connect(url, { troops: R.troops, name, token, kinds: Object.keys(R.world.bands), WebSocketImpl: CountingSocket }); n.ws = CountingSocket.made[CountingSocket.made.length - 1]; n.label = name; n.msgs = 0; n.on('events', () => {}); pages.push(n); return n; };
  try {
    // health + status
    const hz = await fetch(`http://127.0.0.1:${srv.port}/healthz`); assert.equal(await hz.text(), 'ok');
    const st0 = await (await fetch(`http://127.0.0.1:${srv.port}/status`)).json(); assert.equal(st0.server, 'fellhost'); assert.equal(st0.rooms, 0);

    const A = page('Ada'), B = page('Bran'), C = page('Cai');
    await wait(() => A.you && B.you && C.you, 8000, 'welcome');
    const company = { troops: { spearman: 50, bowman: 30, rider: 20 }, hero: { mount: true } };
    A.createRoom({ mode: 'skirmish', perSide: 300, public: false, company });
    await wait(() => A.room, 8000, 'room');
    const code = A.room.code;
    B.joinRoom(code, company); C.joinRoom(code, company);
    await wait(() => A.room.seats.length === 3, 8000, 'three seats');
    A.start();
    await wait(() => A.battle && B.battle && C.battle, 8000, 'battle start');
    const n = A.battle.b.soldiers.filter(s => !s.hero).length;
    assert.ok(n >= 590 && n <= 620, 'about 600 soldiers: ' + n);

    // the pages' loop: run what the server confirmed, steer heroes, give orders, cast
    const mark = {};
    let forced = false;
    const loop = setInterval(() => {
      for (const p of pages) if (p.battle) p.battle.catchUp();
      for (const p of [A, B]) {
        const m = p.battle; if (!m?.me) continue;
        const h = m.b.groups[m.me.hero].heroS, t = m.b.time;
        p.sendHero(h.x + Math.sin(t) * 0.8, h.z + 0.6, 0.3);
        if (t > 6 && !p.ordered) { p.ordered = true; p.sendOrder(m.me.groups[0], 'charge'); p.sendOrder(m.me.groups[1], 'line', { x: h.x, z: h.z + 8, facing: 0 }); }
        if (t > 18 && !p.cast) { p.cast = true; p.sendCast('chain', { x: 0, z: 0 }); }
      }
      const t = A.battle?.b.time ?? 0;
      if (t >= 5 && !mark.t5) mark.t5 = { t, A: A.bytesIn, B: B.bytesIn, C: C.bytesIn, wireA: A.ws.wire };
      // knock Cai's copy out of step once (as a different browser's maths might)
      if (t >= 25 && !forced && C.battle) { forced = true; for (let i = 0; i < 60; i++) C.battle.b.soldiers[i].x += 2.5; }
    }, 5);

    await wait(() => (A.battle?.b.time ?? 99) >= 45 || !A.battle, 60000, '45 s of battle');
    const end = { t: A.battle?.b.time, A: A.bytesIn, B: B.bytesIn, C: C.bytesIn, wireA: A.ws.wire };
    const secs = end.t - mark.t5.t;
    const rate = k => (end[k] - mark.t5[k]) / secs;
    const rates = { A: rate('A'), B: rate('B'), C: rate('C') };
    console.log(`  600 soldiers, 3 pages, ${secs.toFixed(1)} s of battle: ${Object.entries(rates).map(([k, v]) => `${k} ${v.toFixed(0)} B/s`).join(', ')} (payload; Cai includes one full resync); Ada on the socket ${((end.wireA - mark.t5.wireA) / secs).toFixed(0)} B/s`);
    assert.ok(secs > 30, 'measured over ' + secs);
    assert.ok(rates.A < 2500 && rates.B < 2500, 'well under 5 KB/s steady: ' + JSON.stringify(rates));

    for (const p of [A, B]) {
      const s = p.battle.stats;
      assert.ok(s.checks >= 35, p.label + ' checks ' + s.checks);
      assert.equal(s.drifts, 0, p.label + ' never drifted');
    }
    const sc = C.battle.stats;
    assert.ok(sc.drifts >= 1 && sc.resyncs >= 1, 'Cai drifted and was resynced: ' + JSON.stringify(sc));

    // Cai's phone sleeps (socket gone) and comes back with the same token: same seat, same battle, in step
    C.close();
    await wait(() => A.room.seats.find(s => s.name === 'Cai')?.away, 8000, 'Cai away');
    const C2 = page('Cai', C.token);
    await wait(() => C2.battle && C2.battle.b.tick > 0, 8000, 'Cai back in the battle');
    assert.equal(C2.you, C.you, 'same player');
    assert.equal(C2.room.code, code);
    assert.ok(!A.room.seats.find(s => s.name === 'Cai').away, 'seat kept');
    await wait(() => (C2.battle?.stats.checks ?? 0) >= 3 || !C2.battle, 20000, 'checks after rejoin');
    if (C2.battle) assert.equal(C2.battle.stats.agreed, C2.battle.stats.checks, 'in step after the rejoin');

    // the host leaves: Bran (next by join order) is host; the battle goes on with Ada's slot run by the bots
    A.leave();
    await wait(() => B.room.host === B.you, 8000, 'host hand-over');
    assert.ok(!B.room.seats.some(s => s.name === 'Ada'));
    clearInterval(loop);

    // everyone leaves: the match ends and the room is gone
    B.leave(); C2.leave();
    await wait(() => srv.hub.status().rooms === 0, 8000, 'the empty match to end');
    const st1 = await (await fetch(`http://127.0.0.1:${srv.port}/status`)).json();
    assert.equal(st1.rooms, 0);
    assert.equal(st1.bad, 0, 'no frame was refused');
  } finally {
    for (const p of pages) p.close();
    await srv.stop();
  }
});
